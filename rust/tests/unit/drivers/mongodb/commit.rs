//! Test của `mongodb::commit`: đọc canonical EJSON (round-trip giữ kiểu) và dựng lệnh (`plan`),
//! không chạm server. `run`/`run_op` được kiểm với server thật ở `tests/mongo_commit.rs`.

use super::*;
use serde_json::json;

fn params(v: serde_json::Value) -> CommitParams {
    let mut base = json!({
        "connId": 1, "schema": "db", "table": "coll", "columns": ["document"]
    });
    for (k, x) in v.as_object().unwrap() {
        base[k] = x.clone();
    }
    serde_json::from_value(base).expect("params hợp lệ")
}

/// Chuỗi canonical -> `Document` -> chuỗi, qua đúng đường đọc và đường in của commit.
fn round_trip(s: &str) -> String {
    let d = parse_doc(s).unwrap();
    document_to_string(&RawDocumentBuf::try_from(&d).unwrap()).unwrap()
}

#[test]
fn canonical_values_round_trip_unchanged() {
    for s in [
        r#"{"v":{"$numberInt":"5"}}"#,
        r#"{"v":{"$numberInt":"-7"}}"#,
        r#"{"v":{"$numberLong":"9007199254740993"}}"#,
        r#"{"v":{"$numberLong":"-7"}}"#,
        r#"{"v":{"$numberDouble":"2.0"}}"#,
        r#"{"v":{"$date":{"$numberLong":"1704164645678"}}}"#,
        r#"{"_id":{"$oid":"65a1b2c3d4e5f60718293a4b"}}"#,
    ] {
        assert_eq!(round_trip(s), s);
    }
}

#[test]
fn round_trip_keeps_bson_types() {
    let d = parse_doc(
        r#"{"i":{"$numberInt":"-7"},"l":{"$numberLong":"-7"},"d":{"$numberDouble":"2.0"},
            "t":{"$date":{"$numberLong":"1704164645678"}}}"#,
    )
    .unwrap();
    assert_eq!(d.get("i"), Some(&Bson::Int32(-7)));
    assert_eq!(d.get("l"), Some(&Bson::Int64(-7)));
    assert_eq!(d.get("d"), Some(&Bson::Double(2.0)));
    assert!(matches!(d.get("t"), Some(Bson::DateTime(_))));
}

fn kinds(ops: &[Op]) -> Vec<&'static str> {
    ops.iter().map(|o| o.kind).collect()
}

#[test]
fn plan_orders_delete_update_insert() {
    let p = params(json!({
        "inserts": [[r#"{"_id":{"$numberInt":"9"}}"#]],
        "updates": [{
            "original": [r#"{"_id":{"$numberInt":"2"},"a":{"$numberInt":"1"}}"#],
            "changes": {"document": r#"{"_id":{"$numberInt":"2"},"a":{"$numberInt":"5"}}"#}
        }],
        "deletes": [{"original": [r#"{"_id":{"$numberInt":"1"}}"#]}]
    }));
    let ops = plan("coll", &p);
    assert_eq!(kinds(&ops), ["delete", "update", "insert"]);
    assert_eq!(ops[0].key, r#"_id={"$numberInt":"1"}"#);
    assert_eq!(ops[1].key, r#"_id={"$numberInt":"2"}"#);
    assert_eq!(ops[2].key, r#"_id={"$numberInt":"9"}"#);

    let del = ops[0].cmd.as_ref().unwrap();
    assert_eq!(del.get_str("delete"), Ok("coll"));
    let q = &del.get_array("deletes").unwrap()[0];
    let q = q.as_document().unwrap();
    assert_eq!(q.get_i32("limit"), Ok(1));
    assert_eq!(
        q.get_document("q").unwrap().get("_id"),
        Some(&Bson::Int32(1))
    );

    // `_id` của lệnh update lấy từ original, document mới là `u`.
    let upd = ops[1].cmd.as_ref().unwrap();
    let u = upd.get_array("updates").unwrap()[0].as_document().unwrap();
    assert_eq!(
        u.get_document("q").unwrap().get("_id"),
        Some(&Bson::Int32(2))
    );
    assert_eq!(u.get_document("u").unwrap().get("a"), Some(&Bson::Int32(5)));
    assert_eq!(u.get_bool("multi"), Ok(false));
    assert_eq!(u.get_bool("upsert"), Ok(false));

    let ins = ops[2].cmd.as_ref().unwrap();
    assert_eq!(ins.get_str("insert"), Ok("coll"));
    assert_eq!(ins.get_array("documents").unwrap().len(), 1);
}

#[test]
fn plan_update_keeps_id_from_original_not_from_new_document() {
    let p = params(json!({"updates": [{
        "original": [r#"{"_id":{"$numberInt":"2"}}"#],
        "changes": {"document": r#"{"_id":{"$numberInt":"99"},"x":{"$numberInt":"1"}}"#}
    }]}));
    let ops = plan("c", &p);
    let u = ops[0].cmd.as_ref().unwrap().get_array("updates").unwrap()[0]
        .as_document()
        .unwrap()
        .clone();
    assert_eq!(
        u.get_document("q").unwrap().get("_id"),
        Some(&Bson::Int32(2))
    );
}

#[test]
fn plan_reports_missing_id_in_original() {
    let p = params(json!({
        "deletes": [{"original": [r#"{"a":{"$numberInt":"1"}}"#]}],
        "updates": [{"original": [null], "changes": {"document": "{}"}}]
    }));
    let ops = plan("c", &p);
    assert_eq!(ops[0].cmd.as_ref().unwrap_err(), "document has no _id");
    assert_eq!(ops[0].key, "{}");
    assert_eq!(ops[1].cmd.as_ref().unwrap_err(), "document has no _id");
}

#[test]
fn plan_reports_invalid_json() {
    let p = params(json!({
        "updates": [{
            "original": [r#"{"_id":{"$numberInt":"1"}}"#],
            "changes": {"document": "{not json"}
        }],
        "inserts": [["{oops"]],
        "deletes": [{"original": ["{broken"]}]
    }));
    let ops = plan("c", &p);
    for op in &ops {
        let e = op.cmd.as_ref().unwrap_err();
        assert!(e.starts_with("invalid JSON: "), "{e}");
    }
}

#[test]
fn plan_update_without_new_document_is_an_error() {
    let p = params(json!({"updates": [{
        "original": [r#"{"_id":{"$numberInt":"1"}}"#], "changes": {}
    }]}));
    let ops = plan("c", &p);
    assert_eq!(ops[0].cmd.as_ref().unwrap_err(), "missing new document");
}

#[test]
fn plan_empty_insert_cell_becomes_empty_document() {
    let p = params(json!({"inserts": [[null], [""]]}));
    let ops = plan("c", &p);
    assert_eq!(ops.len(), 2);
    for op in &ops {
        // Không có `_id`: key là `{}` (quy ước của N7).
        assert_eq!(op.key, "{}");
        let docs = op.cmd.as_ref().unwrap().get_array("documents").unwrap();
        assert_eq!(docs[0].as_document().unwrap(), &Document::new());
    }
}

#[test]
fn plan_key_is_cut_to_200_chars() {
    let long = "é".repeat(500);
    let id = json!({"_id": long}).to_string();
    let p = params(json!({"deletes": [{"original": [id]}]}));
    let ops = plan("c", &p);
    // 200 ký tự (không phải byte) rồi dấu cắt.
    assert_eq!(ops[0].key.chars().count(), 201);
    assert!(ops[0].key.starts_with("_id=\""));
    assert!(ops[0].key.ends_with('…'));
}

#[test]
fn plan_empty_change_set_has_no_ops() {
    assert!(plan("c", &params(json!({}))).is_empty());
}
