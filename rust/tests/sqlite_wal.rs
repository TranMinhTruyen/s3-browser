//! N14: connection ghi bật WAL khi mở (cursor tab SQL không còn chặn lệnh ghi tab khác); read-only
//! và đường dẫn lỗi giữ hành vi cũ. Kiểm qua `s3b_call` như Go gọi, file tạm, không cần Docker.
//!
//! Mode journal đọc từ header file (byte 18/19: 1 = rollback, 2 = WAL) để không phải mở thêm
//! connection làm đổi mode. File `DELETE` ban đầu tạo bằng sqlx với `journal_mode(Delete)` (mặc
//! định của sqlx là WAL).

mod common;

use common::*;
use serde_json::{Value, json};
use sqlx::sqlite::{SqliteConnectOptions, SqliteJournalMode};
use sqlx::{ConnectOptions, Connection};
use std::path::Path;
use std::time::{Duration, Instant};

fn runtime() -> tokio::runtime::Runtime {
    tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .unwrap()
}

/// Tạo file SQLite ở mode `DELETE`, chạy `setup`, đóng hẳn connection.
fn delete_file(path: &str, setup: &str) {
    runtime().block_on(async {
        let mut c = SqliteConnectOptions::new()
            .filename(path)
            .create_if_missing(true)
            .journal_mode(SqliteJournalMode::Delete)
            .connect()
            .await
            .unwrap();
        sqlx::raw_sql(sqlx::AssertSqlSafe(setup.to_owned()))
            .execute(&mut c)
            .await
            .unwrap();
        c.close().await.unwrap();
    });
}

/// Mode ghi trong header: `"delete"` (rollback) hoặc `"wal"`.
fn header_mode(path: &str) -> &'static str {
    let h = std::fs::read(path).unwrap();
    match (h[18], h[19]) {
        (1, 1) => "delete",
        (2, 2) => "wal",
        other => panic!("header journal bytes {other:?}"),
    }
}

fn wal_path(path: &str) -> String {
    format!("{path}-wal")
}

fn shm_path(path: &str) -> String {
    format!("{path}-shm")
}

/// Chờ tới `secs` giây cho `p` biến mất (checkpoint khi connection cuối đóng).
fn gone_within(p: &str, secs: u64) -> bool {
    let end = Instant::now() + Duration::from_secs(secs);
    while Path::new(p).exists() {
        if Instant::now() > end {
            return false;
        }
        std::thread::sleep(Duration::from_millis(20));
    }
    true
}

fn cell(resp: &Value) -> &str {
    statements(resp)[0]["rows"][0][0].as_str().unwrap()
}

const ITEMS_25K: &str = "CREATE TABLE items(id INTEGER PRIMARY KEY, name TEXT); \
    INSERT INTO items WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM c WHERE x<25000) \
    SELECT x, 'item-'||x FROM c";

// (a) file DELETE -> open ghi -> wal; đóng rồi mở lại vẫn wal (mode nằm trong header file).
#[test]
fn write_open_switches_delete_file_to_wal_and_reopen_keeps_it() {
    let dir = TempDir::new();
    let path = dir.file("a.db");
    delete_file(&path, "CREATE TABLE t(a); INSERT INTO t VALUES (1)");
    assert_eq!(header_mode(&path), "delete");

    let conn = open(&path, false);
    assert_eq!(cell(&exec(conn, "PRAGMA journal_mode")), "wal");
    assert_eq!(header_mode(&path), "wal");
    ok(&exec(conn, "INSERT INTO t VALUES (2)"));
    ok(&call("close", json!({"connId": conn})));
    assert_eq!(header_mode(&path), "wal");

    let again = open(&path, false);
    assert_eq!(cell(&exec(again, "PRAGMA journal_mode")), "wal");
    assert_eq!(cell(&exec(again, "SELECT count(*) FROM t")), "2");
    ok(&call("close", json!({"connId": again})));
}

// (a) phần dọn: connection cuối đóng thì SQLite checkpoint và xoá `-wal` (chờ <= 2 giây).
#[test]
fn close_after_write_removes_wal_file() {
    let dir = TempDir::new();
    let path = dir.file("a2.db");
    delete_file(&path, "CREATE TABLE t(a); INSERT INTO t VALUES (1)");
    let conn = open(&path, false);
    ok(&exec(conn, "INSERT INTO t VALUES (2)"));
    assert!(Path::new(&wal_path(&path)).exists());
    ok(&call("close", json!({"connId": conn})));
    assert!(
        gone_within(&wal_path(&path), 2),
        "-wal còn sau close, size {:?}",
        std::fs::metadata(wal_path(&path)).map(|m| m.len())
    );
}

// (b) file đã WAL -> open được, vẫn wal.
#[test]
fn write_open_on_wal_file_keeps_wal() {
    let db = Db::new(); // open ghi => file thành WAL
    ok(&db.exec("CREATE TABLE t(a); INSERT INTO t VALUES (1)"));
    let second = db.open_more();
    assert_eq!(cell(&exec(second, "PRAGMA journal_mode")), "wal");
    assert_eq!(cell(&exec(second, "SELECT count(*) FROM t")), "1");
    ok(&call("close", json!({"connId": second})));
    assert_eq!(header_mode(&db.path), "wal");
}

// (c) Q28: cursor của A giữ read transaction, B UPDATE không bị chặn; A giữ snapshot.
#[test]
fn update_is_not_blocked_by_open_cursor_and_cursor_keeps_snapshot() {
    let dir = TempDir::new();
    let path = dir.file("c.db");
    delete_file(&path, ITEMS_25K);

    let a = open(&path, false);
    let r = exec_page(
        a,
        "SELECT id, name FROM items ORDER BY id",
        10_000,
        MAX_BYTES,
    );
    let cur = statements(&r)[0]["cursorId"].as_u64().expect("cursorId");

    let b = open(&path, false);
    let t = Instant::now();
    let u = exec(
        b,
        "UPDATE items SET name = 'changed' WHERE id IN (1, 15000)",
    );
    let took = t.elapsed();
    assert_eq!(statements(&u)[0]["rowsAffected"], 2, "{u}");
    assert!(took < Duration::from_millis(1000), "UPDATE mất {took:?}");

    // Trang 2 của A (id 10001..20000): dòng 15000 vẫn là giá trị cũ.
    let f = fetch_page(a, cur, 10_000, MAX_BYTES);
    let rows = ok(&f)["rows"].as_array().unwrap();
    let row = rows.iter().find(|r| r[0] == "15000").expect("id 15000");
    assert_eq!(row[1], "item-15000");

    // SELECT mới thấy thay đổi.
    let again = exec_page(a, "SELECT name FROM items WHERE id = 15000", 10, MAX_BYTES);
    assert_eq!(cell(&again), "changed");

    ok(&call("close", json!({"connId": a})));
    ok(&call("close", json!({"connId": b})));
}

// (e) Q29: tiến trình khác giữ read transaction ở rollback mode -> không chuyển được, open vẫn
// thành công, mode vẫn delete.
#[test]
fn open_succeeds_and_stays_delete_when_other_connection_holds_a_read_transaction() {
    let dir = TempDir::new();
    let path = dir.file("e.db");
    delete_file(&path, "CREATE TABLE t(a); INSERT INTO t VALUES (1)");

    let rt = runtime();
    let holder = rt.block_on(async {
        let mut c = SqliteConnectOptions::new()
            .filename(&path)
            .journal_mode(SqliteJournalMode::Delete)
            .connect()
            .await
            .unwrap();
        sqlx::query("BEGIN").execute(&mut c).await.unwrap();
        sqlx::query("SELECT * FROM t")
            .fetch_all(&mut c)
            .await
            .unwrap();
        c
    });

    let t = Instant::now();
    let conn = open(&path, false);
    let took = t.elapsed();
    eprintln!("N14(e): open khi file bị giữ read transaction mất {took:?}");
    // N18: ensure_wal đặt busy_timeout 0 nên không chờ 5 s (trước đây ~5.500 ms).
    assert!(took < Duration::from_millis(1000), "open mất {took:?}");
    assert_eq!(header_mode(&path), "delete");
    // ... và busy_timeout của connection đã được khôi phục.
    assert_eq!(cell(&exec(conn, "PRAGMA busy_timeout")), "5000");
    assert_eq!(cell(&exec(conn, "SELECT 1")), "1");
    assert_eq!(cell(&exec(conn, "SELECT count(*) FROM t")), "1");
    ok(&call("close", json!({"connId": conn})));
    assert!(!Path::new(&wal_path(&path)).exists());

    rt.block_on(async {
        let h = holder;
        h.close().await.unwrap()
    });
    // Không còn ai giữ: lần mở sau tự thử lại và chuyển được.
    let conn = open(&path, false);
    assert_eq!(cell(&exec(conn, "PRAGMA journal_mode")), "wal");
    ok(&call("close", json!({"connId": conn})));
}

/// Đặt lại thuộc tính ghi của file khi drop để dọn được kể cả khi assert fail.
struct Restore(String);

#[allow(clippy::permissions_set_readonly_false)] // chỉ chạy trên Windows, không có quyền Unix
impl Drop for Restore {
    fn drop(&mut self) {
        if let Ok(m) = std::fs::metadata(&self.0) {
            let mut p = m.permissions();
            p.set_readonly(false);
            let _ = std::fs::set_permissions(&self.0, p);
        }
    }
}

// (f) file thuộc tính chỉ đọc: open ghi vẫn thành công, SELECT chạy, không tạo -wal.
#[test]
fn open_on_readonly_attribute_file_succeeds_without_wal() {
    let dir = TempDir::new();
    let path = dir.file("f.db");
    delete_file(&path, "CREATE TABLE t(a); INSERT INTO t VALUES (1)");
    let _restore = Restore(path.clone());
    let mut perm = std::fs::metadata(&path).unwrap().permissions();
    perm.set_readonly(true);
    std::fs::set_permissions(&path, perm).unwrap();

    let conn = open(&path, false);
    assert_eq!(cell(&exec(conn, "SELECT count(*) FROM t")), "1");
    ok(&call("close", json!({"connId": conn})));
    assert_eq!(header_mode(&path), "delete");
    assert!(!Path::new(&wal_path(&path)).exists());
}

// RG-N14-01: lỗi open cũ giữ nguyên.
#[test]
fn rg_n14_01_open_errors_unchanged() {
    let dir = TempDir::new();
    let missing = dir.file("missing.db");
    let r = call("open", json!({"driver": "sqlite", "path": missing}));
    assert_eq!(err_code(&r), "openFailed");
    assert!(!Path::new(&missing).exists());
    assert!(!Path::new(&wal_path(&missing)).exists());

    let text = dir.file("text.db");
    std::fs::write(&text, "plain text, not a database ".repeat(20)).unwrap();
    let r = call("open", json!({"driver": "sqlite", "path": text}));
    assert_eq!(err_code(&r), "notADatabase");
    assert!(!Path::new(&wal_path(&text)).exists());

    let r = call("open", json!({"driver": "sqlite"}));
    assert_eq!(err_code(&r), "invalidRequest");
    assert_eq!(r["error"]["message"], "missing path");
    let r = call("open", json!({"driver": "sqlite", "path": null}));
    assert_eq!(err_code(&r), "invalidRequest");
}

// RG-N14-02: read-only không đổi file, không tạo -wal/-shm.
#[test]
fn rg_n14_02_read_only_open_does_not_change_file() {
    let dir = TempDir::new();
    let path = dir.file("ro.db");
    delete_file(
        &path,
        &format!("CREATE TABLE t(a); INSERT INTO t {}", series(1000)),
    );
    let before = std::fs::read(&path).unwrap();

    let ro = open(&path, true);
    assert_eq!(cell(&exec(ro, "SELECT count(*) FROM t")), "1000");
    assert_eq!(cell(&exec(ro, "PRAGMA journal_mode")), "delete");
    ok(&call("close", json!({"connId": ro})));

    assert_eq!(header_mode(&path), "delete");
    assert!(!Path::new(&wal_path(&path)).exists());
    assert!(!Path::new(&shm_path(&path)).exists());
    assert_eq!(std::fs::read(&path).unwrap(), before);
}

// RG-N14-03: read-only mở được file đã WAL (do connection ghi chuyển) và đọc cursor tới hết.
#[test]
fn rg_n14_03_read_only_reads_wal_file_with_cursor() {
    let dir = TempDir::new();
    let path = dir.file("w.db");
    delete_file(
        &path,
        &format!("CREATE TABLE t(a); INSERT INTO t {}", series(25_000)),
    );
    let w = open(&path, false);
    ok(&call("close", json!({"connId": w})));
    assert_eq!(header_mode(&path), "wal");

    let ro = open(&path, true);
    let r = exec_page(ro, "SELECT a FROM t ORDER BY a", 10_000, MAX_BYTES);
    let st = &statements(&r)[0];
    let mut total = st["rows"].as_array().unwrap().len();
    let cur = st["cursorId"].as_u64().unwrap();
    loop {
        let f = fetch_page(ro, cur, 10_000, MAX_BYTES);
        total += ok(&f)["rows"].as_array().unwrap().len();
        if ok(&f)["done"] == true {
            break;
        }
    }
    assert_eq!(total, 25_000);
    ok(&call("close", json!({"connId": ro})));
}
