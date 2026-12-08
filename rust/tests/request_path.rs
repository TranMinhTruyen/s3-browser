//! Đường request 4 lớp (`s3b_call` -> `dispatch` -> `actor::run` -> `impl Driver`) chỉ qua `s3b_*`
//! với SQLite file tạm: nhiều thread đồng thời, cổng lệnh không hỗ trợ khi đang giữ cursor, đóng
//! connection rồi dùng lại.

mod common;

use common::*;
use serde_json::{Value, json};
use std::thread;

fn list_databases(conn: u64) -> Value {
    call("listDatabases", json!({"connId": conn}))
}

/// Đọc hết cursor của `st` (statement đầu tiên của `execute`), trả tổng số dòng kể cả trang đầu.
fn drain(conn: u64, st: &Value, page: u64) -> usize {
    let mut total = st["rows"].as_array().unwrap().len();
    let mut done = st["done"] == true;
    while !done {
        let r = fetch_page(conn, st["cursorId"].as_u64().unwrap(), page, MAX_BYTES);
        let res = ok(&r);
        total += res["rows"].as_array().unwrap().len();
        done = res["done"] == true;
    }
    total
}

#[test]
fn eight_threads_run_execute_and_fetch_concurrently() {
    const ROWS: u64 = 1000;
    let handles: Vec<_> = (0..8)
        .map(|i| {
            thread::spawn(move || {
                let db = Db::new();
                // Mỗi thread một connection; chạy lặp để các request đan xen giữa các thread.
                for round in 0..5 {
                    let r = exec_page(db.conn, &series(ROWS), 100, MAX_BYTES);
                    let st = &statements(&r)[0];
                    assert_eq!(st["rows"].as_array().unwrap().len(), 100, "thread {i}");
                    assert!(st["cursorId"].as_u64().is_some());
                    assert_eq!(
                        drain(db.conn, st, 100),
                        ROWS as usize,
                        "thread {i} round {round}"
                    );
                }
            })
        })
        .collect();
    for h in handles {
        h.join().expect("thread không panic");
    }
}

#[test]
fn unsupported_command_while_holding_cursor_does_not_reach_the_actor() {
    let db = Db::new();
    let r = exec_page(db.conn, &series(1000), 100, MAX_BYTES);
    let st = &statements(&r)[0];
    let cursor = st["cursorId"].as_u64().unwrap();
    assert_eq!(st["rows"].as_array().unwrap().len(), 100);
    // SQLite không hỗ trợ `listDatabases`: bị chặn trước actor.
    let r = list_databases(db.conn);
    assert_eq!(err_code(&r), "invalidRequest");
    assert_eq!(r["error"]["message"], "method not supported by driver");
    // Lệnh bị chặn không tới actor nên không bỏ cursor: trang 2 vẫn đọc được (dòng 101..200).
    let r = fetch_page(db.conn, cursor, 100, MAX_BYTES);
    let res = ok(&r);
    let rows = res["rows"].as_array().unwrap();
    assert_eq!(rows.len(), 100);
    assert_eq!(rows[0], json!(["101"]));
    assert_eq!(res["done"], false);
    // Đọc tiếp tới hết: tổng 1.000 dòng, không mất dòng nào.
    let mut total = 200;
    loop {
        let r = fetch_page(db.conn, cursor, 100, MAX_BYTES);
        let res = ok(&r);
        total += res["rows"].as_array().unwrap().len();
        if res["done"] == true {
            break;
        }
    }
    assert_eq!(total, 1000);
}

#[test]
fn supported_command_while_holding_cursor_abandons_it() {
    let db = Db::new();
    let r = exec_page(db.conn, &series(1000), 100, MAX_BYTES);
    let cursor = statements(&r)[0]["cursorId"].as_u64().unwrap();
    // Lệnh hợp lệ tới actor: cursor bị bỏ rồi lệnh chạy.
    ok(&exec(db.conn, "SELECT 1"));
    let r = fetch_page(db.conn, cursor, 100, MAX_BYTES);
    assert_eq!(err_code(&r), "cursorNotFound");
}

#[test]
fn use_after_close_is_conn_not_found() {
    let db = Db::new();
    let conn = db.open_more();
    ok(&exec(conn, "SELECT 1"));
    ok(&call("close", json!({"connId": conn})));
    let r = exec(conn, "SELECT 1");
    assert_eq!(err_code(&r), "connNotFound");
    assert_eq!(r["error"]["message"], "connection is closed");
    // Lệnh bị chặn cũng báo connection đã đóng (không phải `invalidRequest`).
    let r = list_databases(conn);
    assert_eq!(err_code(&r), "connNotFound");
    // Các connection khác không bị ảnh hưởng.
    ok(&db.exec("SELECT 1"));
}

#[test]
fn unknown_connection_is_conn_not_found() {
    let r = exec(u64::MAX - 5, "SELECT 1");
    assert_eq!(err_code(&r), "connNotFound");
}
