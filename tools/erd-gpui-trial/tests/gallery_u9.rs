//! U9: logic của mongoView (mongoValue.ts, expansion.ts, useMongoDocs.ts, danh sách node của MongoTree.tsx).

use std::alloc::{GlobalAlloc, Layout, System};
use std::borrow::Cow;
use std::cell::Cell;
use std::collections::{HashMap, HashSet};

use erd_gpui_trial::assets::AppAssets;
use erd_gpui_trial::gc::buttons::{ButtonVariant, action_icon};
use erd_gpui_trial::gc::display::data_grid::edit::GridEdit;
use erd_gpui_trial::gc::display::mongo_view::expansion::Expansion;
use erd_gpui_trial::gc::display::mongo_view::mongo_docs::{DocChanges, DocState, MongoDocs};
use erd_gpui_trial::gc::display::mongo_view::mongo_tree::{
    TreeLineStyle, TreeRow, line_style, tree_rows,
};
use erd_gpui_trial::gc::display::mongo_view::mongo_value::{
    ADD_TYPES, BsonType, EDITABLE, MongoEditError, NO_VALUE_TYPES, Path, PathPart, bson_type,
    display_value, format_relaxed, get_at, parse_input, remove_at, same_value, set_at,
};
use erd_gpui_trial::gc::inputs::{field_input, select_input};
use erd_gpui_trial::gc::{ComponentStyle, ControlSize, VisualState};
use erd_gpui_trial::theme::{AppTheme, UiMode, UiSize, tokens};
use gpui_kit::{AssetSource, Hsla, Rgba};
use serde_json::{Value, json};

/// Đếm lần cấp phát của luồng đang chạy, cho PERF-U9-01.
struct Counting;

thread_local! {
    static ALLOCS: Cell<usize> = const { Cell::new(0) };
}

fn count_one() {
    let _ = ALLOCS.try_with(|n| n.set(n.get() + 1));
}

unsafe impl GlobalAlloc for Counting {
    unsafe fn alloc(&self, layout: Layout) -> *mut u8 {
        count_one();
        unsafe { System.alloc(layout) }
    }

    unsafe fn dealloc(&self, ptr: *mut u8, layout: Layout) {
        unsafe { System.dealloc(ptr, layout) }
    }

    unsafe fn realloc(&self, ptr: *mut u8, layout: Layout, size: usize) -> *mut u8 {
        count_one();
        unsafe { System.realloc(ptr, layout, size) }
    }
}

#[global_allocator]
static GLOBAL: Counting = Counting;

const OID: &str = "507f1f77bcf86cd799439011";

fn oid(n: u8) -> Value {
    json!({ "$oid": format!("{}{n}", &OID[..23]) })
}

fn int(n: i32) -> Value {
    json!({ "$numberInt": n.to_string() })
}

fn doc0() -> Value {
    json!({
        "_id": oid(0),
        "name": "a",
        "qty": int(5),
        "tags": ["x", "y"],
        "sub": { "k": "v" },
        "n": null,
        "bin": { "$binary": { "base64": "AA==", "subType": "00" } },
    })
}

fn doc1() -> Value {
    json!({ "_id": oid(1), "name": "b", "qty": int(6), "tags": ["z"], "sub": {}, "extra": true })
}

fn nested() -> Value {
    json!({ "_id": oid(5), "a": { "b": { "c": 1 } }, "arr": [1], "s": "s" })
}

/// `doc` với một khoá được thay hoặc thêm cuối.
fn with(mut doc: Value, key: &str, value: Value) -> Value {
    doc[key] = value;
    doc
}

fn rows_of(docs: &[Value]) -> Vec<Option<String>> {
    docs.iter().map(|doc| Some(doc.to_string())).collect()
}

fn grid_edit(
    new: &[Option<&str>],
    edited: &[(usize, Option<&str>)],
    deleted: &[usize],
) -> GridEdit {
    GridEdit {
        new_rows: new.iter().map(|t| vec![t.map(String::from)]).collect(),
        edited: edited
            .iter()
            .map(|(row, t)| (*row, HashMap::from([(0, t.map(String::from))])))
            .collect(),
        deleted: deleted.iter().copied().collect(),
    }
}

fn no_edit() -> GridEdit {
    grid_edit(&[], &[], &[])
}

fn editable(docs: &[Value]) -> MongoDocs {
    MongoDocs::new(rows_of(docs), Some(no_edit()))
}

fn view(docs: &[Value]) -> MongoDocs {
    MongoDocs::new(rows_of(docs), None)
}

/// `"tags.1"` -> `[Key("tags"), Index(1)]`; phần toàn chữ số là chỉ số mảng.
fn path(dotted: &str) -> Path {
    dotted
        .split('.')
        .filter(|part| !part.is_empty())
        .map(|part| match part.parse() {
            Ok(index) => PathPart::Index(index),
            Err(_) => PathPart::Key(part.to_string()),
        })
        .collect()
}

fn cells(targets: &[(usize, &str)]) -> Vec<(usize, Path)> {
    targets.iter().map(|(row, p)| (*row, path(p))).collect()
}

fn changes(entries: &[(usize, &Value)]) -> DocChanges {
    entries
        .iter()
        .map(|(row, doc)| (*row, Some(doc.to_string())))
        .collect()
}

fn value_error(value: &str, kind: BsonType) -> MongoEditError {
    MongoEditError::Value {
        value: value.to_string(),
        kind,
    }
}

fn labels(docs: &MongoDocs, p: &str) -> Vec<String> {
    let columns = docs.children_of(&path(p));
    columns.iter().map(|c| c.label.clone()).collect()
}

// U9 b1: mongo_value

#[test]
fn u9_b1_type_lists() {
    use BsonType::*;
    assert_eq!(
        EDITABLE.to_vec(),
        vec![
            String, Int32, Int64, Double, Decimal128, Boolean, Date, ObjectId
        ]
    );
    assert_eq!(
        ADD_TYPES.to_vec(),
        vec![
            String, Int32, Int64, Double, Decimal128, Boolean, Date, ObjectId, Null, Document,
            Array
        ]
    );
    assert_eq!(NO_VALUE_TYPES.to_vec(), vec![Null, Document, Array]);
}

#[test]
fn u9_b1_bson_type_of_every_kind_and_number_bounds() {
    use BsonType as T;
    let cases = [
        (json!("x"), T::String),
        (json!(false), T::Boolean),
        (json!(null), T::Null),
        (json!([1]), T::Array),
        (json!({}), T::Document),
        (json!({ "a": 1, "b": 2 }), T::Document),
        (json!({ "a": 1 }), T::Document),
        (json!({ "$numberInt": "1" }), T::Int32),
        (json!({ "$numberLong": "1" }), T::Int64),
        (json!({ "$numberDouble": "1.5" }), T::Double),
        (json!({ "$numberDecimal": "1.5" }), T::Decimal128),
        (json!({ "$oid": OID }), T::ObjectId),
        (json!({ "$date": "2020-01-01T00:00:00Z" }), T::Date),
        (
            json!({ "$binary": { "base64": "AA==", "subType": "00" } }),
            T::Binary,
        ),
        (json!({ "$timestamp": { "t": 1, "i": 1 } }), T::Timestamp),
        (
            json!({ "$regularExpression": { "pattern": "a", "options": "" } }),
            T::Regex,
        ),
        (json!({ "$code": "f()" }), T::Code),
        (json!({ "$code": "f()", "$scope": {} }), T::Code),
        (json!({ "$code": "f()", "other": 1 }), T::Document),
        (json!({ "$scope": {}, "other": 1 }), T::Document),
        (json!({ "$symbol": "s" }), T::Symbol),
        (json!({ "$minKey": 1 }), T::MinKey),
        (json!({ "$maxKey": 1 }), T::MaxKey),
        (json!({ "$undefined": true }), T::Undefined),
        (json!({ "$dbPointer": {} }), T::DBPointer),
        (json!(1.5), T::Double),
        (json!(5), T::Int32),
        (json!(i32::MAX), T::Int32),
        (json!(i64::from(i32::MAX) + 1), T::Int64),
        (json!(i32::MIN), T::Int32),
        (json!(i64::from(i32::MIN) - 1), T::Int64),
    ];
    for (value, expected) in cases {
        assert_eq!(bson_type(&value), expected, "{value}");
    }
}

fn summary_document(n: usize) -> String {
    format!("D{n}")
}

fn summary_array(n: usize) -> String {
    format!("A{n}")
}

#[test]
fn u9_b1_display_value() {
    let some = |text: &str| Some(text.to_string());
    let long = |ms: &str| json!({ "$date": { "$numberLong": ms } });
    let cases = [
        (json!("abc"), some("abc")),
        (json!(true), some("true")),
        (json!(null), None),
        (json!({ "$numberInt": "42" }), some("42")),
        (
            json!({ "$numberLong": "9007199254740993" }),
            some("9007199254740993"),
        ),
        (json!({ "$numberDouble": "1.5" }), some("1.5")),
        (json!({ "$numberDecimal": "1.50" }), some("1.50")),
        (json!(7), some("7")),
        (json!({ "$oid": OID }), some(OID)),
        (long("0"), some("1970-01-01T00:00:00.000Z")),
        (
            json!({ "$date": "2020-01-01T00:00:00Z" }),
            some("2020-01-01T00:00:00.000Z"),
        ),
        (
            json!({ "$date": 86_400_000 }),
            some("1970-01-02T00:00:00.000Z"),
        ),
        (long("-1"), some("-1")),
        (long("253402300799999"), some("9999-12-31T23:59:59.999Z")),
        (long("253402300800000"), some("253402300800000")),
        (json!({ "$date": "nope" }), some(r#"{"$date":"nope"}"#)),
        (json!({ "$date": true }), some(r#"{"$date":true}"#)),
        (long("x"), some(r#"{"$date":{"$numberLong":"x"}}"#)),
        (json!({ "a": 1, "b": 2 }), some("D2")),
        (json!([1, 2, 3]), some("A3")),
        (
            json!({ "$binary": { "base64": "AA==" } }),
            some(r#"{"$binary":{"base64":"AA=="}}"#),
        ),
    ];
    for (value, expected) in cases {
        let got = display_value(&value, &summary_document, &summary_array);
        assert_eq!(got, expected, "{value}");
    }
}

#[test]
fn u9_b1_format_relaxed() {
    let cases = [
        (r#"{"a":{"$numberInt":"5"}}"#, "{\n  \"a\": 5\n}"),
        (
            r#"{"a":{"$numberLong":"9007199254740993"}}"#,
            "{\n  \"a\": 9007199254740993\n}",
        ),
        (r#"{"a":{"$numberDouble":"1.5"}}"#, "{\n  \"a\": 1.5\n}"),
        (
            r#"{"a":{"$numberDouble":"NaN"}}"#,
            "{\n  \"a\": {\n    \"$numberDouble\": \"NaN\"\n  }\n}",
        ),
        (
            r#"{"a":{"$numberInt":"x"}}"#,
            "{\n  \"a\": {\n    \"$numberInt\": \"x\"\n  }\n}",
        ),
        (
            r#"{"a":{"$numberInt":5}}"#,
            "{\n  \"a\": {\n    \"$numberInt\": 5\n  }\n}",
        ),
        (
            r#"{"d":{"$date":{"$numberLong":"0"}}}"#,
            "{\n  \"d\": {\n    \"$date\": \"1970-01-01T00:00:00.000Z\"\n  }\n}",
        ),
        (
            r#"{"d":{"$date":"2020-01-01T00:00:00Z"}}"#,
            "{\n  \"d\": {\n    \"$date\": \"2020-01-01T00:00:00.000Z\"\n  }\n}",
        ),
        (
            r#"{"d":{"$date":{"$numberLong":"-1"}}}"#,
            "{\n  \"d\": {\n    \"$date\": -1\n  }\n}",
        ),
        // Thứ tự khoá giữ nguyên, chuỗi có ký tự ngoài ASCII và ký tự phải escape.
        (
            r#"{"b":"tiếng \"Việt\"\n","a":1}"#,
            "{\n  \"b\": \"tiếng \\\"Việt\\\"\\n\",\n  \"a\": 1\n}",
        ),
        (
            r#"{"a":1,"b":{"c":[1,2]}}"#,
            "{\n  \"a\": 1,\n  \"b\": {\n    \"c\": [\n      1,\n      2\n    ]\n  }\n}",
        ),
        ("[]", "[]"),
        ("{}", "{}"),
        (r#""x""#, r#""x""#),
        ("null", "null"),
        ("not { json", "not { json"),
    ];
    for (raw, expected) in cases {
        assert_eq!(format_relaxed(raw), expected, "{raw}");
    }
}

#[test]
fn u9_b1_parse_input() {
    use BsonType as T;
    let int32 = |s: &str| Some(json!({ "$numberInt": s }));
    let int64 = |s: &str| Some(json!({ "$numberLong": s }));
    let double = |s: &str| Some(json!({ "$numberDouble": s }));
    let date = |ms: &str| Some(json!({ "$date": { "$numberLong": ms } }));
    let upper = OID.to_uppercase();
    let long_oid = format!("{OID}0");
    let cases: Vec<(&str, T, Option<Value>)> = vec![
        ("  hi ", T::String, Some(json!("  hi "))),
        ("", T::String, Some(json!(""))),
        ("2147483647", T::Int32, int32("2147483647")),
        ("2147483648", T::Int32, None),
        ("-2147483648", T::Int32, int32("-2147483648")),
        ("-2147483649", T::Int32, None),
        (" +5 ", T::Int32, int32("5")),
        ("007", T::Int32, int32("7")),
        ("-0", T::Int32, int32("0")),
        ("1e3", T::Int32, None),
        ("abc", T::Int32, None),
        ("1.5", T::Int32, None),
        (
            "9223372036854775807",
            T::Int64,
            int64("9223372036854775807"),
        ),
        ("9223372036854775808", T::Int64, None),
        (
            "-9223372036854775808",
            T::Int64,
            int64("-9223372036854775808"),
        ),
        ("-9223372036854775809", T::Int64, None),
        ("1", T::Double, double("1.0")),
        ("1.5", T::Double, double("1.5")),
        ("1.50", T::Double, double("1.5")),
        ("1e21", T::Double, double("1e+21")),
        ("1e-7", T::Double, double("1e-7")),
        ("NaN", T::Double, double("NaN")),
        ("Infinity", T::Double, double("Infinity")),
        ("-Infinity", T::Double, double("-Infinity")),
        // `f64::from_str` nhận các chữ này, `Number()` của JS thì không.
        ("nan", T::Double, None),
        ("inf", T::Double, None),
        ("infinity", T::Double, None),
        ("abc", T::Double, None),
        ("1e999", T::Double, None),
        (
            "1.50",
            T::Decimal128,
            Some(json!({ "$numberDecimal": "1.50" })),
        ),
        ("x", T::Decimal128, None),
        ("TRUE", T::Boolean, Some(json!(true))),
        (" false ", T::Boolean, Some(json!(false))),
        ("yes", T::Boolean, None),
        ("1970-01-01T00:00:00.000Z", T::Date, date("0")),
        ("1969-12-31T23:59:59.999Z", T::Date, date("-1")),
        ("2020-01-01T07:00:00+07:00", T::Date, date("1577836800000")),
        ("2024-02-29T00:00:00Z", T::Date, date("1709164800000")),
        ("2020-01-01", T::Date, date("1577836800000")),
        ("nope", T::Date, None),
        (&upper, T::ObjectId, Some(json!({ "$oid": OID }))),
        (&OID[1..], T::ObjectId, None),
        (&long_oid, T::ObjectId, None),
        ("x", T::Binary, None),
    ];
    for (text, kind, expected) in cases {
        assert_eq!(parse_input(text, kind), expected, "{text:?} {kind:?}");
    }
}

#[test]
fn u9_b1_get_at() {
    let doc = json!({ "a": { "b": [{ "c": 1 }, 2] }, "x.y": 3, "n": null });
    let key = |k: &str| PathPart::Key(k.to_string());

    assert_eq!(get_at(&doc, &[]), Some(&doc));
    assert_eq!(get_at(&doc, &path("a.b.0.c")), Some(&json!(1)));
    assert_eq!(get_at(&doc, &path("a.b.1")), Some(&json!(2)));
    assert_eq!(get_at(&doc, &[key("x.y")]), Some(&json!(3)));
    assert_eq!(get_at(&doc, &path("n")), Some(&Value::Null));
    for missing in ["zzz", "a.b.x", "a.b.9", "n.z"] {
        assert_eq!(get_at(&doc, &path(missing)), None, "{missing}");
    }
    assert_eq!(get_at(&doc, &[key("x.y"), key("z")]), None);
}

/// So cả thứ tự khoá: `Value ==` bỏ qua thứ tự.
fn assert_json(got: &Value, expected: &str) {
    assert_eq!(got.to_string(), expected);
}

#[test]
fn u9_b1_set_at_keeps_key_order_and_the_source() {
    let doc = json!({ "a": 1, "b": 2 });
    assert_eq!(set_at(&json!({ "a": 1 }), &[], json!(5)), json!(5));
    assert_json(&set_at(&doc, &path("a"), json!(9)), r#"{"a":9,"b":2}"#);
    assert_json(
        &set_at(&doc, &path("c"), json!(3)),
        r#"{"a":1,"b":2,"c":3}"#,
    );
    assert_json(&doc, r#"{"a":1,"b":2}"#);

    assert_json(
        &set_at(&json!({}), &path("a.b"), json!(1)),
        r#"{"a":{"b":1}}"#,
    );
    assert_json(
        &set_at(&json!({ "a": 5 }), &path("a.b"), json!(1)),
        r#"{"a":{"b":1}}"#,
    );
    assert_json(&set_at(&Value::Null, &path("a"), json!(1)), r#"{"a":1}"#);

    let list = json!({ "l": [1, { "x": 1 }] });
    assert_json(
        &set_at(&list, &path("l.1.x"), json!(2)),
        r#"{"l":[1,{"x":2}]}"#,
    );
    assert_json(&list, r#"{"l":[1,{"x":1}]}"#);
}

#[test]
fn u9_b1_remove_at_keeps_key_order_and_the_source() {
    let doc = json!({ "a": 1, "b": 2, "c": 3, "d": 4 });
    assert_json(&remove_at(&doc, &path("b")), r#"{"a":1,"c":3,"d":4}"#);
    assert_json(&doc, r#"{"a":1,"b":2,"c":3,"d":4}"#);

    let unchanged = [
        (json!({ "a": 1 }), ""),
        (json!({ "a": 1 }), "z"),
        (json!(5), "z"),
        (json!([1, 2]), "0"),
        (json!({ "a": 1 }), "z.b"),
        (json!({ "a": { "b": 1 } }), "a.z"),
        (json!({ "l": [{ "x": 1 }] }), "l.0.z"),
        (json!({ "a": 1 }), "a.b"),
    ];
    for (doc, at) in unchanged {
        assert_json(&remove_at(&doc, &path(at)), &doc.to_string());
    }

    let deep = json!({ "a": { "b": 1, "c": 2 }, "l": [{ "x": 1, "y": 2 }, 5] });
    assert_json(
        &remove_at(&deep, &path("a.b")),
        r#"{"a":{"c":2},"l":[{"x":1,"y":2},5]}"#,
    );
    assert_json(
        &remove_at(&deep, &path("l.0.x")),
        r#"{"a":{"b":1,"c":2},"l":[{"y":2},5]}"#,
    );
}

#[test]
fn u9_b1_same_value_compares_the_serialized_form() {
    assert!(same_value(&json!({ "a": 1 }), &json!({ "a": 1 })));
    assert!(!same_value(&json!({ "a": 1 }), &json!({ "a": 2 })));
    assert!(!same_value(&json!({}), &Value::Null));
    // Như JSON.stringify: khác thứ tự khoá là khác (`Value ==` của serde_json thì bằng).
    assert!(!same_value(
        &json!({ "a": 1, "b": 2 }),
        &json!({ "b": 2, "a": 1 })
    ));
}

// U9 b2: Expansion

fn expansion(all: bool, ids: &[&str]) -> Expansion {
    Expansion {
        all,
        ids: ids.iter().map(|id| id.to_string()).collect::<HashSet<_>>(),
    }
}

#[test]
fn u9_b2_expansion_is_open() {
    let cases: [(bool, &[&str], bool, bool); 9] = [
        (false, &[], true, false),
        (false, &["a"], true, true),
        (true, &[], true, true),
        (true, &["a"], true, false),
        (true, &[], false, false),
        (true, &["a"], false, true),
        (false, &["a"], false, true),
        (false, &[], false, false),
        (true, &["b"], true, true),
    ];
    for (all, ids, auto, open) in cases {
        let got = expansion(all, ids).is_open("a", auto);
        assert_eq!(got, open, "all={all} ids={ids:?} auto={auto}");
    }
}

#[test]
fn u9_b2_expansion_toggle_flips_one_id_and_back() {
    for all in [false, true] {
        let mut state = expansion(all, &["b"]);
        let (a, b) = (state.is_open("a", true), state.is_open("b", true));
        state.toggle("a");
        assert_eq!(state.is_open("a", true), !a);
        assert_eq!(state.is_open("b", true), b);
        assert_eq!(state.all, all);
        state.toggle("a");
        assert_eq!(state.is_open("a", true), a);
        assert_eq!(state.ids, HashSet::from(["b".to_string()]));
    }
}

// U9 b2: MongoDocs

#[test]
fn u9_b2_docs_skip_null_broken_and_missing_rows() {
    let rows = vec![
        Some(r#"{"a":1}"#.to_string()),
        None,
        Some("not json".to_string()),
    ];
    let docs = MongoDocs::new(rows, None);
    assert_eq!((docs.count(), docs.new_count()), (3, 0));
    assert_eq!(docs.doc(0), Some(&json!({ "a": 1 })));
    for row in [1, 2, 99] {
        assert_eq!(docs.doc(row), None, "hàng {row}");
    }
    assert_eq!(docs.original(0), Some(&json!({ "a": 1 })));
}

#[test]
fn u9_b2_docs_parse_a_row_once() {
    let docs = view(&[json!({ "a": 1 })]);
    let first = docs.doc(0).expect("doc");
    let second = docs.doc(0).expect("doc");
    assert!(std::ptr::eq(first, second));
}

#[test]
fn u9_b2_docs_new_rows_first_and_edited_text_over_loaded() {
    let edit = grid_edit(
        &[None, Some(r#"{"n":1}"#), Some("bad")],
        &[(0, Some(r#"{"a":2}"#)), (1, None)],
        &[],
    );
    let rows = rows_of(&[json!({ "a": 1 }), json!({ "a": 3 }), json!({ "a": 4 })]);
    let docs = MongoDocs::new(rows, Some(edit));
    assert_eq!((docs.count(), docs.new_count()), (6, 3));
    let expected = [
        Some(json!({})),
        Some(json!({ "n": 1 })),
        None,
        Some(json!({ "a": 2 })),
        None,
        Some(json!({ "a": 4 })),
    ];
    for (row, doc) in expected.iter().enumerate() {
        assert_eq!(docs.doc(row), doc.as_ref(), "hàng {row}");
    }
    assert_eq!(docs.original(0), None);
    assert_eq!(docs.original(3), Some(&json!({ "a": 1 })));
}

#[test]
fn u9_b2_docs_state_of_a_row() {
    let text = Some(r#"{"a":2}"#);
    let edit = grid_edit(&[None], &[(0, text), (1, text)], &[1]);
    let rows = vec![json!({ "a": 1 }); 3];
    let docs = MongoDocs::new(rows_of(&rows), Some(edit));
    assert_eq!(docs.state(0), DocState::New);
    assert_eq!(docs.state(1), DocState::Edited);
    assert_eq!(docs.state(2), DocState::Deleted);
    assert_eq!(docs.state(3), DocState::Loaded);
    assert_eq!(view(&rows).state(0), DocState::Loaded);
}

#[test]
fn u9_b2_columns_keep_appearance_order_with_id_first() {
    let docs = view(&[
        json!({ "name": "a" }),
        json!({ "_id": oid(1), "name": "b", "age": 1 }),
    ]);
    assert_eq!(labels(&docs, ""), ["_id", "name", "age"]);
    let first = docs.children_of(&Path::new()).remove(0);
    assert_eq!(first.id, r#"["_id"]"#);
    assert_eq!(first.path, path("_id"));
    assert_eq!(first.kind, Some(BsonType::ObjectId));
    assert!(!first.container);
}

#[test]
fn u9_b2_columns_below_the_root_and_in_arrays() {
    let docs = view(&[json!({ "_id": oid(1), "b": 1, "c": { "_id": 1, "a": 1 } })]);
    assert_eq!(labels(&docs, ""), ["_id", "b", "c"]);
    assert_eq!(labels(&docs, "c"), ["c._id", "c.a"]);

    let lists = view(&[json!({ "l": [1] }), json!({ "l": [1, 2, 3] })]);
    assert_eq!(labels(&lists, "l"), ["l.0", "l.1", "l.2"]);
    for (index, column) in lists.children_of(&path("l")).iter().enumerate() {
        let value = get_at(lists.doc(1).expect("doc"), &column.path);
        assert_eq!(value, Some(&json!(index + 1)), "{}", column.label);
    }

    let scalar = view(&[json!({ "s": "x" })]);
    assert_eq!(labels(&scalar, "s"), Vec::<String>::new());
    assert_eq!(labels(&scalar, "nope"), Vec::<String>::new());
    assert_eq!(labels(&view(&[]), ""), Vec::<String>::new());
}

#[test]
fn u9_b2_column_kind_is_the_first_non_null_one() {
    let docs = view(&[
        json!({ "a": null, "b": "s", "c": {}, "d": null, "e": null }),
        json!({ "a": 5, "b": { "x": 1 }, "c": [1], "d": null }),
        json!({ "a": "z", "d": {} }),
    ]);
    let columns = docs.children_of(&Path::new());
    let of = |label: &str| {
        let column = columns.iter().find(|c| c.label == label).expect(label);
        (column.kind, column.container)
    };
    assert_eq!(of("a"), (Some(BsonType::Int32), false));
    assert_eq!(of("b"), (Some(BsonType::String), true));
    assert_eq!(of("c"), (Some(BsonType::Document), true));
    assert_eq!(of("d"), (Some(BsonType::Document), true));
    let (kind, container) = of("e");
    assert!(matches!(kind, None | Some(BsonType::Null)), "{kind:?}");
    assert!(!container);
}

#[test]
fn u9_b2_columns_include_new_and_edited_documents_after_loaded_keys() {
    let edit = grid_edit(
        &[Some(r#"{"fresh":1,"name":"z"}"#)],
        &[(0, Some(r#"{"name":"a","added":2}"#))],
        &[],
    );
    let docs = MongoDocs::new(rows_of(&[json!({ "name": "a" })]), Some(edit));
    assert_eq!(labels(&docs, ""), ["name", "fresh", "added"]);

    let with_id = grid_edit(&[Some(r#"{"_id":1}"#)], &[], &[]);
    let docs = MongoDocs::new(rows_of(&[json!({ "a": 1 })]), Some(with_id));
    assert_eq!(labels(&docs, ""), ["_id", "a"]);

    let broken = grid_edit(&[Some("bad")], &[(0, None)], &[]);
    let docs = MongoDocs::new(rows_of(&[json!({ "a": 1 })]), Some(broken));
    assert_eq!(labels(&docs, ""), ["a"]);
}

fn mixed_rows() -> Vec<Value> {
    vec![
        doc0(),
        doc1(),
        json!({ "_id": oid(2), "name": "c", "bin": 1, "sub": { "k": "v" } }),
    ]
}

#[test]
fn u9_b2_edit_type_of_leaves() {
    use BsonType as T;
    let docs = editable(&mixed_rows());
    let cases = [
        (0, "name", Some(T::String)),
        (0, "qty", Some(T::Int32)),
        (0, "tags.1", Some(T::String)),
        (0, "sub.k", Some(T::String)),
        (0, "_id", None),
        (0, "tags", None),
        (0, "sub", None),
        (0, "bin", None),
        (99, "name", None),
        (0, "name.x", None),
        (0, "tags.5", None),
        (0, "tags.x", None),
        // Ô Null hoặc thiếu lấy kiểu của cột; cột chỉ có Null hay chưa có thì String.
        (0, "n", Some(T::String)),
        (0, "extra", Some(T::Boolean)),
        (0, "brandNew", Some(T::String)),
        (1, "bin", None),
    ];
    for (row, at, expected) in cases {
        assert_eq!(docs.edit_type(row, &path(at)), expected, "{row} {at}");
    }
    assert_eq!(view(&mixed_rows()).edit_type(0, &path("name")), None);
}

#[test]
fn u9_b2_edit_type_of_deleted_broken_missing_parent_and_new_rows() {
    let mut rows = rows_of(&mixed_rows());
    rows.push(Some("bad".to_string()));
    let docs = MongoDocs::new(rows, Some(grid_edit(&[], &[], &[1])));
    assert_eq!(docs.edit_type(1, &path("name")), None);
    assert_eq!(docs.edit_type(3, &path("name")), None);

    let docs = editable(&[json!({ "sub": { "k": "v" } }), json!({}), json!({ "m": 1 })]);
    assert_eq!(docs.edit_type(1, &path("sub.k")), Some(BsonType::String));
    assert_eq!(docs.edit_type(1, &path("ghost.k")), None);
    assert_eq!(docs.edit_type(2, &path("m.k")), None);

    let new = MongoDocs::new(rows_of(&mixed_rows()), Some(grid_edit(&[None], &[], &[])));
    assert_eq!(new.edit_type(0, &path("_id")), Some(BsonType::ObjectId));
    assert_eq!(new.edit_type(1, &path("_id")), None);
}

#[test]
fn u9_b2_apply_writes_every_cell_of_a_row_as_one_change() {
    let docs = editable(&[doc0(), doc1()]);
    let (changed, error) = docs.apply(&cells(&[(0, "name"), (0, "qty")]), Some("7"));
    assert_eq!(error, None);
    let expected = with(with(doc0(), "name", json!("7")), "qty", int(7));
    assert_eq!(changed, changes(&[(0, &expected)]));
}

#[test]
fn u9_b2_apply_on_several_rows_and_unchanged_values() {
    let docs = editable(&[doc0(), doc1(), doc0()]);
    let targets = cells(&[(0, "name"), (1, "name"), (2, "name")]);
    let only_b = with(doc1(), "name", json!("a"));
    assert_eq!(
        docs.apply(&targets, Some("a")),
        (changes(&[(1, &only_b)]), None)
    );

    let (changed, error) = docs.apply(&targets, Some("q"));
    assert_eq!(error, None);
    let q0 = with(doc0(), "name", json!("q"));
    let q1 = with(doc1(), "name", json!("q"));
    assert_eq!(changed, changes(&[(0, &q0), (1, &q1), (2, &q0)]));

    assert_eq!(
        docs.apply(&cells(&[(0, "name")]), Some("a")).0,
        DocChanges::new()
    );
    assert_eq!(docs.apply(&[], Some("a")), (DocChanges::new(), None));
}

#[test]
fn u9_b2_apply_sends_the_original_string_verbatim_when_reverted() {
    // Khoảng trắng lạ: serialize lại sẽ khác chuỗi gốc.
    let original = r#"{ "a" : "x" ,  "b":"y" }"#;
    let edit = grid_edit(&[], &[(0, Some(r#"{"a":"z","b":"y"}"#))], &[]);
    let docs = MongoDocs::new(vec![Some(original.to_string())], Some(edit));
    let (changed, error) = docs.apply(&cells(&[(0, "a")]), Some("x"));
    assert_eq!(error, None);
    assert_eq!(changed, DocChanges::from([(0, Some(original.to_string()))]));
}

#[test]
fn u9_b2_apply_on_new_rows_uses_the_grid_row() {
    let edit = grid_edit(&[Some(r#"{"a":"x"}"#)], &[], &[]);
    let docs = MongoDocs::new(rows_of(&[doc0()]), Some(edit));
    let (changed, error) = docs.apply(&cells(&[(0, "a"), (1, "name")]), Some("z"));
    assert_eq!(error, None);
    let new = json!({ "a": "z" });
    let loaded = with(doc0(), "name", json!("z"));
    assert_eq!(changed, changes(&[(0, &new), (1, &loaded)]));
}

#[test]
fn u9_b2_apply_none_sets_null_and_skips_cells_that_cannot_be_edited() {
    let docs = editable(&[doc0()]);
    let (changed, error) = docs.apply(&cells(&[(0, "name"), (0, "_id"), (0, "tags")]), None);
    assert_eq!(error, None);
    let expected = with(doc0(), "name", Value::Null);
    assert_eq!(changed, changes(&[(0, &expected)]));
}

#[test]
fn u9_b2_apply_empty_text_is_only_a_value_for_string() {
    let docs = editable(&[doc0()]);
    assert_eq!(
        docs.apply(&cells(&[(0, "qty")]), Some("")),
        (DocChanges::new(), None)
    );
    let expected = with(doc0(), "name", json!(""));
    assert_eq!(
        docs.apply(&cells(&[(0, "name")]), Some("")),
        (changes(&[(0, &expected)]), None)
    );
}

#[test]
fn u9_b2_apply_returns_the_first_error_and_still_writes_the_rest() {
    let docs = editable(&[doc0(), doc1()]);
    let targets = cells(&[(0, "qty"), (0, "name"), (1, "qty")]);
    let (changed, error) = docs.apply(&targets, Some("abc"));
    assert_eq!(error, Some(value_error("abc", BsonType::Int32)));
    let expected = with(doc0(), "name", json!("abc"));
    assert_eq!(changed, changes(&[(0, &expected)]));

    // Hai lỗi khác kiểu: trả lỗi của ô đứng trước.
    let targets = cells(&[(1, "extra"), (0, "qty")]);
    assert_eq!(
        docs.apply(&targets, Some("abc")),
        (
            DocChanges::new(),
            Some(value_error("abc", BsonType::Boolean))
        )
    );
}

#[test]
fn u9_b2_read_only_and_deleted_rows_never_change() {
    let docs = view(&[doc0()]);
    assert_eq!(
        docs.apply(&cells(&[(0, "name")]), Some("x")),
        (DocChanges::new(), None)
    );
    assert_eq!(
        docs.remove_fields(&cells(&[(0, "name")])),
        DocChanges::new()
    );

    let docs = MongoDocs::new(rows_of(&[doc0()]), Some(grid_edit(&[], &[], &[0])));
    assert_eq!(
        docs.apply(&cells(&[(0, "name")]), Some("x")).0,
        DocChanges::new()
    );
    assert_eq!(
        docs.remove_fields(&cells(&[(0, "name")])),
        DocChanges::new()
    );
}

#[test]
fn u9_b2_can_add_field() {
    let mut rows = rows_of(&[nested(), nested()]);
    rows.push(Some("bad".to_string()));
    let docs = MongoDocs::new(rows, Some(grid_edit(&[], &[], &[1])));
    let cases = [
        (0, "", true),
        (0, "a.b", true),
        (0, "arr", false),
        (0, "s", false),
        (0, "zzz", false),
        (0, "_id", false),
        (1, "", false),
        (2, "", false),
    ];
    for (row, at, expected) in cases {
        assert_eq!(docs.can_add_field(row, &path(at)), expected, "{row} {at}");
    }
    assert!(!view(&[nested()]).can_add_field(0, &Path::new()));

    let edit = grid_edit(&[Some(r#"{"_id":{"x":1}}"#)], &[], &[]);
    let docs = MongoDocs::new(rows_of(&[nested()]), Some(edit));
    assert!(docs.can_add_field(0, &path("_id")));
}

#[test]
fn u9_b2_add_field_rejects_bad_names_and_values() {
    let docs = editable(&[doc0()]);
    let exists = MongoEditError::Exists {
        name: "name".to_string(),
    };
    let cases = [
        ("", BsonType::String, "x", MongoEditError::Name),
        ("  ", BsonType::String, "x", MongoEditError::Name),
        ("$x", BsonType::String, "x", MongoEditError::Name),
        ("name", BsonType::String, "x", exists),
        (
            "f",
            BsonType::Int32,
            "abc",
            value_error("abc", BsonType::Int32),
        ),
    ];
    for (name, kind, text, expected) in cases {
        let got = docs.add_field(0, &Path::new(), name, kind, text);
        assert_eq!(got, Err(expected), "{name:?}");
    }
}

#[test]
fn u9_b2_add_field_appends_at_the_end_of_the_document() {
    let docs = editable(&[doc0()]);
    let cases = [
        (BsonType::String, "hello", json!("hello")),
        (BsonType::Int32, "7", int(7)),
        (BsonType::Null, "ignored", Value::Null),
        (BsonType::Document, "ignored", json!({})),
        (BsonType::Array, "ignored", json!([])),
    ];
    for (kind, text, value) in cases {
        let got = docs.add_field(0, &Path::new(), "rating", kind, text);
        let expected = with(doc0(), "rating", value);
        assert_eq!(got, Ok(changes(&[(0, &expected)])), "{kind:?}");
    }

    let docs = editable(&[nested()]);
    let got = docs.add_field(0, &path("a"), "x.y", BsonType::Boolean, "true");
    let expected = with(nested(), "a", json!({ "b": { "c": 1 }, "x.y": true }));
    assert_eq!(got, Ok(changes(&[(0, &expected)])));
}

#[test]
fn u9_b2_add_field_does_nothing_where_it_cannot_be_added() {
    let docs = editable(&[doc0()]);
    for at in ["tags", "_id"] {
        let got = docs.add_field(0, &path(at), "x", BsonType::String, "v");
        assert_eq!(got, Ok(DocChanges::new()), "{at}");
    }
}

#[test]
fn u9_b2_removing_an_added_field_sends_the_original_string() {
    let original = r#"{ "a" : 1 }"#;
    let edit = grid_edit(&[], &[(0, Some(r#"{"a":1,"rating":7}"#))], &[]);
    let docs = MongoDocs::new(vec![Some(original.to_string())], Some(edit));
    assert_eq!(
        docs.remove_fields(&cells(&[(0, "rating")])),
        DocChanges::from([(0, Some(original.to_string()))])
    );
}

#[test]
fn u9_b2_can_remove_field() {
    let mut rows = rows_of(&[nested(), nested()]);
    rows.push(Some("bad".to_string()));
    let docs = MongoDocs::new(rows, Some(grid_edit(&[], &[], &[1])));
    let cases = [
        (0, "s", true),
        (0, "a.b.c", true),
        (0, "_id", false),
        (0, "arr.0", false),
        (0, "zzz", false),
        (0, "", false),
        (1, "s", false),
        (2, "s", false),
    ];
    for (row, at, expected) in cases {
        assert_eq!(
            docs.can_remove_field(row, &path(at)),
            expected,
            "{row} {at}"
        );
    }
    assert!(!view(&[nested()]).can_remove_field(0, &path("s")));
}

#[test]
fn u9_b2_remove_fields_gives_one_change_per_row() {
    let docs = editable(&[nested(), nested()]);
    let targets = cells(&[(0, "s"), (0, "_id"), (0, "a"), (0, "a.b"), (1, "nope")]);
    let expected = json!({ "_id": oid(5), "arr": [1] });
    assert_eq!(docs.remove_fields(&targets), changes(&[(0, &expected)]));

    let both = docs.remove_fields(&cells(&[(0, "s"), (1, "arr"), (1, "arr.0")]));
    let first = json!({ "_id": oid(5), "a": { "b": { "c": 1 } }, "arr": [1] });
    let second = json!({ "_id": oid(5), "a": { "b": { "c": 1 } }, "s": "s" });
    assert_eq!(both, changes(&[(0, &first), (1, &second)]));
}

// U9 b3: tree_rows

fn node(id: &str, row: usize, at: &str, depth: usize, has_value: bool) -> TreeRow {
    TreeRow::Node {
        id: id.to_string(),
        row,
        path: path(at),
        depth,
        has_value,
    }
}

fn add(id: &str, row: usize, at: &str, depth: usize) -> TreeRow {
    TreeRow::Add {
        id: id.to_string(),
        row,
        path: path(at),
        depth,
    }
}

/// `has_value` của node gốc không được plan quy định.
fn assert_root(row_item: &TreeRow, id: &str, row: usize) {
    match row_item {
        TreeRow::Node {
            id: got_id,
            row: got_row,
            path,
            depth,
            ..
        } => {
            assert_eq!((got_id.as_str(), *got_row, *depth), (id, row, 0));
            assert!(path.is_empty(), "{path:?}");
        }
        other => panic!("không phải node gốc: {other:?}"),
    }
}

fn id_of(item: &TreeRow) -> &str {
    match item {
        TreeRow::Node { id, .. } | TreeRow::Add { id, .. } => id,
    }
}

fn ids(rows: &[TreeRow]) -> Vec<&str> {
    rows.iter().map(id_of).collect()
}

fn closed() -> Expansion {
    expansion(false, &[])
}

fn tree_doc() -> Value {
    json!({ "_id": oid(0), "sub": { "k": "v" }, "tags": [], "n": null, "e": {} })
}

#[test]
fn u9_b3_closed_documents_are_one_row_each() {
    let docs = editable(&[tree_doc(), tree_doc()]);
    let rows = tree_rows(&docs, &closed());
    assert_eq!(rows.len(), 2);
    assert_root(&rows[0], "L0|[]", 0);
    assert_root(&rows[1], "L1|[]", 1);
    assert_eq!(tree_rows(&editable(&[]), &closed()), Vec::new());
}

#[test]
fn u9_b3_open_document_read_only_has_no_add_row() {
    let docs = view(&[tree_doc()]);
    let rows = tree_rows(&docs, &expansion(false, &["L0|[]"]));
    assert_eq!(rows.len(), 6);
    assert_root(&rows[0], "L0|[]", 0);
    assert_eq!(
        rows[1..],
        [
            node(r#"L0|["_id"]"#, 0, "_id", 1, true),
            node(r#"L0|["sub"]"#, 0, "sub", 1, true),
            node(r#"L0|["tags"]"#, 0, "tags", 1, true),
            node(r#"L0|["n"]"#, 0, "n", 1, true),
            node(r#"L0|["e"]"#, 0, "e", 1, true),
        ]
    );
}

#[test]
fn u9_b3_nested_open_puts_add_rows_after_the_children_of_each_document() {
    let docs = editable(&[tree_doc()]);
    let open = expansion(
        false,
        &["L0|[]", r#"L0|["sub"]"#, r#"L0|["tags"]"#, r#"L0|["e"]"#],
    );
    let rows = tree_rows(&docs, &open);
    assert_root(&rows[0], "L0|[]", 0);
    assert_eq!(
        rows[1..],
        [
            node(r#"L0|["_id"]"#, 0, "_id", 1, true),
            node(r#"L0|["sub"]"#, 0, "sub", 1, true),
            node(r#"L0|["sub","k"]"#, 0, "sub.k", 2, true),
            add(r#"L0|+["sub"]"#, 0, "sub", 2),
            // Mảng rỗng: không có con, không có dòng thêm.
            node(r#"L0|["tags"]"#, 0, "tags", 1, true),
            node(r#"L0|["n"]"#, 0, "n", 1, true),
            node(r#"L0|["e"]"#, 0, "e", 1, true),
            add(r#"L0|+["e"]"#, 0, "e", 2),
            add("L0|+[]", 0, "", 1),
        ]
    );
}

#[test]
fn u9_b3_array_items_are_listed_by_index() {
    let docs = editable(&[json!({ "l": [1, { "x": 1 }] })]);
    let open = expansion(false, &["L0|[]", r#"L0|["l"]"#]);
    let rows = tree_rows(&docs, &open);
    // root, l, l.0, l.1, "+" của root; mảng không có "+".
    assert_eq!(rows.len(), 5);
    let paths: Vec<Path> = rows[2..4]
        .iter()
        .map(|item| match item {
            TreeRow::Node { path, depth: 2, .. } => path.clone(),
            other => panic!("không phải phần tử mảng: {other:?}"),
        })
        .collect();
    assert_eq!(paths, [path("l.0"), path("l.1")]);
    let unique: HashSet<&str> = ids(&rows).into_iter().collect();
    assert_eq!(unique.len(), rows.len());

    let mut deeper = expansion(false, &["L0|[]", r#"L0|["l"]"#]);
    deeper.toggle(id_of(&rows[3]));
    assert_eq!(tree_rows(&docs, &deeper).len(), 7);
}

#[test]
fn u9_b3_expand_all_and_close_one_node() {
    let docs = editable(&[json!({ "s": { "k": 1 } }), json!({ "s": { "k": 1 } })]);
    let all = tree_rows(&docs, &expansion(true, &[]));
    // Mỗi document: gốc, s, s.k, "+" của s, "+" của gốc.
    assert_eq!(all.len(), 10);

    let rows = tree_rows(&docs, &expansion(true, &["L0|[]"]));
    assert_eq!(rows.len(), 6);
    assert_root(&rows[0], "L0|[]", 0);
    assert_root(&rows[1], "L1|[]", 1);

    let rows = tree_rows(&docs, &expansion(true, &[r#"L0|["s"]"#]));
    assert_eq!(rows.len(), 8);
    assert_eq!(ids(&rows)[..3], ["L0|[]", r#"L0|["s"]"#, "L0|+[]"]);
}

#[test]
fn u9_b3_broken_null_and_scalar_documents_are_one_row_even_when_open() {
    let rows = vec![Some("not json".to_string()), None, Some("5".to_string())];
    let docs = MongoDocs::new(rows, Some(no_edit()));
    let got = tree_rows(&docs, &expansion(true, &[]));
    assert_eq!(ids(&got), ["L0|[]", "L1|[]", "L2|[]"]);
}

#[test]
fn u9_b3_new_rows_come_first_and_keep_their_key_when_another_is_added() {
    let rows = [json!({ "a": 1 })];
    let one = MongoDocs::new(
        rows_of(&rows),
        Some(grid_edit(&[Some(r#"{"a":2}"#)], &[], &[])),
    );
    let got = tree_rows(&one, &closed());
    assert_eq!(ids(&got), ["N0|[]", "L0|[]"]);

    // Hàng mới nhất đứng đầu; hàng cũ giữ khoá N0.
    let two = MongoDocs::new(
        rows_of(&rows),
        Some(grid_edit(&[None, Some(r#"{"a":2}"#)], &[], &[])),
    );
    let got = tree_rows(&two, &closed());
    assert_eq!(ids(&got), ["N1|[]", "N0|[]", "L0|[]"]);
    assert_root(&got[2], "L0|[]", 2);
}

#[test]
fn u9_b3_new_document_shows_missing_column_fields() {
    let loaded = [json!({ "a": 1, "s": { "k": "v", "j": "w" } })];
    let edit = grid_edit(&[Some(r#"{"s":{}}"#)], &[], &[]);
    let docs = MongoDocs::new(rows_of(&loaded), Some(edit));
    let rows = tree_rows(&docs, &expansion(false, &["N0|[]", r#"N0|["s"]"#]));
    assert_root(&rows[0], "N0|[]", 0);
    assert_eq!(
        rows[1..rows.len() - 1],
        [
            node(r#"N0|["s"]"#, 0, "s", 1, true),
            node(r#"N0|["s","k"]"#, 0, "s.k", 2, false),
            node(r#"N0|["s","j"]"#, 0, "s.j", 2, false),
            add(r#"N0|+["s"]"#, 0, "s", 2),
            node(r#"N0|["a"]"#, 0, "a", 1, false),
            add("N0|+[]", 0, "", 1),
        ]
    );
    assert_root(rows.last().expect("hàng đã tải"), "L0|[]", 1);

    // Document đã tải không hiện field thiếu.
    let docs = editable(&[json!({ "a": 1 }), json!({})]);
    let rows = tree_rows(&docs, &expansion(false, &["L1|[]"]));
    assert_eq!(ids(&rows), ["L0|[]", "L1|[]", "L1|+[]"]);
}

#[test]
fn u9_b3_no_add_row_for_deleted_rows_and_loaded_id() {
    let doc = json!({ "_id": { "x": 1 }, "s": {} });
    let open = expansion(true, &[]);

    let docs = editable(std::slice::from_ref(&doc));
    let got = tree_rows(&docs, &open);
    assert_eq!(
        ids(&got),
        [
            "L0|[]",
            r#"L0|["_id"]"#,
            r#"L0|["_id","x"]"#,
            r#"L0|["s"]"#,
            r#"L0|+["s"]"#,
            "L0|+[]",
        ]
    );

    let docs = MongoDocs::new(rows_of(&[doc]), Some(grid_edit(&[], &[], &[0])));
    let got = tree_rows(&docs, &open);
    assert!(
        got.iter().all(|item| matches!(item, TreeRow::Node { .. })),
        "{got:?}"
    );
}

// PERF-U9-01

#[test]
fn u9_b3_perf_u9_01_closed_documents_are_not_read() {
    const DOCS: usize = 10_000;
    let doc: Value = Value::Object(
        (0..200)
            .map(|i| (format!("field{i}"), json!({ "k": "v" })))
            .collect(),
    );
    let docs = MongoDocs::new(vec![Some(doc.to_string()); DOCS], Some(no_edit()));
    let state = closed();

    let before = ALLOCS.with(Cell::get);
    let rows = tree_rows(&docs, &state);
    let allocations = ALLOCS.with(Cell::get) - before;

    assert_eq!(rows.len(), DOCS);
    // Mỗi dòng vài lần cấp phát cho khoá và id; đọc 200 field mỗi document sẽ vượt hàng triệu.
    assert!(allocations < 10 * DOCS, "{allocations} lần cấp phát");

    let open = expansion(false, &["L5000|[]"]);
    let before = ALLOCS.with(Cell::get);
    let rows = tree_rows(&docs, &open);
    let allocations = ALLOCS.with(Cell::get) - before;

    assert_eq!(rows.len(), DOCS + 201);
    // Chỉ document đang mở được đọc (200 field, mỗi field một object).
    assert!(
        allocations < 20 * DOCS,
        "{allocations} lần cấp phát khi mở một document"
    );
}

// Icon mới của U9

#[test]
fn u9_assets_have_every_icon_of_the_mongo_view() {
    let names = [
        "ban",
        "check",
        "chevron-down",
        "chevron-right",
        "circle-minus",
        "clipboard-list",
        "copy",
        "ellipsis",
        "fold-vertical",
        "plus",
        "rotate-ccw",
        "trash-2",
        "unfold-vertical",
        "x",
    ];
    let missing: Vec<&str> = names
        .into_iter()
        .filter(|name| !matches!(AppAssets.load(&format!("icons/{name}.svg")), Ok(Some(_))))
        .collect();
    assert_eq!(missing, Vec::<&str>::new());
}

// Bổ sung sau code: bộ đệm parse và ô Date

/// `read` trả `Borrowed` khi hàng còn trong bộ đệm, `Owned` khi phải parse lại.
fn is_cached(docs: &MongoDocs, row: usize) -> bool {
    matches!(docs.read(row), Some(Cow::Borrowed(_)))
}

#[test]
fn u9_b2_keep_parsed_drops_only_rows_outside_the_range() {
    let rows: Vec<Value> = (0..5).map(|n| json!({ "n": n })).collect();
    let mut docs = view(&rows);
    for row in 0..5 {
        assert!(!is_cached(&docs, row), "read không được giữ hàng {row}");
        assert!(!is_cached(&docs, row), "read không được giữ hàng {row}");
    }
    for row in 0..4 {
        docs.doc(row);
    }

    docs.keep_parsed(1..3);
    let cached: Vec<bool> = (0..5).map(|row| is_cached(&docs, row)).collect();
    assert_eq!(cached, [false, true, true, false, false]);
    for (row, doc) in rows.iter().enumerate() {
        assert_eq!(docs.read(row).as_deref(), Some(doc), "hàng {row}");
    }

    // Hàng đọc lại sau khi bỏ vẫn được bỏ ở lần sau.
    docs.doc(0);
    assert!(is_cached(&docs, 0));
    docs.keep_parsed(2..3);
    let cached: Vec<bool> = (0..5).map(|row| is_cached(&docs, row)).collect();
    assert_eq!(cached, [false, false, true, false, false]);
}

#[test]
fn u9_b2_keep_parsed_keeps_edits_and_the_original_string() {
    let original = r#"{ "a" : "x" }"#;
    let edit = grid_edit(&[Some(r#"{"a":"n"}"#)], &[(0, Some(r#"{"a":"z"}"#))], &[]);
    let rows = vec![Some(original.to_string()), Some(r#"{"a":"y"}"#.to_string())];
    let mut docs = MongoDocs::new(rows, Some(edit));
    for row in 0..3 {
        docs.doc(row);
    }
    assert_eq!(docs.original(1), Some(&json!({ "a": "x" })));

    docs.keep_parsed(0..0);

    assert_eq!(docs.doc(0), Some(&json!({ "a": "n" })));
    assert_eq!(docs.doc(1), Some(&json!({ "a": "z" })));
    assert_eq!(docs.doc(2), Some(&json!({ "a": "y" })));
    assert_eq!(docs.original(1), Some(&json!({ "a": "x" })));
    assert_eq!(docs.original(2), Some(&json!({ "a": "y" })));
    assert_eq!(docs.state(1), DocState::Edited);
    let (changed, error) = docs.apply(&cells(&[(1, "a")]), Some("x"));
    assert_eq!(error, None);
    assert_eq!(changed, DocChanges::from([(1, Some(original.to_string()))]));
}

fn date_value(ms: &str) -> Value {
    json!({ "$date": { "$numberLong": ms } })
}

#[test]
fn u9_b2_apply_on_a_date_cell() {
    let doc = json!({ "d": date_value("0"), "s": "k" });
    let docs = editable(std::slice::from_ref(&doc));
    let cell = cells(&[(0, "d")]);

    // Cùng thời điểm, viết kiểu khác: không có thay đổi.
    for same in [
        "1970-01-01T00:00:00.000Z",
        "1970-01-01T00:00:00Z",
        "1970-01-01T07:00:00+07:00",
        "1970-01-01",
    ] {
        assert_eq!(
            docs.apply(&cell, Some(same)),
            (DocChanges::new(), None),
            "{same}"
        );
    }

    let next = with(doc.clone(), "d", date_value("1000"));
    assert_eq!(
        docs.apply(&cell, Some("1970-01-01T00:00:01Z")),
        (changes(&[(0, &next)]), None)
    );
    assert_eq!(
        docs.apply(&cell, Some("01/01/1970")),
        (
            DocChanges::new(),
            Some(value_error("01/01/1970", BsonType::Date))
        )
    );
}

#[test]
fn u9_b1_parse_input_date_forms() {
    const Y2020: i64 = 1_577_836_800_000;
    let accepted = [
        ("2020-01-01T00:00:00", Y2020),
        ("2020-01-01 00:00:00", Y2020),
        ("2020-01-01t00:00:00z", Y2020),
        ("2020-01-01T00:01Z", Y2020 + 60_000),
        ("2020-01-01T00:00:00.5Z", Y2020 + 500),
        ("2020-01-01T00:00:00.1239Z", Y2020 + 123),
        ("2020-01-01T00:00:00-05:30", Y2020 + 19_800_000),
        ("2000-02-29", 951_782_400_000),
    ];
    for (text, ms) in accepted {
        assert_eq!(
            parse_input(text, BsonType::Date),
            Some(date_value(&ms.to_string())),
            "{text:?}"
        );
    }
    let rejected = [
        "",
        "2023-02-29",
        "1900-02-29",
        "2024-02-30",
        "2024-04-31",
        "2024-13-01",
        "2024-00-10",
        "2024-01-00",
        "2024-1-01",
        "2020-01-01-01",
        "2020-01-01T",
        "2020-01-01T00",
        "2020-01-01T00:60",
        "2020-01-01T00:00:60",
        "2020-01-01T25:00",
        "2020-01-01T00:00:00.",
        "2020-01-01T00:00:00.xZ",
        "2020-01-01T00:00:00:00",
        "2020-01-01T00:00:00+0700",
        "2020-01-01T00:00:00+7:00",
        "2020-01-01Z",
    ];
    for text in rejected {
        assert_eq!(parse_input(text, BsonType::Date), None, "{text:?}");
    }
}

/// Múi ngoài khoảng ISO 8601 (React: `Date.parse` cho NaN) không được đổi thầm ra thời điểm khác.
#[test]
fn u9_b1_parse_input_date_rejects_impossible_zone() {
    for text in [
        "2020-01-01T00:00:00+99:00",
        "2020-01-01T00:00:00+24:00",
        "2020-01-01T00:00:00+07:60",
        "2020-01-01T00:00:00-07:99",
    ] {
        assert_eq!(parse_input(text, BsonType::Date), None, "{text:?}");
    }
}

#[test]
fn u9_b1_date_text_in_a_cell_round_trips() {
    for ms in ["0", "951782400000", "1709164800123", "253402300799999"] {
        let value = date_value(ms);
        let text = display_value(&value, &summary_document, &summary_array).expect("chữ trong ô");
        assert_eq!(parse_input(&text, BsonType::Date), Some(value), "{text}");
    }
}

// ---------- b7: kích thước dòng của cây ----------

/// 2 theme × 3 cỡ; số thứ hai là vị trí cỡ (small, medium, large).
fn themes() -> Vec<(AppTheme, usize)> {
    let mut all = Vec::new();
    for mode in [UiMode::Light, UiMode::Dark] {
        for (at, size) in [UiSize::Small, UiSize::Medium, UiSize::Large]
            .into_iter()
            .enumerate()
        {
            let theme = AppTheme {
                mode,
                size,
                reduced_motion: false,
            };
            all.push((theme, at));
        }
    }
    all
}

fn every_state() -> impl Iterator<Item = VisualState> {
    (0u8..64).map(|bits| VisualState {
        hovered: bits & 1 != 0,
        selected: bits & 2 != 0,
        focused: bits & 4 != 0,
        disabled: bits & 8 != 0,
        loading: bits & 16 != 0,
        error: bits & 32 != 0,
    })
}

#[test]
fn u9_rg_01_select_input_style_is_the_field_input_one() {
    for (theme, at) in themes() {
        for state in every_state() {
            let got = select_input::style(state, &theme);
            let label = format!("{:?} {:?} {state:?}", theme.mode, theme.size);
            assert_eq!(got, field_input::style(false, state, &theme), "{label}");
            assert_eq!(got.height, [32.0, 36.0, 40.0][at], "{label}");
        }
    }
}

#[test]
fn u9_b7_line_style_of_the_tree() {
    // row_height (gồm viền dưới), input_height, editor_height theo cỡ; chiều cao đều chẵn.
    let by_size = [(29.0, 24.0, 22.0), (33.0, 28.0, 24.0), (37.0, 32.0, 28.0)];
    for (theme, at) in themes() {
        let (row_height, input_height, editor_height) = by_size[at];
        let expected = TreeLineStyle {
            row_height,
            border_width: 1.0,
            input_height,
            editor_height,
        };
        assert_eq!(
            line_style(&theme),
            expected,
            "{:?} {:?}",
            theme.mode,
            theme.size
        );
    }
}

#[test]
fn u9_b7_style_xs_is_the_small_select() {
    for (theme, at) in themes() {
        let height: f32 = [24.0, 28.0, 32.0][at];
        for state in every_state() {
            let got = select_input::style_xs(state, &theme);
            let label = format!("{:?} {:?} {state:?}", theme.mode, theme.size);
            assert_eq!(got.height, height, "{label}");
            assert_eq!(got.font_size, [10.0, 12.0, 14.0][at], "{label}");
            assert_eq!(got.font_size, tokens::font_sizes(theme.size).xs, "{label}");
            assert_eq!(got.padding_x, height / 3.0, "{label}");
            // Màu, bo góc, độ mờ bằng đúng `style` cùng trạng thái; viền thường đổi sang `line`.
            let base = select_input::style(state, &theme);
            let palette = tokens::palette(theme.mode);
            let border = if base.border == palette.input_border {
                palette.line
            } else {
                base.border
            };
            let expected = ComponentStyle {
                height: got.height,
                font_size: got.font_size,
                padding_x: got.padding_x,
                border,
                ..base
            };
            assert_eq!(got, expected, "{label}");
        }
    }
}

// ---------- b8: ô nhập trong dòng phải nhìn rõ ----------

#[test]
fn u9_b8_a_field_in_a_row_has_a_visible_border() {
    let idle = VisualState::default();
    let disabled = VisualState {
        disabled: true,
        ..idle
    };
    let focused = VisualState {
        focused: true,
        ..idle
    };
    let error = VisualState {
        error: true,
        ..idle
    };
    for (theme, _) in themes() {
        let p = tokens::palette(theme.mode);
        for (name, state, border) in [
            ("default", idle, p.line),
            ("disabled", disabled, p.line),
            ("focused", focused, p.accent_fill),
            ("error", error, p.danger),
        ] {
            assert_eq!(
                select_input::style_xs(state, &theme).border,
                border,
                "{name} {:?} {:?}",
                theme.mode,
                theme.size
            );
        }
    }
}

/// Độ lệch lớn nhất giữa một kênh màu của hai màu đục, thang 0–255.
fn channel_gap(a: Hsla, b: Hsla) -> f32 {
    let (a, b) = (Rgba::from(a), Rgba::from(b));
    [a.r - b.r, a.g - b.g, a.b - b.b]
        .into_iter()
        .fold(0.0, |max, d| f32::max(max, d.abs() * 255.0))
}

#[test]
fn u9_b8_a_field_in_a_row_stands_out_from_the_row() {
    for mode in [UiMode::Light, UiMode::Dark] {
        let theme = AppTheme {
            mode,
            size: UiSize::Medium,
            reduced_motion: false,
        };
        let p = tokens::palette(mode);
        let field = select_input::style_xs(VisualState::default(), &theme);
        let selected = tokens::mix(p.accent, p.surface, 0.12);
        for (name, row) in [
            ("surface", p.surface),
            ("selected", selected),
            ("new", tokens::mix(p.row_new, p.surface, 0.14)),
            ("edited", tokens::mix(p.row_edited, p.surface, 0.14)),
        ] {
            let gap = channel_gap(field.border, row);
            assert!(gap >= 75.0, "viền trên nền {name} lệch {gap} ({mode:?})");
        }
        let gap = channel_gap(field.bg, selected);
        assert!(gap >= 20.0, "nền ô trên hàng chọn lệch {gap} ({mode:?})");
    }
}

#[test]
fn u9_b7_every_control_is_centered_between_the_two_lines() {
    for (theme, at) in themes() {
        let line = line_style(&theme);
        // Đường kẻ trên là viền của hàng trước, đường kẻ dưới là viền của hàng này.
        let room = line.row_height - line.border_width;
        assert_eq!(room, [28.0, 32.0, 36.0][at], "{:?}", theme.size);
        let button = action_icon::style(
            ButtonVariant::Quiet,
            ControlSize::Xs,
            false,
            VisualState::default(),
            &theme,
        )
        .height;
        assert_eq!(button, [16.0, 18.0, 20.0][at], "{:?}", theme.size);
        let select = select_input::style_xs(VisualState::default(), &theme).height;
        assert_eq!(select, line.input_height, "{:?}", theme.size);
        // Hở mỗi phía (trên = dưới) theo cỡ small, medium, large.
        for (name, height, gap) in [
            ("input", line.input_height, [2.0, 2.0, 2.0]),
            ("editor", line.editor_height, [3.0, 4.0, 4.0]),
            ("select", select, [2.0, 2.0, 2.0]),
            ("action_icon", button, [6.0, 7.0, 8.0]),
        ] {
            assert_eq!(
                (room - height) / 2.0,
                gap[at],
                "{name} cao {height} trong {room} ({:?})",
                theme.size
            );
        }
    }
}
