//! Test tích hợp `listDatabases`, `schemaTree`, `tableInfo`, `tableRows` của MySQL và MariaDB với
//! server thật (`s3b-test-mysql`, `s3b-test-mariadb`). Không có server thì `skip_or_fail` (xem
//! `my_common`). Mỗi test chạy cho cả hai server (macro `both!`).
//!
//! Fixture dựng một lần cho mỗi server: bảng `nav_*` trong database `s3b` và database phụ
//! `s3b_nav_ref` (để có khoá ngoại sang database khác). Test chỉ đọc fixture; test cần bảng riêng
//! tự tạo và xoá bảng có tên duy nhất.

mod common;
mod my_common;

use common::*;
use my_common::*;
use serde_json::{Value, json};
use std::sync::OnceLock;
use std::time::{Duration, Instant};

static FIXTURE_MYSQL: OnceLock<()> = OnceLock::new();
static FIXTURE_MARIADB: OnceLock<()> = OnceLock::new();

/// Phần đầu (xoá và tạo database phụ) rồi tới bảng của `s3b`. Thứ tự drop đi từ bảng con tới bảng cha.
const FIXTURE_SQL: &[&str] = &[
    "DROP VIEW IF EXISTS nav_orders_v",
    "DROP TABLE IF EXISTS nav_orders",
    "DROP TABLE IF EXISTS nav_parent",
    "DROP TABLE IF EXISTS `we``ird ünï`",
    "DROP TABLE IF EXISTS nav_big",
    "DROP TABLE IF EXISTS nav_chk_a",
    "DROP TABLE IF EXISTS nav_chk_b",
    "DROP TABLE IF EXISTS nav_chk_c",
    "DROP TABLE IF EXISTS nav_chk_e",
    "DROP DATABASE IF EXISTS s3b_nav_ref",
    "CREATE DATABASE s3b_nav_ref",
    "CREATE TABLE s3b_nav_ref.ref (id int PRIMARY KEY)",
    "CREATE TABLE nav_parent (pa int NOT NULL, pb int NOT NULL, PRIMARY KEY (pa, pb))",
    "CREATE TABLE nav_orders (
        a int NOT NULL, b int NOT NULL,
        code varchar(20) NOT NULL DEFAULT 'x',
        qty int,
        pa int, pb int,
        ref_id int,
        PRIMARY KEY (a, b),
        UNIQUE KEY nav_orders_code (code),
        KEY nav_qty_idx (qty),
        CONSTRAINT nav_chk CHECK (qty > 0),
        CONSTRAINT nav_fk_multi FOREIGN KEY (pa, pb) REFERENCES nav_parent (pa, pb) ON DELETE CASCADE,
        CONSTRAINT nav_fk_other FOREIGN KEY (ref_id) REFERENCES s3b_nav_ref.ref (id) ON UPDATE SET NULL
    )",
    "CREATE TRIGGER nav_trg BEFORE INSERT ON nav_orders FOR EACH ROW SET NEW.code = NEW.code",
    "CREATE VIEW nav_orders_v AS SELECT a, b FROM nav_orders",
    "CREATE TABLE `we``ird ünï` (`c``ol` int)",
    "INSERT INTO `we``ird ünï` VALUES (7)",
    "CREATE TABLE nav_big (id int PRIMARY KEY)",
    // CHECK không tên ở hai bảng, và CHECK cấp cột cùng tên cột `price` ở hai bảng khác: MariaDB đặt tên
    // theo bảng nên tên trùng nhau giữa các bảng (B1 của vòng review 1).
    "CREATE TABLE nav_chk_a (x int, CHECK (x > 0))",
    "CREATE TABLE nav_chk_b (y int, CHECK (y < 5))",
    "CREATE TABLE nav_chk_c (price int CHECK (price > 0))",
    "CREATE TABLE nav_chk_e (price int CHECK (price < 100))",
];

/// Dựng fixture một lần cho server `s` (các test cùng server chờ nhau ở `get_or_init`).
fn setup(s: &Server) {
    let cell = if s.is_mariadb() {
        &FIXTURE_MARIADB
    } else {
        &FIXTURE_MYSQL
    };
    cell.get_or_init(|| {
        let c = s.conn();
        // Trigger cũ nằm trong database `s3b` và bị xoá cùng bảng; không cần DROP riêng.
        for sql in FIXTURE_SQL {
            let r = c.exec(sql);
            let st = &statements(&r)[0];
            assert!(st["error"].is_null(), "{sql}: {st}");
        }
        allow_deep_recursion(s, &c);
        let r = c.exec(&format!(
            "INSERT INTO nav_big (id) SELECT x FROM ({}) q",
            series_my(25_000)
        ));
        let st = &statements(&r)[0];
        assert!(st["error"].is_null(), "nav_big: {st}");
    });
}

fn tree(c: &Conn) -> Value {
    ok(&call("schemaTree", json!({"connId": c.id}))).clone()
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

both! {
    // ---- listDatabases ----

    fn list_databases_is_sorted_and_has_the_test_databases(s: &Server) {
        setup(s);
        let c = s.conn();
        let r = call("listDatabases", json!({"connId": c.id}));
        let list = strs(&ok(&r)["databases"]);
        for want in ["s3b", "s3b_nav_ref", "information_schema"] {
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
        assert_eq!(c.first("select 1"), "1");
        ok(&call("listDatabases", json!({"connId": c.id})));
        ok(&call("listDatabases", json!({"connId": c.id})));
        assert_eq!(c.first("select 2"), "2");
    }

    // ---- schemaTree ----

    fn schema_tree_is_one_node_for_the_current_database_with_all_groups(s: &Server) {
        setup(s);
        let c = s.conn();
        let t = tree(&c);
        let schemas = t["schemas"].as_array().unwrap();
        assert_eq!(schemas.len(), 1, "{t}");
        let n = &schemas[0];
        assert_eq!(n["name"], "s3b");
        let tables = strs(&n["tables"]);
        for want in ["nav_big", "nav_orders", "nav_parent", "we`ird ünï"] {
            assert!(tables.contains(&want), "{want} không có trong {tables:?}");
        }
        assert!(!tables.contains(&"nav_orders_v"), "view lọt vào tables");
        assert!(strs(&n["views"]).contains(&"nav_orders_v"), "{n}");
        let idx: Vec<(&str, &str)> = n["indexes"]
            .as_array()
            .unwrap()
            .iter()
            .map(|i| (i["name"].as_str().unwrap(), i["table"].as_str().unwrap()))
            .collect();
        for want in [
            ("PRIMARY", "nav_orders"),
            ("nav_orders_code", "nav_orders"),
            ("nav_qty_idx", "nav_orders"),
        ] {
            assert!(idx.contains(&want), "{want:?} không có trong {idx:?}");
        }
        let trg: Vec<&Value> = n["triggers"]
            .as_array()
            .unwrap()
            .iter()
            .filter(|t| t["name"] == "nav_trg")
            .collect();
        assert_eq!(trg.len(), 1, "{n}");
        assert_eq!(trg[0]["table"], "nav_orders");
    }

    fn schema_tree_follows_use_and_empty_database_has_four_empty_groups(s: &Server) {
        setup(s);
        let c = s.conn();
        ok(&c.exec("DROP DATABASE IF EXISTS s3b_nav_empty"));
        ok(&c.exec("CREATE DATABASE s3b_nav_empty"));
        ok(&c.exec("USE s3b_nav_empty"));
        let t = tree(&c);
        ok(&c.exec("DROP DATABASE s3b_nav_empty"));
        let n = &t["schemas"][0];
        assert_eq!(n["name"], "s3b_nav_empty", "{t}");
        for k in ["tables", "views", "indexes", "triggers"] {
            assert_eq!(n[k], json!([]), "{k}");
        }
        // Database khác: chỉ thấy bảng của nó.
        let c = s.conn();
        ok(&c.exec("USE s3b_nav_ref"));
        let t = tree(&c);
        assert_eq!(t["schemas"][0]["name"], "s3b_nav_ref");
        assert_eq!(t["schemas"][0]["tables"], json!(["ref"]));
    }

    fn schema_tree_without_a_selected_database_is_an_empty_node(s: &Server) {
        // Mở không có `database` thì `DATABASE()` NULL: một node tên rỗng, không lỗi.
        let c = s.conn_with("disable", json!({"database": null}));
        let t = tree(&c);
        assert_eq!(t["schemas"].as_array().unwrap().len(), 1, "{t}");
        assert_eq!(t["schemas"][0]["name"], "");
        assert_eq!(t["schemas"][0]["tables"], json!([]));
        assert_eq!(c.first("select 1"), "1");
    }

    fn schema_tree_unknown_connection_is_conn_not_found(s: &Server) {
        let _ = s;
        let r = call("schemaTree", json!({"connId": u64::MAX}));
        assert_eq!(err_code(&r), "connNotFound");
    }

    // ---- tableInfo ----

    fn table_info_reports_columns_indexes_constraints_and_foreign_keys(s: &Server) {
        setup(s);
        let c = s.conn();
        let r = info(&c, "s3b", "nav_orders");
        let t = ok(&r);

        let cols = t["columns"].as_array().unwrap();
        let col = |n: &str| cols.iter().find(|c| c["name"] == n).unwrap();
        assert_eq!(cols.len(), 7);
        assert_eq!(cols[0]["cid"], 0);
        assert_eq!(cols[0]["name"], "a");
        assert_eq!(cols[6]["cid"], 6);
        // MariaDB cũ ghi `int(11)`, MySQL 8 ghi `int`.
        assert!(col("a")["type"].as_str().unwrap().starts_with("int"), "{}", col("a"));
        assert_eq!(col("code")["type"], "varchar(20)");
        assert_eq!(col("a")["pk"], 1);
        assert_eq!(col("b")["pk"], 2);
        assert_eq!(col("code")["pk"], 0);
        assert_eq!(col("a")["notNull"], true);
        assert_eq!(col("qty")["notNull"], false);
        // MariaDB trả `'x'` (chữ SQL), MySQL trả `x`.
        assert_eq!(col("code")["defaultValue"].as_str().unwrap().trim_matches('\''), "x");
        assert!(col("qty")["defaultValue"].is_null() || col("qty")["defaultValue"] == "NULL");

        let idx = t["indexes"].as_array().unwrap();
        let ix = |n: &str| {
            idx.iter()
                .find(|i| i["name"] == n)
                .unwrap_or_else(|| panic!("{n}: {idx:?}"))
        };
        assert_eq!(ix("PRIMARY")["origin"], "pk");
        assert_eq!(ix("PRIMARY")["unique"], true);
        assert_eq!(ix("PRIMARY")["columns"], json!(["a", "b"]));
        assert_eq!(ix("nav_orders_code")["origin"], "u");
        assert_eq!(ix("nav_orders_code")["unique"], true);
        assert_eq!(ix("nav_qty_idx")["origin"], "c");
        assert_eq!(ix("nav_qty_idx")["unique"], false);
        assert_eq!(ix("nav_qty_idx")["partial"], false);
        // Index tự tạo cho khoá ngoại nhiều cột giữ đúng thứ tự cột.
        assert_eq!(ix("nav_fk_multi")["columns"], json!(["pa", "pb"]));

        let cons = t["constraints"].as_array().unwrap();
        let find = |kind: &str, name: &str| {
            cons.iter()
                .find(|c| c["kind"] == kind && c["name"] == name)
                .unwrap_or_else(|| panic!("{kind} {name}: {cons:?}"))
        };
        let pk = find("PRIMARY KEY", "PRIMARY");
        assert_eq!(pk["columns"], json!(["a", "b"]));
        assert!(pk["expression"].is_null());
        assert_eq!(find("UNIQUE", "nav_orders_code")["columns"], json!(["code"]));
        let check = find("CHECK", "nav_chk")["expression"].as_str().unwrap();
        assert!(check.contains("qty") && check.contains("> 0"), "{check}");

        let fks = t["foreignKeys"].as_array().unwrap();
        assert_eq!(fks.len(), 2, "{fks:?}");
        // `id` đánh số 0.. theo tên ràng buộc: nav_fk_multi < nav_fk_other.
        assert_eq!(fks[0]["id"], 0);
        assert_eq!(fks[0]["columns"], json!(["pa", "pb"]));
        assert_eq!(fks[0]["refTable"], "nav_parent");
        assert_eq!(fks[0]["refColumns"], json!(["pa", "pb"]));
        assert_eq!(fks[0]["onDelete"], "CASCADE");
        assert_eq!(fks[1]["id"], 1);
        assert_eq!(fks[1]["columns"], json!(["ref_id"]));
        // Khác database: `db.table`.
        assert_eq!(fks[1]["refTable"], "s3b_nav_ref.ref");
        assert_eq!(fks[1]["refColumns"], json!(["id"]));
        assert_eq!(fks[1]["onUpdate"], "SET NULL");
        // Không khai báo thì mặc định của server (MySQL: NO ACTION, MariaDB: RESTRICT).
        let default_rule = fks[1]["onDelete"].as_str().unwrap();
        assert!(["NO ACTION", "RESTRICT"].contains(&default_rule), "{default_rule}");
    }

    /// B1: tên CHECK trùng giữa các bảng không được làm lẫn hay nhân đôi CHECK (MariaDB).
    fn table_info_check_constraints_are_not_mixed_between_tables(s: &Server) {
        setup(s);
        let c = s.conn();
        // (bảng, chuỗi phải có trong biểu thức, chuỗi không được có)
        let cases = [
            ("nav_chk_a", "x", "y"),
            ("nav_chk_b", "y", "x"),
            ("nav_chk_c", "> 0", "100"),
            ("nav_chk_e", "< 100", "> 0"),
        ];
        for (table, want, other) in cases {
            let r = info(&c, "s3b", table);
            let checks: Vec<&Value> = ok(&r)["constraints"]
                .as_array()
                .unwrap()
                .iter()
                .filter(|k| k["kind"] == "CHECK")
                .collect();
            assert_eq!(checks.len(), 1, "{table}: {checks:?}");
            let expr = checks[0]["expression"].as_str().unwrap();
            assert!(expr.contains(want), "{table}: {expr}");
            assert!(!expr.contains(other), "{table}: {expr}");
        }
    }

    /// B3: user chỉ có SELECT trên view (thiếu SHOW VIEW) vẫn xem được cấu trúc, chỉ mất `ddl`.
    fn table_info_of_a_view_without_show_view_privilege_has_no_ddl(s: &Server) {
        setup(s);
        let root = s.conn();
        let user = marker("nav_lim");
        let pw = "Lim1ted-pw-2026";
        ok(&root.exec(&format!("CREATE USER '{user}'@'%' IDENTIFIED BY '{pw}'")));
        ok(&root.exec(&format!("GRANT SELECT ON s3b.nav_orders_v TO '{user}'@'%'")));
        let limited = std::panic::catch_unwind(|| {
            let c = s.conn_with("disable", json!({"username": user, "password": pw}));
            // Xác nhận user đúng là thiếu SHOW VIEW: câu SHOW CREATE VIEW trực tiếp phải lỗi.
            let direct = c.exec("SHOW CREATE VIEW s3b.nav_orders_v");
            assert!(!statements(&direct)[0]["error"].is_null(), "{direct}");
            let r = info(&c, "s3b", "nav_orders_v");
            let t = ok(&r).clone();
            assert!(t["ddl"].is_null(), "{t}");
            assert_eq!(t["columns"].as_array().unwrap().len(), 2, "{t}");
            assert_eq!(c.first("select 1"), "1");
        });
        root.exec(&format!("DROP USER '{user}'@'%'"));
        if let Err(e) = limited {
            std::panic::resume_unwind(e);
        }
    }

    fn table_info_ddl_covers_tables_views_and_backtick_names(s: &Server) {
        setup(s);
        let c = s.conn();
        let ddl = |sch: &str, t: &str| ok(&info(&c, sch, t))["ddl"].as_str().unwrap().to_owned();
        let d = ddl("s3b", "nav_orders");
        assert!(d.starts_with("CREATE TABLE `nav_orders` ("), "{d}");
        assert!(d.contains("PRIMARY KEY"), "{d}");
        let v = ddl("s3b", "nav_orders_v");
        assert!(v.starts_with("CREATE"), "{v}");
        assert!(v.contains("nav_orders_v"), "{v}");
        let w = ddl("s3b", "we`ird ünï");
        assert!(w.starts_with("CREATE TABLE `we``ird ünï` ("), "{w}");
        assert!(w.contains("`c``ol` int"), "{w}");
        // View: cột có kiểu và không có PK.
        let r = info(&c, "s3b", "nav_orders_v");
        let cols = ok(&r)["columns"].as_array().unwrap().clone();
        assert_eq!(cols.len(), 2);
        assert!(cols.iter().all(|c| c["pk"] == 0));
        assert_eq!(ok(&r)["foreignKeys"], json!([]));
    }

    fn table_info_works_for_a_table_in_another_database(s: &Server) {
        setup(s);
        let c = s.conn();
        let r = info(&c, "s3b_nav_ref", "ref");
        let t = ok(&r);
        assert_eq!(t["columns"][0]["name"], "id");
        assert_eq!(t["columns"][0]["pk"], 1);
        assert!(t["ddl"].as_str().unwrap().starts_with("CREATE TABLE `ref` ("));
    }

    fn table_info_missing_relation_is_table_not_found_and_does_not_inject(s: &Server) {
        setup(s);
        let c = s.conn();
        assert_eq!(err_code(&info(&c, "s3b", "nope")), "tableNotFound");
        assert_eq!(err_code(&info(&c, "nope", "nav_orders")), "tableNotFound");
        // Tên có dấu nháy/backtick không phá câu SQL: chỉ là không tìm thấy.
        assert_eq!(
            err_code(&info(&c, "s3b", "nav_orders' OR '1'='1")),
            "tableNotFound"
        );
        assert_eq!(
            err_code(&info(&c, "s3b", "nav_orders` WHERE 1=0 -- ")),
            "tableNotFound"
        );
        assert_eq!(err_code(&rows(&c, "s3b", "nope", 10)), "tableNotFound");
        // Index không phải table/view.
        assert_eq!(err_code(&info(&c, "s3b", "nav_qty_idx")), "tableNotFound");
        assert_eq!(c.first("select 1"), "1");
    }

    fn table_info_unknown_connection_is_conn_not_found(s: &Server) {
        let _ = s;
        let r = info(&Conn { id: u64::MAX }, "s3b", "t");
        assert_eq!(err_code(&r), "connNotFound");
    }

    // ---- tableRows ----

    fn table_rows_pages_through_a_large_table_with_a_cursor(s: &Server) {
        setup(s);
        let c = s.conn();
        let r = rows(&c, "s3b", "nav_big", 10_000);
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
        // Connection dùng lại được sau khi đọc hết.
        assert_eq!(c.first("select 1"), "1");
    }

    /// Bảng đúng `pageSize` dòng phải `done` ngay, không giữ cursor.
    fn table_rows_of_exactly_page_size_rows_is_done_without_a_cursor(s: &Server) {
        setup(s);
        let c = s.conn();
        let name = marker("nav_ten");
        ok(&c.exec(&format!("create table {name} (id int)")));
        ok(&c.exec(&format!(
            "insert into {name} values (1),(2),(3),(4),(5),(6),(7),(8),(9),(10)"
        )));
        let r = rows(&c, "s3b", &name, 10);
        ok(&c.exec(&format!("drop table {name}")));
        let st = ok(&r);
        assert_eq!(st["rows"].as_array().unwrap().len(), 10, "{st}");
        assert_eq!(st["done"], true, "{st}");
        assert!(st["cursorId"].is_null(), "{st}");
    }

    fn table_rows_works_on_views_other_databases_and_backtick_names(s: &Server) {
        setup(s);
        let c = s.conn();
        let r = rows(&c, "s3b", "nav_orders_v", 10);
        assert_eq!(ok(&r)["done"], true);
        assert_eq!(ok(&r)["columns"].as_array().unwrap().len(), 2);
        let r = rows(&c, "s3b", "we`ird ünï", 10);
        assert_eq!(ok(&r)["rows"], json!([["7"]]));
        assert_eq!(ok(&r)["columns"][0]["name"], "c`ol");
        assert_eq!(ok(&r)["done"], true);
        assert!(ok(&r)["cursorId"].is_null());
        // Database khác với database đang dùng.
        let r = rows(&c, "s3b_nav_ref", "ref", 10);
        assert_eq!(ok(&r)["rows"], json!([]));
        assert_eq!(ok(&r)["done"], true);
        // Tên chứa backtick không chèn được SQL.
        let r = rows(&c, "s3b", "nav_big` WHERE 1=0 -- ", 10);
        assert_eq!(err_code(&r), "tableNotFound");
    }

    fn table_rows_cancel_returns_cancelled_and_connection_stays_usable(s: &Server) {
        setup(s);
        let c = s.conn();
        let monitor = s.conn();
        let m = marker("nav_slow");
        // View tạm nằm trong database riêng `m` để không lẫn vào database `s3b` dùng chung.
        ok(&c.exec(&format!("CREATE DATABASE {m}")));
        // View đếm tích 3 bản của bảng 25.000 dòng: không bao giờ xong trong thời gian test, không tốn RAM.
        let r = c.exec(&format!(
            "CREATE VIEW {m}.{m} AS SELECT COUNT(*) AS n, '{m}' AS tag FROM s3b.nav_big a, s3b.nav_big b, s3b.nav_big d"
        ));
        assert!(statements(&r)[0]["error"].is_null(), "{r}");
        let id = next_id();
        let conn = c.id;
        let t2 = m.clone();
        let sch = m.clone();
        let h = std::thread::spawn(move || {
            call_with_id(
                id,
                "tableRows",
                json!({"connId": conn, "schema": sch, "table": t2, "pageSize": 10, "maxPageBytes": MAX_BYTES}),
            )
        });
        wait_until_active(&monitor, &m);
        cancel(id);
        let started = Instant::now();
        let r = h.join().unwrap();
        c.exec(&format!("DROP DATABASE {m}"));
        assert_eq!(err_code(&r), "cancelled", "{r}");
        assert!(started.elapsed() < Duration::from_secs(5));
        assert_eq!(c.first("select 1"), "1");
    }

    // ---- hồi quy: execute/fetch không đổi ----

    fn execute_and_fetch_still_work_after_metadata_calls(s: &Server) {
        setup(s);
        let c = s.conn();
        ok(&call("listDatabases", json!({"connId": c.id})));
        let _ = tree(&c);
        let _ = info(&c, "s3b", "nav_orders");
        let r = c.exec_page("select id from nav_big order by id", 100, MAX_BYTES);
        let st = &ok(&r)["statements"][0];
        assert_eq!(st["rows"].as_array().unwrap().len(), 100);
        let cursor = st["cursorId"].as_u64().unwrap();
        let f = c.fetch_page(cursor, 100, MAX_BYTES);
        assert_eq!(ok(&f)["rows"][0], json!(["101"]));
    }
}
