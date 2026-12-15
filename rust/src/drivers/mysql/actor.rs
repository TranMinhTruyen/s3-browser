//! Actor của một connection MySQL/MariaDB: nhận lệnh tuần tự, chạy từng câu SQL, giữ cursor
//! (result set của câu cuối còn dữ liệu) giữa các lệnh `fetch`.
//!
//! Vị trí trong luồng: `mysql::open` dựng actor bằng `drivers::actor::spawn_actor`; `dispatch::ask`
//! gửi `Cmd` qua kênh `mpsc`; vòng `actor::run` nhận lệnh rồi gọi `impl Driver for Session` ở file
//! này, kết quả trả qua kênh `oneshot` trong `Job`. Chỉ actor này chạm vào `Conn` nên không cần
//! khoá (giống `postgres::actor`).
//!
//! Mỗi câu chạy bằng `query_iter` (giao thức text) và trả `QueryResult`: đó chính là cursor,
//! mỗi trang đọc tiếp từ nó, không nạp cả kết quả vào RAM. Một câu có thể sinh nhiều result set
//! (`CALL` thủ tục có nhiều `SELECT`), mỗi set thành một `StatementResult` cùng `index`.
//!
//! Huỷ: `s3b_cancel` gọi `MySqlInterrupt` (mở connection phụ gửi `KILL QUERY`). Khác
//! `tokio-postgres`, các future của `mysql_async` KHÔNG an toàn nếu bị bỏ dở giữa chừng (thả
//! `query_iter` khi đang đọc mô tả cột làm gói tin sau đó bị hiểu sai), nên `drive` không bao giờ
//! thả future đang chạy: khi request bị huỷ nó chờ tiếp cho server kết thúc câu (sau `KILL`
//! là gần như tức thì). Quá hạn mà vẫn chưa xong thì đánh dấu connection hỏng.
//!
//! Khái niệm Rust xuất hiện ở đây:
//! - `Pin<&mut F>` / `std::pin::pin!`: giữ một future cố định tại chỗ trên stack để poll nhiều
//!   lần (và poll lại sau khi `select!` bỏ nhánh khác) mà không di chuyển hay thả nó.
//! - `now_or_never`: poll một future đúng một lần; có kết quả sẵn thì lấy, chưa thì bỏ qua (đường
//!   nhanh khi dòng đã nằm sẵn trong buffer, tránh tốn công đăng ký chờ).
//! - Lifetime `'c`: `QueryResult<'c, ..>` mượn `&'c mut Conn`, nên cursor không sống lâu hơn
//!   `Session` và compiler buộc ta không dùng `Conn` cho câu khác khi cursor còn đó.
//! - `tokio::select!`: chờ nhiều future cùng lúc, cái nào xong trước thắng, các cái còn lại bị bỏ.

use super::value::{Kind, column_kind, convert_row, type_name};
use super::{Shared, error_text, kill_query, schema};
use crate::context::CancelSignal;
use crate::drivers::actor::{Driver, Methods, Running};
use crate::drivers::commit::{self, Param, Planned};
use crate::drivers::common::{
    Cursor, Limits, Page, PageBuilder, Peeked, affected_statement, cancelled, is_cancel_safe,
    millis_between, rows_statement, statement_error, track_tx,
};
use crate::drivers::foreign_key;
use crate::drivers::split_sql::{Dialect, split};
use crate::protocol::{
    CANCELLED, CONN_NOT_FOUND, Column, CommitParams, CommitResult, CreateForeignKeyParams,
    CreateForeignKeyResult, DbError, DbResult, ListDatabasesResult, SQL_ERROR,
    SchemaMetadataParams, SchemaMetadataResult, SchemaTreeResult, StatementResult, TABLE_NOT_FOUND,
    TableInfoResult, TableParams, TableRowsParams,
};
use futures_util::FutureExt;
use mysql_async::prelude::Queryable;
use mysql_async::{Conn, Params, QueryResult, TextProtocol, Value};
use std::future::Future;
use std::pin::pin;
use std::sync::Arc;
use std::time::{Duration, Instant};

/// Đợi lệnh `COM_QUIT` gửi xong tối đa bao lâu khi đóng, quá hạn thì bỏ connection.
const CLOSE_TIMEOUT: Duration = Duration::from_secs(2);
/// Thời gian đọc bỏ nhanh phần còn lại của cursor trước khi quyết định `KILL` câu phía server.
const QUICK_DRAIN: Duration = Duration::from_millis(50);
/// Đọc bỏ phần dòng còn lại của cursor bị bỏ tối đa bao lâu (câu không huỷ được, ví dụ `CALL`
/// ghi dữ liệu, vẫn chạy hết phía server).
const DRAIN_TIMEOUT: Duration = Duration::from_secs(30);
/// Sau khi request bị huỷ, chờ tối đa bao lâu cho server kết thúc câu đang chạy (đã bị `KILL`).
const CANCEL_GRACE: Duration = Duration::from_secs(10);

/// Connection đang mở cùng trạng thái cần để huỷ câu đang chạy.
pub struct Session {
    conn: Conn,
    shared: Arc<Shared>,
    /// Người dùng đang trong transaction tự mở (`BEGIN`...): khi bỏ cursor trong đó chỉ đọc bỏ
    /// chứ không `KILL`, cho nhất quán với PostgreSQL.
    in_tx: bool,
}

impl Session {
    pub fn new(conn: Conn, shared: Arc<Shared>) -> Self {
        Self {
            conn,
            shared,
            in_tx: false,
        }
    }
}

/// Lỗi của `mysql_async` thành `DbError`: `cancelled` nếu request bị huỷ (server báo "Query
/// execution was interrupted" sau `KILL`), ngược lại `sqlError` với thông báo của server.
fn db_error(e: &mysql_async::Error, cancel: &CancelSignal) -> DbError {
    if cancel.is_cancelled() {
        cancelled()
    } else {
        DbError::new(SQL_ERROR, error_text(e))
    }
}

/// Chạy `fut` tới khi xong. Request bị huỷ giữa chừng thì KHÔNG thả `fut` (xem đầu file) mà chờ
/// tối đa `CANCEL_GRACE` cho nó kết thúc rồi trả kết quả của nó: lỗi thì thành `cancelled`, còn
/// `Ok` (câu kịp xong trước `KILL`) thì giữ nguyên để người gọi không mất cursor đã mở; người
/// gọi tự kiểm cờ huỷ. Quá hạn thì đánh dấu connection hỏng. Lỗi "fatal" của thư viện (mạng đứt,
/// giao thức lệch, `LOAD DATA LOCAL` khi MariaDB đòi file...) cũng làm connection hỏng: các
/// lệnh sau báo "connection is broken" thay vì lỗi khó hiểu của thư viện.
pub(super) async fn drive<T>(
    fut: impl Future<Output = mysql_async::Result<T>>,
    cancel: &CancelSignal,
    shared: &Shared,
) -> DbResult<T> {
    let fail = |e: mysql_async::Error| {
        if e.is_fatal() {
            shared.mark_broken();
        }
        db_error(&e, cancel)
    };
    let mut fut = pin!(fut);
    // Đường nhanh: dòng đã có trong buffer thì lấy luôn, không cần `select!`.
    // `as_mut()` mượn lại `Pin<&mut>` nên `now_or_never` không thả `fut`.
    if let Some(r) = fut.as_mut().now_or_never() {
        return r.map_err(fail);
    }
    tokio::select! {
        // `biased`: kiểm huỷ trước, để request đã huỷ không bị coi là thành công.
        biased;
        () = cancel.cancelled() => {}
        r = fut.as_mut() => return r.map_err(fail),
    }
    match tokio::time::timeout(CANCEL_GRACE, fut).await {
        Ok(r) => r.map_err(fail),
        Err(_) => {
            shared.mark_broken();
            Err(cancelled())
        }
    }
}

/// Đổi `u64` số dòng bị ảnh hưởng sang `i64` của giao thức, tràn thì lấy giá trị lớn nhất.
fn affected(n: u64) -> i64 {
    i64::try_from(n).unwrap_or(i64::MAX)
}

/// Cursor đang mở của một result set có dòng.
pub struct Held<'c> {
    cursor_id: u64,
    /// Kết quả đang đọc dở; `None` sau khi `abandon` lấy đi.
    qr: Option<QueryResult<'c, 'static, TextProtocol>>,
    /// Cách hiển thị từng cột của set này.
    kinds: Vec<Kind>,
    /// Huỷ phía server khi bỏ cursor còn dòng có an toàn không (xem `is_cancel_safe`).
    cancel_safe: bool,
    /// Đã đọc hết dòng của set này (hoặc set lỗi): không còn gì để đọc bỏ ngoài các set sau.
    finished: bool,
    /// Dòng (hoặc lỗi) đã đọc trước khi trang đầy, dùng làm đầu trang sau.
    peeked: Option<Peeked>,
    /// Lúc nhận được phản hồi đầu tiên (dòng đầu hoặc kết thúc), cho `firstRowMs`.
    first_row_at: Option<Instant>,
    shared: Arc<Shared>,
}

impl Held<'_> {
    /// Đọc một trang, KHÔNG đánh dấu `busy` (người gọi lo: `statement` hoặc `next_page`).
    /// Khi bật `bench-timing`, thời gian chờ dòng và thời gian đổi ô được cộng vào `page`.
    async fn read_page(&mut self, limits: Limits, cancel: &CancelSignal) -> DbResult<Page> {
        let mut page = PageBuilder::resume(limits, self.peeked.take())?;
        let mut done = self.finished;
        // Đọc cả khi trang đã đầy: dòng thừa đó là dòng đọc trước, cho biết set đã hết chưa.
        while !done {
            if cancel.is_cancelled() {
                return Err(cancelled());
            }
            let Some(qr) = self.qr.as_mut() else { break };
            #[cfg(feature = "bench-timing")]
            let waited = Instant::now();
            let item = drive(qr.next(), cancel, &self.shared).await;
            #[cfg(feature = "bench-timing")]
            page.add_read(waited.elapsed());
            self.first_row_at.get_or_insert_with(Instant::now);
            match item {
                Ok(Some(row)) => {
                    #[cfg(feature = "bench-timing")]
                    let converting = Instant::now();
                    let cells = convert_row(row, &self.kinds);
                    #[cfg(feature = "bench-timing")]
                    page.add_convert(converting.elapsed());
                    if page.is_full() {
                        self.peeked = Some(Ok(cells));
                        break;
                    }
                    page.push(cells);
                }
                Ok(None) => {
                    self.finished = true;
                    done = true;
                }
                Err(e) => {
                    // Lỗi của server hoặc mạng: set đã kết thúc, không còn gì để đọc bỏ.
                    self.finished = true;
                    // Trang đã đầy thì trả trang trước, lỗi báo ở lần fetch sau.
                    if page.is_full() && e.code != CANCELLED {
                        self.peeked = Some(Err(e));
                        break;
                    }
                    return Err(e);
                }
            }
        }
        Ok(page.finish(done))
    }
}

/// `Held` là cursor của driver: mỗi trang đọc tiếp từ result set đang mở.
impl Cursor for Held<'_> {
    fn id(&self) -> u64 {
        self.cursor_id
    }

    async fn next_page(&mut self, limits: Limits, cancel: &CancelSignal) -> DbResult<Page> {
        let shared = self.shared.clone();
        // `_op` giữ cờ `busy` bật tới hết hàm: trong lúc đó `s3b_cancel` mới `KILL` được.
        let _op = shared.begin(cancel)?;
        self.read_page(limits, cancel).await
    }

    /// Bỏ cursor: đọc bỏ phần còn lại (kể cả các result set sau) để connection yên tĩnh trước
    /// khi nhận lệnh kế tiếp, nếu không `mysql_async` sẽ làm việc đó (và báo lỗi nếu có) ở câu
    /// sau. Câu huỷ được (xem `is_cancel_safe`) mà chưa hết trong `QUICK_DRAIN` thì `KILL` rồi
    /// đọc tiếp. Đọc nhanh trước vì kết quả nhỏ đã nằm sẵn trong buffer: `KILL` lúc đó là thừa
    /// và có thể trúng lệnh kế tiếp.
    async fn abandon(mut self) {
        let Some(qr) = self.qr.take() else { return };
        if self.shared.is_broken() {
            return;
        }
        let mut drain = pin!(qr.drop_result());
        if !self.finished && self.cancel_safe {
            if tokio::time::timeout(QUICK_DRAIN, drain.as_mut())
                .await
                .is_ok()
            {
                return;
            }
            kill_query(&self.shared, None).await;
        }
        // Không thả `drain` giữa chừng (xem đầu file): quá hạn thì coi connection là hỏng.
        if tokio::time::timeout(DRAIN_TIMEOUT, drain).await.is_err() {
            self.shared.mark_broken();
        }
    }
}

/// MySQL và MariaDB hỗ trợ đủ cả 4 lệnh không bắt buộc.
impl Driver for Session {
    type Cursor<'a> = Held<'a>;
    type RowsCursor<'a> = Held<'a>;

    const METHODS: Methods = Methods {
        table_rows: true,
        schema_tree: true,
        table_info: true,
        list_databases: true,
        commit: true,
        schema_metadata: true,
        create_foreign_key: true,
    };

    /// Connection đã hỏng thì từ chối `execute` ngay (schema và `tableRows` kiểm riêng ở `schema.rs`).
    fn refuse_execute(&self) -> Option<DbError> {
        self.shared.is_broken().then(broken)
    }

    async fn execute<'a>(
        &'a mut self,
        sql: &str,
        limits: Limits,
        cancel: &CancelSignal,
        cursor_id: u64,
        running: &Running,
    ) -> (DbResult<Vec<StatementResult>>, Option<Held<'a>>) {
        let (res, held) = execute(self, sql, limits, cancel, cursor_id).await;
        // Gỡ `running` TRƯỚC khi kiểm cờ huỷ: từ đây `cancel` không gọi interrupt nữa.
        running.done();
        drop_if_cancelled(res, held, cancel).await
    }

    async fn table_rows<'a>(
        &'a mut self,
        p: &TableRowsParams,
        cancel: &CancelSignal,
        cursor_id: u64,
        running: &Running,
    ) -> (DbResult<StatementResult>, Option<Held<'a>>) {
        let (res, held) = table_rows(self, p, cancel, cursor_id).await;
        running.done();
        drop_if_cancelled(res, held, cancel).await
    }

    async fn schema_tree(&mut self, cancel: &CancelSignal) -> DbResult<SchemaTreeResult> {
        schema::schema_tree(&mut self.conn, &self.shared, cancel).await
    }

    async fn table_info(
        &mut self,
        p: &TableParams,
        cancel: &CancelSignal,
    ) -> DbResult<TableInfoResult> {
        schema::table_info(&mut self.conn, &self.shared, cancel, &p.schema, &p.table).await
    }

    async fn schema_metadata(
        &mut self,
        p: &SchemaMetadataParams,
        cancel: &CancelSignal,
    ) -> DbResult<SchemaMetadataResult> {
        schema::schema_metadata(&mut self.conn, &self.shared, cancel, p.schema.as_deref()).await
    }

    async fn list_databases(&mut self, cancel: &CancelSignal) -> DbResult<ListDatabasesResult> {
        schema::list_databases(&mut self.conn, &self.shared, cancel).await
    }

    async fn commit(&mut self, p: &CommitParams, cancel: &CancelSignal) -> DbResult<CommitResult> {
        let info =
            schema::table_info(&mut self.conn, &self.shared, cancel, &p.schema, &p.table).await?;
        let planned = commit::plan(
            commit::Dialect::MySql,
            schema::quote_ident,
            p,
            &info.columns,
        )?;
        commit_planned(self, &planned, cancel).await
    }

    async fn create_foreign_key(
        &mut self,
        p: &CreateForeignKeyParams,
        cancel: &CancelSignal,
    ) -> DbResult<CreateForeignKeyResult> {
        let sql = foreign_key::build_sql(commit::Dialect::MySql, p, schema::quote_ident)?;
        if !p.dry_run {
            exec_simple(self, &sql, cancel).await?;
        }
        Ok(CreateForeignKeyResult { sql })
    }

    async fn close(self) {
        shutdown(self).await;
    }
}

/// Chạy `planned` trong một transaction: một câu lỗi hoặc không đúng 1 dòng thì rollback và báo
/// `failure`. Huỷ giữa chừng thì rollback rồi trả `cancelled`.
async fn commit_planned(
    session: &mut Session,
    planned: &[Planned],
    cancel: &CancelSignal,
) -> DbResult<CommitResult> {
    let total = planned.len();
    if total == 0 {
        return Ok(CommitResult::committed(0));
    }
    let shared = session.shared.clone();
    exec_simple(session, "START TRANSACTION", cancel).await?;
    for p in planned {
        let step = match &p.error {
            Some(msg) => Err(DbError::new(SQL_ERROR, msg.clone())),
            None => run_planned(session, p, cancel).await,
        };
        let failure = match step {
            Ok(1) => continue,
            Ok(n) => p.failure(commit::row_count_message(n)),
            Err(e) if e.code == CANCELLED => {
                rollback(session, cancel, &shared).await;
                return Err(e);
            }
            Err(e) => p.failure(e.message),
        };
        rollback(session, cancel, &shared).await;
        return Ok(CommitResult::rolled_back(total, failure));
    }
    // Lỗi lúc COMMIT (ví dụ khoá hoãn kiểm) thì server đã huỷ giao dịch; ROLLBACK thêm cho chắc.
    if let Err(e) = exec_simple(session, "COMMIT", cancel).await {
        rollback(session, cancel, &shared).await;
        return Err(e);
    }
    Ok(CommitResult::committed(total))
}

/// ROLLBACK không bắt lỗi: connection hỏng thì `drive` đã đánh dấu `broken`.
async fn rollback(session: &mut Session, cancel: &CancelSignal, shared: &Shared) {
    let _ = drive(session.conn.query_drop("ROLLBACK"), cancel, shared).await;
}

/// Chạy câu điều khiển transaction (không tham số).
async fn exec_simple(session: &mut Session, sql: &str, cancel: &CancelSignal) -> DbResult<()> {
    if session.shared.is_broken() {
        return Err(broken());
    }
    let shared = session.shared.clone();
    let _op = shared.begin(cancel)?;
    drive(session.conn.query_drop(sql), cancel, &shared).await
}

/// Chạy một câu của `commit` (giao thức nhị phân, mọi giá trị bind), trả số dòng khớp. UPDATE lấy
/// `Rows matched` trong `info` của gói OK: `affected_rows` không đếm dòng được ghi lại đúng giá
/// trị cũ (không bật `CLIENT_FOUND_ROWS` vì nó đổi `rowsAffected` của tab SQL).
async fn run_planned(session: &mut Session, p: &Planned, cancel: &CancelSignal) -> DbResult<u64> {
    if session.shared.is_broken() {
        return Err(broken());
    }
    let shared = session.shared.clone();
    let _op = shared.begin(cancel)?;
    let params: Vec<Value> = p
        .params
        .iter()
        .map(|v| match v {
            Param::Null => Value::NULL,
            Param::Text(s) => Value::Bytes(s.as_bytes().to_vec()),
            Param::Bytes(b) => Value::Bytes(b.clone()),
        })
        .collect();
    let conn = &mut session.conn;
    drive(
        conn.exec_drop(p.sql.as_str(), Params::from(params)),
        cancel,
        &shared,
    )
    .await?;
    let matched = (p.kind == "update")
        .then(|| rows_matched(&conn.info()))
        .flatten();
    Ok(matched.unwrap_or_else(|| conn.affected_rows()))
}

/// `Rows matched: 1  Changed: 0  Warnings: 0` -> 1.
fn rows_matched(info: &str) -> Option<u64> {
    let rest = info.split("Rows matched:").nth(1)?;
    rest.split_whitespace().next()?.parse().ok()
}

/// Lỗi khi connection đã hỏng (xem `Shared::broken`): người dùng cần mở lại connection.
pub(super) fn broken() -> DbError {
    DbError::new(CONN_NOT_FOUND, "connection is broken, reconnect")
}

/// `SELECT * FROM <schema>.<table>` dùng chung đường đọc dòng và cursor với `execute`.
/// Kiểm table tồn tại trước để báo `tableNotFound`; tên được `quote_ident` nên không chèn được SQL.
async fn table_rows<'s>(
    session: &'s mut Session,
    p: &TableRowsParams,
    cancel: &CancelSignal,
    cursor_id: u64,
) -> (DbResult<StatementResult>, Option<Held<'s>>) {
    match schema::table_kind(
        &mut session.conn,
        &session.shared,
        cancel,
        &p.schema,
        &p.table,
    )
    .await
    {
        Ok(Some(_)) => {}
        Ok(None) => {
            return (
                Err(DbError::new(TABLE_NOT_FOUND, "table does not exist")),
                None,
            );
        }
        Err(e) => return (Err(e), None),
    }
    let sql = format!(
        "SELECT * FROM {}.{}",
        schema::quote_ident(&p.schema),
        schema::quote_ident(&p.table)
    );
    let limits = Limits::new(p.page_size, p.max_page_bytes);
    let (res, held) = execute(session, &sql, limits, cancel, cursor_id).await;
    // Lấy câu đầu tiên; lỗi của câu đó thành lỗi cả request.
    let first = res.and_then(|statements| match statements.into_iter().next() {
        Some(s) => match s.error {
            Some(err) => Err(err),
            None => Ok(s),
        },
        None => Err(DbError::internal("no statement result")),
    });
    (first, held)
}

/// Đóng connection: gửi `COM_QUIT` rồi đóng socket, quá hạn thì bỏ. Luôn gọi `disconnect` kể cả
/// khi connection hỏng: nó đặt cờ `disconnected` trước khi đọc, nên `Conn` bị thả sau đó không
/// spawn task `cleanup_for_pool` đọc bỏ không timeout (rò task và TCP).
async fn shutdown(session: Session) {
    let _ = tokio::time::timeout(CLOSE_TIMEOUT, session.conn.disconnect()).await;
}

/// Xử lý race giữa `s3b_cancel` và lúc request vừa đọc xong trang: `KILL` đã gửi đi có thể làm
/// cursor lỗi ở lần `fetch` sau (hoặc bị bỏ lỡ). Cờ huỷ đã bật mà còn giữ cursor thì bỏ cursor
/// ngay và trả `cancelled`. Gọi SAU `set_running(id, 0)`.
async fn drop_if_cancelled<'c, T>(
    res: DbResult<T>,
    held: Option<Held<'c>>,
    cancel: &CancelSignal,
) -> (DbResult<T>, Option<Held<'c>>) {
    match held {
        Some(held) if cancel.is_cancelled() => {
            held.abandon().await;
            (Err(cancelled()), None)
        }
        other => (res, other),
    }
}

/// Kết thúc của một câu trong `execute`.
enum Step {
    /// Câu chạy xong, chạy câu kế tiếp.
    Continue,
    /// Câu lỗi (đã ghi vào kết quả): các câu sau không chạy.
    Stop,
    /// Request bị huỷ.
    Cancelled(DbError),
}

/// Chạy lần lượt các câu trong `sql`, dừng ở câu lỗi đầu tiên (lỗi từng câu nằm trong
/// `StatementResult.error`, không làm hỏng cả request). Câu cuối có dòng còn dư thì trả cursor
/// để actor giữ; câu có dòng nhưng không phải câu cuối chỉ lấy trang đầu (`truncated`).
/// Lỗi cấp request (`Err`) chỉ dành cho huỷ.
///
/// Câu cuối tách khỏi vòng lặp vì chỉ câu đó mới trả cursor mượn `session.conn`: compiler không
/// cho trả một khoản mượn từ bên trong vòng lặp khi nó có thể còn sống sang vòng sau.
async fn execute<'s>(
    session: &'s mut Session,
    sql: &str,
    limits: Limits,
    cancel: &CancelSignal,
    cursor_id: u64,
) -> (DbResult<Vec<StatementResult>>, Option<Held<'s>>) {
    let ranges = split(Dialect::MySql, sql);
    let Some(last) = ranges.len().checked_sub(1) else {
        return (Ok(Vec::new()), None);
    };
    let mut out: Vec<StatementResult> = Vec::with_capacity(ranges.len());
    let run = Run {
        limits,
        cancel,
        cursor_id,
    };
    for (index, range) in ranges[..last].iter().enumerate() {
        let (step, _) = statement(session, &sql[range.clone()], index, &run, false, &mut out).await;
        match step {
            Step::Continue => {}
            Step::Stop => return (Ok(out), None),
            Step::Cancelled(e) => return (Err(e), None),
        }
    }
    let (step, held) = statement(
        session,
        &sql[ranges[last].clone()],
        last,
        &run,
        true,
        &mut out,
    )
    .await;
    match step {
        Step::Continue | Step::Stop => (Ok(out), held),
        Step::Cancelled(e) => (Err(e), held),
    }
}

/// Tham số chung của mọi câu trong một request.
struct Run<'a> {
    limits: Limits,
    cancel: &'a CancelSignal,
    cursor_id: u64,
}

/// Chạy một câu và ghi kết quả (mỗi result set một `StatementResult`) vào `out`. `keep` cho
/// phép trả cursor (chỉ câu cuối).
async fn statement<'s>(
    session: &'s mut Session,
    text: &str,
    index: usize,
    run: &Run<'_>,
    keep: bool,
    out: &mut Vec<StatementResult>,
) -> (Step, Option<Held<'s>>) {
    let cancel = run.cancel;
    let start = Instant::now();

    // Cancel an toàn hay không phụ thuộc trạng thái transaction TRƯỚC câu này.
    let cancel_safe = !session.in_tx && is_cancel_safe(text);
    track_tx(&mut session.in_tx, text);
    let shared = session.shared.clone();
    let op = match shared.begin(cancel) {
        Ok(op) => op,
        Err(e) => return (Step::Cancelled(e), None),
    };
    let mut qr = match drive(session.conn.query_iter(text.to_owned()), cancel, &shared).await {
        Ok(qr) => qr,
        Err(e) if e.code == CANCELLED => return (Step::Cancelled(e), None),
        Err(e) => {
            out.push(statement_error(index, text, start, e.message));
            return (Step::Stop, None);
        }
    };

    // Mỗi vòng xử lý một result set. Set không có dòng (`UPDATE`...) thành `affected`; set có
    // dòng thành `rows`. `CALL` thủ tục kết thúc bằng một gói OK không có dòng: bỏ qua nếu
    // trước đó câu đã có set có dòng.
    let mut produced_rows = false;
    loop {
        let columns: Vec<Column> = qr
            .columns_ref()
            .iter()
            .map(|c| Column {
                name: c.name_str().into_owned(),
                ty: type_name(c).to_owned(),
            })
            .collect();
        if columns.is_empty() {
            let last_set = qr.is_empty();
            if !produced_rows {
                let n = affected(qr.affected_rows());
                out.push(affected_statement(index, text.to_owned(), n, start));
            }
            if last_set {
                break;
            }
            // Sang set kế tiếp (`next` trả `None` vì set này không có dòng).
            if let Err(e) = drive(qr.next(), cancel, &shared).await {
                return (fail(out, index, text, start, e), None);
            }
            continue;
        }

        produced_rows = true;
        let kinds = qr.columns_ref().iter().map(column_kind).collect();
        let mut held = Held {
            cursor_id: run.cursor_id,
            qr: Some(qr),
            kinds,
            cancel_safe,
            finished: false,
            peeked: None,
            first_row_at: None,
            shared: shared.clone(),
        };
        match held.read_page(run.limits, cancel).await {
            Ok(page) => {
                let done = page.done;
                let keep_cursor = keep && !done;
                let mut res = rows_statement(
                    index,
                    text.to_owned(),
                    columns,
                    page,
                    keep_cursor.then_some(run.cursor_id),
                    start,
                );
                res.first_row_ms = held.first_row_at.map(|t| millis_between(start, t));
                out.push(res);
                if keep_cursor {
                    drop(op);
                    return (Step::Continue, Some(held));
                }
                // Hết dòng: lấy lại `QueryResult` để đọc các set sau. Còn dòng (kết quả bị cắt):
                // bỏ cả câu, các set sau không được đọc.
                if !held.finished {
                    held.abandon().await;
                    return (Step::Continue, None);
                }
                match held.qr.take() {
                    Some(next) => qr = next,
                    None => return (Step::Continue, None),
                }
                if qr.is_empty() {
                    break;
                }
            }
            // Lỗi của server/mạng: set đã kết thúc (`finished`), thả `held` là đủ.
            Err(e) => {
                if e.code == CANCELLED {
                    held.abandon().await;
                }
                return (fail(out, index, text, start, e), None);
            }
        }
    }

    // Đọc nốt phần còn lại (gói OK cuối của `CALL`, hoặc lỗi nằm ở set cuối) để không rơi vào
    // câu sau.
    match drive(qr.drop_result(), cancel, &shared).await {
        Ok(()) => (Step::Continue, None),
        Err(e) if e.code == CANCELLED => (Step::Cancelled(e), None),
        Err(e) => {
            out.push(statement_error(index, text, start, e.message));
            (Step::Stop, None)
        }
    }
}

/// Ghi lỗi của câu vào `out` (hoặc trả huỷ).
fn fail(
    out: &mut Vec<StatementResult>,
    index: usize,
    text: &str,
    start: Instant,
    e: DbError,
) -> Step {
    if e.code == CANCELLED {
        return Step::Cancelled(e);
    }
    out.push(statement_error(index, text, start, e.message));
    Step::Stop
}

#[cfg(test)]
#[path = "../../../tests/unit/drivers/mysql/actor.rs"]
mod tests;
