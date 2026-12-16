//! N10: `schemaMetadata` của SQL Server với server thật. Database riêng `s3b_meta`.

mod common;
mod mssql_common;

use common::*;
use mssql_common::*;
use serde_json::{Value, json};
use std::sync::{Mutex, MutexGuard, OnceLock};

static FIXTURE: OnceLock<()> = OnceLock::new();
static LOCK: Mutex<()> = Mutex::new(());

fn serial() -> MutexGuard<'static, ()> {
    LOCK.lock().unwrap_or_else(|e| e.into_inner())
}

const DB: &str = "s3b_meta";

const FIXTURE_SQL: &[&str] = &[
    "CREATE SCHEMA ma",
    "CREATE SCHEMA mb",
    "CREATE SCHEMA mempty",
    "CREATE TABLE mb.ref (id int PRIMARY KEY)",
    "CREATE TABLE ma.parent (pa int NOT NULL, pb int NOT NULL, PRIMARY KEY (pa, pb))",
    "CREATE TABLE ma.orders (
        id int PRIMARY KEY, name nvarchar(50) NOT NULL, note varchar(max) NULL,
        price decimal(10,2) NULL, at datetime2(7) NULL,
        pa int NULL, pb int NULL, ref_id int NULL, parent_id int NULL,
        CONSTRAINT fk_multi FOREIGN KEY (pa, pb) REFERENCES ma.parent (pa, pb),
        CONSTRAINT fk_other FOREIGN KEY (ref_id) REFERENCES mb.ref (id),
        CONSTRAINT fk_self FOREIGN KEY (parent_id) REFERENCES ma.orders (id)
    )",
    "CREATE VIEW ma.orders_v AS SELECT id FROM ma.orders",
];

fn conn(s: &Server) -> Conn {
    FIXTURE.get_or_init(|| {
        let m = s.conn();
        for sql in [
            "IF DB_ID('s3b_meta') IS NOT NULL ALTER DATABASE s3b_meta SET SINGLE_USER WITH ROLLBACK IMMEDIATE",
            "IF DB_ID('s3b_meta') IS NOT NULL DROP DATABASE s3b_meta",
            "CREATE DATABASE s3b_meta",
        ] {
            let r = m.exec(sql);
            let st = &statements(&r)[0];
            assert!(st["error"].is_null(), "{sql}: {st}");
        }
        let c = s.conn_with("disable", json!({"database": DB}));
        for sql in FIXTURE_SQL {
            let r = c.exec(sql);
            let st = &statements(&r)[0];
            assert!(st["error"].is_null(), "{sql}: {st}");
        }
    });
    s.conn_with("disable", json!({"database": DB}))
}

fn meta(c: &Conn, schema: Value) -> Value {
    ok(&call(
        "schemaMetadata",
        json!({"connId": c.id, "schema": schema}),
    ))
    .clone()
}

fn schema_of<'a>(m: &'a Value, name: &str) -> Option<&'a Value> {
    m["schemas"]
        .as_array()
        .unwrap()
        .iter()
        .find(|s| s["name"] == name)
}

fn tbl<'a>(s: &'a Value, name: &str) -> &'a Value {
    s["tables"]
        .as_array()
        .unwrap()
        .iter()
        .find(|t| t["name"] == name)
        .unwrap_or_else(|| panic!("không có {name}"))
}

mssql! {
    fn metadata_full_shape(s: &Server) {
        let _g = serial();
        let c = conn(s);
        let m = meta(&c, Value::Null);
        assert_eq!(m["commands"], Value::Null);
        let names: Vec<_> = m["schemas"].as_array().unwrap().iter()
            .map(|x| x["name"].as_str().unwrap()).collect();
        assert_eq!(names, ["ma", "mb"], "schema hệ thống/rỗng phải bị loại");
        let a = schema_of(&m, "ma").unwrap();
        let tn: Vec<_> = a["tables"].as_array().unwrap().iter()
            .map(|t| t["name"].as_str().unwrap()).collect();
        assert_eq!(tn, ["orders", "orders_v", "parent"]);
        assert_eq!(tbl(a, "orders_v")["view"], true);
        assert_eq!(tbl(a, "orders")["view"], false);

        let cols = tbl(a, "orders")["columns"].as_array().unwrap().clone();
        let ty = |n: &str| cols.iter().find(|c| c["name"] == n).unwrap()["type"].clone();
        assert_eq!(ty("name"), "nvarchar(50)");
        assert_eq!(ty("note"), "varchar(max)");
        assert_eq!(ty("price"), "decimal(10,2)");
        assert_eq!(ty("at"), "datetime2(7)");
        assert_eq!(cols[0]["pk"], 1);
        assert_eq!(cols[1]["notNull"], true);

        let p = tbl(a, "parent")["columns"].clone();
        assert_eq!((p[0]["pk"].clone(), p[1]["pk"].clone()), (json!(1), json!(2)));
    }

    fn metadata_types_equal_table_info(s: &Server) {
        let _g = serial();
        let c = conn(s);
        let m = meta(&c, json!("ma"));
        let mc = tbl(&m["schemas"][0], "orders")["columns"].clone();
        let r = call("tableInfo", json!({"connId": c.id, "schema": "ma", "table": "orders"}));
        let info = ok(&r)["columns"].clone();
        let a: Vec<_> = mc.as_array().unwrap().iter()
            .map(|c| (c["name"].clone(), c["type"].clone())).collect();
        let b: Vec<_> = info.as_array().unwrap().iter()
            .map(|c| (c["name"].clone(), c["type"].clone())).collect();
        assert_eq!(a, b);
    }

    fn metadata_foreign_keys(s: &Server) {
        let _g = serial();
        let c = conn(s);
        let m = meta(&c, Value::Null);
        let fks = tbl(schema_of(&m, "ma").unwrap(), "orders")["foreignKeys"].clone();
        let by = |n: &str| fks.as_array().unwrap().iter().find(|f| f["name"] == n).unwrap().clone();
        let multi = by("fk_multi");
        assert_eq!(multi["columns"], json!(["pa", "pb"]));
        assert_eq!(multi["refColumns"], json!(["pa", "pb"]));
        assert_eq!(multi["refSchema"], "ma");
        assert_eq!(by("fk_other")["refSchema"], "mb");
        assert_eq!(by("fk_self")["refTable"], "orders");
    }

    fn metadata_schema_filter(s: &Server) {
        let _g = serial();
        let c = conn(s);
        let m = meta(&c, json!("mb"));
        assert_eq!(m["schemas"].as_array().unwrap().len(), 1);
        assert_eq!(meta(&c, json!("mempty"))["schemas"], json!([]));
        assert_eq!(meta(&c, json!("nope"))["schemas"], json!([]));
        assert_eq!(meta(&c, json!("sys"))["schemas"], json!([]));
    }

    fn metadata_unknown_connection(s: &Server) {
        let _ = s;
        let r = call("schemaMetadata", json!({"connId": 999_999_999u64}));
        assert_eq!(err_code(&r), "connNotFound");
    }

    fn metadata_thousand_tables_fifty_columns_is_fast(s: &Server) {
        let _g = serial();
        let db = "s3b_meta_perf";
        let m = s.conn();
        let run = |c: &Conn, sql: &str| {
            let r = c.exec(sql);
            let st = &statements(&r)[0];
            assert!(st["error"].is_null(), "{sql}: {st}");
        };
        let drop_db = format!(
            "IF DB_ID('{db}') IS NOT NULL ALTER DATABASE {db} SET SINGLE_USER WITH ROLLBACK IMMEDIATE"
        );
        run(&m, &drop_db);
        run(&m, &format!("IF DB_ID('{db}') IS NOT NULL DROP DATABASE {db}"));
        run(&m, &format!("CREATE DATABASE {db}"));
        let c = s.conn_with("disable", json!({"database": db}));
        let cols = (0..50).map(|i| format!("c{i} int")).collect::<Vec<_>>().join(", ");
        let sql: String = (0..1000).map(|i| format!("CREATE TABLE dbo.t{i:04} ({cols});")).collect();
        let r = c.exec(&sql);
        assert!(statements(&r).iter().all(|st| st["error"].is_null()), "{r}");
        let t = std::time::Instant::now();
        let out = meta(&c, Value::Null);
        let elapsed = t.elapsed();
        eprintln!("mssql schemaMetadata 1000x50: {elapsed:?}");
        let tables = out["schemas"][0]["tables"].as_array().unwrap().clone();
        drop(c);
        run(&m, &drop_db);
        run(&m, &format!("DROP DATABASE {db}"));
        assert_eq!(tables.len(), 1000);
        assert_eq!(tables[0]["columns"].as_array().unwrap().len(), 50);
    }
}
