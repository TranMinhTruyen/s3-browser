//! Hồi quy tab Data của SQLite (`tableRows` + `fetch`): cursor không giữ read transaction giữa hai
//! trang, và các hành vi cũ (cột, thứ tự, `done`, lỗi, huỷ), kiểm qua `s3b_call` như Go gọi.

mod common;

use common::*;
use serde_json::{Value, json};
use std::sync::mpsc;
use std::thread;
use std::time::{Duration, Instant};

const ROWS: u64 = 25_000;
const PAGE_SIZE: u64 = 10_000;
const BIG: u64 = 1 << 30;

/// DB tạm có bảng `t(id INTEGER PRIMARY KEY, v TEXT)` với `n` dòng.
fn db_with_rows(n: u64) -> Db {
    let db = Db::new();
    ok(&db.exec(&format!(
        "CREATE TABLE t(id INTEGER PRIMARY KEY, v TEXT); \
         INSERT INTO t SELECT x, 'v'||x FROM ({})",
        series(n)
    )));
    db
}

fn table_rows(conn: u64, table: &str, page: u64) -> Value {
    call(
        "tableRows",
        json!({"connId": conn, "schema": "main", "table": table, "pageSize": page, "maxPageBytes": BIG}),
    )
}

#[test]
fn table_rows_then_fetch_returns_all_rows_in_order() {
    // RG-N1-01
    let db = db_with_rows(ROWS);
    let r = table_rows(db.conn, "t", PAGE_SIZE);
    let first = ok(&r);
    let names: Vec<&str> = first["columns"]
        .as_array()
        .unwrap()
        .iter()
        .map(|c| c["name"].as_str().unwrap())
        .collect();
    assert_eq!(names, ["id", "v"]);
    assert_eq!(first["columns"][0]["type"], "INTEGER");
    assert_eq!(first["columns"][1]["type"], "TEXT");
    assert_eq!(first["done"], false);
    let cur = first["cursorId"].as_u64().unwrap();
    let mut all: Vec<Value> = first["rows"].as_array().unwrap().clone();
    assert_eq!(all.len() as u64, PAGE_SIZE);

    let f = fetch_page(db.conn, cur, PAGE_SIZE, BIG);
    assert_eq!(ok(&f)["rows"].as_array().unwrap().len() as u64, PAGE_SIZE);
    assert_eq!(ok(&f)["done"], false);
    all.extend(ok(&f)["rows"].as_array().unwrap().clone());
    let f = fetch_page(db.conn, cur, PAGE_SIZE, BIG);
    assert_eq!(
        ok(&f)["rows"].as_array().unwrap().len() as u64,
        ROWS - 2 * PAGE_SIZE
    );
    assert_eq!(ok(&f)["done"], true);
    all.extend(ok(&f)["rows"].as_array().unwrap().clone());

    assert_eq!(all.len() as u64, ROWS);
    for (i, row) in all.iter().enumerate() {
        let id = (i + 1).to_string();
        assert_eq!(row, &json!([id, format!("v{id}")]), "dòng {i}");
    }
    assert_eq!(err_code(&fetch(db.conn, cur)), "cursorNotFound");
}

#[test]
fn table_rows_exact_multiple_of_page_is_done_without_empty_page() {
    let db = db_with_rows(200);
    let r = table_rows(db.conn, "t", 100);
    let cur = ok(&r)["cursorId"].as_u64().unwrap();
    assert_eq!(ok(&r)["done"], false);
    let f = fetch_page(db.conn, cur, 100, BIG);
    assert_eq!(ok(&f)["rows"].as_array().unwrap().len(), 100);
    assert_eq!(ok(&f)["done"], true);
}

#[test]
fn table_rows_small_table_is_done_in_first_page() {
    let db = db_with_rows(3);
    let r = table_rows(db.conn, "t", 100);
    assert_eq!(ok(&r)["done"], true);
    assert_eq!(ok(&r)["rows"].as_array().unwrap().len(), 3);
    let empty = Db::new();
    ok(&empty.exec("CREATE TABLE e(a)"));
    let r = table_rows(empty.conn, "e", 100);
    assert_eq!(ok(&r)["done"], true);
    assert_eq!(ok(&r)["rows"].as_array().unwrap().len(), 0);
}

#[test]
fn table_rows_missing_table_is_table_not_found() {
    // RG-N1-02
    let db = Db::new();
    assert_eq!(err_code(&table_rows(db.conn, "x", 100)), "tableNotFound");
}

#[test]
fn second_connection_can_write_while_table_cursor_is_open() {
    let db = db_with_rows(ROWS);
    let r = table_rows(db.conn, "t", PAGE_SIZE);
    let cur = ok(&r)["cursorId"].as_u64().unwrap();

    let other = db.open_more();
    let t = Instant::now();
    ok(&exec(other, "INSERT INTO t VALUES (100000, 'new')"));
    assert!(
        t.elapsed() < Duration::from_secs(1),
        "INSERT bị chặn {:?} bởi cursor tab Data",
        t.elapsed()
    );

    // Cursor vẫn đọc tiếp được tới hết (dòng mới ở cuối bảng nên có thể xuất hiện).
    let mut n = PAGE_SIZE;
    loop {
        let f = fetch_page(db.conn, cur, PAGE_SIZE, BIG);
        n += ok(&f)["rows"].as_array().unwrap().len() as u64;
        if ok(&f)["done"] == true {
            break;
        }
    }
    assert!(n == ROWS || n == ROWS + 1, "n = {n}");
    call("close", json!({"connId": other}));
}

#[test]
fn rows_deleted_by_other_connection_between_pages_do_not_error() {
    let db = db_with_rows(ROWS);
    let r = table_rows(db.conn, "t", PAGE_SIZE);
    let cur = ok(&r)["cursorId"].as_u64().unwrap();
    let other = db.open_more();
    ok(&exec(
        other,
        "DELETE FROM t WHERE id > 12000 AND id <= 14000",
    ));
    let f = fetch_page(db.conn, cur, PAGE_SIZE, BIG);
    assert!(ok(&f).get("rows").is_some(), "{f}");
    let f = fetch_page(db.conn, cur, PAGE_SIZE, BIG);
    assert_eq!(ok(&f)["done"], true);
    call("close", json!({"connId": other}));
}

#[test]
fn fetch_with_wrong_cursor_id_after_table_rows() {
    // RG-N1-03
    let db = db_with_rows(500);
    let r = table_rows(db.conn, "t", 100);
    let cur = ok(&r)["cursorId"].as_u64().unwrap();
    for bad in [0, cur + 1, u64::MAX] {
        assert_eq!(err_code(&fetch(db.conn, bad)), "cursorNotFound");
    }
    assert_eq!(
        ok(&fetch_page(db.conn, cur, 100, BIG))["rows"][0],
        json!(["101", "v101"])
    );
}

#[test]
fn cancel_during_table_fetch_is_cancelled_and_drops_cursor() {
    // RG-N1-03
    // View vô hạn: fetch không thể xong trước khi huỷ, nên kết quả bắt buộc là `cancelled`.
    // Lặp để bắt cả race huỷ rơi đúng lúc prepare của `PagedTable::next_page` (phải là `cancelled`, không `sqlError`).
    let db = Db::new();
    ok(&db.exec(
        "CREATE VIEW inf AS WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM c) SELECT x FROM c",
    ));
    for round in 0..20 {
        let r = table_rows(db.conn, "inf", 10);
        assert_eq!(ok(&r)["done"], false, "vòng {round}");
        let cur = ok(&r)["cursorId"].as_u64().unwrap();
        let (conn, id) = (db.conn, next_id());
        let (tx, rx) = mpsc::channel();
        let h = thread::spawn(move || {
            let r = call_with_id(
                id,
                "fetch",
                json!({"connId": conn, "cursorId": cur, "pageSize": 4_000_000_000u64, "maxPageBytes": 4_000_000_000u64}),
            );
            let _ = tx.send(());
            r
        });
        // Vòng chẵn huỷ ngay (dồn vào cửa sổ prepare), vòng lẻ chờ 1 ms rồi huỷ lặp lại.
        if round % 2 == 1 {
            thread::sleep(Duration::from_millis(1));
        }
        while rx.recv_timeout(Duration::from_millis(1)).is_err() {
            cancel(id);
        }
        let r = h.join().unwrap();
        assert_eq!(err_code(&r), "cancelled", "vòng {round}: {r}");
        assert_eq!(
            err_code(&fetch(db.conn, cur)),
            "cursorNotFound",
            "vòng {round}"
        );
    }
    assert_eq!(
        ok(&db.exec("SELECT 8"))["statements"][0]["rows"][0],
        json!(["8"])
    );
}

#[test]
fn execute_cursor_still_holds_and_pages() {
    // RG-N1-04 (tab SQL không đổi): bản đầy đủ ở sqlite_cursor.rs; đây kiểm nhanh
    let db = db_with_rows(ROWS);
    let r = db.exec("SELECT * FROM t");
    let st = &statements(&r)[0];
    let cur = st["cursorId"].as_u64().unwrap();
    assert_eq!(st["rows"].as_array().unwrap().len() as u64, PAGE);
    assert_eq!(
        ok(&fetch(db.conn, cur))["rows"][0],
        json!([(PAGE + 1).to_string(), format!("v{}", PAGE + 1)])
    );
}

#[test]
fn error_sql_ascii_is_reported_as_before() {
    // RG-N1-05
    let db = Db::new();
    let r = db.exec("SELEC 1; SELECT 2");
    let msg = r.to_string();
    assert!(msg.contains("SELEC 1;"), "{msg}");
    assert!(!msg.contains("SELECT 2"), "{msg}");
}
