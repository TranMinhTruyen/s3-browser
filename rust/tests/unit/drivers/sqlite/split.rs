use super::{MAX_ERROR_SQL, first_statement, next_statement, only_trivia};

/// Chuỗi chỉ có khoảng trắng/comment/`;` thì không còn câu lệnh.
#[test]
fn trivia_only() {
    for s in [
        "",
        "   \n\t",
        ";",
        " ; ; ",
        "-- note",
        "-- note\n",
        "/* x */",
        "/* ; */ ;",
        "/* khong dong",
        "-- a\n/* b */ ;\n-- c",
    ] {
        assert!(only_trivia(s.as_bytes()), "{s:?}");
    }
}

/// Có ký tự câu lệnh thật (kể cả sau comment) thì còn câu lệnh.
#[test]
fn has_statement() {
    for s in [
        "SELECT 1",
        " ; SELECT 1",
        "-- c\nSELECT 1",
        "/* c */ SELECT 1",
        "- 1",
        "/ 1",
        "-- c\n/* d */ x",
    ] {
        assert!(!only_trivia(s.as_bytes()), "{s:?}");
    }
}

/// Gọi `first_statement` rồi đổi lại thành `String` để dễ so sánh trong test.
fn first(s: &str) -> String {
    String::from_utf8_lossy(first_statement(s.as_bytes())).into_owned()
}

/// Cắt ngay sau `;` đầu tiên.
#[test]
fn first_statement_cuts_at_first_semicolon() {
    assert_eq!(first("SELEC 2; SELECT 3"), "SELEC 2;");
    assert_eq!(first(";x"), ";");
}

/// `;` trong chuỗi/identifier được bọc không tính là hết câu.
#[test]
fn first_statement_ignores_semicolon_in_quotes_and_brackets() {
    assert_eq!(first("a 'x;y' b; c"), "a 'x;y' b;");
    assert_eq!(first("a \"x;y\" b; c"), "a \"x;y\" b;");
    assert_eq!(first("a `x;y` b; c"), "a `x;y` b;");
    assert_eq!(first("a [x;y] b; c"), "a [x;y] b;");
}

/// `;` trong comment không tính là hết câu.
#[test]
fn first_statement_ignores_semicolon_in_comments() {
    assert_eq!(
        first(
            "a -- x;y
 b; c"
        ),
        "a -- x;y
 b;"
    );
    assert_eq!(first("a /* x;y */ b; c"), "a /* x;y */ b;");
}

/// Không có `;` (hoặc chuỗi/comment không đóng) thì lấy hết.
#[test]
fn first_statement_without_semicolon_returns_all() {
    assert_eq!(first("SELEC 2"), "SELEC 2");
    assert_eq!(first(""), "");
    // chuỗi/comment không đóng: lấy hết
    assert_eq!(first("a 'x; b"), "a 'x; b");
    assert_eq!(first("a /* x; b"), "a /* x; b");
    assert_eq!(first("a -- x; b"), "a -- x; b");
}

/// Kết quả không bao giờ dài quá `MAX_ERROR_SQL` byte.
#[test]
fn first_statement_caps_at_max_bytes() {
    let long = "a".repeat(MAX_ERROR_SQL + 100);
    assert_eq!(first_statement(long.as_bytes()).len(), MAX_ERROR_SQL);
    // `;` sau giới hạn thì không lấy
    let s = format!("{};", "a".repeat(MAX_ERROR_SQL));
    assert_eq!(first_statement(s.as_bytes()).len(), MAX_ERROR_SQL);
    // `;` ngay trong giới hạn
    let s = format!("{};x", "a".repeat(MAX_ERROR_SQL - 1));
    assert_eq!(first_statement(s.as_bytes()).len(), MAX_ERROR_SQL);
    // chuỗi dài vượt giới hạn cũng bị cắt
    let s = format!("'{}'; x", "a".repeat(MAX_ERROR_SQL + 10));
    assert_eq!(first_statement(s.as_bytes()).len(), MAX_ERROR_SQL);
}

/// Câu dài toàn ký tự nhiều byte: không cắt giữa ký tự, kết quả vẫn là UTF-8 hợp lệ và ≤ giới hạn.
#[test]
fn first_statement_cuts_on_utf8_boundary() {
    for ch in ["é", "あ", "😀"] {
        let s = ch.repeat(600);
        let out = first_statement(s.as_bytes());
        assert!(out.len() <= MAX_ERROR_SQL, "{ch}");
        assert!(!out.is_empty(), "{ch}");
        assert!(std::str::from_utf8(out).is_ok(), "{ch}");
    }
    // `é` 2 byte: 500 là ranh giới; "a" lệch 1 byte thì phải lùi 1
    let s = format!("a{}", "é".repeat(300));
    let out = first_statement(s.as_bytes());
    assert_eq!(out.len(), 499);
    assert!(std::str::from_utf8(out).is_ok());
}

/// `;` trước giới hạn thì cắt tại `;` dù sau đó có ký tự nhiều byte.
#[test]
fn first_statement_semicolon_before_limit_with_multibyte() {
    let s = format!("é;{}", "é".repeat(600));
    assert_eq!(first_statement(s.as_bytes()), "é;".as_bytes());
}

// ---- `next_statement`: trọn một câu, mỗi câu đúng một mục khi huỷ script ----

/// Gọi `next_statement` rồi đổi lại thành `String` để dễ so sánh trong test.
fn next(s: &str) -> String {
    String::from_utf8_lossy(next_statement(s.as_bytes())).into_owned()
}

/// Không có `;` (kể cả chuỗi/comment không đóng) thì lấy hết dù dài hơn mức cắt của câu lỗi,
/// không cắt giữa ký tự nhiều byte.
#[test]
fn next_statement_returns_a_long_statement_without_semicolon_whole() {
    for ch in ["é", "あ", "😀"] {
        let body = ch.repeat(600);
        for s in [
            format!("SELECT '{body}'"),
            format!("SELECT '{body}"),
            format!("SELECT 1 /* {body}"),
            format!("SELECT 1 -- {body}"),
            format!("a{body}"),
        ] {
            assert_eq!(next(&s), s, "{ch}");
        }
    }
}

/// Thân trigger có `;`: câu chỉ hết ở `END;`.
#[test]
fn next_statement_keeps_a_trigger_whole_up_to_end() {
    for head in [
        "CREATE TRIGGER tr",
        "CREATE TEMP TRIGGER tr",
        "create temporary trigger if not exists tr",
        " \n-- c;\n/* ; */ CREATE TRIGGER tr",
    ] {
        let trigger = format!("{head} AFTER INSERT ON t BEGIN DELETE FROM a; DELETE FROM b; END;");
        assert_eq!(next(&format!("{trigger} SELECT 1; SELECT 2")), trigger);
    }
}

/// `END` của `CASE`, `END;` trong chuỗi, identifier hay comment không đóng trigger.
#[test]
fn next_statement_is_not_fooled_by_end_inside_a_trigger_body() {
    for body in [
        "UPDATE a SET x = CASE WHEN 1 THEN 2 END; DELETE FROM b;",
        "INSERT INTO a VALUES('; END;'); DELETE FROM b;",
        "DELETE FROM [; END;]; DELETE FROM \"; END;\";",
        "DELETE FROM a; /* ; END; */ DELETE FROM b; -- ; END;\n",
    ] {
        let trigger = format!("CREATE TRIGGER tr AFTER INSERT ON t BEGIN {body} END;");
        assert_eq!(next(&format!("{trigger} SELECT 1")), trigger);
    }
}

/// Trigger cụt (chưa tới `END;`) hoặc `END` không có `;` thì lấy hết phần còn lại.
#[test]
fn next_statement_takes_the_rest_of_an_unfinished_trigger() {
    let head = "CREATE TRIGGER tr AFTER INSERT ON t BEGIN DELETE FROM a;";
    for s in [
        head.to_owned(),
        format!("{head} DELETE FROM b"),
        format!("{head} DELETE FROM b; END"),
        format!("{head} DELETE FROM 'b; END;"),
    ] {
        assert_eq!(next(&s), s);
    }
}

/// Hai trigger liền nhau: mỗi lần gọi trả đúng một trigger.
#[test]
fn next_statement_splits_consecutive_triggers() {
    let one = "CREATE TRIGGER a AFTER INSERT ON t BEGIN DELETE FROM x; DELETE FROM y; END;";
    let two = "CREATE TRIGGER b AFTER DELETE ON t BEGIN DELETE FROM x; DELETE FROM y; END;";
    let script = format!("{one}{two}");
    let first = next_statement(script.as_bytes());
    assert_eq!(first, one.as_bytes());
    assert_eq!(
        next_statement(&script.as_bytes()[first.len()..]),
        two.as_bytes()
    );
}

/// Câu không phải trigger vẫn cắt ở `;` đầu tiên, kể cả `BEGIN`, `END` của transaction.
#[test]
fn next_statement_still_cuts_other_statements_at_the_first_semicolon() {
    for (script, want) in [
        ("BEGIN; INSERT INTO t VALUES(1); END;", "BEGIN;"),
        ("BEGIN TRANSACTION; SELECT 1", "BEGIN TRANSACTION;"),
        ("END; SELECT 1", "END;"),
        (
            "CREATE TABLE trigger_log(a); END;",
            "CREATE TABLE trigger_log(a);",
        ),
        ("SELECT 'CREATE TRIGGER'; END;", "SELECT 'CREATE TRIGGER';"),
        (";SELECT 1", ";"),
        ("", ""),
        // byte NUL: không kiểm được trọn câu thì dừng ở `;`, không panic
        ("SELECT 1\0x; SELECT 2;", "SELECT 1\0x;"),
    ] {
        assert_eq!(next(script), want, "{script:?}");
    }
}

/// NUL ở câu sau không làm trigger đứng trước bị cắt giữa thân; vòng tách như `cancel_rest` vẫn
/// tiến và đi hết script.
#[test]
fn next_statement_with_a_later_nul_keeps_the_earlier_trigger_whole() {
    let trigger = "CREATE TRIGGER tr AFTER INSERT ON t BEGIN DELETE FROM a; DELETE FROM b; END;";
    let script = format!("{trigger}\0;SELECT '\0';\0");
    let mut rest = script.as_bytes();
    let mut parts = Vec::new();
    while !rest.is_empty() {
        let one = next_statement(rest);
        assert!(!one.is_empty(), "{parts:?}");
        parts.push(String::from_utf8_lossy(one).into_owned());
        rest = &rest[one.len()..];
    }
    assert_eq!(parts, [trigger, "\0;", "SELECT '\0';", "\0"]);
}

/// Câu lỗi hiển thị (`first_statement`) không nối thân trigger và vẫn ≤ 500 byte.
#[test]
fn first_statement_does_not_join_a_trigger_body() {
    let head = "CREATE TRIGGER tr AFTER INSERT ON t BEGIN DELETE FROM a;";
    assert_eq!(first(&format!("{head} DELETE FROM b; END;")), head);
    let long = format!(
        "CREATE TRIGGER tr AFTER INSERT ON t BEGIN DELETE FROM a WHERE x = '{}'; END;",
        "x".repeat(MAX_ERROR_SQL)
    );
    assert_eq!(first_statement(long.as_bytes()).len(), MAX_ERROR_SQL);
}
