//! Test của `drivers::commit`: dựng câu thuần (N5), không chạm database.

use super::*;
use serde_json::json;

fn q(s: &str) -> String {
    format!("\"{}\"", s.replace('"', "\"\""))
}

fn col(name: &str, ty: &str, pk: i64) -> ColumnInfo {
    ColumnInfo {
        cid: 0,
        name: name.to_owned(),
        ty: ty.to_owned(),
        not_null: false,
        default_value: None,
        pk,
    }
}

fn table() -> Vec<ColumnInfo> {
    vec![
        col("id", "INTEGER", 1),
        col("name", "TEXT", 0),
        col("data", "BLOB", 0),
    ]
}

fn params(v: serde_json::Value) -> CommitParams {
    let mut base =
        json!({"connId": 1, "schema": "main", "table": "t", "columns": ["id", "name", "data"]});
    for (k, x) in v.as_object().unwrap() {
        base[k] = x.clone();
    }
    serde_json::from_value(base).unwrap()
}

fn text(s: &str) -> Param {
    Param::Text(s.to_owned())
}

#[test]
fn delete_then_update_then_insert_in_that_order() {
    let p = params(json!({
        "inserts": [[null, "n", null]],
        "updates": [{"original": ["1", "a", null], "changes": {"name": "b"}}],
        "deletes": [{"original": ["2", "x", null]}]
    }));
    let out = plan(Dialect::Sqlite, q, &p, &table()).unwrap();
    let kinds: Vec<_> = out.iter().map(|x| x.kind).collect();
    assert_eq!(kinds, ["delete", "update", "insert"]);
}

#[test]
fn quotes_each_dialect_placeholder() {
    let p = params(json!({
        "updates": [{"original": ["1", "a", null], "changes": {"name": "b"}}]
    }));
    let sqlite = plan(Dialect::Sqlite, q, &p, &table()).unwrap();
    assert_eq!(
        sqlite[0].sql,
        "UPDATE \"main\".\"t\" SET \"name\" = ? WHERE \"id\" = ?"
    );
    assert_eq!(sqlite[0].params, vec![text("b"), text("1")]);

    let my = plan(Dialect::MySql, q, &p, &table()).unwrap();
    assert!(my[0].sql.contains("SET \"name\" = ? WHERE \"id\" = ?"));

    let pg = plan(Dialect::Postgres, q, &p, &table()).unwrap();
    assert_eq!(
        pg[0].sql,
        "UPDATE \"main\".\"t\" SET \"name\" = CAST($1 AS TEXT) WHERE \"id\" = CAST($2 AS INTEGER)"
    );

    let ms = plan(Dialect::SqlServer, q, &p, &table()).unwrap();
    assert!(ms[0].sql.contains("SET \"name\" = @P1 WHERE \"id\" = @P2"));
}

#[test]
fn identifier_quote_is_the_driver_one() {
    let p = params(json!({"deletes": [{"original": ["1", "a", null]}]}));
    let out = plan(Dialect::Sqlite, |s| format!("[{s}]"), &p, &table()).unwrap();
    assert_eq!(out[0].sql, "DELETE FROM [main].[t] WHERE [id] = ?");
}

#[test]
fn composite_primary_key_orders_by_pk_position() {
    let t = vec![
        col("b", "INTEGER", 1),
        col("a", "INTEGER", 2),
        col("v", "TEXT", 0),
    ];
    let p: CommitParams = serde_json::from_value(json!({
        "connId": 1, "schema": "s", "table": "t", "columns": ["a", "b", "v"],
        "deletes": [{"original": ["10", "20", "x"]}]
    }))
    .unwrap();
    let out = plan(Dialect::Sqlite, q, &p, &t).unwrap();
    assert_eq!(
        out[0].sql,
        "DELETE FROM \"s\".\"t\" WHERE \"b\" = ? AND \"a\" = ?"
    );
    assert_eq!(out[0].params, vec![text("20"), text("10")]);
    assert_eq!(out[0].key, "b=20, a=10");
}

#[test]
fn table_without_pk_uses_every_column_and_is_null_for_nulls() {
    let t = vec![col("a", "TEXT", 0), col("b", "TEXT", 0)];
    let p: CommitParams = serde_json::from_value(json!({
        "connId": 1, "schema": "s", "table": "t", "columns": ["a", "b"],
        "deletes": [{"original": ["x", null]}]
    }))
    .unwrap();
    let out = plan(Dialect::Sqlite, q, &p, &t).unwrap();
    assert_eq!(
        out[0].sql,
        "DELETE FROM \"s\".\"t\" WHERE \"a\" = ? AND \"b\" IS NULL"
    );
    assert_eq!(out[0].params, vec![text("x")]);
    assert_eq!(out[0].key, "a=x, b=NULL");
}

#[test]
fn key_columns_are_the_pk_present_in_columns() {
    // PK `id` không nằm trong `columns` -> coi như không có PK, dùng mọi cột.
    let p: CommitParams = serde_json::from_value(json!({
        "connId": 1, "schema": "main", "table": "t", "columns": ["name", "data"],
        "deletes": [{"original": ["a", null]}]
    }))
    .unwrap();
    let out = plan(Dialect::Sqlite, q, &p, &table()).unwrap();
    assert_eq!(
        out[0].sql,
        "DELETE FROM \"main\".\"t\" WHERE \"name\" = ? AND \"data\" IS NULL"
    );
}

#[test]
fn update_sets_follow_columns_order_not_map_order() {
    let p = params(json!({
        "updates": [{"original": ["1", "a", null], "changes": {"data": null, "name": "z"}}]
    }));
    let out = plan(Dialect::Sqlite, q, &p, &table()).unwrap();
    assert_eq!(
        out[0].sql,
        "UPDATE \"main\".\"t\" SET \"name\" = ?, \"data\" = ? WHERE \"id\" = ?"
    );
    assert_eq!(out[0].params, vec![text("z"), Param::Null, text("1")]);
}

#[test]
fn insert_lists_only_non_null_columns() {
    let p = params(json!({"inserts": [[null, "n", "0x0aff"]]}));
    let out = plan(Dialect::Sqlite, q, &p, &table()).unwrap();
    assert_eq!(
        out[0].sql,
        "INSERT INTO \"main\".\"t\" (\"name\", \"data\") VALUES (?, ?)"
    );
    assert_eq!(
        out[0].params,
        vec![text("n"), Param::Bytes(vec![0x0a, 0xff])]
    );
    assert_eq!(out[0].key, "name=n, data=0x0aff");
}

#[test]
fn insert_all_null_is_default_values_and_mysql_empty_list() {
    let p = params(json!({"inserts": [[null, null, null]]}));
    let out = plan(Dialect::Sqlite, q, &p, &table()).unwrap();
    assert_eq!(out[0].sql, "INSERT INTO \"main\".\"t\" DEFAULT VALUES");
    assert_eq!(out[0].key, "DEFAULT VALUES");
    assert!(out[0].params.is_empty());
    let my = plan(Dialect::MySql, q, &p, &table()).unwrap();
    assert_eq!(my[0].sql, "INSERT INTO \"main\".\"t\" () VALUES ()");
}

#[test]
fn postgres_binary_is_text_with_backslash_x() {
    let p = params(json!({"inserts": [[null, null, "0x0aff"]]}));
    let t = vec![
        col("id", "int4", 1),
        col("name", "text", 0),
        col("data", "bytea", 0),
    ];
    let out = plan(Dialect::Postgres, q, &p, &t).unwrap();
    assert_eq!(
        out[0].sql,
        "INSERT INTO \"main\".\"t\" (\"data\") VALUES (CAST($1 AS bytea))"
    );
    assert_eq!(out[0].params, vec![text("\\x0aff")]);
}

#[test]
fn binary_detection_is_case_insensitive_and_covers_variants() {
    for ty in ["BLOB", "varbinary(10)", "BYTEA", "Image", "binary"] {
        assert!(is_binary(ty), "{ty}");
    }
    for ty in ["TEXT", "INTEGER", "varchar"] {
        assert!(!is_binary(ty), "{ty}");
    }
}

#[test]
fn invalid_hex_marks_the_statement_with_error_and_no_panic() {
    for bad in ["0xzz", "0x0", "0a", "", "0x0é", "0x"] {
        let p = params(json!({"inserts": [[null, null, bad]]}));
        let out = plan(Dialect::Sqlite, q, &p, &table()).unwrap();
        if bad == "0x" {
            // Rỗng sau tiền tố: 0 byte hợp lệ.
            assert!(out[0].error.is_none());
            assert_eq!(out[0].params, vec![Param::Bytes(vec![])]);
        } else {
            assert_eq!(
                out[0].error.as_deref(),
                Some("invalid hex value for column data"),
                "{bad:?}"
            );
        }
    }
}

#[test]
fn invalid_hex_error_does_not_leak_into_other_statements() {
    let p = params(json!({"inserts": [[null, null, "0xzz"], [null, "ok", null]]}));
    let out = plan(Dialect::Sqlite, q, &p, &table()).unwrap();
    assert!(out[0].error.is_some());
    assert!(out[1].error.is_none());
}

#[test]
fn hex_decoding_accepts_upper_prefix_and_digits() {
    assert_eq!(decode_hex("0X0Aff"), Some(vec![0x0a, 0xff]));
    assert_eq!(decode_hex("0x"), Some(vec![]));
    assert_eq!(decode_hex("0x0"), None);
    assert_eq!(decode_hex("ff"), None);
}

#[test]
fn key_clips_values_to_50_and_whole_to_200_with_ellipsis() {
    let long = "é".repeat(80);
    let p = params(json!({"deletes": [{"original": [long, "a", null]}]}));
    let out = plan(Dialect::Sqlite, q, &p, &table()).unwrap();
    // `id=` + 49 ký tự + `…`
    assert_eq!(out[0].key, format!("id={}…", "é".repeat(49)));

    let t: Vec<ColumnInfo> = (0..6).map(|i| col(&format!("c{i}"), "TEXT", 0)).collect();
    let names: Vec<String> = (0..6).map(|i| format!("c{i}")).collect();
    let row: Vec<String> = vec!["x".repeat(50); 6];
    let p: CommitParams = serde_json::from_value(json!({
        "connId": 1, "schema": "s", "table": "t", "columns": names,
        "deletes": [{"original": row}]
    }))
    .unwrap();
    let out = plan(Dialect::Sqlite, q, &p, &t).unwrap();
    assert_eq!(out[0].key.chars().count(), 200);
    assert!(out[0].key.ends_with('…'));
}

#[test]
fn key_of_exactly_fifty_chars_is_not_clipped() {
    assert_eq!(clip(&"a".repeat(50), 50), "a".repeat(50));
    assert_eq!(clip(&"a".repeat(51), 50).chars().count(), 50);
    assert_eq!(clip("", 50), "");
}

#[test]
fn invalid_requests() {
    let cases = [
        // columns rỗng
        json!({"columns": []}),
        // cột lạ
        json!({"columns": ["id", "nope"]}),
        // original sai độ dài
        json!({"deletes": [{"original": ["1"]}]}),
        json!({"updates": [{"original": ["1"], "changes": {"name": "x"}}]}),
        // insert sai độ dài
        json!({"inserts": [["1"]]}),
        // changes rỗng hoặc cột lạ
        json!({"updates": [{"original": ["1", "a", null], "changes": {}}]}),
        json!({"updates": [{"original": ["1", "a", null], "changes": {"zzz": "x"}}]}),
    ];
    for c in cases {
        let p = params(c.clone());
        let e = plan(Dialect::Sqlite, q, &p, &table()).unwrap_err();
        assert_eq!(e.code, INVALID_REQUEST, "{c}");
    }
}

#[test]
fn empty_change_set_plans_nothing() {
    let p = params(json!({}));
    assert!(plan(Dialect::Sqlite, q, &p, &table()).unwrap().is_empty());
}

#[test]
fn quote_escapes_table_and_schema_names() {
    let p: CommitParams = serde_json::from_value(json!({
        "connId": 1, "schema": "a\"b", "table": "t\"; DROP", "columns": ["id"],
        "deletes": [{"original": ["1"]}]
    }))
    .unwrap();
    let out = plan(Dialect::Sqlite, q, &p, &table()).unwrap();
    assert!(
        out[0]
            .sql
            .starts_with("DELETE FROM \"a\"\"b\".\"t\"\"; DROP\" WHERE")
    );
}

#[test]
fn values_never_appear_in_sql() {
    let p = params(
        json!({"updates": [{"original": ["1'; --", "a", null], "changes": {"name": "evil'"}}]}),
    );
    let out = plan(Dialect::Sqlite, q, &p, &table()).unwrap();
    assert!(!out[0].sql.contains("evil") && !out[0].sql.contains("--"));
}

#[test]
fn result_constructors_and_row_count_message() {
    let ok = CommitResult::committed(4);
    assert_eq!((ok.applied, ok.total, ok.transaction), (4, 4, true));
    assert!(ok.failure.is_none());
    let f = CommitFailure {
        kind: "update",
        key: "id=1".into(),
        message: "m".into(),
    };
    let rb = CommitResult::rolled_back(3, f);
    assert_eq!((rb.applied, rb.total, rb.transaction), (0, 3, true));
    assert_eq!(rb.failure.unwrap().kind, "update");
    assert_eq!(row_count_message(2), "expected 1 row, matched 2");
    assert_eq!(row_count_message(0), "expected 1 row, matched 0");
}

#[test]
fn planned_failure_copies_kind_and_key() {
    let p = params(json!({"deletes": [{"original": ["7", "a", null]}]}));
    let out = plan(Dialect::Sqlite, q, &p, &table()).unwrap();
    let f = out[0].failure("boom");
    assert_eq!(
        (f.kind, f.key.as_str(), f.message.as_str()),
        ("delete", "id=7", "boom")
    );
}

// N6b: SQL Server ghi NULL bằng từ khoá trong câu, không tham số; `@Pn` sau đó liên tục.
#[test]
fn sqlserver_set_null_is_keyword_and_placeholders_stay_contiguous() {
    let p = params(json!({
        "updates": [{"original": ["1", "a", null], "changes": {"name": null, "data": "0x0a"}}]
    }));
    let out = plan(Dialect::SqlServer, q, &p, &table()).unwrap();
    assert_eq!(
        out[0].sql,
        "UPDATE \"main\".\"t\" SET \"name\" = NULL, \"data\" = @P1 WHERE \"id\" = @P2"
    );
    assert_eq!(out[0].params, vec![Param::Bytes(vec![0x0a]), text("1")]);
    assert!(!out[0].sql.contains("@P3"));
}

#[test]
fn postgres_null_keeps_cast_and_null_param_and_sqlite_mysql_unchanged() {
    let p = params(json!({
        "updates": [{"original": ["1", "a", null], "changes": {"data": null}}]
    }));
    let pg = plan(Dialect::Postgres, q, &p, &table()).unwrap();
    assert!(
        pg[0].sql.contains("SET \"data\" = CAST($1 AS BLOB)"),
        "{}",
        pg[0].sql
    );
    assert_eq!(pg[0].params[0], Param::Null);
    for d in [Dialect::Sqlite, Dialect::MySql] {
        let out = plan(d, q, &p, &table()).unwrap();
        assert_eq!(out[0].params[0], Param::Null);
        assert!(out[0].sql.contains("SET \"data\" = ?"));
    }
}

#[test]
fn integral_text_strips_only_all_zero_fraction() {
    for (i, o) in [
        ("2.0", "2"),
        ("2.", "2"),
        ("-3.00", "-3"),
        ("+4.0", "+4"),
        ("10.000", "10"),
    ] {
        assert_eq!(integral_text(i), o, "{i}");
    }
    for v in [
        "2.5", "1e0", " 2.0", "2.0 ", ".0", "abc", "", "2", "2.05", "--2.0", "2.0.0", "-.0",
    ] {
        assert_eq!(integral_text(v), v, "{v:?}");
    }
}

#[test]
fn is_integer_by_dialect() {
    for t in ["tinyint", "smallint", "int", "bigint", "INT", "BigInt"] {
        assert!(is_integer(Dialect::SqlServer, t), "{t}");
    }
    for t in ["integer", "decimal(10,0)", "nvarchar(10)", "bit"] {
        assert!(!is_integer(Dialect::SqlServer, t), "{t}");
    }
    for t in ["smallint", "integer", "bigint", "INTEGER"] {
        assert!(is_integer(Dialect::Postgres, t), "{t}");
    }
    for t in ["int", "int4", "integer[]", "numeric", "text"] {
        assert!(!is_integer(Dialect::Postgres, t), "{t}");
    }
    for d in [Dialect::Sqlite, Dialect::MySql] {
        for t in ["INTEGER", "int", "bigint", "smallint"] {
            assert!(!is_integer(d, t), "{t}");
        }
    }
}

#[test]
fn postgres_integer_values_are_normalised_in_set_and_where() {
    let cols = vec![
        col("id", "integer", 1),
        col("qty", "integer", 0),
        col("name", "text", 0),
    ];
    let p = params(json!({
        "columns": ["id", "qty", "name"],
        "updates": [{"original": ["1.0", "1", "x"], "changes": {"qty": "4.0", "name": "2.0"}}]
    }));
    let out = plan(Dialect::Postgres, q, &p, &cols).unwrap();
    assert!(
        out[0].sql.contains("SET \"qty\" = CAST($1 AS integer)"),
        "{}",
        out[0].sql
    );
    assert_eq!(out[0].params[0], text("4"));
    assert_eq!(out[0].params[1], text("2.0"));
    assert_eq!(out[0].params[2], text("1"));
    // Kiểu mảng/numeric không chuẩn hoá.
    let cols = vec![
        col("id", "integer", 1),
        col("a", "integer[]", 0),
        col("n", "numeric", 0),
    ];
    let p = params(json!({
        "columns": ["id", "a", "n"],
        "updates": [{"original": ["1", null, null], "changes": {"a": "2.0", "n": "2.0"}}]
    }));
    let out = plan(Dialect::Postgres, q, &p, &cols).unwrap();
    assert_eq!(out[0].params[0], text("2.0"));
    assert_eq!(out[0].params[1], text("2.0"));
}

#[test]
fn sqlserver_integer_values_and_insert_normalised_sqlite_mysql_untouched() {
    let cols = vec![col("id", "int", 1), col("qty", "bigint", 0)];
    let p = params(json!({
        "columns": ["id", "qty"],
        "inserts": [["5.0", "6.00"]]
    }));
    let ms = plan(Dialect::SqlServer, q, &p, &cols).unwrap();
    assert_eq!(ms[0].params, vec![text("5"), text("6")]);
    let cols = vec![col("id", "INTEGER", 1), col("qty", "int", 0)];
    for d in [Dialect::Sqlite, Dialect::MySql] {
        let out = plan(d, q, &p, &cols).unwrap();
        assert_eq!(out[0].params, vec![text("5.0"), text("6.00")]);
    }
}

/// SQL của UPDATE một cột `ty` với giá trị `value` (cột `id` PK integer).
fn set_sql(d: Dialect, ty: &str, value: &str) -> (String, Param) {
    let cols = vec![col("id", "integer", 1), col("v", ty, 0)];
    let p = params(json!({
        "columns": ["id", "v"],
        "updates": [{"original": ["1", null], "changes": {"v": value}}]
    }));
    let out = plan(d, q, &p, &cols).unwrap();
    let first = match &out[0].params[0] {
        Param::Text(t) => Param::Text(t.clone()),
        _ => Param::Null,
    };
    (out[0].sql.clone(), first)
}

// N16: Postgres bỏ độ dài của kiểu cắt chuỗi, giữ phần còn lại.
#[test]
fn postgres_cast_drops_length_of_varchar_char_and_bit_only() {
    let cases = [
        ("character varying(5)", "character varying"),
        ("character(3)", "bpchar"),
        ("bit(4)", "bit varying"),
        ("bit varying(8)", "bit varying"),
        ("character varying(5)[]", "character varying[]"),
        ("character(3)[]", "bpchar[]"),
        ("bit(4)[]", "bit varying[]"),
        ("numeric(10,2)", "numeric(10,2)"),
        (
            "timestamp(3) without time zone",
            "timestamp(3) without time zone",
        ),
        ("time(0) with time zone", "time(0) with time zone"),
        ("interval day to second(3)", "interval day to second(3)"),
        ("character varying", "character varying"),
        ("text", "text"),
        ("integer[]", "integer[]"),
        ("\"MyEnum\"", "\"MyEnum\""),
    ];
    for (ty, want) in cases {
        let (sql, params) = set_sql(Dialect::Postgres, ty, "abc");
        assert!(
            sql.contains(&format!("SET \"v\" = CAST($1 AS {want})")),
            "{ty} -> {sql}"
        );
        assert_eq!(params, text("abc"), "{ty}");
    }
}

// N16: cột ở WHERE (không PK) cũng dùng tên kiểu đã bỏ độ dài.
#[test]
fn postgres_where_on_char_column_uses_bpchar_cast() {
    let cols = vec![col("c", "character(3)", 0), col("b", "bit(4)", 0)];
    let p = params(json!({
        "columns": ["c", "b"],
        "deletes": [{"original": ["xy ", "1010"]}]
    }));
    let out = plan(Dialect::Postgres, q, &p, &cols).unwrap();
    assert!(out[0].sql.contains("CAST($1 AS bpchar)"), "{}", out[0].sql);
    assert!(
        out[0].sql.contains("CAST($2 AS bit varying)"),
        "{}",
        out[0].sql
    );
}

// N17: SQLite cột không khai báo kiểu: số dạng chuẩn dùng CAST AS NUMERIC.
#[test]
fn sqlite_untyped_column_casts_canonical_numbers_only() {
    for v in ["5", "-12", "1.5", "0.25", "0", "-0.5"] {
        let (sql, params) = set_sql(Dialect::Sqlite, "", v);
        assert!(
            sql.contains("SET \"v\" = CAST(? AS NUMERIC)"),
            "{v} -> {sql}"
        );
        assert_eq!(params, text(v), "{v}");
    }
    for v in [
        "abc",
        "007",
        "+5",
        " 5",
        "1e3",
        ".5",
        "5.",
        "99999999999999999999",
        "",
        "-0",
        "NaN",
        "inf",
    ] {
        let (sql, _) = set_sql(Dialect::Sqlite, "", v);
        assert!(sql.contains("SET \"v\" = ?"), "{v:?} -> {sql}");
        assert!(!sql.contains("CAST"), "{v:?} -> {sql}");
    }
}

#[test]
fn sqlite_typed_columns_and_mysql_untyped_keep_plain_placeholder() {
    for ty in ["INTEGER", "TEXT", "REAL", "NUMERIC", "BLOB"] {
        let (sql, params) = set_sql(Dialect::Sqlite, ty, "5");
        assert!(sql.contains("SET \"v\" = ?"), "{ty} -> {sql}");
        assert!(!sql.contains("CAST"), "{ty} -> {sql}");
        // BLOB đổi thành tham số nhị phân nên chỉ kiểm giá trị chữ cho các kiểu còn lại.
        if ty != "BLOB" {
            assert_eq!(params, text("5"), "{ty}");
        }
    }
    let (sql, _) = set_sql(Dialect::MySql, "", "5");
    assert!(!sql.contains("CAST"), "{sql}");
}

// N17: cột không kiểu ở WHERE cũng ép số.
#[test]
fn sqlite_untyped_column_in_where_casts_canonical_original() {
    let cols = vec![col("id", "", 1), col("name", "", 0)];
    let p = params(json!({
        "columns": ["id", "name"],
        "updates": [{"original": ["1", "007"], "changes": {"name": "b"}}]
    }));
    let out = plan(Dialect::Sqlite, q, &p, &cols).unwrap();
    assert!(
        out[0].sql.contains("\"id\" = CAST(? AS NUMERIC)"),
        "{}",
        out[0].sql
    );
    assert!(out[0].sql.contains("\"name\" = ?"), "{}", out[0].sql);
}
