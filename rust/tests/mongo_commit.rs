//! N7: lệnh `commit` của MongoDB qua `s3b_call`, với server thật của `test-env/`: standalone
//! (`s3b-test-mongo`, các test trong `mongo!`) và replica set 1 node `rs0` (`s3b-test-mongo-rs`,
//! các test `replica_*` chạy nhánh transaction). Không có server thì in `SKIP` (hoặc fail khi
//! `S3B_REQUIRE_DB=1`).
//!
//! Mỗi test dùng database tạm riêng (xoá khi `Conn` bị drop).

mod common;
mod mongo_common;

use common::*;
use mongo_common::*;
use serde_json::{Value, json};
use std::sync::mpsc;
use std::thread;
use std::time::Duration;

/// Một document canonical với `_id` `$numberInt` = `id` và `extra` (đối tượng JSON) gộp vào.
fn doc(id: i32, extra: Value) -> String {
    let mut d = json!({"_id": {"$numberInt": id.to_string()}});
    for (k, v) in extra.as_object().cloned().unwrap_or_default() {
        d[k] = v;
    }
    d.to_string()
}

fn int(i: i32) -> Value {
    json!({"$numberInt": i.to_string()})
}

fn commit_body(c: &Conn, db: &str, coll: &str, body: Value) -> Value {
    let mut p = json!({"connId": c.id, "schema": db, "table": coll, "columns": ["document"]});
    for (k, v) in body.as_object().unwrap() {
        p[k] = v.clone();
    }
    p
}

fn commit_raw(c: &Conn, db: &str, coll: &str, body: Value) -> Value {
    call("commit", commit_body(c, db, coll, body))
}

fn commit(c: &Conn, db: &str, coll: &str, body: Value) -> Value {
    ok(&commit_raw(c, db, coll, body)).clone()
}

/// Mọi document của collection, theo `_id`.
fn all(c: &Conn, db: &str, coll: &str) -> Vec<Value> {
    c.docs(&cmd(
        "find",
        json!(coll),
        json!({"sort": {"_id": 1}}),
        Some(db),
    ))
}

fn by_id(c: &Conn, db: &str, coll: &str, id: i32) -> Option<Value> {
    c.docs(&cmd(
        "find",
        json!(coll),
        json!({"filter": {"_id": int(id)}}),
        Some(db),
    ))
    .into_iter()
    .next()
}

/// Collection `coll` có `n` document `{_id: i, v: i*10}` (Int32), cột `u` unique nếu `unique`.
fn seed_ints(c: &Conn, db: &str, coll: &str, n: i32, unique: bool) {
    let docs: Vec<Value> = (1..=n)
        .map(|i| json!({"_id": int(i), "u": int(i), "v": int(i * 10)}))
        .collect();
    ok(&c.exec(&cmd(
        "insert",
        json!(coll),
        json!({"documents": docs}),
        Some(db),
    )));
    if unique {
        ok(&c.exec(&cmd(
            "createIndexes",
            json!(coll),
            json!({"indexes": [{"key": {"u": 1}, "name": "u_unique", "unique": true}]}),
            Some(db),
        )));
    }
}

mongo! {
    fn update_delete_insert_apply_in_order(s: &Server) {
        let c = s.conn();
        let db = c.scratch_db("cm_apply");
        seed_ints(&c, &db, "t", 4, false);
        let r = commit(&c, &db, "t", json!({
            "updates": [{
                "original": [doc(2, json!({"v": int(20)}))],
                "changes": {"document": doc(2, json!({"v": int(21), "extra": "x"}))}
            }],
            "inserts": [[doc(9, json!({"v": int(90)}))]],
            "deletes": [{"original": [doc(1, json!({}))]}]
        }));
        assert_eq!(r["applied"], 3, "{r}");
        assert_eq!(r["total"], 3);
        assert_eq!(r["transaction"], false);
        assert!(r["failure"].is_null());
        assert!(by_id(&c, &db, "t", 1).is_none());
        let two = by_id(&c, &db, "t", 2).unwrap();
        assert_eq!(two["v"], int(21));
        assert_eq!(two["extra"], "x");
        assert_eq!(by_id(&c, &db, "t", 9).unwrap()["v"], int(90));
        // Document không đụng tới giữ nguyên.
        assert_eq!(by_id(&c, &db, "t", 3).unwrap()["v"], int(30));
        assert_eq!(all(&c, &db, "t").len(), 4);
    }

    fn replace_keeps_int32_int64_double_and_date_types(s: &Server) {
        let c = s.conn();
        let db = c.scratch_db("cm_types");
        seed_ints(&c, &db, "t", 1, false);
        let new = json!({
            "_id": int(1),
            "i": int(-7),
            "l": {"$numberLong": "9007199254740993"},
            "n": {"$numberLong": "-7"},
            "d": {"$numberDouble": "2.0"},
            "t": {"$date": {"$numberLong": "1704164645678"}}
        });
        let r = commit(&c, &db, "t", json!({"updates": [{
            "original": [doc(1, json!({}))],
            "changes": {"document": new.to_string()}
        }]}));
        assert_eq!(r["applied"], 1, "{r}");
        // Đọc lại ở dạng canonical: kiểu không bị đổi (Int32 -> Int64, Double 2.0 -> 2...).
        assert_eq!(by_id(&c, &db, "t", 1).unwrap(), new);
    }

    fn insert_without_id_gets_an_object_id(s: &Server) {
        let c = s.conn();
        let db = c.scratch_db("cm_oid");
        let r = commit(&c, &db, "t", json!({"inserts": [[null], [""], [json!({"a": int(1)}).to_string()]]}));
        assert_eq!(r["applied"], 3, "{r}");
        let docs = all(&c, &db, "t");
        assert_eq!(docs.len(), 3);
        for d in &docs {
            let oid = d["_id"]["$oid"].as_str().unwrap_or_else(|| panic!("{d}"));
            assert_eq!(oid.len(), 24);
        }
        assert_eq!(docs.iter().filter(|d| d["a"] == int(1)).count(), 1);
    }

    fn duplicate_unique_key_on_the_second_command_reports_failure_and_keeps_the_first(s: &Server) {
        let c = s.conn();
        let db = c.scratch_db("cm_dup");
        seed_ints(&c, &db, "t", 3, true);
        let r = commit(&c, &db, "t", json!({
            // lệnh 1: xoá _id 3 (thành công, không rollback); lệnh 2: thêm u=1 trùng _id 1.
            "deletes": [{"original": [doc(3, json!({}))]}],
            "inserts": [[doc(10, json!({"u": int(1)}))], [doc(11, json!({"u": int(11)}))]]
        }));
        assert_eq!(r["applied"], 1, "{r}");
        assert_eq!(r["total"], 3);
        assert_eq!(r["transaction"], false);
        assert_eq!(r["failure"]["kind"], "insert", "{r}");
        assert_eq!(r["failure"]["key"], format!("_id={}", int(10)));
        assert!(r["failure"]["message"].as_str().unwrap().contains("duplicate key"), "{r}");
        assert!(by_id(&c, &db, "t", 3).is_none(), "lệnh 1 đã ghi");
        assert!(by_id(&c, &db, "t", 10).is_none());
        assert!(by_id(&c, &db, "t", 11).is_none(), "lệnh sau lỗi không được chạy");
    }

    fn delete_or_update_that_matches_nothing_is_a_failure(s: &Server) {
        let c = s.conn();
        let db = c.scratch_db("cm_n0");
        seed_ints(&c, &db, "t", 2, false);
        let r = commit(&c, &db, "t", json!({"deletes": [
            {"original": [doc(99, json!({}))]},
            {"original": [doc(1, json!({}))]}
        ]}));
        assert_eq!(r["applied"], 0, "{r}");
        assert_eq!(r["failure"]["kind"], "delete");
        assert_eq!(r["failure"]["key"], format!("_id={}", int(99)));
        assert_eq!(r["failure"]["message"], "expected 1 document, matched 0");
        assert!(by_id(&c, &db, "t", 1).is_some(), "dừng ở lỗi đầu tiên");

        let r = commit(&c, &db, "t", json!({"updates": [{
            "original": [doc(99, json!({}))],
            "changes": {"document": doc(99, json!({"v": int(1)}))}
        }]}));
        assert_eq!(r["failure"]["kind"], "update", "{r}");
        assert_eq!(r["failure"]["message"], "expected 1 document, matched 0");
        assert_eq!(all(&c, &db, "t").len(), 2);
    }

    fn missing_id_and_invalid_json_are_failures_without_writing(s: &Server) {
        let c = s.conn();
        let db = c.scratch_db("cm_bad");
        seed_ints(&c, &db, "t", 2, false);
        let r = commit(&c, &db, "t", json!({"deletes": [{"original": ["{\"a\":1}"]}]}));
        assert_eq!(r["failure"]["message"], "document has no _id", "{r}");
        assert_eq!(r["failure"]["kind"], "delete");

        let r = commit(&c, &db, "t", json!({"updates": [{
            "original": [doc(1, json!({}))], "changes": {"document": "{nope"}
        }]}));
        assert!(r["failure"]["message"].as_str().unwrap().starts_with("invalid JSON: "), "{r}");
        assert_eq!(r["applied"], 0);

        let r = commit(&c, &db, "t", json!({"inserts": [["{nope"]]}));
        assert!(r["failure"]["message"].as_str().unwrap().starts_with("invalid JSON: "), "{r}");
        assert_eq!(all(&c, &db, "t").len(), 2);
    }

    fn columns_other_than_document_or_bad_row_length_is_invalid_request(s: &Server) {
        let c = s.conn();
        let db = c.scratch_db("cm_cols");
        for cols in [json!(["a"]), json!(["document", "x"]), json!([])] {
            let r = commit_raw(&c, &db, "t", json!({"columns": cols, "inserts": [["{}"]]}));
            assert_eq!(err_code(&r), "invalidRequest", "{r}");
        }
        let r = commit_raw(&c, &db, "t", json!({"inserts": [["{}", "{}"]]}));
        assert_eq!(err_code(&r), "invalidRequest", "{r}");
        assert!(all(&c, &db, "t").is_empty());
    }

    fn empty_change_set_applies_nothing(s: &Server) {
        let c = s.conn();
        let db = c.scratch_db("cm_empty");
        let r = commit(&c, &db, "t", json!({}));
        assert_eq!(r["applied"], 0, "{r}");
        assert_eq!(r["total"], 0);
        assert!(r["failure"].is_null());
    }

    fn cancel_stops_between_commands_and_keeps_what_was_written(s: &Server) {
        let c = s.conn();
        let monitor = s.conn();
        let db = c.scratch_db("cm_cancel");
        const N: i32 = 20_000;
        let inserts: Vec<Value> = (1..=N).map(|i| json!([doc(i, json!({}))])).collect();
        let id = next_id();
        let (conn, db2) = (c.id, db.clone());
        let (tx, rx) = mpsc::channel();
        let h = thread::spawn(move || {
            let r = call_with_id(id, "commit", json!({
                "connId": conn, "schema": db2, "table": "t", "columns": ["document"],
                "inserts": inserts
            }));
            let _ = tx.send(());
            r
        });
        // Chờ tới khi đã ghi được vài lệnh rồi huỷ lặp tới khi commit trả về.
        wait_for(Duration::from_secs(20), "đã ghi", || {
            monitor
                .docs(&cmd("count", json!("t"), json!({}), Some(&db)))
                .first()
                .is_some_and(|d| int_of(&d["n"]) > 0)
        });
        while rx.recv_timeout(Duration::from_millis(5)).is_err() {
            cancel(id);
        }
        let r = h.join().unwrap();
        // Standalone đã ghi một phần: kết quả `ok` kèm số thay đổi đã áp dụng.
        let res = ok(&r);
        assert_eq!(res["transaction"], false, "{r}");
        assert_eq!(res["failure"]["kind"], "cancelled", "{r}");
        assert_eq!(res["total"], N, "{r}");
        let written = int_of(&monitor.doc(&cmd("count", json!("t"), json!({}), Some(&db)))["n"]);
        assert!(written > 0 && written < i64::from(N), "đã ghi {written}");
        assert_eq!(res["applied"], written, "{r}");
        // Connection dùng lại được.
        let r = commit(&c, &db, "t", json!({"deletes": [{"original": [doc(1, json!({}))]}]}));
        assert_eq!(r["applied"], 1, "{r}");
    }

    // Trả lời của thay đổi thứ hai bị giữ để huỷ đúng lúc đang chờ nó.
    fn cancel_on_standalone_counts_the_replies_that_arrived(s: &Server) {
        const HOLD: &str = "s3b_hold_reply";
        for (held_at, release, applied) in [(1, true, Some(2)), (1, false, Some(1)), (0, false, None)] {
            let direct = s.conn();
            let db = direct.scratch_db("cm_partial");
            let proxy = hold_reply_proxy(s.port, HOLD.as_bytes().to_vec());
            let c = s.conn_with("disable", json!({"port": proxy.port}));
            let inserts: Vec<Value> = (0..3)
                .map(|i| {
                    let tag = if i == held_at { HOLD } else { "x" };
                    json!([doc(i, json!({"tag": tag}))])
                })
                .collect();
            let body = commit_body(&c, &db, "t", json!({"inserts": inserts}));
            let id = next_id();
            let t = thread::spawn(move || call_with_id(id, "commit", body));
            proxy.held.recv_timeout(Duration::from_secs(10)).expect("thay đổi đã tới server");
            cancel(id);
            if release {
                let _ = proxy.release.send(());
            }
            let r = t.join().unwrap();
            let _ = proxy.release.send(());
            match applied {
                Some(applied) => {
                    assert_eq!(ok(&r)["applied"], applied, "{r}");
                    assert_eq!(r["result"]["total"], 3, "{r}");
                    assert_eq!(r["result"]["transaction"], false, "{r}");
                    assert_eq!(
                        r["result"]["failure"],
                        json!({"kind": "cancelled", "key": "", "message": ""}),
                        "{r}"
                    );
                }
                None => assert_eq!(err_code(&r), "cancelled", "{r}"),
            }
            assert!(by_id(&direct, &db, "t", 2).is_none(), "thay đổi sau khi huỷ vẫn chạy: {r}");
        }
    }

    // RG-N7-01: `execute` và `tableRows` MongoDB giữ canonical như branch 3.
    fn execute_and_table_rows_keep_canonical_output(s: &Server) {
        let c = s.conn();
        let db = c.scratch_db("cm_rg");
        seed_ints(&c, &db, "t", 2, false);
        let r = c.exec(&cmd("find", json!("t"), json!({"sort": {"_id": 1}}), Some(&db)));
        let st = &ok(&r)["statements"][0];
        assert_eq!(st["rows"].as_array().unwrap().len(), 2, "{st}");
        assert_eq!(
            parse_cell(&st["rows"][0][0]),
            json!({"_id": int(1), "u": int(1), "v": int(10)})
        );
        let r = call("tableRows", json!({
            "connId": c.id, "schema": db, "table": "t", "pageSize": 10, "maxPageBytes": MAX_BYTES
        }));
        let rows = ok(&r)["rows"].as_array().unwrap().clone();
        assert_eq!(rows.len(), 2, "{r}");
        assert_eq!(parse_cell(&rows[1][0])["v"], int(20));
        assert_eq!(err_code(&call("noSuchMethod", json!({"connId": c.id}))), "invalidRequest");
    }
}

// ---- T1: nhánh transaction trên replica set `rs0` ----

/// Connection tới replica set; panic nếu server không phải `rs0` (tránh chạy nhầm standalone).
fn rs_conn(s: &Server) -> Conn {
    let c = s.conn();
    let hello = c.doc(r#"{"hello":1}"#);
    assert_eq!(
        hello["setName"], "rs0",
        "không phải replica set rs0: {hello}"
    );
    c
}

fn count(c: &Conn, db: &str, coll: &str) -> i64 {
    int_of(&c.doc(&cmd("count", json!(coll), json!({}), Some(db)))["n"])
}

/// Collection `t` có index unique `name`, document `{_id:1, name:"a"}`, `{_id:2, name:"b"}`.
fn seed_names(c: &Conn, db: &str) {
    let docs = [
        json!({"_id": int(1), "name": "a"}),
        json!({"_id": int(2), "name": "b"}),
    ];
    ok(&c.exec(&cmd(
        "insert",
        json!("t"),
        json!({"documents": docs}),
        Some(db),
    )));
    ok(&c.exec(&cmd(
        "createIndexes",
        json!("t"),
        json!({"indexes": [{"key": {"name": 1}, "name": "name_u", "unique": true}]}),
        Some(db),
    )));
}

#[test]
fn replica_failure_on_the_second_command_rolls_back_the_first() {
    let Some(s) = rs_server("replica_failure_on_the_second_command_rolls_back_the_first") else {
        return;
    };
    let c = rs_conn(&s);
    let db = c.scratch_db("rs_fail");
    seed_names(&c, &db);
    let r = commit(
        &c,
        &db,
        "t",
        json!({
            "updates": [{
                "original": [doc(1, json!({"name": "a"}))],
                "changes": {"document": doc(1, json!({"name": "z"}))}
            }],
            // trùng `name` "b" của _id 2 -> lỗi lệnh 2.
            "inserts": [[doc(3, json!({"name": "b"}))]]
        }),
    );
    assert_eq!(r["applied"], 0, "{r}");
    assert_eq!(r["total"], 2);
    assert_eq!(r["transaction"], true);
    assert_eq!(r["failure"]["kind"], "insert", "{r}");
    assert_eq!(
        by_id(&c, &db, "t", 1).unwrap()["name"],
        "a",
        "update phải rollback"
    );
    assert!(by_id(&c, &db, "t", 3).is_none());
    assert_eq!(count(&c, &db, "t"), 2);
}

#[test]
fn replica_delete_update_insert_commit_atomically() {
    let Some(s) = rs_server("replica_delete_update_insert_commit_atomically") else {
        return;
    };
    let c = rs_conn(&s);
    let db = c.scratch_db("rs_ok");
    seed_names(&c, &db);
    let r = commit(
        &c,
        &db,
        "t",
        json!({
            "deletes": [{"original": [doc(1, json!({"name": "a"}))]}],
            "updates": [{
                "original": [doc(2, json!({"name": "b"}))],
                "changes": {"document": doc(2, json!({"name": "c"}))}
            }],
            "inserts": [[doc(3, json!({"name": "d"}))]]
        }),
    );
    assert_eq!(r["applied"], 3, "{r}");
    assert_eq!(r["total"], 3);
    assert_eq!(r["transaction"], true);
    assert!(r["failure"].is_null());
    assert!(by_id(&c, &db, "t", 1).is_none());
    assert_eq!(by_id(&c, &db, "t", 2).unwrap()["name"], "c");
    assert_eq!(by_id(&c, &db, "t", 3).unwrap()["name"], "d");
    assert_eq!(count(&c, &db, "t"), 2);
}

#[test]
fn replica_cancel_aborts_the_transaction_and_writes_nothing() {
    let Some(s) = rs_server("replica_cancel_aborts_the_transaction_and_writes_nothing") else {
        return;
    };
    let c = rs_conn(&s);
    let db = c.scratch_db("rs_cancel");
    const N: i32 = 20_000;
    let inserts: Vec<Value> = (1..=N).map(|i| json!([doc(i, json!({}))])).collect();
    let id = next_id();
    let (conn, db2) = (c.id, db.clone());
    let (tx, rx) = mpsc::channel();
    let h = thread::spawn(move || {
        let r = call_with_id(
            id,
            "commit",
            json!({
                "connId": conn, "schema": db2, "table": "t", "columns": ["document"],
                "inserts": inserts
            }),
        );
        let _ = tx.send(());
        r
    });
    // Transaction chưa commit nên `count` không thấy gì để chờ: chờ cố định rồi huỷ lặp.
    thread::sleep(Duration::from_millis(300));
    while rx.recv_timeout(Duration::from_millis(5)).is_err() {
        cancel(id);
    }
    let r = h.join().unwrap();
    assert_eq!(err_code(&r), "cancelled", "{r}");
    assert_eq!(count(&c, &db, "t"), 0, "huỷ phải abort transaction");
    // Connection dùng lại được.
    let r = commit(&c, &db, "t", json!({"inserts": [[doc(1, json!({}))]]}));
    assert_eq!(r["applied"], 1, "{r}");
    assert_eq!(r["transaction"], true);
}

#[test]
fn replica_empty_change_set_applies_nothing() {
    let Some(s) = rs_server("replica_empty_change_set_applies_nothing") else {
        return;
    };
    let c = rs_conn(&s);
    let db = c.scratch_db("rs_empty");
    let r = commit(&c, &db, "t", json!({}));
    assert_eq!(r["applied"], 0, "{r}");
    assert_eq!(r["total"], 0);
    assert!(r["failure"].is_null());
}

mongo! {
    /// Sửa một trường khác của document có object con `{a, $code}`: `a` không được mất im lặng.
    fn update_never_silently_drops_keys_before_a_literal_dollar_code_key(s: &Server) {
        let c = s.conn();
        let db = c.scratch_db("cm_dollar");
        seed_ints(&c, &db, "t", 1, false);
        // Khoá `$code` thật chỉ ghi được bằng biểu thức: viết thẳng sẽ bị đọc thành thẻ.
        let code_key = json!({"$concat": [{"$literal": "$"}, "code"]});
        ok(&c.exec(&cmd(
            "update",
            json!("t"),
            json!({"updates": [{"q": {"_id": 1}, "u": [{"$set": {"v": {"$arrayToObject": [[
                {"k": "a", "v": 7},
                {"k": code_key, "v": "x"}
            ]]}}}]}]}),
            Some(&db),
        )));
        let original = by_id(&c, &db, "t", 1).unwrap();
        assert_eq!(original["v"], json!({"a": int(7), "$code": "x"}), "seed: {original}");
        let mut new = original.clone();
        new["extra"] = json!("y");
        let r = commit(&c, &db, "t", json!({"updates": [{
            "original": [original.to_string()],
            "changes": {"document": new.to_string()}
        }]}));
        let after = by_id(&c, &db, "t", 1).unwrap();
        if r["applied"] == 1 {
            assert_eq!(after, new, "lưu thành công thì không được mất khoá: {r}");
        } else {
            assert_eq!(after, original, "lưu lỗi thì không được đổi document: {r}");
        }
    }
}

// ---- N4: document có object con `{a, <khoá thẻ>}` (server 8.0.38 nhận khoá `$...` lồng) ----

/// `v` mà khoá thường `a` đứng trước khoá trùng tên thẻ, dạng canonical.
const TAIL_V: [(&str, &str); 3] = [
    ("code", r#"{"a":{"$numberInt":"7"},"$code":"x"}"#),
    (
        "numberLong",
        r#"{"a":{"$numberInt":"7"},"$numberLong":"5"}"#,
    ),
    ("date", r#"{"a":{"$numberInt":"7"},"$date":"x"}"#),
];

/// Document `_id` = `id` thành chuỗi ô của lưới (giữ thứ tự khoá, so từng byte).
fn raw_by_id(c: &Conn, db: &str, id: i32) -> Option<String> {
    let r = c.exec(&cmd(
        "find",
        json!("t"),
        json!({"filter": {"_id": int(id)}}),
        Some(db),
    ));
    ok(&r)["statements"][0]["rows"][0][0]
        .as_str()
        .map(str::to_owned)
}

/// Gán `v: {a: 7, $<tag>: <value>}` cho document `_id` = `id`, bằng biểu thức vì viết thẳng khoá
/// `$...` trong lệnh JSON sẽ bị đọc thành thẻ.
fn seed_tag_key(c: &Conn, db: &str, id: i32, tag: &str) {
    let key = json!({"$concat": [{"$literal": "$"}, tag]});
    let value = if tag == "numberLong" { "5" } else { "x" };
    ok(&c.exec(&cmd(
        "update",
        json!("t"),
        json!({"updates": [{"q": {"_id": id}, "u": [{"$set": {"v": {"$arrayToObject": [[
            {"k": "a", "v": 7},
            {"k": key, "v": value}
        ]]}}}]}]}),
        Some(db),
    )));
}

/// Lưu thành công thì đọc lại đúng `sent`; server từ chối thì `failure` và dữ liệu như `before`.
fn assert_saved_or_refused(r: &Value, after: Option<String>, sent: &str, before: Option<&str>) {
    if r["applied"] == 1 {
        assert!(r["failure"].is_null(), "{r}");
        assert_eq!(
            after.as_deref(),
            Some(sent),
            "lưu thành công mà mất khoá: {r}"
        );
    } else {
        let message = r["failure"]["message"].as_str().unwrap_or_default();
        assert!(
            !message.is_empty() && !message.starts_with("invalid JSON"),
            "chỉ server được từ chối: {r}"
        );
        assert_eq!(after.as_deref(), before, "lưu lỗi mà dữ liệu đổi: {r}");
    }
}

mongo! {
    fn n4_delete_of_a_document_with_tag_like_second_keys_removes_it(s: &Server) {
        let c = s.conn();
        let db = c.scratch_db("cm_n4_del");
        seed_ints(&c, &db, "t", 3, false);
        for (id, (tag, v)) in (1..).zip(TAIL_V) {
            seed_tag_key(&c, &db, id, tag);
            let original = raw_by_id(&c, &db, id).unwrap();
            assert!(original.contains(v), "seed: {original}");
            let r = commit(&c, &db, "t", json!({"deletes": [{"original": [original]}]}));
            assert_eq!(r["applied"], 1, "{tag}: {r}");
            assert!(raw_by_id(&c, &db, id).is_none(), "{tag}");
        }
        assert!(all(&c, &db, "t").is_empty());
    }

    fn n4_insert_keeps_every_key_of_tag_like_objects(s: &Server) {
        let c = s.conn();
        let db = c.scratch_db("cm_n4_ins");
        let mut docs: Vec<String> = TAIL_V.iter().map(|(_, v)| format!(r#""v":{v}"#)).collect();
        // Khoá thẻ đứng sau khoá thường ở cấp gốc.
        docs.push(r#""a":{"$numberInt":"1"},"$code":"x""#.to_owned());
        for (id, body) in (1..).zip(docs) {
            let sent = format!(r#"{{"_id":{{"$numberInt":"{id}"}},{body}}}"#);
            let r = commit(&c, &db, "t", json!({"inserts": [[sent]]}));
            assert_saved_or_refused(&r, raw_by_id(&c, &db, id), &sent, None);
        }
    }

    fn n4_update_of_another_field_keeps_every_key_of_tag_like_objects(s: &Server) {
        let c = s.conn();
        let db = c.scratch_db("cm_n4_upd");
        seed_ints(&c, &db, "t", 3, false);
        for (id, (tag, v)) in (1..).zip(TAIL_V) {
            seed_tag_key(&c, &db, id, tag);
            let original = raw_by_id(&c, &db, id).unwrap();
            assert!(original.contains(v), "seed: {original}");
            let head = original.strip_suffix('}').unwrap();
            let sent = format!(r#"{head},"extra":"y"}}"#);
            let r = commit(&c, &db, "t", json!({"updates": [{
                "original": [original],
                "changes": {"document": sent}
            }]}));
            assert_saved_or_refused(&r, raw_by_id(&c, &db, id), &sent, Some(&original));
        }
    }
}
