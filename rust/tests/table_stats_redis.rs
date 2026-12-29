//! N1 (SP-23/db_objects): Redis không hỗ trợ `tableStats`/`countRows`; lệnh cũ giữ nguyên (RG-N1-01).

mod common;
mod redis_common;

use common::*;
use redis_common::*;
use serde_json::{Value, json};

fn assert_unsupported(r: &Value) {
    assert_eq!(err_code(r), "invalidRequest", "{r}");
    assert_eq!(
        r["error"]["message"], "method not supported by driver",
        "{r}"
    );
}

redis! {
    fn new_commands_are_not_supported(s: &Server) {
        let c = s.conn();
        assert_unsupported(&table_stats(c.id, None));
        assert_unsupported(&count_rows(c.id, "0", "k"));
    }

    fn rg_n1_01_redis_rejects_exactly_the_old_commands(s: &Server) {
        let c = s.conn();
        let id = c.id;
        ok(&call("listDatabases", json!({"connId": id})));
        ok(&call("schemaMetadata", json!({"connId": id})));
        for (method, params) in [
            ("schemaTree", json!({"connId": id})),
            ("tableInfo", json!({"connId": id, "schema": "s", "table": "t"})),
            ("tableRows", json!({"connId": id, "schema": "s", "table": "t",
                                 "pageSize": 10, "maxPageBytes": MAX_BYTES})),
            ("commit", json!({"connId": id, "schema": "s", "table": "t", "columns": []})),
            ("createForeignKey", json!({"connId": id, "schema": "s", "table": "t", "column": "c",
                "refSchema": "s", "refTable": "r", "refColumn": "id", "name": "fk",
                "onDelete": "CASCADE", "onUpdate": "CASCADE"})),
        ] {
            assert_unsupported(&call(method, params));
        }
    }
}
