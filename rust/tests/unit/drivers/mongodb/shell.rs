use super::*;
use serde_json::json;

/// Số Int32 dạng Extended JSON canonical.
fn i(n: i32) -> Value {
    json!({"$numberInt": n.to_string()})
}

/// Dịch `text`; phải thành công và dùng hết văn bản.
fn ok(text: &str) -> Value {
    let (v, used) = parse_one(text).unwrap_or_else(|e| panic!("{text}: {e:?}"));
    assert_eq!(used, text.len(), "{text}");
    v
}

fn err(text: &str) -> ShellError {
    parse_one(text).expect_err(text)
}

/// Dịch `db.c.insertOne({v: <arg>})` và lấy giá trị `v` (literal ở vị trí giá trị bất kỳ).
fn lit(arg: &str) -> Value {
    ok(&format!("db.c.insertOne({{v: {arg}}})"))["documents"][0]["v"].clone()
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
        json!({"find": "c", "filter": {"a": i(1)}, "projection": {"b": i(1)}, "limit": 1, "singleBatch": true})
    );
    let v = ok("db.c.findOne()");
    assert_eq!(keys(&v), ["find", "filter", "limit", "singleBatch"]);
    assert_eq!(v["filter"], json!({}));

    assert_eq!(
        ok("db.c.aggregate([{$match: {a: 1}}])"),
        json!({"aggregate": "c", "pipeline": [{"$match": {"a": i(1)}}], "cursor": {}})
    );
    let v = ok("db.c.aggregate([], {allowDiskUse: true, pipeline: 1, aggregate: 2})");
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
        json!({"delete": "c", "deletes": [{"q": {"a": i(1)}, "limit": 1}]})
    );
    assert_eq!(ok("db.c.deleteMany({})")["deletes"][0]["limit"], 0);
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
    // `1` của bảng dịch là số JSON trơn (`Bson::try_from` đổi thành Int32).
    assert_eq!(
        ok("db.getCollectionNames()"),
        json!({"listCollections": 1, "nameOnly": true})
    );
    assert_eq!(ok("db.createCollection('c')"), json!({"create": "c"}));
    let v = ok("db.createCollection('c', {capped: true, size: 100, create: 'x'})");
    assert_eq!(keys(&v), ["create", "capped", "size"]);
    assert_eq!(v["create"], "c");
    assert_eq!(ok("db.dropDatabase()"), json!({"dropDatabase": 1}));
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
    assert_eq!(n("1e21"), json!({"$numberDouble": "1e21"}));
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
        json!({"$uuid": "123e4567-e89b-12d3-a456-426614174000"})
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
        json!({"$date": "2024-01-02T03:04:05Z"})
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
fn both_paths(
    arg: &str,
) -> (
    Result<mongodb::bson::Bson, String>,
    Result<mongodb::bson::Bson, String>,
) {
    use mongodb::bson::Bson;
    let shell = lit(arg);
    let json: Value = serde_json::from_str(arg).unwrap();
    (
        Bson::try_from(shell).map_err(|e| e.to_string()),
        Bson::try_from(json).map_err(|e| e.to_string()),
    )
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
    use mongodb::bson::Bson;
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
    assert_eq!(lit("{$date: 5}"), json!({"$date": 5}));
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
        json!({"$date": "2024-01-02T03:04:05Z"})
    );
    // Object nhiều khoá không phải thẻ: số vẫn thành `$numberInt`.
    assert_eq!(
        lit("{$minKey: 1, x: 2}"),
        json!({"$minKey": i(1), "x": i(2)})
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
