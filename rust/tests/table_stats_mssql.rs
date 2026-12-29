//! N1 (SP-23/db_objects): `tableStats` và `countRows` của SQL Server với server thật, RG-N1-01.

mod common;
mod mssql_common;

use common::*;
use mssql_common::*;
use serde_json::{Value, json};
use std::time::{Duration, Instant};

fn quoted(name: &str) -> String {
    format!("[{}]", name.replace(']', "]]"))
}

/// Schema tạm trong `master`; xoá bảng rồi schema khi drop. Khai báo TRƯỚC connection giữ khoá.
struct Schema<'a> {
    s: &'a Server,
    name: String,
    objects: Vec<(&'static str, String)>,
}

impl<'a> Schema<'a> {
    fn new(s: &'a Server, name: String) -> Self {
        let c = s.conn();
        run_ok(c.id, &format!("CREATE SCHEMA {}", quoted(&name)));
        Self {
            s,
            name,
            objects: Vec::new(),
        }
    }

    fn at(&self, table: &str) -> String {
        format!("{}.{}", quoted(&self.name), quoted(table))
    }

    fn table(&mut self, conn: u64, table: &str, body: &str) -> String {
        let at = self.at(table);
        run_ok(conn, &format!("CREATE TABLE {at} {body}"));
        self.objects.push(("TABLE", at.clone()));
        at
    }

    fn view(&mut self, conn: u64, view: &str) {
        let at = self.at(view);
        run_ok(conn, &format!("CREATE VIEW {at} AS SELECT 1 AS x"));
        self.objects.push(("VIEW", at));
    }
}

impl Drop for Schema<'_> {
    fn drop(&mut self) {
        let c = self.s.conn();
        for (kind, at) in &self.objects {
            exec(c.id, &format!("DROP {kind} IF EXISTS {at}"));
        }
        exec(
            c.id,
            &format!("DROP SCHEMA IF EXISTS {}", quoted(&self.name)),
        );
    }
}

fn describe(conn: u64, schema: &str, table: &str, column: Option<&str>, text: &str) {
    let column = column.map_or(String::new(), |c| format!(", N'COLUMN', N'{c}'"));
    run_ok(
        conn,
        &format!(
            "EXEC sys.sp_addextendedproperty N'MS_Description', N'{text}', N'SCHEMA', N'{schema}', N'TABLE', N'{table}'{column}"
        ),
    );
}

mssql! {
    fn rg_n1_01_old_read_commands_are_unchanged(s: &Server) {
        let mut sc = Schema::new(s, marker("s3b_ts_rg"));
        let c = s.conn();
        let at = sc.table(c.id, "t_rg", "(id int primary key, name nvarchar(20))");
        run_ok(c.id, &format!("INSERT INTO {at} VALUES (1,'a'),(2,'b')"));
        assert_old_read_commands(c.id, &sc.name, "t_rg");
    }

    fn table_stats_reports_exact_rows_bytes_and_table_comments_per_schema(s: &Server) {
        let base = marker("s3b_ts");
        let mut a = Schema::new(s, format!("{base}_a"));
        let mut b = Schema::new(s, format!("{base}_b"));
        let c = s.conn();
        b.table(c.id, "aaa", "(x int)");
        a.table(c.id, "tmp", "(x int, y int)");
        // Clustered + 2 nonclustered index + LOB: số dòng không được nhân lên theo index/allocation.
        let orders = a.table(c.id, "orders", "(x int primary key, y nvarchar(max), z int)");
        run_ok(c.id, &format!("CREATE INDEX ix_z ON {orders}(z)"));
        run_ok(c.id, &format!("CREATE INDEX ix_x ON {orders}(x, z)"));
        run_ok(c.id, &format!(
            "INSERT INTO {orders} SELECT TOP (1000) n, REPLICATE(CAST(N'y' AS nvarchar(max)), 5000), n \
             FROM (SELECT ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) AS n FROM sys.all_objects) q"
        ));
        describe(c.id, &a.name, "orders", None, "Đơn hàng 注文");
        describe(c.id, &a.name, "tmp", Some("x"), "chú thích của cột");
        a.view(c.id, "v");

        let all = tables_of(&table_stats(c.id, None));
        let mine: Vec<(&str, &str)> = all
            .iter()
            .filter(|t| t["schema"].as_str().unwrap().starts_with(&base))
            .map(|t| (t["schema"].as_str().unwrap(), t["name"].as_str().unwrap()))
            .collect();
        assert_eq!(
            mine,
            [(a.name.as_str(), "orders"), (a.name.as_str(), "tmp"), (b.name.as_str(), "aaa")]
        );
        for t in &all {
            assert!(t["schema"] != "sys" && t["schema"] != "INFORMATION_SCHEMA", "{t}");
        }

        let only = tables_of(&table_stats(c.id, Some(&a.name)));
        assert_eq!(table_names(&only), ["orders", "tmp"]);
        let o = stat_of(&only, "orders");
        assert_eq!(o["rows"], 1000);
        assert_eq!(o["comment"], "Đơn hàng 注文");
        let size = c.first(&format!(
            "SELECT CAST(SUM(a.total_pages) * 8192 AS bigint) FROM sys.partitions p \
             JOIN sys.allocation_units a ON (a.type IN (1,3) AND a.container_id = p.hobt_id) \
             OR (a.type = 2 AND a.container_id = p.partition_id) \
             WHERE p.object_id = OBJECT_ID(N'{orders}')"
        ));
        assert_eq!(o["bytes"].as_u64().unwrap().to_string(), size.as_str().unwrap());
        let t = stat_of(&only, "tmp");
        assert_eq!(t["rows"], 0, "{t}");
        assert!(t["bytes"].is_u64(), "bảng rỗng: bytes là số (0), {t}");
        assert!(t["comment"].is_null(), "comment của cột không phải của bảng: {t}");
    }

    fn table_stats_binds_the_schema_name_so_quotes_are_data(s: &Server) {
        let mut sc = Schema::new(s, marker("s3b_ts_o'q]é"));
        let c = s.conn();
        sc.table(c.id, "inside", "(x int)");
        assert_eq!(table_names(&tables_of(&table_stats(c.id, Some(&sc.name)))), ["inside"]);
        for missing in ["no'such", "x'; DROP TABLE y; --", ""] {
            assert_eq!(tables_of(&table_stats(c.id, Some(missing))), Vec::<Value>::new(), "{missing}");
        }
    }

    fn count_rows_counts_and_quotes_names_and_reports_missing_tables(s: &Server) {
        let mut sc = Schema::new(s, marker("s3b_ts_cnt"));
        let c = s.conn();
        sc.table(c.id, "empty_t", "(x int)");
        assert_eq!(count_of(&count_rows(c.id, &sc.name, "empty_t")), 0);
        for name in ["my table", "a]b'c\"d", "đơn hàng"] {
            let at = sc.table(c.id, name, "(x int)");
            run_ok(c.id, &format!(
                "INSERT INTO {at} SELECT TOP (1234) 1 FROM sys.all_objects a CROSS JOIN sys.all_objects b"
            ));
            assert_eq!(count_of(&count_rows(c.id, &sc.name, name)), 1234, "{name}");
        }
        for (schema, table) in [
            (sc.name.as_str(), "nope"),
            (sc.name.as_str(), ""),
            ("no_such_schema", "empty_t"),
            (sc.name.as_str(), "x]; DROP TABLE empty_t; --"),
        ] {
            let r = count_rows(c.id, schema, table);
            assert_eq!(err_code(&r), "tableNotFound", "{schema}.{table}: {r}");
        }
        assert_eq!(count_of(&count_rows(c.id, &sc.name, "empty_t")), 0);
    }

    fn cancel_while_counting_returns_cancelled_in_and_outside_a_transaction(s: &Server) {
        let mut sc = Schema::new(s, marker("s3b_ts_cancel"));
        let table = marker("locked");
        let (c, holder, monitor) = (s.conn(), s.conn(), s.conn());
        let at = sc.table(c.id, &table, "(x int)");
        run_ok(c.id, &format!("INSERT INTO {at} VALUES (1)"));
        for in_tx in [false, true] {
            run_ok(holder.id, "BEGIN TRANSACTION");
            run_ok(holder.id, &format!("UPDATE {at} WITH (TABLOCKX) SET x = x"));
            if in_tx {
                run_ok(c.id, "BEGIN TRANSACTION");
            }
            let id = next_id();
            let t = call_in_thread(id, "countRows", json!({"connId": c.id, "schema": sc.name, "table": table}));
            let sql = format!(
                "SELECT CAST(COUNT(*) AS int) FROM sys.dm_exec_requests r \
                 CROSS APPLY sys.dm_exec_sql_text(r.sql_handle) q \
                 WHERE r.session_id <> @@SPID AND r.blocking_session_id <> 0 AND q.text LIKE '%{table}%'"
            );
            let deadline = Instant::now() + Duration::from_secs(10);
            while monitor.first(&sql) != "1" {
                assert!(!t.is_finished(), "countRows không chờ khoá: {:?}", t.join());
                assert!(Instant::now() < deadline, "countRows không thấy chờ khoá");
            }
            cancel(id);
            let r = join_call(t, 15);
            assert_eq!(err_code(&r), "cancelled", "tx={in_tx}: {r}");
            run_ok(holder.id, "ROLLBACK");
            if in_tx {
                exec(c.id, "IF @@TRANCOUNT > 0 ROLLBACK");
            }
            // Câu đầu sau huỷ có thể là thông báo "connection was reset"; `countRows` phải chạy luôn.
            assert_eq!(count_of(&count_rows(c.id, &sc.name, &table)), 1);
        }
    }

    fn losing_the_connection_during_new_commands_is_an_error_and_a_new_one_works(s: &Server) {
        let mut sc = Schema::new(s, marker("s3b_ts_cut"));
        let table = marker("cut");
        let setup = s.conn();
        sc.table(setup.id, &table, "(x int)");
        for (method, needle) in [("countRows", table.as_str()), ("tableStats", "allocation_units")] {
            let needle: Vec<u8> = needle.encode_utf16().flat_map(u16::to_le_bytes).collect();
            let port = cut_reply_proxy(s.port, needle);
            let c = s.conn_with("disable", json!({"port": port}));
            let params = if method == "countRows" {
                json!({"connId": c.id, "schema": sc.name, "table": table})
            } else {
                json!({"connId": c.id, "schema": sc.name})
            };
            assert_lost(&call(method, params));
            assert_dropped_or_reconnected(&count_rows(c.id, &sc.name, &table), 0);
            assert_eq!(count_of(&count_rows(s.conn().id, &sc.name, &table)), 0, "{method}");
        }
    }

    fn cancel_past_the_wait_limit_returns_cancelled_and_the_next_command_runs(s: &Server) {
        let mut sc = Schema::new(s, marker("s3b_ts_held"));
        let table = marker("held");
        let setup = s.conn();
        sc.table(setup.id, &table, "(x int)");
        for (method, needle) in [("countRows", table.as_str()), ("tableStats", "allocation_units")] {
            for in_tx in [false, true] {
                // TDS gửi text bằng UTF-16LE.
                let needle: Vec<u8> = needle.encode_utf16().flat_map(u16::to_le_bytes).collect();
                let proxy = hold_reply_proxy(s.port, needle);
                let c = s.conn_with("disable", json!({"port": proxy.port}));
                if in_tx {
                    run_ok(c.id, "BEGIN TRANSACTION");
                }
                let params = if method == "countRows" {
                    json!({"connId": c.id, "schema": sc.name, "table": table})
                } else {
                    json!({"connId": c.id, "schema": sc.name})
                };
                let r = cancel_while_reply_held(&proxy, method, params);
                assert_eq!(err_code(&r), "cancelled", "{method} tx={in_tx}: {r}");
                if in_tx {
                    // Mất transaction thì câu đầu sau đó là thông báo reset; câu này nhận thông báo đó.
                    exec(c.id, "IF @@TRANCOUNT > 0 ROLLBACK");
                }
                assert_eq!(count_of(&count_rows(c.id, &sc.name, &table)), 0, "{method} tx={in_tx}");
            }
        }
    }
}
