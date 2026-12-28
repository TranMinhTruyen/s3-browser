//! N6: lệnh `commit` của MySQL 8.4 và MariaDB 11.4 qua `s3b_call`, với server thật (`test-env/`).
//! Mỗi test chạy cho cả hai server (macro `both!`); không có server thì in `SKIP` (hoặc fail khi
//! `S3B_REQUIRE_DB=1`).
//!
//! Mỗi test tạo bảng thật tên riêng trong database `s3b` (không dùng temp table vì `commit` tra
//! `information_schema`) và xoá khi kết thúc, kể cả khi assert fail.

mod common;
mod my_common;

use common::*;
use my_common::*;
use serde_json::{Value, json};
use std::sync::mpsc;
use std::thread;
use std::time::Duration;

const DB: &str = "s3b";

struct Table<'a> {
    conn: &'a Conn,
    name: String,
}

impl<'a> Table<'a> {
    fn new(conn: &'a Conn, test: &str, ddl: &str) -> Self {
        let name = marker(&format!("s3b_commit_{test}")).to_lowercase();
        ok(&conn.exec(&format!("DROP TABLE IF EXISTS {DB}.{name}")));
        ok(&conn.exec(&format!("CREATE TABLE {DB}.{name} ({ddl})")));
        Self { conn, name }
    }

    fn commit_raw(&self, body: Value) -> Value {
        let mut p = json!({"connId": self.conn.id, "schema": DB, "table": self.name});
        for (k, v) in body.as_object().unwrap() {
            p[k] = v.clone();
        }
        call("commit", p)
    }

    fn commit(&self, body: Value) -> Value {
        ok(&self.commit_raw(body)).clone()
    }

    fn scalar(&self, sql: &str) -> Value {
        self.conn
            .first(&sql.replace("{t}", &format!("{DB}.{}", self.name)))
    }

    fn sql(&self, sql: &str) {
        ok(&self
            .conn
            .exec(&sql.replace("{t}", &format!("{DB}.{}", self.name))));
    }
}

impl Drop for Table<'_> {
    fn drop(&mut self) {
        let _ = self.conn.exec("ROLLBACK");
        let _ = self
            .conn
            .exec(&format!("DROP TABLE IF EXISTS {DB}.{}", self.name));
    }
}

const BASE: &str = "id int primary key, name varchar(50) unique, data blob";

fn seed(t: &Table) {
    t.sql("INSERT INTO {t} VALUES (1,'a',NULL),(2,'b',NULL),(3,'c',NULL),(4,'d',NULL)");
}

both! {
    fn update_insert_delete_apply_in_one_transaction_with_blob(s: &Server) {
        let c = s.conn();
        let t = Table::new(&c, "apply", BASE);
        seed(&t);
        let r = t.commit(json!({
            "columns": ["id", "name", "data"],
            "updates": [
                {"original": ["1", "a", null], "changes": {"name": "a2"}},
                {"original": ["2", "b", null], "changes": {"data": "0x0aff"}}
            ],
            "inserts": [["10", "n", "0x00ff10"]],
            "deletes": [{"original": ["4", "d", null]}]
        }));
        assert_eq!(r["applied"], 4, "{r}");
        assert_eq!(r["total"], 4);
        assert_eq!(r["transaction"], true);
        assert!(r["failure"].is_null());
        assert_eq!(t.scalar("select count(*) from {t}"), "4");
        assert_eq!(t.scalar("select name from {t} where id = 1"), "a2");
        assert_eq!(t.scalar("select length(data) from {t} where id = 2"), "2");
        assert_eq!(t.scalar("select hex(data) from {t} where id = 2"), "0AFF");
        assert_eq!(t.scalar("select hex(data) from {t} where id = 10"), "00FF10");
        assert_eq!(t.scalar("select count(*) from {t} where id = 4"), "0");
    }

    fn deletes_run_before_updates_before_inserts_to_free_unique_keys(s: &Server) {
        let c = s.conn();
        let t = Table::new(&c, "order", BASE);
        seed(&t);
        let r = t.commit(json!({
            "columns": ["id", "name", "data"],
            "inserts": [["20", "a", null]],
            "updates": [{"original": ["3", "c", null], "changes": {"name": "b"}}],
            "deletes": [{"original": ["1", "a", null]}, {"original": ["2", "b", null]}]
        }));
        assert_eq!(r["applied"], 4, "{r}");
    }

    fn unique_violation_rolls_back_and_connection_stays_usable(s: &Server) {
        let c = s.conn();
        let t = Table::new(&c, "unique", BASE);
        seed(&t);
        let r = t.commit(json!({
            "columns": ["id", "name", "data"],
            "deletes": [{"original": ["4", "d", null]}],
            "updates": [
                {"original": ["1", "a", null], "changes": {"name": "a2"}},
                {"original": ["2", "b", null], "changes": {"name": "c"}}
            ]
        }));
        assert_eq!(r["applied"], 0, "{r}");
        assert_eq!(r["total"], 3);
        assert_eq!(r["failure"]["kind"], "update");
        assert_eq!(r["failure"]["key"], "id=2");
        assert!(
            r["failure"]["message"].as_str().unwrap().to_lowercase().contains("duplicate"),
            "{r}"
        );
        assert_eq!(t.scalar("select count(*) from {t}"), "4");
        assert_eq!(t.scalar("select name from {t} where id = 1"), "a");
        // Không kẹt transaction: ghi tiếp được.
        let r = t.commit(json!({"columns": ["id"], "deletes": [{"original": ["4"]}]}));
        assert_eq!(r["applied"], 1, "{r}");
    }

    fn table_without_pk_with_duplicate_rows_reports_matched_2_and_changes_nothing(s: &Server) {
        let c = s.conn();
        let t = Table::new(&c, "nopk", "a varchar(20), b varchar(20), data blob");
        t.sql("INSERT INTO {t} VALUES ('x','y',0x0aff),('x','y',0x0aff),('p',NULL,NULL)");
        let r = t.commit(json!({
            "columns": ["a", "b", "data"],
            "deletes": [{"original": ["x", "y", "0x0aff"]}]
        }));
        assert_eq!(r["applied"], 0, "{r}");
        assert_eq!(r["failure"]["kind"], "delete");
        assert_eq!(r["failure"]["key"], "a=x, b=y, data=0x0aff");
        assert_eq!(r["failure"]["message"], "expected 1 row, matched 2");
        assert_eq!(t.scalar("select count(*) from {t}"), "3");
        // UPDATE cũng đếm số dòng khớp (2), không phải số dòng đổi.
        let r = t.commit(json!({
            "columns": ["a", "b"],
            "updates": [{"original": ["x", "y"], "changes": {"b": "z"}}]
        }));
        assert_eq!(r["applied"], 0, "{r}");
        assert_eq!(r["failure"]["message"], "expected 1 row, matched 2");
        assert_eq!(t.scalar("select count(*) from {t} where b = 'y'"), "2");
    }

    fn table_without_pk_matches_null_with_is_null(s: &Server) {
        let c = s.conn();
        let t = Table::new(&c, "isnull", "a varchar(20), b varchar(20)");
        t.sql("INSERT INTO {t} VALUES ('p',NULL),('q','r')");
        let r = t.commit(json!({
            "columns": ["a", "b"],
            "updates": [{"original": ["p", null], "changes": {"b": "z"}}]
        }));
        assert_eq!(r["applied"], 1, "{r}");
        assert_eq!(t.scalar("select b from {t} where a = 'p'"), "z");
        // Ghi NULL vào ô đang có giá trị rồi xoá dòng đó bằng IS NULL.
        let r = t.commit(json!({
            "columns": ["a", "b"],
            "updates": [{"original": ["q", "r"], "changes": {"b": null}}]
        }));
        assert_eq!(r["applied"], 1, "{r}");
        let r = t.commit(json!({
            "columns": ["a", "b"],
            "deletes": [{"original": ["q", null]}]
        }));
        assert_eq!(r["applied"], 1, "{r}");
        assert_eq!(t.scalar("select count(*) from {t}"), "1");
    }

    fn writing_null_into_binary_and_other_columns(s: &Server) {
        let c = s.conn();
        let t = Table::new(&c, "nullbin", "id int primary key, b blob, v varbinary(8), n int, d datetime");
        t.sql("INSERT INTO {t} VALUES (1, 0x0aff, 0x01, 5, '2024-01-02 03:04:05')");
        for col in ["b", "v", "n", "d"] {
            let r = t.commit(json!({
                "columns": ["id", col],
                "updates": [{"original": ["1", null], "changes": {col: null}}]
            }));
            assert_eq!(r["applied"], 1, "{col}: {r}");
            assert_eq!(t.scalar(&format!("select count(*) from {{t}} where {col} is null")), "1", "{col}");
        }
    }

    fn matched_zero_when_row_missing(s: &Server) {
        let c = s.conn();
        let t = Table::new(&c, "zero", BASE);
        seed(&t);
        let r = t.commit(json!({
            "columns": ["id", "name"],
            "deletes": [{"original": ["99", "zz"]}]
        }));
        assert_eq!(r["applied"], 0);
        assert_eq!(r["failure"]["message"], "expected 1 row, matched 0");
        let r = t.commit(json!({
            "columns": ["id", "name"],
            "updates": [{"original": ["99", "zz"], "changes": {"name": "q"}}]
        }));
        assert_eq!(r["failure"]["message"], "expected 1 row, matched 0");
    }

    // Điểm kiểm 1 của rust-native: UPDATE ghi đúng giá trị cũ vẫn là matched 1 (`affected_rows` = 0).
    fn update_to_the_same_value_counts_as_matched_one(s: &Server) {
        let c = s.conn();
        let t = Table::new(&c, "same", "id int primary key, name varchar(50), qty int");
        t.sql("INSERT INTO {t} VALUES (1,'a',1),(2,'b',2)");
        let r = t.commit(json!({
            "columns": ["id", "name", "qty"],
            "updates": [
                {"original": ["1", "a", "1"], "changes": {"name": "a"}},
                {"original": ["2", "b", "2"], "changes": {"qty": "2"}}
            ]
        }));
        assert_eq!(r["applied"], 2, "{r}");
        assert!(r["failure"].is_null());
        // Giá trị chữ khác nhưng cùng số (`2.0` vào cột INT, so sánh `1.0` với INT 1).
        let r = t.commit(json!({
            "columns": ["id", "qty"],
            "updates": [{"original": ["2", "2"], "changes": {"qty": "2.0"}}]
        }));
        assert_eq!(r["applied"], 1, "{r}");
        assert_eq!(t.scalar("select qty from {t} where id = 2"), "2");
        let r = t.commit(json!({
            "columns": ["qty"],
            "deletes": [{"original": ["1.0"]}]
        }));
        assert_eq!(r["applied"], 1, "{r}");
        assert_eq!(t.scalar("select count(*) from {t}"), "1");
    }

    // RG-N6-01: tab SQL `UPDATE t SET v = v` vẫn báo rowsAffected 0 (không bật CLIENT_FOUND_ROWS).
    fn execute_update_same_value_still_reports_zero_rows_affected(s: &Server) {
        let c = s.conn();
        let t = Table::new(&c, "rg01", "id int primary key, v int");
        t.sql("INSERT INTO {t} VALUES (1,5),(2,6)");
        let r = c.exec(&format!("UPDATE {DB}.{} SET v = v", t.name));
        assert_eq!(statements(&r)[0]["rowsAffected"], 0, "{r}");
        let r = t.commit(json!({
            "columns": ["id", "v"],
            "updates": [{"original": ["1", "5"], "changes": {"v": "5"}}]
        }));
        assert_eq!(r["applied"], 1, "{r}");
        let r = c.exec(&format!("UPDATE {DB}.{} SET v = v", t.name));
        assert_eq!(statements(&r)[0]["rowsAffected"], 0, "{r}");
        let r = c.exec(&format!("UPDATE {DB}.{} SET v = v + 1", t.name));
        assert_eq!(statements(&r)[0]["rowsAffected"], 2, "{r}");
    }

    fn values_are_converted_to_the_column_type(s: &Server) {
        let c = s.conn();
        let t = Table::new(
            &c,
            "types",
            "id bigint primary key, n decimal(10,2), ts datetime, d date, b tinyint(1), \
             f double, u bigint unsigned, v varbinary(16), tx text",
        );
        let r = t.commit(json!({
            "columns": ["id", "n", "ts", "d", "b", "f", "u", "v", "tx"],
            "inserts": [[
                "9007199254740993", "12.50", "2024-01-02 03:04:05", "2024-02-29", "1",
                "1.5", "18446744073709551615", "0x0aff", "héllo 😀"
            ]]
        }));
        assert_eq!(r["applied"], 1, "{r}");
        assert_eq!(t.scalar("select cast(n as char) from {t}"), "12.50");
        assert_eq!(t.scalar("select cast(ts as char) from {t}"), "2024-01-02 03:04:05");
        assert_eq!(t.scalar("select cast(d as char) from {t}"), "2024-02-29");
        assert_eq!(t.scalar("select b from {t}"), "1");
        assert_eq!(t.scalar("select f from {t}"), "1.5");
        assert_eq!(t.scalar("select cast(u as char) from {t}"), "18446744073709551615");
        assert_eq!(t.scalar("select hex(v) from {t}"), "0AFF");
        assert_eq!(t.scalar("select tx from {t}"), "héllo 😀");
        // UPDATE tìm theo bigint ngoài miền an toàn của JS vẫn khớp đúng; ghi NULL vào cột số/ngày.
        let r = t.commit(json!({
            "columns": ["id", "n", "ts", "d"],
            "updates": [{
                "original": ["9007199254740993", "12.50", "2024-01-02 03:04:05", "2024-02-29"],
                "changes": {"n": null, "ts": "2025-12-31 23:59:59", "d": null}
            }]
        }));
        assert_eq!(r["applied"], 1, "{r}");
        assert_eq!(t.scalar("select count(*) from {t} where n is null and d is null"), "1");
        assert_eq!(t.scalar("select cast(ts as char) from {t}"), "2025-12-31 23:59:59");
    }

    // Bảng không PK: so sánh bằng với decimal/ngày/nhị phân vẫn khớp đúng một dòng.
    fn table_without_pk_matches_decimal_date_and_binary_originals(s: &Server) {
        let c = s.conn();
        let t = Table::new(&c, "nopktypes", "n decimal(10,2), d date, v varbinary(16), s varchar(10)");
        t.sql("INSERT INTO {t} VALUES (12.50,'2024-02-29',0x0aff,'x'),(7.25,'2024-03-01',NULL,'y')");
        let r = t.commit(json!({
            "columns": ["n", "d", "v", "s"],
            "updates": [{"original": ["12.50", "2024-02-29", "0x0aff", "x"], "changes": {"s": "x2"}}],
            "deletes": [{"original": ["7.25", "2024-03-01", null, "y"]}]
        }));
        assert_eq!(r["applied"], 2, "{r}");
        assert_eq!(t.scalar("select s from {t}"), "x2");
        assert_eq!(t.scalar("select count(*) from {t}"), "1");
    }

    fn wrong_typed_value_is_a_failure_of_that_statement(s: &Server) {
        let c = s.conn();
        let t = Table::new(&c, "badtype", BASE);
        seed(&t);
        let r = t.commit(json!({
            "columns": ["id", "name"],
            "deletes": [{"original": ["4", "d"]}],
            "inserts": [["not-a-number", "z"]]
        }));
        assert_eq!(r["applied"], 0, "{r}");
        assert_eq!(r["failure"]["kind"], "insert");
        assert_eq!(t.scalar("select count(*) from {t}"), "4");
    }

    fn invalid_hex_fails_that_statement_and_rolls_back(s: &Server) {
        let c = s.conn();
        let t = Table::new(&c, "hex", BASE);
        seed(&t);
        let r = t.commit(json!({
            "columns": ["id", "name", "data"],
            "deletes": [{"original": ["4", "d", null]}],
            "inserts": [["10", "n", "0xzz"]]
        }));
        assert_eq!(r["applied"], 0, "{r}");
        assert_eq!(r["failure"]["kind"], "insert");
        assert_eq!(r["failure"]["message"], "invalid hex value for column data");
        assert_eq!(t.scalar("select count(*) from {t}"), "4");
    }

    fn insert_all_null_uses_defaults(s: &Server) {
        let c = s.conn();
        let t = Table::new(
            &c,
            "default",
            "id int auto_increment primary key, name varchar(20) default 'dflt'",
        );
        let r = t.commit(json!({"columns": ["id", "name"], "inserts": [[null, null]]}));
        assert_eq!(r["applied"], 1, "{r}");
        assert_eq!(t.scalar("select name from {t}"), "dflt");
        assert_eq!(t.scalar("select id from {t}"), "1");
    }

    fn bad_requests_return_invalid_request_and_write_nothing(s: &Server) {
        let c = s.conn();
        let t = Table::new(&c, "invalid", BASE);
        seed(&t);
        let cases = [
            json!({"columns": []}),
            json!({"columns": ["id", "nope"], "deletes": [{"original": ["1", "x"]}]}),
            json!({"columns": ["id", "name"], "deletes": [{"original": ["1"]}]}),
            json!({"columns": ["id", "name"], "inserts": [["1"]]}),
            json!({"columns": ["id", "name"], "updates": [{"original": ["1", "a"], "changes": {}}]}),
            json!({"columns": ["id", "name"], "updates": [{"original": ["1", "a"], "changes": {"data": "x"}}]}),
        ];
        for b in cases {
            let r = t.commit_raw(b.clone());
            assert_eq!(err_code(&r), "invalidRequest", "{b}: {r}");
        }
        assert_eq!(t.scalar("select count(*) from {t}"), "4");
    }

    fn unknown_table_and_empty_change_set(s: &Server) {
        let c = s.conn();
        let r = call(
            "commit",
            json!({"connId": c.id, "schema": DB, "table": "s3b_no_such_table", "columns": ["id"], "deletes": [{"original": ["1"]}]}),
        );
        assert_eq!(err_code(&r), "tableNotFound");
        let t = Table::new(&c, "empty", BASE);
        let r = t.commit(json!({"columns": ["id"]}));
        assert_eq!((r["applied"].clone(), r["total"].clone()), (json!(0), json!(0)));
        assert!(r["failure"].is_null());
        let r = call("commit", json!({"connId": 987_654_321u64, "schema": DB, "table": t.name, "columns": ["id"]}));
        assert_eq!(err_code(&r), "connNotFound");
    }

    fn identifiers_are_quoted_and_values_are_bound(s: &Server) {
        let c = s.conn();
        let name = marker("s3b_commit_q").to_lowercase();
        // Tên bảng và cột có dấu backtick, khoảng trắng.
        ok(&c.exec(&format!(
            "CREATE TABLE {DB}.`{name} ``w` (`i d` int primary key, `n'm` varchar(60))"
        )));
        let r = call(
            "commit",
            json!({
                "connId": c.id, "schema": DB, "table": format!("{name} `w"), "columns": ["i d", "n'm"],
                "inserts": [["1", "x'); DROP TABLE t; --"]]
            }),
        );
        let res = ok(&r).clone();
        let got = c.first(&format!("select `n'm` from {DB}.`{name} ``w`"));
        let _ = c.exec(&format!("DROP TABLE {DB}.`{name} ``w`"));
        assert_eq!(res["applied"], 1, "{res}");
        assert_eq!(got, "x'); DROP TABLE t; --");
    }

    fn cancel_while_waiting_for_a_row_lock_returns_cancelled_and_writes_nothing(s: &Server) {
        let c = s.conn();
        let holder = s.conn();
        let t = Table::new(&c, "cancel", BASE);
        seed(&t);
        ok(&holder.exec("START TRANSACTION"));
        ok(&holder.exec(&format!("SELECT * FROM {DB}.{} WHERE id = 1 FOR UPDATE", t.name)));

        let id = next_id();
        let (conn, table) = (c.id, t.name.clone());
        let (tx, rx) = mpsc::channel();
        let h = thread::spawn(move || {
            let r = call_with_id(
                id,
                "commit",
                json!({
                    "connId": conn, "schema": DB, "table": table, "columns": ["id", "name"],
                    "deletes": [{"original": ["1", "a"]}]
                }),
            );
            let _ = tx.send(());
            r
        });
        // DELETE chờ khoá dòng; huỷ lặp tới khi xong.
        while rx.recv_timeout(Duration::from_millis(50)).is_err() {
            cancel(id);
        }
        let r = h.join().unwrap();
        assert_eq!(err_code(&r), "cancelled", "{r}");
        ok(&holder.exec("ROLLBACK"));
        assert_eq!(t.scalar("select count(*) from {t}"), "4");
        // Không còn transaction mở ở connection `c` và nó dùng lại được.
        assert_eq!(c.first("select @@autocommit"), "1");
        let r = t.commit(json!({"columns": ["id"], "deletes": [{"original": ["1"]}]}));
        assert_eq!(r["applied"], 1, "{r}");
        assert_eq!(t.scalar("select count(*) from {t}"), "3");
    }

    // R16: huỷ đúng lúc đang chờ trả lời `COMMIT`: server trả lời trong hạn thì báo đúng là đã ghi.
    fn cancel_while_commit_is_awaiting_its_reply_reports_what_the_server_did(s: &Server) {
        let c = s.conn();
        let t = Table::new(&c, "midcommit", BASE);
        seed(&t);
        let proxy = hold_reply_proxy(s.port, b"\x03COMMIT".to_vec());
        let writer = s.conn_with("disable", json!({"port": proxy.port}));
        let id = next_id();
        let params = json!({
            "connId": writer.id, "schema": DB, "table": t.name, "columns": ["id", "name"],
            "deletes": [{"original": ["1", "a"]}]
        });
        let h = thread::spawn(move || call_with_id(id, "commit", params));
        proxy.held.recv_timeout(Duration::from_secs(10)).expect("COMMIT chưa tới proxy");
        cancel(id);
        // Để lệnh huỷ có thời gian "thắng" nếu code không chờ trả lời.
        thread::sleep(Duration::from_secs(1));
        let _ = proxy.release.send(());
        let r = h.join().unwrap();
        assert_eq!(t.scalar("select count(*) from {t}"), "3", "server đã commit: {r}");
        assert_eq!(ok(&r)["applied"], 1, "{r}");
        assert_eq!(writer.first("select 1"), "1");
    }

    // COMMIT do người dùng huỷ dùng hạn 5 giây của SQL người dùng, không phải 10 giây của app.
    fn cancel_of_a_commit_that_never_answers_is_abandoned_in_five_seconds(s: &Server) {
        let c = s.conn();
        let t = Table::new(&c, "hungcommit", BASE);
        seed(&t);
        let proxy = hold_reply_proxy(s.port, b"\x03COMMIT".to_vec());
        let writer = s.conn_with("disable", json!({"port": proxy.port}));
        let id = next_id();
        let params = json!({
            "connId": writer.id, "schema": DB, "table": t.name, "columns": ["id", "name"],
            "deletes": [{"original": ["1", "a"]}]
        });
        let h = thread::spawn(move || call_with_id(id, "commit", params));
        proxy.held.recv_timeout(Duration::from_secs(10)).expect("COMMIT chưa tới proxy");
        let t0 = std::time::Instant::now();
        cancel(id);
        let r = h.join().unwrap();
        let elapsed = t0.elapsed();
        drop(proxy.release);
        assert_eq!(r["ok"], false, "không biết kết quả thì không được báo thành công: {r}");
        assert!(
            elapsed >= Duration::from_millis(4500) && elapsed < Duration::from_secs(7),
            "{elapsed:?}"
        );
    }

    // RG-N5-01 trên MySQL/MariaDB: method lạ vẫn bị từ chối, method cũ chạy như trước.
    fn old_methods_still_route(s: &Server) {
        let c = s.conn();
        assert_eq!(
            err_code(&call("noSuchMethod", json!({"connId": c.id}))),
            "invalidRequest"
        );
        assert_eq!(c.first("select 1"), "1");
    }
}
