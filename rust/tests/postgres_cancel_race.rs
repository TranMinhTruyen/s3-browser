//! Race của `CancelRequest` trên PostgreSQL: PostgreSQL huỷ theo backend chứ không theo câu, nên
//! yêu cầu huỷ tới muộn có thể huỷ nhầm lệnh kế tiếp trên cùng connection. Driver chặn bằng
//! `CancelGate` (actor chờ yêu cầu huỷ đã gửi xong trước lệnh kế) và thử lại 1 lần các truy vấn
//! đọc do ta tự sinh (`or_cancel_retry`) khi gặp SQLSTATE 57014 không do request này bị huỷ.
//!
//! Cần server thật (`s3b-test-postgres`); không có thì `skip_or_fail` (xem `pg_common`).

mod common;
mod pg_common;

use common::*;
use pg_common::*;
use serde_json::{Value, json};
use std::sync::{Mutex, MutexGuard, OnceLock};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

static LOCK: Mutex<()> = Mutex::new(());
static FIXTURE: OnceLock<()> = OnceLock::new();

/// Khoá tuần tự: các test khoá catalog/bảng không được chạy chồng nhau.
fn serial() -> MutexGuard<'static, ()> {
    LOCK.lock().unwrap_or_else(|e| e.into_inner())
}

const TABLE: &str = "s3b_race_t";

fn setup(pg: &Server) {
    FIXTURE.get_or_init(|| {
        let c = pg.conn();
        for sql in [
            format!("DROP TABLE IF EXISTS public.{TABLE}"),
            format!(
                "CREATE TABLE public.{TABLE} AS SELECT x AS id FROM generate_series(1,200000) x"
            ),
        ] {
            let r = c.exec(&sql);
            assert!(statements(&r)[0]["error"].is_null(), "{sql}: {r}");
        }
    });
}

/// Method và params của từng loại lệnh đọc trên connection `conn`.
fn read_cmd(kind: &str, conn: u64) -> (&'static str, Value) {
    match kind {
        "tableInfo" => (
            "tableInfo",
            json!({"connId": conn, "schema": "public", "table": TABLE}),
        ),
        "schemaTree" => ("schemaTree", json!({"connId": conn})),
        "listDatabases" => ("listDatabases", json!({"connId": conn})),
        "tableRows" => (
            "tableRows",
            json!({"connId": conn, "schema": "public", "table": TABLE, "pageSize": 10, "maxPageBytes": MAX_BYTES}),
        ),
        other => panic!("kind lạ {other}"),
    }
}

fn spawn(id: u64, method: &'static str, params: Value) -> JoinHandle<Value> {
    std::thread::spawn(move || call_with_id(id, method, params))
}

/// Huỷ lệnh #1 rồi gửi ngay #2 trên cùng connection: #1 `cancelled` hoặc ok, #2 luôn ok.
/// Độ trễ trước khi huỷ đổi mỗi vòng để quét nhiều thời điểm huỷ khác nhau.
fn race_rounds(c: &Conn, kind: &str, rounds: u64) {
    for i in 0..rounds {
        let (m, p) = read_cmd(kind, c.id);
        let id1 = next_id();
        let first = spawn(id1, m, p.clone());
        std::thread::sleep(Duration::from_millis(i % 7));
        cancel(id1);
        let second = call(m, p);
        assert_eq!(second["ok"], true, "{kind} vòng {i}: #2 bị lỗi: {second}");
        let r1 = first.join().unwrap();
        if r1["ok"] == false {
            assert_eq!(err_code(&r1), "cancelled", "{kind} vòng {i}: {r1}");
        }
    }
    assert_eq!(c.first("select 1"), "1");
}

// ---- 1. gate: huỷ #1 rồi gửi ngay #2 ----

#[test]
fn cancelling_a_table_info_then_sending_another_never_cancels_the_second() {
    let _g = serial();
    let Some(pg) = server("race_table_info") else {
        return;
    };
    setup(&pg);
    race_rounds(&pg.conn(), "tableInfo", 100);
}

#[test]
fn cancelling_a_schema_tree_then_sending_another_never_cancels_the_second() {
    let _g = serial();
    let Some(pg) = server("race_schema_tree") else {
        return;
    };
    setup(&pg);
    race_rounds(&pg.conn(), "schemaTree", 60);
}

#[test]
fn cancelling_list_databases_then_sending_another_never_cancels_the_second() {
    let _g = serial();
    let Some(pg) = server("race_list_databases") else {
        return;
    };
    setup(&pg);
    race_rounds(&pg.conn(), "listDatabases", 100);
}

#[test]
fn cancelling_first_page_of_table_rows_then_sending_another_never_cancels_the_second() {
    let _g = serial();
    let Some(pg) = server("race_table_rows") else {
        return;
    };
    setup(&pg);
    race_rounds(&pg.conn(), "tableRows", 60);
}

// ---- 2. execute / cursor ----

#[test]
fn cancelling_a_running_execute_then_select_one_gives_ok_every_time() {
    let _g = serial();
    let Some(pg) = server("race_execute") else {
        return;
    };
    let c = pg.conn();
    let monitor = pg.conn();
    for i in 0..40 {
        let m = marker("race_exec");
        let id = next_id();
        let t = c.exec_in_thread(id, &format!("select pg_sleep(1), '{m}'"));
        wait_until_active(&monitor, &m);
        let started = Instant::now();
        cancel(id);
        // Gửi ngay, không chờ kết quả #1.
        let r = c.exec("select 1");
        assert_eq!(first_cell(&r), "1", "vòng {i}: {r}");
        let first = t.join().unwrap();
        assert_eq!(first["ok"], true, "vòng {i}: {first}");
        assert_eq!(
            statements(&first)[0]["error"]["code"],
            "cancelled",
            "vòng {i}: {first}"
        );
        assert!(started.elapsed() <= Duration::from_secs(7), "vòng {i}");
    }
}

#[test]
fn abandoning_a_cursor_then_running_any_command_never_gives_a_canceling_error() {
    let _g = serial();
    let Some(pg) = server("race_abandon") else {
        return;
    };
    setup(&pg);
    let c = pg.conn();
    for i in 0..20 {
        // Cursor còn dòng (200.000 dòng, trang 10) từ `execute`, rồi từ `tableRows`.
        let r = c.exec_page(&format!("select * from public.{TABLE}"), 10, MAX_BYTES);
        assert_eq!(ok(&r)["statements"][0]["done"], false, "{r}");
        let (m, p) = read_cmd("tableInfo", c.id);
        assert_eq!(call(m, p)["ok"], true, "vòng {i}: tableInfo sau abandon");
        let (m, p) = read_cmd("tableRows", c.id);
        assert_eq!(call(m, p)["ok"], true, "vòng {i}: tableRows");
        // tableRows để lại cursor; lệnh kế bỏ nó.
        let r = c.exec(&format!("select {i}"));
        assert_eq!(first_cell(&r), i.to_string(), "vòng {i}: {r}");
        let (m, p) = read_cmd("listDatabases", c.id);
        assert_eq!(call(m, p)["ok"], true, "vòng {i}: listDatabases");
    }
}

// ---- 3. retry khi 57014 không do CancelSignal ----

/// pid backend của connection `c`.
fn pid_of(c: &Conn) -> String {
    c.first("select pg_backend_pid()")
        .as_str()
        .unwrap()
        .to_owned()
}

/// `pg_cancel_backend(pid)` từ connection khác: sinh SQLSTATE 57014 không qua `s3b_cancel`.
fn cancel_backend(monitor: &Conn, pid: &str) {
    assert_eq!(
        monitor.first(&format!("select pg_cancel_backend({pid})")),
        "t"
    );
}

fn query_start(monitor: &Conn, pid: &str) -> Value {
    monitor.first(&format!(
        "select query_start::text from pg_stat_activity where pid = {pid} and state = 'active'"
    ))
}

/// Chờ tới khi backend `pid` chạy lại một câu mới (query_start khác `old`), tối đa 10 s.
fn wait_restarted(monitor: &Conn, pid: &str, old: &Value) {
    let deadline = Instant::now() + Duration::from_secs(10);
    loop {
        let now = query_start(monitor, pid);
        if now.is_string() && &now != old {
            return;
        }
        assert!(Instant::now() < deadline, "câu không được chạy lại");
        std::thread::yield_now();
    }
}

fn lock_catalog(locker: &Conn) {
    locker.exec("BEGIN");
    let r = locker.exec("LOCK TABLE pg_catalog.pg_trigger IN ACCESS EXCLUSIVE MODE");
    assert!(statements(&r)[0]["error"].is_null(), "{r}");
}

#[test]
fn a_foreign_cancel_of_a_catalog_read_is_retried_once_and_succeeds() {
    let _g = serial();
    let Some(pg) = server("retry_schema_tree") else {
        return;
    };
    setup(&pg);
    let (c, locker, monitor) = (pg.conn(), pg.conn(), pg.conn());
    let pid = pid_of(&c);
    lock_catalog(&locker);
    let (m, p) = read_cmd("schemaTree", c.id);
    let t = spawn(next_id(), m, p);
    wait_until_active(&monitor, "tgisinternal");
    let before = query_start(&monitor, &pid);
    cancel_backend(&monitor, &pid);
    // Câu được chạy lại (và lại bị khoá chặn) rồi mới nhả khoá.
    wait_restarted(&monitor, &pid, &before);
    locker.exec("ROLLBACK");
    let r = t.join().unwrap();
    assert_eq!(r["ok"], true, "phải retry và thành công: {r}");
    assert!(!ok(&r)["schemas"].as_array().unwrap().is_empty());
}

#[test]
fn a_second_foreign_cancel_is_not_retried_again() {
    let _g = serial();
    let Some(pg) = server("retry_only_once") else {
        return;
    };
    setup(&pg);
    let (c, locker, monitor) = (pg.conn(), pg.conn(), pg.conn());
    let pid = pid_of(&c);
    lock_catalog(&locker);
    let (m, p) = read_cmd("schemaTree", c.id);
    let t = spawn(next_id(), m, p);
    wait_until_active(&monitor, "tgisinternal");
    let before = query_start(&monitor, &pid);
    cancel_backend(&monitor, &pid);
    wait_restarted(&monitor, &pid, &before);
    cancel_backend(&monitor, &pid);
    let r = t.join().unwrap();
    locker.exec("ROLLBACK");
    assert_eq!(err_code(&r), "sqlError", "{r}");
    assert!(
        r["error"]["message"]
            .as_str()
            .unwrap()
            .contains("canceling statement"),
        "{r}"
    );
    assert_eq!(c.first("select 5"), "5");
}

#[test]
fn a_foreign_cancel_of_the_table_rows_prepare_is_retried() {
    let _g = serial();
    let Some(pg) = server("retry_table_rows") else {
        return;
    };
    setup(&pg);
    let (c, locker, monitor) = (pg.conn(), pg.conn(), pg.conn());
    let pid = pid_of(&c);
    // Khoá bảng: `prepare` của `SELECT * FROM <bảng>` chờ ở bước parse.
    locker.exec("BEGIN");
    let r = locker.exec(&format!(
        "LOCK TABLE public.{TABLE} IN ACCESS EXCLUSIVE MODE"
    ));
    assert!(statements(&r)[0]["error"].is_null(), "{r}");
    let (m, p) = read_cmd("tableRows", c.id);
    let t = spawn(next_id(), m, p);
    wait_until_active(&monitor, &format!("\"{TABLE}\""));
    let before = query_start(&monitor, &pid);
    cancel_backend(&monitor, &pid);
    wait_restarted(&monitor, &pid, &before);
    locker.exec("ROLLBACK");
    let r = t.join().unwrap();
    assert_eq!(r["ok"], true, "phải retry và thành công: {r}");
    assert_eq!(ok(&r)["rows"].as_array().map(Vec::len), Some(10), "{r}");
}

#[test]
fn a_foreign_cancel_of_user_sql_stays_a_sql_error() {
    let _g = serial();
    let Some(pg) = server("retry_not_for_execute") else {
        return;
    };
    let (c, monitor) = (pg.conn(), pg.conn());
    let pid = pid_of(&c);
    let m = marker("noretry");
    let t = c.exec_in_thread(next_id(), &format!("select pg_sleep(10), '{m}'"));
    wait_until_active(&monitor, &m);
    cancel_backend(&monitor, &pid);
    let r = t.join().unwrap();
    let st = &ok(&r)["statements"][0];
    assert_eq!(st["error"]["code"], "sqlError", "{r}");
    assert!(
        st["error"]["message"]
            .as_str()
            .unwrap()
            .contains("canceling statement"),
        "{r}"
    );
    assert_eq!(c.first("select 6"), "6");
}

#[test]
fn a_real_cancel_of_a_blocked_read_is_cancelled_and_not_retried() {
    let _g = serial();
    let Some(pg) = server("real_cancel_no_retry") else {
        return;
    };
    setup(&pg);
    let (c, locker, monitor) = (pg.conn(), pg.conn(), pg.conn());
    lock_catalog(&locker);
    let (m, p) = read_cmd("schemaTree", c.id);
    let id = next_id();
    let t = spawn(id, m, p);
    wait_until_active(&monitor, "tgisinternal");
    let started = Instant::now();
    cancel(id);
    let r = t.join().unwrap();
    locker.exec("ROLLBACK");
    assert_eq!(err_code(&r), "cancelled", "{r}");
    assert!(started.elapsed() < Duration::from_secs(5));
    assert_eq!(c.first("select 7"), "7");
}
