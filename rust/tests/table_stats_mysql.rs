//! N1 (SP-23/db_objects): `tableStats` và `countRows` của MySQL/MariaDB với server thật, RG-N1-01.

mod common;
mod my_common;

use common::*;
use my_common::*;
use serde_json::{Value, json};
use std::time::{Duration, Instant};

fn quoted(name: &str) -> String {
    format!("`{}`", name.replace('`', "``"))
}

/// Bảng tạm trong database `s3b`; xoá khi drop. Khai báo TRƯỚC connection giữ khoá.
struct Tables<'a> {
    s: &'a Server,
    names: Vec<String>,
}

impl<'a> Tables<'a> {
    fn new(s: &'a Server) -> Self {
        Self {
            s,
            names: Vec::new(),
        }
    }

    fn create(&mut self, conn: u64, name: &str, body: &str) -> String {
        run_ok(conn, &format!("CREATE TABLE {} {body}", quoted(name)));
        self.names.push(name.to_owned());
        name.to_owned()
    }
}

impl Drop for Tables<'_> {
    fn drop(&mut self) {
        let c = self.s.conn();
        for name in &self.names {
            exec(c.id, &format!("DROP TABLE IF EXISTS {}", quoted(name)));
        }
    }
}

both! {
    fn rg_n1_01_old_read_commands_are_unchanged(s: &Server) {
        let mut t = Tables::new(s);
        let c = s.conn();
        let name = t.create(c.id, &marker("s3b_ts_rg"), "(id int primary key, name text)");
        run_ok(c.id, &format!("INSERT INTO {name} VALUES (1,'a'),(2,'b')"));
        assert_old_read_commands(c.id, "s3b", &name);
    }

    fn table_stats_lists_base_tables_with_estimates_and_comments(s: &Server) {
        let base = marker("s3b_ts");
        let mut t = Tables::new(s);
        let c = s.conn();
        let empty = t.create(c.id, &format!("{base}_b_empty"), "(x int)");
        let full = t.create(
            c.id,
            &format!("{base}_a_full"),
            "(x int primary key, y text) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Đơn hàng 注文 ''x'''",
        );
        let values: Vec<String> = (1..=100).map(|i| format!("({i},'y')")).collect();
        run_ok(c.id, &format!("INSERT INTO {full} VALUES {}", values.join(",")));
        run_ok(c.id, &format!("ANALYZE TABLE {full}, {empty}"));
        let view = format!("{base}_c_view");
        run_ok(c.id, &format!("CREATE VIEW {view} AS SELECT 1 AS x"));
        let results = [None, Some("s3b")].map(|schema| table_stats(c.id, schema));
        run_ok(c.id, &format!("DROP VIEW {view}"));
        for r in results {
            let mine: Vec<Value> = tables_of(&r)
                .into_iter()
                .filter(|t| t["name"].as_str().unwrap().starts_with(&base))
                .collect();
            assert_eq!(table_names(&mine), [full.clone(), empty.clone()]);
            let f = stat_of(&mine, &full);
            assert_eq!(f["schema"], "s3b");
            assert_eq!(f["comment"], "Đơn hàng 注文 'x'");
            let rows = f["rows"].as_u64().unwrap();
            assert!((90..=110).contains(&rows), "{f}");
            assert!(f["bytes"].as_u64().unwrap() > 0, "{f}");
            let e = stat_of(&mine, &empty);
            assert_eq!(e["rows"], 0, "{e}");
            assert!(e["comment"].is_null(), "comment rỗng phải là null: {e}");
        }
    }

    fn count_rows_counts_and_quotes_names_and_reports_missing_tables(s: &Server) {
        let mut t = Tables::new(s);
        let c = s.conn();
        allow_deep_recursion(s, &c);
        let empty = t.create(c.id, &marker("s3b_ts_empty"), "(x int)");
        assert_eq!(count_of(&count_rows(c.id, "s3b", &empty)), 0);
        for prefix in ["s3b ts space", "s3b_ts_`q'\"", "s3b_ts_đơn"] {
            let name = t.create(c.id, &marker(prefix), "(x int)");
            run_ok(c.id, &format!("INSERT INTO {} {}", quoted(&name),
                series_my(1234).replace("select x, concat('row ', x) as t from c", "select x from c")));
            assert_eq!(count_of(&count_rows(c.id, "s3b", &name)), 1234, "{name}");
        }
        for (schema, table) in [
            ("s3b", "nope".to_owned()),
            ("s3b", String::new()),
            ("no_such_db", empty.clone()),
            ("s3b", format!("x`; DROP TABLE {empty}; --")),
        ] {
            let r = count_rows(c.id, schema, &table);
            assert_eq!(err_code(&r), "tableNotFound", "{schema}.{table}: {r}");
        }
        assert_eq!(count_of(&count_rows(c.id, "s3b", &empty)), 0);
    }

    fn cancel_while_counting_returns_cancelled_in_and_outside_a_transaction(s: &Server) {
        let mut t = Tables::new(s);
        let (c, holder, monitor) = (s.conn(), s.conn(), s.conn());
        let table = t.create(c.id, &marker("s3b_ts_locked"), "(x int)");
        for in_tx in [false, true] {
            run_ok(holder.id, &format!("LOCK TABLES {table} WRITE"));
            if in_tx {
                run_ok(c.id, "BEGIN");
            }
            let id = next_id();
            let h = call_in_thread(id, "countRows", json!({"connId": c.id, "schema": "s3b", "table": table}));
            let sql = format!(
                "select count(*) from information_schema.processlist where command = 'Query' \
                 and id <> connection_id() and info like '%{table}%' and state like '%lock%'"
            );
            let deadline = Instant::now() + Duration::from_secs(10);
            while monitor.first(&sql) != "1" {
                assert!(!h.is_finished(), "countRows không chờ khoá: {:?}", h.join());
                assert!(Instant::now() < deadline, "countRows không thấy chờ khoá");
            }
            cancel(id);
            let r = join_call(h, 10);
            assert_eq!(err_code(&r), "cancelled", "tx={in_tx}: {r}");
            run_ok(holder.id, "UNLOCK TABLES");
            if in_tx {
                run_ok(c.id, "ROLLBACK");
            }
            assert_eq!(count_of(&count_rows(c.id, "s3b", &table)), 0);
        }
    }

    fn losing_the_connection_during_new_commands_is_an_error_and_a_new_one_works(s: &Server) {
        let mut t = Tables::new(s);
        let setup = s.conn();
        let table = t.create(setup.id, &marker("s3b_ts_cut"), "(x int)");
        for (method, needle) in [("countRows", table.as_str()), ("tableStats", "DATA_LENGTH")] {
            let port = cut_reply_proxy(s.port, needle.as_bytes().to_vec());
            let c = s.conn_with("disable", json!({"port": port}));
            let params = if method == "countRows" {
                json!({"connId": c.id, "schema": "s3b", "table": table})
            } else {
                json!({"connId": c.id, "schema": null})
            };
            assert_lost(&call(method, params));
            assert_dropped_or_reconnected(&count_rows(c.id, "s3b", &table), 0);
            assert_eq!(count_of(&count_rows(s.conn().id, "s3b", &table)), 0, "{method}");
        }
    }

    fn cancel_past_the_wait_limit_returns_cancelled_and_the_next_command_runs(s: &Server) {
        let mut t = Tables::new(s);
        let setup = s.conn();
        let table = t.create(setup.id, &marker("s3b_ts_held"), "(x int)");
        for (method, needle) in [("countRows", table.as_str()), ("tableStats", "DATA_LENGTH")] {
            for in_tx in [false, true] {
                let proxy = hold_reply_proxy(s.port, needle.as_bytes().to_vec());
                let c = s.conn_with("disable", json!({"port": proxy.port}));
                if in_tx {
                    run_ok(c.id, "BEGIN");
                }
                let params = if method == "countRows" {
                    json!({"connId": c.id, "schema": "s3b", "table": table})
                } else {
                    json!({"connId": c.id, "schema": null})
                };
                let r = cancel_while_reply_held(&proxy, method, params);
                assert_eq!(err_code(&r), "cancelled", "{method} tx={in_tx}: {r}");
                if in_tx {
                    exec(c.id, "ROLLBACK");
                }
                assert_eq!(count_of(&count_rows(c.id, "s3b", &table)), 0, "{method} tx={in_tx}");
            }
        }
    }
}

/// MariaDB báo bảng versioned là `SYSTEM VERSIONED`, không phải `BASE TABLE`; MySQL không có loại này.
#[test]
fn table_stats_lists_mariadb_system_versioned_tables() {
    let Some(s) = server(Flavor::MariaDb, "table_stats_versioned") else {
        return;
    };
    let mut t = Tables::new(&s);
    let c = s.conn();
    let name = t.create(
        c.id,
        &marker("s3b_ts_ver"),
        "(x int) WITH SYSTEM VERSIONING",
    );
    let all = tables_of(&table_stats(c.id, None));
    assert_eq!(stat_of(&all, &name)["schema"], "s3b");
}
