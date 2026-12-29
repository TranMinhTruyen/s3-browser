//! N1 (SP-23/db_objects): `tableStats` và `countRows` của SQLite, lỗi chung của dispatch, RG-N1-01.

mod common;

use common::*;
use serde_json::{Value, json};

const SERIES_1234: &str =
    "WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM c WHERE x<1234)";

fn stats(db: &Db) -> Vec<Value> {
    tables_of(&table_stats(db.conn, None))
}

#[test]
fn rg_n1_01_sqlite_old_read_commands_are_unchanged() {
    let db = Db::new();
    run_ok(db.conn, "CREATE TABLE t(id INTEGER PRIMARY KEY, name TEXT)");
    run_ok(db.conn, "INSERT INTO t VALUES (1,'a'),(2,'b')");
    assert_old_read_commands(db.conn, "main", "t");
}

#[test]
fn table_stats_of_an_empty_database_is_an_empty_list() {
    let db = Db::new();
    assert_eq!(stats(&db), Vec::<Value>::new());
}

#[test]
fn table_stats_has_null_rows_before_analyze_and_the_row_count_after() {
    let db = Db::new();
    run_ok(db.conn, "CREATE TABLE idx(a INTEGER, b TEXT)");
    run_ok(db.conn, "CREATE INDEX idx_a ON idx(a)");
    run_ok(db.conn, "CREATE INDEX idx_b ON idx(b) WHERE a <= 10");
    run_ok(db.conn, "CREATE TABLE plain(a)");
    run_ok(db.conn, "CREATE TABLE \"đơn hàng 注文\"(a)");
    run_ok(
        db.conn,
        &format!("{SERIES_1234} INSERT INTO idx SELECT x, 'b' || x FROM c"),
    );
    run_ok(db.conn, "INSERT INTO plain VALUES (1),(2),(3)");

    let before = stats(&db);
    assert_eq!(table_names(&before), ["idx", "plain", "đơn hàng 注文"]);
    for t in &before {
        assert_eq!(t["schema"], "main", "{t}");
        for field in ["rows", "bytes", "comment"] {
            assert!(
                stat_of(&before, t["name"].as_str().unwrap())[field].is_null(),
                "{t}"
            );
        }
    }

    run_ok(db.conn, "ANALYZE");
    let after = stats(&db);
    // `sqlite_stat1` không được lọt vào danh sách.
    assert_eq!(table_names(&after), ["idx", "plain", "đơn hàng 注文"]);
    assert_eq!(
        stat_of(&after, "idx")["rows"],
        1234,
        "index từng phần không được làm lệch số dòng"
    );
    assert_eq!(stat_of(&after, "plain")["rows"], 3);
    // Bảng rỗng không có dòng trong `sqlite_stat1`.
    assert!(stat_of(&after, "đơn hàng 注文")["rows"].is_null());
}

#[test]
fn table_stats_lists_the_same_tables_as_schema_metadata_without_views_or_system_tables() {
    let db = Db::new();
    run_ok(
        db.conn,
        "CREATE TABLE seq(id INTEGER PRIMARY KEY AUTOINCREMENT, v TEXT)",
    );
    run_ok(db.conn, "INSERT INTO seq(v) VALUES ('x')");
    run_ok(db.conn, "CREATE VIEW seq_view AS SELECT * FROM seq");
    run_ok(db.conn, "CREATE VIRTUAL TABLE docs USING fts5(body)");
    let meta = call("schemaMetadata", json!({"connId": db.conn}));
    let mut want: Vec<String> = ok(&meta)["schemas"][0]["tables"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|t| t["view"] == false)
        .map(|t| t["name"].as_str().unwrap().to_owned())
        .collect();
    want.sort();
    let mut got = table_names(&stats(&db));
    got.sort();
    assert_eq!(got, want);
}

#[test]
fn table_stats_accepts_the_main_schema_and_a_read_only_connection() {
    let db = Db::new();
    run_ok(db.conn, "CREATE TABLE t(a)");
    run_ok(db.conn, "INSERT INTO t VALUES (1)");
    let ro = open(&db.path, true);
    assert_eq!(
        table_names(&tables_of(&table_stats(ro, Some("main")))),
        ["t"]
    );
    assert_eq!(count_of(&count_rows(ro, "main", "t")), 1);
    call("close", json!({"connId": ro}));
}

#[test]
fn table_stats_of_a_schema_other_than_main_is_empty() {
    let db = Db::new();
    run_ok(db.conn, "CREATE TABLE t(a)");
    run_ok(db.conn, "CREATE TEMP TABLE tmp(a)");
    for schema in ["temp", "nope", ""] {
        let got = tables_of(&table_stats(db.conn, Some(schema)));
        assert_eq!(got, Vec::<Value>::new(), "{schema}");
    }
    assert_eq!(table_names(&stats(&db)), ["t"]);
}

#[test]
fn count_rows_counts_zero_and_many_rows() {
    let db = Db::new();
    run_ok(db.conn, "CREATE TABLE empty_t(a)");
    run_ok(db.conn, "CREATE TABLE big(a)");
    run_ok(
        db.conn,
        &format!("{SERIES_1234} INSERT INTO big SELECT x FROM c"),
    );
    let r = count_rows(db.conn, "main", "empty_t");
    assert_eq!(count_of(&r), 0);
    assert_eq!(count_of(&count_rows(db.conn, "main", "big")), 1234);
}

#[test]
fn count_rows_quotes_names_with_spaces_quotes_and_unicode() {
    let db = Db::new();
    for name in [
        "my table",
        "a\"b",
        "a'b",
        "a]b`c",
        "đơn hàng",
        "x\"; DROP TABLE keep; --",
    ] {
        let q = name.replace('"', "\"\"");
        run_ok(db.conn, &format!("CREATE TABLE \"{q}\"(a)"));
        run_ok(db.conn, &format!("INSERT INTO \"{q}\" VALUES (1),(2)"));
        assert_eq!(count_of(&count_rows(db.conn, "main", name)), 2, "{name}");
    }
}

#[test]
fn count_rows_of_a_missing_table_is_table_not_found_and_runs_no_injected_sql() {
    let db = Db::new();
    run_ok(db.conn, "CREATE TABLE keep(a)");
    for name in ["nope", "", "keep\"; DROP TABLE keep; --"] {
        let r = count_rows(db.conn, "main", name);
        assert_eq!(err_code(&r), "tableNotFound", "{name}: {r}");
    }
    assert_eq!(count_of(&count_rows(db.conn, "main", "keep")), 0);
}

#[test]
fn new_commands_report_unknown_and_closed_connections() {
    let db = Db::new();
    let extra = db.open_more();
    ok(&call("close", json!({"connId": extra})));
    for conn in [extra, 999_999_999] {
        assert_eq!(err_code(&table_stats(conn, None)), "connNotFound");
        assert_eq!(err_code(&count_rows(conn, "main", "t")), "connNotFound");
    }
}

#[test]
fn new_commands_reject_missing_params_naming_the_field_and_mistyped_params() {
    let db = Db::new();
    let c = db.conn;
    let cases = [
        ("tableStats", json!({}), "connId"),
        // Sai kiểu: chỉ nêu loại lỗi, không chép thông báo serde (có thể lộ giá trị).
        ("tableStats", json!({"connId": c, "schema": 5}), "(Data)"),
        ("countRows", json!({"connId": c, "schema": "main"}), "table"),
        ("countRows", json!({"connId": c, "table": "t"}), "schema"),
        (
            "countRows",
            json!({"connId": c, "schema": "main", "table": 5}),
            "(Data)",
        ),
    ];
    for (method, params, needle) in cases {
        let r = call(method, params);
        assert_eq!(err_code(&r), "invalidRequest", "{method}: {r}");
        let message = r["error"]["message"].as_str().unwrap();
        assert!(message.contains(needle), "{method}: {message}");
    }
    // Thiếu `schema` của `tableStats` là "mọi schema", không phải lỗi.
    ok(&call("tableStats", json!({"connId": c})));
}

#[test]
fn new_commands_abandon_a_held_cursor_and_keep_the_connection_usable() {
    let db = Db::new();
    run_ok(db.conn, "CREATE TABLE t(a)");
    run_ok(db.conn, "INSERT INTO t VALUES (1),(2),(3)");
    for count in [false, true] {
        let r = exec_page(db.conn, "SELECT a FROM t", 1, MAX_BYTES);
        let cursor = statements(&r)[0]["cursorId"].as_u64().unwrap();
        if count {
            assert_eq!(count_of(&count_rows(db.conn, "main", "t")), 3);
        } else {
            assert_eq!(table_names(&stats(&db)), ["t"]);
        }
        let f = call(
            "fetch",
            json!({"connId": db.conn, "cursorId": cursor, "pageSize": 1, "maxPageBytes": MAX_BYTES}),
        );
        assert_eq!(err_code(&f), "cursorNotFound", "{f}");
        run_ok(db.conn, "SELECT 1");
    }
}

#[test]
fn cancel_while_waiting_for_a_lock_returns_cancelled_in_and_outside_a_transaction() {
    let db = Db::new();
    run_ok(db.conn, "PRAGMA journal_mode=DELETE");
    run_ok(db.conn, "CREATE TABLE t(a)");
    run_ok(db.conn, "INSERT INTO t VALUES (1)");
    // Mở đọc-ghi theo đường dẫn thường sẽ chuyển file về WAL (khoá EXCLUSIVE không chặn đọc);
    // đường dẫn `\\?\` được coi như UNC nên giữ nguyên journal mode.
    let holder = open(&format!(r"\\?\{}", db.path), false);
    let mode = run_ok(holder, "PRAGMA journal_mode");
    assert_eq!(statements(&mode)[0]["rows"][0][0], "delete", "{mode}");
    for in_tx in [false, true] {
        for (method, params) in [
            (
                "countRows",
                json!({"connId": db.conn, "schema": "main", "table": "t"}),
            ),
            ("tableStats", json!({"connId": db.conn, "schema": null})),
        ] {
            if in_tx {
                run_ok(db.conn, "BEGIN");
            }
            run_ok(holder, "BEGIN EXCLUSIVE");
            let id = next_id();
            let t = call_in_thread(id, method, params);
            while !t.is_finished() {
                cancel(id);
                std::thread::sleep(std::time::Duration::from_millis(5));
            }
            let r = t.join().unwrap();
            assert_eq!(err_code(&r), "cancelled", "{method} tx={in_tx}: {r}");
            run_ok(holder, "ROLLBACK");
            if in_tx {
                run_ok(db.conn, "ROLLBACK");
            }
            assert_eq!(count_of(&count_rows(db.conn, "main", "t")), 1);
        }
    }
    call("close", json!({"connId": holder}));
}

#[test]
fn a_commit_that_cannot_begin_leaves_the_user_transaction_open() {
    let db = Db::new();
    run_ok(db.conn, "CREATE TABLE t(id INTEGER PRIMARY KEY, name TEXT)");
    run_ok(db.conn, "INSERT INTO t VALUES (1,'a')");
    let busy_timeout = || statements(&run_ok(db.conn, "PRAGMA busy_timeout"))[0]["rows"].clone();
    let timeout_before = busy_timeout();

    run_ok(db.conn, "BEGIN");
    run_ok(db.conn, "INSERT INTO t VALUES (2,'b')");
    assert_eq!(count_of(&count_rows(db.conn, "main", "t")), 2);

    let r = call(
        "commit",
        json!({
            "connId": db.conn, "schema": "main", "table": "t",
            "columns": ["id", "name"],
            "updates": [{"original": ["1", "a"], "changes": {"name": "z"}}]
        }),
    );
    assert_eq!(err_code(&r), "sqlError", "{r}");
    let message = r["error"]["message"].as_str().unwrap();
    assert!(message.contains("within a transaction"), "{message}");
    assert_eq!(busy_timeout(), timeout_before);

    // Giao dịch của người dùng không bị rollback hộ: dòng chưa commit còn, `ROLLBACK` chạy được.
    assert_eq!(count_of(&count_rows(db.conn, "main", "t")), 2);
    run_ok(db.conn, "ROLLBACK");
    assert_eq!(count_of(&count_rows(db.conn, "main", "t")), 1);
    let names = run_ok(db.conn, "SELECT name FROM t");
    assert_eq!(statements(&names)[0]["rows"], json!([["a"]]));
}
