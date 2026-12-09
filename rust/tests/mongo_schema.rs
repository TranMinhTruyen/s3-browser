//! Test tích hợp `listDatabases`, `schemaTree`, `tableRows` của MongoDB với server thật
//! (`s3b-test-mongo`, N4 của SP-21). Không có server thì `skip_or_fail` (xem `mongo_common`).
//!
//! Mỗi test dùng database tạm riêng (`Conn::scratch_db`, tự xoá khi `Conn` drop) nên độc lập nhau.
//! `execute` và `fetch` cũ của MongoDB được các test trong `mongo.rs` giữ (RG-N4-01).

mod common;
mod mongo_common;

use common::*;
use mongo_common::*;
use serde_json::{Value, json};
use std::collections::HashSet;

/// Lệnh `create` (collection thường, view, timeseries...) trong `db`, phải thành công.
fn create(c: &Conn, db: &str, name: &str, opts: Value) {
    let r = c.exec(&cmd("create", json!(name), opts, Some(db)));
    let st = &statements(&r)[0];
    assert!(st["error"].is_null(), "create {name}: {st}");
}

/// Connection mới có database mặc định là `db` (cây đối tượng đọc database này).
fn conn_on(s: &Server, db: &str) -> Conn {
    s.conn_with("disable", json!({"database": db}))
}

fn strs(v: &Value) -> Vec<&str> {
    v.as_array()
        .unwrap()
        .iter()
        .map(|x| x.as_str().unwrap())
        .collect()
}

fn table_rows(c: &Conn, schema: &str, table: &str, page: u64) -> Value {
    call(
        "tableRows",
        json!({"connId": c.id, "schema": schema, "table": table, "pageSize": page, "maxPageBytes": MAX_BYTES}),
    )
}

mongo! {
    // ---- listDatabases ----

    fn list_databases_has_admin_and_the_scratch_database_sorted(s: &Server) {
        let c = s.conn();
        let db = c.scratch_db("ldb");
        c.seed(&db, "a", 1, 0);
        let r = call("listDatabases", json!({"connId": c.id}));
        let list = strs(&ok(&r)["databases"]);
        for want in ["admin", db.as_str()] {
            assert!(list.contains(&want), "{want} không có trong {list:?}");
        }
        let mut sorted = list.clone();
        sorted.sort_unstable();
        assert_eq!(list, sorted, "database phải sắp theo tên");
    }

    fn list_databases_unknown_connection_is_conn_not_found_and_execute_still_works(s: &Server) {
        let r = call("listDatabases", json!({"connId": u64::MAX}));
        assert_eq!(err_code(&r), "connNotFound");
        let c = s.conn();
        ok(&call("listDatabases", json!({"connId": c.id})));
        ok(&call("listDatabases", json!({"connId": c.id})));
        assert_eq!(c.doc(&cmd("ping", json!(1), json!({}), Some("admin")))["ok"], json!({"$numberDouble": "1.0"}));
    }

    // ---- schemaTree ----

    fn schema_tree_lists_collections_and_views_without_system_ones(s: &Server) {
        let c = s.conn();
        let db = c.scratch_db("tree");
        c.seed(&db, "zeta", 2, 0);
        c.seed(&db, "alpha", 1, 0);
        // Tên có dấu nháy kép, khoảng trắng, Unicode: phải qua được JSON và `listCollections`.
        c.seed(&db, "we\"ird ünï", 1, 0);
        create(&c, &db, "v_alpha", json!({"viewOn": "alpha", "pipeline": []}));
        create(&c, &db, "ts_series", json!({"timeseries": {"timeField": "t"}}));
        // Tạo view làm server sinh `system.views`: nó không được hiện.
        let on = conn_on(s, &db);
        let r = call("schemaTree", json!({"connId": on.id}));
        let schemas = ok(&r)["schemas"].as_array().unwrap();
        assert_eq!(schemas.len(), 1, "một node cho database của connection");
        let node = &schemas[0];
        assert_eq!(node["name"], db);
        assert_eq!(
            strs(&node["tables"]),
            ["alpha", "ts_series", "we\"ird ünï", "zeta"],
            "collection + timeseries, sắp theo tên"
        );
        assert_eq!(strs(&node["views"]), ["v_alpha"]);
        assert_eq!(node["indexes"], json!([]));
        assert_eq!(node["triggers"], json!([]));
        let all = node.to_string();
        assert!(!all.contains("system."), "system.* phải bị bỏ: {all}");
    }

    fn schema_tree_of_an_empty_or_unknown_database_has_one_empty_node(s: &Server) {
        let c = s.conn();
        let db = c.scratch_db("empty");
        let on = conn_on(s, &db);
        let r = call("schemaTree", json!({"connId": on.id}));
        let node = &ok(&r)["schemas"][0];
        assert_eq!(node["name"], db);
        assert_eq!(node["tables"], json!([]));
        assert_eq!(node["views"], json!([]));
    }

    fn schema_tree_defaults_to_the_admin_database_without_system_collections(s: &Server) {
        let c = s.conn();
        let r = call("schemaTree", json!({"connId": c.id}));
        let node = &ok(&r)["schemas"][0];
        assert_eq!(node["name"], "admin");
        assert!(!node.to_string().contains("system."), "{node}");
    }

    // ---- tableRows ----

    fn table_rows_reads_25000_documents_through_fetch_as_json_strings(s: &Server) {
        let c = s.conn();
        let db = c.scratch_db("big");
        c.seed(&db, "big", 25_000, 0);
        let r = table_rows(&c, &db, "big", 1_000);
        let st = ok(&r);
        assert_eq!(st["kind"], "rows");
        assert_eq!(st["columns"][0]["name"], "document");
        assert_eq!(st["columns"][0]["type"], "json");
        assert_eq!(st["sql"], json!({"find": "big", "$db": db}).to_string());
        assert_eq!(st["done"], false, "25.000 dòng không nằm trong một trang");
        let mut seen: HashSet<i64> = HashSet::new();
        let mut take = |rows: &Value| {
            for row in rows.as_array().unwrap() {
                assert_eq!(row.as_array().unwrap().len(), 1, "một cột");
                let doc = parse_cell(&row[0]);
                assert!(seen.insert(int_of(&doc["_id"])), "trùng document");
            }
        };
        take(&st["rows"]);
        let cursor = st["cursorId"].as_u64().expect("có cursor");
        loop {
            let page = c.fetch_page(cursor, 1_000, MAX_BYTES);
            let page = ok(&page);
            take(&page["rows"]);
            if page["done"] == true {
                break;
            }
        }
        assert_eq!(seen.len(), 25_000);
    }

    fn table_rows_missing_collection_is_table_not_found(s: &Server) {
        let c = s.conn();
        let db = c.scratch_db("nf");
        c.seed(&db, "real", 1, 0);
        let r = table_rows(&c, &db, "ghost", 10);
        assert_eq!(err_code(&r), "tableNotFound");
        // Database không tồn tại cũng là tableNotFound, không phải lỗi khác.
        let r = table_rows(&c, "s3b_no_such_db_zz", "real", 10);
        assert_eq!(err_code(&r), "tableNotFound");
        // Connection vẫn dùng được sau lỗi.
        assert_eq!(c.docs(&cmd("find", json!("real"), json!({}), Some(&db))).len(), 1);
    }

    fn table_rows_uses_the_schema_param_not_the_connection_database(s: &Server) {
        let c = s.conn();
        let db = c.scratch_db("other");
        c.seed(&db, "docs", 3, 0);
        // Connection mặc định ở `admin`, collection nằm ở database `db`.
        let r = table_rows(&c, &db, "docs", 10);
        let st = ok(&r);
        assert_eq!(st["rows"].as_array().unwrap().len(), 3);
        assert_eq!(st["done"], true);
        assert!(st["cursorId"].is_null() || st["cursorId"] == 0, "{st}");
    }

    fn table_rows_works_for_views_and_odd_names_and_empty_collections(s: &Server) {
        let c = s.conn();
        let db = c.scratch_db("misc");
        c.seed(&db, "base", 4, 0);
        create(&c, &db, "v", json!({"viewOn": "base", "pipeline": []}));
        create(&c, &db, "empty", json!({}));
        c.seed(&db, "we\"ird ünï", 2, 0);
        assert_eq!(ok(&table_rows(&c, &db, "v", 10))["rows"].as_array().unwrap().len(), 4);
        let st = table_rows(&c, &db, "empty", 10);
        assert_eq!(ok(&st)["rows"], json!([]));
        assert_eq!(ok(&st)["done"], true);
        let st = table_rows(&c, &db, "we\"ird ünï", 10);
        assert_eq!(ok(&st)["rows"].as_array().unwrap().len(), 2);
    }

    fn table_rows_page_size_one_pages_and_close_releases_the_cursor(s: &Server) {
        let c = s.conn();
        let monitor = s.conn();
        let db = c.scratch_db("cur");
        c.seed(&db, "c", 5, 0);
        let st = table_rows(&c, &db, "c", 2);
        let st = ok(&st);
        assert_eq!(st["rows"].as_array().unwrap().len(), 2);
        assert_eq!(st["done"], false);
        let cursor = st["cursorId"].as_u64().unwrap();
        let p = c.fetch_page(cursor, 2, MAX_BYTES);
        assert_eq!(ok(&p)["rows"].as_array().unwrap().len(), 2);
        // Một request mới thay cursor đang giữ: cursor cũ không còn (hành vi `hold` như execute).
        let again = table_rows(&c, &db, "c", 2);
        ok(&again);
        let gone = c.fetch_page(cursor, 2, MAX_BYTES);
        assert_eq!(err_code(&gone), "cursorNotFound");
        drop(c);
        wait_until_no_cursors(&monitor, &db, "c");
    }

    fn table_rows_unknown_connection_is_conn_not_found(_s: &Server) {
        let r = call(
            "tableRows",
            json!({"connId": u64::MAX, "schema": "d", "table": "t", "pageSize": 1, "maxPageBytes": MAX_BYTES}),
        );
        assert_eq!(err_code(&r), "connNotFound");
    }

    fn table_info_is_still_unsupported_for_mongodb(s: &Server) {
        let c = s.conn();
        let r = call("tableInfo", json!({"connId": c.id, "schema": "admin", "table": "x"}));
        assert_eq!(err_code(&r), "invalidRequest");
    }

    // ---- hồi quy RG-N4-01: execute vẫn chạy lệnh JSON như cũ ----

    fn execute_find_insert_ping_unchanged_after_catalog_calls(s: &Server) {
        let c = s.conn();
        let db = c.scratch_db("rg");
        c.seed(&db, "c", 3, 0);
        ok(&table_rows(&c, &db, "c", 10));
        ok(&call("schemaTree", json!({"connId": c.id})));
        ok(&call("listDatabases", json!({"connId": c.id})));
        assert_eq!(c.docs(&cmd("find", json!("c"), json!({}), Some(&db))).len(), 3);
        let r = c.exec(&cmd("insert", json!("c"), json!({"documents": [{"_id": 99}]}), Some(&db)));
        assert_eq!(ok(&r)["statements"][0]["rowsAffected"], 1);
        assert_eq!(c.doc(&cmd("ping", json!(1), json!({}), Some("admin")))["ok"], json!({"$numberDouble": "1.0"}));
    }
}
