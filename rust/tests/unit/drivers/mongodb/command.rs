use super::*;
use mongodb::bson::raw::RawBsonRef;
use mongodb::bson::spec::BinarySubtype;

/// Văn bản chỉ có đúng một lệnh hợp lệ.
fn only(text: &str) -> Command {
    let parsed = parse(text);
    assert_eq!(parsed.error, None, "{text}");
    assert_eq!(parsed.commands.len(), 1, "{text}");
    parsed.commands.into_iter().next().unwrap()
}

/// Lỗi cú pháp của `text` (panic nếu không có lỗi).
fn error_of(text: &str) -> ParseError {
    parse(text)
        .error
        .unwrap_or_else(|| panic!("không có lỗi: {text}"))
}

/// Tên các khoá cấp ngoài cùng của lệnh sau `to_raw`.
fn keys(c: &mut Command, page: usize) -> Vec<String> {
    let raw = c.to_raw(page).unwrap();
    raw.iter().map(|e| e.unwrap().0.to_owned()).collect()
}

// ---- tách lệnh ----

#[test]
fn empty_and_separator_only_text_has_no_commands_and_no_error() {
    for text in [
        "",
        " ",
        "\n\t\r\n",
        ";",
        ";;;",
        " ; \n ;; ",
        "\u{a0}\u{3000}",
    ] {
        assert_eq!(parse(text), Parsed::default(), "{text:?}");
    }
}

#[test]
fn one_command_keeps_its_trimmed_text_and_defaults() {
    let c = only("  \n {\"find\": \"users\"} \n ");
    assert_eq!(c.text, r#"{"find": "users"}"#);
    assert_eq!(c.kind, Kind::Find);
    assert_eq!(c.db, None);
}

#[test]
fn several_commands_separated_by_spaces_newlines_and_semicolons() {
    for text in [
        r#"{"ping":1}{"ping":2}{"ping":3}"#,
        r#"{"ping":1} {"ping":2} {"ping":3}"#,
        "{\"ping\":1}\n{\"ping\":2}\r\n{\"ping\":3}",
        r#"{"ping":1};{"ping":2};{"ping":3}"#,
        r#"{"ping":1};;{"ping":2} ; ; {"ping":3};"#,
        ";{\"ping\":1}\n;\n{\"ping\":2}\u{3000}{\"ping\":3}\u{a0};",
    ] {
        let parsed = parse(text);
        assert_eq!(parsed.error, None, "{text:?}");
        let texts: Vec<_> = parsed.commands.iter().map(|c| c.text.as_str()).collect();
        assert_eq!(
            texts,
            [r#"{"ping":1}"#, r#"{"ping":2}"#, r#"{"ping":3}"#],
            "{text:?}"
        );
    }
}

#[test]
fn semicolon_and_braces_inside_strings_do_not_split() {
    let c = only(r#"{"find": "a;b}{c", "filter": {"x": ";"}}"#);
    assert_eq!(c.kind, Kind::Find);
    assert_eq!(c.text, r#"{"find": "a;b}{c", "filter": {"x": ";"}}"#);
}

#[test]
fn many_commands_in_order() {
    let text: String = (0..300).map(|i| format!("{{\"ping\": {i}}}\n")).collect();
    let parsed = parse(&text);
    assert_eq!(parsed.error, None);
    assert_eq!(parsed.commands.len(), 300);
    assert_eq!(parsed.commands[299].text, r#"{"ping": 299}"#);
}

// ---- loại lệnh ----

#[test]
fn kind_comes_from_the_first_key() {
    let expected = [
        ("find", Kind::Find),
        ("aggregate", Kind::Cursor),
        ("listCollections", Kind::Cursor),
        ("listIndexes", Kind::Cursor),
        ("insert", Kind::Write),
        ("update", Kind::Write),
        ("delete", Kind::Write),
        ("ping", Kind::Plain),
        ("count", Kind::Plain),
        ("findAndModify", Kind::Plain),
        ("listDatabases", Kind::Plain),
        ("buildInfo", Kind::Plain),
        ("serverStatus", Kind::Plain),
        ("Find", Kind::Plain),
        ("", Kind::Plain),
    ];
    for (name, kind) in expected {
        let c = only(&format!("{{\"{name}\": 1}}"));
        assert_eq!(c.kind, kind, "{name}");
    }
    // Chỉ khoá ĐẦU là tên lệnh, `find` đứng sau không đổi loại.
    assert_eq!(only(r#"{"count": "c", "find": 1}"#).kind, Kind::Plain);
    assert_eq!(only(r#"{"filter": {}, "find": "c"}"#).kind, Kind::Plain);
}

// ---- $db ----

#[test]
fn db_key_selects_the_database_and_is_removed_from_the_command() {
    let mut c = only(r#"{"listDatabases": 1, "$db": "admin"}"#);
    assert_eq!(c.db.as_deref(), Some("admin"));
    assert_eq!(c.kind, Kind::Plain);
    assert_eq!(keys(&mut c, 10), ["listDatabases"]);
    // Dù đứng đầu thì `$db` không phải tên lệnh.
    let mut c = only(r#"{"$db": "shop", "find": "orders"}"#);
    assert_eq!(c.db.as_deref(), Some("shop"));
    assert_eq!(c.kind, Kind::Find);
    assert_eq!(keys(&mut c, 10), ["find", "batchSize"]);
    // Text giữ nguyên người dùng gõ (kể cả `$db`).
    assert_eq!(c.text, r#"{"$db": "shop", "find": "orders"}"#);
}

#[test]
fn db_key_must_be_a_non_empty_string() {
    for value in ["\"\"", "1", "null", "true", "[\"a\"]", "{\"a\": 1}"] {
        let text = format!("{{\"ping\": 1, \"$db\": {value}}}");
        let e = error_of(&text);
        assert_eq!(
            e.message,
            format!(
                "invalid command: \"$db\" must be a non-empty string at line 1 column 1 {HINT}"
            ),
            "{value}"
        );
        assert_eq!(e.text, text);
        assert!(parse(&text).commands.is_empty());
    }
}

// ---- lệnh rỗng / khoá trùng ----

#[test]
fn empty_command_is_an_error_with_the_hint() {
    for (text, column) in [("{}", 1), ("  {}  ", 3), (r#"{"$db": "x"}"#, 1)] {
        let parsed = parse(text);
        assert!(parsed.commands.is_empty(), "{text}");
        let e = parsed.error.unwrap();
        assert_eq!(
            e.message,
            format!("invalid command: empty command at line 1 column {column} {HINT}"),
            "{text}"
        );
        assert_eq!(e.text, text.trim());
    }
}

#[test]
fn commands_before_an_empty_command_are_kept_and_later_ones_dropped() {
    let parsed = parse(r#"{"ping": 1} {} {"ping": 2}"#);
    assert_eq!(parsed.commands.len(), 1);
    let e = parsed.error.unwrap();
    assert!(
        e.message
            .starts_with("invalid command: empty command at line 1 column 13 "),
        "{e:?}"
    );
    // `text` của lỗi là phần còn lại tính từ lệnh lỗi, gồm cả lệnh sau nó.
    assert_eq!(e.text, r#"{} {"ping": 2}"#);
}

/// C1 (sprint-22, N1): lỗi "lệnh rỗng" và `$db` sai có vị trí đầu lệnh lỗi trong toàn văn bản,
/// cùng dạng lỗi khác, và gợi ý chỉ xuất hiện một lần.
#[test]
fn c1_empty_command_and_bad_db_report_the_command_position_and_one_hint() {
    const EMPTY: &str = "empty command";
    const BAD_DB: &str = "\"$db\" must be a non-empty string";
    let cases = [
        ("{}", EMPTY),
        (r#"{"$db":1,"ping":1}"#, BAD_DB),
        (r#"{"$db":""}"#, BAD_DB),
        ("db.runCommand({})", EMPTY),
        (r#"db.runCommand({$db: "x"})"#, EMPTY),
        ("db.runCommand({ping: 1, $db: 1})", BAD_DB),
    ];
    // (phần đứng trước lệnh lỗi, số lệnh đọc được, dòng, cột)
    let prefixes = [
        ("", 0, 1, 1),
        ("{\"ping\":1}\n", 1, 2, 1),
        ("{\"ping\":1}\r\n// note\r\n   ", 1, 3, 4),
        // Ký tự nhiều byte ở dòng trước không làm lệch vị trí.
        ("{\"ping\":\"é😀\"} ;\n  ", 1, 2, 3),
    ];
    for (bad, reason) in cases {
        for (prefix, before, line, column) in prefixes {
            let text = format!("{prefix}{bad}\n{{\"ping\":2}}");
            let parsed = parse(&text);
            assert_eq!(parsed.commands.len(), before, "{text}");
            let e = parsed.error.unwrap_or_else(|| panic!("không lỗi: {text}"));
            assert_eq!(
                e.message,
                format!("invalid command: {reason} at line {line} column {column} {HINT}"),
                "{text}"
            );
            assert_eq!(e.message.matches(HINT_TEXT).count(), 1, "{text}");
        }
    }
}

#[test]
fn duplicate_keys_last_value_wins() {
    let mut c = only(r#"{"find": "first", "filter": {"a": 1}, "find": "second"}"#);
    let raw = c.to_raw(5).unwrap();
    assert_eq!(raw.get("find").unwrap(), Some(RawBsonRef::String("second")));
    assert_eq!(keys(&mut c, 5), ["find", "filter", "batchSize"]);
}

// ---- lỗi cú pháp ----

const HINT_TEXT: &str = "a command is a JSON document such as {\"find\": \"users\"} or a shell call such as db.users.find({})";
const HINT: &str = "(a command is a JSON document such as {\"find\": \"users\"} or a shell call such as db.users.find({}))";
const NOT_A_COMMAND: &str = "expected a JSON document or a db.<collection>.<method>(...) call";

#[test]
fn syntax_error_has_reason_position_and_hint() {
    let e = error_of(r#"{"find": }"#);
    assert_eq!(
        e.message,
        format!("invalid command: expected value at line 1 column 10 {HINT}")
    );
    assert_eq!(e.text, r#"{"find": }"#);
}

#[test]
fn syntax_error_in_the_middle_keeps_the_commands_before_it() {
    let parsed = parse(r#"{"ping": 1} ; {"ping": 2} {"find": } {"ping": 3}"#);
    assert_eq!(parsed.commands.len(), 2);
    let e = parsed.error.unwrap();
    // Cột tính trên cả văn bản, không phải trong riêng lệnh lỗi.
    assert_eq!(
        e.message,
        format!("invalid command: expected value at line 1 column 36 {HINT}")
    );
    assert_eq!(e.text, r#"{"find": } {"ping": 3}"#);
}

#[test]
fn syntax_error_position_counts_lines_in_the_whole_text() {
    let e = error_of("{\"ping\": 1}\n\n{\"find\": }");
    assert!(e.message.contains("at line 3 column 10 "), "{}", e.message);
    // Lỗi nằm ở dòng thứ hai của chính lệnh lỗi.
    let e = error_of("{\"ping\": 1}\n{\"find\":\n  }");
    assert!(e.message.contains("at line 3 column 3 "), "{}", e.message);
}

#[test]
fn crlf_line_breaks_count_as_one_line() {
    let lf = error_of("{\"ping\": 1}\n{\"find\": }").message;
    let crlf = error_of("{\"ping\": 1}\r\n{\"find\": }").message;
    assert_eq!(lf, crlf);
    assert!(crlf.contains("at line 2 column 10 "), "{crlf}");
    let e = error_of("{\"ping\": 1}\r\n\r\n{\"find\":\r\n  }");
    assert!(e.message.contains("at line 4 column 3 "), "{}", e.message);
}

#[test]
fn unicode_before_the_error_does_not_shift_or_panic() {
    // Cột của `serde_json` tính theo byte; cột báo cho người dùng phải bằng cột của chính lệnh
    // lỗi cộng độ dài byte của phần đứng trước, không lệch vì ký tự nhiều byte.
    let prefix = "{\"tên\": \"Việt 日本 😀\"} ";
    let alone = error_of(r#"{"find": }"#).message;
    let full = error_of(&format!("{prefix}{{\"find\": }}")).message;
    let col = |m: &str| -> usize {
        m.split(" column ")
            .nth(1)
            .unwrap()
            .split(' ')
            .next()
            .unwrap()
            .parse()
            .unwrap()
    };
    assert_eq!(col(&full), col(&alone) + prefix.len(), "{full}");
    assert!(full.contains("at line 1 "), "{full}");
    // Lỗi nằm trong chuỗi Unicode của chính lệnh lỗi vẫn không panic.
    let e = error_of("{\"find\": \"日本\u{0}\"}");
    assert!(e.message.starts_with("invalid command: "), "{}", e.message);
    // Xuống dòng sau Unicode.
    let e = error_of("{\"a\": \"😀\"}\n{\"find\": }");
    assert!(e.message.contains("at line 2 column 10 "), "{}", e.message);
}

#[test]
fn root_array_is_not_a_command() {
    let e = error_of(r#"[{"find": "users"}]"#);
    assert!(e.message.contains(NOT_A_COMMAND), "{}", e.message);
    assert!(e.message.contains("at line 1 column 1 "), "{}", e.message);
    assert!(e.message.ends_with(HINT), "{}", e.message);
    assert!(parse(r#"[1]"#).commands.is_empty());
}

#[test]
fn root_scalars_and_garbage_are_errors() {
    for text in ["1", "\"find\"", "null", "true", "find", "{'a': 1}"] {
        let e = error_of(text);
        assert!(
            e.message.starts_with("invalid command: "),
            "{text}: {}",
            e.message
        );
        assert!(e.message.ends_with(HINT), "{text}");
        assert_eq!(e.text, text);
    }
}

#[test]
fn trailing_garbage_after_a_command_is_an_error_after_that_command() {
    let parsed = parse(r#"{"ping": 1} xyz"#);
    assert_eq!(parsed.commands.len(), 1);
    let e = parsed.error.unwrap();
    assert_eq!(e.text, "xyz");
    assert_eq!(
        e.message,
        format!("invalid command: {NOT_A_COMMAND} at line 1 column 13 {HINT}")
    );
}

#[test]
fn unterminated_and_truncated_commands() {
    for text in [
        r#"{"find": "users""#,
        r#"{"find":"#,
        r#"{"find": "a"#,
        "{",
        r#"{"a": [1, 2"#,
    ] {
        let e = error_of(text);
        assert!(
            e.message.contains("EOF while parsing"),
            "{text}: {}",
            e.message
        );
    }
}

#[test]
fn deep_nesting_is_rejected_with_recursion_limit_exceeded() {
    let text = format!("{{\"a\": {}1{}}}", "[".repeat(300), "]".repeat(300));
    let e = error_of(&text);
    assert!(
        e.message.contains("recursion limit exceeded"),
        "{}",
        e.message
    );
    assert!(e.message.ends_with(HINT));
}

// ---- số và Extended JSON ----

#[test]
fn numbers_become_int32_int64_or_double() {
    let mut c = only(
        r#"{"ping": 1, "a": 3000000000, "b": 1, "c": 2.0, "d": -2147483647, "e": 2147483648,
                "f": -9223372036854775808, "g": 1e3, "h": 0, "i": -0.0}"#,
    );
    let raw = c.to_raw(10).unwrap();
    let get = |k: &str| raw.get(k).unwrap().unwrap();
    assert_eq!(get("a"), RawBsonRef::Int64(3_000_000_000));
    assert_eq!(get("b"), RawBsonRef::Int32(1));
    assert_eq!(get("c"), RawBsonRef::Double(2.0));
    // Số âm vừa i32 là Int32 như số dương (N20, Q47).
    assert_eq!(get("d"), RawBsonRef::Int32(-2_147_483_647));
    assert_eq!(get("e"), RawBsonRef::Int64(2_147_483_648));
    assert_eq!(get("f"), RawBsonRef::Int64(i64::MIN));
    assert_eq!(get("g"), RawBsonRef::Double(1000.0));
    assert_eq!(get("h"), RawBsonRef::Int32(0));
    assert!(matches!(get("i"), RawBsonRef::Double(d) if d == 0.0 && d.is_sign_negative()));
}

#[test]
fn negative_integers_in_i32_are_int32() {
    let mut c = only(r#"{"ping": 1, "a": -1, "b": 1}"#);
    let raw = c.to_raw(10).unwrap();
    assert_eq!(raw.get("a").unwrap(), Some(RawBsonRef::Int32(-1)));
    assert_eq!(raw.get("b").unwrap(), Some(RawBsonRef::Int32(1)));
}

#[test]
fn integers_beyond_i64_are_never_truncated() {
    // 2^63 (vừa u64, không vừa i64): `bson` từ chối thay vì thành số âm.
    let e = error_of(r#"{"ping": 1, "big": 9223372036854775808}"#);
    assert!(e.message.starts_with("invalid command: "), "{}", e.message);
    assert!(e.message.contains("cannot represent"), "{}", e.message);
    // 2^64 không vừa cả u64: JSON coi là số thực, không mất dấu hay bị cắt.
    let mut c = only(r#"{"ping": 1, "big": 18446744073709551616}"#);
    let raw = c.to_raw(10).unwrap();
    assert_eq!(
        raw.get("big").unwrap(),
        Some(RawBsonRef::Double(18_446_744_073_709_551_616.0))
    );
}

#[test]
fn extended_json_values_become_their_bson_types() {
    let mut c = only(
        r#"{"insert": "c", "documents": [{
                "_id": {"$oid": "507f1f77bcf86cd799439011"},
                "at": {"$date": "2024-01-02T03:04:05.678Z"},
                "dec": {"$numberDecimal": "1.50"},
                "long": {"$numberLong": "42"},
                "int": {"$numberInt": "7"},
                "dbl": {"$numberDouble": "2.5"},
                "uuid": {"$uuid": "123e4567-e89b-12d3-a456-426614174000"},
                "bin": {"$binary": {"base64": "AQID", "subType": "00"}},
                "re": {"$regularExpression": {"pattern": "^a", "options": "i"}},
                "min": {"$minKey": 1}, "max": {"$maxKey": 1}
            }]}"#,
    );
    assert_eq!(c.kind, Kind::Write);
    let raw = c.to_raw(10).unwrap();
    let docs = match raw.get("documents").unwrap().unwrap() {
        RawBsonRef::Array(a) => a,
        other => panic!("{other:?}"),
    };
    let first = match docs.get(0).unwrap().unwrap() {
        RawBsonRef::Document(d) => d,
        other => panic!("{other:?}"),
    };
    let get = |k: &str| first.get(k).unwrap().unwrap();
    assert!(
        matches!(get("_id"), RawBsonRef::ObjectId(o) if o.to_hex() == "507f1f77bcf86cd799439011")
    );
    assert!(
        matches!(get("at"), RawBsonRef::DateTime(d) if d.timestamp_millis() == 1_704_164_645_678)
    );
    assert!(matches!(get("dec"), RawBsonRef::Decimal128(d) if d.to_string() == "1.50"));
    assert_eq!(get("long"), RawBsonRef::Int64(42));
    assert_eq!(get("int"), RawBsonRef::Int32(7));
    assert_eq!(get("dbl"), RawBsonRef::Double(2.5));
    assert!(matches!(get("uuid"), RawBsonRef::Binary(b)
            if b.subtype == BinarySubtype::Uuid && b.bytes.len() == 16 && b.bytes[0] == 0x12));
    assert!(matches!(get("bin"), RawBsonRef::Binary(b)
            if b.subtype == BinarySubtype::Generic && b.bytes == [1, 2, 3]));
    assert!(
        matches!(get("re"), RawBsonRef::RegularExpression(r) if r.pattern == "^a" && r.options == "i")
    );
    assert_eq!(get("min"), RawBsonRef::MinKey);
    assert_eq!(get("max"), RawBsonRef::MaxKey);
}

#[test]
fn invalid_extended_json_value_is_a_syntax_error() {
    for text in [
        r#"{"find": "c", "filter": {"_id": {"$oid": "zz"}}}"#,
        r#"{"find": "c", "filter": {"at": {"$date": "not a date"}}}"#,
        r#"{"find": "c", "filter": {"n": {"$numberLong": "abc"}}}"#,
    ] {
        let e = error_of(text);
        assert!(
            e.message.starts_with("invalid command: "),
            "{text}: {}",
            e.message
        );
        assert!(e.message.ends_with(HINT), "{text}");
    }
}

// ---- to_raw: batchSize ----

#[test]
fn find_gets_a_batch_size_equal_to_the_page_size_when_missing() {
    let mut c = only(r#"{"find": "users", "filter": {"a": 1}}"#);
    let raw = c.to_raw(777).unwrap();
    assert_eq!(raw.get("batchSize").unwrap(), Some(RawBsonRef::Int64(777)));
    assert_eq!(keys(&mut c, 777), ["find", "filter", "batchSize"]);
}

#[test]
fn find_keeps_a_batch_size_given_by_the_user() {
    for given in ["5", "0", "1000000"] {
        let mut c = only(&format!("{{\"find\": \"users\", \"batchSize\": {given}}}"));
        let raw = c.to_raw(777).unwrap();
        let want: i32 = given.parse().unwrap();
        assert_eq!(
            raw.get("batchSize").unwrap(),
            Some(RawBsonRef::Int32(want)),
            "{given}"
        );
    }
}

#[test]
fn aggregate_gets_a_cursor_with_batch_size_when_it_has_none() {
    let mut c = only(r#"{"aggregate": "users", "pipeline": []}"#);
    let raw = c.to_raw(50).unwrap();
    let cursor = match raw.get("cursor").unwrap().unwrap() {
        RawBsonRef::Document(d) => d,
        other => panic!("{other:?}"),
    };
    assert_eq!(
        cursor.get("batchSize").unwrap(),
        Some(RawBsonRef::Int64(50))
    );
    assert!(
        raw.get("batchSize").unwrap().is_none(),
        "không thêm batchSize cấp ngoài"
    );
}

#[test]
fn aggregate_and_list_commands_fill_in_or_keep_cursor_batch_size() {
    // `cursor` rỗng: thêm batchSize.
    let mut c = only(r#"{"aggregate": "u", "pipeline": [], "cursor": {}}"#);
    let raw = c.to_raw(9).unwrap();
    let RawBsonRef::Document(cursor) = raw.get("cursor").unwrap().unwrap() else {
        panic!("cursor không phải document");
    };
    assert_eq!(cursor.get("batchSize").unwrap(), Some(RawBsonRef::Int64(9)));
    // Người dùng đã đặt: giữ nguyên, kiểu int32 như người dùng gõ.
    let mut c = only(r#"{"listCollections": 1, "cursor": {"batchSize": 3}}"#);
    let raw = c.to_raw(9).unwrap();
    let RawBsonRef::Document(cursor) = raw.get("cursor").unwrap().unwrap() else {
        panic!("cursor không phải document");
    };
    assert_eq!(cursor.get("batchSize").unwrap(), Some(RawBsonRef::Int32(3)));
    // `listIndexes` không có `cursor` cũng được thêm.
    let mut c = only(r#"{"listIndexes": "users"}"#);
    assert_eq!(keys(&mut c, 9), ["listIndexes", "cursor"]);
}

#[test]
fn a_non_document_cursor_is_left_for_the_server_to_reject() {
    let mut c = only(r#"{"aggregate": "u", "pipeline": [], "cursor": 5}"#);
    let raw = c.to_raw(9).unwrap();
    assert_eq!(raw.get("cursor").unwrap(), Some(RawBsonRef::Int32(5)));
}

#[test]
fn write_and_plain_commands_are_sent_unchanged() {
    for text in [
        r#"{"insert": "c", "documents": [{"a": 1}]}"#,
        r#"{"update": "c", "updates": []}"#,
        r#"{"delete": "c", "deletes": []}"#,
        r#"{"ping": 1}"#,
        r#"{"count": "c"}"#,
    ] {
        let mut c = only(text);
        let before = keys(&mut c, 10);
        assert!(!before.contains(&"batchSize".to_owned()), "{text}");
        assert!(!before.contains(&"cursor".to_owned()), "{text}");
    }
}

#[test]
fn to_raw_is_idempotent_and_keeps_the_command_name_first() {
    let mut c = only(r#"{"find": "c"}"#);
    let first = c.to_raw(20).unwrap();
    let second = c.to_raw(99).unwrap();
    // Lần hai không đổi batchSize đã thêm ở lần một.
    assert_eq!(first.as_bytes(), second.as_bytes());
    assert_eq!(keys(&mut c, 20)[0], "find");
}

#[test]
fn huge_page_size_saturates_instead_of_wrapping() {
    let mut c = only(r#"{"find": "c"}"#);
    let raw = c.to_raw(usize::MAX).unwrap();
    assert_eq!(
        raw.get("batchSize").unwrap(),
        Some(RawBsonRef::Int64(i64::MAX))
    );
}

// ---- RG-N8-01: đường JSON giữ nguyên khi thêm mongosh ----

#[test]
fn rg_n8_01_json_commands_db_key_and_error_after_a_good_command() {
    let parsed = parse(r#"{"find":"u"} ; {"ping":1}"#);
    assert_eq!(parsed.error, None);
    assert_eq!(parsed.commands.len(), 2);
    assert_eq!(parsed.commands[0].kind, Kind::Find);
    assert_eq!(parsed.commands[1].kind, Kind::Plain);

    let mut c = only(r#"{"listDatabases":1,"$db":"admin"}"#);
    assert_eq!(c.db.as_deref(), Some("admin"));
    assert_eq!(keys(&mut c, 10), ["listDatabases"]);

    let parsed = parse(r#"{"find":"u"} {bad"#);
    assert_eq!(parsed.commands.len(), 1);
    let e = parsed.error.unwrap();
    assert!(e.message.starts_with("invalid command: "), "{}", e.message);
    assert!(e.message.contains("at line 1 column 15 "), "{}", e.message);
    assert!(e.message.ends_with(HINT), "{}", e.message);
}

// ---- N8: mongosh qua parse ----

#[test]
fn shell_call_becomes_a_command_with_its_own_text() {
    let mut c = only("  db.users.find({age: {$gt: 30}}).sort({name: 1}).limit(10)  ;");
    assert_eq!(
        c.text,
        "db.users.find({age: {$gt: 30}}).sort({name: 1}).limit(10)"
    );
    assert_eq!(c.kind, Kind::Find);
    assert_eq!(c.db, None);
    assert_eq!(
        keys(&mut c, 10),
        ["find", "filter", "sort", "limit", "batchSize"]
    );
    let raw = c.to_raw(10).unwrap();
    assert_eq!(raw.get("find").unwrap(), Some(RawBsonRef::String("users")));
    assert_eq!(raw.get("limit").unwrap(), Some(RawBsonRef::Int32(10)));
}

#[test]
fn shell_kinds_follow_the_translated_command() {
    assert_eq!(only("db.c.aggregate([])").kind, Kind::Cursor);
    assert_eq!(only("db.c.insertOne({a: 1})").kind, Kind::Write);
    assert_eq!(only("db.c.updateOne({}, {$set: {a: 1}})").kind, Kind::Write);
    assert_eq!(only("db.c.deleteMany({})").kind, Kind::Write);
    assert_eq!(only("db.c.countDocuments()").kind, Kind::Plain);
    assert_eq!(only("db.getCollectionNames()").kind, Kind::Cursor);
    assert_eq!(only("db.dropDatabase()").kind, Kind::Plain);
}

#[test]
fn shell_run_command_honours_the_db_key() {
    let mut c = only(r#"db.runCommand({listDatabases: 1, $db: "admin"})"#);
    assert_eq!(c.db.as_deref(), Some("admin"));
    assert_eq!(keys(&mut c, 10), ["listDatabases"]);
}

#[test]
fn json_and_shell_commands_mix_in_one_text() {
    let parsed = parse("{\"ping\":1}\ndb.c.find({}) ; db.c.drop(){\"ping\":2}");
    assert_eq!(parsed.error, None);
    let texts: Vec<_> = parsed.commands.iter().map(|c| c.text.as_str()).collect();
    assert_eq!(
        texts,
        [
            r#"{"ping":1}"#,
            "db.c.find({})",
            "db.c.drop()",
            r#"{"ping":2}"#
        ]
    );
}

#[test]
fn comments_between_commands_are_skipped() {
    let parsed = parse("// first\n{\"ping\":1} /* mid */ db.c.drop() // end");
    assert_eq!(parsed.error, None);
    assert_eq!(parsed.commands.len(), 2);
    assert_eq!(parse("/* only a comment */").commands.len(), 0);
}

#[test]
fn shell_call_with_trailing_garbage_is_an_error_after_it() {
    let parsed = parse("db.c.find() xyz");
    assert_eq!(parsed.commands.len(), 1);
    let e = parsed.error.unwrap();
    assert_eq!(e.text, "xyz");
    assert!(e.message.contains(NOT_A_COMMAND), "{}", e.message);
    assert!(e.message.contains("at line 1 column 13 "), "{}", e.message);
}

#[test]
fn unknown_shell_method_after_a_good_command_reports_line_and_column_of_the_method() {
    let parsed = parse("{\"ping\": 1}\n\ndb.c.fooBar({})");
    assert_eq!(parsed.commands.len(), 1);
    assert_eq!(parsed.commands[0].kind, Kind::Plain);
    let e = parsed.error.unwrap();
    assert!(
        e.message
            .starts_with("invalid command: unsupported method fooBar; supported: find, findOne,"),
        "{}",
        e.message
    );
    assert!(e.message.contains(" at line 3 column 6 "), "{}", e.message);
    assert!(e.message.ends_with(HINT), "{}", e.message);
    assert_eq!(e.text, "db.c.fooBar({})");
}

#[test]
fn shell_errors_use_the_standard_shape() {
    for text in [
        "db.c.find(",
        "db.c.find({a: })",
        "db.c.insertOne({a: 1}).sort({a: 1})",
        "db.c.find('abc)",
        "db.c.find().limit('x')",
        "db.c.find({a: Foo(1)})",
        "db.c.",
        "db",
        "db .",
    ] {
        let parsed = parse(text);
        let e = parsed
            .error
            .unwrap_or_else(|| panic!("không có lỗi: {text}"));
        assert!(parsed.commands.is_empty(), "{text}");
        assert!(
            e.message.starts_with("invalid command: "),
            "{text}: {}",
            e.message
        );
        assert!(
            e.message.contains(" at line 1 column "),
            "{text}: {}",
            e.message
        );
        assert!(e.message.ends_with(HINT), "{text}: {}", e.message);
    }
}

#[test]
fn shell_error_position_is_absolute_even_after_multibyte_text() {
    let prefix = "{\"tên\": \"Việt 😀\"}\n";
    let e = error_of(&format!("{prefix}db.c.find({{a: @}})"));
    assert!(e.message.contains(" at line 2 column 15 "), "{}", e.message);
}

#[test]
fn shell_extended_json_conversion_error_points_at_the_command_start() {
    let e = error_of("{\"ping\":1} db.c.find({_id: {$oid: \"zz\"}})");
    assert!(e.message.starts_with("invalid command: "), "{}", e.message);
    assert!(e.message.contains(" at line 1 column 12 "), "{}", e.message);
}

#[test]
fn shell_deep_nesting_is_an_error_not_a_panic() {
    let text = format!("db.c.find({}1{})", "[".repeat(300), "]".repeat(300));
    let e = error_of(&text);
    assert!(
        e.message.contains("recursion limit exceeded"),
        "{}",
        e.message
    );
}

#[test]
fn shell_garbage_never_panics() {
    for text in [
        "db.",
        "db.c.find(\"日本",
        "db.c.find({'日': 1})extra",
        "db.c.find(/日",
        "db.c.find({a: '\\u12'})",
        "db.c.find(\u{0})",
        "db\u{a0}.c.find()",
        "db.c.find(😀)",
        "db.c.find({😀: 1})",
    ] {
        let _ = parse(text);
    }
}

// ---- N20: số ở đường JSON ----

#[test]
fn n20_negative_and_wide_integers_keep_their_types_and_key_order() {
    let mut c = only(
        r#"{"ping": 1, "a": -7, "b": 7, "c": -2147483648, "d": -2147483649, "e": 3000000000, "f": 2.0}"#,
    );
    assert_eq!(keys(&mut c, 10), ["ping", "a", "b", "c", "d", "e", "f"]);
    let raw = c.to_raw(10).unwrap();
    let get = |k: &str| raw.get(k).unwrap().unwrap();
    assert_eq!(get("a"), RawBsonRef::Int32(-7));
    assert_eq!(get("b"), RawBsonRef::Int32(7));
    assert_eq!(get("c"), RawBsonRef::Int32(i32::MIN));
    assert_eq!(get("d"), RawBsonRef::Int64(-2_147_483_649));
    assert_eq!(get("e"), RawBsonRef::Int64(3_000_000_000));
    assert_eq!(get("f"), RawBsonRef::Double(2.0));
}

#[test]
fn n20_big_unsigned_is_rejected_with_cannot_represent_at_the_command_start() {
    let parsed = parse(r#"{"ping": 1} {"ping": 1, "big": 9223372036854775808}"#);
    assert_eq!(parsed.commands.len(), 1);
    let e = parsed.error.unwrap();
    assert!(e.message.contains("cannot represent"), "{}", e.message);
    assert!(e.message.contains(" at line 1 column 13 "), "{}", e.message);
    // Số u64 lớn lồng sâu cũng bị chặn; u64 max cũng vậy.
    let e = error_of(r#"{"insert": "c", "documents": [{"a": [18446744073709551615]}]}"#);
    assert!(e.message.contains("cannot represent"), "{}", e.message);
}

#[test]
fn n20_extended_json_value_at_the_root_is_not_a_command() {
    let e = error_of(r#"{"$oid": "507f1f77bcf86cd799439011"}"#);
    assert!(
        e.message.contains("a command must be a document"),
        "{}",
        e.message
    );
    assert!(e.message.ends_with(HINT), "{}", e.message);
}

#[test]
fn n20_nested_negative_integers_are_int32_and_tags_keep_their_type() {
    let mut c = only(
        r#"{"insert": "c", "documents": [{"a": {"b": [-1]}, "l": {"$numberLong": "-7"}, "i": {"$numberInt": "-7"}}]}"#,
    );
    let raw = c.to_raw(10).unwrap();
    let RawBsonRef::Array(docs) = raw.get("documents").unwrap().unwrap() else {
        panic!("documents không phải mảng");
    };
    let RawBsonRef::Document(d) = docs.get(0).unwrap().unwrap() else {
        panic!("phần tử không phải document");
    };
    let RawBsonRef::Document(a) = d.get("a").unwrap().unwrap() else {
        panic!("a");
    };
    let RawBsonRef::Array(b) = a.get("b").unwrap().unwrap() else {
        panic!("b");
    };
    assert_eq!(b.get(0).unwrap().unwrap(), RawBsonRef::Int32(-1));
    assert_eq!(d.get("l").unwrap(), Some(RawBsonRef::Int64(-7)));
    assert_eq!(d.get("i").unwrap(), Some(RawBsonRef::Int32(-7)));
}

#[test]
fn scalar_object_arguments_report_line_and_column() {
    for text in [
        "db.c.find(1)",
        "db.c.find(NumberLong(1))",
        "db.c.find(/a/)",
        "db.c.find().sort(1)",
        "db.c.updateOne({}, 1)",
    ] {
        let p = parse(&format!("\n{text}"));
        let e = p.error.expect(text);
        assert!(
            e.message.contains("must be an object"),
            "{text}: {}",
            e.message
        );
        assert!(
            e.message.contains("line 2 column "),
            "{text}: {}",
            e.message
        );
    }
}

#[test]
fn multibyte_object_id_text_is_an_error_that_quotes_the_input() {
    for (value, reason) in [
        (
            "ObjectId('日本')",
            r#"invalid character '日' was found at index 0 in the provided hex string: "日本""#,
        ),
        (
            "ObjectId('éééééééééééé')",
            r#"invalid character 'é' was found at index 0 in the provided hex string: "éééééééééééé""#,
        ),
        // 11 byte: lỗi độ dài của `bson`, giữ nguyên chữ.
        (
            "{$oid: '日本 😀'}",
            r#"provided hex string representation must be exactly 12 bytes, instead got: "日本 😀", length 11"#,
        ),
    ] {
        let e = error_of(&format!("db.c.find({{_id: {value}}})"));
        assert_eq!(
            e.message,
            format!("invalid command: {reason} at line 1 column 1 {HINT}"),
            "{value}"
        );
    }
}

// ---- N3: đường JSON thuần và câu lỗi `ObjectId` ----

/// N3 bước 5: `$code` kèm `$scope` không phải object trong lệnh JSON bị từ chối ở `{` đầu lệnh.
#[test]
fn n3_5_json_scope_that_is_not_an_object_is_rejected() {
    let want = format!("invalid command: $scope must be an object at line 1 column 1 {HINT}");
    for scope in ["null", "5", "1.5", r#""a""#, "true", "[]"] {
        let t =
            format!(r#"{{"insert":"c","documents":[{{"v":{{"$code":"x","$scope":{scope}}}}}]}}"#);
        assert_eq!(error_of(&t).message, want, "{t}");
    }
    for t in [
        r#"{"insert":"c","documents":[{"v":[1,[{"$code":"x","$scope":null}]]}]}"#,
        r#"{"insert":"c","documents":[{"v":{"$code":"x","$scope":{"w":{"$code":"y","$scope":null}}}}]}"#,
        r#"{"insert":"c","documents":[{"v":{"$code":"x","$scope":null,"z":1}}]}"#,
        r#"{"ping":1,"$code":"x","$scope":null}"#,
    ] {
        assert_eq!(error_of(t).message, want, "{t}");
    }
}

#[test]
fn n3_5_json_scope_error_on_a_later_command_keeps_the_earlier_ones() {
    let parsed = parse("{\"ping\":1}\n{\"ping\":{\"$code\":\"x\",\"$scope\":5}}");
    assert_eq!(parsed.commands.len(), 1);
    let e = parsed.error.expect("phải lỗi");
    assert_eq!(
        e.message,
        format!("invalid command: $scope must be an object at line 2 column 1 {HINT}")
    );
}

/// RG-N3-01 (đường JSON): `$scope` là object, hoặc không có `$code`, vẫn được nhận.
#[test]
fn rg_n3_01_json_object_scope_is_still_accepted() {
    for v in [
        r#"{"$code":"x"}"#,
        r#"{"$code":"x","$scope":{}}"#,
        r#"{"$code":"x","$scope":{"a":1}}"#,
        r#"{"$code":"x","$scope":{"$numberLong":"5"}}"#,
        r#"{"$scope":null}"#,
    ] {
        let t = format!(r#"{{"insert":"c","documents":[{{"v":{v}}}]}}"#);
        let p = parse(&t);
        assert!(p.error.is_none(), "{v}: {:?}", p.error.map(|e| e.message));
        assert_eq!(p.commands.len(), 1, "{v}");
    }
}

/// N3 bước 3: ký tự nhiều byte được nêu đúng ở cả shell và JSON.
#[test]
fn n3_3_object_id_errors_name_the_real_character() {
    for (t, c, index, hex) in [
        ("db.c.find({_id: {$oid: '日本'}})", '日', 0, "日本"),
        (r#"{"ping":{"$oid":"日本"}}"#, '日', 0, "日本"),
        ("db.c.find({_id: ObjectId('ab日c')})", '日', 2, "ab日c"),
    ] {
        assert_eq!(
            error_of(t).message,
            format!(
                "invalid command: invalid character '{c}' was found at index {index} in the provided hex string: \"{hex}\" at line 1 column 1 {HINT}"
            ),
            "{t}"
        );
    }
}

/// RG-N3-03 (đường JSON): `create` kèm tuỳ chọn, `aggregate` + `pipeline` vẫn được nhận, giữ thứ tự
/// khoá người dùng gõ (không xếp lại theo bảng chữ cái).
#[test]
fn rg_n3_03_json_create_and_aggregate_are_accepted_in_typed_order() {
    let cases: [(&str, Kind, &[&str]); 4] = [
        (
            r#"{"create":"c","capped":true,"size":100}"#,
            Kind::Plain,
            &["create", "capped", "size"],
        ),
        (
            r#"{"aggregate":"c","pipeline":[],"cursor":{}}"#,
            Kind::Cursor,
            &["aggregate", "pipeline", "cursor"],
        ),
        (
            r#"{"aggregate":"c","pipeline":[],"cursor":{},"allowDiskUse":true,"collation":{"locale":"vi"}}"#,
            Kind::Cursor,
            &[
                "aggregate",
                "pipeline",
                "cursor",
                "allowDiskUse",
                "collation",
            ],
        ),
        // Khoá đầu quyết định loại; khoá tên lệnh khác đứng sau không bị từ chối.
        (
            r#"{"create":"c","aggregate":1,"pipeline":[]}"#,
            Kind::Plain,
            &["create", "aggregate", "pipeline"],
        ),
    ];
    for (text, kind, want) in cases {
        let c = only(text);
        assert_eq!(c.kind, kind, "{text}");
        assert_eq!(c.doc.keys().collect::<Vec<_>>(), want, "{text}");
    }

    let mut c = only(r#"{"create":"c","capped":true,"size":100}"#);
    let raw = c.to_raw(10).unwrap();
    assert_eq!(raw.get("create").unwrap(), Some(RawBsonRef::String("c")));
    assert_eq!(raw.get("capped").unwrap(), Some(RawBsonRef::Boolean(true)));
    assert_eq!(raw.get("size").unwrap(), Some(RawBsonRef::Int32(100)));
    assert_eq!(keys(&mut c, 10), ["create", "capped", "size"]);

    // `cursor` rỗng được điền `batchSize`, vị trí các khoá không đổi.
    let mut c = only(r#"{"aggregate":"c","pipeline":[],"cursor":{}}"#);
    assert_eq!(keys(&mut c, 10), ["aggregate", "pipeline", "cursor"]);
}

/// RG-N3-02: lỗi `ObjectId` với đầu vào ASCII hoặc sai độ dài giữ nguyên chữ của `bson`.
#[test]
fn rg_n3_02_ascii_and_length_object_id_errors_are_unchanged() {
    for (value, reason) in [
        (
            "ObjectId('zz')",
            r#"invalid character 'z' was found at index 0 in the provided hex string: "zz""#,
        ),
        (
            "ObjectId('日')",
            r#"provided hex string representation must be exactly 12 bytes, instead got: "日", length 3"#,
        ),
        (
            "ObjectId('abc')",
            r#"provided hex string representation must be exactly 12 bytes, instead got: "abc", length 3"#,
        ),
    ] {
        assert_eq!(
            error_of(&format!("db.c.find({{_id: {value}}})")).message,
            format!("invalid command: {reason} at line 1 column 1 {HINT}"),
            "{value}"
        );
    }
    let t = "db.c.find({a: é})";
    let e = error_of(t).message;
    assert!(e.starts_with("invalid command: "), "{e}");
    assert!(e.contains(" at line 1 column 15 "), "{e}");
}

// ---- `writes()` của `aggregate` ----

#[test]
fn aggregate_ending_in_out_or_merge_writes() {
    for text in [
        r#"{"aggregate":"c","pipeline":[{"$out":"t"}]}"#,
        r#"{"aggregate":"c","pipeline":[{"$match":{}},{"$out":{"db":"d","coll":"t"}}],"cursor":{}}"#,
        r#"{"aggregate":"c","pipeline":[{"$merge":"t"}]}"#,
        r#"{"aggregate":"c","pipeline":[{"$sort":{"a":1}},{"$merge":{"into":"t"}}],"$db":"x"}"#,
        r#"{"aggregate":1,"pipeline":[{"$documents":[{"a":1}]},{"$out":"t"}]}"#,
        r#"db.c.aggregate([{$match: {}}, {$out: "t"}])"#,
        r#"db.c.aggregate([{$merge: {into: "t"}}])"#,
    ] {
        assert!(only(text).writes(), "{text}");
    }
}

#[test]
fn aggregate_without_a_final_write_stage_does_not_write() {
    for text in [
        r#"{"aggregate":"c"}"#,
        r#"{"aggregate":"c","pipeline":[]}"#,
        r#"{"aggregate":"c","pipeline":{"$out":"t"}}"#,
        r#"{"aggregate":"c","pipeline":["$out"]}"#,
        r#"{"aggregate":"c","pipeline":[{}]}"#,
        r#"{"aggregate":"c","pipeline":[{"$match":{"$out":"t"}}]}"#,
        r#"{"aggregate":"c","pipeline":[{"$out":"t"},{"$match":{}}]}"#,
        r#"db.c.aggregate([{$match: {a: "$merge"}}])"#,
        // Lệnh cursor khác `aggregate` không ghi dù có khoá `pipeline`.
        r#"{"listCollections":1,"pipeline":[{"$out":"t"}]}"#,
        r#"{"listIndexes":"c","pipeline":[{"$merge":"t"}]}"#,
        r#"{"find":"c","pipeline":[{"$out":"t"}]}"#,
    ] {
        assert!(!only(text).writes(), "{text}");
    }
}
