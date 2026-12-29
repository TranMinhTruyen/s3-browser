//! U12 bước 2: `from_metadata` đọc nguyên văn output `schemaMetadata` của native; PERF-U12-01.

use std::hint::black_box;
use std::time::{Duration, Instant};

use erd_gpui_trial::erd::graph::build_graph;
use erd_gpui_trial::schema::metadata::from_metadata;
use erd_gpui_trial::schema::{Column, FkAction, ForeignKey, Schema, Table};
use serde_json::{Value, json};

fn parsed(document: &Value, schema: &str) -> Schema {
    from_metadata(&document.to_string(), schema).unwrap_or_else(|reason| panic!("{reason}"))
}

fn column(name: &str, not_null: bool, pk: i64) -> Value {
    json!({"name": name, "type": "int4", "notNull": not_null, "pk": pk})
}

fn table(name: &str, columns: Value, foreign_keys: Value) -> Value {
    json!({"name": name, "view": false, "columns": columns, "foreignKeys": foreign_keys})
}

fn foreign_key(columns: &[&str], ref_schema: &str, ref_table: &str, refs: &[&str]) -> Value {
    json!({
        "name": "fk_user",
        "columns": columns,
        "refSchema": ref_schema,
        "refTable": ref_table,
        "refColumns": refs,
    })
}

fn public(tables: Value) -> Value {
    json!({"schemas": [{"name": "public", "tables": tables}], "commands": null})
}

fn wanted_column(name: &str, not_null: bool, is_pk: bool, is_fk: bool) -> Column {
    Column {
        name: name.to_string(),
        data_type: "int4".to_string(),
        not_null,
        is_pk,
        is_fk,
    }
}

fn strings(values: &[&str]) -> Vec<String> {
    values.iter().map(|value| value.to_string()).collect()
}

/// Bảng và cột giữ thứ tự của JSON, không sắp theo tên.
#[test]
fn u12_b2_two_tables_and_one_foreign_key() {
    let doc = public(json!([
        table(
            "orders",
            json!([column("user_id", false, 0), column("id", true, 1)]),
            json!([foreign_key(&["user_id"], "public", "users", &["id"])]),
        ),
        table("users", json!([column("id", true, 1)]), json!([])),
    ]));
    let wanted = Schema {
        tables: vec![
            Table {
                name: "orders".to_string(),
                columns: vec![
                    wanted_column("user_id", false, false, true),
                    wanted_column("id", true, true, false),
                ],
            },
            Table {
                name: "users".to_string(),
                columns: vec![wanted_column("id", true, true, false)],
            },
        ],
        foreign_keys: vec![ForeignKey {
            name: "fk_user".to_string(),
            source_table: "orders".to_string(),
            source_columns: strings(&["user_id"]),
            target_table: "users".to_string(),
            target_columns: strings(&["id"]),
            on_delete: FkAction::NoAction,
            on_update: FkAction::NoAction,
        }],
    };
    assert_eq!(parsed(&doc, "public"), wanted);
}

#[test]
fn u12_b2_views_are_left_out() {
    let mut view = table("v_orders", json!([column("id", false, 0)]), json!([]));
    view["view"] = json!(true);
    let doc = public(json!([
        view,
        table("orders", json!([column("id", true, 1)]), json!([])),
    ]));
    let got = parsed(&doc, "public");
    let names: Vec<_> = got.tables.iter().map(|t| t.name.as_str()).collect();
    assert_eq!(names, ["orders"]);
}

#[test]
fn u12_b2_pk_position_and_not_null_come_from_the_data() {
    let doc = public(json!([table(
        "t",
        json!([
            column("a", false, 0),
            column("b", false, 1),
            column("c", true, 2)
        ]),
        json!([]),
    )]));
    let got = parsed(&doc, "public");
    let flags: Vec<_> = got.tables[0]
        .columns
        .iter()
        .map(|c| (c.is_pk, c.not_null, c.is_fk))
        .collect();
    assert_eq!(
        flags,
        [
            (false, false, false),
            (true, false, false),
            (true, true, false)
        ]
    );
}

/// Cột trùng tên ở bảng không có FK không bị đánh dấu.
#[test]
fn u12_b2_a_composite_key_marks_only_the_columns_of_its_own_table() {
    let columns = json!([
        column("a_ref", false, 0),
        column("b_ref", false, 0),
        column("note", false, 0)
    ]);
    let doc = public(json!([
        table(
            "child",
            columns.clone(),
            json!([foreign_key(
                &["b_ref", "a_ref"],
                "public",
                "parent",
                &["k2", "k1"]
            )]),
        ),
        table("other", columns, json!([])),
    ]));
    let got = parsed(&doc, "public");
    let marked =
        |table: usize| -> Vec<bool> { got.tables[table].columns.iter().map(|c| c.is_fk).collect() };
    assert_eq!(marked(0), [true, true, false]);
    assert_eq!(marked(1), [false, false, false]);
    assert_eq!(got.foreign_keys[0].source_columns, ["b_ref", "a_ref"]);
    assert_eq!(got.foreign_keys[0].target_columns, ["k2", "k1"]);
}

#[test]
fn u12_b2_a_reference_into_another_schema_keeps_its_name_and_draws_no_edge() {
    let doc = public(json!([
        table(
            "orders",
            json!([column("user_id", false, 0)]),
            json!([foreign_key(&["user_id"], "other", "users", &["id"])]),
        ),
        table("users", json!([column("id", true, 1)]), json!([])),
    ]));
    let got = parsed(&doc, "public");
    assert_eq!(got.foreign_keys.len(), 1);
    assert_eq!(got.foreign_keys[0].target_table, "other.users");
    assert!(build_graph(&got).edges.is_empty());
}

#[test]
fn u12_b2_an_empty_or_missing_ref_schema_gives_the_bare_table_name() {
    let mut without = foreign_key(&["user_id"], "public", "users", &["id"]);
    without.as_object_mut().expect("object").remove("refSchema");
    for fk in [foreign_key(&["user_id"], "", "users", &["id"]), without] {
        let doc = public(json!([table(
            "orders",
            json!([column("user_id", false, 0)]),
            json!([fk]),
        )]));
        assert_eq!(parsed(&doc, "public").foreign_keys[0].target_table, "users");
    }
}

#[test]
fn u12_b2_a_key_without_ref_columns_still_builds_a_graph() {
    let mut missing = foreign_key(&["user_id"], "public", "users", &[]);
    missing
        .as_object_mut()
        .expect("object")
        .remove("refColumns");
    for fk in [foreign_key(&["user_id"], "public", "users", &[]), missing] {
        let doc = public(json!([
            table("orders", json!([column("user_id", false, 0)]), json!([fk])),
            table("users", json!([column("id", true, 1)]), json!([])),
        ]));
        let got = parsed(&doc, "public");
        assert!(got.foreign_keys[0].target_columns.is_empty());
        build_graph(&got);
    }
}

/// `view`, `pk`, `foreignKeys` thiếu thì lấy false, 0, rỗng; khoá lạ bỏ qua.
#[test]
fn u12_b2_missing_optional_keys_and_unknown_keys() {
    let doc = json!({
        "extra": 1,
        "schemas": [{"name": "public", "owner": "x", "tables": [{
            "name": "t",
            "comment": null,
            "columns": [{"name": "id", "type": "int4", "notNull": true, "default": "1"}],
        }]}],
    });
    let wanted = Schema {
        tables: vec![Table {
            name: "t".to_string(),
            columns: vec![wanted_column("id", true, false, false)],
        }],
        foreign_keys: vec![],
    };
    assert_eq!(parsed(&doc, "public"), wanted);
}

#[test]
fn u12_b2_only_the_schema_with_the_same_name_is_read() {
    let doc = json!({"schemas": [
        {"name": "Public", "tables": [table("upper", json!([]), json!([]))]},
        {"name": "Dữ liệu", "tables": [table("khách_hàng 🚀", json!([]), json!([]))]},
    ]});
    let got = parsed(&doc, "Dữ liệu");
    assert_eq!(got.tables.len(), 1);
    assert_eq!(got.tables[0].name, "khách_hàng 🚀");
    assert!(got.tables[0].columns.is_empty());
    assert_eq!(parsed(&doc, "public"), Schema::default());
}

#[test]
fn u12_b2_no_schema_or_no_table_gives_an_empty_schema() {
    assert_eq!(parsed(&json!({"schemas": []}), "public"), Schema::default());
    assert_eq!(parsed(&public(json!([])), "public"), Schema::default());
}

#[test]
fn u12_b2_broken_json_is_an_error() {
    let text = public(json!([table(
        "t",
        json!([column("id", true, 1)]),
        json!([])
    )]))
    .to_string();
    for broken in [
        "",
        "  ",
        "{",
        "null",
        "not json",
        r#"{"schemas":5}"#,
        &text[..text.len() - 1],
    ] {
        match from_metadata(broken, "public") {
            Ok(got) => panic!("{broken:?}: phải lỗi, nhận {got:?}"),
            Err(reason) => assert!(
                !reason.trim().is_empty() && !reason.trim_end().contains('\n'),
                "{broken:?}: lý do phải là một dòng: {reason:?}"
            ),
        }
    }
}

#[test]
#[cfg_attr(debug_assertions, ignore = "mốc chỉ áp dụng cho bản release")]
fn perf_u12_01_2000_tables_and_75000_columns_within_1_second() {
    let tables: Vec<Value> = (0..2000)
        .map(|index| {
            let columns: Vec<Value> = (0..37 + index % 2)
                .map(|c| column(&format!("column_{c}"), c == 0, i64::from(c == 0)))
                .collect();
            let target = format!("table_{}", (index + 1) % 2000);
            table(
                &format!("table_{index}"),
                json!(columns),
                json!([foreign_key(&["column_1"], "public", &target, &["column_0"])]),
            )
        })
        .collect();
    let text = public(json!(tables)).to_string();
    // Lấy lần nhanh nhất để máy đang tải không làm test fail giả.
    let (best, got) = (0..3)
        .map(|_| {
            let start = Instant::now();
            let got = from_metadata(black_box(&text), "public").expect("JSON hợp lệ");
            (start.elapsed(), got)
        })
        .min_by_key(|(elapsed, _)| *elapsed)
        .expect("3 lần đo");
    assert_eq!(got.tables.len(), 2000);
    assert_eq!(got.foreign_keys.len(), 2000);
    let columns: usize = got.tables.iter().map(|t| t.columns.len()).sum();
    assert_eq!(columns, 75_000);
    assert!(best < Duration::from_secs(1), "from_metadata mất {best:?}");
}
