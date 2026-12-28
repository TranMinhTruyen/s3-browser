//! Test của `drivers/cancel_wait.rs` (plan `sql_cancel.md`, task N5): hạn chờ chung sau khi huỷ,
//! kết quả câu `cancelled`/`notRun`, `wrote` (`WriteLog`, `is_write`) và `settle_cancelled`.

use super::*;
use crate::context::CancelSignal;
use crate::drivers::common::{Cursor, Limits, Page, PageBuilder, rows_statement};
use crate::protocol::{
    CANCELLED, DbError, DbResult, ExecuteResult, NOT_RUN, SQL_ERROR, StatementResult,
};
use serde_json::{Value, json};
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};
use tokio::time::{Duration, Instant, advance, sleep};

fn secs(n: u64) -> Duration {
    Duration::from_secs(n)
}

fn cancelled_signal() -> CancelSignal {
    let cancel = CancelSignal::new();
    cancel.cancel();
    cancel
}

/// Huỷ `cancel` sau `after` (đồng hồ tạm dừng nên không chờ thật).
fn cancel_after(cancel: &Arc<CancelSignal>, after: Duration) {
    let cancel = cancel.clone();
    tokio::spawn(async move {
        sleep(after).await;
        cancel.cancel();
    });
}

/// Future xong sau `after`, trả 7.
async fn after(after: Duration) -> u8 {
    sleep(after).await;
    7
}

// ---- CancelWait ----

#[test]
fn cancel_wait_is_five_seconds() {
    assert_eq!(CANCEL_WAIT, secs(5));
}

#[test]
fn policy_and_cancel_flag_are_reported() {
    let cancel = CancelSignal::new();
    let user = CancelWait::user(&cancel);
    let app = CancelWait::app(&cancel);
    assert!(user.is_user());
    assert!(!app.is_user());
    assert!(!user.is_cancelled());
    assert!(!app.is_cancelled());
    assert!(!user.must_stop());
    assert!(!app.must_stop());
    cancel.cancel();
    assert!(user.is_cancelled());
    assert!(app.is_cancelled());
}

#[test]
fn run_future_stays_send() {
    fn assert_send<T: Send>(_: &T) {}
    let cancel = CancelSignal::new();
    let wait = CancelWait::user(&cancel);
    assert_send(&wait.run(async { 1u8 }));
}

#[tokio::test(start_paused = true)]
async fn ready_future_is_taken_even_after_cancel() {
    let cancel = cancelled_signal();
    assert_eq!(CancelWait::user(&cancel).run(async { 1u8 }).await, Some(1));
    assert_eq!(CancelWait::app(&cancel).run(async { 2u8 }).await, Some(2));
}

#[tokio::test(start_paused = true)]
async fn without_cancel_both_policies_wait_past_the_deadline() {
    let cancel = CancelSignal::new();
    assert_eq!(
        CancelWait::user(&cancel).run(after(secs(60))).await,
        Some(7)
    );
    assert_eq!(CancelWait::app(&cancel).run(after(secs(60))).await, Some(7));
}

#[tokio::test(start_paused = true)]
async fn app_gives_up_at_once_when_already_cancelled() {
    let cancel = cancelled_signal();
    let started = Instant::now();
    assert_eq!(CancelWait::app(&cancel).run(after(secs(1))).await, None);
    assert_eq!(started.elapsed(), Duration::ZERO);
}

#[tokio::test(start_paused = true)]
async fn app_gives_up_as_soon_as_cancel_arrives() {
    let cancel = Arc::new(CancelSignal::new());
    cancel_after(&cancel, secs(2));
    let started = Instant::now();
    assert_eq!(CancelWait::app(&cancel).run(after(secs(60))).await, None);
    assert_eq!(started.elapsed(), secs(2));
}

#[tokio::test(start_paused = true)]
async fn user_waits_for_a_reply_that_arrives_after_cancel() {
    let cancel = cancelled_signal();
    let started = Instant::now();
    assert_eq!(CancelWait::user(&cancel).run(after(secs(1))).await, Some(7));
    assert_eq!(started.elapsed(), secs(1));
}

#[tokio::test(start_paused = true)]
async fn user_gives_up_five_seconds_after_cancel() {
    let cancel = cancelled_signal();
    let started = Instant::now();
    assert_eq!(CancelWait::user(&cancel).run(after(secs(60))).await, None);
    assert_eq!(started.elapsed(), secs(5));
}

/// Hạn tính từ lúc thấy huỷ, không phải từ lúc bắt đầu chờ.
#[tokio::test(start_paused = true)]
async fn user_deadline_starts_when_cancel_arrives() {
    let cancel = Arc::new(CancelSignal::new());
    cancel_after(&cancel, secs(10));
    let started = Instant::now();
    assert_eq!(CancelWait::user(&cancel).run(after(secs(60))).await, None);
    assert_eq!(started.elapsed(), secs(15));
}

#[tokio::test(start_paused = true)]
async fn two_runs_of_one_request_share_the_deadline() {
    let cancel = cancelled_signal();
    let wait = CancelWait::user(&cancel);
    let started = Instant::now();
    assert_eq!(wait.run(after(secs(3))).await, Some(7));
    assert_eq!(wait.run(after(secs(3))).await, None);
    assert_eq!(started.elapsed(), secs(5));
    // Hết hạn rồi thì future chưa xong bị bỏ ngay, future đã xong vẫn lấy được.
    assert_eq!(wait.run(after(secs(1))).await, None);
    assert_eq!(wait.run(async { 9u8 }).await, Some(9));
    assert_eq!(started.elapsed(), secs(5));
}

#[tokio::test(start_paused = true)]
async fn app_must_stop_as_soon_as_cancelled() {
    let cancel = CancelSignal::new();
    let wait = CancelWait::app(&cancel);
    assert!(!wait.must_stop());
    cancel.cancel();
    assert!(wait.must_stop());
}

/// Vòng đọc chỉ gọi `must_stop` (không qua `run`) vẫn phải dừng sau 5 giây.
#[tokio::test(start_paused = true)]
async fn user_must_stop_only_after_the_deadline() {
    let cancel = CancelSignal::new();
    let wait = CancelWait::user(&cancel);
    advance(secs(30)).await;
    assert!(!wait.must_stop());
    cancel.cancel();
    assert!(!wait.must_stop());
    advance(Duration::from_millis(4900)).await;
    assert!(!wait.must_stop());
    advance(Duration::from_millis(200)).await;
    assert!(wait.must_stop());
}

#[tokio::test(start_paused = true)]
async fn must_stop_and_run_use_the_same_deadline() {
    let cancel = cancelled_signal();
    let wait = CancelWait::user(&cancel);
    assert!(!wait.must_stop());
    advance(secs(4)).await;
    let started = Instant::now();
    assert_eq!(wait.run(after(secs(3))).await, None);
    assert_eq!(started.elapsed(), secs(1));
}

// ---- cancelled_statement, notRun, wrote ----

fn without_elapsed(st: &StatementResult) -> (Value, u64) {
    let mut v = serde_json::to_value(st).unwrap();
    let elapsed = v
        .as_object_mut()
        .unwrap()
        .remove("elapsedMs")
        .and_then(|e| e.as_u64())
        .expect("elapsedMs");
    (v, elapsed)
}

fn cancelled_json(index: usize, sql: &str) -> Value {
    json!({"index": index, "sql": sql, "kind": "affected",
           "error": {"code": "cancelled", "message": ""}})
}

fn not_run_json(index: usize, sql: &str) -> Value {
    json!({"index": index, "sql": sql, "kind": "affected",
           "error": {"code": "notRun", "message": ""}})
}

#[test]
fn not_run_code_matches_the_contract() {
    assert_eq!(NOT_RUN, "notRun");
}

#[test]
fn cancelled_statement_matches_the_contract() {
    let start = std::time::Instant::now() - std::time::Duration::from_millis(900);
    let st = cancelled_statement(2, "UPDATE t SET a = 1", start);
    let (v, elapsed) = without_elapsed(&st);
    assert_eq!(v, cancelled_json(2, "UPDATE t SET a = 1"));
    assert!(elapsed >= 900, "{elapsed}");
}

#[test]
fn not_run_statement_matches_the_contract() {
    let (v, elapsed) = without_elapsed(&not_run_statement(3, "DELETE FROM t"));
    assert_eq!(v, not_run_json(3, "DELETE FROM t"));
    assert_eq!(elapsed, 0);
}

#[test]
fn push_not_run_appends_in_order_and_keeps_earlier_results() {
    let mut out = vec![cancelled_statement(
        2,
        "UPDATE t",
        std::time::Instant::now(),
    )];
    push_not_run(
        &mut out,
        [(3, "DELETE FROM t"), (4, "SELECT 1")].into_iter(),
    );
    let got: Vec<Value> = out.iter().map(|s| without_elapsed(s).0).collect();
    assert_eq!(
        got,
        [
            cancelled_json(2, "UPDATE t"),
            not_run_json(3, "DELETE FROM t"),
            not_run_json(4, "SELECT 1"),
        ]
    );
    push_not_run(&mut out, std::iter::empty());
    assert_eq!(out.len(), 3);
}

#[test]
fn execute_result_always_carries_wrote() {
    for wrote in [false, true] {
        let v = serde_json::to_value(ExecuteResult {
            statements: vec![],
            wrote,
        })
        .unwrap();
        assert_eq!(v, json!({"statements": [], "wrote": wrote}));
    }
}

// ---- failed_statement, cancel_last ----

#[test]
fn failed_statement_keeps_the_cancelled_code_and_reports_other_errors_as_sql_error() {
    let start = std::time::Instant::now();
    let cancelled = failed_statement(1, "UPDATE t", start, DbError::new(CANCELLED, "server text"));
    assert_eq!(without_elapsed(&cancelled).0, cancelled_json(1, "UPDATE t"));
    let failed = failed_statement(1, "UPDATE t", start, DbError::new(SQL_ERROR, "boom"));
    let error = json!({"code": "sqlError", "message": "boom"});
    assert_eq!(without_elapsed(&failed).0["error"], error);
}

#[test]
fn cancel_last_replaces_only_the_last_result_and_keeps_its_time() {
    let mut out = open_result();
    let first = as_json(&out)[0].clone();
    out[1].elapsed_ms = 1234;
    cancel_last(&mut out);
    assert_eq!(as_json(&out), [first, cancelled_json(1, "SELECT * FROM t")]);
    assert_eq!(out[1].elapsed_ms, 1234);
    cancel_last(&mut []);
}

// ---- committed_write ----

/// Kết quả của một câu server đã xác nhận xong.
fn done(sql: &str, rows: Option<i64>) -> StatementResult {
    let mut st = not_run_statement(0, sql);
    st.error = None;
    st.rows_affected = rows;
    st
}

#[test]
fn committed_write_stops_at_the_first_unconfirmed_statement() {
    let insert = || done("INSERT INTO t VALUES (1)", Some(1));
    let cancelled = || cancelled_statement(0, "UPDATE t SET a = 1", std::time::Instant::now());
    assert!(!committed_write(false, &[]));
    assert!(!committed_write(false, &[cancelled()]));
    assert!(committed_write(false, &[insert(), cancelled()]));
    // Sau câu lỗi/huỷ đầu tiên không câu nào được tính.
    assert!(!committed_write(false, &[cancelled(), insert()]));
}

#[test]
fn committed_write_follows_the_transaction_through_the_script() {
    let begin = || done("BEGIN", Some(0));
    let insert = || done("INSERT INTO t VALUES (1)", Some(1));
    let commit = || done("COMMIT", Some(0));
    let cut_commit = cancelled_statement(2, "COMMIT", std::time::Instant::now());
    assert!(!committed_write(false, &[begin(), insert()]));
    assert!(!committed_write(false, &[begin(), insert(), cut_commit]));
    assert!(committed_write(false, &[begin(), insert(), commit()]));
    // Transaction mở từ lần chạy trước.
    assert!(committed_write(true, &[commit()]));
    assert!(!committed_write(true, &[insert()]));
    assert!(!committed_write(true, &[]));
}

// ---- WriteLog ----

/// Một câu server đã xác nhận xong: (câu, còn trong transaction sau câu đó, số dòng).
type Done = (&'static str, bool, Option<i64>);

const BEGIN: Done = ("BEGIN", true, Some(0));
const COMMIT: Done = ("COMMIT", false, Some(0));
const ROLLBACK: Done = ("ROLLBACK", false, Some(0));
const INSERT: Done = ("INSERT INTO t VALUES (1)", false, Some(1));
const INSERT_IN_TX: Done = ("INSERT INTO t VALUES (1)", true, Some(1));

fn wrote(open_before: bool, statements: &[Done]) -> bool {
    let mut log = WriteLog::new(open_before);
    for &(text, in_tx_after, rows) in statements {
        log.record(text, is_write(text), in_tx_after, rows);
    }
    log.wrote
}

#[test]
fn write_log_counts_a_committed_write() {
    assert!(wrote(false, &[INSERT]));
    assert!(wrote(false, &[("CREATE TABLE t (a int)", false, Some(0))]));
    // Không biết số dòng (huỷ lúc hỏi số dòng) thì coi là đã ghi.
    assert!(wrote(false, &[("UPDATE t SET a = 1", false, None)]));
    assert!(!wrote(false, &[]));
}

#[test]
fn write_log_ignores_a_change_of_zero_rows() {
    for text in [
        "insert into t select * from e",
        "UPDATE t SET a = 1 WHERE false",
        "DELETE FROM t WHERE false",
        "MERGE INTO t USING s ON false WHEN MATCHED THEN DELETE",
        "replace into t values (1)",
    ] {
        assert!(!wrote(false, &[(text, false, Some(0))]), "{text}");
    }
    // Trong transaction cũng vậy: COMMIT không có gì để ghi.
    let update_nothing = ("UPDATE t SET a = 1 WHERE false", true, Some(0));
    assert!(!wrote(false, &[BEGIN, update_nothing, COMMIT]));
}

#[test]
fn write_log_ignores_reads_and_settings() {
    let select = ("SELECT * FROM t", false, None);
    let set = ("SET statement_timeout = 0", false, Some(0));
    assert!(!wrote(false, &[select, set]));
    assert!(!wrote(false, &[BEGIN, COMMIT]));
}

#[test]
fn write_log_counts_a_transaction_only_once_committed() {
    assert!(!wrote(false, &[BEGIN, INSERT_IN_TX]));
    assert!(wrote(false, &[BEGIN, INSERT_IN_TX, COMMIT]));
    assert!(wrote(
        false,
        &[BEGIN, INSERT_IN_TX, ("END", false, Some(0))]
    ));
    assert!(!wrote(false, &[BEGIN, INSERT_IN_TX, ROLLBACK]));
    assert!(!wrote(
        false,
        &[BEGIN, INSERT_IN_TX, ("ABORT", false, Some(0))]
    ));
    // `ROLLBACK TO SAVEPOINT` không kết thúc transaction.
    let to_savepoint = ("ROLLBACK TO SAVEPOINT s", true, Some(0));
    assert!(wrote(false, &[BEGIN, INSERT_IN_TX, to_savepoint, COMMIT]));
}

#[test]
fn write_log_keeps_an_earlier_commit_through_a_later_rollback() {
    let delete = ("DELETE FROM t", true, Some(1));
    assert!(wrote(false, &[INSERT, BEGIN, delete, ROLLBACK]));
    // Ghi bị rollback không lây sang transaction sau.
    assert!(!wrote(
        false,
        &[BEGIN, INSERT_IN_TX, ROLLBACK, BEGIN, COMMIT]
    ));
}

#[test]
fn write_log_treats_a_transaction_opened_by_an_earlier_run_as_pending() {
    assert!(wrote(true, &[COMMIT]));
    assert!(!wrote(true, &[ROLLBACK]));
    assert!(!wrote(true, &[("SELECT 1", true, None)]));
    assert!(wrote(true, &[ROLLBACK, INSERT]));
}

#[test]
fn is_write_recognises_statements_that_change_data() {
    for text in [
        "INSERT INTO t VALUES (1)",
        "update t set a = 1",
        "Delete from t",
        "with d as (delete from t returning *) select * from d",
        "create table t (a int)",
        "drop table t",
        "truncate t",
        "call p()",
        "do $$ begin perform 1; end $$",
        "replace into t values (1)",
        "rename table a to b",
        "load data infile 'x' into table t",
    ] {
        assert!(is_write(text), "{text}");
    }
    for text in [
        "select 1",
        "values (1)",
        "show search_path",
        "with a as (select 1) select * from a",
        "set names utf8",
        "begin",
        "commit",
        "rollback",
        "explain select 1",
    ] {
        assert!(!is_write(text), "{text}");
    }
}

// ---- settle_cancelled ----

#[derive(Default)]
struct Calls {
    settled: AtomicUsize,
    abandoned: AtomicUsize,
}

/// Cursor giả ghi đè `settle`: trả `settles_to`.
struct Settling {
    user: bool,
    settles_to: bool,
    calls: Arc<Calls>,
}

impl Cursor for Settling {
    fn id(&self) -> u64 {
        9
    }

    fn is_user(&self) -> bool {
        self.user
    }

    async fn next_page(&mut self, limits: Limits, _wait: &CancelWait<'_>) -> DbResult<Page> {
        Ok(PageBuilder::new(limits).finish(true))
    }

    async fn settle(self, _wait: &CancelWait<'_>) -> bool {
        self.calls.settled.fetch_add(1, Ordering::SeqCst);
        self.settles_to
    }

    async fn abandon(self) {
        self.calls.abandoned.fetch_add(1, Ordering::SeqCst);
    }
}

/// Cursor giả dùng `settle` mặc định.
struct Plain {
    calls: Arc<Calls>,
}

impl Cursor for Plain {
    fn id(&self) -> u64 {
        9
    }

    fn is_user(&self) -> bool {
        true
    }

    async fn next_page(&mut self, limits: Limits, _wait: &CancelWait<'_>) -> DbResult<Page> {
        Ok(PageBuilder::new(limits).finish(true))
    }

    async fn abandon(self) {
        self.calls.abandoned.fetch_add(1, Ordering::SeqCst);
    }
}

/// Kết quả của `execute` có 2 câu, câu cuối còn cursor 9.
fn open_result() -> Vec<StatementResult> {
    let statement = |index, sql: &str, done, cursor| {
        let mut page = PageBuilder::new(Limits::new(1, 1 << 20));
        page.push(vec![Some("x".to_owned())]);
        let mut st = rows_statement(
            index,
            sql.to_owned(),
            vec![],
            page.finish(done),
            cursor,
            std::time::Instant::now(),
        );
        st.truncated = None;
        st
    };
    vec![
        statement(0, "SELECT 1", true, None),
        statement(1, "SELECT * FROM t", false, Some(9)),
    ]
}

fn as_json(out: &[StatementResult]) -> Vec<Value> {
    out.iter().map(|s| without_elapsed(s).0).collect()
}

fn settling(user: bool, settles_to: bool) -> (Option<Settling>, Arc<Calls>) {
    let calls = Arc::new(Calls::default());
    let cursor = Settling {
        user,
        settles_to,
        calls: calls.clone(),
    };
    (Some(cursor), calls)
}

fn counts(calls: &Calls) -> (usize, usize) {
    (
        calls.settled.load(Ordering::SeqCst),
        calls.abandoned.load(Ordering::SeqCst),
    )
}

/// Câu cuối giữ trang đầu, không còn cursor, ghi là bị cắt.
fn assert_first_page_without_cursor(out: &[StatementResult], before: &[Value]) {
    let after = as_json(out);
    assert_eq!(after[0], before[0]);
    let mut expected = before[1].clone();
    expected.as_object_mut().unwrap().remove("cursorId");
    expected["truncated"] = json!(true);
    assert_eq!(after[1], expected);
}

#[tokio::test]
async fn settle_cancelled_keeps_the_cursor_when_not_cancelled() {
    for user in [false, true] {
        let cancel = CancelSignal::new();
        let wait = if user {
            CancelWait::user(&cancel)
        } else {
            CancelWait::app(&cancel)
        };
        let (held, calls) = settling(user, false);
        let mut out = open_result();
        let before = as_json(&out);
        let held = settle_cancelled(&mut out, held, &wait).await;
        assert!(held.is_some());
        assert_eq!(as_json(&out), before);
        assert_eq!(counts(&calls), (0, 0));
    }
}

#[tokio::test]
async fn settle_cancelled_without_a_cursor_leaves_the_result_alone() {
    let cancel = cancelled_signal();
    let mut out = open_result();
    let before = as_json(&out);
    let held = settle_cancelled(&mut out, None::<Settling>, &CancelWait::user(&cancel)).await;
    assert!(held.is_none());
    assert_eq!(as_json(&out), before);
}

#[tokio::test]
async fn settle_cancelled_user_done_on_the_server_returns_the_first_page() {
    let cancel = cancelled_signal();
    let (held, calls) = settling(true, true);
    let mut out = open_result();
    let before = as_json(&out);
    let held = settle_cancelled(&mut out, held, &CancelWait::user(&cancel)).await;
    assert!(held.is_none());
    assert_eq!(counts(&calls), (1, 0));
    assert_first_page_without_cursor(&out, &before);
}

#[tokio::test]
async fn settle_cancelled_user_not_confirmed_is_a_cancelled_statement() {
    let cancel = cancelled_signal();
    let (held, calls) = settling(true, false);
    let mut out = open_result();
    let before = as_json(&out);
    let held = settle_cancelled(&mut out, held, &CancelWait::user(&cancel)).await;
    assert!(held.is_none());
    assert_eq!(counts(&calls), (1, 0));
    assert_eq!(out.len(), 2);
    assert_eq!(
        as_json(&out),
        [before[0].clone(), cancelled_json(1, "SELECT * FROM t")]
    );
}

#[tokio::test]
async fn settle_cancelled_app_abandons_without_settling() {
    let cancel = cancelled_signal();
    let (held, calls) = settling(false, true);
    let mut out = open_result();
    let before = as_json(&out);
    let held = settle_cancelled(&mut out, held, &CancelWait::app(&cancel)).await;
    assert!(held.is_none());
    assert_eq!(counts(&calls), (0, 1));
    assert_eq!(
        as_json(&out),
        [before[0].clone(), cancelled_json(1, "SELECT * FROM t")]
    );
}

/// `settle` mặc định: bỏ cursor rồi báo xong.
#[tokio::test]
async fn default_settle_abandons_the_cursor_and_reports_done() {
    let cancel = cancelled_signal();
    let calls = Arc::new(Calls::default());
    let held = Some(Plain {
        calls: calls.clone(),
    });
    let mut out = open_result();
    let before = as_json(&out);
    let held = settle_cancelled(&mut out, held, &CancelWait::user(&cancel)).await;
    assert!(held.is_none());
    assert_eq!(counts(&calls), (0, 1));
    assert_first_page_without_cursor(&out, &before);
}
