use super::*;
use mongodb::bson::{Bson, Document};
use serde_json::json;

/// Số Int32 dạng Extended JSON canonical.
fn i(n: i32) -> Value {
    json!({"$numberInt": n.to_string()})
}

/// Giá trị mong đợi (Extended JSON dạng bất kỳ) đưa về dạng canonical của đúng giá trị BSON nó
/// mô tả, để so được với document mà `parse_one` trả về.
fn canon(v: Value) -> Value {
    Bson::try_from(v).unwrap().into_canonical_extjson()
}

/// Dịch `text`; phải thành công và dùng hết văn bản.
fn parsed(text: &str) -> Document {
    let (doc, used) = parse_one(text).unwrap_or_else(|e| panic!("{text}: {e:?}"));
    assert_eq!(used, text.len(), "{text}");
    doc
}

/// Document lệnh của `text` dưới dạng Extended JSON canonical.
fn ok(text: &str) -> Value {
    Bson::Document(parsed(text)).into_canonical_extjson()
}

fn err(text: &str) -> ShellError {
    parse_one(text).expect_err(text)
}

/// Dịch `db.c.insertOne({v: <arg>})` và lấy giá trị `v` (literal ở vị trí giá trị bất kỳ).
fn lit_bson(arg: &str) -> Bson {
    let doc = parsed(&format!("db.c.insertOne({{v: {arg}}})"));
    let first = doc.get_array("documents").unwrap()[0].as_document();
    first.unwrap().get("v").unwrap().clone()
}

/// Như `lit_bson`, dạng Extended JSON canonical.
fn lit(arg: &str) -> Value {
    lit_bson(arg).into_canonical_extjson()
}

/// Thứ tự khoá cấp ngoài cùng.
fn keys(v: &Value) -> Vec<&str> {
    v.as_object().unwrap().keys().map(String::as_str).collect()
}

// ---- is_call / trivia ----

#[test]
fn is_call_needs_db_then_a_dot() {
    for t in ["db.c.find()", "db .c", "db\n.c", "db/*x*/.c", "db. c"] {
        assert!(is_call(t), "{t}");
    }
    for t in [
        "db",
        "dbx.c",
        "database.c",
        "{db.c}",
        "db;.c",
        "xdb.c",
        "",
        "d",
        "Db.c",
    ] {
        assert!(!is_call(t), "{t}");
    }
}

#[test]
fn trivia_skips_whitespace_comments_and_optionally_semicolons() {
    assert_eq!(trivia("  \n\tx", false), 4);
    assert_eq!(trivia(" ; ;x", false), 1);
    assert_eq!(trivia(" ; ;x", true), 4);
    assert_eq!(trivia("// c\nx", false), 5);
    assert_eq!(trivia("/* a */ /* b */x", false), 15);
    assert_eq!(trivia("// only", false), 7);
    // `/*` không đóng: dừng tại nó.
    assert_eq!(trivia("  /* open", false), 2);
    assert_eq!(trivia("x", false), 0);
    assert_eq!(trivia("", true), 0);
    // `/` đơn lẻ không phải chú thích.
    assert_eq!(trivia("/ x", false), 0);
    assert_eq!(trivia("\u{a0}\u{3000}x", false), 5);
}

// ---- bảng dịch method ----

#[test]
fn find_defaults_and_options_in_any_chain_order() {
    assert_eq!(
        ok("db.users.find()"),
        json!({"find": "users", "filter": {}})
    );
    let v = ok("db.u.find({a: 1}, {b: 1}).sort({c: -1}).limit(10).skip(5).batchSize(2)");
    assert_eq!(
        keys(&v),
        [
            "find",
            "filter",
            "projection",
            "sort",
            "limit",
            "skip",
            "batchSize"
        ]
    );
    assert_eq!(v["filter"], json!({"a": i(1)}));
    assert_eq!(v["projection"], json!({"b": i(1)}));
    assert_eq!(v["sort"], json!({"c": i(-1)}));
    assert_eq!(v["limit"], i(10));
    assert_eq!(v["skip"], i(5));
    assert_eq!(v["batchSize"], i(2));
    // Thứ tự gõ trong chuỗi không đổi thứ tự khoá đầu ra; khoá vắng không được thêm.
    let w = ok("db.u.find().limit(1).sort({a: 1})");
    assert_eq!(keys(&w), ["find", "filter", "sort", "limit"]);
    // `.projection(d)` thay cho đối số thứ hai.
    let p = ok("db.u.find({}).projection({x: 1})");
    assert_eq!(p["projection"], json!({"x": i(1)}));
}

#[test]
fn find_limit_accepts_int64_wrappers_and_chain_is_separated_by_whitespace_and_comments() {
    let v = ok("db.u.find({})\n  .sort({a: 1}) // c\n  .limit(NumberLong(5))");
    assert_eq!(v["limit"], json!({"$numberLong": "5"}));
}

#[test]
fn find_one_aggregate_counts_distinct() {
    assert_eq!(
        ok("db.c.findOne({a: 1}, {b: 1})"),
        canon(
            json!({"find": "c", "filter": {"a": i(1)}, "projection": {"b": i(1)}, "limit": 1, "singleBatch": true})
        )
    );
    let v = ok("db.c.findOne()");
    assert_eq!(keys(&v), ["find", "filter", "limit", "singleBatch"]);
    assert_eq!(v["filter"], json!({}));

    assert_eq!(
        ok("db.c.aggregate([{$match: {a: 1}}])"),
        json!({"aggregate": "c", "pipeline": [{"$match": {"a": i(1)}}], "cursor": {}})
    );
    let v = ok("db.c.aggregate([], {allowDiskUse: true})");
    assert_eq!(
        keys(&v),
        ["aggregate", "pipeline", "cursor", "allowDiskUse"]
    );
    assert_eq!(v["aggregate"], "c");
    assert_eq!(v["pipeline"], json!([]));

    assert_eq!(
        ok("db.c.countDocuments()"),
        json!({"count": "c", "query": {}})
    );
    assert_eq!(
        ok("db.c.countDocuments({a: 1})"),
        json!({"count": "c", "query": {"a": i(1)}})
    );
    assert_eq!(ok("db.c.estimatedDocumentCount()"), json!({"count": "c"}));
    assert_eq!(
        ok("db.c.distinct('a')"),
        json!({"distinct": "c", "key": "a", "query": {}})
    );
    assert_eq!(
        ok("db.c.distinct('a', {b: 1})"),
        json!({"distinct": "c", "key": "a", "query": {"b": i(1)}})
    );
}

#[test]
fn insert_update_delete_drop() {
    assert_eq!(
        ok("db.c.insertOne({a: 1})"),
        json!({"insert": "c", "documents": [{"a": i(1)}]})
    );
    assert_eq!(
        ok("db.c.insertMany([{a: 1}, {a: 2}])"),
        json!({"insert": "c", "documents": [{"a": i(1)}, {"a": i(2)}]})
    );
    assert_eq!(
        ok("db.c.updateOne({a: 1}, {$set: {b: 2}})"),
        json!({"update": "c", "updates": [{"q": {"a": i(1)}, "u": {"$set": {"b": i(2)}}, "multi": false}]})
    );
    assert_eq!(
        ok("db.c.updateMany({}, {$inc: {n: 1}})")["updates"][0]["multi"],
        true
    );
    // Pipeline update (mảng) hợp lệ cho updateOne/updateMany.
    assert!(ok("db.c.updateOne({}, [{$set: {a: 1}}])")["updates"][0]["u"].is_array());
    let v = ok(
        "db.c.updateOne({a: 1}, {$set: {b: 1}}, {upsert: true, hint: {a: 1}, arrayFilters: [], collation: {locale: 'en'}})",
    );
    let spec = &v["updates"][0];
    // B3: thứ tự khoá tuỳ chọn theo thứ tự người dùng gõ.
    assert_eq!(
        keys(spec),
        [
            "q",
            "u",
            "multi",
            "upsert",
            "hint",
            "arrayFilters",
            "collation"
        ]
    );
    assert_eq!(spec["upsert"], true);
    let r = ok("db.c.replaceOne({a: 1}, {a: 2}, {upsert: true})");
    assert_eq!(r["updates"][0]["multi"], false);
    assert_eq!(r["updates"][0]["u"], json!({"a": i(2)}));
    assert_eq!(r["updates"][0]["upsert"], true);

    assert_eq!(
        ok("db.c.deleteOne({a: 1})"),
        canon(json!({"delete": "c", "deletes": [{"q": {"a": i(1)}, "limit": 1}]}))
    );
    assert_eq!(
        ok("db.c.deleteMany({})")["deletes"][0]["limit"],
        canon(json!(0))
    );
    assert_eq!(ok("db.c.drop()"), json!({"drop": "c"}));
}

#[test]
fn collection_names_and_database_methods() {
    assert_eq!(ok("db.system.users.find()")["find"], "system.users");
    assert_eq!(ok("db.a.b.c.drop()"), json!({"drop": "a.b.c"}));
    assert_eq!(ok("db.getCollection('my coll').find()")["find"], "my coll");
    assert_eq!(
        ok("db.getCollection(\"x.y\").drop()"),
        json!({"drop": "x.y"})
    );
    assert_eq!(ok("db . users . find ( )")["find"], "users");
    assert_eq!(ok("db.runCommand({ping: 1})"), json!({"ping": i(1)}));
    // `1` của bảng dịch là Int32.
    assert_eq!(
        ok("db.getCollectionNames()"),
        canon(json!({"listCollections": 1, "nameOnly": true}))
    );
    assert_eq!(ok("db.createCollection('c')"), json!({"create": "c"}));
    let v = ok("db.createCollection('c', {capped: true, size: 100})");
    assert_eq!(keys(&v), ["create", "capped", "size"]);
    assert_eq!(v["create"], "c");
    assert_eq!(ok("db.dropDatabase()"), canon(json!({"dropDatabase": 1})));
}

// ---- literal ----

#[test]
fn object_keys_in_every_form_and_trailing_commas() {
    assert_eq!(
        lit("{a: 1, 'b': 2, \"c\": 3, $d: 4, _e: 5, f1$: 6,}"),
        json!({
            "a": i(1), "b": i(2), "c": i(3), "$d": i(4), "_e": i(5), "f1$": i(6)
        })
    );
    assert_eq!(keys(&lit("{z: 1, a: 2, m: 3}")), ["z", "a", "m"]);
    assert_eq!(lit("[1, 2,]"), json!([i(1), i(2)]));
    assert_eq!(lit("{}"), json!({}));
    assert_eq!(lit("[]"), json!([]));
    assert_eq!(lit("{ 'a b': { c : [ ] } }"), json!({"a b": {"c": []}}));
    // Khoá trùng: giá trị sau thắng.
    assert_eq!(lit("{a: 1, a: 2}"), json!({"a": i(2)}));
}

#[test]
fn comments_are_allowed_inside_literals() {
    let v = ok("db.c.find({ // line\n a: /* x */ 1, /* y */ })");
    assert_eq!(v["filter"], json!({"a": i(1)}));
}

#[test]
fn strings_and_escapes() {
    assert_eq!(lit(r#"'it\'s'"#), json!("it's"));
    assert_eq!(lit(r#""say \"hi\"""#), json!("say \"hi\""));
    assert_eq!(lit(r#"'a\\b\nc\rd\te'"#), json!("a\\b\nc\rd\te"));
    assert_eq!(lit(r#"'AAé'"#), json!("AAé"));
    assert_eq!(lit(r#"'😀'"#), json!("😀"));
    assert_eq!(lit("'日本語 😀'"), json!("日本語 😀"));
    assert_eq!(lit(r#"'a\/b'"#), json!("a/b"));
    assert_eq!(lit("''"), json!(""));
    // Nháy khác loại bên trong không cần escape.
    assert_eq!(lit(r#""it's""#), json!("it's"));
}

#[test]
fn numbers_follow_the_mongosh_rule() {
    let n = |s: &str| lit(s);
    assert_eq!(n("1"), i(1));
    assert_eq!(n("-7"), i(-7));
    assert_eq!(n("+7"), i(7));
    assert_eq!(n("7.0"), i(7));
    assert_eq!(n("1e3"), i(1000));
    assert_eq!(n("1E+3"), i(1000));
    assert_eq!(n("25e-1"), json!({"$numberDouble": "2.5"}));
    assert_eq!(n("0"), i(0));
    assert_eq!(n("-2147483648"), i(i32::MIN));
    assert_eq!(n("2147483647"), i(i32::MAX));
    assert_eq!(n("1.5"), json!({"$numberDouble": "1.5"}));
    assert_eq!(n(".5"), json!({"$numberDouble": "0.5"}));
    assert_eq!(n("3000000000"), json!({"$numberDouble": "3000000000.0"}));
    assert_eq!(n("2147483648"), json!({"$numberDouble": "2147483648.0"}));
    assert_eq!(n("-0"), json!({"$numberDouble": "-0.0"}));
    assert_eq!(n("-0.0"), json!({"$numberDouble": "-0.0"}));
    assert_eq!(n("1e21"), canon(json!({"$numberDouble": "1e21"})));
}

#[test]
fn numbers_out_of_range_or_malformed_are_errors() {
    for t in [
        "db.c.find(1e999)",
        "db.c.find(-)",
        "db.c.find(1e)",
        "db.c.find(1e+)",
        "db.c.find(.)",
        "db.c.find(+)",
    ] {
        let e = err(t);
        assert!(e.offset <= t.len(), "{t}");
    }
    assert_eq!(err("db.c.find(1e999)").reason, "number out of range");
    assert!(err("db.c.find(1e)").reason.contains("exponent"));
}

#[test]
fn bool_null_and_regex() {
    assert_eq!(lit("true"), json!(true));
    assert_eq!(lit("false"), json!(false));
    assert_eq!(lit("null"), json!(null));
    assert_eq!(
        lit("/^a.b$/i"),
        json!({"$regularExpression": {"pattern": "^a.b$", "options": "i"}})
    );
    assert_eq!(
        lit("/a/gim"),
        json!({"$regularExpression": {"pattern": "a", "options": "gim"}})
    );
    // `/` trong lớp ký tự và sau `\` không kết thúc regex.
    assert_eq!(
        lit(r"/[/]x\/y/")["$regularExpression"]["pattern"],
        r"[/]x\/y"
    );
    assert_eq!(lit("/a/")["$regularExpression"]["options"], "");
    assert_eq!(
        err("db.c.find(/abc").reason,
        "unterminated regular expression"
    );
    assert_eq!(
        err("db.c.find(/abc\n/)").reason,
        "unterminated regular expression"
    );
}

#[test]
fn constructor_functions() {
    assert_eq!(
        lit("ObjectId('507f1f77bcf86cd799439011')"),
        json!({"$oid": "507f1f77bcf86cd799439011"})
    );
    let generated = lit("ObjectId()");
    assert_eq!(generated["$oid"].as_str().unwrap().len(), 24);

    assert_eq!(
        lit("ISODate('2024-01-02T03:04:05.678Z')"),
        json!({"$date": {"$numberLong": "1704164645678"}})
    );
    assert_eq!(
        lit("new Date('2024-01-02T03:04:05.678Z')"),
        json!({"$date": {"$numberLong": "1704164645678"}})
    );
    assert_eq!(
        lit("ISODate('2024-01-02')"),
        json!({"$date": {"$numberLong": "1704153600000"}})
    );
    assert_eq!(
        lit("ISODate('2024-01-02T03:04:05+07:00')"),
        json!({"$date": {"$numberLong": "1704139445000"}})
    );
    let now = lit("new Date()");
    assert!(
        now["$date"]["$numberLong"]
            .as_str()
            .unwrap()
            .parse::<i64>()
            .unwrap()
            > 1_700_000_000_000
    );
    assert!(lit("ISODate()")["$date"].is_object());

    assert_eq!(lit("NumberLong(5)"), json!({"$numberLong": "5"}));
    assert_eq!(
        lit("NumberLong('-9223372036854775808')"),
        json!({"$numberLong": "-9223372036854775808"})
    );
    assert_eq!(
        lit("Long(3000000000)"),
        json!({"$numberLong": "3000000000"})
    );
    assert_eq!(lit("NumberInt(5)"), i(5));
    assert_eq!(lit("Int32('-5')"), i(-5));
    assert_eq!(
        lit("NumberDecimal('1.50')"),
        json!({"$numberDecimal": "1.50"})
    );
    assert_eq!(lit("Decimal128('2')"), json!({"$numberDecimal": "2"}));
    assert_eq!(
        lit("UUID('123e4567-e89b-12d3-a456-426614174000')"),
        canon(json!({"$uuid": "123e4567-e89b-12d3-a456-426614174000"}))
    );
    assert_eq!(lit("Double(2)"), json!({"$numberDouble": "2.0"}));
    assert_eq!(lit("Double('1.5')"), json!({"$numberDouble": "1.5"}));
}

#[test]
fn constructor_argument_errors_point_at_the_open_paren() {
    for (text, name) in [
        ("db.c.find({a: NumberLong('x')})", "NumberLong"),
        ("db.c.find({a: NumberLong(1.5)})", "NumberLong"),
        ("db.c.find({a: NumberLong()})", "NumberLong"),
        ("db.c.find({a: NumberLong(1, 2)})", "NumberLong"),
        ("db.c.find({a: NumberInt(3000000000)})", "NumberInt"),
        ("db.c.find({a: ObjectId(5)})", "ObjectId"),
        ("db.c.find({a: ObjectId('a', 'b')})", "ObjectId"),
        ("db.c.find({a: ISODate('nope')})", "ISODate"),
        ("db.c.find({a: ISODate(1)})", "ISODate"),
        ("db.c.find({a: NumberDecimal(1)})", "NumberDecimal"),
        ("db.c.find({a: UUID()})", "UUID"),
        ("db.c.find({a: Double('x')})", "Double"),
        ("db.c.find({a: Double()})", "Double"),
    ] {
        let e = err(text);
        assert!(
            e.reason.starts_with(&format!("{name}: ")),
            "{text}: {}",
            e.reason
        );
        assert_eq!(text.as_bytes()[e.offset], b'(', "{text}");
    }
}

#[test]
fn unknown_function_and_bare_identifier_are_errors() {
    let t = "db.c.find({a: Foo(1)})";
    let e = err(t);
    assert_eq!(e.reason, "unsupported function Foo");
    assert_eq!(&t[e.offset..e.offset + 3], "Foo");
    let t = "db.c.find({a: foo})";
    let e = err(t);
    assert_eq!(e.reason, "unexpected identifier foo");
    assert_eq!(&t[e.offset..e.offset + 3], "foo");
    assert!(
        err("db.c.find({a: new})")
            .reason
            .contains("constructor name")
    );
    assert!(
        err("db.c.find({a: new Date})")
            .reason
            .contains("expected '(' after new Date")
    );
}

#[test]
fn extended_json_written_by_hand_is_kept() {
    assert_eq!(
        lit(r#"{"$oid": "507f1f77bcf86cd799439011"}"#),
        json!({"$oid": "507f1f77bcf86cd799439011"})
    );
    assert_eq!(lit("{$numberLong: '5'}"), json!({"$numberLong": "5"}));
    assert_eq!(
        lit(r#"{"$date": "2024-01-02T03:04:05Z"}"#),
        canon(json!({"$date": "2024-01-02T03:04:05Z"}))
    );
    // Số trơn trong document dán từ chế độ JSON theo luật mongosh (Int64 lớn thành Double).
    assert_eq!(
        lit("{n: 5000000000}"),
        json!({"n": {"$numberDouble": "5000000000.0"}})
    );
}

// ---- kết thúc lệnh ----

#[test]
fn parse_one_stops_after_the_last_paren_and_leaves_the_rest() {
    let text = "db.c.find({a: 1}).limit(1) db.c.drop()";
    let (_, used) = parse_one(text).unwrap();
    assert_eq!(&text[used..], " db.c.drop()");
    let text = "db.c.drop();{\"ping\": 1}";
    let (_, used) = parse_one(text).unwrap();
    assert_eq!(&text[used..], ";{\"ping\": 1}");
    // Khoảng trắng/chú thích trước `.sort` thuộc chuỗi; sau `)` cuối không bị ăn.
    let text = "db.c.find() // end";
    let (_, used) = parse_one(text).unwrap();
    assert_eq!(&text[used..], " // end");
}

// ---- lỗi: lý do và vị trí ----

#[test]
fn unknown_method_reports_the_method_position_and_supported_list() {
    let t = "db.c.fooBar({})";
    let e = err(t);
    assert_eq!(&t[e.offset..e.offset + 6], "fooBar");
    assert!(
        e.reason.starts_with(
            "unsupported method fooBar; supported: find, findOne, aggregate, countDocuments, \
             estimatedDocumentCount, distinct, insertOne, insertMany, updateOne, updateMany, \
             replaceOne, deleteOne, deleteMany, drop"
        ),
        "{}",
        e.reason
    );
    // Method của database lạ: cũng báo `unsupported method`.
    assert!(
        err("db.getSiblingDB('x')")
            .reason
            .starts_with("unsupported method getSiblingDB")
    );
    // Method collection gọi trực tiếp trên `db`.
    let e = err("db.find()");
    assert_eq!(
        e.reason,
        "find needs a collection: db.<collection>.find(...)"
    );
    // Method database gọi trên collection: lạ với collection.
    assert!(
        err("db.c.runCommand({})")
            .reason
            .starts_with("unsupported method runCommand")
    );
}

#[test]
fn chain_after_non_find_and_unsupported_chain_methods() {
    let t = "db.c.insertOne({a: 1}).sort({a: 1})";
    let e = err(t);
    assert_eq!(e.reason, ".sort() is only supported after find()");
    assert_eq!(t.as_bytes()[e.offset], b'.');
    let t = "db.c.find().pretty()";
    let e = err(t);
    assert!(e.reason.starts_with("unsupported method pretty; supported after find(): sort, limit, skip, projection, batchSize"));
    assert_eq!(&t[e.offset..e.offset + 6], "pretty");
    let t = "db.c.find().limit(1).limit(2)";
    let e = err(t);
    assert_eq!(e.reason, "limit: specified twice");
    assert_eq!(&t[e.offset..e.offset + 6], ".limit");
    assert!(
        err("db.c.find().")
            .reason
            .contains("unexpected end of input")
    );
}

#[test]
fn argument_count_and_type_errors() {
    let cases = [
        (
            "db.c.find({}, {}, {})",
            "find: expected 0 to 2 arguments, got 3",
        ),
        ("db.c.find({}, 'x')", "find: argument 2 must be an object"),
        (
            "db.c.find().sort('a')",
            "sort: argument 1 must be an object",
        ),
        (
            "db.c.find().limit(1.5)",
            "limit: argument 1 must be an integer",
        ),
        (
            "db.c.find().limit('1')",
            "limit: argument 1 must be an integer",
        ),
        (
            "db.c.find().skip({})",
            "skip: argument 1 must be an integer",
        ),
        ("db.c.find().limit()", "limit: expected 1 arguments, got 0"),
        ("db.c.findOne('x')", "findOne: argument 1 must be an object"),
        (
            "db.c.aggregate({})",
            "aggregate: argument 1 must be an array",
        ),
        (
            "db.c.aggregate()",
            "aggregate: expected 1 to 2 arguments, got 0",
        ),
        (
            "db.c.countDocuments([])",
            "countDocuments: argument 1 must be an object",
        ),
        (
            "db.c.estimatedDocumentCount({})",
            "estimatedDocumentCount: expected 0 arguments, got 1",
        ),
        ("db.c.distinct(1)", "distinct: argument 1 must be a string"),
        (
            "db.c.distinct()",
            "distinct: expected 1 to 2 arguments, got 0",
        ),
        (
            "db.c.insertOne([])",
            "insertOne: argument 1 must be an object",
        ),
        ("db.c.insertOne()", "insertOne: expected 1 arguments, got 0"),
        (
            "db.c.insertMany({})",
            "insertMany: argument 1 must be an array",
        ),
        (
            "db.c.updateOne({})",
            "updateOne: expected 2 to 3 arguments, got 1",
        ),
        (
            "db.c.updateOne({}, 'x')",
            "updateOne: argument 2 must be an object or an array",
        ),
        (
            "db.c.replaceOne({}, [])",
            "replaceOne: argument 2 must be an object",
        ),
        (
            "db.c.updateMany({}, {}, 'x')",
            "updateMany: argument 3 must be an object",
        ),
        ("db.c.deleteOne()", "deleteOne: expected 1 arguments, got 0"),
        (
            "db.c.deleteMany([])",
            "deleteMany: argument 1 must be an object",
        ),
        ("db.c.drop(1)", "drop: expected 0 arguments, got 1"),
        ("db.runCommand()", "runCommand: expected 1 arguments, got 0"),
        (
            "db.runCommand([])",
            "runCommand: argument 1 must be an object",
        ),
        (
            "db.getCollectionNames(1)",
            "getCollectionNames: expected 0 arguments, got 1",
        ),
        (
            "db.createCollection(1)",
            "createCollection: argument 1 must be a string",
        ),
        (
            "db.dropDatabase(1)",
            "dropDatabase: expected 0 arguments, got 1",
        ),
    ];
    for (text, reason) in cases {
        let e = err(text);
        assert_eq!(e.reason, reason, "{text}");
        // Lỗi đối số báo tại dấu `(` của method đó.
        assert_eq!(text.as_bytes()[e.offset], b'(', "{text}");
    }
    let e = err("db.getCollection(1).find()");
    assert_eq!(e.reason, "getCollection: expected a collection name");
    assert!(
        err("db.getCollection().find()")
            .reason
            .contains("getCollection")
    );
    assert!(
        err("db.getCollection('a', 'b').find()")
            .reason
            .contains("getCollection")
    );
}

#[test]
fn argument_error_offset_is_the_paren_of_the_failing_chain_call() {
    let t = "db.c.find().limit('x')";
    let e = err(t);
    assert_eq!(e.offset, t.rfind('(').unwrap());
}

#[test]
fn syntax_errors_have_exact_offsets() {
    // Ký tự lạ trong giá trị.
    let t = "db.c.find({a: @})";
    assert_eq!(err(t).offset, t.find('@').unwrap());
    assert!(
        err(t)
            .reason
            .starts_with("unexpected '@', expected a value")
    );
    // Thiếu `)`, `}`, `]` → hết văn bản.
    for t in [
        "db.c.find(",
        "db.c.find({a: 1",
        "db.c.find([1, 2",
        "db.c.find({a: 1}",
    ] {
        let e = err(t);
        assert_eq!(e.offset, t.len(), "{t}");
        assert!(
            e.reason.starts_with("unexpected end of input"),
            "{t}: {}",
            e.reason
        );
    }
    // Chuỗi không đóng: tại dấu nháy mở.
    let t = "db.c.find({a: 'abc})";
    let e = err(t);
    assert_eq!(e.reason, "unterminated string");
    assert_eq!(e.offset, t.find('\'').unwrap());
    // Thiếu dấu phẩy.
    let t = "db.c.find({a: 1 b: 2})";
    let e = err(t);
    assert_eq!(e.offset, t.rfind('b').unwrap());
    assert!(e.reason.contains("',' or '}'"), "{}", e.reason);
    // Thiếu `:`.
    let t = "db.c.find({a 1})";
    assert_eq!(err(t).offset, t.rfind('1').unwrap());
    // Khoá không hợp lệ.
    let t = "db.c.find({1: 1})";
    assert_eq!(err(t).offset, t.find('1').unwrap());
    // Sau `db` thiếu tên.
    assert!(
        err("db..find()")
            .reason
            .contains("a collection or method name")
    );
    // Không có method (chỉ tên collection rồi hết).
    let e = err("db.c");
    assert_eq!(e.offset, 4);
    assert!(e.reason.starts_with("unexpected end of input"));
}

#[test]
fn escape_errors() {
    assert_eq!(err(r"db.c.find('\q')").reason, "invalid escape '\\q'");
    for t in [
        r"db.c.find('\u12')",
        r"db.c.find('\uZZZZ')",
        r"db.c.find('\ud83d')",
        r"db.c.find('\ud83dA')",
        r"db.c.find('\+123')",
    ] {
        let e = err(t);
        assert!(e.reason.starts_with("invalid "), "{t}: {}", e.reason);
    }
    // `\` ở cuối văn bản.
    assert!(err("db.c.find('\\").reason.contains("unterminated string"));
}

#[test]
fn multibyte_text_never_panics_and_offsets_are_char_boundaries() {
    for t in [
        "db.c.find({'日本': '語', é: 1})",
        "db.c.find({a: '😀'}).sort({'é': 1})",
        "db.c.find({a: 日})",
        "db.c.find({日: 1})",
        "db.日.find()",
        "db.c.find('日",
        "db.c.find(/日",
        "db.c.find({a: 1})日",
        "db.c.日()",
        "db.c.find().日()",
    ] {
        match parse_one(t) {
            Ok((_, used)) => assert!(t.is_char_boundary(used), "{t}"),
            Err(e) => assert!(t.is_char_boundary(e.offset), "{t}: {e:?}"),
        }
    }
    assert!(
        parse_one("db.c.find({'日本': '語', é: 1})").is_err(),
        "é không phải định danh ASCII"
    );
}

#[test]
fn recursion_depth_is_limited_without_overflowing_the_stack() {
    let deep = |n: usize| format!("db.c.insertMany({}1{})", "[".repeat(n), "]".repeat(n));
    let e = err(&deep(300));
    assert_eq!(e.reason, "recursion limit exceeded");
    assert!(parse_one(&deep(100)).is_ok());
    // Biên: find() đã dùng 0 độ sâu; 128 tầng mảng + giá trị là giới hạn.
    assert!(parse_one(&deep(127)).is_ok());
    assert_eq!(err(&deep(129)).reason, "recursion limit exceeded");
    // Object lồng cũng bị giới hạn.
    let obj = format!("db.c.insertOne({}1{})", "{a:".repeat(300), "}".repeat(300));
    assert_eq!(err(&obj).reason, "recursion limit exceeded");
    // Rất sâu không tràn stack.
    let _ = parse_one(&deep(100_000));
}

/// Đối số có thẻ Extended JSON (số, ObjectId, regex...) cũng là "object" trong biểu diễn trung
/// gian, nên `Want::Object` đang nhận nhầm chúng; plan N8 yêu cầu filter/sort không phải object
/// thì báo lỗi `<method>: <mô tả>`.
#[test]
fn scalar_wrappers_are_not_accepted_as_object_arguments() {
    for text in [
        "db.c.find(1)",
        "db.c.findOne(1)",
        "db.c.updateOne({}, 1)",
        "db.c.updateMany({}, {}, 1)",
        "db.c.find(NumberLong(1))",
        "db.c.find(ObjectId('507f1f77bcf86cd799439011'))",
        "db.c.find(/a/)",
        "db.c.find().sort(1)",
        "db.c.countDocuments(1)",
        "db.c.deleteOne(ISODate('2024-01-02'))",
    ] {
        let e = parse_one(text).expect_err(&format!("phải là lỗi kiểu đối số: {text}"));
        assert!(
            e.reason.contains("must be an object"),
            "{text}: {}",
            e.reason
        );
    }
}

// ---- sửa vòng 1 (B1-B6) ----

/// Lỗi `<reason>` tại dấu `(` (offset) cho `text`.
fn err_at_paren(text: &str, needle: &str) {
    let e = err(text);
    assert!(e.reason.contains(needle), "{text}: {}", e.reason);
    assert_eq!(text.as_bytes()[e.offset], b'(', "{text}");
}

/// B1: lệnh `update` thô hiểu document không có toán tử là thay thế (ghi đè cả document).
#[test]
fn b1_update_needs_operators_and_replace_must_not_have_them() {
    for t in [
        "db.c.updateOne({_id: 1}, {name: 'x'})",
        "db.c.updateMany({_id: 1}, {name: 'x'})",
        "db.c.updateOne({_id: 3}, {})",
        "db.c.updateMany({}, {})",
        "db.c.updateOne({}, {a: 1, $set: {b: 1}})",
    ] {
        err_at_paren(t, "requires update operators");
    }
    for t in [
        "db.c.replaceOne({_id: 2}, {$set: {z: 1}})",
        "db.c.replaceOne({_id: 2}, {$set: {z: 1}}, {upsert: true})",
    ] {
        err_at_paren(t, "must not contain update operators");
    }
    // Hợp lệ: toán tử, pipeline (mảng), replace thường và replace rỗng.
    assert!(ok("db.c.updateOne({}, {$set: {a: 1}})")["updates"][0]["u"].is_object());
    assert!(
        ok("db.c.updateMany({}, {$unset: {a: ''}, $inc: {n: 1}})")["updates"][0]["u"].is_object()
    );
    assert!(ok("db.c.updateMany({}, [{$set: {a: 1}}])")["updates"][0]["u"].is_array());
    assert_eq!(
        ok("db.c.replaceOne({_id: 2}, {a: 1})")["updates"][0]["u"],
        json!({"a": i(1)})
    );
    assert_eq!(
        ok("db.c.replaceOne({_id: 2}, {})")["updates"][0]["u"],
        json!({})
    );
    // Thứ tự lỗi cũ không đổi: đối số 3 sai kiểu vẫn báo trước luật toán tử.
    assert_eq!(
        err("db.c.updateOne({}, {a: 1}, 'x')").reason,
        "updateOne: argument 3 must be an object"
    );
}

/// B2: thiếu `(` sau tên method/chuỗi không được panic (trước đây `pos` vượt cuối hoặc vào giữa
/// ký tự UTF-8).
#[test]
fn b2_missing_open_paren_after_chain_method_is_an_error_at_that_place() {
    for (t, expected) in [
        ("db.c.find().sort", "unexpected end of input"),
        ("db.c.find().sort\ndb.c.drop()", "unexpected 'd'"),
        ("db.c.find().sort é", "unexpected"),
        ("db.c.find().limit;", "unexpected ';'"),
        ("db.c.find().limit[5)", "unexpected '['"),
        ("db.c.find().skip", "unexpected end of input"),
    ] {
        let e = err(t);
        assert!(e.reason.starts_with(expected), "{t}: {}", e.reason);
        assert!(e.reason.contains("'('"), "{t}: {}", e.reason);
        assert!(t.is_char_boundary(e.offset), "{t}");
        // Báo tại ký tự sai (hoặc cuối văn bản), không phải tại tên method.
        assert!(e.offset >= t.find(['s', 'l']).unwrap(), "{t}");
    }
    let t = "db.c.find().sort";
    assert_eq!(err(t).offset, t.len());
    let t = "db.c.find().limit;";
    assert_eq!(err(t).offset, t.find(';').unwrap());
    let t = "db.c.find().limit[5)";
    assert_eq!(err(t).offset, t.find('[').unwrap());
    // Khoảng trắng/xuống dòng giữa tên và `(` vẫn hợp lệ.
    assert_eq!(ok("db.c.find().limit\n  (3)")["limit"], i(3));
    assert_eq!(
        ok("db.c.find().sort /* c */ ({a: 1})")["sort"],
        json!({"a": i(1)})
    );
}

/// B2: mọi tiền tố và mọi lần bỏ một ký tự của văn bản mẫu (Unicode, regex, chuỗi, số, hàm) phải
/// cho `Ok`/`Err`, không panic; offset luôn ở ranh giới ký tự.
#[test]
fn b2_every_char_boundary_truncation_never_panics() {
    let samples = [
        "db.c.find({'日本': 'é😀', a: /x\\/y[/]/gi, n: -1.5e3, l: NumberLong('5'), d: ISODate('2024-01-02T03:04:05.678Z'), o: ObjectId('507f1f77bcf86cd799439011'), s: 'a\\u00e9\\n'}, {b: 1}) // 日\n  .sort({a: -1}).limit(10).skip(2).batchSize(3)",
        "db.c.updateOne({_id: 1}, {$set: {é: [1, 2.5, 'x', null, true,], t: {$timestamp: {t: 1, i: 2}}}}, {upsert: true, hint: {a: 1}}); {\"ping\": 1}",
        "db.getCollection('日 本').aggregate([{$match: {a: new Date('2024-01-02')}}], {allowDiskUse: true}).日",
        "db.c.find().sort\u{a0}é\u{3000}.limit /* 😀 */ (1);\u{2028}db.runCommand({ping: 1})",
    ];
    let mut checked = 0;
    for s in samples {
        let mut check = |t: &str| {
            // `parse_one` chỉ được gọi sau `is_call` (command.rs); bỏ qua đầu vào không qua cổng đó.
            if !is_call(t) {
                return;
            }
            match parse_one(t) {
                Ok((_, used)) => assert!(t.is_char_boundary(used) && used <= t.len(), "{t:?}"),
                Err(e) => assert!(
                    t.is_char_boundary(e.offset) && e.offset <= t.len(),
                    "{t:?}: {e:?}"
                ),
            }
            checked += 1;
        };
        for (at, _) in s.char_indices().chain([(s.len(), ' ')]) {
            check(&s[..at]);
            check(&s[at..]);
        }
        for (at, c) in s.char_indices() {
            let mut t = String::from(&s[..at]);
            t.push_str(&s[at + c.len_utf8()..]);
            check(&t);
        }
    }
    assert!(checked > 1000, "{checked}");
}

/// B3: khoá ngoài `upsert`, `arrayFilters`, `collation`, `hint` báo lỗi có tên khoá.
#[test]
fn b3_unknown_update_options_are_errors_naming_the_key() {
    for (t, key) in [
        (
            "db.c.updateOne({}, {$set: {a: 1}}, {sort: {d: -1}})",
            "sort",
        ),
        (
            "db.c.updateMany({}, {$set: {a: 1}}, {upsret: true})",
            "upsret",
        ),
        ("db.c.replaceOne({}, {a: 1}, {junk: 1})", "junk"),
        (
            "db.c.updateOne({}, {$set: {a: 1}}, {upsert: true, writeConcern: {w: 'majority'}})",
            "writeConcern",
        ),
    ] {
        let e = err(t);
        assert!(
            e.reason
                .contains(&format!("unsupported option {key}; supported: ")),
            "{t}: {}",
            e.reason
        );
        assert_eq!(t.as_bytes()[e.offset], b'(', "{t}");
    }
    // Bốn khoá hỗ trợ vào `updates[0]` đúng giá trị; không có tuỳ chọn thì không thêm khoá.
    let v = ok(
        "db.c.updateMany({}, {$set: {a: 1}}, {collation: {locale: 'en'}, arrayFilters: [{x: 1}], hint: 'h', upsert: false})",
    );
    let s = &v["updates"][0];
    assert_eq!(
        keys(s),
        [
            "q",
            "u",
            "multi",
            "collation",
            "arrayFilters",
            "hint",
            "upsert"
        ]
    );
    assert_eq!(s["multi"], true);
    assert_eq!(s["upsert"], false);
    assert_eq!(s["hint"], "h");
    assert_eq!(
        keys(&ok("db.c.updateOne({}, {$set: {a: 1}}, {})")["updates"][0]),
        ["q", "u", "multi"]
    );
}

/// Dạng canonical đủ 16 khoá Extended JSON (+ `$code` với `$scope`), dùng ở hai đường đọc.
const CANONICAL_ALL: &str = r#"{"a": {"$oid": "507f1f77bcf86cd799439011"}, "b": {"$symbol": "s"}, "c": {"$numberInt": "-7"}, "d": {"$numberLong": "9007199254740993"}, "e": {"$numberDouble": "1.5"}, "f": {"$numberDecimal": "1.50"}, "g": {"$binary": {"base64": "AQID", "subType": "00"}}, "h": {"$uuid": "123e4567-e89b-12d3-a456-426614174000"}, "i": {"$date": {"$numberLong": "1704164645678"}}, "j": {"$regularExpression": {"pattern": "^a", "options": "i"}}, "k": {"$timestamp": {"t": 1, "i": 2}}, "l": {"$minKey": 1}, "m": {"$maxKey": 1}, "n": {"$code": "x"}, "o": {"$undefined": true}, "p": {"$dbPointer": {"$ref": "c", "$id": {"$oid": "507f1f77bcf86cd799439011"}}}, "q": {"$code": "y", "$scope": {"k": 1}}}"#;

/// Giá trị BSON của `v` (mongosh) và của cùng văn bản qua `serde_json` (đường JSON).
fn both_paths(arg: &str) -> (Result<Bson, String>, Result<Bson, String>) {
    let shell = lit_bson(arg);
    let json: Value = serde_json::from_str(arg).unwrap();
    (Ok(shell), Bson::try_from(json).map_err(|e| e.to_string()))
}

/// B4: từng khoá Extended JSON viết tay cho cùng BSON ở đường mongosh và đường JSON.
#[test]
fn b4_each_extended_json_key_gives_the_same_bson_on_both_paths() {
    let doc: Value = serde_json::from_str(CANONICAL_ALL).unwrap();
    for (k, v) in doc.as_object().unwrap() {
        let arg = serde_json::to_string(v).unwrap();
        let (shell, json) = both_paths(&arg);
        assert!(json.is_ok(), "{k}: đường JSON phải nhận {arg}: {json:?}");
        assert_eq!(shell, json, "{k}: {arg}");
    }
}

/// B4: cả document canonical đủ khoá dán vào `insertOne` cho cùng `Document` với đường JSON.
#[test]
fn b4_full_canonical_document_pasted_into_insert_one_equals_the_json_path() {
    let (shell, json) = both_paths(CANONICAL_ALL);
    let Ok(Bson::Document(json)) = json else {
        panic!("đường JSON phải nhận document canonical: {json:?}");
    };
    assert_eq!(json.len(), 17);
    assert_eq!(shell.unwrap(), Bson::Document(json));
}

#[test]
fn b4_plain_numbers_inside_tags_become_json_numbers_and_other_forms_are_kept() {
    // Số trơn trong thẻ thành số JSON.
    assert_eq!(
        lit("{$timestamp: {t: 1, i: 2}}"),
        json!({"$timestamp": {"t": 1, "i": 2}})
    );
    assert_eq!(lit("{$minKey: 1}"), json!({"$minKey": 1}));
    assert_eq!(lit("{$maxKey: 1}"), json!({"$maxKey": 1}));
    assert_eq!(lit("{$date: 5}"), canon(json!({"$date": 5})));
    // `t` lớn hơn i32 (tới 2^32-1) vẫn là số JSON.
    assert_eq!(
        lit("{$timestamp: {t: 4294967295, i: 1}}"),
        json!({"$timestamp": {"t": 4294967295u64, "i": 1}})
    );
    // `$date` dạng `$numberLong` và chuỗi giữ nguyên.
    assert_eq!(
        lit("{$date: {$numberLong: '5'}}"),
        json!({"$date": {"$numberLong": "5"}})
    );
    assert_eq!(
        lit("{$date: '2024-01-02T03:04:05Z'}"),
        canon(json!({"$date": "2024-01-02T03:04:05Z"}))
    );
    // Object nhiều khoá không được đổi số trơn: `1` vẫn là `$numberInt`, nên khoá `$minKey` bị từ
    // chối (cùng lý do mà lệnh đầy đủ đã báo trước đây).
    let e = err("db.c.insertOne({v: {$minKey: 1, x: 2}})");
    assert_eq!(
        (e.offset, e.reason.as_str()),
        (0, "invalid type: map, expected u8")
    );
    // Khoá thường tên `t`/`i` ngoài `$timestamp` không bị đổi.
    assert_eq!(lit("{t: 1}"), json!({"t": i(1)}));
}

/// B5: `NumberLong` không làm tròn im lặng từ 2^53.
#[test]
fn b5_number_long_rejects_values_that_lost_precision() {
    assert_eq!(
        lit("NumberLong(9007199254740991)"),
        json!({"$numberLong": "9007199254740991"})
    );
    assert_eq!(
        lit("NumberLong(-9007199254740991)"),
        json!({"$numberLong": "-9007199254740991"})
    );
    for t in [
        "db.c.deleteOne({_id: NumberLong(9007199254740993)})",
        "db.c.deleteOne({_id: NumberLong(9007199254740992)})",
        "db.c.deleteOne({_id: NumberLong(1e18)})",
        "db.c.deleteOne({_id: Long(1e300)})",
    ] {
        let e = err(t);
        assert!(
            e.reason.starts_with("NumberLong: ") || e.reason.starts_with("Long: "),
            "{t}: {}",
            e.reason
        );
        assert!(
            e.reason.contains("quote values beyond 2^53"),
            "{t}: {}",
            e.reason
        );
        assert_eq!(t.as_bytes()[e.offset], b'(', "{t}");
    }
    // Dạng chuỗi và `{$numberLong}` giữ nguyên giá trị đến 2^63-1.
    assert_eq!(
        lit("NumberLong('9007199254740993')"),
        json!({"$numberLong": "9007199254740993"})
    );
    assert_eq!(
        lit("NumberLong('9223372036854775807')"),
        json!({"$numberLong": "9223372036854775807"})
    );
    assert_eq!(
        lit("NumberLong({$numberLong: '9007199254740993'})"),
        json!({"$numberLong": "9007199254740993"})
    );
    // Không đổi: số nguyên nhỏ, Long lớn hơn i32, NumberInt.
    assert_eq!(lit("NumberLong(-5)"), json!({"$numberLong": "-5"}));
    assert_eq!(
        lit("Long(3000000000)"),
        json!({"$numberLong": "3000000000"})
    );
    assert_eq!(lit("NumberInt(7)"), i(7));
    assert_eq!(lit("NumberInt('-7')"), i(-7));
    assert!(parse_one("db.c.find({a: NumberInt(3000000000)})").is_err());
}

/// B6: `getCollection` chỉ nhận ngay sau `db`.
#[test]
fn b6_get_collection_after_a_collection_name_is_unsupported() {
    let t = "db.x.getCollection('y').drop()";
    let e = err(t);
    assert!(
        e.reason.starts_with("unsupported method getCollection"),
        "{}",
        e.reason
    );
    assert_eq!(&t[e.offset..e.offset + 13], "getCollection");
    assert!(
        err("db.a.b.getCollection('y').find()")
            .reason
            .starts_with("unsupported method getCollection")
    );
    // Dạng hợp lệ không đổi.
    assert_eq!(ok("db.getCollection('y').drop()"), json!({"drop": "y"}));
}

// ---- N2: `parse_one` dựng thẳng `Bson` ----

#[test]
fn n2_numbers_functions_and_hand_written_tags_are_built_as_bson_values() {
    assert_eq!(lit_bson("1"), Bson::Int32(1));
    assert_eq!(lit_bson("-2147483648"), Bson::Int32(i32::MIN));
    assert_eq!(lit_bson("2147483648"), Bson::Double(2147483648.0));
    let Bson::Double(zero) = lit_bson("-0") else {
        panic!("-0 phải là Double");
    };
    assert!(zero == 0.0 && zero.is_sign_negative());
    assert_eq!(lit_bson("NumberLong(5)"), Bson::Int64(5));
    assert_eq!(lit_bson("{$numberLong: '5'}"), Bson::Int64(5));
    assert_eq!(lit_bson("{a: {$numberInt: '2'}}"), {
        let mut d = Document::new();
        d.insert("a", 2);
        Bson::Document(d)
    });
    assert!(matches!(
        lit_bson("{$oid: '507f1f77bcf86cd799439011'}"),
        Bson::ObjectId(_)
    ));
    assert!(matches!(
        lit_bson("ObjectId('507f1f77bcf86cd799439011')"),
        Bson::ObjectId(_)
    ));
}

/// Giá trị thẻ sai do hàm hoặc gõ tay: `parse_one` báo lỗi của `bson` tại offset 0 (đầu lệnh).
#[test]
fn n2_a_bad_tag_value_is_reported_by_parse_one_at_the_command_start() {
    for (arg, tag) in [
        ("{$oid: 'zz'}", json!({"$oid": "zz"})),
        ("ObjectId('zz')", json!({"$oid": "zz"})),
        ("NumberDecimal('abc')", json!({"$numberDecimal": "abc"})),
        ("UUID('x')", json!({"$uuid": "x"})),
    ] {
        let reason = Bson::try_from(tag).unwrap_err().to_string();
        let e = err(&format!("db.c.find({{a: {arg}}})"));
        assert_eq!((e.offset, e.reason), (0, reason), "{arg}");
    }
}

/// Hai lỗi trong một lệnh: lỗi cú pháp và lỗi đối số báo trước, thẻ sai chỉ báo khi chỉ còn nó.
#[test]
fn n2_a_syntax_error_is_reported_before_a_bad_tag() {
    // (lệnh có thêm thẻ sai, cùng lệnh không có thẻ sai, ký tự tại chỗ lỗi)
    for (text, without_tag, at) in [
        (
            "db.c.find({a: {$oid: 'zz'}}, @)",
            "db.c.find({a: 1}, @)",
            "@",
        ),
        (
            "db.c.find({a: ObjectId('zz')}).limit(1.5)",
            "db.c.find({a: 1}).limit(1.5)",
            "(1.5)",
        ),
        (
            "db.c.find({a: @}, {b: {$oid: 'zz'}})",
            "db.c.find({a: @}, {b: 1})",
            "@",
        ),
    ] {
        let e = err(text);
        assert_eq!(e.offset, text.find(at).unwrap(), "{text}");
        assert_eq!(e.reason, err(without_tag).reason, "{text}");
    }
}

/// Golden so theo Extended JSON nên không phân biệt được khoá thường `$date`/`$oid` trong `$scope`
/// với giá trị đã đổi kiểu: kiểm đúng kiểu BSON.
#[test]
fn n2_a_tag_shaped_scope_keeps_its_plain_keys() {
    for (scope, key, value) in [
        ("{$oid: 'zz'}", "$oid", Bson::String("zz".into())),
        ("{$date: 5}", "$date", Bson::Int32(5)),
    ] {
        let arg = format!("{{$code: 'y', $scope: {scope}}}");
        let Bson::JavaScriptCodeWithScope(code) = lit_bson(&arg) else {
            panic!("{arg} phải là code có scope");
        };
        let mut expected = Document::new();
        expected.insert(key, value);
        assert_eq!((code.code.as_str(), code.scope), ("y", expected), "{arg}");
    }
}

#[test]
fn n2_argument_kinds_follow_the_bson_type() {
    for arg in [
        "{$minKey: 1}",
        "{$numberInt: '1'}",
        "{$uuid: '123e4567-e89b-12d3-a456-426614174000'}",
        "{$date: 5}",
    ] {
        let e = err(&format!("db.c.find({arg})"));
        assert_eq!(e.reason, "find: argument 1 must be an object", "{arg}");
    }
    assert_eq!(
        parsed("db.c.find().limit({$numberInt: '5'})").get("limit"),
        Some(&Bson::Int32(5))
    );
    assert_eq!(
        parsed("db.c.find().skip(NumberLong(5))").get("skip"),
        Some(&Bson::Int64(5))
    );
}

#[test]
fn multibyte_names_that_are_not_identifiers_are_errors_at_that_place() {
    // `ident` chỉ nhận ASCII, nhưng câu lỗi phải nêu cả tên như đã gõ (N3 bước 2).
    let t = "db.c.find({a: Hàm(1)})";
    let e = err(t);
    assert_eq!(e.reason, "unexpected identifier Hàm");
    assert_eq!(e.offset, t.find("Hàm").unwrap());
    let t = "db.c.find({a: new Ngày()})";
    let e = err(t);
    assert_eq!(e.reason, "expected '(' after new Ngày");
    assert_eq!(e.offset, t.find("Ngày").unwrap());
}

// ---- N3: báo lỗi rõ thay vì bỏ qua im lặng ----

const SCOPE_ERR: &str = "$scope must be an object";

/// N3 bước 1: `$code` kèm `$scope` không phải object bị từ chối ở offset 0, mọi độ sâu.
#[test]
fn n3_1_scope_that_is_not_an_object_is_rejected() {
    for scope in [
        "null",
        "5",
        "1.5",
        "'a'",
        "true",
        "[]",
        "/a/",
        "UUID('00112233-4455-6677-8899-aabbccddeeff')",
        "NumberLong(5)",
    ] {
        let t = format!("db.c.insertOne({{v: {{$code: 'x', $scope: {scope}}}}})");
        let e = err(&t);
        assert_eq!((e.offset, e.reason.as_str()), (0, SCOPE_ERR), "{t}");
    }
    for t in [
        "db.c.insertOne({v: [1, [{$code: 'x', $scope: null}]]})",
        "db.c.insertOne({v: {$code: 'x', $scope: {w: {$code: 'y', $scope: null}}}})",
        "db.c.insertOne({v: {$code: 'x', $scope: null, z: 1}})",
        // Báo trước lỗi `bson` của cùng cây con.
        "db.c.insertOne({v: {$code: 'x', $scope: null, $oid: 'zz'}})",
        "db.runCommand({$code: 'x', $scope: null})",
    ] {
        let e = err(t);
        assert_eq!((e.offset, e.reason.as_str()), (0, SCOPE_ERR), "{t}");
    }
}

/// RG-N3-01: `$scope` là object (hay không có `$code`) vẫn được nhận như cũ.
#[test]
fn rg_n3_01_object_scope_is_still_accepted() {
    let code_with_scope = |scope: Document| {
        Bson::JavaScriptCodeWithScope(mongodb::bson::JavaScriptCodeWithScope {
            code: "x".to_owned(),
            scope,
        })
    };
    let v = |scope: &str| lit_bson(&format!("{{$code: 'x', $scope: {scope}}}"));
    assert_eq!(
        lit_bson("{$code: 'x'}"),
        Bson::JavaScriptCode("x".to_owned())
    );
    assert_eq!(v("{}"), code_with_scope(doc! {}));
    assert_eq!(v("{a: 1}"), code_with_scope(doc! {"a": 1}));
    // Thẻ gõ tay bên trong scope: nhận như cũ.
    for scope in ["{$oid: 'zz'}", "{$date: 5}"] {
        assert!(
            matches!(v(scope), Bson::JavaScriptCodeWithScope(_)),
            "{scope}"
        );
    }
    let plain = lit_bson("{$scope: null}");
    let d = plain.as_document().expect("document thường");
    assert_eq!(d, &doc! {"$scope": Bson::Null});
}

/// N2 bổ sung: Double subnormal trong cây con có thẻ giữ nguyên kiểu và từng bit.
#[test]
fn n2_subnormal_double_inside_a_tagged_subtree_keeps_its_type_and_bits() {
    let v = lit_bson("{$code: 'x', $scope: {n: 5e-324, m: [-5e-324]}}");
    let Bson::JavaScriptCodeWithScope(c) = v else {
        panic!("không phải code with scope: {v:?}");
    };
    let bits = |b: &Bson| b.as_f64().expect("Double").to_bits();
    assert_eq!(bits(c.scope.get("n").unwrap()), 5e-324_f64.to_bits());
    let m = c.scope.get_array("m").unwrap();
    assert_eq!(bits(&m[0]), (-5e-324_f64).to_bits());
}

/// N3 bước 2: câu lỗi nêu tên như đã gõ, offset giữ nguyên.
#[test]
fn n3_2_method_names_are_quoted_as_typed() {
    let t = "db.c.find().sắp()";
    let e = err(t);
    assert_eq!(
        e.reason,
        "unsupported method sắp; supported after find(): sort, limit, skip, projection, batchSize"
    );
    assert_eq!(e.offset, t.find("sắp").unwrap());
    let t = "db.c.insertOne({}).tìm()";
    let e = err(t);
    assert_eq!(e.reason, ".tìm() is only supported after find()");
    assert_eq!(e.offset, t.find(".tìm").unwrap());
}

/// N3 bước 4: tuỳ chọn trùng khoá lệnh bị từ chối, báo khoá gõ trước, offset là `(` của method.
#[test]
fn n3_4_options_that_repeat_the_command_keys_are_rejected() {
    for (options, key) in [
        ("{pipeline: 1}", "pipeline"),
        ("{aggregate: 2}", "aggregate"),
        (
            "{allowDiskUse: true, pipeline: 1, aggregate: 2}",
            "pipeline",
        ),
        ("{aggregate: 2, pipeline: 1}", "aggregate"),
        ("{pipeline: {$oid: 'zz'}}", "pipeline"),
    ] {
        let t = format!("db.c.aggregate([], {options})");
        let e = err(&t);
        assert_eq!(
            e.reason,
            format!("aggregate: unsupported option {key}; it is already set by the call"),
            "{t}"
        );
        assert_eq!(e.offset, t.find('(').unwrap(), "{t}");
    }
    let t = "db.createCollection('c', {capped: true, create: 'x'})";
    let e = err(t);
    assert_eq!(
        e.reason,
        "createCollection: unsupported option create; it is already set by the call"
    );
    assert_eq!(e.offset, t.find('(').unwrap());
}

/// RG-N3-02: các câu lỗi không thuộc N3 giữ nguyên chữ và vị trí.
#[test]
fn rg_n3_02_other_errors_keep_their_text_and_offset() {
    for (t, at, reason) in [
        ("db.c.find({a: Foo(1)})", "Foo", "unsupported function Foo"),
        (
            "db.c.find({a: new Foo()})",
            "new",
            "unsupported function Foo",
        ),
        (
            "db.c.find().foo()",
            "foo",
            "unsupported method foo; supported after find(): sort, limit, skip, projection, batchSize",
        ),
        (
            "db.c.insertOne({}).foo()",
            ".foo",
            ".foo() is only supported after find()",
        ),
    ] {
        let e = err(t);
        assert_eq!(e.offset, t.find(at).unwrap(), "{t}: {}", e.reason);
        assert_eq!(e.reason, reason, "{t}");
    }
}

/// RG-N3-03: tuỳ chọn hợp lệ và `runCommand` giữ nguyên khoá, đúng thứ tự.
#[test]
fn rg_n3_03_other_options_and_run_command_are_kept_in_order() {
    let v = ok(
        "db.c.aggregate([], {allowDiskUse: true, cursor: {batchSize: 5}, collation: {locale: 'vi'}})",
    );
    assert_eq!(
        keys(&v),
        [
            "aggregate",
            "pipeline",
            "cursor",
            "allowDiskUse",
            "collation"
        ]
    );
    assert_eq!(v["cursor"], canon(json!({"batchSize": i(5)})));
    let v = ok("db.createCollection('c', {capped: true, size: 100})");
    assert_eq!(keys(&v), ["create", "capped", "size"]);
    let v = ok("db.runCommand({create: 'c', aggregate: 1, pipeline: []})");
    assert_eq!(keys(&v), ["create", "aggregate", "pipeline"]);
}
