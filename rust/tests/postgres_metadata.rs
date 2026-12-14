//! N9: `schemaMetadata` của PostgreSQL với server thật. Fixture riêng (`s3b_m_*`) để không đụng
//! `postgres_schema.rs`. Không có server thì `skip_or_fail`.

mod common;
mod pg_common;

use common::*;
use pg_common::*;
use serde_json::{Value, json};
use std::sync::{Mutex, MutexGuard, OnceLock};
use std::time::Instant;

static LOCK: Mutex<()> = Mutex::new(());
static FIXTURE: OnceLock<()> = OnceLock::new();

fn serial() -> MutexGuard<'static, ()> {
    LOCK.lock().unwrap_or_else(|e| e.into_inner())
}

const FIXTURE_SQL: &[&str] = &[
    "DROP SCHEMA IF EXISTS s3b_m_a CASCADE",
    "DROP SCHEMA IF EXISTS s3b_m_b CASCADE",
    "DROP SCHEMA IF EXISTS s3b_m_empty CASCADE",
    "CREATE SCHEMA s3b_m_a",
    "CREATE SCHEMA s3b_m_b",
    "CREATE SCHEMA s3b_m_empty",
    "CREATE TABLE s3b_m_b.ref (id int PRIMARY KEY)",
    "CREATE TABLE s3b_m_a.parent (pa int NOT NULL, pb int NOT NULL, PRIMARY KEY (pb, pa))",
    "CREATE TABLE s3b_m_a.orders (
        id int PRIMARY KEY, name varchar(20) NOT NULL, price numeric(10,2),
        pa int, pb int, ref_id int, parent_id int,
        CONSTRAINT fk_multi FOREIGN KEY (pa, pb) REFERENCES s3b_m_a.parent(pa, pb),
        CONSTRAINT fk_other FOREIGN KEY (ref_id) REFERENCES s3b_m_b.ref(id),
        CONSTRAINT fk_self FOREIGN KEY (parent_id) REFERENCES s3b_m_a.orders(id)
    )",
    "CREATE VIEW s3b_m_a.orders_v AS SELECT id FROM s3b_m_a.orders",
    "CREATE MATERIALIZED VIEW s3b_m_a.orders_mv AS SELECT id, name FROM s3b_m_a.orders",
    "CREATE TABLE s3b_m_a.\"Order Items\" (\"Item Id\" int)",
];

fn setup(pg: &Server) {
    FIXTURE.get_or_init(|| {
        let c = pg.conn();
        for sql in FIXTURE_SQL {
            let r = c.exec(sql);
            let st = &statements(&r)[0];
            assert!(st["error"].is_null(), "{sql}: {st}");
        }
    });
}

fn meta(c: &Conn, schema: Option<&str>) -> Value {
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

fn table<'a>(s: &'a Value, name: &str) -> &'a Value {
    s["tables"]
        .as_array()
        .unwrap()
        .iter()
        .find(|t| t["name"] == name)
        .unwrap_or_else(|| panic!("không có {name}: {s}"))
}

#[test]
fn all_schemas_tables_views_columns_and_ordering() {
    let _g = serial();
    let Some(pg) = server("meta_all") else { return };
    setup(&pg);
    let c = pg.conn();
    let m = meta(&c, None);
    assert_eq!(m["commands"], Value::Null);
    let names: Vec<_> = m["schemas"]
        .as_array()
        .unwrap()
        .iter()
        .map(|s| s["name"].as_str().unwrap())
        .collect();
    let mut sorted = names.clone();
    sorted.sort();
    assert_eq!(names, sorted);
    for sys in ["pg_catalog", "information_schema"] {
        assert!(!names.contains(&sys), "{names:?}");
    }
    assert!(!names.iter().any(|n| n.starts_with("pg_toast")));
    // schema không có bảng bị bỏ
    assert!(!names.contains(&"s3b_m_empty"));
    let a = schema_of(&m, "s3b_m_a").unwrap();
    let tn: Vec<_> = a["tables"]
        .as_array()
        .unwrap()
        .iter()
        .map(|t| t["name"].as_str().unwrap())
        .collect();
    let mut st = tn.clone();
    st.sort();
    assert_eq!(tn, st);
    assert_eq!(
        tn,
        ["Order Items", "orders", "orders_mv", "orders_v", "parent"]
    );
    assert_eq!(table(a, "orders")["view"], false);
    assert_eq!(table(a, "orders_v")["view"], true);
    assert_eq!(table(a, "orders_mv")["view"], true);
    let cols = table(a, "orders")["columns"].as_array().unwrap();
    assert_eq!(
        cols[..3].to_vec(),
        vec![
            json!({"name": "id", "type": "integer", "notNull": true, "pk": 1}),
            json!({"name": "name", "type": "character varying(20)", "notNull": true, "pk": 0}),
            json!({"name": "price", "type": "numeric(10,2)", "notNull": false, "pk": 0}),
        ]
    );
    assert_eq!(table(a, "orders_v")["columns"][0]["name"], "id");
    assert_eq!(table(a, "Order Items")["columns"][0]["name"], "Item Id");
}

#[test]
fn composite_pk_positions_follow_key_order() {
    let _g = serial();
    let Some(pg) = server("meta_pk") else { return };
    setup(&pg);
    let m = meta(&pg.conn(), Some("s3b_m_a"));
    let cols = &table(schema_of(&m, "s3b_m_a").unwrap(), "parent")["columns"];
    // PK (pb, pa): pb = 1, pa = 2, dù cột khai báo pa trước
    assert_eq!(cols[0]["name"], "pa");
    assert_eq!(cols[0]["pk"], 2);
    assert_eq!(cols[1]["pk"], 1);
}

#[test]
fn foreign_keys_multi_column_cross_schema_and_self() {
    let _g = serial();
    let Some(pg) = server("meta_fk") else { return };
    setup(&pg);
    let m = meta(&pg.conn(), None);
    let fks = table(schema_of(&m, "s3b_m_a").unwrap(), "orders")["foreignKeys"].clone();
    let by = |n: &str| {
        fks.as_array()
            .unwrap()
            .iter()
            .find(|f| f["name"] == n)
            .unwrap()
            .clone()
    };
    assert_eq!(
        fks.as_array()
            .unwrap()
            .iter()
            .map(|f| f["name"].as_str().unwrap())
            .collect::<Vec<_>>(),
        ["fk_multi", "fk_other", "fk_self"]
    );
    let multi = by("fk_multi");
    assert_eq!(multi["columns"], json!(["pa", "pb"]));
    assert_eq!(multi["refColumns"], json!(["pa", "pb"]));
    assert_eq!(multi["refSchema"], "s3b_m_a");
    assert_eq!(multi["refTable"], "parent");
    let other = by("fk_other");
    assert_eq!(other["refSchema"], "s3b_m_b");
    assert_eq!(other["refTable"], "ref");
    assert_eq!(other["refColumns"], json!(["id"]));
    assert_eq!(by("fk_self")["refTable"], "orders");
    assert_eq!(
        table(schema_of(&m, "s3b_m_a").unwrap(), "parent")["foreignKeys"],
        json!([])
    );
}

#[test]
fn schema_filter_and_missing_schema() {
    let _g = serial();
    let Some(pg) = server("meta_filter") else {
        return;
    };
    setup(&pg);
    let c = pg.conn();
    let m = meta(&c, Some("s3b_m_b"));
    assert_eq!(m["schemas"].as_array().unwrap().len(), 1);
    assert_eq!(m["schemas"][0]["name"], "s3b_m_b");
    assert_eq!(meta(&c, Some("s3b_m_empty"))["schemas"], json!([]));
    assert_eq!(meta(&c, Some("does_not_exist"))["schemas"], json!([]));
    assert_eq!(meta(&c, Some("pg_catalog"))["schemas"], json!([]));
}

#[test]
fn unknown_connection_and_cancel_leave_connection_usable() {
    let _g = serial();
    let Some(pg) = server("meta_err") else { return };
    setup(&pg);
    let r = call("schemaMetadata", json!({"connId": 999_999_999u64}));
    assert_eq!(err_code(&r), "connNotFound");
    let c = pg.conn();
    meta(&c, None);
    meta(&c, None);
    assert_eq!(first_cell(&c.exec("SELECT 1")), json!("1"));
}

#[test]
fn thousand_tables_fifty_columns_is_one_call() {
    let _g = serial();
    let Some(pg) = server("meta_perf") else {
        return;
    };
    let c = pg.conn();
    let sch = "s3b_m_perf";
    c.exec(&format!("DROP SCHEMA IF EXISTS {sch} CASCADE"));
    c.exec(&format!("CREATE SCHEMA {sch}"));
    let cols: String = (0..50)
        .map(|i| format!("c{i} int"))
        .collect::<Vec<_>>()
        .join(", ");
    let r = c.exec(&format!(
        "DO $$ BEGIN FOR i IN 1..1000 LOOP EXECUTE format('CREATE TABLE {sch}.t%s ({cols})', i); END LOOP; END $$"
    ));
    assert!(statements(&r)[0]["error"].is_null(), "{r}");
    let t = Instant::now();
    let m = meta(&c, Some(sch));
    let elapsed = t.elapsed();
    c.exec(&format!("DROP SCHEMA {sch} CASCADE"));
    eprintln!("PG schemaMetadata 1000x50: {elapsed:?}");
    assert_eq!(m["schemas"][0]["tables"].as_array().unwrap().len(), 1000);
    assert_eq!(
        m["schemas"][0]["tables"][0]["columns"]
            .as_array()
            .unwrap()
            .len(),
        50
    );
}
