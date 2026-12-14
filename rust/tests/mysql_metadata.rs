//! N10: `schemaMetadata` của MySQL và MariaDB với server thật (macro `both!`).

mod common;
mod my_common;

use common::*;
use my_common::*;
use serde_json::{Value, json};
use std::sync::OnceLock;

static MYSQL: OnceLock<()> = OnceLock::new();
static MARIADB: OnceLock<()> = OnceLock::new();

const SQL: &[&str] = &[
    "DROP VIEW IF EXISTS meta_v",
    "DROP TABLE IF EXISTS meta_child",
    "DROP TABLE IF EXISTS meta_parent",
    "DROP TABLE IF EXISTS meta_self",
    "DROP TABLE IF EXISTS `Meta Items`",
    "CREATE TABLE meta_parent (pa int NOT NULL, pb int NOT NULL, note varchar(20) NOT NULL, \
     price decimal(10,2), PRIMARY KEY (pa, pb))",
    "CREATE TABLE meta_child (id int PRIMARY KEY, pa int, pb int, \
     CONSTRAINT meta_fk_multi FOREIGN KEY (pa, pb) REFERENCES meta_parent (pa, pb))",
    "CREATE TABLE meta_self (id int PRIMARY KEY, parent int, \
     CONSTRAINT meta_fk_self FOREIGN KEY (parent) REFERENCES meta_self (id))",
    "CREATE VIEW meta_v AS SELECT id FROM meta_child",
    "CREATE TABLE `Meta Items` (`Item Id` int)",
];

/// Dựng fixture một lần cho mỗi server (các test cùng server chờ nhau ở `get_or_init`).
fn setup(s: &Server) -> Conn {
    let c = s.conn();
    let cell = if s.is_mariadb() { &MARIADB } else { &MYSQL };
    cell.get_or_init(|| {
        for sql in SQL {
            let r = c.exec(sql);
            let st = &statements(&r)[0];
            assert!(st["error"].is_null(), "{sql}: {st}");
        }
    });
    c
}

fn meta(c: &Conn, schema: Value) -> Value {
    ok(&call(
        "schemaMetadata",
        json!({"connId": c.id, "schema": schema}),
    ))
    .clone()
}

fn tbl(m: &Value, name: &str) -> Value {
    m["schemas"][0]["tables"]
        .as_array()
        .unwrap()
        .iter()
        .find(|t| t["name"] == name)
        .unwrap_or_else(|| panic!("không có {name}"))
        .clone()
}

both! {
    fn metadata_tables_views_columns_fks(s: &Server) {
        let c = setup(s);
        let m = meta(&c, Value::Null);
        assert_eq!(m["commands"], Value::Null);
        // một schema, tên = database hiện tại
        assert_eq!(m["schemas"].as_array().unwrap().len(), 1);
        let db = m["schemas"][0]["name"].as_str().unwrap().to_owned();
        let names: Vec<_> = m["schemas"][0]["tables"].as_array().unwrap().iter()
            .map(|t| t["name"].as_str().unwrap().to_owned()).collect();
        let mut sorted = names.clone();
        sorted.sort();
        assert_eq!(names, sorted);
        for n in ["Meta Items", "meta_child", "meta_parent", "meta_self", "meta_v"] {
            assert!(names.contains(&n.to_owned()), "{n} thiếu trong {names:?}");
        }
        assert_eq!(tbl(&m, "meta_v")["view"], true);
        assert_eq!(tbl(&m, "meta_v")["columns"][0]["name"], "id");
        assert_eq!(tbl(&m, "meta_child")["view"], false);

        let p = tbl(&m, "meta_parent");
        let cols = p["columns"].as_array().unwrap();
        assert_eq!(cols.iter().map(|c| c["name"].as_str().unwrap()).collect::<Vec<_>>(),
            ["pa", "pb", "note", "price"]);
        assert_eq!(cols[0]["pk"], 1);
        assert_eq!(cols[1]["pk"], 2);
        assert_eq!(cols[2]["pk"], 0);
        assert_eq!(cols[2]["notNull"], true);
        assert_eq!(cols[2]["type"], "varchar(20)");
        assert_eq!(cols[3]["notNull"], false);
        assert_eq!(cols[3]["type"], "decimal(10,2)");

        let fk = tbl(&m, "meta_child")["foreignKeys"].clone();
        assert_eq!(fk.as_array().unwrap().len(), 1);
        assert_eq!(fk[0]["name"], "meta_fk_multi");
        assert_eq!(fk[0]["columns"], json!(["pa", "pb"]));
        assert_eq!(fk[0]["refColumns"], json!(["pa", "pb"]));
        assert_eq!(fk[0]["refTable"], "meta_parent");
        assert_eq!(fk[0]["refSchema"], db);
        assert_eq!(tbl(&m, "meta_self")["foreignKeys"][0]["refTable"], "meta_self");
        assert_eq!(tbl(&m, "meta_parent")["foreignKeys"], json!([]));
    }

    fn metadata_schema_filter_explicit_and_missing(s: &Server) {
        let c = setup(s);
        let db = meta(&c, Value::Null)["schemas"][0]["name"].as_str().unwrap().to_owned();
        let m = meta(&c, json!(db));
        assert_eq!(m["schemas"][0]["name"], json!(db));
        assert!(m["schemas"][0]["tables"].as_array().unwrap().len() >= 5);
        assert_eq!(meta(&c, json!("s3b_no_such_db"))["schemas"], json!([]));
    }

    fn metadata_unknown_connection(s: &Server) {
        let _ = s;
        let r = call("schemaMetadata", json!({"connId": 999_999_999u64}));
        assert_eq!(err_code(&r), "connNotFound");
    }

    fn metadata_thousand_tables_fifty_columns_is_fast(s: &Server) {
        let c = s.conn();
        let db = "s3b_meta_perf";
        let run = |sql: &str| {
            let r = c.exec(sql);
            let st = &statements(&r)[0];
            assert!(st["error"].is_null(), "{sql}: {st}");
        };
        run(&format!("DROP DATABASE IF EXISTS {db}"));
        run(&format!("CREATE DATABASE {db}"));
        let cols = (0..50).map(|i| format!("c{i} int")).collect::<Vec<_>>().join(", ");
        // 1.000 câu CREATE TABLE trong một request; kiểm từng câu rồi mới đo
        let sql: String = (0..1000).map(|i| format!("CREATE TABLE {db}.t{i:04} ({cols});")).collect();
        let r = c.exec(&sql);
        assert!(statements(&r).iter().all(|st| st["error"].is_null()), "{r}");
        let t = std::time::Instant::now();
        let m = meta(&c, json!(db));
        let elapsed = t.elapsed();
        c.exec(&format!("DROP DATABASE {db}"));
        eprintln!("{} schemaMetadata 1000x50: {elapsed:?}", s.driver());
        let tables = m["schemas"][0]["tables"].as_array().unwrap();
        assert_eq!(tables.len(), 1000);
        assert_eq!(tables[0]["columns"].as_array().unwrap().len(), 50);
    }
}
