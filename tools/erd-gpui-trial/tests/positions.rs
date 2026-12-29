//! U11 bước 6a: `positions::parse_positions`.

mod fixtures;

use erd_gpui_trial::erd::Rect;
use erd_gpui_trial::erd::layout::node_size;
use erd_gpui_trial::erd::positions::{Positions, parse_positions};
use erd_gpui_trial::schema::Schema;
use erd_gpui_trial::theme::UiSize;
use fixtures::{schema, table};
use serde_json::{Value, json};

/// Thứ tự trong schema: orders (1 cột), users (2 cột), đơn_hàng (5 cột).
fn three_tables() -> Schema {
    schema(
        vec![
            table("orders", &["id"]),
            table("users", &["id", "name"]),
            table("đơn_hàng", &["a", "b", "c", "d", "e"]),
        ],
        vec![],
    )
}

fn entry(name: &str, columns: usize, (x, y): (f64, f64), size: UiSize) -> Value {
    let extent = node_size(columns, size);
    json!({"name": name, "x": x, "y": y, "width": extent.width, "height": extent.height})
}

/// Thứ tự trong JSON khác thứ tự schema.
fn document(size: UiSize) -> Value {
    json!({
        "tables": [
            entry("đơn_hàng", 5, (40.0, 600.0), size),
            entry("orders", 1, (-100.0, -50.0), size),
            entry("users", 2, (500.0, 20.0), size),
        ],
        "center": "users",
        "view": {"width": 1500.0, "height": 980.0},
    })
}

fn parsed(document: &Value, size: UiSize) -> Positions {
    parse_positions(&document.to_string(), &three_tables(), size)
        .unwrap_or_else(|reason| panic!("{reason}"))
}

/// `Err` là một dòng lý do.
#[track_caller]
fn rejected(json: &str, schema: &Schema) -> String {
    match parse_positions(json, schema, UiSize::Medium) {
        Ok(_) => panic!("phải lỗi: {json}"),
        Err(reason) => {
            assert!(
                !reason.trim().is_empty() && !reason.trim_end().contains('\n'),
                "lý do phải là một dòng: {reason:?}"
            );
            reason
        }
    }
}

#[track_caller]
fn rejected_naming(document: &Value, name: &str) {
    let reason = rejected(&document.to_string(), &three_tables());
    assert!(reason.contains(name), "lý do phải nêu {name}: {reason:?}");
}

#[track_caller]
fn assert_rect(got: Rect, (x, y): (f32, f32), columns: usize, size: UiSize) {
    let extent = node_size(columns, size);
    assert!(
        (got.x - x).abs() < 1e-3 && (got.y - y).abs() < 1e-3,
        "góc {got:?}, mong ({x}, {y})"
    );
    assert_eq!((got.width, got.height), (extent.width, extent.height));
}

#[test]
fn u11_b6a_rects_follow_the_schema_order_and_start_at_the_origin() {
    for size in [UiSize::Small, UiSize::Medium, UiSize::Large] {
        let got = parsed(&document(size), size);
        assert_eq!(got.rects.len(), 3);
        assert_rect(got.rects[0], (0.0, 0.0), 1, size);
        assert_rect(got.rects[1], (600.0, 70.0), 2, size);
        assert_rect(got.rects[2], (140.0, 650.0), 5, size);
    }
}

#[test]
fn u11_b6a_center_is_the_schema_index_and_view_is_read() {
    let mut doc = document(UiSize::Medium);
    let got = parsed(&doc, UiSize::Medium);
    assert_eq!(got.center, 1);
    assert_eq!((got.view_width, got.view_height), (1500.0, 980.0));

    doc["center"] = json!("đơn_hàng");
    assert_eq!(parsed(&doc, UiSize::Medium).center, 2);
}

/// `x` nhỏ nhất và `y` nhỏ nhất thuộc hai bảng khác nhau; toạ độ dương cũng dời về (0, 0).
#[test]
fn u11_b6a_the_shift_uses_the_bounding_box_of_all_tables() {
    let mut doc = document(UiSize::Medium);
    doc["tables"] = json!([
        entry("orders", 1, (100.0, 900.0), UiSize::Medium),
        entry("users", 2, (700.0, 300.0), UiSize::Medium),
        entry("đơn_hàng", 5, (400.0, 500.0), UiSize::Medium),
    ]);
    let got = parsed(&doc, UiSize::Medium);
    assert_rect(got.rects[0], (0.0, 600.0), 1, UiSize::Medium);
    assert_rect(got.rects[1], (600.0, 0.0), 2, UiSize::Medium);
    assert_rect(got.rects[2], (300.0, 200.0), 5, UiSize::Medium);
}

#[test]
fn u11_b6a_a_size_off_by_less_than_one_pixel_takes_node_size() {
    for key in ["width", "height"] {
        for delta in [0.9, -0.9] {
            let mut doc = document(UiSize::Medium);
            let value = doc["tables"][2][key].as_f64().expect("số");
            doc["tables"][2][key] = json!(value + delta);
            let got = parsed(&doc, UiSize::Medium);
            assert_rect(got.rects[1], (600.0, 70.0), 2, UiSize::Medium);
        }
    }
}

#[test]
fn u11_b6a_a_size_off_by_more_than_one_pixel_is_an_error() {
    for key in ["width", "height"] {
        for delta in [1.5, -1.5] {
            let mut doc = document(UiSize::Medium);
            let value = doc["tables"][2][key].as_f64().expect("số");
            doc["tables"][2][key] = json!(value + delta);
            rejected_naming(&doc, "users");
        }
    }
}

#[test]
fn u11_b6a_positions_of_another_ui_size_are_an_error() {
    let doc = document(UiSize::Large);
    rejected(&doc.to_string(), &three_tables());
}

#[test]
fn u11_b6a_a_missing_table_is_an_error() {
    let mut doc = document(UiSize::Medium);
    doc["tables"].as_array_mut().expect("mảng").remove(0);
    rejected_naming(&doc, "đơn_hàng");
}

#[test]
fn u11_b6a_an_extra_table_is_an_error() {
    let mut doc = document(UiSize::Medium);
    let extra = entry("ghost_table", 1, (0.0, 0.0), UiSize::Medium);
    doc["tables"].as_array_mut().expect("mảng").push(extra);
    rejected_naming(&doc, "ghost_table");
}

#[test]
fn u11_b6a_a_repeated_table_is_an_error() {
    let mut doc = document(UiSize::Medium);
    let repeated = doc["tables"][2].clone();
    doc["tables"].as_array_mut().expect("mảng").push(repeated);
    rejected_naming(&doc, "users");
}

#[test]
fn u11_b6a_an_unknown_center_is_an_error() {
    let mut doc = document(UiSize::Medium);
    doc["center"] = json!("ghost_table");
    rejected_naming(&doc, "ghost_table");
}

#[test]
fn u11_b6a_a_view_without_an_area_is_an_error() {
    for key in ["width", "height"] {
        for value in [0.0, -980.0] {
            let mut doc = document(UiSize::Medium);
            doc["view"][key] = json!(value);
            rejected(&doc.to_string(), &three_tables());
        }
    }
}

/// `1e999` tràn `f64`; `1e39` còn hữu hạn ở `f64` nhưng thành vô cực ở `f32`.
#[test]
fn u11_b6a_a_number_that_is_not_finite_is_an_error() {
    let text = document(UiSize::Medium).to_string();
    for (from, key) in [
        ("\"x\":500.0", "x"),
        ("\"y\":20.0", "y"),
        ("\"width\":1500.0", "width"),
        ("\"height\":980.0", "height"),
    ] {
        assert!(text.contains(from), "thiếu {from} trong {text}");
        for number in ["1e999", "-1e999", "1e39"] {
            let broken = text.replace(from, &format!("\"{key}\":{number}"));
            rejected(&broken, &three_tables());
        }
    }
}

#[test]
fn u11_b6a_broken_or_incomplete_json_is_an_error() {
    let text = document(UiSize::Medium).to_string();
    for broken in ["", "   ", "{", "null", "[]", "{}", &text[..text.len() - 1]] {
        rejected(broken, &three_tables());
    }
    for key in ["tables", "center", "view"] {
        let mut doc = document(UiSize::Medium);
        doc.as_object_mut().expect("object").remove(key);
        rejected(&doc.to_string(), &three_tables());
    }
}

#[test]
fn u11_b6a_an_empty_schema_has_no_center() {
    let doc = json!({"tables": [], "center": "t1", "view": {"width": 1.0, "height": 1.0}});
    rejected(&doc.to_string(), &Schema::default());
}
