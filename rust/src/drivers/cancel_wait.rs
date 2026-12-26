//! Khi request bị huỷ: chờ server bao lâu (`CancelWait`) và kết quả từng câu của script bị huỷ
//! giữa chừng (câu `cancelled`/`notRun`, `wrote`).
//!
//! SQL người dùng chạy có thể ghi dữ liệu nên huỷ xong vẫn chờ server xác nhận, tối đa
//! `CANCEL_WAIT`; lệnh đọc của app thì thôi ngay.

use crate::context::CancelSignal;
use crate::drivers::common::{
    Cursor, first_words, has_write_keyword, is_cancel_safe, statement_error, track_tx,
};
use crate::protocol::{CANCELLED, DbError, NOT_RUN, StatementResult};
use futures_util::FutureExt;
use std::future::Future;
use std::sync::OnceLock;
use tokio::time::{Duration, Instant};

/// Chờ server trả lời tối đa bao lâu từ lúc thấy lệnh bị huỷ, dùng chung cho cả request.
pub const CANCEL_WAIT: Duration = Duration::from_secs(5);

/// Chính sách chờ của một request.
pub struct CancelWait<'a> {
    cancel: &'a CancelSignal,
    user: bool,
    /// Đặt ở lần đầu thấy cờ huỷ. `OnceLock` để `&CancelWait` qua được `.await` giữa các thread.
    deadline: OnceLock<Instant>,
}

impl<'a> CancelWait<'a> {
    /// SQL người dùng chạy: huỷ rồi vẫn chờ server.
    pub fn user(cancel: &'a CancelSignal) -> Self {
        Self {
            cancel,
            user: true,
            deadline: OnceLock::new(),
        }
    }

    /// Lệnh app tự sinh: thôi ngay khi huỷ.
    pub fn app(cancel: &'a CancelSignal) -> Self {
        Self {
            user: false,
            ..Self::user(cancel)
        }
    }

    pub fn signal(&self) -> &'a CancelSignal {
        self.cancel
    }

    pub fn is_user(&self) -> bool {
        self.user
    }

    pub fn is_cancelled(&self) -> bool {
        self.cancel.is_cancelled()
    }

    /// Đã tới lúc thôi đọc: lệnh app bị huỷ, hoặc lệnh người dùng bị huỷ quá `CANCEL_WAIT`.
    pub fn must_stop(&self) -> bool {
        self.is_cancelled() && (!self.user || Instant::now() >= self.deadline())
    }

    fn deadline(&self) -> Instant {
        *self.deadline.get_or_init(|| Instant::now() + CANCEL_WAIT)
    }

    /// Chờ `fut`; `None` = thôi chờ (xem `must_stop`), `fut` bị bỏ.
    pub async fn run<T>(&self, fut: impl Future<Output = T>) -> Option<T> {
        tokio::pin!(fut);
        // Đường nhanh: kết quả đã sẵn thì không cần `select!`.
        if let Some(value) = fut.as_mut().now_or_never() {
            return Some(value);
        }
        tokio::select! {
            biased;
            () = self.cancel.cancelled() => {}
            value = &mut fut => return Some(value),
        }
        if !self.user {
            return None;
        }
        tokio::time::timeout_at(self.deadline(), fut).await.ok()
    }
}

/// Câu đã gửi nhưng server chưa xác nhận xong khi bị huỷ. `message` rỗng: frontend hiện theo `code`.
pub fn cancelled_statement(index: usize, sql: &str, start: std::time::Instant) -> StatementResult {
    let mut statement = statement_error(index, sql, start, String::new());
    statement.error = Some(DbError::new(CANCELLED, ""));
    statement
}

/// Câu chưa gửi đi vì script đã bị huỷ.
pub fn not_run_statement(index: usize, sql: &str) -> StatementResult {
    let mut statement = cancelled_statement(index, sql, std::time::Instant::now());
    statement.elapsed_ms = 0;
    statement.error = Some(DbError::new(NOT_RUN, ""));
    statement
}

/// Thêm một câu `notRun` cho mỗi câu còn lại của script.
pub fn push_not_run<'a>(
    out: &mut Vec<StatementResult>,
    rest: impl Iterator<Item = (usize, &'a str)>,
) {
    out.extend(rest.map(|(index, sql)| not_run_statement(index, sql)));
}

/// Kết quả của câu hỏng vì `e`: huỷ thì thành câu `cancelled`, lỗi khác là `sqlError`.
pub fn failed_statement(
    index: usize,
    sql: &str,
    start: std::time::Instant,
    e: DbError,
) -> StatementResult {
    if e.code == CANCELLED {
        cancelled_statement(index, sql, start)
    } else {
        statement_error(index, sql, start, e.message)
    }
}

/// Thay kết quả câu cuối bằng câu `cancelled`, giữ thời gian đã chạy.
pub fn cancel_last(out: &mut [StatementResult]) {
    if let Some(last) = out.last_mut() {
        let mut cut = cancelled_statement(last.index, &last.sql, std::time::Instant::now());
        cut.elapsed_ms = last.elapsed_ms;
        *last = cut;
    }
}

/// Theo dõi script đã ghi (và commit) được gì chưa.
pub struct WriteLog {
    /// Có câu ghi trong transaction chưa commit.
    pending: bool,
    pub wrote: bool,
}

impl WriteLog {
    /// `in_tx`: transaction mở từ trước, không biết đã ghi gì nên coi là có.
    pub fn new(in_tx: bool) -> Self {
        Self {
            pending: in_tx,
            wrote: false,
        }
    }

    /// Ghi nhận một câu server đã xác nhận xong; `rows_affected` = `None` là không biết.
    pub fn record(
        &mut self,
        text: &str,
        is_write: bool,
        in_tx_after: bool,
        rows_affected: Option<i64>,
    ) {
        let (first, _) = first_words(text);
        let is = |kw: &str| first.eq_ignore_ascii_case(kw);
        // DML đổi 0 dòng không ghi gì.
        let dml = ["insert", "update", "delete", "merge", "replace"];
        if is_write && !(rows_affected == Some(0) && dml.into_iter().any(is)) {
            self.pending = true;
        }
        if in_tx_after {
            return;
        }
        self.wrote |= self.pending && !is("rollback") && !is("abort");
        self.pending = false;
    }
}

/// Câu có thể đổi dữ liệu hay schema không.
pub fn is_write(text: &str) -> bool {
    if is_cancel_safe(text) {
        return false;
    }
    let (first, _) = first_words(text);
    let other = ["call", "do", "replace", "rename", "load"];
    has_write_keyword(text) || other.iter().any(|kw| first.eq_ignore_ascii_case(kw))
}

/// `wrote` của cả script, tính từ kết quả cuối cùng: chỉ các câu trước câu lỗi/huỷ đầu tiên là
/// server đã xác nhận. `open_before`: đang trong transaction trước khi chạy script.
pub fn committed_write(open_before: bool, statements: &[StatementResult]) -> bool {
    let mut in_tx = open_before;
    let mut log = WriteLog::new(open_before);
    for statement in statements.iter().take_while(|s| s.error.is_none()) {
        track_tx(&mut in_tx, &statement.sql);
        log.record(
            &statement.sql,
            is_write(&statement.sql),
            in_tx,
            statement.rows_affected,
        );
    }
    log.wrote
}

/// Script đã chạy xong phần của mình mà request bị huỷ, câu cuối còn cursor: bỏ cursor. Lệnh
/// người dùng chạy giữ trang đầu nếu `settle` xác nhận được câu đã xong, còn lại là `cancelled`.
/// Gọi SAU `Running::done`.
pub async fn settle_cancelled<C: Cursor>(
    out: &mut [StatementResult],
    held: Option<C>,
    wait: &CancelWait<'_>,
) -> Option<C> {
    let held = held?;
    if !wait.is_cancelled() {
        return Some(held);
    }
    if !wait.is_user() {
        held.abandon().await;
        cancel_last(out);
    } else if !held.settle(wait).await {
        cancel_last(out);
    } else if let Some(last) = out.last_mut() {
        last.cursor_id = None;
        last.truncated = Some(true);
    }
    None
}

#[cfg(test)]
#[path = "../../tests/unit/drivers/cancel_wait.rs"]
mod tests;
