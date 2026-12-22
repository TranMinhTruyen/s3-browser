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

/// Đường lưu từ chối `$scope` không phải object, mọi độ sâu và cả hai thứ tự khoá (khoá hành vi).
#[test]
fn save_path_rejects_scope_that_is_not_an_object() {
    for scope in [
        "null",
        "5",
        "1.5",
        r#""a""#,
        "true",
        "[]",
        r#"{"$numberLong":"5"}"#,
    ] {
        for s in [
            format!(r#"{{"v":{{"$code":"x","$scope":{scope}}}}}"#),
            format!(r#"{{"v":{{"$scope":{scope},"$code":"x"}}}}"#),
            format!(r#"{{"v":[1,{{"w":{{"$code":"x","$scope":{scope}}}}}]}}"#),
            format!(r#"{{"v":{{"$code":"x","$scope":{{"w":{{"$code":"y","$scope":{scope}}}}}}}}}"#),
        ] {
            let e = parse_doc(&s).expect_err(&s);
            assert!(e.starts_with("invalid JSON: "), "{s}: {e}");
        }
    }
    assert!(parse_doc(r#"{"v":{"$code":"x","$scope":{"a":1}}}"#).is_ok());
}

/// Object con có khoá thường đứng TRƯỚC khoá trùng tên thẻ: `parse_doc` không được bỏ khoá `a`
/// một cách im lặng (giữ được `a` hoặc trả lỗi).
#[test]
fn save_path_never_drops_keys_that_come_before_a_tag_like_key() {
    let mut lost = Vec::new();
    for tail in [
        r#""$code":"x""#,
        r#""$code":"x","$scope":{}"#,
        r#""$scope":{},"$code":"x""#,
        r#""$oid":"65a1b2c3d4e5f60718293a4b""#,
        r#""$symbol":"x""#,
        r#""$numberInt":"5""#,
        r#""$numberLong":"5""#,
        r#""$numberDouble":"1.5""#,
        r#""$numberDecimal":"1.5""#,
        r#""$binary":{"base64":"AA==","subType":"00"}"#,
        r#""$uuid":"00112233-4455-6677-8899-aabbccddeeff""#,
        r#""$timestamp":{"t":1,"i":1}"#,
        r#""$regularExpression":{"pattern":"a","options":""}"#,
        r#""$dbPointer":{"$ref":"d.c","$id":{"$oid":"65a1b2c3d4e5f60718293a4b"}}"#,
        r#""$date":{"$numberLong":"1"}"#,
        r#""$minKey":1"#,
        r#""$maxKey":1"#,
        r#""$undefined":true"#,
    ] {
        let s = format!(r#"{{"v":{{"a":{{"$numberInt":"1"}},{tail}}}}}"#);
        if let Ok(d) = parse_doc(&s)
            && !d.get_document("v").is_ok_and(|v| v.contains_key("a"))
        {
            lost.push(format!("{tail} -> {}", d.get("v").unwrap()));
        }
    }
    assert!(
        lost.is_empty(),
        "mất khoá `a` im lặng:\n{}",
        lost.join("\n")
    );
}

/// Khoá trùng tên thẻ đứng TRƯỚC khoá thường: bị từ chối, không mất dữ liệu.
#[test]
fn save_path_rejects_a_tag_like_key_followed_by_other_keys() {
    for head in [
        r#""$code":"x""#,
        r#""$oid":"65a1b2c3d4e5f60718293a4b""#,
        r#""$numberLong":"5""#,
        r#""$date":{"$numberLong":"1"}"#,
    ] {
        let s = format!(r#"{{"v":{{{head},"a":1}}}}"#);
        assert!(parse_doc(&s).is_err(), "{s}");
    }
}

// ---- N4: khoá đầu quyết định object là giá trị Extended JSON hay document ----

const OID: &str = "65a1b2c3d4e5f60718293a4b";

/// RG-N4-01: mọi kiểu `ejson.rs` ghi ra đi qua đường đọc của commit không đổi.
#[test]
fn rg_n4_01_every_type_written_by_ejson_round_trips() {
    let oid = format!(r#"{{"$oid":"{OID}"}}"#);
    let dbp = format!(r#"{{"$dbPointer":{{"$ref":"d.c","$id":{oid}}}}}"#);
    for v in [
        r#"{"$numberDouble":"1.5"}"#,
        r#"{"$numberDouble":"-0.0"}"#,
        r#"{"$numberDouble":"NaN"}"#,
        r#"{"$numberDouble":"Infinity"}"#,
        r#"{"$numberDouble":"-Infinity"}"#,
        r#""""#,
        r#""tiếng Việt 日本 😀""#,
        "[]",
        r#"[{"$numberInt":"1"},[],{},null]"#,
        "{}",
        r#"{"b":{"$numberInt":"1"},"a":{"w":{}}}"#,
        "true",
        "false",
        "null",
        r#"{"$numberInt":"-2147483648"}"#,
        r#"{"$numberLong":"-9223372036854775808"}"#,
        oid.as_str(),
        r#"{"$date":{"$numberLong":"-62198755200000"}}"#,
        r#"{"$numberDecimal":"1.50"}"#,
        r#"{"$binary":{"base64":"AAEC","subType":"00"}}"#,
        r#"{"$binary":{"base64":"ABEiM0RVZneImaq7zN3u/w==","subType":"04"}}"#,
        r#"{"$regularExpression":{"pattern":"^a.b$","options":"im"}}"#,
        r#"{"$code":"function(){}"}"#,
        r#"{"$code":"x","$scope":{}}"#,
        r#"{"$code":"x","$scope":{"n":{"$numberInt":"1"},"w":[{"$code":"y","$scope":{"m":null}}]}}"#,
        r#"{"$timestamp":{"t":4294967295,"i":1}}"#,
        r#"{"$symbol":"s"}"#,
        r#"{"$undefined":true}"#,
        r#"{"$minKey":1}"#,
        r#"{"$maxKey":1}"#,
        dbp.as_str(),
    ] {
        let s = format!(r#"{{"v":{v}}}"#);
        assert_eq!(round_trip(&s), s);
    }
    assert_eq!(round_trip("{}"), "{}");
}

/// RG-N4-02: số trơn, `null`, `true` giữ luật kiểu cũ.
#[test]
fn rg_n4_02_bare_values_keep_their_types() {
    let d =
        parse_doc(r#"{"a":5,"b":-7,"c":2147483648,"d":1.5,"e":null,"f":true,"g":[5,-7]}"#).unwrap();
    assert_eq!(d.get("a"), Some(&Bson::Int32(5)));
    assert_eq!(d.get("b"), Some(&Bson::Int64(-7)));
    assert_eq!(d.get("c"), Some(&Bson::Int64(2_147_483_648)));
    assert_eq!(d.get("d"), Some(&Bson::Double(1.5)));
    assert_eq!(d.get("e"), Some(&Bson::Null));
    assert_eq!(d.get("f"), Some(&Bson::Boolean(true)));
    assert_eq!(
        d.get("g"),
        Some(&Bson::Array(vec![Bson::Int32(5), Bson::Int64(-7)]))
    );
}

fn rejected(s: &str) -> String {
    let e = parse_doc(s).expect_err(s);
    assert!(e.starts_with("invalid JSON: "), "{s}: {e}");
    e
}

/// RG-N4-03: đầu vào bị từ chối trước N4 vẫn bị từ chối.
#[test]
fn rg_n4_03_invalid_input_is_still_rejected() {
    let dbp = format!(r#""$dbPointer":{{"$ref":"d.c","$id":{{"$oid":"{OID}"}}}}"#);
    let oid = format!(r#""$oid":"{OID}""#);
    for head in [
        oid.as_str(),
        r#""$date":{"$numberLong":"1"}"#,
        r#""$numberInt":"5""#,
        r#""$numberLong":"5""#,
        r#""$numberDouble":"1.5""#,
        r#""$numberDecimal":"1.5""#,
        r#""$regularExpression":{"pattern":"a","options":""}"#,
        r#""$uuid":"00112233-4455-6677-8899-aabbccddeeff""#,
        r#""$binary":{"base64":"AA==","subType":"00"}"#,
        r#""$timestamp":{"t":1,"i":1}"#,
        r#""$symbol":"x""#,
        r#""$code":"x""#,
        r#""$minKey":1"#,
        r#""$maxKey":1"#,
        r#""$undefined":true"#,
        dbp.as_str(),
        r#""$scope":{}"#,
        r#""$code":"x","$scope":{}"#,
        r#""$scope":{},"$code":"x""#,
    ] {
        rejected(&format!(r#"{{"v":{{{head},"a":1}}}}"#));
    }
    for s in [
        "9223372036854775808",
        r#"{"v":9223372036854775808}"#,
        r#"{"v":{"$scope":{}}}"#,
        r#"{"v":{"$code":5}}"#,
        r#"{"v":{"$oid":"zz"}}"#,
        r#"{"v":1"#,
        r#"{"v":"#,
        "",
        "{} x",
        "{}{}",
    ] {
        rejected(s);
    }
    for root in ["5", "[]"] {
        let e = rejected(root);
        assert!(e.contains("expected a Bson"), "{root}: {e}");
    }
    let e = rejected(&format!(r#"{{"$oid":"{OID}"}}"#));
    assert!(
        e.contains("expected document, found extended JSON data type: "),
        "{e}"
    );
}

/// Phần đứng sau khoá thường `a`: `(đầu vào, chuỗi canonical mong đợi)` giống nhau.
fn tails() -> Vec<String> {
    let mut tails: Vec<String> = [
        r#""$code":"x""#,
        r#""$code":"x","$scope":{}"#,
        r#""$symbol":"x""#,
        r#""$numberInt":"5""#,
        r#""$numberLong":"5""#,
        r#""$numberDouble":"1.5""#,
        r#""$numberDecimal":"1.5""#,
        r#""$numberDecimalBytes":"x""#,
        r#""$binary":{"base64":"AA==","subType":"00"}"#,
        r#""$uuid":"00112233-4455-6677-8899-aabbccddeeff""#,
        r#""$timestamp":{"t":{"$numberInt":"1"},"i":{"$numberInt":"1"}}"#,
        r#""$regularExpression":{"pattern":"a","options":""}"#,
        r#""$date":{"$numberLong":"1"}"#,
        r#""$minKey":{"$numberInt":"1"}"#,
        r#""$maxKey":{"$numberInt":"1"}"#,
        r#""$undefined":true"#,
        r#""$scope":{}"#,
        r#""$scope":null"#,
    ]
    .map(str::to_owned)
    .to_vec();
    tails.push(format!(r#""$oid":"{OID}""#));
    tails.push(r#""$oid":"zz""#.to_owned());
    tails.push(format!(
        r#""$dbPointer":{{"$ref":"d.c","$id":{{"$oid":"{OID}"}}}}"#
    ));
    // Sau khoá thường thì không xét tên khoá nữa: nhiều khoá thẻ cùng lúc cũng là trường.
    tails.push(r#""$oid":"zz","$code":"x","$scope":{"$numberInt":"1"},"b":null"#.to_owned());
    tails
}

/// Các dạng lỗi khi đọc `input` rồi in lại mà không ra `want`.
fn mismatch(input: &str, want: &str) -> Option<String> {
    let got = parse_doc(input).and_then(|d| {
        let raw = RawDocumentBuf::try_from(&d).map_err(|e| e.to_string())?;
        document_to_string(&raw).map_err(|e| e.to_string())
    });
    match got {
        Ok(got) if got == want => None,
        got => Some(format!("{input}\n    -> {got:?}")),
    }
}

fn assert_round_trips(wrap: impl Fn(&str) -> String) {
    let bad: Vec<String> = tails()
        .iter()
        .filter_map(|tail| {
            let s = wrap(&format!(r#"{{"a":{{"$numberInt":"1"}},{tail}}}"#));
            mismatch(&s, &s)
        })
        .collect();
    assert!(bad.is_empty(), "{} ca sai:\n{}", bad.len(), bad.join("\n"));
}

/// N4 bước 3: khoá đầu là khoá thường thì cả object là document, đủ khoá, đúng thứ tự.
#[test]
fn n4_3_keys_after_a_plain_key_are_field_names() {
    assert_round_trips(|o| format!(r#"{{"v":{o}}}"#));
}

#[test]
fn n4_2_the_same_object_inside_an_array() {
    assert_round_trips(|o| format!(r#"{{"v":[{o},{{"$numberInt":"2"}}]}}"#));
}

#[test]
fn n4_3_the_same_object_inside_a_scope() {
    assert_round_trips(|o| format!(r#"{{"v":{{"$code":"x","$scope":{{"w":{o}}}}}}}"#));
}

/// `$scope` đứng trước `$code`: in ra theo thứ tự canonical, khoá bên trong vẫn đủ.
#[test]
fn n4_3_the_same_object_inside_a_scope_written_before_code() {
    let bad: Vec<String> = tails()
        .iter()
        .filter_map(|tail| {
            let o = format!(r#"{{"a":{{"$numberInt":"1"}},{tail}}}"#);
            mismatch(
                &format!(r#"{{"v":{{"$scope":{{"w":{o}}},"$code":"x"}}}}"#),
                &format!(r#"{{"v":{{"$code":"x","$scope":{{"w":{o}}}}}}}"#),
            )
        })
        .collect();
    assert!(bad.is_empty(), "{} ca sai:\n{}", bad.len(), bad.join("\n"));
}

#[test]
fn n4_3_the_same_object_nested_two_levels() {
    assert_round_trips(|o| format!(r#"{{"v":{{"b":null,"w":{{"x":{o}}},"$code":"y"}}}}"#));
}

/// Khoá thẻ đứng sau khoá thường là tên trường cả ở cấp gốc.
#[test]
fn n4_3_keys_after_a_plain_key_are_field_names_at_the_root() {
    assert_round_trips(str::to_owned);
}

#[test]
fn n4_3_values_under_field_keys_are_read_by_their_own_first_key() {
    let d = parse_doc(&format!(
        r#"{{"v":{{"a":1,"$numberLong":"5","$date":{{"$numberLong":"1"}},"$oid":"zz","$symbol":{{"$oid":"{OID}"}}}}}}"#
    ))
    .unwrap();
    let v = d.get_document("v").unwrap();
    assert_eq!(
        v.keys().collect::<Vec<_>>(),
        ["a", "$numberLong", "$date", "$oid", "$symbol"]
    );
    assert_eq!(v.get("$numberLong"), Some(&Bson::String("5".into())));
    // `{"$numberLong":"1"}` có khoá đầu là thẻ nên là Int64.
    assert_eq!(v.get("$date"), Some(&Bson::Int64(1)));
    assert_eq!(v.get("$oid"), Some(&Bson::String("zz".into())));
    assert!(matches!(v.get("$symbol"), Some(Bson::ObjectId(_))));
}

/// Document gốc có `v: {a, $code}`: ba lệnh đúng `_id` và giữ đủ khoá.
#[test]
fn n4_4_plan_keeps_every_key_in_delete_update_and_insert() {
    let text = r#"{"_id":{"$numberInt":"1"},"v":{"a":{"$numberInt":"7"},"$code":"x"}}"#;
    let ops = plan(
        "c",
        &params(json!({
            "deletes": [{"original": [text]}],
            "updates": [{"original": [text], "changes": {"document": text}}],
            "inserts": [[text]]
        })),
    );
    let want = doc! { "_id": 1, "v": { "a": 7, "$code": "x" } };
    let del = ops[0].cmd.as_ref().unwrap().get_array("deletes").unwrap();
    assert_eq!(
        del[0].as_document().unwrap().get_document("q").unwrap(),
        &doc! { "_id": 1 }
    );
    let upd = ops[1].cmd.as_ref().unwrap().get_array("updates").unwrap();
    let upd = upd[0].as_document().unwrap();
    assert_eq!(upd.get_document("q").unwrap(), &doc! { "_id": 1 });
    assert_eq!(upd.get_document("u").unwrap(), &want);
    let ins = ops[2].cmd.as_ref().unwrap().get_array("documents").unwrap();
    assert_eq!(ins[0].as_document().unwrap(), &want);
}

/// `_id: {a: 1, $code: "x"}` là document hai khoá, không phải JavaScript code.
#[test]
fn n4_4_plan_reads_an_id_object_with_a_tag_like_second_key_as_a_document() {
    let id = r#"{"a":{"$numberInt":"1"},"$code":"x"}"#;
    let text = format!(r#"{{"_id":{id}}}"#);
    let ops = plan(
        "c",
        &params(json!({
            "deletes": [{"original": [text]}],
            "updates": [{"original": [text], "changes": {"document": text}}]
        })),
    );
    let want = Bson::Document(doc! { "a": 1, "$code": "x" });
    for (op, list) in ops.iter().zip(["deletes", "updates"]) {
        let cmd = op.cmd.as_ref().unwrap().get_array(list).unwrap();
        let q = cmd[0].as_document().unwrap().get_document("q").unwrap();
        assert_eq!(q.get("_id"), Some(&want), "{list}");
        assert_eq!(op.key, format!("_id={id}"), "{list}");
    }
}

// ---- giới hạn lồng của đường đọc ----

/// `serde_json` cho tối đa 127 object/array lồng nhau (kể cả document gốc).
const MAX_NESTING: usize = 127;

/// Document có đúng `depth` cấp object/array: gốc, rồi `depth - 1` lần `open ... close`.
fn nested(open: &str, close: &str, depth: usize) -> String {
    let n = depth - 1;
    format!(r#"{{"v":{}1{}}}"#, open.repeat(n), close.repeat(n))
}

/// Object, array và xen kẽ: đúng giới hạn thì đọc được, thêm một cấp là lỗi, rất sâu cũng chỉ
/// trả lỗi (không tràn stack). MongoDB chỉ nhận 100 cấp nên giới hạn này không chặn document thật.
#[test]
fn save_path_stops_at_the_nesting_limit() {
    for (open, close) in [(r#"{"a":"#, "}"), ("[", "]")] {
        let ok = nested(open, close, MAX_NESTING);
        assert!(parse_doc(&ok).is_ok(), "{open}");
        for depth in [MAX_NESTING + 1, 100_000] {
            let e = rejected(&nested(open, close, depth));
            assert!(
                e.contains("recursion limit exceeded"),
                "{open} {depth}: {e}"
            );
        }
    }
}

/// Mỗi `$scope` thêm hai cấp; `$scope` đứng trước hay sau `$code` đều không lách được giới hạn.
#[test]
fn save_path_counts_scope_levels_toward_the_nesting_limit() {
    for (open, close) in [
        (r#"{"$code":"x","$scope":{"a":"#, "}}"),
        (r#"{"$scope":{"a":"#, r#"},"$code":"x"}"#),
    ] {
        // Gốc + 63 * 2 = 127 cấp.
        let text = |n: usize| format!(r#"{{"v":{}1{}}}"#, open.repeat(n), close.repeat(n));
        assert!(parse_doc(&text(63)).is_ok(), "{open}");
        for n in [64, 50_000] {
            let e = rejected(&text(n));
            assert!(e.contains("recursion limit exceeded"), "{open} {n}: {e}");
        }
    }
}

/// Giá trị thẻ (đi qua `TagMap`) nằm sâu: các cấp của thẻ cũng được đếm.
#[test]
fn save_path_counts_tag_levels_toward_the_nesting_limit() {
    let date = r#"{"$date":{"$numberLong":"1"}}"#;
    // Thẻ `$date` chiếm 2 cấp trong cùng.
    let text = |arrays: usize| {
        format!(
            r#"{{"v":{}{date}{}}}"#,
            "[".repeat(arrays),
            "]".repeat(arrays)
        )
    };
    assert!(parse_doc(&text(MAX_NESTING - 3)).is_ok());
    let e = rejected(&text(MAX_NESTING - 2));
    assert!(e.contains("recursion limit exceeded"), "{e}");
}

/// Document quá sâu làm lỗi đúng lệnh của nó, không gửi gì; lệnh khác vẫn dựng được.
#[test]
fn plan_reports_a_document_nested_too_deeply() {
    let deep = nested("[", "]", MAX_NESTING + 1);
    let ops = plan("c", &params(json!({"inserts": [[deep], [r#"{"a":1}"#]]})));
    let e = ops[0].cmd.as_ref().expect_err("quá sâu");
    assert!(
        e.starts_with("invalid JSON: recursion limit exceeded"),
        "{e}"
    );
    assert!(ops[1].cmd.is_ok());
}
