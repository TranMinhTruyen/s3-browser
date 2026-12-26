//! Test của `drivers::actor::run`/`spawn_actor`: dùng `Driver` giả ghi lại từng lời gọi để kiểm
//! thứ tự và điều kiện gọi các điểm riêng của driver (`ready`, `refuse_execute`, `finish_execute`,
//! `after_command`, `close`), cùng cursor giả để kiểm `hold`/`abandon`.

use super::*;
use crate::drivers::cancel_wait::CancelWait;
use crate::drivers::common::{PageBuilder, affected_statement};
use crate::protocol::{CANCELLED, CURSOR_NOT_FOUND, ExecuteParams, FetchParams, FetchResult};
use serde_json::json;
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering};
use std::time::Instant;
use tokio::sync::oneshot;

type Log = Arc<Mutex<Vec<String>>>;

fn push(log: &Log, what: impl Into<String>) {
    log.lock().unwrap().push(what.into());
}

fn snapshot(log: &Log) -> Vec<String> {
    log.lock().unwrap().clone()
}

fn count(log: &Log, what: &str) -> usize {
    snapshot(log).iter().filter(|e| *e == what).count()
}

fn position(log: &Log, what: &str) -> usize {
    snapshot(log)
        .iter()
        .position(|e| e == what)
        .unwrap_or_else(|| panic!("không có `{what}` trong {:?}", snapshot(log)))
}

/// Cursor giả: `remaining` trang nữa, mỗi trang một dòng `pN`.
struct FakeCursor {
    id: u64,
    remaining: usize,
    log: Log,
}

impl Cursor for FakeCursor {
    fn id(&self) -> u64 {
        self.id
    }

    fn is_user(&self) -> bool {
        false
    }

    async fn next_page(
        &mut self,
        limits: Limits,
        _wait: &CancelWait<'_>,
    ) -> DbResult<crate::drivers::common::Page> {
        push(&self.log, format!("next_page:{}", self.id));
        self.remaining -= 1;
        let mut b = PageBuilder::new(limits);
        b.push(vec![Some(format!("p{}", self.remaining))]);
        Ok(b.finish(self.remaining == 0))
    }

    async fn abandon(self) {
        push(&self.log, format!("abandon:{}", self.id));
    }
}

/// Driver giả đủ mọi method; mọi lời gọi ghi vào `log`.
struct Fake {
    log: Log,
    /// `execute` trả cursor với số trang này (0 = không cursor).
    cursor_pages: usize,
    /// `refuse_execute` từ chối đúng một lần khi cờ bật.
    refuse_once: AtomicBool,
    /// Request id cần `Registry::cancel` ngay trong lệnh (0 = tắt): chứng minh `running` đang bật.
    probe: Arc<AtomicU64>,
    /// `ready` trả lỗi `SQL_ERROR` đúng một lần khi cờ bật (N1: connection chưa rảnh).
    ready_fail_once: Arc<AtomicBool>,
    /// `wrote` mà `execute` trả.
    wrote: bool,
}

impl Fake {
    fn new(log: &Log) -> Self {
        Self {
            log: log.clone(),
            cursor_pages: 0,
            refuse_once: AtomicBool::new(false),
            probe: Arc::new(AtomicU64::new(0)),
            ready_fail_once: Arc::new(AtomicBool::new(false)),
            wrote: false,
        }
    }

    /// Gọi `cancel` cho request đang chạy; chỉ ngắt (đếm vào `Spy`) khi `running` đúng request đó.
    fn poke(&self) {
        let rid = self.probe.load(Ordering::SeqCst);
        if rid != 0 {
            context::global().cancel(rid);
        }
    }
}

impl Driver for Fake {
    type Cursor<'a> = FakeCursor;
    type RowsCursor<'a> = FakeCursor;
    const METHODS: Methods = Methods {
        table_rows: true,
        schema_tree: true,
        table_info: true,
        list_databases: true,
        ..Methods::NONE
    };

    async fn ready(&mut self, _cancel: &CancelSignal) -> DbResult<()> {
        push(&self.log, "ready");
        if self.ready_fail_once.swap(false, Ordering::SeqCst) {
            return Err(DbError::new(crate::protocol::SQL_ERROR, "not idle"));
        }
        Ok(())
    }

    fn refuse_execute(&self) -> Option<DbError> {
        push(&self.log, "refuse_execute");
        self.refuse_once.swap(false, Ordering::SeqCst).then(|| {
            DbError::new(
                crate::protocol::SQL_ERROR,
                "connection is broken, reconnect",
            )
        })
    }

    async fn execute(
        &mut self,
        sql: &str,
        _limits: Limits,
        _cancel: &CancelSignal,
        cursor_id: u64,
        _running: &Running,
    ) -> (DbResult<ExecuteResult>, Option<FakeCursor>) {
        push(&self.log, format!("execute:{sql}"));
        self.poke();
        let mut st = affected_statement(0, sql.to_owned(), 1, Instant::now());
        let wrote = self.wrote;
        let result = |st| {
            Ok(ExecuteResult {
                statements: vec![st],
                wrote,
            })
        };
        if self.cursor_pages == 0 {
            return (result(st), None);
        }
        st.cursor_id = Some(cursor_id);
        let cursor = FakeCursor {
            id: cursor_id,
            remaining: self.cursor_pages,
            log: self.log.clone(),
        };
        (result(st), Some(cursor))
    }

    async fn finish_execute(&mut self, res: &mut DbResult<ExecuteResult>, _cancel: &CancelSignal) {
        push(&self.log, "finish_execute");
        self.poke();
        if let Ok(result) = res {
            result.statements[0].rows_affected = Some(42);
        }
    }

    async fn table_rows(
        &mut self,
        p: &TableRowsParams,
        _cancel: &CancelSignal,
        cursor_id: u64,
        _running: &Running,
    ) -> (DbResult<StatementResult>, Option<FakeCursor>) {
        push(&self.log, format!("table_rows:{}", p.table));
        self.poke();
        let mut st = affected_statement(0, p.table.clone(), 1, Instant::now());
        if self.cursor_pages == 0 {
            return (Ok(st), None);
        }
        st.cursor_id = Some(cursor_id);
        let cursor = FakeCursor {
            id: cursor_id,
            remaining: self.cursor_pages,
            log: self.log.clone(),
        };
        (Ok(st), Some(cursor))
    }

    async fn schema_tree(&mut self, _cancel: &CancelSignal) -> DbResult<SchemaTreeResult> {
        push(&self.log, "schema_tree");
        self.poke();
        Ok(SchemaTreeResult { schemas: vec![] })
    }

    async fn table_info(
        &mut self,
        p: &TableParams,
        _cancel: &CancelSignal,
    ) -> DbResult<TableInfoResult> {
        push(&self.log, format!("table_info:{}", p.table));
        self.poke();
        Ok(TableInfoResult {
            columns: vec![],
            indexes: vec![],
            constraints: vec![],
            foreign_keys: vec![],
            ddl: None,
        })
    }

    async fn list_databases(&mut self, _cancel: &CancelSignal) -> DbResult<ListDatabasesResult> {
        push(&self.log, "list_databases");
        self.poke();
        Ok(ListDatabasesResult {
            databases: vec!["a".into(), "b".into()],
        })
    }

    fn after_command(&mut self) {
        push(&self.log, "after_command");
    }

    async fn close(self) {
        push(&self.log, "close");
    }
}

/// Driver chỉ cài phần bắt buộc: 4 method không bắt buộc dùng mặc định `unsupported`.
struct Bare {
    log: Log,
}

impl Driver for Bare {
    type Cursor<'a> = FakeCursor;
    type RowsCursor<'a> = FakeCursor;

    async fn execute(
        &mut self,
        _sql: &str,
        _limits: Limits,
        _cancel: &CancelSignal,
        _cursor_id: u64,
        _running: &Running,
    ) -> (DbResult<ExecuteResult>, Option<FakeCursor>) {
        let empty = ExecuteResult {
            statements: vec![],
            wrote: false,
        };
        (Ok(empty), None)
    }

    async fn close(self) {
        push(&self.log, "close");
    }
}

/// Đếm số lần connection bị ngắt (`Registry::cancel` khi `running` khớp request).
struct Spy(Arc<AtomicUsize>);

impl Interrupt for Spy {
    fn interrupt(&self) {
        self.0.fetch_add(1, Ordering::SeqCst);
    }
}

static NEXT_REQUEST: AtomicU64 = AtomicU64::new(7_000_000_000);

/// Actor đang chạy `run` với driver giả: kênh lệnh, request guard giữ sống và bộ đếm interrupt.
fn schema_metadata_params() -> SchemaMetadataParams {
    serde_json::from_value(json!({"connId": 1, "schema": null})).unwrap()
}

fn create_foreign_key_params() -> crate::protocol::CreateForeignKeyParams {
    serde_json::from_value(json!({
        "connId": 1, "schema": "s", "table": "t", "column": "c", "refSchema": "s",
        "refTable": "r", "refColumn": "id", "name": "fk", "onDelete": "CASCADE",
        "onUpdate": "CASCADE"
    }))
    .unwrap()
}

struct Rig {
    id: u64,
    tx: mpsc::Sender<Cmd>,
    hits: Arc<AtomicUsize>,
    guards: Vec<context::RequestGuard>,
    seq: u64,
    task: tokio::task::JoinHandle<()>,
}

impl Rig {
    fn start<D: Driver>(driver: D) -> Self {
        let reg = context::global();
        let id = reg.next_conn_id();
        let hits = Arc::new(AtomicUsize::new(0));
        let (tx, rx) = mpsc::channel(8);
        reg.add_conn(id, "fake", tx.clone(), Arc::new(Spy(hits.clone())));
        Self {
            id,
            tx,
            hits,
            guards: Vec::new(),
            seq: 0,
            task: tokio::spawn(run(id, driver, rx)),
        }
    }

    /// Id của request kế tiếp: duy nhất toàn process vì `connId` duy nhất (test chạy song song).
    fn peek_rid(&self) -> u64 {
        7_000_000_000 + self.id * 1000 + self.seq
    }

    /// Job mới với request id duy nhất đã đăng ký vào registry (cho `cancel`).
    fn job<P, R>(&mut self, params: P) -> (Job<P, R>, oneshot::Receiver<DbResult<R>>, u64) {
        let rid = self.peek_rid();
        self.seq += 1;
        let guard = context::global().begin_request(rid, self.id);
        let (reply, rx) = oneshot::channel();
        let job = Job {
            id: rid,
            params,
            cancel: guard.flag.clone(),
            reply,
        };
        self.guards.push(guard);
        (job, rx, rid)
    }

    async fn execute(&mut self, sql: &str) -> (DbResult<ExecuteResult>, u64) {
        let (job, rx, rid) = self.job(execute_params(sql));
        self.tx.send(Cmd::Execute(job)).await.unwrap();
        (rx.await.unwrap(), rid)
    }

    async fn fetch(&mut self, cursor_id: u64) -> (DbResult<FetchResult>, u64) {
        let params: FetchParams = serde_json::from_value(json!({
            "connId": self.id, "cursorId": cursor_id, "pageSize": 10, "maxPageBytes": 1 << 20
        }))
        .unwrap();
        let (job, rx, rid) = self.job(params);
        self.tx.send(Cmd::Fetch(job)).await.unwrap();
        (rx.await.unwrap(), rid)
    }

    async fn table_rows(&mut self, table: &str) -> (DbResult<StatementResult>, u64) {
        let params: TableRowsParams = serde_json::from_value(json!({
            "connId": self.id, "schema": "s", "table": table, "pageSize": 10, "maxPageBytes": 1 << 20
        }))
        .unwrap();
        let (job, rx, rid) = self.job(params);
        self.tx.send(Cmd::TableRows(job)).await.unwrap();
        (rx.await.unwrap(), rid)
    }

    async fn schema_tree(&mut self) -> (DbResult<SchemaTreeResult>, u64) {
        let (job, rx, rid) = self.job(());
        self.tx.send(Cmd::SchemaTree(job)).await.unwrap();
        (rx.await.unwrap(), rid)
    }

    async fn table_info(&mut self, table: &str) -> (DbResult<TableInfoResult>, u64) {
        let params: TableParams =
            serde_json::from_value(json!({"connId": self.id, "schema": "s", "table": table}))
                .unwrap();
        let (job, rx, rid) = self.job(params);
        self.tx.send(Cmd::TableInfo(job)).await.unwrap();
        (rx.await.unwrap(), rid)
    }

    async fn schema_metadata(&mut self) -> (DbResult<SchemaMetadataResult>, u64) {
        let (job, rx, rid) = self.job(schema_metadata_params());
        self.tx.send(Cmd::SchemaMetadata(job)).await.unwrap();
        (rx.await.unwrap(), rid)
    }

    async fn list_databases(&mut self) -> (DbResult<ListDatabasesResult>, u64) {
        let (job, rx, rid) = self.job(());
        self.tx.send(Cmd::ListDatabases(job)).await.unwrap();
        (rx.await.unwrap(), rid)
    }

    /// Gửi `Close` qua kênh rồi chờ actor báo xong và task kết thúc.
    async fn close(self) {
        let (done, rx) = oneshot::channel();
        self.tx.send(Cmd::Close(done)).await.unwrap();
        rx.await.expect("actor báo đã đóng");
        self.task.await.unwrap();
    }
}

fn execute_params(sql: &str) -> ExecuteParams {
    serde_json::from_value(json!({
        "connId": 1, "sql": sql, "pageSize": 10, "maxPageBytes": 1 << 20
    }))
    .unwrap()
}

fn new_log() -> Log {
    Arc::new(Mutex::new(Vec::new()))
}

fn code<T>(res: DbResult<T>) -> &'static str {
    res.err().expect("phải lỗi").code
}

fn only_statement(res: DbResult<ExecuteResult>) -> StatementResult {
    let mut statements = res.expect("phải ok").statements;
    assert_eq!(statements.len(), 1);
    statements.remove(0)
}

// ---- ready ----

#[tokio::test]
async fn ready_runs_before_every_request_command() {
    let log = new_log();
    let mut rig = Rig::start(Fake::new(&log));
    rig.execute("e").await.0.ok().unwrap();
    rig.table_rows("t").await.0.ok().unwrap();
    rig.schema_tree().await.0.ok().unwrap();
    rig.table_info("t").await.0.ok().unwrap();
    rig.list_databases().await.0.ok().unwrap();
    assert_eq!(code(rig.fetch(1).await.0), CURSOR_NOT_FOUND);
    let events = snapshot(&log);
    // Mỗi lệnh có request (6, kể cả Fetch không cursor) có một `ready` đứng ngay trước nó.
    assert_eq!(count(&log, "ready"), 6, "{events:?}");
    for (i, e) in events.iter().enumerate() {
        if e.starts_with("execute:") || e.starts_with("table_rows:") || e == "schema_tree" {
            // `refuse_execute` (kiểm trước `execute`) có thể nằm giữa `ready` và `execute`.
            let prev = if events[i - 1] == "refuse_execute" {
                i - 2
            } else {
                i - 1
            };
            assert_eq!(events[prev], "ready", "{events:?}");
        }
    }
    // `refuse_execute` (kiểm trước `execute`) đứng sau `ready`, không trước.
    assert!(position(&log, "ready") < position(&log, "refuse_execute"));
    rig.close().await;
}

// N1: `ready` trả lỗi → lệnh nhận đúng lỗi, `running` được gỡ, lệnh sau vẫn chạy.
#[tokio::test]
async fn ready_error_rejects_the_command_without_running_it_and_the_next_command_still_runs() {
    let log = new_log();
    let fake = Fake::new(&log);
    fake.ready_fail_once.store(true, Ordering::SeqCst);
    let mut rig = Rig::start(fake);
    let (res, rid) = rig.schema_tree().await;
    let e = res.err().expect("phải lỗi");
    assert_eq!(
        (e.code, e.message.as_str()),
        (crate::protocol::SQL_ERROR, "not idle")
    );
    assert_eq!(count(&log, "schema_tree"), 0, "{:?}", snapshot(&log));
    assert_eq!(count(&log, "after_command"), 0);
    // `running` đã gỡ: huỷ request đó không ngắt connection.
    context::global().cancel(rid);
    assert_eq!(rig.hits.load(Ordering::SeqCst), 0);
    // Lệnh sau chạy bình thường.
    rig.schema_tree().await.0.ok().unwrap();
    assert_eq!(count(&log, "schema_tree"), 1);
    rig.close().await;
}

#[tokio::test]
async fn ready_error_rejects_an_execute_before_refuse_execute_and_execute() {
    let log = new_log();
    let fake = Fake::new(&log);
    fake.ready_fail_once.store(true, Ordering::SeqCst);
    let mut rig = Rig::start(fake);
    assert_eq!(code(rig.execute("e1").await.0), crate::protocol::SQL_ERROR);
    assert_eq!(count(&log, "refuse_execute"), 0);
    assert_eq!(count(&log, "execute:e1"), 0);
    let st = only_statement(rig.execute("e2").await.0);
    assert_eq!(st.rows_affected, Some(42));
    rig.close().await;
}

#[tokio::test]
async fn command_cancelled_before_running_never_reaches_the_driver() {
    let log = new_log();
    let mut rig = Rig::start(Fake::new(&log));
    // Execute đã huỷ trước khi actor lấy ra.
    let (job, rx, first_rid) = rig.job(execute_params("never"));
    job.cancel.cancel();
    rig.tx.send(Cmd::Execute(job)).await.unwrap();
    assert_eq!(code(rx.await.unwrap()), CANCELLED);
    // Các loại lệnh khác cũng vậy.
    let (job, rx, _) = rig.job(());
    job.cancel.cancel();
    rig.tx.send(Cmd::SchemaTree(job)).await.unwrap();
    assert_eq!(code(rx.await.unwrap()), CANCELLED);
    let (job, rx, _) = rig.job(());
    job.cancel.cancel();
    rig.tx.send(Cmd::ListDatabases(job)).await.unwrap();
    assert_eq!(code(rx.await.unwrap()), CANCELLED);
    let (job, rx, _) = rig.job(schema_metadata_params());
    job.cancel.cancel();
    rig.tx.send(Cmd::SchemaMetadata(job)).await.unwrap();
    assert_eq!(code(rx.await.unwrap()), CANCELLED);
    let (job, rx, _) = rig.job(FetchParams {
        conn_id: 1,
        cursor_id: 1,
        page_size: 1,
        max_page_bytes: 1,
    });
    job.cancel.cancel();
    rig.tx.send(Cmd::Fetch(job)).await.unwrap();
    assert_eq!(code(rx.await.unwrap()), CANCELLED);
    let (job, rx, _) = rig.job(create_foreign_key_params());
    job.cancel.cancel();
    rig.tx.send(Cmd::CreateForeignKey(job)).await.unwrap();
    assert_eq!(code(rx.await.unwrap()), CANCELLED);
    // Driver không bị gọi gì (kể cả `ready`, `refuse_execute`, `after_command`).
    assert!(snapshot(&log).is_empty(), "{:?}", snapshot(&log));
    // `running` đã gỡ: cancel tiếp không ngắt connection.
    context::global().cancel(first_rid);
    assert_eq!(rig.hits.load(Ordering::SeqCst), 0);
    rig.close().await;
}

#[tokio::test]
async fn cancelled_execute_does_not_consume_a_cursor_id() {
    let log = new_log();
    let mut driver = Fake::new(&log);
    driver.cursor_pages = 2;
    let mut rig = Rig::start(driver);
    let (job, rx, _) = rig.job(execute_params("never"));
    job.cancel.cancel();
    rig.tx.send(Cmd::Execute(job)).await.unwrap();
    assert_eq!(code(rx.await.unwrap()), CANCELLED);
    let st = only_statement(rig.execute("real").await.0);
    assert_eq!(st.cursor_id, Some(1));
    rig.close().await;
}

// ---- refuse_execute ----

#[tokio::test]
async fn refused_execute_returns_that_error_and_skips_execute_and_after_command() {
    let log = new_log();
    let mut driver = Fake::new(&log);
    driver.refuse_once = AtomicBool::new(true);
    driver.cursor_pages = 2;
    let mut rig = Rig::start(driver);
    let (res, rid) = rig.execute("refused").await;
    let e = res.err().expect("phải lỗi");
    assert_eq!(e.code, crate::protocol::SQL_ERROR);
    assert_eq!(e.message, "connection is broken, reconnect");
    assert_eq!(count(&log, "execute:refused"), 0);
    assert_eq!(count(&log, "after_command"), 0);
    assert_eq!(count(&log, "finish_execute"), 0);
    // `running` đã gỡ trước khi trả lời.
    context::global().cancel(rid);
    assert_eq!(rig.hits.load(Ordering::SeqCst), 0);
    // `refuse_execute` không tăng `cursorId`: Execute kế tiếp nhận `cursor_id = 1`.
    let st = only_statement(rig.execute("next").await.0);
    assert_eq!(st.cursor_id, Some(1));
    assert_eq!(count(&log, "execute:next"), 1);
    rig.close().await;
}

// ---- after_command ----

#[tokio::test]
async fn after_command_runs_after_each_command_except_fetch_without_cursor() {
    let log = new_log();
    let mut rig = Rig::start(Fake::new(&log));
    let mut expected = 0;
    rig.execute("e").await.0.ok().unwrap();
    expected += 1;
    rig.table_rows("t").await.0.ok().unwrap();
    expected += 1;
    rig.schema_tree().await.0.ok().unwrap();
    expected += 1;
    rig.table_info("t").await.0.ok().unwrap();
    expected += 1;
    rig.list_databases().await.0.ok().unwrap();
    expected += 1;
    // Chờ lệnh cuối chạy xong `after_command` (nó chạy sau khi trả lời với Execute/TableRows).
    let _ = rig.fetch(99).await;
    assert_eq!(
        count(&log, "after_command"),
        expected,
        "{:?}",
        snapshot(&log)
    );
    rig.close().await;
}

#[tokio::test]
async fn after_command_runs_after_execute_that_holds_a_cursor_only_once_it_is_released() {
    let log = new_log();
    let mut driver = Fake::new(&log);
    driver.cursor_pages = 2;
    let mut rig = Rig::start(driver);
    rig.execute("e").await.0.ok().unwrap();
    // Cursor còn giữ: chưa `after_command`.
    assert_eq!(count(&log, "after_command"), 0);
    // Fetch hết cursor -> `hold` trả về -> `after_command`.
    assert!(!rig.fetch(1).await.0.ok().unwrap().done);
    assert!(rig.fetch(1).await.0.ok().unwrap().done);
    // Lệnh kế tiếp bảo đảm actor đã đi qua `after_command` của Execute.
    rig.list_databases().await.0.ok().unwrap();
    assert!(count(&log, "after_command") >= 1);
    assert!(position(&log, "abandon:1") < position(&log, "after_command"));
    rig.close().await;
}

// ---- Fetch không cursor ----

#[tokio::test]
async fn fetch_without_cursor_is_cursor_not_found_and_clears_running() {
    let log = new_log();
    let mut rig = Rig::start(Fake::new(&log));
    let (res, rid) = rig.fetch(5).await;
    assert_eq!(code(res), CURSOR_NOT_FOUND);
    context::global().cancel(rid);
    assert_eq!(rig.hits.load(Ordering::SeqCst), 0);
    // `ready` vẫn gọi (Fetch là lệnh có request); không `execute`, không `after_command`.
    assert_eq!(snapshot(&log), vec!["ready".to_string()]);
    rig.close().await;
}

// ---- 4 method mặc định ----

#[tokio::test]
async fn default_methods_return_invalid_request() {
    let log = new_log();
    let mut rig = Rig::start(Bare { log: log.clone() });
    let (r, _) = rig.table_rows("t").await;
    let e = r.err().unwrap();
    assert_eq!(e.code, INVALID_REQUEST);
    assert_eq!(e.message, "method not supported by driver");
    for res in [
        rig.schema_tree().await.0.err().unwrap(),
        rig.table_info("t").await.0.err().unwrap(),
        rig.list_databases().await.0.err().unwrap(),
        rig.schema_metadata().await.0.err().unwrap(),
    ] {
        assert_eq!(res.code, INVALID_REQUEST);
        assert_eq!(res.message, "method not supported by driver");
    }
    // N21: `createForeignKey` mặc định cũng từ chối, không chạm database.
    let (job, rx, _) = rig.job(create_foreign_key_params());
    rig.tx.send(Cmd::CreateForeignKey(job)).await.unwrap();
    let e = rx.await.unwrap().err().unwrap();
    assert_eq!(e.code, INVALID_REQUEST);
    assert_eq!(e.message, "method not supported by driver");
    // Driver còn dùng được sau khi các lệnh đó lỗi.
    assert!(rig.execute("x").await.0.is_ok());
    assert_eq!(unsupported().code, INVALID_REQUEST);
    rig.close().await;
    assert_eq!(count(&log, "close"), 1);
}

#[test]
fn bare_driver_supports_no_optional_method() {
    let m = <Bare as Driver>::METHODS;
    assert!(!m.table_rows && !m.schema_tree && !m.table_info && !m.list_databases);
    assert!(!m.schema_metadata);
}

// ---- Cursor và hold ----

#[tokio::test]
async fn execute_with_cursor_serves_fetch_of_that_id() {
    let log = new_log();
    let mut driver = Fake::new(&log);
    driver.cursor_pages = 3;
    let mut rig = Rig::start(driver);
    let st = only_statement(rig.execute("e").await.0);
    assert_eq!(st.cursor_id, Some(1));
    let page = rig.fetch(1).await.0.ok().unwrap();
    assert!(!page.done);
    assert_eq!(page.rows, vec![vec![Some("p2".to_string())]]);
    let page = rig.fetch(1).await.0.ok().unwrap();
    assert_eq!(page.rows, vec![vec![Some("p1".to_string())]]);
    let page = rig.fetch(1).await.0.ok().unwrap();
    assert!(page.done);
    assert_eq!(count(&log, "next_page:1"), 3);
    // Cursor hết: Fetch tiếp là `cursorNotFound`.
    assert_eq!(code(rig.fetch(1).await.0), CURSOR_NOT_FOUND);
    rig.close().await;
}

#[tokio::test]
async fn table_rows_cursor_is_held_like_execute() {
    let log = new_log();
    let mut driver = Fake::new(&log);
    driver.cursor_pages = 2;
    let mut rig = Rig::start(driver);
    let st = rig.table_rows("t").await.0.ok().unwrap();
    assert_eq!(st.cursor_id, Some(1));
    assert!(!rig.fetch(1).await.0.ok().unwrap().done);
    // Execute kế tiếp: cursor `tableRows` bị bỏ, `cursorId` tiếp tục tăng.
    let st = only_statement(rig.execute("e").await.0);
    assert_eq!(st.cursor_id, Some(2));
    assert!(position(&log, "abandon:1") < position(&log, "execute:e"));
    rig.close().await;
}

#[tokio::test]
async fn other_command_abandons_the_held_cursor_then_runs() {
    let log = new_log();
    let mut driver = Fake::new(&log);
    driver.cursor_pages = 3;
    let mut rig = Rig::start(driver);
    rig.execute("e").await.0.ok().unwrap();
    let dbs = rig.list_databases().await.0.ok().unwrap();
    assert_eq!(dbs.databases, vec!["a", "b"]);
    assert_eq!(count(&log, "abandon:1"), 1);
    assert!(position(&log, "abandon:1") < position(&log, "list_databases"));
    // Cursor đã bỏ: Fetch cũ không còn.
    assert_eq!(code(rig.fetch(1).await.0), CURSOR_NOT_FOUND);
    rig.close().await;
}

#[tokio::test]
async fn fetch_with_wrong_cursor_id_is_cursor_not_found_and_keeps_the_cursor() {
    let log = new_log();
    let mut driver = Fake::new(&log);
    driver.cursor_pages = 3;
    let mut rig = Rig::start(driver);
    rig.execute("e").await.0.ok().unwrap();
    assert_eq!(code(rig.fetch(99).await.0), CURSOR_NOT_FOUND);
    // `hold` trả lỗi tại chỗ, không bỏ cursor: Fetch đúng id vẫn đọc được.
    assert_eq!(count(&log, "abandon:1"), 0);
    assert_eq!(count(&log, "next_page:1"), 0);
    assert!(!rig.fetch(1).await.0.ok().unwrap().done);
    assert_eq!(count(&log, "next_page:1"), 1);
    rig.close().await;
}

#[tokio::test]
async fn close_while_holding_cursor_drops_it_without_abandon_and_closes_once() {
    let log = new_log();
    let mut driver = Fake::new(&log);
    driver.cursor_pages = 3;
    let mut rig = Rig::start(driver);
    rig.execute("e").await.0.ok().unwrap();
    rig.close().await;
    // `hold` thả cursor khi nhận `Close` (không `abandon` để lệnh đóng không treo).
    assert_eq!(count(&log, "abandon:1"), 0);
    assert_eq!(count(&log, "close"), 1);
}

/// `run` chuyển nguyên `wrote` của driver vào phản hồi, cả khi qua `finish_execute` lẫn khi còn
/// cursor.
#[tokio::test]
async fn execute_reply_keeps_wrote_from_the_driver() {
    for (wrote, cursor_pages) in [(true, 0), (true, 1), (false, 0), (false, 1)] {
        let mut driver = Fake::new(&new_log());
        driver.wrote = wrote;
        driver.cursor_pages = cursor_pages;
        let mut rig = Rig::start(driver);
        let result = rig.execute("e").await.0.expect("phải ok");
        assert_eq!(result.wrote, wrote, "cursor_pages = {cursor_pages}");
        rig.close().await;
    }
}

// ---- finish_execute (P1) ----

#[tokio::test]
async fn finish_execute_runs_without_cursor_before_reply_while_running() {
    let log = new_log();
    let driver = Fake::new(&log);
    let probe = driver.probe.clone();
    let mut rig = Rig::start(driver);
    // Probe tại `finish_execute`/`execute`: `running` còn bật nên mỗi hook ngắt connection 1 lần.
    let rid_next = rig.peek_rid();
    probe.store(rid_next, Ordering::SeqCst);
    let (res, rid) = rig.execute("batch").await;
    assert_eq!(rid, rid_next);
    probe.store(0, Ordering::SeqCst);
    let st = only_statement(res);
    // Số dòng do `finish_execute` điền đã nằm trong reply.
    assert_eq!(st.rows_affected, Some(42));
    assert_eq!(st.cursor_id, None);
    assert!(position(&log, "execute:batch") < position(&log, "finish_execute"));
    assert_eq!(count(&log, "finish_execute"), 1);
    // `execute` và `finish_execute` đều chạy khi `running` bật (2 lần ngắt); sau reply thì đã gỡ.
    assert_eq!(rig.hits.load(Ordering::SeqCst), 2);
    context::global().cancel(rid);
    assert_eq!(rig.hits.load(Ordering::SeqCst), 2);
    rig.close().await;
}

#[tokio::test]
async fn finish_execute_runs_before_after_command() {
    let log = new_log();
    let mut rig = Rig::start(Fake::new(&log));
    rig.execute("e").await.0.ok().unwrap();
    rig.list_databases().await.0.ok().unwrap();
    assert!(position(&log, "finish_execute") < position(&log, "after_command"));
    rig.close().await;
}

#[tokio::test]
async fn finish_execute_is_skipped_when_a_cursor_is_held() {
    let log = new_log();
    let mut driver = Fake::new(&log);
    driver.cursor_pages = 2;
    let mut rig = Rig::start(driver);
    let st = only_statement(rig.execute("e").await.0);
    // Giữ nguyên `rows_affected` của `execute`, không bị `finish_execute` ghi đè.
    assert_eq!(st.rows_affected, Some(1));
    assert_eq!(count(&log, "finish_execute"), 0);
    rig.close().await;
}

#[tokio::test]
async fn finish_execute_is_skipped_when_execute_is_refused() {
    let log = new_log();
    let mut driver = Fake::new(&log);
    driver.refuse_once = AtomicBool::new(true);
    let mut rig = Rig::start(driver);
    assert!(rig.execute("e").await.0.is_err());
    assert_eq!(count(&log, "finish_execute"), 0);
    rig.close().await;
}

// ---- running gỡ trước reply (P3) ----

#[tokio::test]
async fn running_is_cleared_before_the_reply_for_every_command() {
    let log = new_log();
    let driver = Fake::new(&log);
    let probe = driver.probe.clone();
    let mut rig = Rig::start(driver);
    let mut expected_hits = 0;

    macro_rules! check {
        ($call:expr, $per_cmd:expr) => {{
            probe.store(rig.peek_rid(), Ordering::SeqCst);
            let (res, rid) = $call.await;
            probe.store(0, Ordering::SeqCst);
            assert!(res.is_ok(), "{}", stringify!($call));
            expected_hits += $per_cmd;
            // Trong lệnh `running` đang bật (hook ngắt); sau reply đã về 0 nên cancel không ngắt thêm.
            assert_eq!(rig.hits.load(Ordering::SeqCst), expected_hits, "{}", stringify!($call));
            context::global().cancel(rid);
            assert_eq!(rig.hits.load(Ordering::SeqCst), expected_hits, "sau reply {}", stringify!($call));
        }};
    }

    // Execute không cursor: hook ở `execute` và `finish_execute` (2 lần ngắt).
    check!(rig.execute("e"), 2);
    check!(rig.table_rows("t"), 1);
    check!(rig.schema_tree(), 1);
    check!(rig.table_info("t"), 1);
    check!(rig.list_databases(), 1);
    rig.close().await;
}

#[tokio::test]
async fn running_is_cleared_before_reply_when_a_cursor_is_held() {
    let log = new_log();
    let mut driver = Fake::new(&log);
    driver.cursor_pages = 2;
    let probe = driver.probe.clone();
    let mut rig = Rig::start(driver);
    probe.store(rig.peek_rid(), Ordering::SeqCst);
    let (res, rid) = rig.execute("e").await;
    probe.store(0, Ordering::SeqCst);
    assert!(res.is_ok());
    assert_eq!(rig.hits.load(Ordering::SeqCst), 1);
    context::global().cancel(rid);
    assert_eq!(rig.hits.load(Ordering::SeqCst), 1);
    rig.close().await;
}

// ---- Close và kênh đóng ----

#[tokio::test]
async fn close_command_closes_driver_once_and_unregisters_the_connection() {
    let log = new_log();
    let rig = Rig::start(Fake::new(&log));
    let id = rig.id;
    assert!(context::global().conn_tx(id).is_some());
    let log2 = log.clone();
    rig.close().await;
    assert_eq!(count(&log2, "close"), 1);
    assert!(context::global().conn_tx(id).is_none());
    assert_eq!(context::global().conn_driver(id), None);
    // `Close` không đi qua `ready`/`after_command`.
    assert_eq!(snapshot(&log2), vec!["close".to_string()]);
}

#[tokio::test]
async fn closed_channel_without_close_command_still_closes_driver_once() {
    let log = new_log();
    let rig = Rig::start(Fake::new(&log));
    // Gỡ conn khỏi registry (bỏ Sender thứ hai) rồi bỏ Sender cuối: kênh đóng mà không có `Close`.
    drop(context::global().remove_conn(rig.id, false));
    drop(rig.tx);
    rig.task.await.unwrap();
    assert_eq!(count(&log, "close"), 1);
}

// ---- spawn_actor ----

#[tokio::test]
async fn spawn_actor_registers_driver_name_and_ids_increase() {
    let log = new_log();
    let hits = Arc::new(AtomicUsize::new(0));
    let a = spawn_actor("fake-a", Fake::new(&log), Arc::new(Spy(hits.clone())));
    let b = spawn_actor("fake-b", Fake::new(&log), Arc::new(Spy(hits)));
    assert!(b > a);
    let reg = context::global();
    assert_eq!(reg.conn_driver(a), Some("fake-a"));
    assert_eq!(reg.conn_driver(b), Some("fake-b"));
    // Đã đăng ký trước khi trả về nên `Close` qua registry tới được actor.
    for id in [a, b] {
        let tx = reg.conn_tx(id).expect("đã đăng ký");
        let (done, rx) = oneshot::channel();
        tx.send(Cmd::Close(done)).await.unwrap();
        rx.await.unwrap();
        assert!(reg.conn_tx(id).is_none());
    }
    assert_eq!(count(&log, "close"), 2);
}

#[tokio::test]
async fn spawned_actor_serves_requests_through_the_registry_channel() {
    let log = new_log();
    let id = spawn_actor(
        "fake-c",
        Fake::new(&log),
        Arc::new(Spy(Arc::new(AtomicUsize::new(0)))),
    );
    let tx = context::global().conn_tx(id).unwrap();
    let (reply, rx) = oneshot::channel();
    let job = Job {
        id: NEXT_REQUEST.fetch_add(1, Ordering::Relaxed),
        params: (),
        cancel: Arc::new(CancelSignal::new()),
        reply,
    };
    tx.send(Cmd::ListDatabases(job)).await.unwrap();
    assert_eq!(rx.await.unwrap().ok().unwrap().databases, vec!["a", "b"]);
    let (done, rx) = oneshot::channel();
    tx.send(Cmd::Close(done)).await.unwrap();
    rx.await.unwrap();
}
