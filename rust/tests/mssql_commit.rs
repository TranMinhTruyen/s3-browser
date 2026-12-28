//! N6: lệnh `commit` của SQL Server 2022 qua `s3b_call`, với server thật (`test-env/`); không có
//! server thì in `SKIP` (hoặc fail khi `S3B_REQUIRE_DB=1`).
//!
//! Mỗi test tạo bảng thật tên riêng trong `master.dbo` (không dùng `#temp` vì `commit` tra catalog
//! theo schema) và xoá khi kết thúc, kể cả khi assert fail.

mod common;
mod mssql_common;

use common::*;
use mssql_common::*;
use serde_json::{Value, json};
use std::sync::{Mutex, MutexGuard, mpsc};
use std::thread;
use std::time::Duration;

/// DDL trên `master` và truy vấn catalog của `table_info` ở các test chạy song song có thể
/// deadlock với nhau (lỗi 1205); mỗi test giữ khoá này suốt vòng đời bảng của nó.
static CATALOG: Mutex<()> = Mutex::new(());

fn catalog_lock() -> MutexGuard<'static, ()> {
    CATALOG.lock().unwrap_or_else(|e| e.into_inner())
}

struct Table<'a> {
    conn: &'a Conn,
    name: String,
    // Khai báo sau cùng để nhả khoá sau khi `Drop` đã xoá bảng.
    _lock: MutexGuard<'static, ()>,
}

impl<'a> Table<'a> {
    fn new(conn: &'a Conn, test: &str, ddl: &str) -> Self {
        let lock = catalog_lock();
        let name = marker(&format!("s3b_commit_{test}")).to_lowercase();
        ok(&conn.exec(&format!("DROP TABLE IF EXISTS dbo.{name}")));
        ok(&conn.exec(&format!("CREATE TABLE dbo.{name} ({ddl})")));
        Self {
            conn,
            name,
            _lock: lock,
        }
    }

    fn commit_raw(&self, body: Value) -> Value {
        let mut p = json!({"connId": self.conn.id, "schema": "dbo", "table": self.name});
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
            .first(&sql.replace("{t}", &format!("dbo.{}", self.name)))
    }

    fn sql(&self, sql: &str) {
        ok(&self
            .conn
            .exec(&sql.replace("{t}", &format!("dbo.{}", self.name))));
    }
}

impl Drop for Table<'_> {
    fn drop(&mut self) {
        let _ = self.conn.exec("IF @@TRANCOUNT > 0 ROLLBACK");
        let _ = self
            .conn
            .exec(&format!("DROP TABLE IF EXISTS dbo.{}", self.name));
    }
}

/// Ghi NULL vào từng cột `cols` của dòng id=1 (một commit mỗi cột), gom mọi cột lỗi rồi assert một lần.
fn assert_null_writes(t: &Table, cols: &[&str]) {
    let mut bad = vec![];
    for col in cols {
        let r = t.commit_raw(json!({
            "columns": ["id", col],
            "updates": [{"original": ["1", null], "changes": {*col: null}}]
        }));
        let r = ok(&r);
        let nulls = t.scalar(&format!(
            "select cast(count(*) as int) from {{t}} where {col} is null"
        ));
        if r["applied"] != 1 || nulls != "1" {
            bad.push(format!("{col}: {r}"));
        }
    }
    assert!(bad.is_empty(), "ghi NULL lỗi ở:\n{}", bad.join("\n"));
}

const BASE: &str = "id int primary key, name nvarchar(50) unique, data varbinary(max)";

fn seed(t: &Table) {
    t.sql("INSERT INTO {t} VALUES (1,N'a',NULL),(2,N'b',NULL),(3,N'c',NULL),(4,N'd',NULL)");
}

mssql! {
    fn update_insert_delete_apply_in_one_transaction_with_varbinary(s: &Server) {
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
        assert_eq!(t.scalar("select cast(count(*) as int) from {t}"), "4");
        assert_eq!(t.scalar("select name from {t} where id = 1"), "a2");
        assert_eq!(t.scalar("select cast(datalength(data) as int) from {t} where id = 2"), "2");
        assert_eq!(t.scalar("select convert(varchar(max), data, 2) from {t} where id = 2"), "0AFF");
        assert_eq!(t.scalar("select convert(varchar(max), data, 2) from {t} where id = 10"), "00FF10");
        assert_eq!(t.scalar("select cast(count(*) as int) from {t} where id = 4"), "0");
        // Phiên vẫn dùng bình thường sau commit (transaction đã đóng, không có thông báo reset).
        assert_eq!(t.scalar("select cast(@@trancount as int)"), "0");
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
        assert_eq!(t.scalar("select cast(count(*) as int) from {t}"), "4");
        assert_eq!(t.scalar("select name from {t} where id = 1"), "a");
        assert_eq!(t.scalar("select cast(@@trancount as int)"), "0");
        let r = t.commit(json!({"columns": ["id"], "deletes": [{"original": ["4"]}]}));
        assert_eq!(r["applied"], 1, "{r}");
    }

    fn table_without_pk_with_duplicate_rows_reports_matched_2_and_changes_nothing(s: &Server) {
        let c = s.conn();
        let t = Table::new(&c, "nopk", "a nvarchar(20), b nvarchar(20), data varbinary(16)");
        t.sql("INSERT INTO {t} VALUES (N'x',N'y',0x0aff),(N'x',N'y',0x0aff),(N'p',NULL,NULL)");
        let r = t.commit(json!({
            "columns": ["a", "b", "data"],
            "deletes": [{"original": ["x", "y", "0x0aff"]}]
        }));
        assert_eq!(r["applied"], 0, "{r}");
        assert_eq!(r["failure"]["kind"], "delete");
        assert_eq!(r["failure"]["key"], "a=x, b=y, data=0x0aff");
        assert_eq!(r["failure"]["message"], "expected 1 row, matched 2");
        assert_eq!(t.scalar("select cast(count(*) as int) from {t}"), "3");
        let r = t.commit(json!({
            "columns": ["a", "b"],
            "updates": [{"original": ["x", "y"], "changes": {"b": "z"}}]
        }));
        assert_eq!(r["applied"], 0, "{r}");
        assert_eq!(r["failure"]["message"], "expected 1 row, matched 2");
        assert_eq!(t.scalar("select cast(count(*) as int) from {t} where b = N'y'"), "2");
    }

    fn table_without_pk_matches_null_with_is_null(s: &Server) {
        let c = s.conn();
        let t = Table::new(&c, "isnull", "a nvarchar(20), b nvarchar(20)");
        t.sql("INSERT INTO {t} VALUES (N'p',NULL),(N'q',N'r')");
        let r = t.commit(json!({
            "columns": ["a", "b"],
            "updates": [{"original": ["p", null], "changes": {"b": "z"}}]
        }));
        assert_eq!(r["applied"], 1, "{r}");
        assert_eq!(t.scalar("select b from {t} where a = N'p'"), "z");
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
        assert_eq!(t.scalar("select cast(count(*) as int) from {t}"), "1");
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

    // SQL Server đếm dòng khớp kể cả khi ghi lại đúng giá trị cũ.
    fn update_to_the_same_value_counts_as_matched_one(s: &Server) {
        let c = s.conn();
        let t = Table::new(&c, "same", "id int primary key, name nvarchar(50), qty int");
        t.sql("INSERT INTO {t} VALUES (1,N'a',1),(2,N'b',2)");
        let r = t.commit(json!({
            "columns": ["id", "name", "qty"],
            "updates": [
                {"original": ["1", "a", "1"], "changes": {"name": "a"}},
                {"original": ["2", "b", "2"], "changes": {"qty": "2"}}
            ]
        }));
        assert_eq!(r["applied"], 2, "{r}");
        assert_eq!(t.scalar("select cast(count(*) as int) from {t}"), "2");
    }

    // N6b: `2.0`/`3.0` vào cột INT được chuẩn hoá thành số nguyên (cả SET lẫn WHERE theo PK `1.0`);
    // `2.5` vẫn là failure Msg 245 của câu đó, DB không đổi.
    fn decimal_text_into_int_column_is_written(s: &Server) {
        let c = s.conn();
        let t = Table::new(&c, "intdec", "id int primary key, qty int");
        t.sql("INSERT INTO {t} VALUES (1,1),(2,2)");
        let r = t.commit(json!({
            "columns": ["id", "qty"],
            "updates": [
                {"original": ["2", "2"], "changes": {"qty": "3.0"}},
                {"original": ["1.0", "1.0"], "changes": {"qty": "5"}}
            ]
        }));
        assert_eq!(r["applied"], 2, "{r}");
        assert_eq!(t.scalar("select cast(qty as int) from {t} where id = 2"), "3");
        assert_eq!(t.scalar("select cast(qty as int) from {t} where id = 1"), "5");
        let r = t.commit(json!({
            "columns": ["id", "qty"],
            "updates": [{"original": ["2", "3"], "changes": {"qty": "2.5"}}]
        }));
        assert_eq!(r["applied"], 0, "{r}");
        assert_eq!(r["failure"]["kind"], "update");
        assert!(r["failure"]["message"].as_str().unwrap().contains("Conversion failed"), "{r}");
        assert_eq!(t.scalar("select cast(sum(qty) as int) from {t}"), "8");
        assert_eq!(t.scalar("select cast(@@trancount as int)"), "0");
    }

    // N6b: một UPDATE vừa NULL vào varbinary vừa `4.0` vào INT; `@Pn` sau `NULL` vẫn liên tục.
    fn null_binary_and_decimal_int_in_one_update(s: &Server) {
        let c = s.conn();
        let t = Table::new(&c, "mixed", "id int primary key, vb varbinary(max), qty int, nm nvarchar(10)");
        t.sql("INSERT INTO {t} VALUES (1, 0x0aff, 1, N'a')");
        let r = t.commit(json!({
            "columns": ["id", "vb", "qty", "nm"],
            "updates": [{
                "original": ["1", "0x0aff", "1", "a"],
                "changes": {"vb": null, "qty": "4.0", "nm": "z"}
            }]
        }));
        assert_eq!(r["applied"], 1, "{r}");
        assert_eq!(t.scalar("select cast(count(*) as int) from {t} where vb is null and qty = 4 and nm = N'z'"), "1");
    }

    // Điểm kiểm 2 của rust-native: `Param::Null` gửi NVARCHAR NULL; ghi NULL vào cột không phải nhị phân.
    fn writing_null_into_non_binary_columns(s: &Server) {
        let c = s.conn();
        let t = Table::new(
            &c,
            "nullnb",
            "id int primary key, n int, d datetime2, dc decimal(10,2), nv nvarchar(20), u uniqueidentifier, b bit",
        );
        t.sql("INSERT INTO {t} VALUES (1, 5, '2024-01-02 03:04:05', 1.5, N'x', NEWID(), 1)");
        assert_null_writes(&t, &["n", "d", "dc", "nv", "u", "b"]);
    }

    // N6b: ghi NULL vào cột varbinary/binary/image (NULL đi bằng từ khoá trong câu).
    fn writing_null_into_binary_columns(s: &Server) {
        let c = s.conn();
        let t = Table::new(&c, "nullbin", "id int primary key, vb varbinary(max), img image, bn binary(4)");
        t.sql("INSERT INTO {t} VALUES (1, 0x0aff, 0x0aff, 0x01020304)");
        assert_null_writes(&t, &["vb", "img", "bn"]);
    }

    fn values_are_converted_to_the_column_type(s: &Server) {
        let c = s.conn();
        let t = Table::new(
            &c,
            "types",
            "id bigint primary key, n decimal(10,2), ts datetime2, d date, b bit, f float, \
             g uniqueidentifier, v varbinary(16), img image, tx nvarchar(40)",
        );
        let r = t.commit(json!({
            "columns": ["id", "n", "ts", "d", "b", "f", "g", "v", "img", "tx"],
            "inserts": [[
                "9007199254740993", "12.50", "2024-01-02 03:04:05", "2024-02-29", "1", "1.5",
                "123e4567-e89b-12d3-a456-426614174000", "0x0aff", "0x00ff", "héllo 😀"
            ]]
        }));
        assert_eq!(r["applied"], 1, "{r}");
        assert_eq!(t.scalar("select cast(n as varchar(20)) from {t}"), "12.50");
        assert_eq!(t.scalar("select convert(varchar(30), ts, 120) from {t}"), "2024-01-02 03:04:05");
        assert_eq!(t.scalar("select cast(d as varchar(20)) from {t}"), "2024-02-29");
        assert_eq!(t.scalar("select cast(b as int) from {t}"), "1");
        assert_eq!(t.scalar("select cast(f as varchar(20)) from {t}"), "1.5");
        assert_eq!(t.scalar("select lower(cast(g as varchar(40))) from {t}"), "123e4567-e89b-12d3-a456-426614174000");
        assert_eq!(t.scalar("select convert(varchar(max), v, 2) from {t}"), "0AFF");
        assert_eq!(t.scalar("select convert(varchar(max), cast(img as varbinary(max)), 2) from {t}"), "00FF");
        assert_eq!(t.scalar("select tx from {t}"), "héllo 😀");
        // UPDATE tìm theo bigint ngoài miền an toàn của JS vẫn khớp đúng.
        let r = t.commit(json!({
            "columns": ["id", "n", "ts", "d"],
            "updates": [{
                "original": ["9007199254740993", "12.50", "2024-01-02 03:04:05", "2024-02-29"],
                "changes": {"n": null, "ts": "2025-12-31 23:59:59", "d": null}
            }]
        }));
        assert_eq!(r["applied"], 1, "{r}");
        assert_eq!(t.scalar("select cast(count(*) as int) from {t} where n is null and d is null"), "1");
        assert_eq!(t.scalar("select convert(varchar(30), ts, 120) from {t}"), "2025-12-31 23:59:59");
    }

    fn table_without_pk_matches_decimal_date_and_binary_originals(s: &Server) {
        let c = s.conn();
        let t = Table::new(&c, "nopktypes", "n decimal(10,2), d date, v varbinary(16), s nvarchar(10)");
        t.sql("INSERT INTO {t} VALUES (12.50,'2024-02-29',0x0aff,N'x'),(7.25,'2024-03-01',NULL,N'y')");
        let r = t.commit(json!({
            "columns": ["n", "d", "v", "s"],
            "updates": [{"original": ["12.50", "2024-02-29", "0x0aff", "x"], "changes": {"s": "x2"}}],
            "deletes": [{"original": ["7.25", "2024-03-01", null, "y"]}]
        }));
        assert_eq!(r["applied"], 2, "{r}");
        assert_eq!(t.scalar("select s from {t}"), "x2");
        assert_eq!(t.scalar("select cast(count(*) as int) from {t}"), "1");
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
        assert_eq!(t.scalar("select cast(count(*) as int) from {t}"), "4");
        assert_eq!(t.scalar("select cast(@@trancount as int)"), "0");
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
        assert_eq!(t.scalar("select cast(count(*) as int) from {t}"), "4");
    }

    fn insert_all_null_uses_default_values(s: &Server) {
        let c = s.conn();
        let t = Table::new(
            &c,
            "default",
            "id int identity primary key, name nvarchar(20) default N'dflt'",
        );
        let r = t.commit(json!({"columns": ["id", "name"], "inserts": [[null, null]]}));
        assert_eq!(r["applied"], 1, "{r}");
        assert_eq!(t.scalar("select name from {t}"), "dflt");
        assert_eq!(t.scalar("select cast(id as int) from {t}"), "1");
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
        assert_eq!(t.scalar("select cast(count(*) as int) from {t}"), "4");
    }

    fn unknown_table_and_empty_change_set(s: &Server) {
        let c = s.conn();
        let t = Table::new(&c, "empty", BASE);
        let r = call(
            "commit",
            json!({"connId": c.id, "schema": "dbo", "table": "s3b_no_such_table", "columns": ["id"], "deletes": [{"original": ["1"]}]}),
        );
        assert_eq!(err_code(&r), "tableNotFound");
        let r = t.commit(json!({"columns": ["id"]}));
        assert_eq!((r["applied"].clone(), r["total"].clone()), (json!(0), json!(0)));
        assert!(r["failure"].is_null());
        let r = call("commit", json!({"connId": 987_654_321u64, "schema": "dbo", "table": t.name, "columns": ["id"]}));
        assert_eq!(err_code(&r), "connNotFound");
    }

    fn identifiers_are_quoted_and_values_are_bound(s: &Server) {
        let c = s.conn();
        let _lock = catalog_lock();
        let name = marker("s3b_commit_q").to_lowercase();
        // Tên bảng và cột có `]`, khoảng trắng, dấu nháy.
        ok(&c.exec(&format!(
            "CREATE TABLE dbo.[{name} ]]w] ([i d] int primary key, [n'm] nvarchar(60))"
        )));
        let r = call(
            "commit",
            json!({
                "connId": c.id, "schema": "dbo", "table": format!("{name} ]w"), "columns": ["i d", "n'm"],
                "inserts": [["1", "x'); DROP TABLE t; --"]]
            }),
        );
        let res = ok(&r).clone();
        let got = c.first(&format!("select [n'm] from dbo.[{name} ]]w]"));
        let _ = c.exec(&format!("DROP TABLE dbo.[{name} ]]w]"));
        assert_eq!(res["applied"], 1, "{res}");
        assert_eq!(got, "x'); DROP TABLE t; --");
    }

    fn cancel_while_waiting_for_a_row_lock_returns_cancelled_and_writes_nothing(s: &Server) {
        let c = s.conn();
        let holder = s.conn();
        let t = Table::new(&c, "cancel", BASE);
        seed(&t);
        ok(&holder.exec(&format!(
            "BEGIN TRANSACTION; UPDATE dbo.{} SET name = name WHERE id = 1",
            t.name
        )));

        let id = next_id();
        let (conn, table) = (c.id, t.name.clone());
        let (tx, rx) = mpsc::channel();
        let h = thread::spawn(move || {
            let r = call_with_id(
                id,
                "commit",
                json!({
                    "connId": conn, "schema": "dbo", "table": table, "columns": ["id", "name"],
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
        ok(&holder.exec("ROLLBACK TRANSACTION"));
        assert_eq!(t.scalar("select cast(count(*) as int) from {t}"), "4");
        // Connection dùng lại được (nối lại im lặng) và không còn transaction mở.
        let r = t.commit(json!({"columns": ["id"], "deletes": [{"original": ["1"]}]}));
        assert_eq!(r["applied"], 1, "{r}");
        assert_eq!(t.scalar("select cast(@@trancount as int)"), "0");
        assert_eq!(t.scalar("select cast(count(*) as int) from {t}"), "3");
    }

    // R16: huỷ đúng lúc đang chờ trả lời `COMMIT`: server trả lời trong hạn thì báo đúng là đã ghi.
    fn cancel_while_commit_is_awaiting_its_reply_reports_what_the_server_did(s: &Server) {
        let c = s.conn();
        let t = Table::new(&c, "midcommit", BASE);
        seed(&t);
        let proxy = hold_reply_proxy(s.port, "COMMIT TRANSACTION".encode_utf16().flat_map(u16::to_le_bytes).collect());
        let writer = s.conn_with("disable", json!({"port": proxy.port}));
        let id = next_id();
        let params = json!({
            "connId": writer.id, "schema": "dbo", "table": t.name, "columns": ["id", "name"],
            "deletes": [{"original": ["1", "a"]}]
        });
        let h = thread::spawn(move || call_with_id(id, "commit", params));
        proxy.held.recv_timeout(Duration::from_secs(10)).expect("COMMIT chưa tới proxy");
        cancel(id);
        // Để lệnh huỷ có thời gian "thắng" nếu code không chờ trả lời.
        thread::sleep(Duration::from_secs(1));
        let _ = proxy.release.send(());
        let r = h.join().unwrap();
        assert_eq!(t.scalar("select cast(count(*) as int) from {t}"), "3", "server đã commit: {r}");
        assert_eq!(ok(&r)["applied"], 1, "{r}");
        assert_eq!(writer.first("SELECT 1"), "1");
    }

    // RG-N5-01 trên SQL Server: method lạ vẫn bị từ chối, method cũ chạy như trước.
    fn old_methods_still_route(s: &Server) {
        let c = s.conn();
        assert_eq!(
            err_code(&call("noSuchMethod", json!({"connId": c.id}))),
            "invalidRequest"
        );
        assert_eq!(c.first("select 1"), "1");
    }
}
