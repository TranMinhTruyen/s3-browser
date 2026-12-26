//! N14-L1 hồi quy: `Session::close` phải để SQLite checkpoint và xoá `-wal` sau mọi kiểu ghi, kể cả
//! khi `dispatch::close` đã `sqlite3_interrupt` (cờ treo). Kiểm qua `s3b_call`, file tạm, không Docker.
//! Dữ liệu được kiểm trên BẢN COPY chỉ gồm file `.db` (không `-wal`): thiếu checkpoint thì copy mất dữ liệu.

mod common;

use common::*;
use serde_json::json;
use std::path::Path;
use std::sync::mpsc;
use std::thread;
use std::time::{Duration, Instant};

fn wal_path(p: &str) -> String {
    format!("{p}-wal")
}

fn gone_within(p: &str, secs: u64) -> bool {
    let end = Instant::now() + Duration::from_secs(secs);
    while Path::new(p).exists() {
        if Instant::now() > end {
            return false;
        }
        thread::sleep(Duration::from_millis(20));
    }
    true
}

fn close(conn: u64) {
    ok(&call("close", json!({"connId": conn})));
}

/// Sau close: `-wal` mất và bản copy chỉ có `.db` trả `expected` cho `query` (ô đầu tiên).
fn assert_checkpointed(dir: &TempDir, path: &str, query: &str, expected: &str) {
    assert!(
        gone_within(&wal_path(path), 2),
        "-wal còn sau close, size {:?}",
        std::fs::metadata(wal_path(path)).map(|m| m.len())
    );
    let copy = dir.file("copy.db");
    std::fs::copy(path, &copy).unwrap();
    let c = open(&copy, true);
    let r = exec(c, query);
    assert_eq!(statements(&r)[0]["rows"][0][0].as_str().unwrap(), expected);
    close(c);
}

#[test]
fn close_after_begin_commit_removes_wal_and_keeps_data() {
    let db = Db::new();
    let (dir, path) = (&db.dir, db.path.clone());
    ok(&db.exec("CREATE TABLE t(a)"));
    ok(&db.exec("BEGIN; INSERT INTO t VALUES (1); INSERT INTO t VALUES (2); COMMIT"));
    close(db.conn);
    assert_checkpointed(dir, &path, "SELECT count(*) FROM t", "2");
    // Db::drop đóng lại conn đã đóng: trả lỗi, bị bỏ qua.
}

#[test]
fn close_after_ddl_only_removes_wal() {
    let db = Db::new();
    ok(&db.exec("CREATE TABLE t(a); CREATE INDEX i ON t(a)"));
    close(db.conn);
    assert_checkpointed(
        &db.dir,
        &db.path,
        "SELECT count(*) FROM sqlite_master WHERE name IN ('t','i')",
        "2",
    );
}

#[test]
fn close_after_pragma_write_removes_wal() {
    let db = Db::new();
    ok(&db.exec("PRAGMA user_version = 7"));
    close(db.conn);
    assert_checkpointed(&db.dir, &db.path, "PRAGMA user_version", "7");
}

#[test]
fn close_with_uncommitted_transaction_rolls_back_and_removes_wal() {
    let db = Db::new();
    ok(&db.exec("CREATE TABLE t(a); INSERT INTO t VALUES (1)"));
    // Giao dịch mở dở ở connection (câu `execute` sau chạy trên cùng connection).
    ok(&db.exec("BEGIN"));
    ok(&db.exec("INSERT INTO t VALUES (2)"));
    close(db.conn);
    assert_checkpointed(&db.dir, &db.path, "SELECT count(*) FROM t", "1");
}

#[test]
fn close_with_open_cursor_after_write_removes_wal() {
    let db = Db::new();
    ok(&db.exec(&format!(
        "CREATE TABLE t(a); INSERT INTO t {}",
        series(5000)
    )));
    let r = exec_page(db.conn, "SELECT a FROM t ORDER BY a", 100, MAX_BYTES);
    assert!(statements(&r)[0]["cursorId"].as_u64().is_some());
    close(db.conn);
    assert_checkpointed(&db.dir, &db.path, "SELECT count(*) FROM t", "5000");
}

#[test]
fn close_read_only_connection_succeeds_and_then_id_is_gone() {
    let db = Db::new();
    ok(&db.exec("CREATE TABLE t(a); INSERT INTO t VALUES (1)"));
    let ro = open(&db.path, true);
    assert_eq!(
        statements(&exec(ro, "SELECT count(*) FROM t"))[0]["rows"][0][0],
        "1"
    );
    // Close thành công (ok() panic nếu lỗi) và id không còn dùng được.
    close(ro);
    assert_eq!(err_code(&exec(ro, "SELECT 1")), "connNotFound");
    // Connection ghi vẫn dùng được sau khi đóng connection read-only.
    assert_eq!(
        statements(&db.exec("SELECT count(*) FROM t"))[0]["rows"][0][0],
        "1"
    );
}

#[test]
fn close_read_only_on_wal_file_succeeds_and_data_intact() {
    let dir = TempDir::new();
    let path = dir.file("ro.db");
    {
        let w = open_new(&path);
        ok(&exec(w, "CREATE TABLE t(a); INSERT INTO t VALUES (1)"));
        close(w);
    }
    assert!(gone_within(&wal_path(&path), 2));
    let ro = open(&path, true);
    assert_eq!(
        statements(&exec(ro, "SELECT count(*) FROM t"))[0]["rows"][0][0],
        "1"
    );
    // Read-only không checkpoint được nên không đòi -wal/-shm mất; chỉ cần đóng sạch và mở lại được.
    close(ro);
    let again = open(&path, false);
    close(again);
}

/// Tạo file DB rỗng rồi mở ghi.
fn open_new(path: &str) -> u64 {
    std::fs::File::create(path).unwrap();
    open(path, false)
}

#[test]
fn close_after_cancel_mid_statement_still_closes_and_checkpoints() {
    let db = Db::new();
    ok(&db.exec("CREATE TABLE t(a); INSERT INTO t VALUES (1)"));
    let (conn, id) = (db.conn, next_id());
    let (tx, rx) = mpsc::channel();
    let h = thread::spawn(move || {
        let r = call_with_id(
            id,
            "execute",
            json!({"connId": conn, "sql": INFINITE, "pageSize": 100, "maxPageBytes": MAX_BYTES}),
        );
        let _ = tx.send(());
        r
    });
    while rx.recv_timeout(Duration::from_millis(20)).is_err() {
        cancel(id);
    }
    let r = h.join().unwrap();
    assert_eq!(ok(&r)["statements"][0]["error"]["code"], "cancelled", "{r}");
    // Cờ interrupt có thể còn treo; close vẫn phải đóng sạch và dọn -wal.
    close(db.conn);
    assert_checkpointed(&db.dir, &db.path, "SELECT count(*) FROM t", "1");
}

#[test]
fn close_twice_is_idempotent() {
    let db = Db::new();
    ok(&db.exec("CREATE TABLE t(a)"));
    close(db.conn);
    close(db.conn);
}

// ---------- đóng khi còn cursor của câu ghi có trả dòng (N7 b9) ----------

const WRITE_ROWS: u64 = 200_000;

/// DB có bảng `t` rỗng và cursor còn mở của `INSERT ... RETURNING` (`WRITE_ROWS` dòng, mới đọc 1).
fn db_with_write_cursor() -> (Db, u64) {
    let db = Db::new();
    ok(&db.exec("CREATE TABLE t(a)"));
    let insert = format!("INSERT INTO t {} RETURNING a", series(WRITE_ROWS));
    let r = exec_page(db.conn, &insert, 1, MAX_BYTES);
    let cur = statements(&r)[0]["cursorId"].as_u64().unwrap();
    (db, cur)
}

#[test]
fn close_with_idle_insert_returning_cursor_keeps_all_rows() {
    let (db, _) = db_with_write_cursor();
    close(db.conn);
    assert_checkpointed(&db.dir, &db.path, "SELECT count(*) FROM t", "200000");
}

#[test]
fn close_while_fetching_insert_returning_keeps_all_rows() {
    let (db, cur) = db_with_write_cursor();
    let conn = db.conn;
    let (tx, rx) = mpsc::channel();
    let fetching = thread::spawn(move || {
        tx.send(()).unwrap();
        call(
            "fetch",
            json!({"connId": conn, "cursorId": cur,
                   "pageSize": 4_000_000_000u64, "maxPageBytes": 4_000_000_000u64}),
        )
    });
    rx.recv().unwrap();
    // Không có tín hiệu "đang đọc" để chờ; đọc 200.000 dòng lâu hơn khoảng này nhiều.
    thread::sleep(Duration::from_millis(10));

    close(db.conn);

    let r = fetching.join().unwrap();
    assert_checkpointed(&db.dir, &db.path, "SELECT count(*) FROM t", "200000");
    let page = ok(&r);
    assert_eq!(page["done"], true);
    assert_eq!(
        page["rows"].as_array().unwrap().len() as u64,
        WRITE_ROWS - 1
    );
}
