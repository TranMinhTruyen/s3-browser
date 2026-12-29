//! N1 (SP-23/db_objects): `tableStats` và `countRows` của MongoDB với server thật, RG-N1-01.

mod common;
mod mongo_common;

use common::*;
use mongo_common::*;
use serde_json::{Value, json};

fn create(c: &Conn, db: &str, name: &str, opts: Value) {
    run_ok(c.id, &cmd("create", json!(name), opts, Some(db)));
}

/// `size` mà `collStats` của server báo cho `db.name`.
fn coll_size(c: &Conn, db: &str, name: &str) -> i64 {
    let d = c.doc(&cmd("collStats", json!(name), json!({}), Some(db)));
    int_of(&d["size"])
}

mongo! {
    fn rg_n1_01_old_read_commands_are_unchanged(s: &Server) {
        let c = s.conn();
        let db = c.scratch_db("ts_rg");
        c.seed(&db, "t_rg", 2, 0);
        let c2 = s.conn_with("disable", json!({"database": db}));
        for method in ["schemaTree", "schemaMetadata"] {
            let r = call(method, json!({"connId": c2.id}));
            assert!(ok(&r).to_string().contains("t_rg"), "{method}: {r}");
        }
        let r = call("tableRows", json!({"connId": c2.id, "schema": db, "table": "t_rg",
                                         "pageSize": 10, "maxPageBytes": MAX_BYTES}));
        assert_eq!(ok(&r)["rows"].as_array().map(Vec::len), Some(2), "{r}");
        let r = call("tableInfo", json!({"connId": c2.id, "schema": db, "table": "t_rg"}));
        assert_eq!(err_code(&r), "invalidRequest", "{r}");
    }

    fn table_stats_reports_count_and_size_of_every_collection(s: &Server) {
        let c = s.conn();
        let db = c.scratch_db("ts_stats");
        // Nhiều hơn 8 collection (giới hạn chạy đồng thời).
        let mut want: Vec<String> = (0..20).map(|i| format!("c{i:02}")).collect();
        for (i, name) in want.iter().enumerate() {
            c.seed(&db, name, i + 1, 100);
        }
        create(&c, &db, "empty", json!({}));
        c.seed(&db, "đơn hàng", 3, 0);
        want.extend(["empty".to_owned(), "đơn hàng".to_owned()]);
        create(&c, &db, "v_view", json!({"viewOn": "c01", "pipeline": []}));
        let c2 = s.conn_with("disable", json!({"database": db}));
        let all = tables_of(&table_stats(c2.id, Some(&db)));
        // View (collStats lỗi) nếu có trong danh sách thì chỉ dòng đó không có số.
        for t in all.iter().filter(|t| t["name"] == "v_view") {
            assert!(t["rows"].is_null() && t["bytes"].is_null(), "{t}");
        }
        let got: Vec<String> = table_names(&all).into_iter().filter(|n| n != "v_view").collect();
        assert_eq!(got, want, "sắp theo tên, không có system.views");
        for (i, name) in want.iter().take(20).enumerate() {
            let t = stat_of(&all, name);
            assert_eq!(t["schema"], json!(db));
            assert_eq!(t["rows"], json!(i + 1), "{t}");
            assert_eq!(t["bytes"].as_i64(), Some(coll_size(&c, &db, name)), "{t}");
            assert!(t["comment"].is_null(), "{t}");
        }
        assert_eq!(stat_of(&all, "empty")["rows"], 0);
        assert_eq!(stat_of(&all, "đơn hàng")["rows"], 3);
    }

    fn table_stats_of_an_empty_database_is_empty(s: &Server) {
        let c = s.conn();
        let db = c.scratch_db("ts_none");
        let c2 = s.conn_with("disable", json!({"database": db}));
        assert_eq!(tables_of(&table_stats(c2.id, Some(&db))), Vec::<Value>::new());
    }

    fn count_rows_counts_documents_and_reports_missing_collections(s: &Server) {
        let c = s.conn();
        let db = c.scratch_db("ts_count");
        create(&c, &db, "empty", json!({}));
        assert_eq!(count_of(&count_rows(c.id, &db, "empty")), 0);
        for name in ["many", "my coll", "a\"b'c", "đơn hàng"] {
            c.seed(&db, name, 1234, 0);
            assert_eq!(count_of(&count_rows(c.id, &db, name)), 1234, "{name}");
        }
        let gone = c.scratch_db("ts_gone");
        for (schema, table) in [(db.as_str(), "nope"), (db.as_str(), ""), (gone.as_str(), "many")] {
            let r = count_rows(c.id, schema, table);
            assert_eq!(err_code(&r), "tableNotFound", "{schema}.{table}: {r}");
        }
    }

    fn table_stats_of_another_database_lists_that_database(s: &Server) {
        let c = s.conn();
        let own = c.scratch_db("ts_own");
        let other = c.scratch_db("ts_other");
        c.seed(&own, "mine", 1, 0);
        c.seed(&other, "theirs", 2, 0);
        let c2 = s.conn_with("disable", json!({"database": own}));
        let got = tables_of(&table_stats(c2.id, Some(&other)));
        assert_eq!(table_names(&got), ["theirs"]);
        assert_eq!(got[0]["schema"], json!(other));
        assert_eq!(got[0]["rows"], 2);
        // `schema` null: database của connection.
        assert_eq!(table_names(&tables_of(&table_stats(c2.id, None))), ["mine"]);
    }

    fn losing_the_connection_during_new_commands_does_not_hang_or_break_later_ones(s: &Server) {
        let direct = s.conn();
        let db = direct.scratch_db("ts_cut");
        direct.seed(&db, "cut", 3, 0);
        for (method, needle) in [("countRows", "$count"), ("tableStats", "collStats")] {
            let port = cut_reply_proxy(s.port, needle.as_bytes().to_vec());
            let c = s.conn_with("disable", json!({"port": port, "database": db}));
            let params = if method == "countRows" {
                json!({"connId": c.id, "schema": db, "table": "cut"})
            } else {
                json!({"connId": c.id, "schema": db})
            };
            // Driver MongoDB được tự thử lại lệnh đọc: lỗi rõ hoặc kết quả đúng.
            let r = join_call(call_in_thread(next_id(), method, params), 60);
            if r["ok"] != true {
                assert_lost(&r);
            } else if method == "countRows" {
                assert_eq!(count_of(&r), 3, "{r}");
            } else {
                assert_eq!(table_names(&tables_of(&r)), ["cut"], "{r}");
            }
            assert_eq!(count_of(&count_rows(c.id, &db, "cut")), 3, "{method}");
        }
    }

    fn cancelling_new_commands_returns_cancelled_and_the_next_command_runs(s: &Server) {
        let direct = s.conn();
        let db = direct.scratch_db("ts_cancel");
        direct.seed(&db, "held", 3, 0);
        for (method, needle) in [("countRows", "$count"), ("tableStats", "collStats")] {
            let proxy = hold_reply_proxy(s.port, needle.as_bytes().to_vec());
            let c = s.conn_with("disable", json!({"port": proxy.port, "database": db}));
            let params = if method == "countRows" {
                json!({"connId": c.id, "schema": db, "table": "held"})
            } else {
                json!({"connId": c.id, "schema": db})
            };
            let r = cancel_while_reply_held(&proxy, method, params);
            assert_eq!(err_code(&r), "cancelled", "{method}: {r}");
            assert_eq!(count_of(&count_rows(c.id, &db, "held")), 3, "{method}");
        }
    }
}
