//! Test tích hợp `listDatabases`, `schemaTree`, `tableInfo`, `tableRows` của PostgreSQL với server
//! thật (`s3b-test-postgres`). Không có server thì `skip_or_fail` (xem `pg_common`).
//!
//! Fixture là hai schema `s3b_a`, `s3b_b`, dựng một lần cho cả file. Mọi test giữ chung một khoá
//! (`LOCK`) để test khoá catalog không làm test khác treo.

mod common;
mod pg_common;

use common::*;
use pg_common::*;
use serde_json::{Value, json};
use std::sync::{Mutex, MutexGuard, OnceLock};
use std::time::{Duration, Instant};

static LOCK: Mutex<()> = Mutex::new(());
static FIXTURE: OnceLock<()> = OnceLock::new();

/// Khoá tuần tự (bỏ qua poison do test khác panic).
fn serial() -> MutexGuard<'static, ()> {
    LOCK.lock().unwrap_or_else(|e| e.into_inner())
}

const FIXTURE_SQL: &[&str] = &[
    "DROP SCHEMA IF EXISTS s3b_a CASCADE",
    "DROP SCHEMA IF EXISTS s3b_b CASCADE",
    "DROP SCHEMA IF EXISTS s3b_empty CASCADE",
    "CREATE SCHEMA s3b_a",
    "CREATE SCHEMA s3b_b",
    "CREATE TABLE s3b_b.ref (id int PRIMARY KEY)",
    "CREATE TABLE s3b_a.orders (
        a int NOT NULL, b int NOT NULL,
        code varchar(20) NOT NULL DEFAULT 'x',
        qty int CHECK (qty > 0),
        ref_id int,
        PRIMARY KEY (a, b),
        CONSTRAINT orders_code_key UNIQUE (code),
        CONSTRAINT orders_ref_fk FOREIGN KEY (ref_id) REFERENCES s3b_b.ref(id) ON DELETE CASCADE
    )",
    "CREATE INDEX orders_qty_idx ON s3b_a.orders (qty)",
    "CREATE INDEX orders_part_idx ON s3b_a.orders (qty) WHERE qty > 10",
    "CREATE FUNCTION s3b_a.noop() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$",
    "CREATE TRIGGER orders_trg BEFORE INSERT ON s3b_a.orders FOR EACH ROW EXECUTE FUNCTION s3b_a.noop()",
    "CREATE VIEW s3b_a.orders_v AS SELECT a, b FROM s3b_a.orders",
    "CREATE MATERIALIZED VIEW s3b_a.orders_mv AS SELECT a FROM s3b_a.orders",
    "CREATE TABLE s3b_a.parted (id int, d date) PARTITION BY RANGE (d)",
    "CREATE TABLE s3b_a.parted_2024 PARTITION OF s3b_a.parted FOR VALUES FROM ('2024-01-01') TO ('2025-01-01')",
    "CREATE TABLE s3b_a.\"we\"\"ird ünï\" (\"c\"\"ol\" int)",
    "INSERT INTO s3b_a.\"we\"\"ird ünï\" VALUES (7)",
    "CREATE TABLE s3b_a.big AS SELECT x AS id FROM generate_series(1,25000) x",
    "CREATE SCHEMA s3b_empty",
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

fn tree(c: &Conn) -> Value {
    ok(&call("schemaTree", json!({"connId": c.id}))).clone()
}

fn schema_of<'a>(t: &'a Value, name: &str) -> &'a Value {
    t["schemas"]
        .as_array()
        .unwrap()
        .iter()
        .find(|s| s["name"] == name)
        .unwrap_or_else(|| panic!("không có schema {name}: {t}"))
}

fn strs(v: &Value) -> Vec<&str> {
    v.as_array()
        .unwrap()
        .iter()
        .map(|x| x.as_str().unwrap())
        .collect()
}

fn info(c: &Conn, schema: &str, table: &str) -> Value {
    call(
        "tableInfo",
        json!({"connId": c.id, "schema": schema, "table": table}),
    )
}

fn rows(c: &Conn, schema: &str, table: &str, page: u64) -> Value {
    call(
        "tableRows",
        json!({"connId": c.id, "schema": schema, "table": table, "pageSize": page, "maxPageBytes": MAX_BYTES}),
    )
}

// ---- listDatabases ----

#[test]
fn list_databases_has_postgres_and_a_new_db_sorted_without_templates() {
    let _g = serial();
    let Some(pg) = server("list_databases") else {
        return;
    };
    let c = pg.conn();
    let hidden = "s3b_nav_hidden";
    let name = "s3b_nav_zz";
    for sql in [
        format!("DROP DATABASE IF EXISTS {name}"),
        format!("DROP DATABASE IF EXISTS {hidden}"),
        format!("CREATE DATABASE {name}"),
        format!("CREATE DATABASE {hidden} ALLOW_CONNECTIONS false"),
    ] {
        assert!(statements(&c.exec(&sql))[0]["error"].is_null(), "{sql}");
    }
    let r = call("listDatabases", json!({"connId": c.id}));
    let list: Vec<String> = strs(&ok(&r)["databases"])
        .into_iter()
        .map(str::to_owned)
        .collect();
    c.exec(&format!("DROP DATABASE {name}"));
    c.exec(&format!("DROP DATABASE {hidden}"));
    assert!(list.contains(&"postgres".to_owned()), "{list:?}");
    assert!(list.contains(&name.to_owned()), "{list:?}");
    for bad in ["template0", "template1", hidden] {
        assert!(!list.contains(&bad.to_owned()), "{bad} lọt vào {list:?}");
    }
    let mut sorted = list.clone();
    sorted.sort();
    assert_eq!(list, sorted);
}

#[test]
fn list_databases_unknown_connection_is_conn_not_found_and_repeat_works() {
    let _g = serial();
    let Some(pg) = server("list_databases_misc") else {
        return;
    };
    let r = call("listDatabases", json!({"connId": u64::MAX}));
    assert_eq!(err_code(&r), "connNotFound");
    let c = pg.conn();
    assert_eq!(c.first("select 1"), "1");
    ok(&call("listDatabases", json!({"connId": c.id})));
    ok(&call("listDatabases", json!({"connId": c.id})));
}

// ---- schemaTree ----

#[test]
fn schema_tree_groups_in_order_and_hides_system_schemas() {
    let _g = serial();
    let Some(pg) = server("schema_tree") else {
        return;
    };
    setup(&pg);
    let c = pg.conn();
    let t = tree(&c);
    let names: Vec<&str> = t["schemas"]
        .as_array()
        .unwrap()
        .iter()
        .map(|s| s["name"].as_str().unwrap())
        .collect();
    for hidden in ["pg_catalog", "information_schema"] {
        assert!(!names.contains(&hidden), "{names:?}");
    }
    assert!(
        names
            .iter()
            .all(|n| !n.starts_with("pg_toast") && !n.starts_with("pg_temp"))
    );
    let mut sorted = names.clone();
    sorted.sort();
    assert_eq!(names, sorted, "schema phải sắp theo tên");
    assert!(names.contains(&"s3b_a") && names.contains(&"s3b_b"));

    let a = schema_of(&t, "s3b_a");
    let tables = strs(&a["tables"]);
    for want in ["big", "orders", "parted", "parted_2024", "we\"ird ünï"] {
        assert!(tables.contains(&want), "{want} không có trong {tables:?}");
    }
    let mut sorted = tables.clone();
    sorted.sort();
    assert_eq!(tables, sorted);
    assert_eq!(a["views"], json!(["orders_mv", "orders_v"]));
    let idx = a["indexes"].as_array().unwrap();
    let idx_names: Vec<&str> = idx.iter().map(|i| i["name"].as_str().unwrap()).collect();
    for want in [
        "orders_part_idx",
        "orders_qty_idx",
        "orders_pkey",
        "orders_code_key",
    ] {
        assert!(idx_names.contains(&want), "{want}: {idx_names:?}");
    }
    let qty = idx.iter().find(|i| i["name"] == "orders_qty_idx").unwrap();
    assert_eq!(qty["table"], "orders");
    assert_eq!(
        a["triggers"],
        json!([{"name": "orders_trg", "table": "orders"}])
    );
    // Schema rỗng vẫn có đủ 4 nhóm.
    let e = schema_of(&t, "s3b_empty");
    for k in ["tables", "views", "indexes", "triggers"] {
        assert_eq!(e[k], json!([]), "{k}");
    }
    assert_eq!(schema_of(&t, "s3b_b")["tables"], json!(["ref"]));
}

#[test]
fn schema_tree_cancel_returns_cancelled_and_connection_stays_usable() {
    let _g = serial();
    let Some(pg) = server("schema_tree_cancel") else {
        return;
    };
    setup(&pg);
    let c = pg.conn();
    let locker = pg.conn();
    let monitor = pg.conn();
    // Khoá pg_trigger: truy vấn trigger của schemaTree (câu cuối) bị chặn tại server.
    locker.exec("BEGIN");
    let r = locker.exec("LOCK TABLE pg_catalog.pg_trigger IN ACCESS EXCLUSIVE MODE");
    assert!(statements(&r)[0]["error"].is_null(), "{r}");
    let id = next_id();
    let conn = c.id;
    let h = std::thread::spawn(move || call_with_id(id, "schemaTree", json!({"connId": conn})));
    wait_until_active(&monitor, "tgisinternal");
    cancel(id);
    let started = Instant::now();
    let r = h.join().unwrap();
    locker.exec("ROLLBACK");
    assert_eq!(err_code(&r), "cancelled", "{r}");
    assert!(started.elapsed() < Duration::from_secs(5));
    // Connection vừa huỷ vẫn dùng được.
    assert_eq!(c.first("select 42"), "42");
    assert!(!tree(&c)["schemas"].as_array().unwrap().is_empty());
}

// ---- tableInfo ----

#[test]
fn table_info_reports_columns_indexes_constraints_and_foreign_keys() {
    let _g = serial();
    let Some(pg) = server("table_info") else {
        return;
    };
    setup(&pg);
    let c = pg.conn();
    let r = info(&c, "s3b_a", "orders");
    let t = ok(&r);

    let cols = t["columns"].as_array().unwrap();
    let col = |n: &str| cols.iter().find(|c| c["name"] == n).unwrap();
    assert_eq!(cols.len(), 5);
    assert_eq!(cols[0]["cid"], 0);
    assert_eq!(cols[0]["name"], "a");
    assert_eq!(col("a")["type"], "integer");
    assert_eq!(col("a")["pk"], 1);
    assert_eq!(col("b")["pk"], 2);
    assert_eq!(col("a")["notNull"], true);
    assert_eq!(col("code")["type"], "character varying(20)");
    assert_eq!(col("code")["defaultValue"], "'x'::character varying");
    assert_eq!(col("code")["pk"], 0);
    assert_eq!(col("qty")["notNull"], false);
    assert!(col("qty")["defaultValue"].is_null());

    let idx = t["indexes"].as_array().unwrap();
    let ix = |n: &str| {
        idx.iter()
            .find(|i| i["name"] == n)
            .unwrap_or_else(|| panic!("{n}: {idx:?}"))
    };
    assert_eq!(ix("orders_pkey")["origin"], "pk");
    assert_eq!(ix("orders_pkey")["unique"], true);
    assert_eq!(ix("orders_pkey")["columns"], json!(["a", "b"]));
    assert_eq!(ix("orders_code_key")["origin"], "u");
    assert_eq!(ix("orders_qty_idx")["origin"], "c");
    assert_eq!(ix("orders_qty_idx")["partial"], false);
    assert_eq!(ix("orders_part_idx")["partial"], true);
    let names: Vec<&str> = idx.iter().map(|i| i["name"].as_str().unwrap()).collect();
    let mut sorted = names.clone();
    sorted.sort();
    assert_eq!(names, sorted);

    let cons = t["constraints"].as_array().unwrap();
    let kinds: Vec<(&str, &str)> = cons
        .iter()
        .map(|c| (c["kind"].as_str().unwrap(), c["name"].as_str().unwrap()))
        .collect();
    assert!(kinds.contains(&("PRIMARY KEY", "orders_pkey")), "{kinds:?}");
    assert!(kinds.contains(&("UNIQUE", "orders_code_key")), "{kinds:?}");
    let check = cons.iter().find(|c| c["kind"] == "CHECK").unwrap();
    assert!(
        check["expression"].as_str().unwrap().contains("qty > 0"),
        "{check}"
    );
    let pk = cons.iter().find(|c| c["kind"] == "PRIMARY KEY").unwrap();
    assert_eq!(pk["columns"], json!(["a", "b"]));
    assert!(pk["expression"].is_null());

    let fks = t["foreignKeys"].as_array().unwrap();
    assert_eq!(fks.len(), 1);
    assert_eq!(fks[0]["columns"], json!(["ref_id"]));
    assert_eq!(fks[0]["refTable"], "s3b_b.ref");
    assert_eq!(fks[0]["refColumns"], json!(["id"]));
    assert_eq!(fks[0]["onDelete"], "CASCADE");
    assert_eq!(fks[0]["onUpdate"], "NO ACTION");
}

#[test]
fn table_info_ddl_covers_tables_partitions_views_and_quoting() {
    let _g = serial();
    let Some(pg) = server("table_info_ddl") else {
        return;
    };
    setup(&pg);
    let c = pg.conn();
    let ddl = |s: &str, t: &str| ok(&info(&c, s, t))["ddl"].as_str().unwrap().to_owned();

    let d = ddl("s3b_a", "orders");
    assert!(d.starts_with("CREATE TABLE \"s3b_a\".\"orders\" ("), "{d}");
    assert!(d.contains("CONSTRAINT"), "{d}");
    assert!(d.contains("NOT NULL"), "{d}");
    assert!(d.contains("DEFAULT 'x'::character varying"), "{d}");
    assert!(d.contains("CREATE INDEX orders_qty_idx"), "{d}");
    assert!(d.contains("CREATE TRIGGER orders_trg"), "{d}");
    // Index của ràng buộc không lặp ngoài CREATE TABLE.
    assert!(!d.contains("CREATE UNIQUE INDEX orders_pkey"), "{d}");
    // Khoá chính đứng trước.
    assert!(
        d.find("orders_pkey").unwrap() < d.find("orders_code_key").unwrap(),
        "{d}"
    );

    let d = ddl("s3b_a", "parted");
    assert!(d.contains("PARTITION BY RANGE (d)"), "{d}");
    assert!(ddl("s3b_a", "orders_v").starts_with("CREATE VIEW \"s3b_a\".\"orders_v\" AS\n"));
    let m = ddl("s3b_a", "orders_mv");
    assert!(
        m.starts_with("CREATE MATERIALIZED VIEW \"s3b_a\".\"orders_mv\" AS\n"),
        "{m}"
    );
    assert!(m.ends_with(';') && !m.ends_with(";;"), "{m}");

    let d = ddl("s3b_a", "we\"ird ünï");
    assert!(
        d.starts_with("CREATE TABLE \"s3b_a\".\"we\"\"ird ünï\" ("),
        "{d}"
    );
    assert!(d.contains("\"c\"\"ol\" integer"), "{d}");
}

#[test]
fn table_info_missing_relation_is_table_not_found_and_does_not_inject() {
    let _g = serial();
    let Some(pg) = server("table_info_missing") else {
        return;
    };
    setup(&pg);
    let c = pg.conn();
    assert_eq!(err_code(&info(&c, "s3b_a", "nope")), "tableNotFound");
    assert_eq!(err_code(&info(&c, "nope", "orders")), "tableNotFound");
    // Tên có dấu nháy không phá câu SQL (tham số hoá): chỉ là không tìm thấy.
    assert_eq!(
        err_code(&info(&c, "s3b_a", "orders' OR '1'='1")),
        "tableNotFound"
    );
    assert_eq!(err_code(&rows(&c, "s3b_a", "nope", 10)), "tableNotFound");
    // Index không phải table/view.
    assert_eq!(err_code(&info(&c, "s3b_a", "orders_pkey")), "tableNotFound");
    assert_eq!(c.first("select 1"), "1");
}

// ---- tableRows ----

#[test]
fn table_rows_pages_through_a_large_table_with_a_cursor() {
    let _g = serial();
    let Some(pg) = server("table_rows_big") else {
        return;
    };
    setup(&pg);
    let c = pg.conn();
    let r = rows(&c, "s3b_a", "big", 10_000);
    let st = ok(&r);
    assert_eq!(st["kind"], "rows");
    assert_eq!(st["rows"].as_array().unwrap().len(), 10_000);
    assert_eq!(st["done"], false);
    let cursor = st["cursorId"].as_u64().unwrap();
    let mut total = 10_000;
    loop {
        let r = c.fetch_page(cursor, 10_000, MAX_BYTES);
        let f = ok(&r);
        total += f["rows"].as_array().unwrap().len();
        if f["done"] == true {
            break;
        }
    }
    assert_eq!(total, 25_000);
}

/// Hồi quy lỗi người dùng báo: bảng đúng `pageSize` dòng phải `done` ngay, không giữ cursor.
#[test]
fn table_rows_of_exactly_page_size_rows_is_done_without_a_cursor() {
    let _g = serial();
    let Some(pg) = server("table_rows_exact") else {
        return;
    };
    setup(&pg);
    let c = pg.conn();
    ok(&c.exec("drop table if exists s3b_a.ten_rows"));
    ok(&c.exec("create table s3b_a.ten_rows as select x as id from generate_series(1,10) x"));
    let r = rows(&c, "s3b_a", "ten_rows", 10);
    ok(&c.exec("drop table s3b_a.ten_rows"));
    let st = ok(&r);
    assert_eq!(st["rows"].as_array().unwrap().len(), 10, "{st}");
    assert_eq!(st["done"], true, "{st}");
    assert!(st["cursorId"].is_null(), "{st}");
}

#[test]
fn table_rows_works_on_views_small_tables_and_quoted_names() {
    let _g = serial();
    let Some(pg) = server("table_rows_misc") else {
        return;
    };
    setup(&pg);
    let c = pg.conn();
    let r = rows(&c, "s3b_a", "orders_v", 10);
    assert_eq!(ok(&r)["done"], true);
    let r = rows(&c, "s3b_a", "we\"ird ünï", 10);
    assert_eq!(ok(&r)["rows"], json!([["7"]]));
    assert_eq!(ok(&r)["columns"][0]["name"], "c\"ol");
    assert_eq!(ok(&r)["done"], true);
    assert!(ok(&r)["cursorId"].is_null());
    // Tên chứa dấu nháy kép không chèn được SQL.
    let r = rows(&c, "s3b_a", "big\" WHERE false --", 10);
    assert_eq!(err_code(&r), "tableNotFound");
}

#[test]
fn table_rows_cancel_returns_cancelled_and_connection_stays_usable() {
    let _g = serial();
    let Some(pg) = server("table_rows_cancel") else {
        return;
    };
    setup(&pg);
    let c = pg.conn();
    let monitor = pg.conn();
    let m = marker("s3b_slowv");
    let table = format!("slow_{m}");
    let view = format!("s3b_a.{table}");
    let r = c.exec(&format!(
        "CREATE VIEW {view} AS SELECT pg_sleep(30)::text AS slept, '{m}'::text AS tag"
    ));
    assert!(statements(&r)[0]["error"].is_null(), "{r}");
    let id = next_id();
    let conn = c.id;
    let t2 = table.clone();
    let h = std::thread::spawn(move || {
        call_with_id(
            id,
            "tableRows",
            json!({"connId": conn, "schema": "s3b_a", "table": t2, "pageSize": 10, "maxPageBytes": MAX_BYTES}),
        )
    });
    wait_until_active(&monitor, &m);
    cancel(id);
    let started = Instant::now();
    let r = h.join().unwrap();
    assert_eq!(err_code(&r), "cancelled", "{r}");
    assert!(started.elapsed() < Duration::from_secs(5));
    assert_eq!(c.first("select 1"), "1");
    c.exec(&format!("DROP VIEW {view}"));
}
