//! Test tích hợp `listDatabases` của Redis (N4 của SP-21) với server thật (`s3b-test-redis`).
//! Không có server thì `skip_or_fail` (xem `redis_common`).

mod common;
mod redis_common;

use common::*;
use redis_common::*;
use serde_json::{Value, json};

fn want_16() -> Vec<String> {
    (0..16).map(|n| n.to_string()).collect()
}

fn databases(c: &Conn) -> Value {
    call("listDatabases", json!({"connId": c.id}))
}

/// Xoá user ACL tạm khi test kết thúc (kể cả panic).
struct AclUser<'a> {
    admin: &'a Conn,
    name: String,
}

impl Drop for AclUser<'_> {
    fn drop(&mut self) {
        self.admin.exec(&format!("ACL DELUSER {}", self.name));
    }
}

redis! {
    fn list_databases_returns_16_numbered_databases(s: &Server) {
        let c = s.conn();
        let r = databases(&c);
        let got: Vec<String> = serde_json::from_value(ok(&r)["databases"].clone()).unwrap();
        assert_eq!(got, want_16());
    }

    fn list_databases_does_not_change_the_selected_db_and_repeats(s: &Server) {
        let c = s.conn();
        let key = c.key("sel");
        c.exec(&format!("SET {key} v"));
        ok(&databases(&c));
        ok(&databases(&c));
        // Vẫn ở DB lúc mở: key còn đọc được, và lệnh thường chạy như cũ (RG-N4-02).
        assert_eq!(c.text(&format!("GET {key}")), "v");
        assert_eq!(c.text(&format!("GET {key}")), "v");
    }

    fn list_databases_unknown_connection_is_conn_not_found(_s: &Server) {
        let r = call("listDatabases", json!({"connId": u64::MAX}));
        assert_eq!(err_code(&r), "connNotFound");
    }

    fn list_databases_still_16_when_the_user_may_not_run_config(s: &Server) {
        let admin = s.conn();
        let name = format!("s3b_noconfig_{}_{}", std::process::id(), next_id());
        let r = admin.exec(&format!("ACL SETUSER {name} on >aclpw-test-1 ~* +@all -config"));
        let st = &statements(&r)[0];
        assert!(st["error"].is_null(), "ACL SETUSER: {st}");
        let _guard = AclUser { admin: &admin, name: name.clone() };

        let limited = s.conn_with(json!({"username": name, "password": "aclpw-test-1"}));
        // Chắc chắn user bị chặn thật: CONFIG GET trực tiếp phải lỗi.
        let direct = limited.exec("CONFIG GET databases");
        assert!(!statements(&direct)[0]["error"].is_null(), "user phải bị chặn CONFIG");
        let r = databases(&limited);
        let got: Vec<String> = serde_json::from_value(ok(&r)["databases"].clone()).unwrap();
        assert_eq!(got, want_16(), "bị chặn CONFIG thì vẫn 16 db, không báo lỗi");
        // Connection còn dùng được sau lệnh bị từ chối.
        assert_eq!(limited.text("ECHO hi"), "hi");
    }

    fn schema_methods_stay_unsupported_for_redis(s: &Server) {
        let c = s.conn();
        for (method, params) in [
            ("schemaTree", json!({"connId": c.id})),
            ("tableInfo", json!({"connId": c.id, "schema": "0", "table": "t"})),
            (
                "tableRows",
                json!({"connId": c.id, "schema": "0", "table": "t", "pageSize": 1, "maxPageBytes": MAX_BYTES}),
            ),
        ] {
            let r = call(method, params);
            assert_eq!(err_code(&r), "invalidRequest", "{method}");
        }
    }
}
