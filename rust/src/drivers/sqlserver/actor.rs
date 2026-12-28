//! Actor của một connection SQL Server: nhận lệnh tuần tự, chạy từng batch SQL, giữ cursor
//! (result set của batch cuối còn dữ liệu) giữa các lệnh `fetch`.
//!
//! Vị trí trong luồng: `sqlserver::open` dựng actor bằng `drivers::actor::spawn_actor`;
//! `dispatch::ask` gửi `Cmd` qua kênh `mpsc`; vòng `actor::run` nhận lệnh rồi gọi `impl Driver for
//! Session` ở file này, kết quả trả qua kênh `oneshot` trong `Job`. Chỉ actor này chạm vào `Client`
//! nên không cần khoá (giống `postgres::actor`, `mysql::actor`).
//!
//! Mỗi batch chạy bằng `simple_query` và trả `QueryStream`: một dòng chảy gồm `Metadata` (mô tả
//! cột của một result set) rồi các `Row`, lặp lại cho từng result set. Stream chính là cursor:
//! mỗi trang đọc tiếp từ nó, không nạp cả kết quả vào RAM. `GO` do ta tách (`split_sql`), vì
//! `GO` không phải lệnh T-SQL mà là dấu phân cách của công cụ như `sqlcmd`/SSMS.
//!
//! Điều cần biết về `tiberius`:
//! - Lỗi của server (`RAISERROR`, `1/0`, bảng không tồn tại...) KHÔNG nằm trong dòng chảy mà
//!   hiện ra ở cuối stream dưới dạng `Err(Server)`, khi cả batch đã được đọc hết. Nên connection
//!   vẫn sạch sau lỗi kiểu này. Lỗi khác (mạng, giao thức) làm connection hỏng.
//! - Số dòng bị ảnh hưởng (`UPDATE`...) bị `tiberius` bỏ đi. Với batch không có result set ta hỏi
//!   thêm `SELECT @@ROWCOUNT` (một vòng mạng nữa), kết quả là của câu cuối trong batch.
//! - Thả `Client` hay stream khi đang đọc dở giữa một token làm connection lệch pha. Vì vậy mọi
//!   chỗ phải bỏ dở (huỷ, quá hạn, bỏ cursor) đều bật cờ `stale`, và actor nối lại connection mới
//!   (xem `Session::release_if_stale`). Đó cũng là cách huỷ (Q23=A): đóng TCP thì server dừng câu
//!   đang chạy và rollback transaction.
//!
//! Khái niệm Rust xuất hiện ở đây:
//! - `Pin<&mut F>` / `std::pin::pin!`: giữ một future cố định tại chỗ trên stack để poll nhiều
//!   lần (và poll lại sau khi `select!` bỏ nhánh khác) mà không di chuyển nó.
//! - `now_or_never`: poll một future đúng một lần; có kết quả sẵn thì lấy, chưa thì bỏ qua (đường
//!   nhanh khi dòng đã nằm sẵn trong buffer, tránh tốn công đăng ký chờ).
//! - Lifetime `'s`: `QueryStream<'s>` mượn `&'s mut Client`, nên cursor không sống lâu hơn
//!   `Session` và compiler buộc ta không dùng `Client` cho câu khác khi cursor còn đó. Vì cùng lý
//!   do, ở chỗ nào còn một `Held` sống thì không được đụng vào `Session` (xem `run`).
//! - `AtomicBool`: cờ đọc/ghi được từ nhiều chỗ không cần khoá (`Held` và `Session` cùng giữ).
//! - `tokio::select!`: chờ nhiều future cùng lúc, cái nào xong trước thắng, các cái còn lại bị bỏ.

use super::value::{Kind, column_kinds, convert_row, protocol_columns};
use super::{Conn, StaleFlag, error_text, reconnect, schema};
use crate::context::CancelSignal;
use crate::drivers::actor::{Driver, Methods, Running};
use crate::drivers::cancel_wait::{
    CancelWait, WriteLog, cancel_last, cancelled_statement, not_run_statement, push_not_run,
    settle_cancelled,
};
use crate::drivers::commit::{self, Param, Planned};
use crate::drivers::common::{
    Cursor, Limits, Page, PageBuilder, affected_statement, cancelled, has_write_keyword,
    is_cancel_safe, millis_between, rows_statement, statement_error, track_tx, words,
};
use crate::drivers::foreign_key;
use crate::drivers::split_sql::{Dialect, split};
use crate::protocol::{
    CANCELLED, CommitParams, CommitResult, CountRowsResult, CreateForeignKeyParams,
    CreateForeignKeyResult, DbError, DbResult, ExecuteResult, ListDatabasesResult, OPEN_FAILED,
    SQL_ERROR, SchemaMetadataParams, SchemaMetadataResult, SchemaTreeResult, StatementResult,
    TABLE_NOT_FOUND, TableInfoResult, TableParams, TableRowsParams, TableStatsResult,
};
use futures_util::TryStreamExt;
use std::borrow::Cow;
use std::future::Future;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};
use tiberius::error::Error as TdsError;
use tiberius::{ColumnData, Config, QueryItem, QueryStream, ResultMetadata, ToSql};

/// Thời gian đọc bỏ nhanh phần còn lại của cursor trước khi quyết định bỏ connection.
const QUICK_DRAIN: Duration = Duration::from_millis(50);
/// Đọc bỏ phần còn lại của cursor bị bỏ tối đa bao lâu khi không được phép huỷ (đang trong
/// transaction hoặc câu có thể ghi dữ liệu); quá hạn thì bỏ connection (mất transaction).
const DRAIN_TIMEOUT: Duration = Duration::from_secs(30);
/// Chờ `SELECT @@ROWCOUNT` tối đa bao lâu; quá hạn thì không báo số dòng và nối lại connection.
const COUNT_TIMEOUT: Duration = Duration::from_secs(5);

/// Connection đang mở cùng trạng thái cần để dùng lại hoặc nối lại nó.
pub struct Session {
    /// `None` sau khi bị bỏ (stale) và chưa nối lại.
    client: Option<Conn>,
    /// `Config` đã nối thành công (kể cả mode TLS đã chọn), dùng để nối lại.
    config: Config,
    /// Người dùng đang trong transaction tự mở (`BEGIN TRAN`...): khi bỏ cursor trong đó chỉ đọc
    /// bỏ chứ không huỷ, cho nhất quán với PostgreSQL và MySQL.
    in_tx: bool,
    /// Bật khi `client` không dùng tiếp được (xem đầu file).
    stale: StaleFlag,
    /// Bật khi việc bỏ connection (nếu xảy ra) phải được báo: bỏ cursor (`Held::abandon`) hoặc
    /// người dùng huỷ (Q56). App huỷ và lỗi mạng thì không bật.
    lost: StaleFlag,
    /// `client` vừa bị bỏ lúc `lost` đang bật: lần nối lại kế tiếp phải báo mất trạng thái phiên
    /// thay vì lặng lẽ chạy câu tiếp trên database mặc định.
    reset_notice: bool,
    /// Phiên hiện tại đã chạy batch đổi trạng thái phiên (`USE`, `SET`, `#temp`, `BEGIN TRAN`,
    /// `sp_...`). Chỉ khi đó việc bỏ connection mới làm mất gì đó đáng báo cho người dùng.
    dirty: bool,
}

impl Session {
    pub fn new(client: Conn, config: Config) -> Self {
        Self {
            client: Some(client),
            config,
            in_tx: false,
            stale: StaleFlag::default(),
            lost: StaleFlag::default(),
            reset_notice: false,
            dirty: false,
        }
    }

    /// Bỏ connection nếu cờ `stale` đang bật. Thả `Client` là đóng TCP: server dừng câu đang
    /// chạy và rollback transaction đang mở (nên `in_tx` về `false`). Chỉ gọi khi không còn
    /// stream nào mượn `client`.
    fn release_if_stale(&mut self) {
        // Lấy dấu ra cả khi connection còn: lần huỷ đó không làm mất gì, không được để sót sang
        // lần bỏ connection sau (app huỷ, lỗi mạng).
        let lost = self.lost.swap(false, Ordering::AcqRel);
        if self.stale.swap(false, Ordering::AcqRel) {
            self.client = None;
            self.in_tx = false;
            // Phiên không có trạng thái thì không mất gì: nối lại im lặng.
            if lost && self.dirty {
                self.reset_notice = true;
            }
            // Phiên mới bắt đầu sạch.
            self.dirty = false;
        }
    }

    /// Bảo đảm có connection dùng được, nối lại nếu vừa bỏ. Trạng thái phiên (`USE <db>`, `SET`,
    /// bảng `#temp`, transaction) của connection cũ đã mất. Nếu connection bị bỏ vì bỏ cursor
    /// hoặc người dùng huỷ (Q56) mà phiên đã có trạng thái (`dirty`) thì nối lại xong vẫn trả
    /// `sqlError` một lần để câu của request này không chạy nhầm ngoài transaction hay trên
    /// database mặc định; phiên không có trạng thái thì chạy câu kế tiếp bình thường.
    async fn ensure_connected(&mut self, cancel: &CancelSignal) -> DbResult<()> {
        self.release_if_stale();
        if self.client.is_some() {
            return Ok(());
        }
        let conn = tokio::select! {
            biased;
            () = cancel.cancelled() => return Err(cancelled()),
            r = reconnect(&self.config) => r.map_err(|e| {
                DbError::new(OPEN_FAILED, format!("reconnect failed: {}", e.message))
            })?,
        };
        self.client = Some(conn);
        if std::mem::take(&mut self.reset_notice) {
            return Err(DbError::new(
                SQL_ERROR,
                "connection was reset (session state lost: transaction, database, #temp, SET); run again",
            ));
        }
        Ok(())
    }
}

/// Lỗi của `tiberius` thành `DbError`. Lỗi của server (stream đã đọc hết) thì connection còn
/// dùng được; lỗi khác (mạng, giao thức) thì bật `stale`.
fn db_error(e: &TdsError, stale: &AtomicBool) -> DbError {
    if !matches!(e, TdsError::Server(_)) {
        stale.store(true, Ordering::Release);
    }
    DbError::new(SQL_ERROR, error_text(e))
}

/// Chạy `fut` (một lần đọc/gửi của `tiberius`) tới khi xong. Request bị huỷ giữa chừng thì chờ
/// theo `wait` (lệnh do app sinh: không chờ); quá hạn thì thả `fut`, đánh dấu connection `stale`
/// (bỏ dở giữa token làm nó lệch pha) và trả `cancelled`.
pub(super) async fn drive<T>(
    fut: impl Future<Output = Result<T, TdsError>>,
    wait: &CancelWait<'_>,
    stale: &AtomicBool,
) -> DbResult<T> {
    let fail = |e: TdsError| {
        if wait.is_cancelled() {
            stale.store(true, Ordering::Release);
            cancelled()
        } else {
            db_error(&e, stale)
        }
    };
    match wait.run(fut).await {
        Some(r) => r.map_err(fail),
        None => {
            stale.store(true, Ordering::Release);
            Err(cancelled())
        }
    }
}

/// Đọc hết stream (bỏ dữ liệu). Lỗi mạng làm connection `stale`; lỗi server thì stream đã hết.
async fn drain(stream: &mut QueryStream<'_>, stale: &AtomicBool) {
    loop {
        match stream.try_next().await {
            Ok(Some(_)) => {}
            Ok(None) => return,
            Err(e) => {
                db_error(&e, stale);
                return;
            }
        }
    }
}

/// Cursor đang mở của một result set có dòng.
pub struct Held<'s> {
    cursor_id: u64,
    /// Stream đang đọc dở; `None` sau khi trao đi hoặc `abandon`.
    stream: Option<QueryStream<'s>>,
    /// Cách hiển thị từng cột của set này.
    kinds: Vec<Kind>,
    /// Huỷ phía server khi bỏ cursor còn dòng có an toàn không (xem `is_cancel_safe`).
    cancel_safe: bool,
    /// Cursor của câu người dùng chạy (`execute`), không phải `tableRows`.
    user: bool,
    /// Câu chỉ đọc: huỷ thì bỏ phần còn lại mà câu vẫn thành công.
    reads: bool,
    /// Đã đọc hết dòng của set này.
    finished: bool,
    /// Stream đã hết hẳn (hoặc lỗi): không còn gì để đọc bỏ.
    eof: bool,
    /// Mô tả cột của result set kế tiếp nếu set này kết thúc vì gặp nó.
    next_meta: Option<ResultMetadata>,
    /// Lỗi của server nằm ở cuối stream (xem đầu file). Nếu trang đang đọc đã có dòng thì giao
    /// trang trước, giữ lỗi ở đây để lần đọc sau (hoặc `statement`) báo, khỏi mất dòng.
    pending_error: Option<DbError>,
    /// Dòng đã đọc trước khi trang đầy, dùng làm đầu trang sau.
    peeked: Option<Vec<Option<String>>>,
    /// Lúc nhận được phản hồi đầu tiên (dòng đầu hoặc kết thúc), cho `firstRowMs`.
    first_row_at: Option<Instant>,
    stale: StaleFlag,
    /// Xem `Session::lost`.
    lost: StaleFlag,
}

impl Held<'_> {
    /// Đọc một trang. Khi bật `bench-timing`, thời gian chờ dòng và thời gian đổi ô được cộng
    /// vào `page`.
    async fn read_page(&mut self, limits: Limits, wait: &CancelWait<'_>) -> DbResult<Page> {
        if let Some(e) = self.pending_error.take() {
            return Err(e);
        }
        let mut page = PageBuilder::resume(limits, self.peeked.take().map(Ok))?;
        let mut done = self.finished;
        // Đọc cả khi trang đã đầy: dòng thừa đó là dòng đọc trước, cho biết set đã hết chưa.
        while !done {
            if wait.must_stop() {
                // Stream đang dở giữa set: bỏ connection để server dừng câu.
                self.stale.store(true, Ordering::Release);
                return Err(cancelled());
            }
            let Some(stream) = self.stream.as_mut() else {
                break;
            };
            #[cfg(feature = "bench-timing")]
            let waited = Instant::now();
            let item = drive(stream.try_next(), wait, &self.stale).await;
            #[cfg(feature = "bench-timing")]
            page.add_read(waited.elapsed());
            self.first_row_at.get_or_insert_with(Instant::now);
            match item {
                Ok(Some(QueryItem::Row(row))) => {
                    #[cfg(feature = "bench-timing")]
                    let converting = Instant::now();
                    let cells = convert_row(row, &self.kinds);
                    #[cfg(feature = "bench-timing")]
                    page.add_convert(converting.elapsed());
                    if page.is_full() {
                        self.peeked = Some(cells);
                        break;
                    }
                    page.push(cells);
                }
                // `Metadata` giữa stream = set này hết, set mới bắt đầu.
                Ok(Some(QueryItem::Metadata(meta))) => {
                    self.next_meta = Some(meta);
                    self.finished = true;
                    done = true;
                }
                Ok(None) => {
                    self.finished = true;
                    self.eof = true;
                    done = true;
                }
                Err(e) => {
                    // Lỗi của server hoặc mạng: stream đã hết (hoặc connection đã `stale`).
                    self.finished = true;
                    self.eof = true;
                    if page.is_empty() || e.code == CANCELLED {
                        return Err(e);
                    }
                    self.pending_error = Some(e);
                    return Ok(page.finish(false));
                }
            }
        }
        Ok(page.finish(done))
    }
}

/// `Held` là cursor của driver: mỗi trang đọc tiếp từ stream đang mở.
impl Cursor for Held<'_> {
    fn id(&self) -> u64 {
        self.cursor_id
    }

    fn is_user(&self) -> bool {
        self.user
    }

    async fn next_page(&mut self, limits: Limits, wait: &CancelWait<'_>) -> DbResult<Page> {
        let page = self.read_page(limits, wait).await;
        if self.user && wait.is_cancelled() {
            self.lost.store(true, Ordering::Release);
        }
        page
    }

    /// Ngoài transaction, câu chỉ đọc thì bỏ cursor như thường. Còn lại đọc bỏ tới hết theo hạn
    /// của `wait`: câu có thể ghi dữ liệu chỉ thành công khi đọc hết được.
    async fn settle(mut self, wait: &CancelWait<'_>) -> bool {
        // Câu vẫn được báo thành công nên người dùng không biết connection có thể bị bỏ (Q56).
        if wait.is_cancelled() {
            self.lost.store(true, Ordering::Release);
        }
        if self.cancel_safe {
            self.abandon().await;
            return true;
        }
        if self.pending_error.is_some() {
            return self.reads;
        }
        let Some(mut stream) = self.stream.take() else {
            return true;
        };
        if self.eof {
            return true;
        }
        let read = async {
            while stream.try_next().await?.is_some() {}
            Ok(())
        };
        match tokio::time::timeout(DRAIN_TIMEOUT, drive(read, wait, &self.stale)).await {
            Ok(drained) => drained.is_ok() || self.reads,
            Err(_) => {
                self.stale.store(true, Ordering::Release);
                self.lost.store(true, Ordering::Release);
                self.reads
            }
        }
    }

    /// Bỏ cursor: đọc bỏ phần còn lại (kể cả các result set sau) để connection yên tĩnh trước
    /// lệnh kế tiếp. Câu huỷ được (xem `is_cancel_safe`, ngoài transaction) mà chưa hết trong
    /// `QUICK_DRAIN` thì bỏ connection (đóng TCP, nối lại ở lệnh sau): nhanh hơn chờ server gửi
    /// hết dòng. Đọc nhanh trước vì kết quả nhỏ đã nằm sẵn trong buffer: bỏ connection lúc đó
    /// là thừa. Thả `next()` khi hết hạn là an toàn (chỉ thả future mượn stream, trạng thái đọc
    /// dở vẫn nằm trong stream), nên câu không huỷ được cứ đọc tiếp.
    async fn abandon(mut self) {
        let Some(mut stream) = self.stream.take() else {
            return;
        };
        if self.eof || self.stale.load(Ordering::Acquire) {
            return;
        }
        let stale = &*self.stale;
        if tokio::time::timeout(QUICK_DRAIN, drain(&mut stream, stale))
            .await
            .is_ok()
        {
            return;
        }
        if self.cancel_safe {
            self.stale.store(true, Ordering::Release);
            self.lost.store(true, Ordering::Release);
            return;
        }
        if tokio::time::timeout(DRAIN_TIMEOUT, drain(&mut stream, stale))
            .await
            .is_err()
        {
            self.stale.store(true, Ordering::Release);
            self.lost.store(true, Ordering::Release);
        }
    }
}

/// SQL Server hỗ trợ đủ cả 4 lệnh không bắt buộc.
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
        table_stats: true,
        count_rows: true,
        create_foreign_key: true,
    };

    async fn execute<'a>(
        &'a mut self,
        sql: &str,
        limits: Limits,
        cancel: &CancelSignal,
        cursor_id: u64,
        running: &Running,
    ) -> (DbResult<ExecuteResult>, Option<Held<'a>>) {
        let wait = CancelWait::user(cancel);
        let Executed {
            mut statements,
            held,
            count,
            wrote_before_last,
            wrote,
        } = execute(self, sql, limits, &wait, cursor_id).await;
        if count {
            // Batch cuối không có result set (`held` chắc chắn `None`): `finish_execute` điền
            // `rowsAffected` khi `running` còn bật, `run` gỡ `running` sau đó.
            return (Ok(ExecuteResult { statements, wrote }), None);
        }
        // Gỡ `running` TRƯỚC khi kiểm cờ huỷ: từ đây `cancel` không còn tác dụng.
        running.done();
        let held = settle_cancelled(&mut statements, held, &wait).await;
        // Batch cuối bị huỷ sau khi đã ghi nhận thì không tính.
        let wrote = match statements.last() {
            Some(last) if last.error.is_none() => wrote,
            _ => wrote_before_last,
        };
        (Ok(ExecuteResult { statements, wrote }), held)
    }

    /// Batch cuối không có result set: `execute` để lại `rowsAffected` trống ở kết quả cuối (xem
    /// `Step::Count`), ở đây hỏi số dòng ảnh hưởng và điền vào.
    async fn finish_execute(&mut self, res: &mut DbResult<ExecuteResult>, cancel: &CancelSignal) {
        let Ok(result) = res else { return };
        let needs_count = result
            .statements
            .last()
            .is_some_and(|s| s.kind == "affected" && s.rows_affected.is_none());
        if needs_count {
            patch_count(self, &mut result.statements, cancel).await;
        }
        // `cancel` ở đây là của `execute`, tức người dùng huỷ (Q56).
        if cancel.is_cancelled() {
            self.lost.store(true, Ordering::Release);
        }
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
        let (client, stale) = ready(self, cancel).await?;
        schema::schema_tree(client, cancel, &stale).await
    }

    async fn table_info(
        &mut self,
        p: &TableParams,
        cancel: &CancelSignal,
    ) -> DbResult<TableInfoResult> {
        let (client, stale) = ready(self, cancel).await?;
        schema::table_info(client, cancel, &stale, &p.schema, &p.table).await
    }

    async fn table_stats(
        &mut self,
        p: &SchemaMetadataParams,
        cancel: &CancelSignal,
    ) -> DbResult<TableStatsResult> {
        let (client, stale) = ready(self, cancel).await?;
        schema::table_stats(client, cancel, &stale, p.schema.as_deref()).await
    }

    async fn count_rows(
        &mut self,
        p: &TableParams,
        cancel: &CancelSignal,
    ) -> DbResult<CountRowsResult> {
        let (client, stale) = ready(self, cancel).await?;
        schema::count_rows(client, cancel, &stale, &p.schema, &p.table).await
    }

    async fn schema_metadata(
        &mut self,
        p: &SchemaMetadataParams,
        cancel: &CancelSignal,
    ) -> DbResult<SchemaMetadataResult> {
        let (client, stale) = ready(self, cancel).await?;
        schema::schema_metadata(client, cancel, &stale, p.schema.as_deref()).await
    }

    async fn list_databases(&mut self, cancel: &CancelSignal) -> DbResult<ListDatabasesResult> {
        let (client, stale) = ready(self, cancel).await?;
        schema::list_databases(client, cancel, &stale).await
    }

    async fn commit(&mut self, p: &CommitParams, cancel: &CancelSignal) -> DbResult<CommitResult> {
        let (client, stale) = ready(self, cancel).await?;
        let info = schema::table_info(client, cancel, &stale, &p.schema, &p.table).await?;
        let planned = commit::plan(
            commit::Dialect::SqlServer,
            schema::quote_ident,
            p,
            &info.columns,
        )?;
        commit_planned(client, &stale, &planned, cancel).await
    }

    async fn create_foreign_key(
        &mut self,
        p: &CreateForeignKeyParams,
        cancel: &CancelSignal,
    ) -> DbResult<CreateForeignKeyResult> {
        let sql = foreign_key::build_sql(commit::Dialect::SqlServer, p, schema::quote_ident)?;
        if !p.dry_run {
            let (client, stale) = ready(self, cancel).await?;
            batch(client, &stale, &CancelWait::user(cancel), &sql).await?;
        }
        Ok(CreateForeignKeyResult { sql })
    }

    /// Connection bị bỏ dở (huỷ, quá hạn...): đóng ngay để server dừng câu đang chạy.
    fn after_command(&mut self) {
        self.release_if_stale();
    }

    /// Thả `Session` là đóng TCP (không gửi TDS logout; server tự dọn phiên).
    async fn close(self) {
        drop(self);
    }
}

/// Chạy `planned` trong một transaction: một câu lỗi hoặc không đúng 1 dòng thì rollback và báo
/// `failure`. Huỷ giữa chừng làm connection `stale` (bị bỏ, server tự rollback) rồi trả
/// `cancelled`; riêng `COMMIT` đã gửi thì chờ kết quả theo hạn của câu người dùng.
async fn commit_planned(
    client: &mut Conn,
    stale: &AtomicBool,
    planned: &[Planned],
    cancel: &CancelSignal,
) -> DbResult<CommitResult> {
    let total = planned.len();
    if total == 0 {
        return Ok(CommitResult::committed(0));
    }
    batch(client, stale, &CancelWait::app(cancel), "BEGIN TRANSACTION").await?;
    for p in planned {
        let step = match &p.error {
            Some(msg) => Err(DbError::new(SQL_ERROR, msg.clone())),
            None => run_planned(client, stale, p, cancel).await,
        };
        let failure = match step {
            Ok(1) => continue,
            Ok(n) => p.failure(commit::row_count_message(n)),
            // `drive` đã bật `stale`: connection bị bỏ và server rollback.
            Err(e) if e.code == CANCELLED => return Err(e),
            Err(e) => p.failure(e.message),
        };
        rollback(client, stale, cancel).await;
        return Ok(CommitResult::rolled_back(total, failure));
    }
    // Đã huỷ thì không gửi `COMMIT`: bỏ connection, server tự rollback.
    if cancel.is_cancelled() {
        stale.store(true, Ordering::Release);
        return Err(cancelled());
    }
    // Lỗi lúc COMMIT thì ROLLBACK để connection không còn transaction mở (huỷ: `drive` đã bật `stale`).
    let wait = CancelWait::user(cancel);
    if let Err(e) = batch(client, stale, &wait, "COMMIT TRANSACTION").await {
        if e.code != CANCELLED {
            rollback(client, stale, cancel).await;
        }
        return Err(e);
    }
    Ok(CommitResult::committed(total))
}

/// Chạy một batch không tham số và bỏ kết quả.
async fn batch(
    client: &mut Conn,
    stale: &AtomicBool,
    wait: &CancelWait<'_>,
    sql: &str,
) -> DbResult<()> {
    let stream = drive(client.simple_query(sql), wait, stale).await?;
    drive(stream.into_results(), wait, stale).await?;
    Ok(())
}

/// ROLLBACK không bắt lỗi: lỗi mạng đã bật `stale` nên connection bị bỏ (server tự rollback).
async fn rollback(client: &mut Conn, stale: &AtomicBool, cancel: &CancelSignal) {
    let wait = CancelWait::app(cancel);
    let _ = batch(client, stale, &wait, "ROLLBACK TRANSACTION").await;
}

/// Chạy một câu của `commit` (tham số `@P1..`), trả số dòng bị ảnh hưởng. Chuỗi gửi dạng
/// NVARCHAR (server tự ép kiểu theo cột), nhị phân gửi dạng VARBINARY. NULL đi bằng từ khoá trong
/// câu (`commit.rs`; tham số NVARCHAR NULL bị cấm ép sang varbinary), số nguyên dạng `2.0` đã đổi
/// thành `2` ở `commit.rs`.
async fn run_planned(
    client: &mut Conn,
    stale: &AtomicBool,
    p: &Planned,
    cancel: &CancelSignal,
) -> DbResult<u64> {
    let values: Vec<ColumnData<'_>> = p
        .params
        .iter()
        .map(|v| match v {
            Param::Null => ColumnData::String(None),
            Param::Text(s) => ColumnData::String(Some(Cow::Borrowed(s.as_str()))),
            Param::Bytes(b) => ColumnData::Binary(Some(Cow::Borrowed(b.as_slice()))),
        })
        .collect();
    let refs: Vec<&dyn ToSql> = values.iter().map(|v| v as &dyn ToSql).collect();
    let wait = CancelWait::app(cancel);
    let res = drive(client.execute(p.sql.as_str(), &refs), &wait, stale).await?;
    Ok(res.total())
}

/// Connection dùng được cho lệnh metadata (nối lại nếu vừa bị bỏ) cùng cờ `stale` của nó.
async fn ready<'a>(
    session: &'a mut Session,
    cancel: &CancelSignal,
) -> DbResult<(&'a mut Conn, StaleFlag)> {
    session.ensure_connected(cancel).await?;
    let stale = session.stale.clone();
    match session.client.as_mut() {
        Some(client) => Ok((client, stale)),
        None => Err(DbError::new(SQL_ERROR, "connection is closed")),
    }
}

/// `SELECT * FROM [schema].[table]` dùng chung đường đọc dòng và cursor với `execute`.
/// Kiểm table tồn tại trước để báo `tableNotFound`; tên được `quote_ident` nên không chèn được SQL.
async fn table_rows<'s>(
    session: &'s mut Session,
    p: &TableRowsParams,
    cancel: &CancelSignal,
    cursor_id: u64,
) -> (DbResult<StatementResult>, Option<Held<'s>>) {
    let found = match ready(session, cancel).await {
        Ok((client, stale)) => {
            schema::find_object(client, cancel, &stale, &p.schema, &p.table).await
        }
        Err(e) => Err(e),
    };
    match found {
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
    // `count` luôn `false` ở đây: bảng/view có cột nên câu luôn có result set.
    let wait = CancelWait::app(cancel);
    let Executed {
        statements, held, ..
    } = execute(session, &sql, limits, &wait, cursor_id).await;
    // Lấy câu đầu tiên; lỗi của câu đó thành lỗi cả request.
    let first = match statements.into_iter().next() {
        Some(s) => match s.error {
            Some(_) if cancel.is_cancelled() => Err(cancelled()),
            Some(err) => Err(err),
            None => Ok(s),
        },
        None => Err(DbError::internal("no statement result")),
    };
    (first, held)
}

/// Xử lý race giữa `s3b_cancel` và lúc request vừa đọc xong trang: cờ huỷ đã bật mà còn giữ
/// cursor thì bỏ cursor ngay và trả `cancelled`. Gọi SAU `set_running(id, 0)`.
async fn drop_if_cancelled<'s, T>(
    res: DbResult<T>,
    held: Option<Held<'s>>,
    cancel: &CancelSignal,
) -> (DbResult<T>, Option<Held<'s>>) {
    match held {
        Some(held) if cancel.is_cancelled() => {
            // Huỷ = bỏ connection (Q23=A): không đọc bỏ phần còn lại.
            held.stale.store(true, Ordering::Release);
            held.abandon().await;
            (Err(cancelled()), None)
        }
        other => (res, other),
    }
}

/// Kết thúc của một batch trong `execute`.
enum Step {
    /// Batch chạy xong, chạy batch kế tiếp.
    Continue,
    /// Batch xong nhưng không có result set nào: cần hỏi số dòng ảnh hưởng (kết quả `affected`
    /// đã được ghi với `rowsAffected` trống để người gọi điền).
    Count,
    /// Batch lỗi (đã ghi vào kết quả): các batch sau không chạy.
    Stop,
    /// Request bị huỷ.
    #[allow(dead_code)] // chỉ unit test đọc mã lỗi
    Cancelled(DbError),
}

/// Kết quả của `execute`.
struct Executed<'s> {
    /// Kết quả từng batch.
    statements: Vec<StatementResult>,
    /// Cursor của batch cuối còn dòng để actor giữ.
    held: Option<Held<'s>>,
    /// Batch cuối thuộc loại `Step::Count`: người gọi điền `rowsAffected` cho kết quả cuối.
    count: bool,
    /// Đã ghi dữ liệu hay chưa, không tính batch cuối (dùng khi batch cuối bị huỷ).
    wrote_before_last: bool,
    /// Đã ghi dữ liệu hay chưa, tính cả batch cuối nếu nó chạy xong.
    wrote: bool,
}

impl Executed<'_> {
    /// Dừng trước batch cuối.
    fn stopped(statements: Vec<StatementResult>, wrote: bool) -> Self {
        Self {
            statements,
            held: None,
            count: false,
            wrote_before_last: wrote,
            wrote,
        }
    }
}

/// Chạy lần lượt các batch trong `sql` (tách theo `GO`), dừng ở batch lỗi đầu tiên (lỗi từng
/// batch nằm trong `StatementResult.error`, không làm hỏng cả request). Batch cuối có dòng còn
/// dư thì trả cursor để actor giữ; batch có dòng nhưng không phải batch cuối chỉ lấy trang đầu
/// (`truncated`). Huỷ: batch đang chạy mang lỗi `cancelled`, các batch chưa gửi mang `notRun`.
///
/// Batch cuối tách khỏi vòng lặp vì chỉ batch đó mới trả cursor mượn `session`: compiler không
/// cho trả một khoản mượn từ bên trong vòng lặp khi nó có thể còn sống sang vòng sau. Cũng vì
/// vậy việc hỏi số dòng của batch cuối do `run` làm, không làm trong hàm này.
async fn execute<'s>(
    session: &'s mut Session,
    sql: &str,
    limits: Limits,
    wait: &CancelWait<'_>,
    cursor_id: u64,
) -> Executed<'s> {
    let ranges = split(Dialect::SqlServer, sql);
    let mut out: Vec<StatementResult> = Vec::with_capacity(ranges.len());
    let mut log = WriteLog::new(session.in_tx);
    let run = Run {
        limits,
        wait,
        cursor_id,
    };
    let mut texts = ranges.iter().map(|r| &sql[r.clone()]).enumerate();
    for (index, text) in texts.by_ref().take(ranges.len().saturating_sub(1)) {
        if wait.is_cancelled() {
            out.push(not_run_statement(index, text));
            break;
        }
        let start = Instant::now();
        let (step, _) = statement(session, text, index, &run, false, &mut out).await;
        match step {
            Step::Continue => {}
            Step::Count => patch_count(session, &mut out, wait.signal()).await,
            Step::Stop => return Executed::stopped(out, log.wrote),
            Step::Cancelled(_) => {
                out.push(cancelled_statement(index, text, start));
                break;
            }
        }
        record(&mut log, text, session.in_tx, out.last());
    }
    if wait.is_cancelled() {
        push_not_run(&mut out, texts.by_ref());
    }
    let Some((index, text)) = texts.next() else {
        return Executed::stopped(out, log.wrote);
    };
    let wrote_before_last = log.wrote;
    // Đoán trước vì cursor trả về còn mượn `session`.
    let in_tx = in_tx_after(session.in_tx, text);
    let start = Instant::now();
    let (step, held) = statement(session, text, index, &run, true, &mut out).await;
    match step {
        Step::Continue | Step::Count => record(&mut log, text, in_tx, out.last()),
        Step::Stop => {}
        Step::Cancelled(_) => out.push(cancelled_statement(index, text, start)),
    }
    Executed {
        statements: out,
        held,
        count: matches!(step, Step::Count),
        wrote_before_last,
        wrote: log.wrote,
    }
}

/// Ghi nhận một batch vào `log` nếu kết quả cuối của nó không lỗi. Batch có `COMMIT` thì coi như
/// đã ra khỏi transaction.
fn record(log: &mut WriteLog, text: &str, in_tx: bool, last: Option<&StatementResult>) {
    if last.is_none_or(|s| s.error.is_some()) {
        return;
    }
    let commits = words(text).any(|w| w.eq_ignore_ascii_case("commit"));
    // Không truyền số dòng: `@@ROWCOUNT` chỉ là của câu cuối trong batch, 0 không có nghĩa cả
    // batch không ghi gì.
    log.record(text, has_write_keyword(text), in_tx && !commits, None);
}

/// Trạng thái transaction đoán từ chữ của batch.
fn in_tx_after(before: bool, text: &str) -> bool {
    let mut in_tx = before;
    track_tx(&mut in_tx, text);
    in_tx | opens_tran(text)
}

/// Batch có thể đổi trạng thái phiên không: `USE`, `SET`, bảng tạm `#`/`##`, `BEGIN TRAN[SACTION]`,
/// thủ tục `sp_...` (như `sp_executesql`, `sp_rename`). Quét thô như `has_write_keyword`: nhận
/// nhầm chỉ khiến báo "connection was reset" thừa, không bỏ sót. `SET` của `UPDATE` không tính.
fn changes_session_state(sql: &str) -> bool {
    if sql.contains('#') {
        return true;
    }
    let mut words = words(sql);
    while let Some(w) = words.next() {
        let is = |kw: &str| w.eq_ignore_ascii_case(kw);
        let sp = w.get(..3).is_some_and(|p| p.eq_ignore_ascii_case("sp_"));
        // `w` là lát cắt của `sql`: hiệu hai địa chỉ là vị trí của nó.
        let after = w.as_ptr() as usize - sql.as_ptr() as usize + w.len();
        if is("use") || (is("set") && !assigns_column(&sql[after..])) || sp {
            return true;
        }
        // `EXECUTE AS` đổi ngữ cảnh bảo mật của phiên.
        if (is("exec") || is("execute"))
            && words
                .clone()
                .next()
                .is_some_and(|n| n.eq_ignore_ascii_case("as"))
        {
            return true;
        }
    }
    opens_tran(sql)
}

/// Phần sau `SET` có dạng `cột = ...` (hoặc `+=`, `-=`...) không, tức là `SET` của `UPDATE`.
/// `SET @x = ...` và `SET NOCOUNT ON` không khớp.
fn assigns_column(after_set: &str) -> bool {
    let rest = after_set.trim_start();
    let Some(op) = skip_name(rest) else {
        return false;
    };
    if op.len() == rest.len() {
        return false;
    }
    let op = op.trim_start();
    op.strip_prefix(['+', '-', '*', '/', '%', '&', '^', '|'])
        .unwrap_or(op)
        .starts_with('=')
}

/// Phần sau tên cột (nhiều phần nối bằng `.`; phần trong `[..]`, `".."` có thể có dấu cách).
/// `None` khi thiếu dấu đóng.
fn skip_name(mut rest: &str) -> Option<&str> {
    loop {
        rest = rest.trim_start_matches(|c: char| c.is_alphanumeric() || "_$.]".contains(c));
        let close = match rest.chars().next() {
            Some('[') => ']',
            Some('"') => '"',
            _ => return Some(rest),
        };
        rest = rest[1..].split_once(close)?.1;
    }
}

/// Batch có chứa `BEGIN TRAN|TRANSACTION|DISTRIBUTED` ở bất kỳ vị trí nào không. `track_tx`
/// chỉ xét từ đầu batch (`BEGIN TRY BEGIN TRAN ...` bị coi là không mở transaction), nên
/// phải quét thêm ở đây. Quét thô: nhận nhầm chỉ làm cursor bị coi là không an toàn để bỏ.
fn opens_tran(sql: &str) -> bool {
    let mut words = words(sql);
    while let Some(w) = words.next() {
        if w.eq_ignore_ascii_case("begin")
            && words.clone().next().is_some_and(|n| {
                ["tran", "transaction", "distributed"]
                    .iter()
                    .any(|kw| n.eq_ignore_ascii_case(kw))
            })
        {
            return true;
        }
    }
    false
}

/// Cancel batch này có an toàn không (không ghi, không đổi trạng thái, và không đang trong
/// transaction của người dùng).
fn cancel_safe(in_tx: bool, text: &str) -> bool {
    !in_tx && is_cancel_safe(text) && !has_write_keyword(text)
}

/// Tham số chung của mọi batch trong một request.
struct Run<'a> {
    limits: Limits,
    wait: &'a CancelWait<'a>,
    cursor_id: u64,
}

/// Chạy một batch và ghi kết quả (mỗi result set một `StatementResult`) vào `out`. `keep` cho
/// phép trả cursor (chỉ batch cuối).
async fn statement<'s>(
    session: &'s mut Session,
    text: &str,
    index: usize,
    run: &Run<'_>,
    keep: bool,
    out: &mut Vec<StatementResult>,
) -> (Step, Option<Held<'s>>) {
    let wait = run.wait;
    let start = Instant::now();

    // Batch trước có thể đã làm connection `stale` (`@@ROWCOUNT` quá hạn, cursor bị cắt phải bỏ):
    // nối lại trước khi chạy.
    if let Err(e) = session.ensure_connected(wait.signal()).await {
        if e.code == CANCELLED {
            return (Step::Cancelled(e), None);
        }
        out.push(statement_error(index, text, start, e.message));
        return (Step::Stop, None);
    }
    // Cancel an toàn hay không phụ thuộc trạng thái transaction TRƯỚC batch này.
    let cancel_safe = cancel_safe(session.in_tx, text);
    session.in_tx = in_tx_after(session.in_tx, text);
    session.dirty |= changes_session_state(text);
    let stale = session.stale.clone();
    let Some(client) = session.client.as_mut() else {
        out.push(statement_error(
            index,
            text,
            start,
            "connection is closed".to_owned(),
        ));
        return (Step::Stop, None);
    };

    let mut stream = match drive(client.simple_query(text.to_owned()), wait, &stale).await {
        Ok(stream) => stream,
        Err(e) => return (fail(out, index, text, start, e), None),
    };
    let mut item = match drive(stream.try_next(), wait, &stale).await {
        Ok(item) => item,
        Err(e) => return (fail(out, index, text, start, e), None),
    };

    // Mỗi vòng xử lý một result set. Batch không có result set (`UPDATE`...) thành `affected`
    // (số dòng điền sau); mỗi result set có cột thành `rows`.
    let mut produced_rows = false;
    loop {
        let meta = match item {
            Some(QueryItem::Metadata(meta)) => meta,
            None => {
                if produced_rows {
                    return (Step::Continue, None);
                }
                let mut res = affected_statement(index, text.to_owned(), 0, start);
                res.rows_affected = None;
                out.push(res);
                return (Step::Count, None);
            }
            // `tiberius` luôn gửi `Metadata` trước `Row`; gặp ngược lại là stream lệch.
            Some(QueryItem::Row(_)) => {
                stale.store(true, Ordering::Release);
                out.push(statement_error(
                    index,
                    text,
                    start,
                    "unexpected row without column metadata".to_owned(),
                ));
                return (Step::Stop, None);
            }
        };

        produced_rows = true;
        let columns = protocol_columns(meta.columns());
        let mut held = Held {
            cursor_id: run.cursor_id,
            stream: Some(stream),
            kinds: column_kinds(meta.columns()),
            cancel_safe,
            user: wait.is_user(),
            reads: self::cancel_safe(false, text),
            finished: false,
            eof: false,
            next_meta: None,
            pending_error: None,
            peeked: None,
            first_row_at: None,
            stale: stale.clone(),
            lost: session.lost.clone(),
        };
        match held.read_page(run.limits, wait).await {
            Ok(mut page) => {
                // Lỗi đứng sau các dòng vừa đọc: trả dòng trước, rồi ghi lỗi và dừng.
                let pending = held.pending_error.take();
                if pending.is_some() {
                    page.done = true;
                }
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
                if let Some(e) = pending {
                    out.push(statement_error(index, text, start, e.message));
                    return (Step::Stop, None);
                }
                if keep_cursor {
                    return (Step::Continue, Some(held));
                }
                // Còn dòng (kết quả bị cắt): bỏ cả batch, các set sau không được đọc.
                if !done {
                    if !held.settle(wait).await && wait.is_cancelled() {
                        cancel_last(out);
                    }
                    return (Step::Continue, None);
                }
                // Hết dòng của set này: lấy lại stream để đọc set kế tiếp (nếu có).
                match (held.stream.take(), held.next_meta.take()) {
                    (Some(s), Some(next)) => {
                        stream = s;
                        item = Some(QueryItem::Metadata(next));
                    }
                    _ => return (Step::Continue, None),
                }
            }
            // Lỗi của server/mạng: stream đã hết hoặc connection đã `stale`, thả `held` là đủ.
            Err(e) => return (fail(out, index, text, start, e), None),
        }
    }
}

/// Ghi lỗi của batch vào `out` (hoặc trả huỷ).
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

/// Điền `rowsAffected` cho kết quả cuối của `out` bằng số dòng của câu cuối batch vừa chạy.
async fn patch_count(session: &mut Session, out: &mut [StatementResult], cancel: &CancelSignal) {
    let (n, in_tx) = row_count(session, cancel).await;
    if let Some(last) = out.last_mut() {
        last.rows_affected = n;
    }
    // `@@TRANCOUNT` từ server chính xác hơn quét chữ: batch TRY/CATCH đã COMMIT thì không kẹt
    // `true`.
    if let Some(in_tx) = in_tx {
        session.in_tx = in_tx;
    }
}

/// `SELECT @@ROWCOUNT, @@TRANCOUNT` chạy như một batch riêng (không nối vào batch của người dùng vì
/// có lệnh phải đứng một mình trong batch, ví dụ `CREATE PROCEDURE`). `@@ROWCOUNT` giữ giá trị
/// của câu trước trong cùng phiên (hai biến cùng tính trong một câu nên không bị câu này làm đổi).
/// Trả (số dòng, còn transaction mở không). Mọi lỗi, kể cả huỷ, chỉ làm hai giá trị trống: câu
/// của người dùng đã xong rồi.
async fn row_count(session: &mut Session, cancel: &CancelSignal) -> (Option<i64>, Option<bool>) {
    // Đã huỷ thì không gửi: gửi rồi bỏ dở sẽ đóng connection, rollback transaction của câu đó.
    if cancel.is_cancelled() || session.ensure_connected(cancel).await.is_err() {
        return (None, None);
    }
    let stale = session.stale.clone();
    let Some(client) = session.client.as_mut() else {
        return (None, None);
    };
    let read = async {
        let mut stream = client
            .simple_query("SELECT @@ROWCOUNT, @@TRANCOUNT")
            .await?;
        let mut res = (None, None);
        while let Some(item) = stream.try_next().await? {
            if let QueryItem::Row(row) = item
                && res == (None, None)
            {
                res = split_counts(row.get::<i32, _>(0), row.get::<i32, _>(1));
            }
        }
        Ok(res)
    };
    let wait = CancelWait::app(cancel);
    match tokio::time::timeout(COUNT_TIMEOUT, drive(read, &wait, &stale)).await {
        Ok(r) => r.unwrap_or_default(),
        Err(_) => {
            // Thả giữa chừng: connection lệch pha, bỏ.
            stale.store(true, Ordering::Release);
            (None, None)
        }
    }
}

/// Đổi hai cột `(@@ROWCOUNT, @@TRANCOUNT)` thành (số dòng, còn trong transaction không).
fn split_counts(rows: Option<i32>, trancount: Option<i32>) -> (Option<i64>, Option<bool>) {
    (rows.map(i64::from), trancount.map(|t| t > 0))
}

#[cfg(test)]
#[path = "../../../tests/unit/drivers/sqlserver/actor.rs"]
mod tests;
