//! U11 bước 2: `visible_rows`, PERF-U11-01.

use std::ops::Range;

use erd_gpui_trial::erd::layout::row_center;
use erd_gpui_trial::erd::table_node::visible_rows;
use erd_gpui_trial::theme::{UiSize, rem};

const SIZES: [UiSize; 3] = [UiSize::Small, UiSize::Medium, UiSize::Large];

fn assert_empty(rows: Range<usize>, columns: usize, case: &str) {
    assert_eq!(rows.start, rows.end, "{case}: {rows:?}");
    assert!(rows.end <= columns, "{case}: {rows:?}");
}

#[test]
fn u11_b2_rows_of_a_node_at_the_top_edge() {
    assert_eq!(visible_rows(0.0, 1.0, 1000.0, 200, UiSize::Medium), 0..41);
    assert_eq!(visible_rows(0.0, 1.0, 1000.0, 200, UiSize::Small), 0..47);
    assert_eq!(visible_rows(0.0, 1.0, 1000.0, 200, UiSize::Large), 0..36);
}

#[test]
fn u11_b2_rows_of_a_node_scrolled_above_the_view() {
    assert_eq!(
        visible_rows(-1000.0, 1.0, 1000.0, 200, UiSize::Medium),
        40..82
    );
}

#[test]
fn u11_b2_row_height_and_header_follow_zoom() {
    assert_eq!(visible_rows(0.0, 0.5, 1000.0, 200, UiSize::Medium), 0..82);
    assert_eq!(visible_rows(0.0, 2.0, 1000.0, 200, UiSize::Medium), 0..20);
}

#[test]
fn u11_b2_range_is_clamped_to_the_column_count() {
    assert_eq!(visible_rows(0.0, 1.0, 1000.0, 5, UiSize::Medium), 0..5);
    assert_eq!(visible_rows(0.0, 1.0, 1000.0, 1, UiSize::Medium), 0..1);
}

#[test]
fn u11_b2_no_visible_row_gives_an_empty_range() {
    for (node_top, columns) in [(0.0, 0), (2000.0, 200), (-5000.0, 200)] {
        let rows = visible_rows(node_top, 1.0, 1000.0, columns, UiSize::Medium);
        assert_empty(rows, columns, &format!("node_top {node_top}, {columns}"));
    }
}

/// `medium`, zoom 1: header 32 px, rows 24 px.
#[test]
fn u11_b2_rows_that_only_touch_the_view_edges_are_left_out() {
    let rows = |node_top| visible_rows(node_top, 1.0, 1000.0, 200, UiSize::Medium);
    // The first row starts exactly at the bottom edge, then one pixel above it.
    assert_empty(rows(968.0), 200, "row 0 at the bottom edge");
    assert_eq!(rows(967.0), 0..1);
    // Row 0 ends exactly at the top edge, then one pixel below it.
    assert_eq!(rows(-56.0).start, 1);
    assert_eq!(rows(-55.0).start, 0);
    // The last row ends exactly at the top edge, then one pixel below it.
    assert_empty(rows(-4832.0), 200, "last row at the top edge");
    assert_eq!(rows(-4831.0), 199..200);
}

/// Oracle from the geometry that edges use (`row_center`), so a skipped row would
/// show as a hole or an edge ending on nothing.
#[test]
fn u11_b2_range_matches_the_rows_that_edges_point_at() {
    const VIEW: f32 = 900.0;
    const COLUMNS: usize = 60;
    const SLACK: f32 = 0.01;

    for size in SIZES {
        for zoom in [0.3, 0.73, 1.0, 1.005, 2.0] {
            let half = rem(size, 0.75) * zoom;
            let total = rem(size, 2.0 + 1.5 * COLUMNS as f32) * zoom;
            let mut node_top = -total - 50.0;
            while node_top < VIEW + 50.0 {
                let rows = visible_rows(node_top, zoom, VIEW, COLUMNS, size);
                let case = format!("{size:?} zoom {zoom} top {node_top}: {rows:?}");
                assert!(rows.start <= rows.end && rows.end <= COLUMNS, "{case}");
                for row in 0..COLUMNS {
                    let center = node_top + row_center(Some(row), size) * zoom;
                    let (top, bottom) = (center - half, center + half);
                    if bottom > SLACK && top < VIEW - SLACK {
                        assert!(rows.contains(&row), "{case}: row {row} is missing");
                    }
                    if bottom < -SLACK || top > VIEW + SLACK {
                        assert!(!rows.contains(&row), "{case}: row {row} is hidden");
                    }
                }
                node_top += 7.3;
            }
        }
    }
}

#[test]
fn perf_u11_01_a_200_column_table_never_builds_more_than_43_rows() {
    let mut most = 0;
    for node_top in -5000..=1000 {
        let rows = visible_rows(node_top as f32, 1.0, 1000.0, 200, UiSize::Medium);
        let built = rows.end - rows.start;
        assert!(built <= 43, "node_top {node_top}: {built} rows");
        most = most.max(built);
    }
    // 1000 px of 24 px rows: an always empty range must not pass.
    assert!(most >= 42, "at most {most} rows");
}
