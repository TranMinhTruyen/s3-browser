//! N1 (SP-23/db_objects): `tableStats` và `countRows` của PostgreSQL với server thật, PERF-N1-01,
//! RG-N1-01.

mod common;
mod pg_common;

use common::*;
use pg_common::*;
use serde_json::{Value, json};
use std::time::{Duration, Instant};

/// Schema tạm; xoá khi drop. Khai báo TRƯỚC connection giữ khoá để khoá được nhả trước khi xoá.
struct Schema<'a> {
    pg: &'a Server,
    name: String,
}

impl<'a> Schema<'a> {
    fn new(pg: &'a Server, name: String) -> Self {
        let c = pg.conn();
        run_ok(c.id, &format!("CREATE SCHEMA {}", quoted(&name)));
        Self { pg, name }
    }

    /// Tên đã quote `"schema"."table"`.
    fn at(&self, table: &str) -> String {
        format!("{}.{}", quoted(&self.name), quoted(table))
    }
}

impl Drop for Schema<'_> {
    fn drop(&mut self) {
        let c = self.pg.conn();
        exec(
            c.id,
            &format!("DROP SCHEMA IF EXISTS {} CASCADE", quoted(&self.name)),
        );
    }
}

fn quoted(name: &str) -> String {
    format!("\"{}\"", name.replace('"', "\"\""))
}

fn stats(conn: u64, schema: &str) -> Vec<Value> {
    tables_of(&table_stats(conn, Some(schema)))
}

fn number(v: &Value) -> u64 {
    v.as_u64().unwrap_or_else(|| panic!("không phải số: {v}"))
}

#[test]
fn rg_n1_01_postgres_old_read_commands_are_unchanged() {
    let Some(pg) = server("rg_n1_01") else { return };
    let s = Schema::new(&pg, marker("s3b_ts_rg"));
    let c = pg.conn();
    run_ok(
        c.id,
        &format!(
            "CREATE TABLE {} (id int primary key, name text)",
            s.at("t_rg")
        ),
    );
    run_ok(
        c.id,
        &format!("INSERT INTO {} VALUES (1,'a'),(2,'b')", s.at("t_rg")),
    );
    assert_old_read_commands(c.id, &s.name, "t_rg");
}

#[test]
fn table_stats_reports_tables_of_all_user_schemas_sorted_and_filters_by_schema() {
    let Some(pg) = server("ts_schemas") else {
        return;
    };
    let base = marker("s3b_ts");
    let a = Schema::new(&pg, format!("{base}_a"));
    let b = Schema::new(&pg, format!("{base}_b"));
    let c = pg.conn();
    // Tạo theo thứ tự ngược để thứ tự kết quả không đến từ thứ tự tạo.
    run_ok(c.id, &format!("CREATE TABLE {} (x int)", b.at("aaa")));
    run_ok(c.id, &format!("CREATE TABLE {} (x int)", a.at("tmp")));
    run_ok(
        c.id,
        &format!(
            "CREATE TABLE {} (x int primary key, y text)",
            a.at("orders")
        ),
    );
    run_ok(
        c.id,
        &format!(
            "INSERT INTO {} SELECT g, repeat('y', 100) FROM generate_series(1,100) g",
            a.at("orders")
        ),
    );
    run_ok(c.id, &format!("ANALYZE {}", a.at("orders")));
    run_ok(
        c.id,
        &format!(
            "COMMENT ON TABLE {} IS 'Đơn hàng 注文 ''x'''",
            a.at("orders")
        ),
    );
    run_ok(c.id, &format!("CREATE VIEW {} AS SELECT 1 AS x", a.at("v")));
    run_ok(
        c.id,
        &format!("CREATE MATERIALIZED VIEW {} AS SELECT 1 AS x", a.at("mv")),
    );

    let all = tables_of(&table_stats(c.id, None));
    let mine: Vec<(&str, &str)> = all
        .iter()
        .filter(|t| t["schema"].as_str().unwrap().starts_with(&base))
        .map(|t| (t["schema"].as_str().unwrap(), t["name"].as_str().unwrap()))
        .collect();
    assert_eq!(
        mine,
        [
            (a.name.as_str(), "orders"),
            (a.name.as_str(), "tmp"),
            (b.name.as_str(), "aaa")
        ]
    );
    for t in &all {
        let schema = t["schema"].as_str().unwrap();
        assert!(
            !["pg_catalog", "information_schema", "pg_toast"].contains(&schema),
            "{t}"
        );
        assert!(!schema.starts_with("pg_temp"), "{t}");
    }

    let only = stats(c.id, &a.name);
    assert_eq!(table_names(&only), ["orders", "tmp"]);
    let orders = stat_of(&only, "orders");
    assert_eq!(orders["rows"], 100);
    assert_eq!(orders["comment"], "Đơn hàng 注文 'x'");
    let size = c.first(&format!(
        "SELECT pg_total_relation_size('{}')",
        a.at("orders")
    ));
    assert_eq!(number(&orders["bytes"]).to_string(), size.as_str().unwrap());
    let tmp = stat_of(&only, "tmp");
    assert!(tmp["rows"].is_null(), "chưa ANALYZE phải là null: {tmp}");
    assert!(tmp["comment"].is_null(), "{tmp}");
    number(&tmp["bytes"]);
    // `tableStats` không được tự ANALYZE.
    let reltuples = c.first(&format!(
        "SELECT reltuples::int FROM pg_class WHERE oid = '{}'::regclass",
        a.at("tmp")
    ));
    assert_eq!(reltuples, "-1");
}

#[test]
fn table_stats_sums_the_whole_partition_tree_for_a_partitioned_table() {
    let Some(pg) = server("ts_partition") else {
        return;
    };
    let s = Schema::new(&pg, marker("s3b_ts_part"));
    let c = pg.conn();
    run_ok(
        c.id,
        &format!(
            "CREATE TABLE {} (k int, v text) PARTITION BY RANGE (k)",
            s.at("p")
        ),
    );
    run_ok(
        c.id,
        &format!(
            "CREATE TABLE {} PARTITION OF {} FOR VALUES FROM (0) TO (100)",
            s.at("p1"),
            s.at("p")
        ),
    );
    run_ok(
        c.id,
        &format!(
            "CREATE TABLE {} PARTITION OF {} FOR VALUES FROM (100) TO (300) PARTITION BY RANGE (k)",
            s.at("p2"),
            s.at("p")
        ),
    );
    run_ok(
        c.id,
        &format!(
            "CREATE TABLE {} PARTITION OF {} FOR VALUES FROM (100) TO (300)",
            s.at("p2a"),
            s.at("p2")
        ),
    );
    run_ok(
        c.id,
        &format!(
            "INSERT INTO {} SELECT g, repeat('v', 500) FROM generate_series(0,299) g",
            s.at("p")
        ),
    );
    let rows = stats(c.id, &s.name);
    let bytes = |name: &str| number(&stat_of(&rows, name)["bytes"]);
    assert!(bytes("p1") > 0 && bytes("p2a") > 0);
    assert_eq!(bytes("p"), bytes("p1") + bytes("p2a"));
    assert_eq!(bytes("p2"), bytes("p2a"));
    assert!(stat_of(&rows, "p")["rows"].is_null(), "p chưa ANALYZE");

    run_ok(c.id, &format!("ANALYZE {}", s.at("p")));
    // ANALYZE bảng cha ghi ước lượng cho cả cây (PostgreSQL 14+).
    for (name, expected) in [("p", "300"), ("p2", "200")] {
        let reltuples = c.first(&format!(
            "SELECT reltuples::int FROM pg_class WHERE oid = '{}'::regclass",
            s.at(name)
        ));
        assert_eq!(reltuples, expected, "{name}");
    }
    let rows = stats(c.id, &s.name);
    for (name, expected) in [("p1", 100), ("p2a", 200), ("p", 300), ("p2", 200)] {
        assert_eq!(stat_of(&rows, name)["rows"], expected, "{name}");
    }
}

/// PostgreSQL trước 14 luôn ghi `reltuples = 0` cho bảng cha, nên 0 ở bảng cha là chưa biết; 0 ở
/// bảng thường đã ANALYZE vẫn là 0 dòng.
#[test]
fn table_stats_of_analyzed_empty_tables_is_null_for_a_partitioned_parent_and_zero_otherwise() {
    let Some(pg) = server("ts_partition_empty") else {
        return;
    };
    let s = Schema::new(&pg, marker("s3b_ts_part0"));
    let c = pg.conn();
    run_ok(
        c.id,
        &format!("CREATE TABLE {} (k int) PARTITION BY RANGE (k)", s.at("p")),
    );
    run_ok(
        c.id,
        &format!(
            "CREATE TABLE {} PARTITION OF {} FOR VALUES FROM (0) TO (100)",
            s.at("p1"),
            s.at("p")
        ),
    );
    run_ok(c.id, &format!("CREATE TABLE {} (k int)", s.at("plain")));
    run_ok(c.id, &format!("ANALYZE {}", s.at("p")));
    run_ok(c.id, &format!("ANALYZE {}", s.at("plain")));
    // Bảo đảm test đi đúng vào ca `p` có ước lượng bằng 0, không phải -1.
    let reltuples = c.first(&format!(
        "SELECT reltuples::int FROM pg_class WHERE oid = '{}'::regclass",
        s.at("p")
    ));
    assert_eq!(reltuples, "0");

    let rows = stats(c.id, &s.name);
    assert!(stat_of(&rows, "p")["rows"].is_null(), "{rows:?}");
    assert_eq!(stat_of(&rows, "p1")["rows"], 0);
    assert_eq!(stat_of(&rows, "plain")["rows"], 0);
}

#[test]
fn table_stats_binds_the_schema_name_so_quotes_are_data() {
    let Some(pg) = server("ts_quote") else { return };
    let s = Schema::new(&pg, marker("s3b_ts_o'q\"é"));
    let c = pg.conn();
    run_ok(c.id, &format!("CREATE TABLE {} (x int)", s.at("inside")));
    assert_eq!(table_names(&stats(c.id, &s.name)), ["inside"]);
    for missing in ["no'such", "x'; DROP SCHEMA public CASCADE; --", ""] {
        assert_eq!(stats(c.id, missing), Vec::<Value>::new(), "{missing}");
    }
}

#[test]
fn count_rows_counts_and_quotes_names_and_reports_missing_tables() {
    let Some(pg) = server("ts_count") else { return };
    let s = Schema::new(&pg, marker("s3b_ts_cnt"));
    let c = pg.conn();
    run_ok(c.id, &format!("CREATE TABLE {} (x int)", s.at("empty_t")));
    assert_eq!(count_of(&count_rows(c.id, &s.name, "empty_t")), 0);
    for name in ["my table", "a\"b'c", "Đơn Hàng", "UPPER"] {
        run_ok(
            c.id,
            &format!(
                "CREATE TABLE {} AS SELECT g FROM generate_series(1,1234) g",
                s.at(name)
            ),
        );
        assert_eq!(count_of(&count_rows(c.id, &s.name, name)), 1234, "{name}");
    }
    for (schema, table) in [
        (s.name.as_str(), "nope"),
        (s.name.as_str(), "upper"),
        (s.name.as_str(), ""),
        ("no_such_schema", "empty_t"),
        (s.name.as_str(), "x\"; DROP TABLE empty_t; --"),
    ] {
        let r = count_rows(c.id, schema, table);
        assert_eq!(err_code(&r), "tableNotFound", "{schema}.{table}: {r}");
    }
    assert_eq!(count_of(&count_rows(c.id, &s.name, "empty_t")), 0);
}

#[test]
fn a_sql_error_from_new_commands_is_sql_error_and_the_connection_recovers() {
    let Some(pg) = server("ts_sql_error") else {
        return;
    };
    let s = Schema::new(&pg, marker("s3b_ts_err"));
    let c = pg.conn();
    run_ok(c.id, &format!("CREATE TABLE {} (x int)", s.at("t")));
    run_ok(c.id, "BEGIN");
    exec(c.id, "SELECT 1/0");
    let r = table_stats(c.id, Some(&s.name));
    assert_eq!(err_code(&r), "sqlError", "{r}");
    let r = count_rows(c.id, &s.name, "t");
    assert_eq!(err_code(&r), "sqlError", "{r}");
    run_ok(c.id, "ROLLBACK");
    assert_eq!(count_of(&count_rows(c.id, &s.name, "t")), 0);
}

#[test]
fn cancel_while_counting_returns_cancelled_in_and_outside_a_transaction() {
    let Some(pg) = server("ts_cancel_count") else {
        return;
    };
    let s = Schema::new(&pg, marker("s3b_ts_cancel"));
    let table = marker("locked");
    let (c, holder, monitor) = (pg.conn(), pg.conn(), pg.conn());
    run_ok(c.id, &format!("CREATE TABLE {} (x int)", s.at(&table)));
    for in_tx in [false, true] {
        run_ok(holder.id, "BEGIN");
        run_ok(
            holder.id,
            &format!("LOCK TABLE {} IN ACCESS EXCLUSIVE MODE", s.at(&table)),
        );
        if in_tx {
            run_ok(c.id, "BEGIN");
        }
        let id = next_id();
        let t = call_in_thread(
            id,
            "countRows",
            json!({"connId": c.id, "schema": s.name, "table": table}),
        );
        let deadline = Instant::now() + Duration::from_secs(10);
        let sql = format!(
            "SELECT count(*) FROM pg_stat_activity WHERE state = 'active' AND wait_event_type = 'Lock' \
             AND pid <> pg_backend_pid() AND query LIKE '%{table}%'"
        );
        while monitor.first(&sql) != "1" {
            assert!(!t.is_finished(), "countRows không chờ khoá: {:?}", t.join());
            assert!(Instant::now() < deadline, "countRows không thấy chờ khoá");
        }
        cancel(id);
        let r = join_call(t, 10);
        assert_eq!(err_code(&r), "cancelled", "tx={in_tx}: {r}");
        run_ok(holder.id, "ROLLBACK");
        if in_tx {
            run_ok(c.id, "ROLLBACK");
        }
        assert_eq!(count_of(&count_rows(c.id, &s.name, &table)), 0);
        run_ok(c.id, "SELECT 1");
    }
}

#[test]
fn cancel_past_the_wait_limit_returns_cancelled_and_the_next_command_runs() {
    let Some(pg) = server("ts_cancel_held") else {
        return;
    };
    let s = Schema::new(&pg, marker("s3b_ts_held"));
    let table = marker("held");
    let setup = pg.conn();
    run_ok(setup.id, &format!("CREATE TABLE {} (x int)", s.at(&table)));
    for (method, needle) in [
        ("countRows", table.as_str()),
        ("tableStats", "pg_total_relation_size"),
    ] {
        for in_tx in [false, true] {
            let proxy = hold_reply_proxy(pg.port, needle.as_bytes().to_vec());
            let r = call(
                "open",
                pg.params_with("disable", json!({"port": proxy.port})),
            );
            let conn = ok(&r)["connId"].as_u64().unwrap();
            if in_tx {
                run_ok(conn, "BEGIN");
            }
            let params = if method == "countRows" {
                json!({"connId": conn, "schema": s.name, "table": table})
            } else {
                json!({"connId": conn, "schema": s.name})
            };
            let r = cancel_while_reply_held(&proxy, method, params);
            assert_eq!(err_code(&r), "cancelled", "{method} tx={in_tx}: {r}");
            if in_tx {
                exec(conn, "ROLLBACK");
            }
            assert_eq!(
                count_of(&count_rows(conn, &s.name, &table)),
                0,
                "{method} tx={in_tx}"
            );
            call("close", json!({"connId": conn}));
        }
    }
}

#[test]
fn losing_the_connection_during_new_commands_is_an_error_and_a_new_one_works() {
    let Some(pg) = server("ts_cut") else { return };
    let s = Schema::new(&pg, marker("s3b_ts_cut"));
    let setup = pg.conn();
    let table = marker("cut");
    run_ok(setup.id, &format!("CREATE TABLE {} (x int)", s.at(&table)));
    for (method, needle) in [
        ("countRows", table.as_str()),
        ("tableStats", "pg_total_relation_size"),
    ] {
        let port = cut_reply_proxy(pg.port, needle.as_bytes().to_vec());
        let r = call("open", pg.params_with("disable", json!({"port": port})));
        let conn = ok(&r)["connId"].as_u64().unwrap();
        let params = if method == "countRows" {
            json!({"connId": conn, "schema": s.name, "table": table})
        } else {
            json!({"connId": conn, "schema": s.name})
        };
        assert_lost(&call(method, params));
        // Driver PostgreSQL không tự gỡ connection đã chết (có từ trước N1): lệnh sau vẫn phải
        // trả lời ngay, bằng lỗi rõ.
        assert_lost(&count_rows(conn, &s.name, &table));
        let fresh = pg.conn();
        assert_eq!(
            count_of(&count_rows(fresh.id, &s.name, &table)),
            0,
            "{method}"
        );
        call("close", json!({"connId": conn}));
    }
}

/// 10.000 bảng; tạo và xoá theo lô vì một transaction không giữ nổi ngần ấy khoá.
struct ManyTables<'a>(Schema<'a>);

impl ManyTables<'_> {
    const TOTAL: usize = 10_000;

    fn batches(&self, statement: &str) {
        let c = self.0.pg.conn();
        for from in (1..=Self::TOTAL).step_by(1000) {
            let to = from + 999;
            let name = &self.0.name;
            exec(
                c.id,
                &format!(
                    "DO $$ BEGIN FOR i IN {from}..{to} LOOP \
                 EXECUTE format('{statement}', '{name}', 't' || i); END LOOP; END $$"
                ),
            );
        }
    }
}

impl Drop for ManyTables<'_> {
    fn drop(&mut self) {
        self.batches("DROP TABLE IF EXISTS %I.%I");
    }
}

#[test]
fn perf_n1_01_table_stats_of_ten_thousand_tables_takes_at_most_two_seconds() {
    let Some(pg) = server("perf_n1_01") else {
        return;
    };
    let many = ManyTables(Schema::new(&pg, marker("s3b_ts_perf")));
    many.batches("CREATE TABLE %I.%I (x int)");
    let c = pg.conn();
    let started = Instant::now();
    let r = table_stats(c.id, Some(&many.0.name));
    let took = started.elapsed();
    assert_eq!(tables_of(&r).len(), ManyTables::TOTAL);
    eprintln!("PERF-N1-01: tableStats 10.000 bảng mất {took:?}");
    assert!(took <= Duration::from_secs(2), "{took:?}");
}
