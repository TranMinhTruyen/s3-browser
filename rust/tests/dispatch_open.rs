//! N4: `open` cho driver chưa có / sai tham số, chặn method cây đối tượng trên driver không
//! phải SQLite, hợp đồng huỷ với một actor giả của driver mạng, và JSON `open` cũ của SQLite.
//!
//! Actor giả đăng ký vào registry toàn cục như một driver mạng thật sẽ làm, nên test này kiểm
//! đúng đường `ffi` -> `dispatch::ask` -> registry mà không cần server DB.

mod common;

use common::*;
use s3b_db::context::{self, Interrupt};
use s3b_db::drivers::{Cmd, common::cancelled};
use s3b_db::protocol::{ExecuteResult, FetchResult, SchemaTreeResult};
use serde_json::{Value, json};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, mpsc as std_mpsc};
use std::time::Duration;
use tokio::sync::{Notify, mpsc};

const NETWORK_DRIVERS: [&str; 6] = [
    "postgres",
    "mysql",
    "mariadb",
    "sqlserver",
    "mongodb",
    "redis",
];
const SECRET: &str = "S3cr3t-Pw-do-not-leak";

/// Chỉ chờ để test không treo khi có lỗi; luồng bình thường không bao giờ chạm tới.
const SAFETY: Duration = Duration::from_secs(20);

fn message(resp: &Value) -> &str {
    resp["error"]["message"].as_str().unwrap()
}

// ---- mở: trình điều khiển lạ / thiếu host / chưa cài ----

#[test]
fn unknown_driver_names_are_invalid_request() {
    for driver in [
        "", "oracle", "SQLITE", "Postgres", " sqlite", "sqlite ", "pg",
    ] {
        let r = call("open", json!({"driver": driver, "host": "h", "path": "x"}));
        assert_eq!(err_code(&r), "invalidRequest", "{driver:?}");
        assert_eq!(message(&r), "unknown driver", "{driver:?}");
    }
}

#[test]
fn network_drivers_without_a_host_are_invalid_request() {
    for driver in NETWORK_DRIVERS {
        for params in [
            json!({"driver": driver}),
            json!({"driver": driver, "host": null}),
            json!({"driver": driver, "host": ""}),
            json!({"driver": driver, "path": "x.db"}),
        ] {
            let r = call("open", params.clone());
            assert_eq!(err_code(&r), "invalidRequest", "{params}");
            assert_eq!(message(&r), "missing host", "{params}");
        }
    }
}

/// Cả 6 driver mạng đã được nối vào `open` (N5–N9): không còn driver nào là "unknown driver" hay
/// "chưa cài". `caFile` không tồn tại với mode `verify-ca` khiến mỗi driver dừng ở bước dựng cấu
/// hình TLS, trước khi nối mạng, nên test không chờ hết thời gian nối.
#[test]
fn every_network_driver_is_wired_into_open() {
    for driver in NETWORK_DRIVERS {
        let r = call(
            "open",
            json!({
                "driver": driver, "host": "127.0.0.1", "port": 1, "username": "u",
                "tls": {"mode": "verify-ca", "caFile": "Z:/no/such/ca.pem"}
            }),
        );
        assert_eq!(err_code(&r), "openFailed", "{driver}: {r}");
        assert!(message(&r).contains("caFile"), "{driver}: {r}");
    }
}

/// PostgreSQL đã có driver thật: cổng 1 không có server nên `openFailed` (không còn "chưa cài"),
/// thông báo không chứa mật khẩu; thiếu host/username vẫn là `invalidRequest`.
#[test]
fn postgres_open_to_a_closed_port_is_open_failed_and_never_echoes_the_password() {
    let r = call(
        "open",
        json!({
            "driver": "postgres", "host": "127.0.0.1", "port": 1,
            "username": "u", "password": SECRET
        }),
    );
    assert_eq!(err_code(&r), "openFailed");
    assert_ne!(message(&r), "driver not implemented yet");
    assert!(!r.to_string().contains(SECRET), "{r}");

    let r = call("open", json!({"driver": "postgres", "username": "u"}));
    assert_eq!(err_code(&r), "invalidRequest");
    let r = call("open", json!({"driver": "postgres", "host": "127.0.0.1"}));
    assert_eq!(err_code(&r), "invalidRequest");
}

/// MySQL và MariaDB (N6) cũng có driver thật: giống PostgreSQL ở trên.
#[test]
fn mysql_and_mariadb_open_to_a_closed_port_is_open_failed_and_never_echoes_the_password() {
    for driver in ["mysql", "mariadb"] {
        let r = call(
            "open",
            json!({
                "driver": driver, "host": "127.0.0.1", "port": 1,
                "username": "u", "password": SECRET
            }),
        );
        assert_eq!(err_code(&r), "openFailed", "{driver}");
        assert_ne!(message(&r), "driver not implemented yet", "{driver}");
        assert!(!r.to_string().contains(SECRET), "{driver}: {r}");

        let r = call("open", json!({"driver": driver, "username": "u"}));
        assert_eq!(err_code(&r), "invalidRequest", "{driver}");
        assert_eq!(message(&r), "missing host", "{driver}");
        let r = call("open", json!({"driver": driver, "host": "127.0.0.1"}));
        assert_eq!(err_code(&r), "invalidRequest", "{driver}");
        assert_eq!(message(&r), "missing username", "{driver}");
        let r = call(
            "open",
            json!({"driver": driver, "host": "", "username": "", "password": SECRET}),
        );
        assert_eq!(err_code(&r), "invalidRequest", "{driver}");
        assert!(!r.to_string().contains(SECRET), "{driver}: {r}");
    }
}

/// Các lỗi tham số của MySQL/MariaDB không nối mạng và không lộ mật khẩu.
#[test]
fn mysql_and_mariadb_bad_open_params_never_echo_the_password() {
    for driver in ["mysql", "mariadb"] {
        let cases = [
            json!({"driver": driver, "host": "h", "password": SECRET, "tls": {"mode": "bogus"}}),
            json!({"driver": driver, "host": "h", "password": SECRET, "port": 70000}),
            json!({"driver": driver, "host": "h", "password": SECRET, "port": "abc"}),
            json!({"driver": driver, "host": "h", "password": SECRET, "tls": {"caFile": 5}}),
        ];
        for params in cases {
            let r = call("open", params.clone());
            assert_eq!(err_code(&r), "invalidRequest", "{params}");
            assert!(!r.to_string().contains(SECRET), "lộ mật khẩu: {r}");
        }
    }
}

/// B8: tham số sai kiểu chỉ nêu loại lỗi, không chép giá trị (serde lặp lại giá trị sai kiểu).
#[test]
fn wrongly_typed_params_report_invalid_params_without_echoing_the_value() {
    const WRONG: &str = "Zq9-wrong-typed-secret";
    for driver in [
        "sqlite",
        "postgres",
        "mysql",
        "sqlserver",
        "mongodb",
        "redis",
    ] {
        let cases = [
            json!({"driver": driver, "host": "h", "password": 123456789}),
            json!({"driver": driver, "host": "h", "password": [WRONG]}),
            json!({"driver": driver, "host": "h", "port": WRONG, "password": SECRET}),
            json!({"driver": driver, "host": {"x": WRONG}, "password": SECRET}),
        ];
        for params in cases {
            let r = call("open", params.clone());
            assert_eq!(err_code(&r), "invalidRequest", "{params}");
            let msg = r["error"]["message"].as_str().unwrap();
            assert!(msg.starts_with("invalid params"), "{driver}: {msg}");
            for leak in ["123456789", WRONG, SECRET] {
                assert!(!msg.contains(leak), "{driver}: lộ {leak}: {msg}");
            }
        }
    }
}

/// Q9: thiếu field bắt buộc thì thông báo nêu tên field (chỉ có trong schema) kèm vị trí
/// `line`/`column`, không chép giá trị người dùng gửi; mọi method parse params đều qua đường này.
#[test]
fn missing_required_field_names_the_field_with_line_and_column() {
    const HOST: &str = "Zq9-host-value-do-not-echo";
    let r = call("open", json!({"host": HOST, "password": SECRET}));
    assert_eq!(err_code(&r), "invalidRequest", "{r}");
    let msg = message(&r);
    assert!(msg.starts_with("invalid params (Data: driver)"), "{msg}");
    assert!(msg.contains(" at line 1 column "), "{msg}");
    for leak in [HOST, SECRET] {
        assert!(!msg.contains(leak), "lộ {leak}: {msg}");
    }
    // `connId` bắt buộc ở các method chỉ cần connection.
    for method in [
        "close",
        "schemaTree",
        "listDatabases",
        "execute",
        "fetch",
        "tableInfo",
        "tableRows",
    ] {
        let r = call(method, json!({}));
        assert_eq!(err_code(&r), "invalidRequest", "{method}");
        let msg = message(&r);
        assert!(msg.starts_with("invalid params (Data: "), "{method}: {msg}");
        assert!(msg.contains("line 1 column"), "{method}: {msg}");
    }
}

/// Q9: sai kiểu thì không có tên field (serde lặp giá trị trong thông báo đó), chỉ loại lỗi và vị trí.
#[test]
fn wrong_type_reports_category_and_position_but_no_field_name_or_value() {
    const WRONG: &str = "Zq9-wrong-typed-value";
    let r = call(
        "open",
        json!({"driver": "postgres", "host": "h", "port": WRONG}),
    );
    let msg = message(&r);
    assert!(
        msg.starts_with("invalid params (Data) at line 1 column "),
        "{msg}"
    );
    assert!(!msg.contains(WRONG) && !msg.contains("port"), "{msg}");
}

/// `caFile` đọc không được: mode verify-* báo `openFailed` TRƯỚC khi nối, nên cổng đóng cũng ra
/// lỗi về caFile chứ không phải lỗi nối.
#[test]
fn mysql_and_mariadb_verify_modes_with_an_unreadable_ca_file_fail_before_connecting() {
    for driver in ["mysql", "mariadb"] {
        for mode in ["verify-ca", "verify-full"] {
            let r = call(
                "open",
                json!({
                    "driver": driver, "host": "127.0.0.1", "port": 1, "username": "u",
                    "password": SECRET,
                    "tls": {"mode": mode, "caFile": "Z:/khong/ton/tai/ca.pem"}
                }),
            );
            assert_eq!(err_code(&r), "openFailed", "{driver} {mode}");
            assert!(message(&r).contains("caFile"), "{driver} {mode}: {r}");
            assert!(!r.to_string().contains(SECRET), "{driver} {mode}: {r}");
        }
    }
}

/// SQL Server (N7) có driver thật: cổng 1 không có server nên `openFailed` (không còn "chưa cài"),
/// thông báo không chứa mật khẩu; thiếu host/username vẫn là `invalidRequest`.
#[test]
fn sqlserver_open_to_a_closed_port_is_open_failed_and_never_echoes_the_password() {
    let r = call(
        "open",
        json!({
            "driver": "sqlserver", "host": "127.0.0.1", "port": 1,
            "username": "sa", "password": SECRET
        }),
    );
    assert_eq!(err_code(&r), "openFailed");
    assert_ne!(message(&r), "driver not implemented yet");
    assert!(!r.to_string().contains(SECRET), "{r}");

    let r = call("open", json!({"driver": "sqlserver", "username": "sa"}));
    assert_eq!(err_code(&r), "invalidRequest");
    assert_eq!(message(&r), "missing host");
    let r = call("open", json!({"driver": "sqlserver", "host": "127.0.0.1"}));
    assert_eq!(err_code(&r), "invalidRequest");
    assert_eq!(message(&r), "missing username");
    for (host, user) in [("", "sa"), ("127.0.0.1", ""), ("", "")] {
        let r = call(
            "open",
            json!({"driver": "sqlserver", "host": host, "username": user, "password": SECRET}),
        );
        assert_eq!(err_code(&r), "invalidRequest", "{host:?} {user:?}");
        assert!(!r.to_string().contains(SECRET), "{r}");
    }
}

/// Redis (N9) có driver thật: cổng 1 không có server nên `openFailed`, thông báo không chứa mật
/// khẩu; thiếu host vẫn là `invalidRequest`; `database` không phải số không âm bị từ chối trước
/// khi nối mạng.
#[test]
fn redis_open_to_a_closed_port_is_open_failed_and_bad_params_never_echo_the_password() {
    let r = call(
        "open",
        json!({"driver": "redis", "host": "127.0.0.1", "port": 1, "password": SECRET}),
    );
    assert_eq!(err_code(&r), "openFailed", "{r}");
    assert!(!r.to_string().contains(SECRET), "{r}");

    for params in [
        json!({"driver": "redis", "password": SECRET}),
        json!({"driver": "redis", "host": "", "password": SECRET}),
        json!({"driver": "redis", "host": "127.0.0.1", "database": "abc", "password": SECRET}),
        json!({"driver": "redis", "host": "127.0.0.1", "database": "-1", "password": SECRET}),
        json!({"driver": "redis", "host": "127.0.0.1", "database": 3, "password": SECRET}),
        json!({"driver": "redis", "host": "127.0.0.1", "password": SECRET, "tls": {"mode": "bogus"}}),
        json!({"driver": "redis", "host": "127.0.0.1", "password": SECRET, "port": 70000}),
        json!({"driver": "redis", "host": "127.0.0.1", "password": 123}),
    ] {
        let r = call("open", params.clone());
        assert_eq!(err_code(&r), "invalidRequest", "{params}");
        assert!(!r.to_string().contains(SECRET), "{r}");
    }
}

/// Các lỗi tham số của SQL Server không nối mạng và không lộ mật khẩu.
#[test]
fn sqlserver_bad_open_params_never_echo_the_password() {
    let cases = [
        json!({"driver": "sqlserver", "host": "h", "username": "sa", "password": SECRET, "tls": {"mode": "bogus"}}),
        json!({"driver": "sqlserver", "host": "h", "username": "sa", "password": SECRET, "port": 70000}),
        json!({"driver": "sqlserver", "host": "h", "username": "sa", "password": SECRET, "port": "abc"}),
        json!({"driver": "sqlserver", "host": "h", "username": "sa", "password": SECRET, "tls": {"caFile": 5}}),
        json!({"driver": "sqlserver", "host": "h", "username": "sa", "password": 123}),
    ];
    for params in cases {
        let r = call("open", params.clone());
        assert_eq!(err_code(&r), "invalidRequest", "{params}");
        assert!(!r.to_string().contains(SECRET), "lộ mật khẩu: {r}");
    }
}

/// `caFile` đọc không được: mode verify-* báo `openFailed` TRƯỚC khi nối, nên cổng đóng cũng ra
/// lỗi về caFile chứ không phải lỗi nối; đường dẫn không bị lặp lại trong thông báo.
#[test]
fn sqlserver_verify_modes_with_an_unreadable_ca_file_fail_before_connecting() {
    for mode in ["verify-ca", "verify-full"] {
        let r = call(
            "open",
            json!({
                "driver": "sqlserver", "host": "127.0.0.1", "port": 1, "username": "sa",
                "password": SECRET,
                "tls": {"mode": mode, "caFile": "Z:/khong/ton/tai/ca-secret-name.pem"}
            }),
        );
        assert_eq!(err_code(&r), "openFailed", "{mode}");
        assert!(message(&r).contains("caFile"), "{mode}: {r}");
        assert!(!r.to_string().contains(SECRET), "{mode}: {r}");
        assert!(!r.to_string().contains("ca-secret-name"), "{mode}: {r}");
    }
}

/// Mode lạ là `invalidRequest` cho SQL Server, kể cả khi thiếu host (kiểm params trước).
#[test]
fn sqlserver_unknown_tls_mode_is_invalid_request() {
    let r = call(
        "open",
        json!({"driver": "sqlserver", "host": "h", "username": "sa", "tls": {"mode": "yes-please"}}),
    );
    assert_eq!(err_code(&r), "invalidRequest");
}

#[test]
fn unknown_tls_mode_is_invalid_request_for_every_driver() {
    for driver in ["sqlite", "postgres", "mysql", "mariadb"] {
        let r = call(
            "open",
            json!({"driver": driver, "host": "h", "path": "x", "tls": {"mode": "yes-please"}}),
        );
        assert_eq!(err_code(&r), "invalidRequest", "{driver}");
    }
}

#[test]
fn bad_open_params_never_echo_the_password() {
    let cases = [
        json!({"driver": "postgres", "password": SECRET}),
        json!({"driver": "postgres", "host": "h", "password": SECRET}),
        json!({"driver": "postgres", "host": "h", "password": SECRET, "tls": {"mode": "bogus"}}),
        json!({"driver": "postgres", "host": "h", "password": SECRET, "port": 70000}),
        json!({"driver": "postgres", "host": "h", "password": SECRET, "port": "abc"}),
        json!({"driver": "postgres", "host": "h", "password": SECRET, "tls": {"caFile": 5}}),
        json!({"driver": "oracle", "host": "h", "password": SECRET}),
        json!({"driver": 1, "host": "h", "password": SECRET}),
        json!({"driver": "sqlite", "password": SECRET}),
    ];
    for params in cases {
        let r = call("open", params.clone());
        assert_eq!(r["ok"], false, "{params}");
        assert!(!r.to_string().contains(SECRET), "lộ mật khẩu: {r}");
    }
}

#[test]
fn bad_port_values_are_invalid_request() {
    for port in [json!(65536), json!(-1), json!("5432"), json!(1.5)] {
        let r = call(
            "open",
            json!({"driver": "postgres", "host": "h", "port": port}),
        );
        assert_eq!(err_code(&r), "invalidRequest", "{port}");
    }
}

// ---- mở SQLite: JSON cũ vẫn chạy, các trường mạng bị bỏ qua ----

#[test]
fn old_sqlite_open_json_still_opens_and_runs() {
    let dir = TempDir::new();
    let path = dir.file("old.db");
    // File 0 byte là DB rỗng hợp lệ; `open` không tự tạo file.
    std::fs::File::create(&path).unwrap();
    let r = call("open", json!({"driver": "sqlite", "path": path}));
    let conn = ok(&r)["connId"].as_u64().unwrap();
    let r = exec(
        conn,
        "CREATE TABLE t(a); INSERT INTO t VALUES(1); SELECT a FROM t",
    );
    let st = statements(&r);
    assert_eq!(st.len(), 3);
    assert_eq!(st[2]["rows"], json!([["1"]]));
    ok(&call("close", json!({"connId": conn})));
}

#[test]
fn sqlite_open_without_path_is_invalid_request() {
    for params in [
        json!({"driver": "sqlite"}),
        json!({"driver": "sqlite", "path": null}),
    ] {
        let r = call("open", params);
        assert_eq!(err_code(&r), "invalidRequest");
        assert_eq!(message(&r), "missing path");
    }
}

#[test]
fn sqlite_open_ignores_network_and_tls_fields() {
    let dir = TempDir::new();
    let path = dir.file("tls.db");
    std::fs::File::create(&path).unwrap();
    let r = call(
        "open",
        json!({
            "driver": "sqlite", "path": path, "host": "h", "port": 5432,
            "database": "d", "username": "u", "password": SECRET,
            "tls": {"mode": "verify-full", "caFile": "does-not-exist.pem"},
        }),
    );
    let conn = ok(&r)["connId"].as_u64().unwrap();
    assert!(!r.to_string().contains(SECRET));
    ok(&call("close", json!({"connId": conn})));
}

#[test]
fn sqlite_responses_have_no_first_row_ms() {
    let db = Db::new();
    let r = db.exec("CREATE TABLE t(a); INSERT INTO t VALUES(1); SELECT a FROM t");
    for st in statements(&r) {
        assert!(st.get("firstRowMs").is_none(), "{st}");
    }
}

#[test]
fn bench_timing_fields_follow_the_feature_flag() {
    let db = Db::new();
    let r = db.exec("CREATE TABLE t(a); INSERT INTO t VALUES(1); SELECT a FROM t");
    let st = statements(&r);
    for stmt in &st[..2] {
        assert!(
            stmt.get("readMs").is_none() && stmt.get("convertMs").is_none(),
            "{stmt}"
        );
    }
    let rows = &st[2];
    if cfg!(feature = "bench-timing") {
        assert!(
            rows["readMs"].is_u64() && rows["convertMs"].is_u64(),
            "{rows}"
        );
    } else {
        assert!(
            rows.get("readMs").is_none() && rows.get("convertMs").is_none(),
            "{rows}"
        );
    }
}

// ---- actor giả lập của một trình điều khiển mạng ----

/// `Interrupt` giả: đếm số lần bị gọi và đánh thức actor đang chờ (như `sqlite3_interrupt`
/// làm câu SQL đang chạy dừng lại).
#[derive(Default)]
struct Counting(AtomicU64, Notify);

impl Counting {
    fn calls(&self) -> u64 {
        self.0.load(Ordering::SeqCst)
    }
}

impl Interrupt for Counting {
    fn interrupt(&self) {
        self.0.fetch_add(1, Ordering::SeqCst);
        self.1.notify_one();
    }
}

#[derive(Clone, Copy, PartialEq)]
enum Behavior {
    /// `execute` trả ngay kết quả rỗng.
    Reply,
    /// `execute` chờ tới khi cờ huỷ bật rồi trả `cancelled` (như driver mạng chờ trong `select!`).
    /// Actor tự dừng khi thấy cờ nên có thể xong trước khi `cancel` kịp gọi interrupt: số lần
    /// interrupt của kiểu này không xác định, test chỉ được kiểm mã lỗi.
    BlockUntilCancelled,
    /// `execute` chỉ dừng khi bị interrupt (như câu SQLite đang chạy): số lần interrupt xác định.
    BlockUntilInterrupted,
}

struct Stub {
    conn: u64,
    interrupts: Arc<Counting>,
    /// Id request mà actor bắt đầu chạy (đã `set_running`).
    started: std_mpsc::Receiver<u64>,
}

impl Stub {
    /// Đăng ký một connection giả với driver `driver` và chạy actor của nó trên runtime chung.
    fn new(driver: &'static str, behavior: Behavior) -> Self {
        init();
        let reg = context::global();
        let conn = reg.next_conn_id();
        let (tx, mut rx) = mpsc::channel::<Cmd>(8);
        let interrupts = Arc::new(Counting::default());
        reg.add_conn(conn, driver, tx, interrupts.clone());
        let (started_tx, started) = std_mpsc::channel();
        let actor_interrupts = interrupts.clone();
        context::runtime().unwrap().spawn(async move {
            while let Some(cmd) = rx.recv().await {
                match cmd {
                    Cmd::Execute(job) => {
                        reg.set_running(conn, job.id);
                        let _ = started_tx.send(job.id);
                        let result = match behavior {
                            Behavior::BlockUntilCancelled => {
                                job.cancel.cancelled().await;
                                Err(cancelled())
                            }
                            Behavior::BlockUntilInterrupted => {
                                actor_interrupts.1.notified().await;
                                Err(cancelled())
                            }
                            Behavior::Reply => Ok(ExecuteResult {
                                statements: vec![],
                                wrote: false,
                            }),
                        };
                        reg.set_running(conn, 0);
                        let _ = job.reply.send(result);
                    }
                    Cmd::Fetch(job) => {
                        let _ = job.reply.send(Ok(FetchResult {
                            rows: vec![],
                            done: true,
                        }));
                    }
                    Cmd::SchemaTree(job) => {
                        let _ = job.reply.send(Ok(SchemaTreeResult { schemas: vec![] }));
                    }
                    Cmd::Close(done) => {
                        let _ = done.send(());
                        break;
                    }
                    other => other.reject_cancelled(),
                }
            }
        });
        Self {
            conn,
            interrupts,
            started,
        }
    }

    fn wait_started(&self) -> u64 {
        self.started
            .recv_timeout(SAFETY)
            .expect("actor giả không bắt đầu chạy")
    }

    fn execute(&self, id: u64) -> Value {
        call_with_id(
            id,
            "execute",
            json!({"connId": self.conn, "sql": "SELECT 1", "pageSize": 10, "maxPageBytes": 1024}),
        )
    }

    fn close(&self) -> Value {
        call("close", json!({"connId": self.conn}))
    }
}

fn table_params(conn: u64) -> Value {
    json!({"connId": conn, "schema": "public", "table": "t", "pageSize": 10, "maxPageBytes": 1024})
}

#[test]
fn schema_methods_are_rejected_on_unsupported_drivers_without_reaching_the_actor() {
    // PostgreSQL, MySQL/MariaDB, SQL Server hỗ trợ cây/thông tin/dòng table; N4 (SP-21) bật thêm
    // cây/dòng cho MongoDB và `listDatabases` cho MongoDB, Redis. Còn bị chặn: `tableInfo` của
    // MongoDB; `schemaTree`, `tableInfo`, `tableRows` của Redis.
    let blocked = |method: &str, conn: u64| match method {
        "schemaTree" => json!({"connId": conn}),
        "tableInfo" => json!({"connId": conn, "schema": "public", "table": "t"}),
        _ => table_params(conn),
    };
    for (driver, methods) in [
        ("mongodb", &["tableInfo"][..]),
        ("redis", &["schemaTree", "tableInfo", "tableRows"][..]),
    ] {
        let stub = Stub::new(driver, Behavior::Reply);
        for method in methods {
            let r = call(method, blocked(method, stub.conn));
            assert_eq!(err_code(&r), "invalidRequest", "{driver} {method}");
            assert_eq!(
                message(&r),
                "method not supported by driver",
                "{driver} {method}"
            );
        }
        ok(&stub.close());
    }
}

#[test]
fn schema_methods_reach_the_actor_for_mongodb_and_list_databases_for_redis() {
    // Stub trả `cancelled` cho lệnh nó không làm: chứng tỏ lệnh đã tới actor, không bị chặn ở
    // `supported_by` (chặn thì là `invalidRequest`).
    let stub = Stub::new("mongodb", Behavior::Reply);
    let r = call("schemaTree", json!({"connId": stub.conn}));
    assert_eq!(ok(&r)["schemas"], json!([]));
    let r = call("tableRows", table_params(stub.conn));
    assert_eq!(err_code(&r), "cancelled", "mongodb tableRows");
    let r = call("listDatabases", json!({"connId": stub.conn}));
    assert_eq!(err_code(&r), "cancelled", "mongodb listDatabases");
    ok(&stub.close());

    let stub = Stub::new("redis", Behavior::Reply);
    let r = call("listDatabases", json!({"connId": stub.conn}));
    assert_eq!(err_code(&r), "cancelled", "redis listDatabases");
    ok(&stub.close());
}

#[test]
fn list_databases_is_rejected_on_sqlite_without_reaching_the_actor() {
    let stub = Stub::new("sqlite", Behavior::Reply);
    let r = call("listDatabases", json!({"connId": stub.conn}));
    assert_eq!(err_code(&r), "invalidRequest");
    assert_eq!(message(&r), "method not supported by driver");
    ok(&stub.close());
}

#[test]
fn schema_methods_and_list_databases_reach_the_actor_for_the_postgres_driver() {
    let stub = Stub::new("postgres", Behavior::Reply);
    let r = call("schemaTree", json!({"connId": stub.conn}));
    assert_eq!(ok(&r)["schemas"], json!([]));
    // Stub từ chối các lệnh còn lại bằng `cancelled`: chứng tỏ lệnh đã tới actor.
    let r = call(
        "tableInfo",
        json!({"connId": stub.conn, "schema": "public", "table": "t"}),
    );
    assert_eq!(err_code(&r), "cancelled");
    let r = call("tableRows", table_params(stub.conn));
    assert_eq!(err_code(&r), "cancelled");
    let r = call("listDatabases", json!({"connId": stub.conn}));
    assert_eq!(err_code(&r), "cancelled");
    ok(&stub.close());
}

#[test]
fn schema_methods_and_list_databases_reach_the_actor_for_mysql_mariadb_and_sqlserver() {
    for driver in ["mysql", "mariadb", "sqlserver"] {
        let stub = Stub::new(driver, Behavior::Reply);
        let r = call("schemaTree", json!({"connId": stub.conn}));
        assert_eq!(ok(&r)["schemas"], json!([]), "{driver}");
        // Stub từ chối các lệnh còn lại bằng `cancelled`: chứng tỏ lệnh đã tới actor.
        let r = call(
            "tableInfo",
            json!({"connId": stub.conn, "schema": "s3b", "table": "t"}),
        );
        assert_eq!(err_code(&r), "cancelled", "{driver} tableInfo");
        let r = call("tableRows", table_params(stub.conn));
        assert_eq!(err_code(&r), "cancelled", "{driver} tableRows");
        let r = call("listDatabases", json!({"connId": stub.conn}));
        assert_eq!(err_code(&r), "cancelled", "{driver} listDatabases");
        ok(&stub.close());
    }
}

#[test]
fn schema_methods_reach_the_actor_only_for_the_sqlite_driver() {
    let stub = Stub::new("sqlite", Behavior::Reply);
    let r = call("schemaTree", json!({"connId": stub.conn}));
    assert_eq!(ok(&r)["schemas"], json!([]));
    // Stub từ chối TableInfo/TableRows bằng `cancelled`: chứng tỏ lệnh đã tới actor.
    let r = call(
        "tableInfo",
        json!({"connId": stub.conn, "schema": "main", "table": "t"}),
    );
    assert_eq!(err_code(&r), "cancelled");
    let r = call("tableRows", table_params(stub.conn));
    assert_eq!(err_code(&r), "cancelled");
    ok(&stub.close());
}

#[test]
fn execute_and_fetch_are_allowed_on_non_sqlite_drivers() {
    let stub = Stub::new("postgres", Behavior::Reply);
    let r = stub.execute(next_id());
    assert_eq!(ok(&r)["statements"], json!([]));
    let r = call(
        "fetch",
        json!({"connId": stub.conn, "cursorId": 1, "pageSize": 10, "maxPageBytes": 1024}),
    );
    assert_eq!(ok(&r), &json!({"rows": [], "done": true}));
    ok(&stub.close());
}

#[test]
fn schema_methods_on_unknown_connection_are_conn_not_found() {
    let r = call("schemaTree", json!({"connId": u64::MAX}));
    assert_eq!(err_code(&r), "connNotFound");
    let r = call("listDatabases", json!({"connId": u64::MAX}));
    assert_eq!(err_code(&r), "connNotFound");
    let r = call(
        "tableInfo",
        json!({"connId": u64::MAX, "schema": "s", "table": "t"}),
    );
    assert_eq!(err_code(&r), "connNotFound");
}

// ---- hợp đồng hủy qua FFI với trình điều khiển mạng giả ----

#[test]
fn cancel_of_a_running_request_returns_cancelled_and_interrupts_once() {
    let stub = Stub::new("postgres", Behavior::BlockUntilInterrupted);
    let id = next_id();
    let caller = std::thread::spawn({
        let conn = stub.conn;
        move || {
            call_with_id(
                id,
                "execute",
                json!({"connId": conn, "sql": "SELECT pg_sleep(60)", "pageSize": 10, "maxPageBytes": 1024}),
            )
        }
    });
    assert_eq!(stub.wait_started(), id);

    cancel(id);

    let r = caller.join().unwrap();
    assert_eq!(err_code(&r), "cancelled");
    assert_eq!(stub.interrupts.calls(), 1);
    ok(&stub.close());
}

#[test]
fn cancel_flag_alone_wakes_a_driver_future_waiting_on_it() {
    let stub = Stub::new("postgres", Behavior::BlockUntilCancelled);
    let id = next_id();
    let caller = std::thread::spawn({
        let conn = stub.conn;
        move || {
            call_with_id(
                id,
                "execute",
                json!({"connId": conn, "sql": "SELECT 1", "pageSize": 10, "maxPageBytes": 1024}),
            )
        }
    });
    assert_eq!(stub.wait_started(), id);

    cancel(id);

    // Số lần interrupt không xác định ở kiểu này (xem `Behavior::BlockUntilCancelled`).
    assert_eq!(err_code(&caller.join().unwrap()), "cancelled");
    ok(&stub.close());
}

#[test]
fn cancel_after_the_request_finished_does_not_interrupt() {
    let stub = Stub::new("postgres", Behavior::Reply);
    let id = next_id();
    ok(&stub.execute(id));
    assert_eq!(stub.wait_started(), id);

    cancel(id);
    cancel(id);

    assert_eq!(stub.interrupts.calls(), 0);
    ok(&stub.close());
}

#[test]
fn cancel_does_not_touch_another_connection() {
    let a = Stub::new("postgres", Behavior::BlockUntilInterrupted);
    let b = Stub::new("postgres", Behavior::Reply);
    let id = next_id();
    let caller = std::thread::spawn({
        let conn = a.conn;
        move || {
            call_with_id(
                id,
                "execute",
                json!({"connId": conn, "sql": "SELECT 1", "pageSize": 10, "maxPageBytes": 1024}),
            )
        }
    });
    assert_eq!(a.wait_started(), id);

    cancel(id);

    assert_eq!(err_code(&caller.join().unwrap()), "cancelled");
    assert_eq!((a.interrupts.calls(), b.interrupts.calls()), (1, 0));
    // Connection kia không bị ảnh hưởng.
    ok(&b.execute(next_id()));
    ok(&a.close());
    ok(&b.close());
}

#[test]
fn close_interrupts_removes_the_connection_and_later_requests_fail() {
    let stub = Stub::new("postgres", Behavior::Reply);
    ok(&stub.close());
    assert_eq!(stub.interrupts.calls(), 1);
    assert_eq!(err_code(&stub.execute(next_id())), "connNotFound");
    // Đóng lần hai vô hại và không ngắt thêm.
    ok(&stub.close());
    assert_eq!(stub.interrupts.calls(), 1);
}
