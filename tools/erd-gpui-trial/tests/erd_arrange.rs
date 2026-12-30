//! U15 bước 1: `arrange::shelf`, `arrange::wrap_layers`.

mod fixtures;
mod ui;

use erd_gpui_trial::erd::arrange::{BLOCK_ASPECT, MAX_LAYER_HEIGHT, shelf, wrap_layers};
use erd_gpui_trial::erd::layout::bounds;
use erd_gpui_trial::erd::{Extent, Point, Rect};
use fixtures::rect;
use ui::assert_px;

const WIDTH: f32 = 256.0;
const ROW_GAP: f32 = 40.0;
const LAYER_GAP: f32 = 120.0;

fn blocks(sizes: &[(f32, f32)]) -> Vec<Extent> {
    sizes
        .iter()
        .map(|&(width, height)| Extent { width, height })
        .collect()
}

fn assert_points(actual: &[Point], expected: &[(f32, f32)]) {
    assert_eq!(actual.len(), expected.len(), "{actual:?}");
    for (index, (point, &(x, y))) in actual.iter().zip(expected).enumerate() {
        assert_px(point.x, x, &format!("x {index} trong {actual:?}"));
        assert_px(point.y, y, &format!("y {index} trong {actual:?}"));
    }
}

/// Mỗi cặp khối cách nhau ít nhất `gap` theo một trục.
fn assert_apart(sizes: &[Extent], points: &[Point], gap: f32) {
    for (a, (first, at)) in sizes.iter().zip(points).enumerate() {
        for (b, (second, to)) in sizes.iter().zip(points).enumerate().skip(a + 1) {
            let gap_x = (to.x - at.x - first.width).max(at.x - to.x - second.width);
            let gap_y = (to.y - at.y - first.height).max(at.y - to.y - second.height);
            assert!(
                gap_x >= gap - 0.01 || gap_y >= gap - 0.01,
                "khối {a} và {b}: khe x {gap_x}, y {gap_y}"
            );
        }
    }
}

#[test]
fn u15_b1_constants() {
    assert_eq!(BLOCK_ASPECT, 1.6);
    assert_eq!(MAX_LAYER_HEIGHT, 2400.0);
}

#[test]
fn u15_b1_shelf_of_nothing_and_of_one_block() {
    assert_eq!(shelf(&[], 40.0), vec![]);
    assert_points(&shelf(&blocks(&[(300.0, 80.0)]), 40.0), &[(0.0, 0.0)]);
}

#[test]
fn u15_b1_shelf_puts_four_squares_in_two_rows() {
    let squares = blocks(&[(100.0, 100.0); 4]);
    assert_points(
        &shelf(&squares, 0.0),
        &[(0.0, 0.0), (100.0, 0.0), (0.0, 100.0), (100.0, 100.0)],
    );
    // Khe cộng vào cả bề rộng tối đa (354) lẫn khoảng giữa các khối.
    assert_points(
        &shelf(&squares, 40.0),
        &[(0.0, 0.0), (140.0, 0.0), (0.0, 140.0), (140.0, 140.0)],
    );
}

#[test]
fn u15_b1_shelf_gives_a_very_wide_block_its_own_row() {
    let first = blocks(&[(1000.0, 100.0), (10.0, 10.0), (10.0, 10.0)]);
    assert_points(
        &shelf(&first, 0.0),
        &[(0.0, 0.0), (0.0, 100.0), (10.0, 100.0)],
    );
    // Khối rộng không phải khối cao nhất: vẫn xuống hàng, không chen cạnh khối trước.
    let second = blocks(&[(1000.0, 100.0), (10.0, 200.0)]);
    assert_points(&shelf(&second, 0.0), &[(0.0, 200.0), (0.0, 0.0)]);
}

#[test]
fn u15_b1_shelf_places_by_height_and_returns_input_order() {
    let sizes = blocks(&[(100.0, 50.0), (100.0, 300.0), (100.0, 200.0)]);
    assert_points(
        &shelf(&sizes, 0.0),
        &[(0.0, 300.0), (0.0, 0.0), (100.0, 0.0)],
    );
}

#[test]
fn u15_b1_shelf_allows_one_pixel_past_the_row_width() {
    let sizes = blocks(&[(1000.0, 100.0), (500.5, 10.0), (500.0, 10.0)]);
    assert_points(
        &shelf(&sizes, 0.0),
        &[(0.0, 0.0), (0.0, 100.0), (500.5, 100.0)],
    );
}

#[test]
fn u15_b1_shelf_keeps_every_pair_apart() {
    let sizes: Vec<Extent> = (0..200)
        .map(|i| Extent {
            width: 50.0 + (i * 37 % 400) as f32,
            height: 20.0 + (i * 53 % 300) as f32,
        })
        .collect();
    let points = shelf(&sizes, 40.0);
    assert_eq!(points.len(), sizes.len());
    assert_apart(&sizes, &points, 40.0);
    assert!(points.iter().all(|p| p.x >= 0.0 && p.y >= 0.0));
    assert!(points.contains(&Point { x: 0.0, y: 0.0 }));
    assert_eq!(shelf(&sizes, 40.0), points);
}

fn node(x: f32, y: f32, height: f32) -> Rect {
    rect(x, y, WIDTH, height)
}

fn wrapped(nodes: &[Rect]) -> Vec<Rect> {
    let mut nodes = nodes.to_vec();
    wrap_layers(&mut nodes, ROW_GAP, LAYER_GAP);
    nodes
}

/// So theo độ lệch ngang so với `origin`; `y` là toạ độ tuyệt đối (tâm cột ở 0).
fn assert_placed(nodes: &[Rect], origin: f32, expected: &[(f32, f32)]) {
    assert_eq!(nodes.len(), expected.len());
    for (index, (node, &(x, y))) in nodes.iter().zip(expected).enumerate() {
        assert_px(node.x - origin, x, &format!("x {index} trong {nodes:?}"));
        assert_px(node.y, y, &format!("y {index} trong {nodes:?}"));
    }
}

#[test]
fn u15_b1_wrap_layers_keeps_a_group_that_is_not_too_tall() {
    assert_eq!(wrapped(&[]), vec![]);
    // Cao đúng 2400, hai tầng, tâm không ở 0.
    let nodes = [
        node(0.0, 100.0, 1180.0),
        node(0.0, 1320.0, 1180.0),
        node(376.0, 700.0, 200.0),
    ];
    assert_eq!(wrapped(&nodes), nodes);
}

#[test]
fn u15_b1_wrap_layers_raises_the_cap_for_a_large_group() {
    // 100 tầng × 6 bảng: cao 3200 > 2400 nhưng nhỏ hơn √(diện tích / 1,6) ≈ 8700.
    let nodes: Vec<Rect> = (0..600)
        .map(|i| node((i / 6) as f32 * 376.0, (i % 6) as f32 * 540.0, 500.0))
        .collect();
    assert_eq!(wrapped(&nodes), nodes);
    // Một tầng 200 bảng cao 500: trần ≈ 5038 → 9 bảng mỗi cột, 23 cột.
    let layer: Vec<Rect> = (0..200)
        .map(|i| node(0.0, i as f32 * 540.0, 500.0))
        .collect();
    let result = wrapped(&layer);
    let all = bounds(&result).expect("bounds");
    assert_px(all.height, 4820.0, "cao");
    assert_px(all.width, 22.0 * 376.0 + WIDTH, "rộng");
}

#[test]
fn u15_b1_wrap_layers_splits_a_tall_layer_into_columns() {
    // Thứ tự chỉ số khác thứ tự y: cột được đổ theo y.
    let result = wrapped(&[
        node(10.0, 2080.0, 1000.0),
        node(10.0, 0.0, 1000.0),
        node(10.0, 1040.0, 1000.0),
    ]);
    let origin = result[1].x;
    assert_placed(
        &result,
        origin,
        &[(376.0, -500.0), (0.0, -1020.0), (0.0, 20.0)],
    );
    for node in result {
        assert_eq!((node.width, node.height), (WIDTH, 1000.0));
    }
}

#[test]
fn u15_b1_wrap_layers_breaks_ties_on_y_by_index() {
    let result = wrapped(&[
        node(0.0, 0.0, 1000.0),
        node(0.0, 0.0, 1100.0),
        node(0.0, 0.0, 1200.0),
        // Tầng thứ hai ở xa để cả nhóm cao quá trần.
        node(500.0, 3000.0, 100.0),
    ]);
    let origin = result[0].x;
    assert_placed(
        &result,
        origin,
        &[
            (0.0, -1070.0),
            (0.0, -30.0),
            (376.0, -600.0),
            (752.0, -50.0),
        ],
    );
}

#[test]
fn u15_b1_wrap_layers_keeps_an_oversized_table_in_its_own_column() {
    let alone = wrapped(&[node(50.0, 70.0, 3000.0)]);
    assert_px(alone[0].y, -1500.0, "tâm dọc");
    let pair = wrapped(&[node(0.0, 0.0, 3000.0), node(0.0, 3040.0, 100.0)]);
    let origin = pair[0].x;
    assert_placed(&pair, origin, &[(0.0, -1500.0), (376.0, -50.0)]);
}

#[test]
fn u15_b1_wrap_layers_keeps_layers_left_to_right_and_apart() {
    // Tầng phải đứng trước trong danh sách; tầng trái có x lệch nhau 0,8 px.
    let result = wrapped(&[
        node(900.0, 500.0, 100.0),
        node(0.8, 1040.0, 1000.0),
        node(0.0, 0.0, 1000.0),
        node(0.0, 2080.0, 1000.0),
    ]);
    let origin = result[2].x;
    assert_placed(
        &result,
        origin,
        // Tầng ngắn không dùng chung cột với tầng trái dù còn chỗ.
        &[(752.0, -50.0), (0.0, 20.0), (0.0, -1020.0), (376.0, -500.0)],
    );
}
