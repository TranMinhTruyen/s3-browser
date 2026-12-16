//! N9: lệnh `schemaMetadata` của SQLite qua FFI.

mod common;

use common::*;
use serde_json::{Value, json};

fn meta(db: &Db, schema: Option<&str>) -> Value {
    let r = call(
        "schemaMetadata",
        json!({"connId": db.conn, "schema": schema}),
    );
    ok(&r).clone()
}

fn tables(m: &Value) -> Vec<Value> {
    m["schemas"][0]["tables"].as_array().unwrap().clone()
}

fn names(m: &Value) -> Vec<String> {
    tables(m)
        .iter()
        .map(|t| t["name"].as_str().unwrap().to_owned())
        .collect()
}

fn find(m: &Value, name: &str) -> Value {
    tables(m)
        .into_iter()
        .find(|t| t["name"] == name)
        .unwrap_or_else(|| panic!("không có {name}"))
}

#[test]
fn tables_views_columns_and_fk() {
    let db = Db::new();
    ok(&db.exec(
        "CREATE TABLE users(id INTEGER PRIMARY KEY, name TEXT NOT NULL); \
         CREATE TABLE orders(id INTEGER PRIMARY KEY, user_id INT REFERENCES users(id)); \
         CREATE VIEW v AS SELECT id FROM users",
    ));
    let m = meta(&db, None);
    assert_eq!(m["commands"], Value::Null);
    assert_eq!(m["schemas"].as_array().unwrap().len(), 1);
    assert_eq!(m["schemas"][0]["name"], "main");
    assert_eq!(names(&m), ["orders", "users", "v"]);
    let users = find(&m, "users");
    assert_eq!(users["view"], false);
    assert_eq!(
        users["columns"],
        json!([
            {"name": "id", "type": "INTEGER", "notNull": false, "pk": 1},
            {"name": "name", "type": "TEXT", "notNull": true, "pk": 0}
        ])
    );
    let v = find(&m, "v");
    assert_eq!(v["view"], true);
    assert_eq!(v["columns"][0]["name"], "id");
    assert_eq!(
        find(&m, "orders")["foreignKeys"],
        json!([{"name": "fk_orders_0", "columns": ["user_id"], "refSchema": "main",
                "refTable": "users", "refColumns": ["id"]}])
    );
    assert_eq!(users["foreignKeys"], json!([]));
}

#[test]
fn multi_column_fk_keeps_pair_order() {
    let db = Db::new();
    ok(&db.exec(
        "CREATE TABLE p(a INT, b INT, PRIMARY KEY(a, b)); \
         CREATE TABLE c(x INT, y INT, FOREIGN KEY (y, x) REFERENCES p(b, a))",
    ));
    let fk = find(&meta(&db, None), "c")["foreignKeys"].clone();
    assert_eq!(fk.as_array().unwrap().len(), 1);
    assert_eq!(fk[0]["columns"], json!(["y", "x"]));
    assert_eq!(fk[0]["refColumns"], json!(["b", "a"]));
}

#[test]
fn two_fks_are_separate_and_self_reference_works() {
    let db = Db::new();
    ok(&db.exec(
        "CREATE TABLE t(id INTEGER PRIMARY KEY, parent INT REFERENCES t(id), other INT REFERENCES t(id))",
    ));
    let fk = find(&meta(&db, None), "t")["foreignKeys"].clone();
    assert_eq!(fk.as_array().unwrap().len(), 2);
    assert_ne!(fk[0]["name"], fk[1]["name"]);
    assert_eq!(fk[0]["refTable"], "t");
}

#[test]
fn fk_without_target_column_uses_target_primary_key() {
    let db = Db::new();
    ok(&db.exec(
        "CREATE TABLE p(a INT, b INT, PRIMARY KEY(b, a)); \
         CREATE TABLE c(x INT, y INT, FOREIGN KEY (x, y) REFERENCES p)",
    ));
    let fk = find(&meta(&db, None), "c")["foreignKeys"].clone();
    // PK ngầm: cột đích theo thứ tự trong PK (b, a)
    assert_eq!(fk[0]["refColumns"], json!(["b", "a"]));
    assert_eq!(fk[0]["columns"], json!(["x", "y"]));
}

#[test]
fn generated_columns_included_and_composite_pk_positions() {
    let db = Db::new();
    ok(&db.exec(
        "CREATE TABLE g(a INT, b INT, c INT GENERATED ALWAYS AS (a + b) VIRTUAL, \
         d INT GENERATED ALWAYS AS (a * b) STORED, PRIMARY KEY(b, a))",
    ));
    let cols = find(&meta(&db, None), "g")["columns"].clone();
    let n: Vec<_> = cols
        .as_array()
        .unwrap()
        .iter()
        .map(|c| c["name"].as_str().unwrap())
        .collect();
    assert_eq!(n, ["a", "b", "c", "d"]);
    assert_eq!(cols[0]["pk"], 2);
    assert_eq!(cols[1]["pk"], 1);
}

#[test]
fn internal_tables_hidden_and_empty_db_has_no_schema() {
    let db = Db::new();
    assert_eq!(meta(&db, None)["schemas"], json!([]));
    ok(&db.exec("CREATE TABLE a(id INTEGER PRIMARY KEY AUTOINCREMENT, u TEXT UNIQUE); INSERT INTO a(u) VALUES('k')"));
    assert_eq!(names(&meta(&db, None)), ["a"]);
}

#[test]
fn schema_filter() {
    let db = Db::new();
    ok(&db.exec("CREATE TABLE a(x)"));
    assert_eq!(names(&meta(&db, Some("main"))), ["a"]);
    assert_eq!(meta(&db, Some("nope"))["schemas"], json!([]));
    // bỏ field `schema` hẳn
    let r = call("schemaMetadata", json!({"connId": db.conn}));
    assert_eq!(ok(&r)["schemas"][0]["tables"][0]["name"], "a");
}

#[test]
fn broken_view_keeps_tables_and_views_without_columns() {
    let db = Db::new();
    ok(&db.exec(
        "CREATE TABLE t(id INT, n TEXT); CREATE TABLE gone(x); \
         CREATE VIEW good AS SELECT id FROM t; CREATE VIEW bad AS SELECT x FROM gone; \
         DROP TABLE gone",
    ));
    let m = meta(&db, None);
    assert_eq!(names(&m), ["bad", "good", "t"]);
    assert_eq!(find(&m, "t")["columns"].as_array().unwrap().len(), 2);
    for v in ["bad", "good"] {
        let t = find(&m, v);
        assert_eq!(t["view"], true);
        assert_eq!(t["columns"], json!([]), "{v}");
    }
}

#[test]
fn unknown_connection_and_bad_params() {
    let r = call("schemaMetadata", json!({"connId": 999_999_999u64}));
    assert_eq!(err_code(&r), "connNotFound");
    let r = call("schemaMetadata", json!({"connId": "x"}));
    assert_eq!(err_code(&r), "invalidRequest");
    let r = call("schemaMetadata", json!({}));
    assert_eq!(err_code(&r), "invalidRequest");
}

#[test]
fn many_tables_in_one_call() {
    let db = Db::new();
    let mut sql = String::new();
    for i in 0..200 {
        sql += &format!("CREATE TABLE t{i:03}(id INTEGER PRIMARY KEY, a INT, b INT, c TEXT);");
    }
    ok(&db.exec(&sql));
    let t = std::time::Instant::now();
    let m = meta(&db, None);
    eprintln!("sqlite schemaMetadata 200 bảng: {:?}", t.elapsed());
    assert_eq!(tables(&m).len(), 200);
    assert_eq!(names(&m)[0], "t000");
}

/// File có virtual table với module không tồn tại (như SpatiaLite khi không nạp extension):
/// truy vấn cột gộp lỗi "no such module", đường lùi vẫn phải trả đủ tên và cột bảng thường.
#[test]
fn virtual_table_with_missing_module_keeps_other_tables_complete() {
    let db = Db::new();
    ok(&db.exec(
        "CREATE TABLE a(id INTEGER PRIMARY KEY); \
         CREATE TABLE b(a_id INT REFERENCES a(id)); \
         PRAGMA writable_schema=1; \
         INSERT INTO sqlite_master(type, name, tbl_name, rootpage, sql) VALUES \
         ('table', 'g', 'g', 0, 'CREATE VIRTUAL TABLE g USING nomod(x)'); \
         PRAGMA writable_schema=0",
    ));
    // connection mới đọc schema từ file, không dùng cache của connection ghi
    let conn = db.open_more();
    let r = call("schemaMetadata", json!({"connId": conn, "schema": null}));
    let m = ok(&r).clone();
    assert_eq!(names(&m), ["a", "b", "g"]);
    assert_eq!(find(&m, "a")["columns"].as_array().unwrap().len(), 1);
    assert_eq!(find(&m, "b")["columns"][0]["name"], "a_id");
    assert_eq!(find(&m, "b")["foreignKeys"][0]["refColumns"], json!(["id"]));
    let g = find(&m, "g");
    assert_eq!(g["view"], false);
    assert_eq!(g["columns"], json!([]));

    // RG-N9-03: schemaTree vẫn liệt kê đủ tên như trước
    let r = call("schemaTree", json!({"connId": conn}));
    let tree = ok(&r)["schemas"][0].to_string();
    for n in ["\"a\"", "\"b\"", "\"g\""] {
        assert!(tree.contains(n), "schemaTree thiếu {n}: {tree}");
    }

    // view trên bảng thường vẫn đủ cột khi có virtual table hỏng
    ok(&call(
        "execute",
        json!({"connId": conn, "sql": "CREATE VIEW v AS SELECT id FROM a",
               "pageSize": 10, "maxPageBytes": MAX_BYTES}),
    ));
    let r = call("schemaMetadata", json!({"connId": conn, "schema": null}));
    let m = ok(&r).clone();
    assert_eq!(names(&m), ["a", "b", "g", "v"]);
    assert_eq!(find(&m, "v")["columns"][0]["name"], "id");
    call("close", json!({"connId": conn}));
}

fn fk_of(db: &Db, table: &str) -> Value {
    find(&meta(db, None), table)["foreignKeys"].clone()
}

#[test]
fn fk_target_names_are_normalized_to_real_case() {
    let db = Db::new();
    ok(&db.exec(
        "CREATE TABLE users(id INT PRIMARY KEY); \
         CREATE TABLE c(u INT REFERENCES Users(ID))",
    ));
    let fk = fk_of(&db, "c");
    assert_eq!(fk[0]["refTable"], "users");
    assert_eq!(fk[0]["refColumns"], json!(["id"]));
}

#[test]
fn implicit_pk_target_uses_real_table_name_and_pk_order() {
    let db = Db::new();
    ok(&db.exec(
        "CREATE TABLE users(id INT PRIMARY KEY); \
         CREATE TABLE pair(a INT, b INT, PRIMARY KEY(b, a)); \
         CREATE TABLE c1(u INT REFERENCES USERS); \
         CREATE TABLE c2(x INT, y INT, FOREIGN KEY (x, y) REFERENCES PAIR)",
    ));
    let m = meta(&db, None);
    let fk1 = find(&m, "c1")["foreignKeys"].clone();
    assert_eq!(fk1[0]["refTable"], "users");
    assert_eq!(fk1[0]["refColumns"], json!(["id"]));
    let fk2 = find(&m, "c2")["foreignKeys"].clone();
    assert_eq!(fk2[0]["refTable"], "pair");
    assert_eq!(fk2[0]["refColumns"], json!(["b", "a"]));
}

#[test]
fn multi_column_fk_mixed_case_keeps_real_names_and_order() {
    let db = Db::new();
    ok(&db.exec(
        "CREATE TABLE Parent(Aa INT, Bb INT, PRIMARY KEY(Aa, Bb)); \
         CREATE TABLE c(x INT, y INT, FOREIGN KEY (y, x) REFERENCES PARENT(bB, AA))",
    ));
    let fk = fk_of(&db, "c");
    assert_eq!(fk[0]["refTable"], "Parent");
    assert_eq!(fk[0]["columns"], json!(["y", "x"]));
    assert_eq!(fk[0]["refColumns"], json!(["Bb", "Aa"]));
}

#[test]
fn missing_target_table_or_column_keeps_written_names() {
    let db = Db::new();
    // FK không bị ép khi tạo bảng, nên đích không tồn tại vẫn tạo được.
    ok(&db.exec(
        "CREATE TABLE p(id INT PRIMARY KEY); \
         CREATE TABLE no_table(a INT REFERENCES Ghost(Gid)); \
         CREATE TABLE no_table_implicit(a INT REFERENCES Ghost); \
         CREATE TABLE no_col(a INT REFERENCES P(Nope))",
    ));
    let m = meta(&db, None);
    let fk = find(&m, "no_table")["foreignKeys"].clone();
    assert_eq!(fk[0]["refTable"], "Ghost");
    assert_eq!(fk[0]["refColumns"], json!(["Gid"]));
    let fk = find(&m, "no_table_implicit")["foreignKeys"].clone();
    assert_eq!(fk[0]["refTable"], "Ghost");
    assert_eq!(fk[0]["refColumns"], json!([]));
    // bảng đích có thật nhưng cột không có: bảng được chuẩn hoá, cột giữ nguyên
    let fk = find(&m, "no_col")["foreignKeys"].clone();
    assert_eq!(fk[0]["refTable"], "p");
    assert_eq!(fk[0]["refColumns"], json!(["Nope"]));
}

#[test]
fn self_reference_with_different_case_is_normalized() {
    let db = Db::new();
    ok(&db.exec(
        "CREATE TABLE Node(Id INTEGER PRIMARY KEY, parent INT REFERENCES NODE(ID), \
         other INT REFERENCES node)",
    ));
    let fk = fk_of(&db, "Node");
    assert_eq!(fk.as_array().unwrap().len(), 2);
    for f in fk.as_array().unwrap() {
        assert_eq!(f["refTable"], "Node");
        assert_eq!(f["refColumns"], json!(["Id"]));
    }
}
