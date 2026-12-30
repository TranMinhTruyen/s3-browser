//! U3 bước 9: `Selection`, `fit`, `focus_table`, `focus_foreign_key`.

mod fixtures;
mod ui;

use erd_gpui_trial::erd::selection::{Focus, Selection, fit, focus_foreign_key, focus_table};
use erd_gpui_trial::erd::table_node::DETAIL_MIN_ZOOM;
use erd_gpui_trial::erd::{Extent, Rect};
use fixtures::rect;
use ui::assert_px;

const VIEWPORT: Extent = Extent {
    width: 800.0,
    height: 600.0,
};
const WIDE_VIEWPORT: Extent = Extent {
    width: 1200.0,
    height: 800.0,
};

fn assert_focus(focus: Focus, center: (f32, f32), zoom: f32, label: &str) {
    assert_px(focus.center.x, center.0, &format!("{label} x"));
    assert_px(focus.center.y, center.1, &format!("{label} y"));
    assert_px(focus.zoom, zoom, &format!("{label} zoom"));
}

/// Cả khung `target` nằm trong khung nhìn khi đặt theo `focus`.
fn assert_in_view(focus: Focus, target: Rect, viewport: Extent) {
    let (half_w, half_h) = (
        viewport.width / focus.zoom / 2.0,
        viewport.height / focus.zoom / 2.0,
    );
    assert!(
        target.x >= focus.center.x - half_w
            && target.x + target.width <= focus.center.x + half_w
            && target.y >= focus.center.y - half_h
            && target.y + target.height <= focus.center.y + half_h,
        "{target:?} ngoài khung nhìn của {focus:?}"
    );
}

#[test]
fn u3_b9_selection_defaults_to_none() {
    assert_eq!(Selection::default(), Selection::None);
}

#[test]
fn u3_b9_fit_takes_the_tighter_axis_with_margin() {
    let by_width = fit(rect(100.0, 200.0, 1000.0, 500.0), VIEWPORT, 0.05, 1.0);
    assert_focus(by_width, (600.0, 450.0), 0.72, "theo chiều rộng");
    let by_height = fit(rect(-500.0, -1000.0, 500.0, 1000.0), VIEWPORT, 0.05, 1.0);
    assert_focus(by_height, (-250.0, -500.0), 0.54, "theo chiều cao");
}

#[test]
fn u3_b9_fit_is_capped_by_max_zoom_and_zoom_range() {
    let small = rect(0.0, 0.0, 100.0, 100.0);
    assert_focus(fit(small, VIEWPORT, 0.05, 1.0), (50.0, 50.0), 1.0, "max 1");
    assert_focus(
        fit(small, VIEWPORT, 0.05, 1.5),
        (50.0, 50.0),
        1.5,
        "max 1.5",
    );
    assert_focus(
        fit(small, VIEWPORT, 0.05, 10.0),
        (50.0, 50.0),
        2.0,
        "trần 2",
    );
    let huge = rect(0.0, 0.0, 100_000.0, 50_000.0);
    assert_focus(
        fit(huge, VIEWPORT, 0.05, 1.0),
        (50_000.0, 25_000.0),
        0.1,
        "sàn 0.1",
    );
}

#[test]
fn u3_b9_focus_table_centers_and_raises_zoom_to_detail_level() {
    let node = rect(100.0, 200.0, 256.0, 80.0);
    let detail = DETAIL_MIN_ZOOM;
    for (zoom, want) in [
        (0.1, detail),
        (detail - 0.01, detail),
        (detail, detail),
        (1.0, 1.0),
        (2.0, 2.0),
    ] {
        assert_focus(focus_table(node, zoom), (228.0, 240.0), want, "table");
    }
}

#[test]
fn u3_b9_focus_foreign_key_shows_two_far_tables() {
    let source = rect(0.0, 0.0, 256.0, 100.0);
    let target = rect(3000.0, 2000.0, 256.0, 100.0);
    // margin 1/22 mỗi bên: còn 10/11 khung nhìn.
    let zoom = 1200.0 * (10.0 / 11.0) / 3256.0;
    for (from, to) in [(source, target), (target, source)] {
        let focus = focus_foreign_key(from, to, WIDE_VIEWPORT, 1.0);
        assert_focus(focus, (1628.0, 1050.0), zoom, "xa nhau");
        assert_in_view(focus, source, WIDE_VIEWPORT);
        assert_in_view(focus, target, WIDE_VIEWPORT);
    }
}

#[test]
fn u3_b9_focus_foreign_key_zoom_cap_is_current_zoom_or_1() {
    let source = rect(0.0, 0.0, 100.0, 100.0);
    let target = rect(200.0, 0.0, 100.0, 100.0);
    for (zoom, want) in [(0.1, 1.0), (1.0, 1.0), (1.5, 1.5), (2.0, 2.0)] {
        let focus = focus_foreign_key(source, target, WIDE_VIEWPORT, zoom);
        assert_focus(focus, (150.0, 50.0), want, &format!("zoom {zoom}"));
    }
}

#[test]
fn u3_b9_focus_foreign_key_of_a_self_reference() {
    let node = rect(300.0, 100.0, 256.0, 400.0);
    let focus = focus_foreign_key(node, node, WIDE_VIEWPORT, 0.5);
    assert_focus(focus, (428.0, 300.0), 1.0, "tự trỏ");
    assert_in_view(focus, node, WIDE_VIEWPORT);
}
