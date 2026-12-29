//! Actor của một connection MongoDB: nhận lệnh tuần tự, chạy từng lệnh `runCommand`, giữ cursor
//! (lệnh cuối còn document) giữa các lệnh `fetch`.
//!
//! Vị trí trong luồng: `mongodb::open` dựng actor bằng `drivers::actor::spawn_actor`; `dispatch::ask`
//! gửi `Cmd` qua kênh `mpsc`; vòng `actor::run` nhận lệnh rồi gọi `impl Driver for Session` ở file
//! này, kết quả trả qua kênh `oneshot` trong `Job`. Chỉ actor này dùng `Session` nên không cần
//! khoá (giống `sqlserver::actor`).
//!
//! Một request `execute` có thể chứa nhiều lệnh (xem `command`), chạy lần lượt và dừng ở lệnh lỗi
//! đầu tiên. Mỗi lệnh thành một `StatementResult`:
//! - `find`/`aggregate`/`listCollections`/`listIndexes`: có cursor. Mỗi document là một dòng, đúng
//!   một cột `document` chứa Extended JSON gọn (xem `ejson`). Chỉ lệnh cuối giữ cursor để `fetch`
//!   tiếp; lệnh trước đó chỉ lấy trang đầu (`truncated`).
//! - `insert`/`update`/`delete`: `affected`, số dòng là trường `n` của server.
//! - lệnh khác: một dòng chứa cả document trả lời.
//!
//! Điều cần biết về crate `mongodb`:
//! - `run_raw_cursor_command(..).batch()` trả `RawBatchCursor`: mỗi phần tử của stream là một
//!   *batch* thô (`RawBatch`) nguyên vẹn như server gửi, ta duyệt từng document trong đó mà không
//!   giải mã (zero-copy). Một trang của ta có thể là một phần batch (khi `fetch` xin ít hơn) hoặc
//!   nhiều batch, nên `Held` nhớ batch đang đọc dở và vị trí.
//! - Thả `RawBatchCursor` còn dở thì crate tự gửi `killCursors` ngầm (best-effort), nên bỏ cursor
//!   chỉ cần `drop`.
//! - Huỷ: MongoDB không có "huỷ theo request" nên chỉ quyết định còn chờ future của crate không
//!   (`CancelWait`). Thôi chờ thì thả future, crate bỏ connection đó khỏi pool; server vẫn có thể
//!   chạy tiếp lệnh đã gửi tới khi xong.
//!
//! Khái niệm Rust xuất hiện ở đây:
//! - `Peekable`: bọc một iterator để xem phần tử kế tiếp mà không lấy nó đi.

use super::command::{self, Command, Kind};
use super::schema;
use super::{error_text, shutdown};
use crate::context::CancelSignal;
use crate::drivers::actor::{Driver, Methods, Running};
use crate::drivers::cancel_wait::{
    CancelWait, cancelled_statement, push_not_run, settle_cancelled,
};
use crate::drivers::common::{
    Cursor, Limits, Page, PageBuilder, affected_statement, cancelled, elapsed_ms, rows_statement,
    statement_error,
};
use crate::protocol::{
    CANCELLED, Column, CommitParams, CommitResult, CountRowsResult, DbError, DbResult,
    ExecuteResult, ListDatabasesResult, SQL_ERROR, SchemaMetadataParams, SchemaMetadataResult,
    SchemaTreeResult, StatementResult, TABLE_NOT_FOUND, TableParams, TableRowsParams,
    TableStatsResult,
};
use futures_util::StreamExt;
use mongodb::Client;
use mongodb::bson::raw::RawBsonRef;
use mongodb::bson::{Bson, Document, RawDocumentBuf};
use mongodb::error::Error as MongoError;
use mongodb::raw_batch_cursor::{RawBatch, RawBatchCursor};
use std::future::IntoFuture;
use std::time::Instant;

/// Connection đang mở: `Client` (đã gồm pool connection và luồng theo dõi server) và database
/// mặc định của lệnh.
pub struct Session {
    pub client: Client,
    pub db: String,
}

/// Chạy `fut` (một lời gọi của crate `mongodb`; các "action" của crate là `IntoFuture`, chưa chạy
/// tới khi `.await`) theo `wait`. Đã huỷ từ trước thì không gửi; lỗi sau khi huỷ là `cancelled`.
pub(super) async fn drive<T>(
    fut: impl IntoFuture<Output = Result<T, MongoError>>,
    wait: &CancelWait<'_>,
) -> DbResult<T> {
    if wait.is_cancelled() {
        return Err(cancelled());
    }
    match wait.run(fut.into_future()).await {
        Some(Ok(value)) => Ok(value),
        Some(Err(e)) if !wait.is_cancelled() => Err(DbError::new(SQL_ERROR, error_text(&e))),
        _ => Err(cancelled()),
    }
}

/// Cột duy nhất của kết quả có document: tên `document`, kiểu `json`.
fn document_column() -> Vec<Column> {
    vec![Column {
        name: "document".to_owned(),
        ty: "json".to_owned(),
    }]
}

/// Cursor đang mở của lệnh cuối: stream batch của crate cùng batch đang đọc dở.
pub struct Held {
    id: u64,
    /// Cursor của `execute` (không phải của `tableRows`).
    user: bool,
    /// Đặt trong `Box` (con trỏ tới heap) vì `RawBatchCursor` lớn ~450 byte; không thì mọi giá
    /// trị `Option<Held>` luôn tốn chừng đó dù không có cursor.
    cursor: Box<RawBatchCursor>,
    /// Batch đang đọc dở (chưa lấy hết document).
    batch: Option<RawBatch>,
    /// Số document của `batch` đã đưa vào trang trước.
    pos: usize,
    /// Server đã hết batch (`cursor.id = 0` ở batch cuối hoặc stream kết thúc).
    finished: bool,
    /// Lỗi gặp khi đọc trước batch kế (trang đã đầy): hoãn tới lần đọc trang sau.
    deferred: Option<DbError>,
}

impl Held {
    fn new(id: u64, cursor: RawBatchCursor, user: bool) -> Self {
        Self {
            id,
            user,
            cursor: Box::new(cursor),
            batch: None,
            pos: 0,
            finished: false,
            deferred: None,
        }
    }

    /// Đọc một trang: lấy document từ batch hiện tại, hết batch thì xin batch kế (`getMore`), dừng
    /// khi đủ `pageSize` dòng hoặc đủ `maxPageBytes` (luôn ≥ 1 dòng nếu còn).
    async fn read_page(&mut self, limits: Limits, wait: &CancelWait<'_>) -> DbResult<Page> {
        if let Some(e) = self.deferred.take() {
            return Err(e);
        }
        let mut builder = PageBuilder::new(limits);
        // Trang đã đầy mà chưa có batch dở thì vẫn xin batch kế (đọc trước) để biết còn document
        // hay không; batch đó được giữ lại cho trang sau.
        while !builder.is_full() || (self.batch.is_none() && !self.finished) {
            let batch = match self.batch.take() {
                Some(batch) => batch,
                None => {
                    if self.finished {
                        break;
                    }
                    if wait.must_stop() {
                        return Err(cancelled());
                    }
                    #[cfg(feature = "bench-timing")]
                    let waited = Instant::now();
                    let next = wait.run(self.cursor.next()).await.ok_or_else(cancelled)?;
                    #[cfg(feature = "bench-timing")]
                    builder.add_read(waited.elapsed());
                    match next {
                        None => {
                            self.finished = true;
                            break;
                        }
                        Some(Err(_)) if wait.is_cancelled() => return Err(cancelled()),
                        Some(Err(e)) => {
                            let e = DbError::new(SQL_ERROR, error_text(&e));
                            // Trang đã đầy thì trả trang trước, lỗi báo ở lần đọc sau.
                            if builder.is_full() {
                                self.deferred = Some(e);
                                break;
                            }
                            return Err(e);
                        }
                        Some(Ok(batch)) => {
                            self.pos = 0;
                            batch
                        }
                    }
                }
            };
            match self.fill(&mut builder, &batch) {
                // Còn document trong batch nhưng trang đã đầy: giữ lại cho lần sau.
                Ok(false) => self.batch = Some(batch),
                // Batch cuối của cursor và đã lấy hết.
                Ok(true) if batch_cursor_id(&batch) == 0 => self.finished = true,
                Ok(true) => {}
                // Batch đọc trước hỏng khi trang đã đầy: trả trang trước, báo lỗi ở lần đọc sau.
                Err(e) if builder.is_full() => {
                    self.deferred = Some(e);
                    break;
                }
                Err(e) => return Err(e),
            }
        }
        // Hết khi server hết batch và không còn batch dở.
        let done = self.finished && self.batch.is_none();
        Ok(builder.finish(done))
    }

    /// Chuyển document của `batch` (từ `self.pos`) thành dòng cho tới khi trang đầy. Trả `true`
    /// nếu đã lấy hết batch.
    fn fill(&mut self, builder: &mut PageBuilder, batch: &RawBatch) -> DbResult<bool> {
        let docs = batch.doc_slices().map_err(|_| bad_reply())?;
        let mut items = docs.into_iter().skip(self.pos).peekable();
        while !builder.is_full() {
            let Some(item) = items.next() else { break };
            let Ok(RawBsonRef::Document(doc)) = item else {
                return Err(bad_reply());
            };
            #[cfg(feature = "bench-timing")]
            let started = Instant::now();
            let json = super::ejson::document_to_string(doc)
                .map_err(|e| DbError::new(SQL_ERROR, e.to_string()))?;
            #[cfg(feature = "bench-timing")]
            builder.add_convert(started.elapsed());
            builder.push(vec![Some(json)]);
            self.pos += 1;
        }
        // `peek` nhìn phần tử kế mà không lấy: batch coi như hết khi không còn gì.
        Ok(items.peek().is_none())
    }
}

/// Lỗi khi server trả batch không đúng dạng.
pub(super) fn bad_reply() -> DbError {
    DbError::new(SQL_ERROR, "unexpected reply from server")
}

/// `cursor.id` của batch (0 = server đã đóng cursor, không còn batch sau).
fn batch_cursor_id(batch: &RawBatch) -> i64 {
    batch
        .as_raw_document()
        .get_document("cursor")
        .and_then(|c| c.get_i64("id"))
        .unwrap_or(0)
}

impl Cursor for Held {
    fn id(&self) -> u64 {
        self.id
    }

    fn is_user(&self) -> bool {
        self.user
    }

    async fn next_page(&mut self, limits: Limits, wait: &CancelWait<'_>) -> DbResult<Page> {
        self.read_page(limits, wait).await
    }

    // `abandon` giữ mặc định (`drop`): thả `RawBatchCursor` còn dở là crate gửi `killCursors`.
}

/// MongoDB hỗ trợ `execute`, `fetch`, `tableRows`, `schemaTree`, `listDatabases`, `commit`; `tableInfo` dùng
/// mặc định của `Driver` (`invalidRequest` "method not supported by driver").
impl Driver for Session {
    type Cursor<'a> = Held;
    type RowsCursor<'a> = Held;

    const METHODS: Methods = Methods {
        table_rows: true,
        schema_tree: true,
        list_databases: true,
        commit: true,
        schema_metadata: true,
        table_stats: true,
        count_rows: true,
        ..Methods::NONE
    };

    async fn execute(
        &mut self,
        sql: &str,
        limits: Limits,
        cancel: &CancelSignal,
        cursor_id: u64,
        running: &Running,
    ) -> (DbResult<ExecuteResult>, Option<Held>) {
        let wait = CancelWait::user(cancel);
        let Executed { res, held, wrote } = execute(self, sql, limits, &wait, cursor_id).await;
        running.done();
        let mut statements = match res {
            Ok(statements) => statements,
            Err(e) => return (Err(e), None),
        };
        let held = settle_cancelled(&mut statements, held, &wait).await;
        (Ok(ExecuteResult { statements, wrote }), held)
    }

    async fn table_rows(
        &mut self,
        p: &TableRowsParams,
        cancel: &CancelSignal,
        cursor_id: u64,
        running: &Running,
    ) -> (DbResult<StatementResult>, Option<Held>) {
        let (res, held) = table_rows(self, p, cancel, cursor_id).await;
        running.done();
        drop_if_cancelled(res, held, cancel)
    }

    async fn schema_tree(&mut self, cancel: &CancelSignal) -> DbResult<SchemaTreeResult> {
        schema::schema_tree(self, cancel).await
    }

    async fn list_databases(&mut self, cancel: &CancelSignal) -> DbResult<ListDatabasesResult> {
        schema::list_databases(self, cancel).await
    }

    async fn table_stats(
        &mut self,
        p: &SchemaMetadataParams,
        cancel: &CancelSignal,
    ) -> DbResult<TableStatsResult> {
        schema::table_stats(self, cancel, p.schema.as_deref()).await
    }

    async fn count_rows(
        &mut self,
        p: &TableParams,
        cancel: &CancelSignal,
    ) -> DbResult<CountRowsResult> {
        schema::count_rows(&self.client, &p.schema, &p.table, cancel).await
    }

    /// `schema` của request bị bỏ qua: MongoDB chỉ có database của connection.
    async fn schema_metadata(
        &mut self,
        _p: &SchemaMetadataParams,
        cancel: &CancelSignal,
    ) -> DbResult<SchemaMetadataResult> {
        schema::schema_metadata(self, cancel).await
    }

    async fn commit(&mut self, p: &CommitParams, cancel: &CancelSignal) -> DbResult<CommitResult> {
        super::commit::run(self, p, cancel).await
    }

    /// Đóng `Client` gọn gàng (chờ các `killCursors` ngầm).
    async fn close(self) {
        shutdown(self.client).await;
    }
}

/// Cờ huỷ bật đúng lúc request vừa xong: bỏ cursor (thả `RawBatchCursor` là crate gửi
/// `killCursors`) và báo `cancelled`. Gọi SAU `running.done()`.
fn drop_if_cancelled<T>(
    res: DbResult<T>,
    held: Option<Held>,
    cancel: &CancelSignal,
) -> (DbResult<T>, Option<Held>) {
    if held.is_some() && cancel.is_cancelled() {
        (Err(cancelled()), None)
    } else {
        (res, held)
    }
}

/// Dòng của collection `p.table` trong database `p.schema`: kiểm collection tồn tại rồi chạy
/// `{"find": table}` qua đúng đường `execute` (cùng cột `document`, cùng `hold` giữ cursor).
async fn table_rows(
    session: &Session,
    p: &TableRowsParams,
    cancel: &CancelSignal,
    cursor_id: u64,
) -> (DbResult<StatementResult>, Option<Held>) {
    match schema::collection_exists(&session.client, &p.schema, &p.table, cancel).await {
        Ok(true) => {}
        Ok(false) => {
            return (
                Err(DbError::new(TABLE_NOT_FOUND, "table does not exist")),
                None,
            );
        }
        Err(e) => return (Err(e), None),
    }
    // Dựng lệnh bằng serde_json để tên được thoát đúng; `$db` đưa lệnh tới database `schema`.
    let sql = serde_json::json!({ "find": p.table, "$db": p.schema }).to_string();
    let limits = Limits::new(p.page_size, p.max_page_bytes);
    let wait = CancelWait::app(cancel);
    let Executed { res, held, .. } = execute(session, &sql, limits, &wait, cursor_id).await;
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

/// Kết quả của `execute`.
struct Executed {
    /// Kết quả từng lệnh. Lỗi cấp request (`Err`) chỉ dành cho lệnh của app bị huỷ.
    res: DbResult<Vec<StatementResult>>,
    /// Có lệnh ghi đã chạy xong.
    wrote: bool,
    /// Cursor của lệnh cuối còn document để actor giữ.
    held: Option<Held>,
}

/// Kết thúc của một lệnh trong `execute`.
enum Step {
    /// Chạy xong; lệnh cuối có thể trả cursor còn dòng.
    Continue(Option<Held>),
    /// Lệnh lỗi (đã ghi vào kết quả): các lệnh sau không chạy.
    Stop,
    /// Lệnh bị huỷ (đã ghi vào kết quả): các lệnh sau không chạy.
    Cancelled,
}

/// Chạy lần lượt các lệnh trong `sql`, dừng ở lệnh lỗi đầu tiên (lỗi từng lệnh nằm trong
/// `StatementResult.error`, không làm hỏng cả request). Lỗi cú pháp ở lệnh thứ k thì k-1 lệnh
/// trước vẫn chạy.
async fn execute(
    session: &Session,
    sql: &str,
    limits: Limits,
    wait: &CancelWait<'_>,
    cursor_id: u64,
) -> Executed {
    let parsed = command::parse(sql);
    let mut commands = parsed.commands;
    let count = commands.len();
    let mut out: Vec<StatementResult> = Vec::with_capacity(count + 1);
    let mut wrote = false;
    let run = Run {
        limits,
        wait,
        cursor_id,
    };
    for index in 0..count {
        if wait.is_cancelled() {
            return stopped(out, &commands[index..], index, wrote, wait);
        }
        // Chỉ lệnh cuối (không có lỗi cú pháp theo sau) được giữ cursor.
        let keep = index + 1 == count && parsed.error.is_none();
        let cmd = &mut commands[index];
        // Lệnh Write tính theo `n` của reply, ngay trong `statement`.
        let writes = cmd.kind != Kind::Write && cmd.writes();
        match statement(session, cmd, index, &run, keep, &mut out, &mut wrote).await {
            Step::Continue(held) => {
                wrote |= writes;
                if keep {
                    let res = Ok(out);
                    return Executed { res, wrote, held };
                }
            }
            Step::Stop => {
                return Executed {
                    res: Ok(out),
                    wrote,
                    held: None,
                };
            }
            Step::Cancelled => {
                return stopped(out, &commands[index + 1..], index + 1, wrote, wait);
            }
        }
    }
    if let Some(e) = parsed.error
        && !wait.is_cancelled()
    {
        out.push(statement_error(count, &e.text, Instant::now(), e.message));
    }
    Executed {
        res: Ok(out),
        wrote,
        held: None,
    }
}

/// Script bị huỷ trước `rest` (bắt đầu ở lệnh thứ `from`): lệnh người dùng chạy trả từng câu
/// `notRun`, lệnh của app là lỗi cả request.
fn stopped(
    mut out: Vec<StatementResult>,
    rest: &[Command],
    from: usize,
    wrote: bool,
    wait: &CancelWait<'_>,
) -> Executed {
    let res = if wait.is_user() {
        push_not_run(&mut out, (from..).zip(rest.iter().map(|c| c.text.as_str())));
        Ok(out)
    } else {
        Err(cancelled())
    };
    Executed {
        res,
        wrote,
        held: None,
    }
}

/// Tham số chung của mọi lệnh trong một request.
#[derive(Clone, Copy)]
struct Run<'a> {
    limits: Limits,
    wait: &'a CancelWait<'a>,
    cursor_id: u64,
}

/// Ghi lỗi của lệnh vào `out` (hoặc trả huỷ).
fn fail(
    out: &mut Vec<StatementResult>,
    index: usize,
    text: &str,
    start: Instant,
    e: DbError,
) -> Step {
    if e.code == CANCELLED {
        out.push(cancelled_statement(index, text, start));
        return Step::Cancelled;
    }
    out.push(statement_error(index, text, start, e.message));
    Step::Stop
}

/// Chạy một lệnh và ghi kết quả vào `out`. `keep` cho phép trả cursor (chỉ lệnh cuối).
async fn statement(
    session: &Session,
    cmd: &mut Command,
    index: usize,
    run: &Run<'_>,
    keep: bool,
    out: &mut Vec<StatementResult>,
    wrote: &mut bool,
) -> Step {
    let Run {
        limits,
        wait,
        cursor_id,
    } = *run;
    let start = Instant::now();
    let text = std::mem::take(&mut cmd.text);
    // Xin batch dư 1 document so với trang: document dư là dòng đọc trước, nhờ đó biết hết dữ
    // liệu hay chưa mà không tốn thêm một vòng `getMore`.
    let batch_len = limits.page_size.saturating_add(1);
    let raw = match cmd.to_raw(batch_len) {
        Ok(raw) => raw,
        Err(message) => {
            out.push(statement_error(index, &text, start, message));
            return Step::Stop;
        }
    };
    let db = session
        .client
        .database(cmd.db.as_deref().unwrap_or(&session.db));

    match cmd.kind {
        Kind::Find | Kind::Cursor => {
            // `batch_size` là kích thước batch của các `getMore` sau (lệnh đầu đã được gắn
            // `batchSize` trong `to_raw`).
            let batch_size = u32::try_from(batch_len).unwrap_or(u32::MAX);
            let opened = drive(
                db.run_raw_cursor_command(raw)
                    .batch_size(batch_size)
                    .batch(),
                wait,
            )
            .await;
            let cursor = match opened {
                Ok(cursor) => cursor,
                Err(e) => return fail(out, index, &text, start, e),
            };
            // Batch đầu nằm sẵn trong reply của lệnh mở cursor, nên mốc "có dòng đầu" là lúc này,
            // trước khi đổi cả trang sang JSON (cùng mốc với các driver khác).
            let first_row_ms = elapsed_ms(start);
            let mut held = Held::new(cursor_id, cursor, wait.is_user());
            let page = match held.read_page(limits, wait).await {
                Ok(page) => page,
                Err(e) => return fail(out, index, &text, start, e),
            };
            let keep_cursor = keep && !page.done;
            let mut res = rows_statement(
                index,
                text,
                document_column(),
                page,
                keep_cursor.then_some(cursor_id),
                start,
            );
            res.first_row_ms = Some(first_row_ms);
            out.push(res);
            // Còn dòng mà không giữ cursor: `held` bị thả ở cuối nhánh, crate tự `killCursors`.
            Step::Continue(keep_cursor.then_some(held))
        }
        Kind::Write => match drive(db.run_raw_command(raw), wait).await {
            Ok(reply) => {
                // Reply có `writeErrors`/`writeConcernError` vẫn có thể đã ghi `n` document.
                *wrote |= affected(&reply) > 0;
                match written(&reply) {
                    Ok(n) => {
                        out.push(affected_statement(index, text, n, start));
                        Step::Continue(None)
                    }
                    Err(message) => {
                        out.push(statement_error(index, &text, start, message));
                        Step::Stop
                    }
                }
            }
            Err(e) => fail(out, index, &text, start, e),
        },
        Kind::Plain => match drive(db.run_raw_command(raw), wait).await {
            Ok(reply) => {
                let first_row_ms = elapsed_ms(start);
                match reply_row(&reply) {
                    Ok(json) => {
                        let mut builder = PageBuilder::new(limits);
                        builder.push(vec![Some(json)]);
                        let mut res = rows_statement(
                            index,
                            text,
                            document_column(),
                            builder.finish(true),
                            None,
                            start,
                        );
                        res.first_row_ms = Some(first_row_ms);
                        out.push(res);
                        Step::Continue(None)
                    }
                    Err(message) => {
                        out.push(statement_error(index, &text, start, message));
                        Step::Stop
                    }
                }
            }
            Err(e) => fail(out, index, &text, start, e),
        },
    }
}

/// Document trả lời của lệnh thường thành chuỗi Extended JSON cho dòng kết quả.
fn reply_row(reply: &Document) -> Result<String, String> {
    let raw = RawDocumentBuf::try_from(reply).map_err(|e| e.to_string())?;
    super::ejson::document_to_string(&raw).map_err(|e| e.to_string())
}

/// `n` trong reply của lệnh ghi (vắng thì 0).
fn affected(reply: &Document) -> i64 {
    match reply.get("n") {
        Some(Bson::Int32(n)) => i64::from(*n),
        Some(Bson::Int64(n)) => *n,
        // Số thực của server rất cũ; làm tròn xuống, `as` bão hoà ở giá trị biên.
        Some(Bson::Double(n)) => *n as i64,
        _ => 0,
    }
}

/// Số document bị ảnh hưởng của lệnh ghi, hoặc lỗi nếu server báo `writeErrors`/
/// `writeConcernError` (lệnh vẫn `ok: 1` nên crate không tự coi là lỗi).
fn written(reply: &Document) -> Result<i64, String> {
    let n = affected(reply);
    let first_error = |key: &str| {
        let item = match reply.get(key) {
            Some(Bson::Array(items)) => items.first(),
            other => other,
        };
        let Some(Bson::Document(err)) = item else {
            return None;
        };
        let message = err.get_str("errmsg").unwrap_or("unknown error");
        Some(match err.get("code") {
            Some(Bson::Int32(code)) => format!("{message} (code {code})"),
            _ => message.to_owned(),
        })
    };
    if let Some(e) = first_error("writeErrors") {
        return Err(format!("write error: {e}; {n} succeeded"));
    }
    if let Some(e) = first_error("writeConcernError") {
        return Err(format!("write concern error: {e}; {n} written"));
    }
    Ok(n)
}

#[cfg(test)]
#[path = "../../../tests/unit/drivers/mongodb/actor.rs"]
mod tests;
