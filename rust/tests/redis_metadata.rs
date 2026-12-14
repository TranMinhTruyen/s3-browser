//! N11: `schemaMetadata` của Redis (`COMMAND DOCS`) với server thật.

mod common;
mod redis_common;

use common::*;
use redis_common::*;
use serde_json::{Value, json};

fn meta(c: &Conn) -> Value {
    ok(&call("schemaMetadata", json!({"connId": c.id}))).clone()
}

fn cmd_of<'a>(m: &'a Value, name: &str) -> Option<&'a Value> {
    m["commands"].as_array()?.iter().find(|c| c["name"] == name)
}

redis! {
    fn commands_include_get_and_config_get_sorted(s: &Server) {
        let c = s.conn();
        let m = meta(&c);
        assert_eq!(m["schemas"], json!([]));
        let list = m["commands"].as_array().expect("commands phải là mảng");
        assert!(list.len() > 100, "{}", list.len());
        let names: Vec<_> = list.iter().map(|c| c["name"].as_str().unwrap()).collect();
        let mut sorted = names.clone();
        sorted.sort();
        assert_eq!(names, sorted);
        assert_eq!(cmd_of(&m, "GET").unwrap()["syntax"], "GET key");
        assert!(cmd_of(&m, "CONFIG GET").is_some());
        assert!(cmd_of(&m, "CONFIG").is_some());
        let set = cmd_of(&m, "SET").unwrap()["syntax"].as_str().unwrap().to_owned();
        assert!(set.starts_with("SET key value"), "{set}");
        assert!(set.contains("[NX | XX]"), "{set}");
        assert!(!cmd_of(&m, "GET").unwrap()["summary"].as_str().unwrap().is_empty());
        assert_eq!(cmd_of(&m, "GET").unwrap()["group"], "string");
    }

    fn metadata_does_not_change_execute_or_databases(s: &Server) {
        let c = s.conn();
        let key = c.key("meta");
        c.exec(&format!("SET {key} v"));
        meta(&c);
        meta(&c);
        assert_eq!(c.cell(&format!("GET {key}")).as_deref(), Some("v"));
        let r = call("listDatabases", json!({"connId": c.id}));
        assert_eq!(ok(&r)["databases"].as_array().unwrap().len(), 16);
        c.exec(&format!("DEL {key}"));
    }

    fn unknown_connection_errors(s: &Server) {
        let _ = s;
        let r = call("schemaMetadata", json!({"connId": 999_999_999u64}));
        assert_eq!(err_code(&r), "connNotFound");
    }
}
