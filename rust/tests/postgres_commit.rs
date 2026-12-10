//! N5: lệnh `commit` của PostgreSQL qua `s3b_call`, với server thật (`test-env/`); không có server
//! thì in `SKIP` (hoặc fail khi `S3B_REQUIRE_DB=1`).
//!
//! Mỗi test tạo bảng tên riêng trong schema `public` (không dùng temp table vì `commit` tra
//! `table_info` theo schema) và xoá khi kết thúc, kể cả khi assert fail.

mod common;
mod pg_common;

use common::*;
use pg_common::*;
use serde_json::{Value, json};
use std::sync::mpsc;
use std::thread;
use std::time::Duration;

/// Bảng tạm của test; `Drop` xoá qua connection riêng.
struct Table<'a> {
    conn: &'a Conn,
    name: String,
}

impl<'a> Table<'a> {
    fn new(conn: &'a Conn, test: &str, ddl: &str) -> Self {
        let name = marker(&format!("s3b_commit_{test}")).to_lowercase();
        ok(&conn.exec(&format!("DROP TABLE IF EXISTS public.{name}")));
        let r = conn.exec(&format!("CREATE TABLE public.{name} ({ddl})"));
        ok(&r);
        Self { conn, name }
    }

    fn commit_raw(&self, body: Value) -> Value {
        let mut p = json!({"connId": self.conn.id, "schema": "public", "table": self.name});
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
            .first(&sql.replace("{t}", &format!("public.{}", self.name)))
    }
}

impl Drop for Table<'_> {
    fn drop(&mut self) {
        let _ = self.conn.exec("ROLLBACK");
        let _ = self
            .conn
            .exec(&format!("DROP TABLE IF EXISTS public.{}", self.name));
    }
}

const BASE: &str = "id integer primary key, name text unique, data bytea";

fn seed(t: &Table) {
    ok(&t.conn.exec(&format!(
        "INSERT INTO public.{} VALUES (1,'a',NULL),(2,'b',NULL),(3,'c',NULL),(4,'d',NULL)",
        t.name
    )));
}

#[test]
fn update_insert_delete_apply_in_one_transaction_with_bytea() {
    let Some(pg) = server("commit_apply") else {
        return;
    };
    let c = pg.conn();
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
    assert_eq!(
        t.scalar("select encode(data, 'hex') from {t} where id = 2"),
        "0aff"
    );
    assert_eq!(
        t.scalar("select encode(data, 'hex') from {t} where id = 10"),
        "00ff10"
    );
    assert_eq!(t.scalar("select count(*) from {t} where id = 4"), "0");
}

#[test]
fn deletes_run_before_updates_before_inserts_to_free_unique_keys() {
    let Some(pg) = server("commit_order") else {
        return;
    };
    let c = pg.conn();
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

#[test]
fn unique_violation_rolls_back_and_connection_stays_usable() {
    let Some(pg) = server("commit_unique") else {
        return;
    };
    let c = pg.conn();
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
        r["failure"]["message"].as_str().unwrap().contains("unique"),
        "{r}"
    );
    assert_eq!(t.scalar("select count(*) from {t}"), "4");
    assert_eq!(t.scalar("select name from {t} where id = 1"), "a");
    // Không kẹt transaction bị abort: ghi tiếp được.
    let r = t.commit(json!({"columns": ["id"], "deletes": [{"original": ["4"]}]}));
    assert_eq!(r["applied"], 1);
}

#[test]
fn table_without_pk_with_duplicate_rows_reports_matched_2_and_changes_nothing() {
    let Some(pg) = server("commit_nopk") else {
        return;
    };
    let c = pg.conn();
    let t = Table::new(&c, "nopk", "a text, b text, data bytea");
    ok(&c.exec(&format!(
        "INSERT INTO public.{} VALUES ('x','y','\\x0aff'),('x','y','\\x0aff'),('p',NULL,NULL)",
        t.name
    )));
    let r = t.commit(json!({
        "columns": ["a", "b", "data"],
        "deletes": [{"original": ["x", "y", "0x0aff"]}]
    }));
    assert_eq!(r["applied"], 0, "{r}");
    assert_eq!(r["failure"]["kind"], "delete");
    assert_eq!(r["failure"]["key"], "a=x, b=y, data=0x0aff");
    assert_eq!(r["failure"]["message"], "expected 1 row, matched 2");
    assert_eq!(t.scalar("select count(*) from {t}"), "3");
}

#[test]
fn table_without_pk_matches_null_with_is_null() {
    let Some(pg) = server("commit_isnull") else {
        return;
    };
    let c = pg.conn();
    let t = Table::new(&c, "isnull", "a text, b text");
    ok(&c.exec(&format!(
        "INSERT INTO public.{} VALUES ('p',NULL),('q','r')",
        t.name
    )));
    let r = t.commit(json!({
        "columns": ["a", "b"],
        "updates": [{"original": ["p", null], "changes": {"b": "z"}}]
    }));
    assert_eq!(r["applied"], 1, "{r}");
    assert_eq!(t.scalar("select b from {t} where a = 'p'"), "z");
}

#[test]
fn matched_zero_when_row_missing() {
    let Some(pg) = server("commit_zero") else {
        return;
    };
    let c = pg.conn();
    let t = Table::new(&c, "zero", BASE);
    seed(&t);
    let r = t.commit(json!({
        "columns": ["id", "name"],
        "deletes": [{"original": ["99", "zz"]}]
    }));
    assert_eq!(r["applied"], 0);
    assert_eq!(r["failure"]["message"], "expected 1 row, matched 0");
}

#[test]
fn values_are_cast_to_the_column_type() {
    let Some(pg) = server("commit_types") else {
        return;
    };
    let c = pg.conn();
    let t = Table::new(
        &c,
        "types",
        "id bigint primary key, n numeric(10,2), ts timestamp, b boolean, u uuid, j jsonb, d date",
    );
    let r = t.commit(json!({
        "columns": ["id", "n", "ts", "b", "u", "j", "d"],
        "inserts": [[
            "9007199254740993", "12.50", "2024-01-02 03:04:05", "true",
            "123e4567-e89b-12d3-a456-426614174000", "{\"k\": [1, 2]}", "2024-02-29"
        ]]
    }));
    assert_eq!(r["applied"], 1, "{r}");
    assert_eq!(t.scalar("select n::text from {t}"), "12.50");
    assert_eq!(t.scalar("select b::text from {t}"), "true");
    assert_eq!(t.scalar("select d::text from {t}"), "2024-02-29");
    assert_eq!(t.scalar("select j->'k'->>1 from {t}"), "2");
    // UPDATE tìm theo bigint ngoài miền an toàn của JS vẫn khớp đúng.
    let r = t.commit(json!({
        "columns": ["id", "n"],
        "updates": [{"original": ["9007199254740993", "12.50"], "changes": {"n": null}}]
    }));
    assert_eq!(r["applied"], 1, "{r}");
    assert_eq!(t.scalar("select count(*) from {t} where n is null"), "1");
}

// N16: giá trị dài hơn cột phải là failure của câu đó, không bị CAST cắt im lặng.
#[test]
fn values_longer_than_the_column_fail_instead_of_truncating() {
    let Some(pg) = server("commit_toolong") else {
        return;
    };
    let c = pg.conn();
    let t = Table::new(
        &c,
        "toolong",
        "id integer primary key, v varchar(5), c char(3), b bit(4), va varchar(5)[], n numeric(10,2)",
    );
    ok(&c.exec(&format!(
        "INSERT INTO public.{} VALUES (1,'abc','xy','1010','{{a}}',1.00)",
        t.name
    )));
    let cols = json!(["id", "v", "c", "b", "va", "n"]);
    let update = |changes: Value| {
        t.commit_raw(json!({
            "columns": cols,
            "updates": [{"original": ["1", "abc", "xy ", "1010", "{a}", "1.00"], "changes": changes}]
        }))
    };

    let r = ok(&update(json!({"v": "abcdefgh"}))).clone();
    assert_eq!(r["applied"], 0, "{r}");
    assert_eq!(r["failure"]["kind"], "update", "{r}");
    assert!(
        r["failure"]["message"]
            .as_str()
            .unwrap()
            .contains("value too long"),
        "{r}"
    );
    assert_eq!(t.scalar("select v from {t}"), "abc");

    let r = t.commit(json!({
        "columns": cols,
        "inserts": [["2", null, "xyzw", null, null, null]]
    }));
    assert_eq!(r["applied"], 0, "{r}");
    assert_eq!(r["failure"]["kind"], "insert", "{r}");
    assert!(
        r["failure"]["message"]
            .as_str()
            .unwrap()
            .contains("value too long"),
        "{r}"
    );
    assert_eq!(t.scalar("select count(*) from {t}"), "1");

    let r = ok(&update(json!({"b": "101010"}))).clone();
    assert_eq!(r["applied"], 0, "{r}");
    assert_eq!(r["failure"]["kind"], "update", "{r}");
    assert!(
        r["failure"]["message"]
            .as_str()
            .unwrap()
            .contains("bit string length"),
        "{r}"
    );

    let r = ok(&update(json!({"va": "{abcdefgh}"}))).clone();
    assert_eq!(r["applied"], 0, "{r}");
    assert!(
        r["failure"]["message"]
            .as_str()
            .unwrap()
            .contains("value too long"),
        "{r}"
    );

    // Giá trị vừa cột ghi như cũ.
    let r = ok(&update(
        json!({"v": "abcde", "c": "xyz", "b": "0101", "va": "{ab,cd}"}),
    ))
    .clone();
    assert_eq!(r["applied"], 1, "{r}");
    assert_eq!(t.scalar("select v from {t}"), "abcde");
    assert_eq!(t.scalar("select c from {t}"), "xyz");
    assert_eq!(t.scalar("select b::text from {t}"), "0101");
    assert_eq!(t.scalar("select va::text from {t}"), "{ab,cd}");

    // numeric(10,2) làm tròn như UPDATE thường.
    let r = t.commit(json!({
        "columns": cols,
        "updates": [{"original": ["1", "abcde", "xyz", "0101", "{ab,cd}", "1.00"], "changes": {"n": "1.234"}}]
    }));
    assert_eq!(r["applied"], 1, "{r}");
    assert_eq!(t.scalar("select n::text from {t}"), "1.23");
}

// N16: bảng không PK: `original` là chuỗi lưới nhận (char có đệm) vẫn khớp cột char/bit.
#[test]
fn table_without_pk_matches_char_and_bit_originals() {
    let Some(pg) = server("commit_char_where") else {
        return;
    };
    let c = pg.conn();
    let t = Table::new(&c, "charwhere", "c char(3), b bit(4), v varchar(5)");
    ok(&c.exec(&format!(
        "INSERT INTO public.{} VALUES ('xy','1010','abc')",
        t.name
    )));
    let grid = c.exec(&format!("SELECT c, b, v FROM public.{}", t.name));
    let row = ok(&grid)["statements"][0]["rows"][0].clone();
    let r = t.commit(json!({
        "columns": ["c", "b", "v"],
        "deletes": [{"original": row}]
    }));
    assert_eq!(r["applied"], 1, "{r}");
    assert!(r["failure"].is_null(), "{r}");
    assert_eq!(t.scalar("select count(*) from {t}"), "0");
}

// N6b: `2.0`-dạng vào cột số nguyên được chuẩn hoá; cột text giữ nguyên chữ; `2.5` vẫn failure.
#[test]
fn integral_decimal_text_into_integer_columns_is_written() {
    let Some(pg) = server("commit_intdec") else {
        return;
    };
    let c = pg.conn();
    let t = Table::new(
        &c,
        "intdec",
        "id integer primary key, s smallint, b bigint, name text",
    );
    ok(&c.exec(&format!(
        "INSERT INTO public.{} VALUES (1,1,1,'x'),(2,2,2,'y')",
        t.name
    )));
    let r = t.commit(json!({
        "columns": ["id", "s", "b", "name"],
        "updates": [{
            "original": ["1.0", "1", "1", "x"],
            "changes": {"s": "3.0", "b": "-4.00", "name": "2.0"}
        }]
    }));
    assert_eq!(r["applied"], 1, "{r}");
    assert_eq!(t.scalar("select s::text from {t} where id = 1"), "3");
    assert_eq!(t.scalar("select b::text from {t} where id = 1"), "-4");
    assert_eq!(t.scalar("select name from {t} where id = 1"), "2.0");

    let r = t.commit(json!({
        "columns": ["id", "s", "b", "name"],
        "inserts": [["5.0", "1", "1", "x"]]
    }));
    assert_eq!(r["applied"], 1, "{r}");
    assert_eq!(t.scalar("select count(*) from {t} where id = 5"), "1");

    let r = t.commit(json!({
        "columns": ["id", "s"],
        "updates": [{"original": ["2", "2"], "changes": {"s": "2.5"}}]
    }));
    assert_eq!(r["applied"], 0, "{r}");
    assert_eq!(r["failure"]["kind"], "update");
    assert!(
        r["failure"]["message"]
            .as_str()
            .unwrap()
            .contains("invalid input syntax"),
        "{r}"
    );
    assert_eq!(t.scalar("select s::text from {t} where id = 2"), "2");
}

#[test]
fn wrong_typed_value_is_a_failure_of_that_statement() {
    let Some(pg) = server("commit_badtype") else {
        return;
    };
    let c = pg.conn();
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

#[test]
fn invalid_hex_fails_that_statement_and_rolls_back() {
    let Some(pg) = server("commit_hex") else {
        return;
    };
    let c = pg.conn();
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

#[test]
fn insert_all_null_uses_default_values() {
    let Some(pg) = server("commit_default") else {
        return;
    };
    let c = pg.conn();
    let t = Table::new(
        &c,
        "default",
        "id serial primary key, name text default 'dflt'",
    );
    let r = t.commit(json!({"columns": ["id", "name"], "inserts": [[null, null]]}));
    assert_eq!(r["applied"], 1, "{r}");
    assert_eq!(t.scalar("select name from {t}"), "dflt");
}

#[test]
fn bad_requests_return_invalid_request_and_write_nothing() {
    let Some(pg) = server("commit_invalid") else {
        return;
    };
    let c = pg.conn();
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

#[test]
fn unknown_table_and_empty_change_set() {
    let Some(pg) = server("commit_notable") else {
        return;
    };
    let c = pg.conn();
    let r = call(
        "commit",
        json!({"connId": c.id, "schema": "public", "table": "s3b_no_such_table", "columns": ["id"], "deletes": [{"original": ["1"]}]}),
    );
    assert_eq!(err_code(&r), "tableNotFound");
    let t = Table::new(&c, "empty", BASE);
    let r = t.commit(json!({"columns": ["id"]}));
    assert_eq!(
        (r["applied"].clone(), r["total"].clone()),
        (json!(0), json!(0))
    );
    assert!(r["failure"].is_null());
}

#[test]
fn identifiers_are_quoted_and_values_are_bound() {
    let Some(pg) = server("commit_quote") else {
        return;
    };
    let c = pg.conn();
    let name = marker("s3b_commit_q").to_lowercase();
    // Tên bảng và cột có dấu nháy kép, khoảng trắng.
    ok(&c.exec(&format!(
        "CREATE TABLE public.\"{name} \"\"w\" (\"i d\" int primary key, \"n'm\" text)"
    )));
    let r = call(
        "commit",
        json!({
            "connId": c.id, "schema": "public", "table": format!("{name} \"w"), "columns": ["i d", "n'm"],
            "inserts": [["1", "x'); DROP TABLE t; --"]]
        }),
    );
    let res = ok(&r).clone();
    let got = c.first(&format!("select \"n'm\" from public.\"{name} \"\"w\""));
    let _ = c.exec(&format!("DROP TABLE public.\"{name} \"\"w\""));
    assert_eq!(res["applied"], 1, "{res}");
    assert_eq!(got, "x'); DROP TABLE t; --");
}

#[test]
fn cancel_while_waiting_for_a_table_lock_returns_cancelled_and_writes_nothing() {
    let Some(pg) = server("commit_cancel") else {
        return;
    };
    let c = pg.conn();
    let holder = pg.conn();
    let t = Table::new(&c, "cancel", BASE);
    seed(&t);
    ok(&holder.exec(&format!(
        "BEGIN; LOCK TABLE public.{} IN ACCESS EXCLUSIVE MODE",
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
                "connId": conn, "schema": "public", "table": table, "columns": ["id", "name"],
                "deletes": [{"original": ["1", "a"]}]
            }),
        );
        let _ = tx.send(());
        r
    });
    // `table_info` đọc catalog (không bị khoá) rồi DELETE chờ khoá; huỷ lặp tới khi xong.
    while rx.recv_timeout(Duration::from_millis(50)).is_err() {
        cancel(id);
    }
    let r = h.join().unwrap();
    assert_eq!(err_code(&r), "cancelled", "{r}");
    ok(&holder.exec("ROLLBACK"));
    assert_eq!(t.scalar("select count(*) from {t}"), "4");
    // Connection dùng lại được.
    let r = t.commit(json!({"columns": ["id"], "deletes": [{"original": ["1"]}]}));
    assert_eq!(r["applied"], 1, "{r}");
}

// RG-N5-01 trên PostgreSQL: method lạ vẫn bị từ chối, method cũ chạy như trước.
#[test]
fn old_methods_still_route() {
    let Some(pg) = server("commit_regress") else {
        return;
    };
    let c = pg.conn();
    assert_eq!(
        err_code(&call("noSuchMethod", json!({"connId": c.id}))),
        "invalidRequest"
    );
    assert_eq!(c.first("select 1"), "1");
}
