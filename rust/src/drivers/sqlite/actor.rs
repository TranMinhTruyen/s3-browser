//! Actor của một connection SQLite: nhận lệnh tuần tự, giữ cursor (câu SELECT đang mở) giữa các lệnh
//! (tab SQL; tab Data đọc lại theo `OFFSET`, xem `PagedTable`).
//!
//! Vị trí trong luồng: `drivers::sqlite::open` dựng actor bằng `drivers::actor::spawn_actor`;
//! `dispatch::ask` gửi `Cmd` qua kênh `mpsc`; vòng `actor::run` nhận lệnh rồi gọi `impl Driver for
//! Session` ở file này (dùng `schema`, `split`, `raw`, `value`), kết quả trả qua kênh `oneshot`
//! trong `Job`. Vì chỉ actor này chạm vào connection nên không cần khoá.
//!
//! Hai khái niệm Rust xuất hiện nhiều:
//! - `async`/`.await`: hàm có thể tạm dừng chờ I/O mà không chặn thread (tương tự goroutine).
//! - Lifetime `'c` và borrow: một giá trị có thể *mượn* (`&`/`&mut`) giá trị khác; compiler đảm
//!   bảo người cho mượn không bị dùng trái phép khi còn đang cho mượn. Ví dụ cursor mượn
//!   connection nên trong lúc giữ cursor ta không dùng được connection cho việc khác.
//!
//! Dòng của câu SELECT đọc thẳng bằng SQLite C API (`raw::Stmt`), không qua stream của sqlx, vì
//! đường sqlx tốn thêm nhiều lần cấp phát và chuyển kiểu cho mỗi ô (xem `read_page`).

use super::{raw, schema, split};
use crate::context::CancelSignal;
use crate::drivers::actor::{Driver, Methods, Running};
use crate::drivers::cancel_wait::{
    CancelWait, cancelled_statement, committed_write, is_write, push_not_run, settle_cancelled,
};
use crate::drivers::commit::{self, Dialect, Param, Planned};
use crate::drivers::common::{
    Cursor, Limits, Page, PageBuilder, Peeked, affected_statement, cancelled, rows_statement,
    statement_error,
};
use crate::protocol::{
    CANCELLED, CommitParams, CommitResult, CountRowsResult, DbError, DbResult, ExecuteResult,
    READ_ONLY, SQL_ERROR, SchemaMetadataParams, SchemaMetadataResult, SchemaTreeResult,
    StatementResult, TABLE_NOT_FOUND, TableInfoResult, TableParams, TableRowsParams,
    TableStatsResult,
};
use sqlx::sqlite::SqliteConnection;
use sqlx::{AssertSqlSafe, Connection};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

/// Cursor của tab SQL (`execute`): câu SELECT đọc dần từng dòng (không nạp cả kết quả vào RAM). `stmt` mượn
/// connection (`'c`, nó giữ luôn khoá handle) nên actor không dùng được connection cho tới khi
/// bỏ cursor, đồng thời worker thread của sqlx không đụng vào handle trong lúc ta `step`.
/// Vì vậy actor chuyển sang `hold` để chỉ phục vụ `fetch` cho tới khi cursor kết thúc.
pub struct Held<'c> {
    cursor_id: u64,
    stmt: raw::Stmt<'c>,
    /// Dòng (hoặc lỗi) đã đọc trước khi trang đầy, dùng làm đầu trang sau.
    peeked: Option<Peeked>,
    /// Khai báo sau `stmt` để `shield` tắt sau khi câu đã finalize.
    _shield: Option<Shield>,
}

/// Giữ `shield` của connection đang bật (xem `SqliteInterrupt`): SQLite ghi xong hết ở dòng đầu của
/// `... RETURNING`, ngắt khi đọc tiếp sẽ rollback cả câu, hoặc cả transaction đang mở.
struct Shield(Arc<AtomicBool>);

impl Drop for Shield {
    fn drop(&mut self) {
        self.0.store(false, Ordering::SeqCst);
    }
}

/// `Held` là cursor của SQLite: mỗi trang đọc bằng `read_page` (đồng bộ, `block_in_place`).
impl Cursor for Held<'_> {
    fn id(&self) -> u64 {
        self.cursor_id
    }

    fn is_user(&self) -> bool {
        true
    }

    async fn next_page(&mut self, limits: Limits, wait: &CancelWait<'_>) -> DbResult<Page> {
        let flag = wait.signal().flag();
        if wait.is_user() {
            read_user_page(self, limits, flag, false)
        } else {
            read_page(&mut self.stmt, &mut self.peeked, limits, flag)
        }
    }
}

/// Cursor của tab Data (`tableRows`): không giữ câu SELECT mở giữa hai trang (câu mở giữ read
/// transaction, connection khác ghi cùng file phải chờ `busy_timeout`). Mỗi trang prepare lại câu
/// với `OFFSET`, đọc xong thì finalize ngay.
pub struct PagedTable<'c> {
    cursor_id: u64,
    conn: &'c mut SqliteConnection,
    /// `SELECT * FROM <schema>.<table>` (tên đã `quote_ident`).
    base_sql: String,
    /// Số dòng đã trả cho client.
    offset: u64,
}

impl Cursor for PagedTable<'_> {
    fn id(&self) -> u64 {
        self.cursor_id
    }

    fn is_user(&self) -> bool {
        false
    }

    async fn next_page(&mut self, limits: Limits, wait: &CancelWait<'_>) -> DbResult<Page> {
        let cancel = wait.signal();
        // `offset` là số nguyên tự sinh, không phải input người dùng.
        let sql = format!("{} LIMIT -1 OFFSET {}", self.base_sql, self.offset);
        let page = {
            let mut held = open_cursor(self.conn, &sql, self.cursor_id)
                .await
                // Huỷ rơi đúng lúc prepare làm SQLite trả `interrupted`: đó là huỷ, không phải lỗi SQL (như `execute`).
                .map_err(|e| {
                    if cancel.is_cancelled() {
                        cancelled()
                    } else {
                        e
                    }
                })?;
            // Dòng peek (dòng n+1) bị bỏ cùng `held`; trang sau đọc lại từ `offset`.
            read_page(&mut held.stmt, &mut held.peeked, limits, cancel.flag())?
            // `held` drop ở đây: finalize câu, nhả read transaction.
        };
        self.offset += page.rows.len() as u64;
        Ok(page)
    }
}

/// Connection SQLite đang mở; là state của actor.
pub struct Session {
    conn: SqliteConnection,
    /// Mở chỉ đọc: `commit` bị từ chối trước khi chạm connection.
    read_only: bool,
    /// Bật thì `s3b_cancel`, `close` không ngắt connection.
    shield: Arc<AtomicBool>,
}

impl Session {
    pub fn new(conn: SqliteConnection, read_only: bool) -> Self {
        Self {
            conn,
            read_only,
            shield: Arc::default(),
        }
    }

    /// Cờ dùng chung với `Interrupt` của connection.
    pub fn shield(&self) -> Arc<AtomicBool> {
        self.shield.clone()
    }
}

/// SQLite hỗ trợ `execute`, `fetch`, `tableRows`, `schemaTree`, `tableInfo`; `listDatabases` dùng
/// mặc định của `Driver` (`invalidRequest`; `ask` đã chặn nó trước khi tới đây).
impl Driver for Session {
    type Cursor<'a> = Held<'a>;
    type RowsCursor<'a> = PagedTable<'a>;

    const METHODS: Methods = Methods {
        table_rows: true,
        schema_tree: true,
        table_info: true,
        commit: true,
        schema_metadata: true,
        table_stats: true,
        count_rows: true,
        ..Methods::NONE
    };

    async fn execute<'a>(
        &'a mut self,
        sql: &str,
        limits: Limits,
        cancel: &CancelSignal,
        cursor_id: u64,
        running: &Running,
    ) -> (DbResult<ExecuteResult>, Option<Held<'a>>) {
        let open_before = in_transaction(&mut self.conn).await;
        // `held` là `Some` khi còn dòng và cần giữ cursor; `&mut self.conn` mượn connection cho `execute`.
        let (res, mut held) = execute(&mut self.conn, sql, limits, cancel.flag(), cursor_id).await;
        // Bật TRƯỚC `done`: mọi lần ngắt chạy dưới khoá mà `done` cũng lấy nên không lọt vào cursor.
        if let Some(cursor) = &mut held
            && !cursor.stmt.is_readonly()
        {
            self.shield.store(true, Ordering::SeqCst);
            cursor._shield = Some(Shield(self.shield.clone()));
        }
        // Gỡ `running` TRƯỚC khi kiểm cờ huỷ (xem `drop_cursor_if_cancelled`).
        running.done();
        let mut statements = match res {
            Ok(statements) => statements,
            Err(e) => return (Err(e), None),
        };
        let held = settle_cancelled(&mut statements, held, &CancelWait::user(cancel)).await;
        let wrote = committed_write(open_before, &statements);
        (Ok(ExecuteResult { statements, wrote }), held)
    }

    async fn table_rows<'a>(
        &'a mut self,
        p: &TableRowsParams,
        cancel: &CancelSignal,
        cursor_id: u64,
        running: &Running,
    ) -> (DbResult<StatementResult>, Option<PagedTable<'a>>) {
        let (res, held) = table_rows(&mut self.conn, p, cancel, cursor_id).await;
        running.done();
        let (res, held) = drop_cursor_if_cancelled(res, held, cancel.flag());
        // Bỏ `Held` (finalize câu của trang đầu) trước khi trả lời; chỉ giữ `PagedTable`.
        let more = held.map(|h| h.cursor_id);
        let rows = res
            .as_ref()
            .ok()
            .and_then(|s| s.rows.as_ref())
            .map_or(0, |r| r.len() as u64);
        let paged = more.map(|cursor_id| PagedTable {
            cursor_id,
            conn: &mut self.conn,
            base_sql: table_sql(p),
            offset: rows,
        });
        (res, paged)
    }

    async fn schema_tree(&mut self, cancel: &CancelSignal) -> DbResult<SchemaTreeResult> {
        let res = schema::schema_tree(&mut self.conn).await;
        res.map_err(|e| e.into_db(cancel.flag()))
    }

    async fn table_info(
        &mut self,
        p: &TableParams,
        cancel: &CancelSignal,
    ) -> DbResult<TableInfoResult> {
        let res = schema::table_info(&mut self.conn, &p.schema, &p.table).await;
        res.map_err(|e| e.into_db(cancel.flag()))
    }

    async fn table_stats(
        &mut self,
        p: &SchemaMetadataParams,
        cancel: &CancelSignal,
    ) -> DbResult<TableStatsResult> {
        wait_unlocked(&mut self.conn, cancel).await?;
        let res = schema::table_stats(&mut self.conn, p.schema.as_deref()).await;
        res.map_err(|e| e.into_db(cancel.flag()))
    }

    async fn count_rows(
        &mut self,
        p: &TableParams,
        cancel: &CancelSignal,
    ) -> DbResult<CountRowsResult> {
        wait_unlocked(&mut self.conn, cancel).await?;
        let res = schema::count_rows(&mut self.conn, &p.schema, &p.table).await;
        res.map_err(|e| e.into_db(cancel.flag()))
    }

    async fn schema_metadata(
        &mut self,
        p: &SchemaMetadataParams,
        cancel: &CancelSignal,
    ) -> DbResult<SchemaMetadataResult> {
        let res = schema::schema_metadata(&mut self.conn, p.schema.as_deref(), cancel.flag()).await;
        res.map_err(|e| e.into_db(cancel.flag()))
    }

    async fn commit(&mut self, p: &CommitParams, cancel: &CancelSignal) -> DbResult<CommitResult> {
        if self.read_only {
            return Err(DbError::new(READ_ONLY, "connection is read-only"));
        }
        let info = schema::table_info(&mut self.conn, &p.schema, &p.table)
            .await
            .map_err(|e| e.into_db(cancel.flag()))?;
        let planned = commit::plan(Dialect::Sqlite, schema::quote_ident, p, &info.columns)?;
        commit_planned(&mut self.conn, &planned, cancel).await
    }

    async fn close(mut self) {
        // `close` của registry gọi `sqlite3_interrupt` cả khi connection rỗi; cờ treo đó làm checkpoint
        // lúc đóng thất bại nên `-wal` không được dọn. SQLite xoá cờ khi một câu mới bắt đầu
        // (không còn câu nào đang chạy), nên chạy một câu rẻ trước khi đóng.
        let _ = sqlx::query("SELECT 1")
            .persistent(false)
            .execute(&mut self.conn)
            .await;
        let _ = self.conn.close().await;
    }
}

/// Khoảng thử lại khi khoá bận (xem `run_when_unlocked`), cũng là độ trễ huỷ tối đa lúc chờ khoá.
const BEGIN_RETRY: Duration = Duration::from_millis(20);

/// `true` nếu lỗi là `SQLITE_BUSY` (kể cả mã mở rộng `SQLITE_BUSY_*`, mã chính nằm ở byte thấp).
fn is_busy(e: &sqlx::Error) -> bool {
    e.as_database_error()
        .and_then(|d| d.code())
        .and_then(|c| c.parse::<i32>().ok())
        .is_some_and(|c| c & 0xff == libsqlite3_sys::SQLITE_BUSY)
}

/// `BEGIN IMMEDIATE` huỷ được ngay cả khi đang chờ khoá ghi.
async fn begin_immediate(conn: &mut SqliteConnection, cancel: &CancelSignal) -> DbResult<()> {
    run_when_unlocked(conn, "BEGIN IMMEDIATE", Some("ROLLBACK"), cancel).await
}

/// Chờ tới khi đọc được database, huỷ được trong lúc chờ. Gọi trước câu đọc chạy lâu: sau đó câu
/// đọc gần như không còn phải chờ khoá trong busy handler (không huỷ được).
async fn wait_unlocked(conn: &mut SqliteConnection, cancel: &CancelSignal) -> DbResult<()> {
    run_when_unlocked(conn, "SELECT 1 FROM sqlite_master LIMIT 1", None, cancel).await
}

/// Chạy `sql` khi khoá cho phép. Busy handler mặc định của SQLite
/// không xem `sqlite3_interrupt` nên ta tắt nó (`busy_timeout` 0, chỉ tồn tại trong hàm này) và
/// tự thử lại mỗi `BEGIN_RETRY` trong vòng có kiểm cờ huỷ, tối đa `BUSY_TIMEOUT`.
/// Khôi phục `busy_timeout` bằng C API chứ không bằng câu SQL để interrupt đến muộn không làm
/// hỏng việc khôi phục; nếu khôi phục lỗi sau khi `sql` đã thành công thì chạy `undo`.
async fn run_when_unlocked(
    conn: &mut SqliteConnection,
    sql: &'static str,
    undo: Option<&'static str>,
    cancel: &CancelSignal,
) -> DbResult<()> {
    super::set_busy(conn, 0).await?;
    let deadline = Instant::now() + super::BUSY_TIMEOUT;
    let result = loop {
        if cancel.is_cancelled() {
            break Err(cancelled());
        }
        match sqlx::query(sql).persistent(false).execute(&mut *conn).await {
            Ok(_) => break Ok(()),
            Err(e) if is_busy(&e) && Instant::now() < deadline => {
                tokio::time::sleep(BEGIN_RETRY).await;
            }
            Err(e) => break Err(map_sqlx(e, cancel.flag())),
        }
    };
    match super::set_busy(conn, super::busy_timeout_ms()).await {
        Ok(()) => result,
        Err(e) => {
            if let (Ok(()), Some(undo)) = (&result, undo) {
                let _ = control(conn, undo, cancel.flag()).await;
            }
            Err(e)
        }
    }
}

/// Chạy `planned` trong một transaction (`BEGIN IMMEDIATE` để lỗi khoá báo ngay ở đầu): một câu
/// lỗi hoặc không đúng 1 dòng thì rollback và báo `failure`. Huỷ giữa chừng thì rollback rồi trả
/// `cancelled` (SQLite tự rollback khi bị interrupt giữa transaction, `ROLLBACK` thừa thì bỏ qua lỗi).
async fn commit_planned(
    conn: &mut SqliteConnection,
    planned: &[Planned],
    cancel: &CancelSignal,
) -> DbResult<CommitResult> {
    let total = planned.len();
    if total == 0 {
        return Ok(CommitResult::committed(0));
    }
    let flag = cancel.flag();
    begin_immediate(conn, cancel).await?;
    for p in planned {
        let step = match &p.error {
            Some(msg) => Err(DbError::new(SQL_ERROR, msg.clone())),
            None if cancel.is_cancelled() => Err(cancelled()),
            None => run_planned(conn, p, flag).await,
        };
        let failure = match step {
            Ok(1) => continue,
            Ok(n) => p.failure(commit::row_count_message(n)),
            Err(e) if e.code == CANCELLED => {
                let _ = control(conn, "ROLLBACK", flag).await;
                return Err(e);
            }
            Err(e) => p.failure(e.message),
        };
        let _ = control(conn, "ROLLBACK", flag).await;
        return Ok(CommitResult::rolled_back(total, failure));
    }
    if let Err(e) = control(conn, "COMMIT", flag).await {
        let _ = control(conn, "ROLLBACK", flag).await;
        return Err(e);
    }
    Ok(CommitResult::committed(total))
}

/// Chạy `BEGIN`/`COMMIT`/`ROLLBACK`.
async fn control(
    conn: &mut SqliteConnection,
    sql: &'static str,
    cancel: &AtomicBool,
) -> DbResult<()> {
    sqlx::query(sql)
        .persistent(false)
        .execute(&mut *conn)
        .await
        .map(drop)
        .map_err(|e| map_sqlx(e, cancel))
}

/// Chạy một câu của `commit` với tham số bind, trả số dòng bị ảnh hưởng.
async fn run_planned(
    conn: &mut SqliteConnection,
    p: &Planned,
    cancel: &AtomicBool,
) -> DbResult<u64> {
    let mut q = sqlx::query(AssertSqlSafe(p.sql.as_str())).persistent(false);
    for v in &p.params {
        q = match v {
            Param::Null => q.bind(Option::<&str>::None),
            Param::Text(s) => q.bind(s.as_str()),
            Param::Bytes(b) => q.bind(b.as_slice()),
        };
    }
    let done = q
        .execute(&mut *conn)
        .await
        .map_err(|e| map_sqlx(e, cancel))?;
    Ok(done.rows_affected())
}

/// Xử lý race giữa `s3b_cancel` và lúc request vừa đọc xong trang: `cancel` có thể chạy sau khi
/// `read_page` xong nhưng trước `set_running(0)`, để lại cờ interrupt treo của SQLite trong cursor
/// còn mở (lần `fetch` sau sẽ lỗi `interrupted` thay vì `cancelled`).
///
/// Gọi SAU `set_running(id, 0)` (cùng lock với `cancel`, nên từ đây không còn interrupt nào cho
/// request này); mọi interrupt trước đó đều đi sau khi cờ huỷ bật, nên chỉ cần kiểm cờ. Cờ đã bật
/// mà còn giữ cursor thì bỏ cursor (finalize) và trả `cancelled`.
fn drop_cursor_if_cancelled<'c, T>(
    res: DbResult<T>,
    held: Option<Held<'c>>,
    cancel: &AtomicBool,
) -> (DbResult<T>, Option<Held<'c>>) {
    if held.is_some() && cancel.load(Ordering::SeqCst) {
        (Err(cancelled()), None)
    } else {
        (res, held)
    }
}

/// Lỗi sqlx -> `cancelled` nếu request bị huỷ, ngược lại `sqlError`.
/// Huỷ bằng `sqlite3_interrupt` làm SQLite trả lỗi `interrupted`; ta nhận ra qua cờ `cancel`.
pub fn map_sqlx(e: sqlx::Error, cancel: &AtomicBool) -> DbError {
    if cancel.load(Ordering::SeqCst) {
        return cancelled();
    }
    let msg = match &e {
        sqlx::Error::Database(d) => d.message().to_owned(),
        other => other.to_string(),
    };
    DbError::new(SQL_ERROR, msg)
}

/// Đọc một trang: tối đa `page_size` dòng và dừng sớm khi vượt `max_bytes` (luôn có ≥ 1 dòng,
/// xem `PageBuilder`).
///
/// Hàm đồng bộ (không `async`): `sqlite3_step` chặn thread cho tới khi có dòng, có thể rất lâu với
/// câu nặng. `block_in_place` báo cho tokio chuyển các task khác sang thread khác trong lúc đó để
/// không làm đói runtime (chỉ dùng được trên runtime multi-thread, đúng cái `context::init` tạo).
fn read_page(
    stmt: &mut raw::Stmt<'_>,
    peeked: &mut Option<Peeked>,
    limits: Limits,
    cancel: &AtomicBool,
) -> DbResult<Page> {
    tokio::task::block_in_place(|| {
        let mut page = PageBuilder::resume(limits, peeked.take())?;
        // Đọc cả khi trang đã đầy: dòng thừa đó là dòng đọc trước, cho biết kết quả đã hết chưa.
        loop {
            if cancel.load(Ordering::SeqCst) {
                return Err(cancelled());
            }
            match page.read(|| stmt.next_row()) {
                Ok(None) => return Ok(page.finish(true)),
                Ok(Some(cells)) if page.is_full() => {
                    *peeked = Some(Ok(cells));
                    return Ok(page.finish(false));
                }
                Ok(Some(cells)) => page.push(cells),
                // Huỷ bằng `sqlite3_interrupt` làm SQLite trả lỗi `interrupted`; nhận ra qua cờ `cancel`.
                Err(_) if cancel.load(Ordering::SeqCst) => return Err(cancelled()),
                // Trang đã đầy thì trả trang trước, lỗi báo ở lần fetch sau.
                Err(msg) if page.is_full() => {
                    *peeked = Some(Err(DbError::new(SQL_ERROR, msg)));
                    return Ok(page.finish(false));
                }
                Err(msg) => return Err(DbError::new(SQL_ERROR, msg)),
            }
        }
    })
}

/// Script bị huỷ: `current` là câu `cancelled`, mỗi câu trong `after` là một câu `notRun`.
fn cancel_rest(out: &mut Vec<StatementResult>, current: &str, after: &[u8], start: Instant) {
    out.push(cancelled_statement(out.len(), current, start));
    let mut rest = after;
    let mut texts = Vec::new();
    while !split::only_trivia(rest) {
        let (one, tail) = rest.split_at(split::next_statement(rest).len());
        if !split::only_trivia(one) {
            texts.push(String::from_utf8_lossy(one).trim().to_owned());
        }
        rest = tail;
    }
    let first = out.len();
    push_not_run(out, (first..).zip(texts.iter().map(String::as_str)));
}

/// Trang của câu người dùng chạy: không dừng vì cờ huỷ, chỉ `sqlite3_interrupt` mới ngắt. Câu ghi
/// bị ngắt ở dòng đọc trước đã rollback cả câu nên cũng là `cancelled`.
fn read_user_page(
    held: &mut Held<'_>,
    limits: Limits,
    cancel: &AtomicBool,
    write: bool,
) -> DbResult<Page> {
    let never = AtomicBool::new(false);
    let page = read_page(&mut held.stmt, &mut held.peeked, limits, &never);
    let lost = page.is_err() || (write && matches!(held.peeked, Some(Err(_))));
    if lost && cancel.load(Ordering::SeqCst) {
        return Err(cancelled());
    }
    page
}

/// Lỗi khoá handle thì coi là không trong transaction: `execute` ngay sau đó sẽ báo lỗi.
async fn in_transaction(conn: &mut SqliteConnection) -> bool {
    conn.lock_handle()
        .await
        .is_ok_and(|mut handle| raw::in_transaction(&mut handle))
}

/// Chạy lần lượt các câu trong `sql`, dừng ở câu lỗi đầu tiên (lỗi từng câu nằm trong
/// `StatementResult.error`, không làm hỏng cả request). Câu cuối là SELECT còn dòng thì trả
/// cursor để actor giữ (Q3).
///
/// Trả `(kết quả, cursor)`; `Held<'c>` mượn `conn` nên `conn` chỉ dùng lại được sau khi bỏ cursor.
/// Huỷ thì câu đang xét là `cancelled`, các câu sau `notRun`; lỗi cấp request (`Err`) chỉ dành cho
/// lỗi nội bộ.
async fn execute<'c>(
    conn: &'c mut SqliteConnection,
    sql: &str,
    limits: Limits,
    cancel: &AtomicBool,
    cursor_id: u64,
) -> (DbResult<Vec<StatementResult>>, Option<Held<'c>>) {
    let bytes = sql.as_bytes();
    let mut offset = 0;
    let mut out: Vec<StatementResult> = Vec::new();
    loop {
        let rest = &bytes[offset..];
        if split::only_trivia(rest) {
            return (Ok(out), None);
        }
        let start = Instant::now();
        let index = out.len();
        // Huỷ trước khi có câu đã prepare: tự cắt câu đầu của phần còn lại.
        let cancel_unprepared = |mut out: Vec<StatementResult>| {
            let current = split::next_statement(rest);
            let text = String::from_utf8_lossy(current);
            cancel_rest(&mut out, text.trim(), &rest[current.len()..], start);
            (Ok(out), None)
        };
        if cancel.load(Ordering::SeqCst) {
            return cancel_unprepared(out);
        }

        // Prepare lười ngay trước khi chạy để câu sau thấy được thay đổi schema của câu trước.
        // `lock_handle` mượn connection để gọi SQLite C API trong `raw`; hết khối `match` là trả lại.
        let prepared = match conn.lock_handle().await {
            Ok(mut handle) => raw::prepare_next(&mut handle, rest),
            Err(e) => return (Err(DbError::internal(e.to_string())), None),
        };
        let prepared = match prepared {
            Ok(p) => p,
            // `s3b_cancel` có thể bật cờ ngay sau kiểm tra đầu vòng lặp rồi interrupt làm prepare
            // lỗi `interrupted`: đó là huỷ chứ không phải lỗi SQL của câu.
            Err(_) if cancel.load(Ordering::SeqCst) => return cancel_unprepared(out),
            Err(msg) => {
                let text = String::from_utf8_lossy(split::first_statement(rest));
                out.push(statement_error(index, text.trim(), start, msg));
                return (Ok(out), None);
            }
        };
        let text = String::from_utf8_lossy(&rest[..prepared.consumed])
            .trim()
            .to_owned();
        offset += prepared.consumed;
        // `columns = None`: đoạn vừa tiêu thụ không có câu lệnh nào, bỏ qua và prepare đoạn tiếp.
        let Some(columns) = prepared.columns else {
            if prepared.consumed == 0 {
                return (Err(DbError::internal("empty statement")), None);
            }
            continue;
        };
        let after = &bytes[offset..];
        let is_last = split::only_trivia(after);
        // Chưa chạy gì của câu này: bỏ luôn, `read_user_page` không xem cờ trước bước đầu.
        if cancel.load(Ordering::SeqCst) {
            cancel_rest(&mut out, &text, after, start);
            return (Ok(out), None);
        }

        // Không có cột: INSERT/UPDATE/DDL... chạy rồi báo số dòng bị ảnh hưởng.
        if columns.is_empty() {
            match run_affected(conn, &text, cancel).await {
                Ok(n) => out.push(affected_statement(index, text, n, start)),
                Err(e) if e.code == CANCELLED => {
                    cancel_rest(&mut out, &text, after, start);
                    return (Ok(out), None);
                }
                Err(e) => {
                    out.push(statement_error(index, &text, start, e.message));
                    return (Ok(out), None);
                }
            }
            continue;
        }

        let write = is_write(&text);
        if !is_last {
            // Q3: chỉ câu cuối giữ cursor; câu trước chỉ lấy trang đầu rồi bỏ phần còn lại.
            let page = match open_cursor(conn, &text, cursor_id).await {
                Ok(mut held) => read_user_page(&mut held, limits, cancel, write),
                Err(e) => Err(e),
            };
            match page {
                Ok(page) => out.push(rows_statement(index, text, columns, page, None, start)),
                // `open_cursor` không biết cờ huỷ: interrupt làm prepare lỗi vẫn là huỷ.
                Err(_) if cancel.load(Ordering::SeqCst) => {
                    cancel_rest(&mut out, &text, after, start);
                    return (Ok(out), None);
                }
                Err(e) => {
                    out.push(statement_error(index, &text, start, e.message));
                    return (Ok(out), None);
                }
            }
            continue;
        }

        // Câu cuối: mọi nhánh bên dưới đều return, nên borrow `'c` của cursor không chặn vòng lặp.
        let mut held = match open_cursor(conn, &text, cursor_id).await {
            Ok(held) => held,
            Err(_) if cancel.load(Ordering::SeqCst) => {
                cancel_rest(&mut out, &text, after, start);
                return (Ok(out), None);
            }
            Err(e) => {
                out.push(statement_error(index, &text, start, e.message));
                return (Ok(out), None);
            }
        };
        return match read_user_page(&mut held, limits, cancel, write) {
            Ok(page) => {
                let done = page.done;
                let cursor = (!done).then_some(cursor_id);
                out.push(rows_statement(index, text, columns, page, cursor, start));
                // `done` thì `held` bị drop ở cuối khối: câu được finalize, nhả connection.
                (Ok(out), if done { None } else { Some(held) })
            }
            Err(e) if e.code == CANCELLED => {
                cancel_rest(&mut out, &text, after, start);
                (Ok(out), None)
            }
            Err(e) => {
                out.push(statement_error(index, &text, start, e.message));
                (Ok(out), None)
            }
        };
    }
}

/// Mở cursor cho một câu SELECT: khoá handle của connection rồi prepare lại câu để đọc dòng.
/// (Prepare lần hai rẻ so với đọc dòng; đổi lại không phải giữ handle khi chưa biết câu có
/// trả dòng hay không, và borrow của connection chỉ bắt đầu từ đây.)
async fn open_cursor<'c>(
    conn: &'c mut SqliteConnection,
    sql: &str,
    cursor_id: u64,
) -> DbResult<Held<'c>> {
    let handle = conn
        .lock_handle()
        .await
        .map_err(|e| DbError::internal(e.to_string()))?;
    // `prepare` nhận handle theo giá trị: khoá được cất vào `Stmt` và sống cùng câu.
    let stmt =
        raw::Stmt::prepare(handle, sql.as_bytes()).map_err(|msg| DbError::new(SQL_ERROR, msg))?;
    Ok(Held {
        cursor_id,
        stmt,
        peeked: None,
        _shield: None,
    })
}

/// Chạy câu không trả cột. `sqlx` báo `rows_affected` của câu DML gần nhất kể cả khi câu này là
/// DDL, nên chỉ tin nó khi tổng số thay đổi của connection thật sự tăng.
/// Trả `Ok(số dòng)`; `.execute(&mut *conn)` mượn tạm connection (reborrow) để dùng lại `conn` ngay sau đó.
async fn run_affected(
    conn: &mut SqliteConnection,
    sql: &str,
    cancel: &AtomicBool,
) -> DbResult<i64> {
    let before = changes(conn).await?;
    let result = sqlx::query(AssertSqlSafe(sql.to_owned()))
        .persistent(false)
        .execute(&mut *conn)
        .await
        .map_err(|e| map_sqlx(e, cancel))?;
    let after = changes(conn).await?;
    Ok(if after != before {
        i64::try_from(result.rows_affected()).unwrap_or(i64::MAX)
    } else {
        0
    })
}

/// Tổng số dòng đã thay đổi của connection (cầu nối async tới `raw::total_changes`).
async fn changes(conn: &mut SqliteConnection) -> DbResult<i32> {
    let mut handle = conn
        .lock_handle()
        .await
        .map_err(|e| DbError::internal(e.to_string()))?;
    Ok(raw::total_changes(&mut handle))
}

/// `SELECT * FROM <schema>.<table>`; tên được `quote_ident` nên không thể chèn SQL.
fn table_sql(p: &TableRowsParams) -> String {
    format!(
        "SELECT * FROM {}.{}",
        schema::quote_ident(&p.schema),
        schema::quote_ident(&p.table)
    )
}

/// Trang đầu của tab Data chạy qua `execute` (có cột + `StatementResult`); trả kèm `Held` của
/// câu đó, `Session::table_rows` bỏ nó rồi chuyển sang `PagedTable` cho các trang sau.
/// Kiểm table tồn tại trước để báo `tableNotFound`; tên được `quote_ident` nên không thể chèn SQL.
async fn table_rows<'c>(
    conn: &'c mut SqliteConnection,
    p: &TableRowsParams,
    cancel: &CancelSignal,
    cursor_id: u64,
) -> (DbResult<StatementResult>, Option<Held<'c>>) {
    match schema::table_exists(conn, &p.schema, &p.table).await {
        Ok(true) => {}
        Ok(false) => {
            return (
                Err(DbError::new(TABLE_NOT_FOUND, "table does not exist")),
                None,
            );
        }
        Err(e) => return (Err(e.into_db(cancel.flag())), None),
    }
    let sql = table_sql(p);
    let limits = Limits::new(p.page_size, p.max_page_bytes);
    let (res, held) = execute(conn, &sql, limits, cancel.flag(), cursor_id).await;
    // `execute` là đường của người dùng (trả câu `cancelled`); tab Data huỷ là lỗi cả request.
    if cancel.is_cancelled() {
        return (Err(cancelled()), None);
    }
    // `and_then`: chỉ chạy closure khi `res` là `Ok`; lấy câu đầu tiên, lỗi của câu đó thành lỗi cả request.
    let first = res.and_then(|statements| {
        let first = statements.into_iter().next();
        match first {
            Some(s) => match s.error {
                Some(err) => Err(err),
                None => Ok(s),
            },
            None => Err(DbError::internal("no statement result")),
        }
    });
    (first, held)
}

#[cfg(test)]
#[path = "../../../tests/unit/drivers/sqlite/actor.rs"]
mod tests;
