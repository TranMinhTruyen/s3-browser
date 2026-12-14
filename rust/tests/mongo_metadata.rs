//! N11: `schemaMetadata` của MongoDB với server thật.

mod common;
mod mongo_common;

use common::*;
use mongo_common::*;
use serde_json::{Value, json};

fn create(c: &Conn, db: &str, name: &str, opts: Value) {
    let r = c.exec(&cmd("create", json!(name), opts, Some(db)));
    let st = &statements(&r)[0];
    assert!(st["error"].is_null(), "create {name}: {st}");
}

fn meta(c: &Conn) -> Value {
    ok(&call("schemaMetadata", json!({"connId": c.id}))).clone()
}

mongo! {
    fn collections_and_views_sorted_together_without_system_views(s: &Server) {
        let c = s.conn();
        let db = c.scratch_db("meta");
        c.seed(&db, "zeta", 1, 0);
        c.seed(&db, "alpha", 1, 0);
        create(&c, &db, "mid_view", json!({"viewOn": "alpha", "pipeline": []}));
        let c2 = s.conn_with("disable", json!({"database": db}));
        let m = meta(&c2);
        assert_eq!(m["commands"], Value::Null);
        assert_eq!(m["schemas"].as_array().unwrap().len(), 1);
        assert_eq!(m["schemas"][0]["name"], json!(db));
        let t = m["schemas"][0]["tables"].as_array().unwrap();
        let got: Vec<_> = t.iter().map(|x| (x["name"].as_str().unwrap(), x["view"].as_bool().unwrap())).collect();
        assert_eq!(got, [("alpha", false), ("mid_view", true), ("zeta", false)]);
        for x in t {
            assert_eq!(x["columns"], json!([]));
            assert_eq!(x["foreignKeys"], json!([]));
        }
    }

    fn empty_database_gives_no_schemas(s: &Server) {
        let c = s.conn();
        let db = c.scratch_db("metaempty");
        let c2 = s.conn_with("disable", json!({"database": db}));
        assert_eq!(meta(&c2)["schemas"], json!([]));
    }

    fn schema_param_is_ignored_and_unknown_conn_errors(s: &Server) {
        let c = s.conn();
        let db = c.scratch_db("metaign");
        c.seed(&db, "a", 1, 0);
        let c2 = s.conn_with("disable", json!({"database": db}));
        let r = call("schemaMetadata", json!({"connId": c2.id, "schema": "whatever"}));
        assert_eq!(ok(&r)["schemas"][0]["tables"][0]["name"], "a");
        let r = call("schemaMetadata", json!({"connId": 999_999_999u64}));
        assert_eq!(err_code(&r), "connNotFound");
    }
}
