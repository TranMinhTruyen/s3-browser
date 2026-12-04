//! Test tích hợp `listDatabases`, `schemaTree`, `tableInfo`, `tableRows` của SQL Server với server
//! thật (`s3b-test-mssql`, 2022). Không có server thì `skip_or_fail` (xem `mssql_common`).
//!
//! Fixture dựng một lần: database `s3b_nav` (xoá và tạo lại) với schema `s3b_a`, `s3b_b`,
//! `s3b_empty`; `dbo` để trống. Test mở connection tới `s3b_nav` và chỉ đọc fixture; test cần bảng
//! riêng tự tạo và xoá đối tượng có tên duy nhất.

mod common;
mod mssql_common;

use common::*;
use mssql_common::*;
use serde_json::{Value, json};
use std::sync::OnceLock;
use std::time::{Duration, Instant};

static FIXTURE: OnceLock<()> = OnceLock::new();

const DB: &str = "s3b_nav";

/// Chạy trên database `s3b_nav` (mỗi câu một batch vì `CREATE VIEW/TRIGGER` phải đứng một mình).
const FIXTURE_SQL: &[&str] = &[
    "CREATE SCHEMA s3b_a",
    "CREATE SCHEMA s3b_b",
    "CREATE SCHEMA s3b_empty",
    "CREATE TABLE s3b_b.ref (id int PRIMARY KEY)",
    "CREATE TABLE s3b_a.parent (pa int NOT NULL, pb int NOT NULL, PRIMARY KEY (pa, pb))",
    "CREATE TABLE s3b_a.orders (
        a int NOT NULL, b int NOT NULL,
        code nvarchar(20) NOT NULL CONSTRAINT df_code DEFAULT ('x'),
        qty int NULL,
        price decimal(10,2) NULL,
        blob varbinary(max) NULL,
        note nvarchar(max) NULL,
        pa int NULL, pb int NULL,
        ref_id int NULL,
        CONSTRAINT pk_orders PRIMARY KEY (a, b),
        CONSTRAINT uq_orders_code UNIQUE (code),
        CONSTRAINT ck_qty CHECK (qty > 0),
        CONSTRAINT fk_multi FOREIGN KEY (pa, pb) REFERENCES s3b_a.parent (pa, pb) ON DELETE CASCADE,
        CONSTRAINT fk_other FOREIGN KEY (ref_id) REFERENCES s3b_b.ref (id) ON DELETE SET NULL ON UPDATE CASCADE
    )",
    "CREATE INDEX ix_qty ON s3b_a.orders (qty)",
    "CREATE INDEX ix_part ON s3b_a.orders (qty) WHERE qty > 10",
    "CREATE INDEX ix_incl ON s3b_a.orders (code) INCLUDE (note)",
    "CREATE TRIGGER s3b_a.trg_orders ON s3b_a.orders AFTER INSERT AS SET NOCOUNT ON",
    "CREATE VIEW s3b_a.orders_v AS SELECT a, b FROM s3b_a.orders",
    "CREATE TABLE s3b_a.[we]]ird ünï] ([c]]ol] int)",
    "INSERT INTO s3b_a.[we]]ird ünï] VALUES (7)",
    "SELECT TOP (25000) CAST(ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) AS int) AS id INTO s3b_a.big FROM sys.all_objects a CROSS JOIN sys.all_objects b",
];

/// Kết nối tới `s3b_nav`; dựng lại database nếu là lần đầu của tiến trình.
fn conn_to_fixture(s: &Server) -> Conn {
    FIXTURE.get_or_init(|| {
        let m = s.conn();
        for sql in [
            "IF DB_ID('s3b_nav') IS NOT NULL ALTER DATABASE s3b_nav SET SINGLE_USER WITH ROLLBACK IMMEDIATE",
            "IF DB_ID('s3b_nav') IS NOT NULL DROP DATABASE s3b_nav",
            "CREATE DATABASE s3b_nav",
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

mssql! {
    // ---- listDatabases ----

    fn list_databases_has_master_and_the_test_database_sorted(s: &Server) {
        let c = conn_to_fixture(s);
        let r = call("listDatabases", json!({"connId": c.id}));
        let list = strs(&ok(&r)["databases"]);
        for want in ["master", DB] {
            assert!(list.contains(&want), "{want} không có trong {list:?}");
        }
        let mut sorted = list.clone();
        sorted.sort_unstable();
        assert_eq!(list, sorted, "database phải sắp theo tên");
    }

    fn list_databases_unknown_connection_is_conn_not_found_and_repeat_works(s: &Server) {
        let r = call("listDatabases", json!({"connId": u64::MAX}));
        assert_eq!(err_code(&r), "connNotFound");
        let c = s.conn();
        assert_eq!(c.first("SELECT 1"), "1");
        ok(&call("listDatabases", json!({"connId": c.id})));
        ok(&call("listDatabases", json!({"connId": c.id})));
        assert_eq!(c.first("SELECT 2"), "2");
    }

    // ---- schemaTree ----

    fn schema_tree_has_dbo_and_populated_schemas_but_not_system_or_empty_ones(s: &Server) {
        let c = conn_to_fixture(s);
        let t = tree(&c);
        let names: Vec<&str> = t["schemas"]
            .as_array()
            .unwrap()
            .iter()
            .map(|n| n["name"].as_str().unwrap())
            .collect();
        assert_eq!(names, ["dbo", "s3b_a", "s3b_b"], "{t}");
        // `dbo` luôn có dù không có đối tượng, đủ 4 nhóm.
        let dbo = schema_of(&t, "dbo");
        for k in ["tables", "views", "indexes", "triggers"] {
            assert_eq!(dbo[k], json!([]), "dbo.{k}");
        }
        let a = schema_of(&t, "s3b_a");
        let tables = strs(&a["tables"]);
        for want in ["big", "orders", "parent", "we]ird ünï"] {
            assert!(tables.contains(&want), "{want} không có trong {tables:?}");
        }
        let mut sorted = tables.clone();
        sorted.sort_unstable();
        assert_eq!(tables, sorted);
        assert_eq!(a["views"], json!(["orders_v"]));
        let idx: Vec<(&str, &str)> = a["indexes"]
            .as_array()
            .unwrap()
            .iter()
            .map(|i| (i["name"].as_str().unwrap(), i["table"].as_str().unwrap()))
            .collect();
        for want in ["pk_orders", "uq_orders_code", "ix_qty", "ix_part", "ix_incl"] {
            assert!(idx.contains(&(want, "orders")), "{want}: {idx:?}");
        }
        assert_eq!(a["triggers"], json!([{"name": "trg_orders", "table": "orders"}]));
        assert_eq!(schema_of(&t, "s3b_b")["tables"], json!(["ref"]));
    }

    fn schema_tree_only_lists_the_connection_database(s: &Server) {
        // Connection tới master không thấy schema của s3b_nav.
        let _ = conn_to_fixture(s);
        let c = s.conn();
        let t = tree(&c);
        let names: Vec<&str> = t["schemas"]
            .as_array()
            .unwrap()
            .iter()
            .map(|n| n["name"].as_str().unwrap())
            .collect();
        assert!(!names.contains(&"s3b_a"), "{names:?}");
        assert!(names.contains(&"dbo"), "{names:?}");
        assert!(!names.contains(&"sys") && !names.contains(&"INFORMATION_SCHEMA"));
    }

    fn schema_tree_unknown_connection_is_conn_not_found(s: &Server) {
        let _ = s;
        let r = call("schemaTree", json!({"connId": u64::MAX}));
        assert_eq!(err_code(&r), "connNotFound");
    }

    // ---- tableInfo ----

    fn table_info_reports_columns_indexes_constraints_and_foreign_keys(s: &Server) {
        let c = conn_to_fixture(s);
        let r = info(&c, "s3b_a", "orders");
        let t = ok(&r);

        let cols = t["columns"].as_array().unwrap();
        let col = |n: &str| cols.iter().find(|c| c["name"] == n).unwrap();
        assert_eq!(cols.len(), 10);
        assert_eq!(cols[0]["cid"], 0);
        assert_eq!(cols[0]["name"], "a");
        assert_eq!(cols[9]["name"], "ref_id");
        assert_eq!(col("a")["type"], "int");
        assert_eq!(col("code")["type"], "nvarchar(20)");
        assert_eq!(col("price")["type"], "decimal(10,2)");
        assert_eq!(col("blob")["type"], "varbinary(max)");
        assert_eq!(col("note")["type"], "nvarchar(max)");
        assert_eq!(col("a")["pk"], 1);
        assert_eq!(col("b")["pk"], 2);
        assert_eq!(col("code")["pk"], 0);
        assert_eq!(col("a")["notNull"], true);
        assert_eq!(col("qty")["notNull"], false);
        assert!(col("code")["defaultValue"].as_str().unwrap().contains('x'), "{}", col("code"));
        assert!(col("qty")["defaultValue"].is_null());

        let idx = t["indexes"].as_array().unwrap();
        let ix = |n: &str| {
            idx.iter()
                .find(|i| i["name"] == n)
                .unwrap_or_else(|| panic!("{n}: {idx:?}"))
        };
        assert_eq!(ix("pk_orders")["origin"], "pk");
        assert_eq!(ix("pk_orders")["unique"], true);
        assert_eq!(ix("pk_orders")["columns"], json!(["a", "b"]));
        assert_eq!(ix("uq_orders_code")["origin"], "u");
        assert_eq!(ix("ix_qty")["origin"], "c");
        assert_eq!(ix("ix_qty")["unique"], false);
        assert_eq!(ix("ix_qty")["partial"], false);
        assert_eq!(ix("ix_part")["partial"], true);
        // Cột INCLUDE không thuộc khoá index.
        assert_eq!(ix("ix_incl")["columns"], json!(["code"]));

        let cons = t["constraints"].as_array().unwrap();
        let find = |kind: &str, name: &str| {
            cons.iter()
                .find(|c| c["kind"] == kind && c["name"] == name)
                .unwrap_or_else(|| panic!("{kind} {name}: {cons:?}"))
        };
        let pk = find("PRIMARY KEY", "pk_orders");
        assert_eq!(pk["columns"], json!(["a", "b"]));
        assert!(pk["expression"].is_null());
        assert_eq!(find("UNIQUE", "uq_orders_code")["columns"], json!(["code"]));
        let check = find("CHECK", "ck_qty")["expression"].as_str().unwrap();
        // SQL Server chuẩn hoá thành `([qty]>(0))`.
        assert!(check.contains("[qty]") && check.contains(">(0)"), "{check}");

        let fks = t["foreignKeys"].as_array().unwrap();
        assert_eq!(fks.len(), 2, "{fks:?}");
        let fk = |cols: Value| fks.iter().find(|f| f["columns"] == cols).unwrap_or_else(|| panic!("{cols}: {fks:?}"));
        // FK nhiều cột giữ đúng thứ tự cột cả hai phía; cùng schema thì refTable trần.
        let multi = fk(json!(["pa", "pb"]));
        assert_eq!(multi["refTable"], "parent");
        assert_eq!(multi["refColumns"], json!(["pa", "pb"]));
        assert_eq!(multi["onDelete"], "CASCADE");
        assert_eq!(multi["onUpdate"], "NO ACTION");
        // Khác schema: `schema.table`.
        let other = fk(json!(["ref_id"]));
        assert_eq!(other["refTable"], "s3b_b.ref");
        assert_eq!(other["refColumns"], json!(["id"]));
        assert_eq!(other["onDelete"], "SET NULL");
        assert_eq!(other["onUpdate"], "CASCADE");
        let mut ids: Vec<i64> = fks.iter().map(|f| f["id"].as_i64().unwrap()).collect();
        ids.sort_unstable();
        assert_eq!(ids, [0, 1]);
    }

    fn table_info_ddl_is_null_for_tables_and_the_definition_for_views(s: &Server) {
        let c = conn_to_fixture(s);
        let r = info(&c, "s3b_a", "orders");
        assert!(ok(&r)["ddl"].is_null(), "{r}");
        let r = info(&c, "s3b_a", "orders_v");
        let t = ok(&r);
        assert!(t["ddl"].as_str().unwrap().contains("CREATE VIEW"), "{t}");
        assert_eq!(t["columns"].as_array().unwrap().len(), 2);
        assert!(t["columns"].as_array().unwrap().iter().all(|c| c["pk"] == 0));
        assert_eq!(t["foreignKeys"], json!([]));
        // Tên có `]`.
        let r = info(&c, "s3b_a", "we]ird ünï");
        assert_eq!(ok(&r)["columns"][0]["name"], "c]ol");
        assert!(ok(&r)["ddl"].is_null());
    }

    fn table_info_missing_relation_is_table_not_found_and_does_not_inject(s: &Server) {
        let c = conn_to_fixture(s);
        assert_eq!(err_code(&info(&c, "s3b_a", "nope")), "tableNotFound");
        assert_eq!(err_code(&info(&c, "nope", "orders")), "tableNotFound");
        assert_eq!(err_code(&info(&c, "s3b_a", "orders' OR '1'='1")), "tableNotFound");
        assert_eq!(err_code(&info(&c, "s3b_a", "orders] WHERE 1=0 --")), "tableNotFound");
        assert_eq!(err_code(&rows(&c, "s3b_a", "nope", 10)), "tableNotFound");
        // Index không phải table/view.
        assert_eq!(err_code(&info(&c, "s3b_a", "ix_qty")), "tableNotFound");
        assert_eq!(c.first("SELECT 1"), "1");
    }

    fn table_info_unknown_connection_is_conn_not_found(s: &Server) {
        let _ = s;
        let r = info(&Conn { id: u64::MAX }, "dbo", "t");
        assert_eq!(err_code(&r), "connNotFound");
    }

    // ---- tableRows ----

    fn table_rows_pages_through_a_large_table_with_a_cursor(s: &Server) {
        let c = conn_to_fixture(s);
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
        // Đọc hết cursor thì phiên vẫn sạch: không có thông báo "connection was reset".
        let r = c.exec("SELECT 1");
        assert!(!is_reset_notice(&r), "{r}");
        assert_eq!(first_cell(&r), "1");
    }

    fn table_rows_of_exactly_page_size_rows_is_done_without_a_cursor(s: &Server) {
        let c = conn_to_fixture(s);
        let name = marker("nav_ten");
        ok(&c.exec(&format!("CREATE TABLE s3b_a.{name} (id int)")));
        ok(&c.exec(&format!(
            "INSERT INTO s3b_a.{name} VALUES (1),(2),(3),(4),(5),(6),(7),(8),(9),(10)"
        )));
        let r = rows(&c, "s3b_a", &name, 10);
        ok(&c.exec(&format!("DROP TABLE s3b_a.{name}")));
        let st = ok(&r);
        assert_eq!(st["rows"].as_array().unwrap().len(), 10, "{st}");
        assert_eq!(st["done"], true, "{st}");
        assert!(st["cursorId"].is_null(), "{st}");
    }

    fn table_rows_works_on_views_and_bracket_names(s: &Server) {
        let c = conn_to_fixture(s);
        let r = rows(&c, "s3b_a", "orders_v", 10);
        assert_eq!(ok(&r)["done"], true);
        assert_eq!(ok(&r)["columns"].as_array().unwrap().len(), 2);
        let r = rows(&c, "s3b_a", "we]ird ünï", 10);
        assert_eq!(ok(&r)["rows"], json!([["7"]]));
        assert_eq!(ok(&r)["columns"][0]["name"], "c]ol");
        assert_eq!(ok(&r)["done"], true);
        assert!(ok(&r)["cursorId"].is_null());
        // Tên chứa `]` không chèn được SQL.
        let r = rows(&c, "s3b_a", "big] WHERE 1=0 --", 10);
        assert_eq!(err_code(&r), "tableNotFound");
    }

    fn table_rows_cancel_returns_cancelled_and_connection_stays_usable(s: &Server) {
        let _ = conn_to_fixture(s);
        let monitor = s.conn();
        let m = marker("nav_slow");
        // View tạm nằm trong database riêng `m` để không lẫn vào fixture `s3b_nav` dùng chung
        // (các test song song đếm view/bảng của nó).
        ok(&monitor.exec(&format!("CREATE DATABASE {m}")));
        let c = s.conn_with("disable", json!({"database": m}));
        // View đếm tích 3 bản của bảng 25.000 dòng: không bao giờ xong trong thời gian test, không tốn RAM.
        let r = c.exec(&format!(
            "CREATE VIEW dbo.{m} AS SELECT COUNT_BIG(*) AS n, '{m}' AS tag FROM {DB}.s3b_a.big a, {DB}.s3b_a.big b, {DB}.s3b_a.big d"
        ));
        assert!(statements(&r)[0]["error"].is_null(), "{r}");
        let id = next_id();
        let conn = c.id;
        let t2 = m.clone();
        let h = std::thread::spawn(move || {
            call_with_id(
                id,
                "tableRows",
                json!({"connId": conn, "schema": "dbo", "table": t2, "pageSize": 10, "maxPageBytes": MAX_BYTES}),
            )
        });
        wait_until_active(&monitor, &m);
        cancel(id);
        let started = Instant::now();
        let r = h.join().unwrap();
        assert_eq!(err_code(&r), "cancelled", "{r}");
        assert!(started.elapsed() < Duration::from_secs(10));
        // Sau huỷ driver nối lại phiên sạch im lặng hoặc báo reset đúng một lần; câu sau chạy được.
        let r2 = c.exec("SELECT 1");
        let r2 = if is_reset_notice(&r2) { c.exec("SELECT 1") } else { r2 };
        assert_eq!(first_cell(&r2), "1");
        drop(c);
        monitor.exec(&format!(
            "ALTER DATABASE {m} SET SINGLE_USER WITH ROLLBACK IMMEDIATE"
        ));
        monitor.exec(&format!("DROP DATABASE {m}"));
    }

    // ---- hồi quy: execute/fetch không đổi ----

    fn execute_and_fetch_still_work_after_metadata_calls(s: &Server) {
        let c = conn_to_fixture(s);
        ok(&call("listDatabases", json!({"connId": c.id})));
        let _ = tree(&c);
        let _ = info(&c, "s3b_a", "orders");
        let r = c.exec_page("SELECT id FROM s3b_a.big ORDER BY id", 100, MAX_BYTES);
        let st = &ok(&r)["statements"][0];
        assert_eq!(st["rows"].as_array().unwrap().len(), 100);
        let cursor = st["cursorId"].as_u64().unwrap();
        let f = c.fetch_page(cursor, 100, MAX_BYTES);
        assert_eq!(ok(&f)["rows"][0], json!(["101"]));
    }
}
