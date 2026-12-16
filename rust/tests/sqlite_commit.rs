//! N5: lệnh `commit` của SQLite qua `s3b_call` như Go gọi, file tạm, không cần Docker; kèm N14 (d)
//! và hồi quy RG-N5-01..02.

mod common;

use common::*;
use serde_json::{Value, json};
use sqlx::sqlite::SqliteConnectOptions;
use sqlx::{ConnectOptions, Connection};
use std::thread;
use std::time::{Duration, Instant};

fn commit_raw(conn: u64, body: Value) -> Value {
    let mut p = json!({"connId": conn, "schema": "main", "table": "t"});
    for (k, v) in body.as_object().unwrap() {
        p[k] = v.clone();
    }
    call("commit", p)
}

fn commit(conn: u64, body: Value) -> Value {
    ok(&commit_raw(conn, body)).clone()
}

/// Ô đầu của dòng đầu của câu đầu.
fn scalar(conn: u64, sql: &str) -> String {
    statements(&exec(conn, sql))[0]["rows"][0][0]
        .as_str()
        .unwrap_or("<NULL>")
        .to_owned()
}

fn all_rows(conn: u64, sql: &str) -> Value {
    statements(&exec(conn, sql))[0]["rows"].clone()
}

const BASE: &str = "CREATE TABLE t(id INTEGER PRIMARY KEY, name TEXT UNIQUE, data BLOB); \
    INSERT INTO t VALUES (1,'a',NULL),(2,'b',NULL),(3,'c',NULL),(4,'d',NULL)";

fn db_with(sql: &str) -> Db {
    let db = Db::new();
    ok(&db.exec(sql));
    db
}

// N17: bảng cột không khai báo kiểu: `original` của lưới là chuỗi nhưng giá trị trong file là số.
#[test]
fn untyped_primary_key_matches_integer_original_and_set_values_get_numeric_affinity() {
    let db = db_with("CREATE TABLE t(id PRIMARY KEY, name); INSERT INTO t VALUES (1,'a')");
    let r = commit(
        db.conn,
        json!({
            "columns": ["id", "name"],
            "updates": [{"original": ["1", "a"], "changes": {"name": "b"}}]
        }),
    );
    assert_eq!(r["applied"], 1, "{r}");
    assert!(r["failure"].is_null(), "{r}");
    assert_eq!(scalar(db.conn, "SELECT typeof(id) FROM t"), "integer");
    assert_eq!(scalar(db.conn, "SELECT name FROM t"), "b");

    // SET: số dạng chuẩn thành số, chữ và `007` giữ dạng text.
    for (value, ty, stored) in [
        ("6", "integer", "6"),
        ("abc", "text", "abc"),
        ("007", "text", "007"),
    ] {
        let r = commit(
            db.conn,
            json!({
                "columns": ["id", "name"],
                "updates": [{"original": [scalar(db.conn, "SELECT id FROM t"), scalar(db.conn, "SELECT name FROM t")], "changes": {"name": value}}]
            }),
        );
        assert_eq!(r["applied"], 1, "{value}: {r}");
        assert_eq!(scalar(db.conn, "SELECT typeof(name) FROM t"), ty, "{value}");
        assert_eq!(scalar(db.conn, "SELECT name FROM t"), stored, "{value}");
    }
}

#[test]
fn untyped_table_without_pk_deletes_rows_matched_by_grid_strings() {
    let db = db_with(
        "CREATE TABLE u(a, b); INSERT INTO u VALUES (5, 1.5); INSERT INTO u VALUES ('007', 'x')",
    );
    // `original` lấy từ chính `execute` như lưới thật.
    let rows = all_rows(db.conn, "SELECT a, b FROM u ORDER BY rowid");
    assert_eq!(rows, json!([["5", "1.5"], ["007", "x"]]));
    for row in rows.as_array().unwrap() {
        let r = commit(
            db.conn,
            json!({"table": "u", "columns": ["a", "b"], "deletes": [{"original": row}]}),
        );
        assert_eq!(r["applied"], 1, "{row}: {r}");
        assert!(r["failure"].is_null(), "{r}");
    }
    assert_eq!(scalar(db.conn, "SELECT count(*) FROM u"), "0");
}

#[test]
fn update_insert_delete_apply_in_one_transaction() {
    let db = db_with(BASE);
    let r = commit(
        db.conn,
        json!({
            "columns": ["id", "name", "data"],
            "updates": [
                {"original": ["1", "a", null], "changes": {"name": "a2"}},
                {"original": ["2", "b", null], "changes": {"data": "0x0aff"}}
            ],
            "inserts": [[null, "n", null]],
            "deletes": [{"original": ["4", "d", null]}]
        }),
    );
    assert_eq!(r["applied"], 4, "{r}");
    assert_eq!(r["total"], 4);
    assert_eq!(r["transaction"], true);
    assert!(r["failure"].is_null());
    assert_eq!(
        all_rows(db.conn, "SELECT id, name FROM t ORDER BY id"),
        json!([["1", "a2"], ["2", "b"], ["3", "c"], ["4", "n"]])
    );
    // BLOB `0x0aff` ghi đúng 2 byte, không phải chuỗi 6 ký tự.
    assert_eq!(
        scalar(db.conn, "SELECT length(data) FROM t WHERE id = 2"),
        "2"
    );
    assert_eq!(
        scalar(db.conn, "SELECT hex(data) FROM t WHERE id = 2"),
        "0AFF"
    );
}

#[test]
fn blob_insert_with_hex_writes_bytes_and_null_row_inserts_defaults() {
    let db = db_with("CREATE TABLE t(id INTEGER PRIMARY KEY, name TEXT, data BLOB)");
    let r = commit(
        db.conn,
        json!({"columns": ["id", "name", "data"], "inserts": [[null, null, "0x0aff"], [null, null, null]]}),
    );
    assert_eq!(r["applied"], 2);
    assert_eq!(
        scalar(db.conn, "SELECT length(data) FROM t WHERE id = 1"),
        "2"
    );
    // Dòng toàn NULL -> DEFAULT VALUES.
    assert_eq!(
        scalar(
            db.conn,
            "SELECT count(*) FROM t WHERE id = 2 AND name IS NULL AND data IS NULL"
        ),
        "1"
    );
}

#[test]
fn deletes_run_before_updates_before_inserts_to_free_unique_keys() {
    let db = db_with(BASE);
    // insert dùng lại tên 'a' của dòng bị xoá; update dùng tên 'b' vừa được xoá.
    let r = commit(
        db.conn,
        json!({
            "columns": ["id", "name", "data"],
            "inserts": [[null, "a", null]],
            "updates": [{"original": ["3", "c", null], "changes": {"name": "b"}}],
            "deletes": [{"original": ["1", "a", null]}, {"original": ["2", "b", null]}]
        }),
    );
    assert_eq!(r["applied"], 4, "{r}");
    assert!(r["failure"].is_null());
}

#[test]
fn unique_violation_on_third_statement_rolls_back_everything() {
    let db = db_with(BASE);
    let r = commit(
        db.conn,
        json!({
            "columns": ["id", "name", "data"],
            "deletes": [{"original": ["4", "d", null]}],
            "updates": [
                {"original": ["1", "a", null], "changes": {"name": "a2"}},
                {"original": ["2", "b", null], "changes": {"name": "c"}}
            ]
        }),
    );
    assert_eq!(r["applied"], 0, "{r}");
    assert_eq!(r["total"], 3);
    assert_eq!(r["transaction"], true);
    assert_eq!(r["failure"]["kind"], "update");
    assert_eq!(r["failure"]["key"], "id=2");
    assert!(
        r["failure"]["message"]
            .as_str()
            .unwrap()
            .to_lowercase()
            .contains("unique")
    );
    // Không có gì được ghi: dòng 4 vẫn còn, dòng 1 chưa đổi.
    assert_eq!(
        all_rows(db.conn, "SELECT id, name FROM t ORDER BY id"),
        json!([["1", "a"], ["2", "b"], ["3", "c"], ["4", "d"]])
    );
    // Connection dùng tiếp được (không kẹt transaction): ghi mới chạy.
    let again = commit(
        db.conn,
        json!({"columns": ["id", "name", "data"], "deletes": [{"original": ["4", "d", null]}]}),
    );
    assert_eq!(again["applied"], 1);
}

#[test]
fn table_without_pk_with_duplicate_rows_reports_matched_2_and_changes_nothing() {
    let db = db_with(
        "CREATE TABLE t(a TEXT, b TEXT); INSERT INTO t VALUES ('x','y'),('x','y'),('p',NULL)",
    );
    let r = commit(
        db.conn,
        json!({"columns": ["a", "b"], "deletes": [{"original": ["x", "y"]}]}),
    );
    assert_eq!(r["applied"], 0);
    assert_eq!(r["failure"]["kind"], "delete");
    assert_eq!(r["failure"]["key"], "a=x, b=y");
    assert_eq!(r["failure"]["message"], "expected 1 row, matched 2");
    assert_eq!(scalar(db.conn, "SELECT count(*) FROM t"), "3");
}

#[test]
fn table_without_pk_matches_null_with_is_null() {
    let db = db_with("CREATE TABLE t(a TEXT, b TEXT); INSERT INTO t VALUES ('p',NULL),('q','r')");
    let r = commit(
        db.conn,
        json!({"columns": ["a", "b"], "updates": [{"original": ["p", null], "changes": {"b": "z"}}]}),
    );
    assert_eq!(r["applied"], 1, "{r}");
    assert_eq!(scalar(db.conn, "SELECT b FROM t WHERE a = 'p'"), "z");
}

#[test]
fn matched_zero_when_row_changed_underneath() {
    let db = db_with(BASE);
    ok(&db.exec("UPDATE t SET name = 'other' WHERE id = 1"));
    let r = commit(
        db.conn,
        json!({"columns": ["id", "name"], "updates": [{"original": ["1", "a"], "changes": {"name": "x"}}]}),
    );
    // PK `id` có trong columns -> chỉ khớp theo id (1 dòng) nên vẫn áp dụng.
    assert_eq!(r["applied"], 1, "{r}");
    let r = commit(
        db.conn,
        json!({"columns": ["id", "name"], "deletes": [{"original": ["99", "zz"]}]}),
    );
    assert_eq!(r["failure"]["message"], "expected 1 row, matched 0");
    assert_eq!(r["applied"], 0);
}

#[test]
fn composite_primary_key_matches_both_columns() {
    let db = db_with(
        "CREATE TABLE t(a INTEGER, b INTEGER, v TEXT, PRIMARY KEY(a, b)); \
         INSERT INTO t VALUES (1,1,'x'),(1,2,'y')",
    );
    let r = commit(
        db.conn,
        json!({"columns": ["a", "b", "v"], "updates": [{"original": ["1", "2", "y"], "changes": {"v": "Y"}}]}),
    );
    assert_eq!(r["applied"], 1);
    assert_eq!(
        all_rows(db.conn, "SELECT v FROM t ORDER BY a, b"),
        json!([["x"], ["Y"]])
    );
}

#[test]
fn partial_columns_only_touch_given_columns() {
    let db = db_with(BASE);
    let r = commit(
        db.conn,
        json!({"columns": ["id", "name"], "updates": [{"original": ["3", "c"], "changes": {"name": null}}]}),
    );
    assert_eq!(r["applied"], 1);
    assert_eq!(
        scalar(
            db.conn,
            "SELECT count(*) FROM t WHERE id = 3 AND name IS NULL"
        ),
        "1"
    );
}

#[test]
fn key_is_clipped_to_50_chars_per_value_with_ellipsis() {
    let db = db_with("CREATE TABLE t(id TEXT PRIMARY KEY, v TEXT)");
    let long = "é".repeat(80);
    let r = commit(
        db.conn,
        json!({"columns": ["id", "v"], "deletes": [{"original": [long, "x"]}]}),
    );
    assert_eq!(r["failure"]["key"], format!("id={}…", "é".repeat(49)));
}

#[test]
fn key_of_whole_failure_is_at_most_200_chars() {
    let cols: Vec<String> = (0..6).map(|i| format!("c{i}")).collect();
    let ddl = format!("CREATE TABLE t({})", cols.join(" TEXT, ") + " TEXT");
    let db = db_with(&ddl);
    let row: Vec<String> = vec!["x".repeat(50); 6];
    let r = commit(
        db.conn,
        json!({"columns": cols, "deletes": [{"original": row}]}),
    );
    let key = r["failure"]["key"].as_str().unwrap();
    assert_eq!(key.chars().count(), 200);
    assert!(key.ends_with('…'));
}

#[test]
fn invalid_hex_fails_that_statement_and_rolls_back() {
    let db = db_with(BASE);
    let r = commit(
        db.conn,
        json!({
            "columns": ["id", "name", "data"],
            "deletes": [{"original": ["4", "d", null]}],
            "inserts": [[null, "n", "0xzz"]]
        }),
    );
    assert_eq!(r["applied"], 0, "{r}");
    assert_eq!(r["failure"]["kind"], "insert");
    assert_eq!(r["failure"]["key"], "name=n, data=0xzz");
    assert_eq!(r["failure"]["message"], "invalid hex value for column data");
    assert_eq!(scalar(db.conn, "SELECT count(*) FROM t"), "4");
}

#[test]
fn bad_requests_return_invalid_request_and_write_nothing() {
    let db = db_with(BASE);
    let cases = [
        json!({"columns": []}),
        json!({"columns": ["id", "nope"], "deletes": [{"original": ["1", "x"]}]}),
        json!({"columns": ["id", "name"], "deletes": [{"original": ["1"]}]}),
        json!({"columns": ["id", "name"], "inserts": [["1"]]}),
        json!({"columns": ["id", "name"], "updates": [{"original": ["1", "a"], "changes": {}}]}),
        json!({"columns": ["id", "name"], "updates": [{"original": ["1", "a"], "changes": {"data": "x"}}]}),
    ];
    for c in cases {
        let r = commit_raw(db.conn, c.clone());
        assert_eq!(err_code(&r), "invalidRequest", "{c}: {r}");
    }
    assert_eq!(scalar(db.conn, "SELECT count(*) FROM t"), "4");
}

#[test]
fn malformed_json_params_are_invalid_request() {
    let db = db_with(BASE);
    for p in [
        json!({"connId": db.conn}),
        json!({"connId": db.conn, "schema": "main", "table": "t", "columns": "id"}),
        json!({"connId": db.conn, "schema": "main", "table": "t", "columns": ["id"], "inserts": [[1]]}),
    ] {
        assert_eq!(err_code(&call("commit", p)), "invalidRequest");
    }
}

#[test]
fn unknown_table_and_connection() {
    let db = db_with(BASE);
    let r = call(
        "commit",
        json!({"connId": db.conn, "schema": "main", "table": "nope", "columns": ["id"], "deletes": [{"original": ["1"]}]}),
    );
    assert_eq!(err_code(&r), "tableNotFound");
    let r = call(
        "commit",
        json!({"connId": 987_654_321u64, "schema": "main", "table": "t", "columns": ["id"]}),
    );
    assert_eq!(err_code(&r), "connNotFound");
}

#[test]
fn empty_change_set_is_applied_zero_of_zero() {
    let db = db_with(BASE);
    let r = commit(db.conn, json!({"columns": ["id"]}));
    assert_eq!(
        (r["applied"].clone(), r["total"].clone()),
        (json!(0), json!(0))
    );
    assert_eq!(r["transaction"], true);
    assert!(r["failure"].is_null());
}

#[test]
fn identifiers_are_quoted_and_values_are_bound() {
    let db = db_with("CREATE TABLE \"we\"\"ird\"(\"i d\" INTEGER PRIMARY KEY, \"n'm\" TEXT)");
    let r = call(
        "commit",
        json!({
            "connId": db.conn, "schema": "main", "table": "we\"ird", "columns": ["i d", "n'm"],
            "inserts": [["1", "x'); DROP TABLE \"we\"\"ird\"; --"]]
        }),
    );
    assert_eq!(ok(&r)["applied"], 1, "{r}");
    assert_eq!(
        scalar(db.conn, "SELECT \"n'm\" FROM \"we\"\"ird\""),
        "x'); DROP TABLE \"we\"\"ird\"; --"
    );
}

#[test]
fn read_only_connection_is_refused_before_any_statement() {
    let dir = TempDir::new();
    let path = dir.file("ro.db");
    std::fs::File::create(&path).unwrap();
    let rw = open(&path, false);
    ok(&exec(rw, BASE));
    let ro = open(&path, true);
    let r = commit_raw(
        ro,
        json!({"columns": ["id", "name"], "deletes": [{"original": ["1", "a"]}]}),
    );
    assert_eq!(err_code(&r), "readOnly");
    // Cả khi request rỗng/không hợp lệ: readOnly đi trước mọi kiểm tra.
    assert_eq!(
        err_code(&commit_raw(ro, json!({"columns": []}))),
        "readOnly"
    );
    assert_eq!(scalar(rw, "SELECT count(*) FROM t"), "4");
    ok(&call("close", json!({"connId": ro})));
    ok(&call("close", json!({"connId": rw})));
}

#[test]
fn write_connection_is_not_read_only() {
    let db = db_with(BASE);
    let r = commit(
        db.conn,
        json!({"columns": ["id"], "deletes": [{"original": ["1"]}]}),
    );
    assert_eq!(r["applied"], 1);
}

type Rt = tokio::runtime::Runtime;

fn runtime() -> Rt {
    tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .unwrap()
}

/// Connection ngoài giữ khoá ghi (`BEGIN IMMEDIATE`) nên `BEGIN IMMEDIATE` của commit phải chờ.
fn hold_write_lock(rt: &Rt, path: &str) -> sqlx::SqliteConnection {
    rt.block_on(async {
        let mut c = SqliteConnectOptions::new()
            .filename(path)
            .connect()
            .await
            .unwrap();
        sqlx::query("BEGIN IMMEDIATE")
            .execute(&mut c)
            .await
            .unwrap();
        c
    })
}

fn release(rt: &Rt, mut holder: sqlx::SqliteConnection) {
    rt.block_on(async {
        sqlx::query("ROLLBACK").execute(&mut holder).await.unwrap();
        holder.close().await.unwrap();
    });
}

fn delete_one(conn: u64, id: u64, key: &str) -> thread::JoinHandle<Value> {
    let key = key.to_owned();
    thread::spawn(move || {
        call_with_id(
            id,
            "commit",
            json!({
                "connId": conn, "schema": "main", "table": "t", "columns": ["id", "name"],
                "deletes": [{"original": [key, "x"]}]
            }),
        )
    })
}

fn locked_db(name: &str) -> (TempDir, String, u64) {
    let dir = TempDir::new();
    let path = dir.file(name);
    std::fs::File::create(&path).unwrap();
    let conn = open(&path, false);
    ok(&exec(conn, BASE));
    (dir, path, conn)
}

fn busy_timeout(conn: u64) -> String {
    scalar(conn, "PRAGMA busy_timeout")
}

// N5b (a): huỷ khi đang chờ khoá trả `cancelled` dưới 1 s tính từ lần huỷ đầu, DB không đổi.
#[test]
fn cancel_while_waiting_for_the_write_lock_returns_cancelled_within_a_second() {
    let (_dir, path, conn) = locked_db("lock.db");
    let rt = runtime();
    let holder = hold_write_lock(&rt, &path);

    let id = next_id();
    let h = thread::spawn(move || {
        call_with_id(
            id,
            "commit",
            json!({
                "connId": conn, "schema": "main", "table": "t", "columns": ["id", "name"],
                "deletes": [{"original": ["1", "a"]}]
            }),
        )
    });
    // Để commit vào trạng thái chờ khoá rồi mới huỷ (lặp mỗi 20 ms như UI có thể gửi lại).
    thread::sleep(Duration::from_millis(300));
    let started = Instant::now();
    while !h.is_finished() {
        cancel(id);
        thread::sleep(Duration::from_millis(20));
    }
    let took = started.elapsed();
    let r = h.join().unwrap();
    assert_eq!(err_code(&r), "cancelled", "{r}");
    eprintln!("N5b(a): huỷ -> cancelled mất {took:?}");
    assert!(took < Duration::from_secs(1), "huỷ mất {took:?}");

    release(&rt, holder);
    assert_eq!(scalar(conn, "SELECT count(*) FROM t"), "4");
    assert_eq!(busy_timeout(conn), "5000");
    // Connection dùng lại được sau huỷ.
    let r = commit(
        conn,
        json!({"columns": ["id"], "deletes": [{"original": ["1"]}]}),
    );
    assert_eq!(r["applied"], 1, "{r}");
    ok(&call("close", json!({"connId": conn})));
}

// N5b (b), RG-N5b-01: khoá nhả sau 1 s, không huỷ -> applied 1; (d) busy_timeout khôi phục;
// RG-N5b-02: execute sau commit vẫn chờ khoá (không báo locked ngay).
#[test]
fn lock_released_after_one_second_commit_applies_and_execute_still_waits() {
    let (_dir, path, conn) = locked_db("release.db");
    let rt = runtime();
    let holder = hold_write_lock(&rt, &path);
    let started = Instant::now();
    let h = delete_one(conn, next_id(), "1");
    thread::sleep(Duration::from_secs(1));
    release(&rt, holder);
    let r = ok(&h.join().unwrap()).clone();
    let took = started.elapsed();
    eprintln!("N5b(b): khoá nhả sau 1 s, commit xong sau {took:?}");
    assert_eq!(r["applied"], 1, "{r}");
    assert!(took >= Duration::from_millis(900), "{took:?}");
    assert_eq!(scalar(conn, "SELECT count(*) FROM t"), "3");
    assert_eq!(busy_timeout(conn), "5000");

    // RG-N5b-02: execute chờ khoá 1 s rồi ghi được.
    let holder = hold_write_lock(&rt, &path);
    let started = Instant::now();
    let h = thread::spawn(move || exec(conn, "UPDATE t SET name = 'x' WHERE id = 2"));
    thread::sleep(Duration::from_secs(1));
    release(&rt, holder);
    let r = h.join().unwrap();
    let st = &statements(&r)[0];
    assert_eq!(st["rowsAffected"], 1, "{r}");
    assert!(started.elapsed() >= Duration::from_millis(900));
    assert_eq!(scalar(conn, "SELECT name FROM t WHERE id = 2"), "x");
    ok(&call("close", json!({"connId": conn})));
}

// N5b (c), RG-N5b-01/02: giữ 6 s -> sqlError "locked" sau ~5 s, DB không đổi, busy_timeout 5000,
// execute sau đó vẫn chờ khoá.
#[test]
fn lock_held_six_seconds_commit_fails_locked_after_about_five() {
    let (_dir, path, conn) = locked_db("held.db");
    let rt = runtime();
    let holder = hold_write_lock(&rt, &path);
    let started = Instant::now();
    let h = delete_one(conn, next_id(), "1");
    let r = h.join().unwrap();
    let took = started.elapsed();
    eprintln!("N5b(c): hết hạn chờ khoá sau {took:?}");
    assert_eq!(err_code(&r), "sqlError", "{r}");
    assert!(r.to_string().to_lowercase().contains("locked"), "{r}");
    assert!(
        took >= Duration::from_millis(4500) && took <= Duration::from_millis(6500),
        "{took:?}"
    );
    thread::sleep(
        Duration::from_secs(1).saturating_sub(took.saturating_sub(Duration::from_secs(5))),
    );
    release(&rt, holder);
    assert_eq!(scalar(conn, "SELECT count(*) FROM t"), "4");
    assert_eq!(busy_timeout(conn), "5000");

    // RG-N5b-02 sau nhánh hết hạn.
    let holder = hold_write_lock(&rt, &path);
    let h = thread::spawn(move || exec(conn, "UPDATE t SET name = 'x' WHERE id = 2"));
    thread::sleep(Duration::from_secs(1));
    release(&rt, holder);
    let r = h.join().unwrap();
    assert_eq!(statements(&r)[0]["rowsAffected"], 1, "{r}");
    ok(&call("close", json!({"connId": conn})));
}

// N14 (d): tab A giữ cursor 25.000 dòng, tab B commit 1 update theo PK không bị chặn, A giữ snapshot.
#[test]
fn n14_d_commit_is_not_blocked_by_open_cursor() {
    let dir = TempDir::new();
    let path = dir.file("d.db");
    std::fs::File::create(&path).unwrap();
    let a = open(&path, false);
    ok(&exec(
        a,
        "CREATE TABLE t(id INTEGER PRIMARY KEY, name TEXT); \
         INSERT INTO t WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM c WHERE x<25000) \
         SELECT x, 'item-'||x FROM c",
    ));
    let r = exec_page(a, "SELECT id, name FROM t ORDER BY id", 10_000, MAX_BYTES);
    let cur = statements(&r)[0]["cursorId"].as_u64().expect("cursorId");

    let b = open(&path, false);
    let t0 = Instant::now();
    let r = commit(
        b,
        json!({"columns": ["id", "name"], "updates": [{"original": ["15000", "item-15000"], "changes": {"name": "changed"}}]}),
    );
    let took = t0.elapsed();
    assert_eq!(r["applied"], 1, "{r}");
    assert!(took < Duration::from_millis(1000), "commit mất {took:?}");

    let f = fetch_page(a, cur, 10_000, MAX_BYTES);
    let row = ok(&f)["rows"]
        .as_array()
        .unwrap()
        .iter()
        .find(|r| r[0] == "15000")
        .cloned()
        .unwrap();
    assert_eq!(row[1], "item-15000");
    assert_eq!(scalar(a, "SELECT name FROM t WHERE id = 15000"), "changed");
    ok(&call("close", json!({"connId": a})));
    ok(&call("close", json!({"connId": b})));
}

// RG-N5-01: method cũ vẫn route đúng, method lạ vẫn `invalidRequest`.
#[test]
fn rg_n5_01_old_methods_still_route_and_unknown_method_is_rejected() {
    let db = db_with(BASE);
    let r = call("noSuchMethod", json!({"connId": db.conn}));
    assert_eq!(err_code(&r), "invalidRequest");
    assert!(
        r["error"]["message"]
            .as_str()
            .unwrap()
            .contains("unknown method"),
        "{r}"
    );
    assert_eq!(scalar(db.conn, "SELECT count(*) FROM t"), "4");
    let r = call(
        "tableRows",
        json!({"connId": db.conn, "schema": "main", "table": "t", "pageSize": 10, "maxPageBytes": MAX_BYTES}),
    );
    assert_eq!(ok(&r)["rows"].as_array().unwrap().len(), 4);
    let r = call(
        "tableInfo",
        json!({"connId": db.conn, "schema": "main", "table": "t"}),
    );
    assert_eq!(ok(&r)["columns"].as_array().unwrap().len(), 3);
}

// RG-N5-02: commit làm cursor cũ của connection biến mất; tableRows mới vẫn chạy.
#[test]
fn rg_n5_02_table_rows_commit_fetch_on_same_connection() {
    let db = Db::new();
    ok(&db.exec(
        "CREATE TABLE t(id INTEGER PRIMARY KEY, name TEXT); \
         INSERT INTO t WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM c WHERE x<25000) \
         SELECT x, 'item-'||x FROM c",
    ));
    let tr = |page: u64| {
        call(
            "tableRows",
            json!({"connId": db.conn, "schema": "main", "table": "t", "pageSize": page, "maxPageBytes": MAX_BYTES}),
        )
    };
    let r = tr(1000);
    let cur = ok(&r)["cursorId"].as_u64().expect("cursorId");
    let c = commit(
        db.conn,
        json!({"columns": ["id", "name"], "updates": [{"original": ["1", "item-1"], "changes": {"name": "x"}}]}),
    );
    assert_eq!(c["applied"], 1);
    assert_eq!(err_code(&fetch(db.conn, cur)), "cursorNotFound");
    let r = tr(1000);
    assert_eq!(ok(&r)["rows"][0][1], "x");
    assert!(ok(&r)["cursorId"].as_u64().is_some());
}
