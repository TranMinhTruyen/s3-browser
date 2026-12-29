//! U3 bước 2–3: `node_size`, `row_center`, `bounds`, `layout_graph`, `check_layout`.

mod fixtures;
mod ui;

use erd_gpui_trial::erd::graph::{Graph, build_graph};
use erd_gpui_trial::erd::layout::{
    LAYOUT_ENGINE, LayoutIssue, bounds, check_layout, layout_graph, node_size, row_center,
};
use erd_gpui_trial::erd::{Extent, Rect};
use erd_gpui_trial::schema::generate::generate;
use erd_gpui_trial::theme::UiSize;
use fixtures::{graph, rect, square};
use ui::assert_px;

const SIZES: [(UiSize, f32); 3] = [
    (UiSize::Small, 14.0),
    (UiSize::Medium, 16.0),
    (UiSize::Large, 18.0),
];

#[test]
fn u3_b2_node_size_follows_column_count_without_even_rounding() {
    for (size, root) in SIZES {
        for (columns, height_rem) in [(0, 2.0), (1, 3.5), (20, 32.0), (200, 302.0)] {
            let Extent { width, height } = node_size(columns, size);
            assert_px(width, 16.0 * root, &format!("{size:?} width {columns}"));
            assert_px(
                height,
                height_rem * root,
                &format!("{size:?} height {columns}"),
            );
        }
    }
}

#[test]
fn u3_b2_row_center_of_header_and_rows() {
    for (size, root) in SIZES {
        for (column, center_rem) in [(None, 1.25), (Some(0), 2.75), (Some(3), 7.25)] {
            assert_px(
                row_center(column, size),
                center_rem * root,
                &format!("{size:?} {column:?}"),
            );
        }
    }
}

#[test]
fn u3_b3_bounds_wraps_every_node() {
    assert_eq!(bounds(&[]), None);
    let one = rect(-5.0, 7.0, 10.0, 20.0);
    assert_eq!(bounds(&[one]), Some(one));
    assert_eq!(
        bounds(&[
            square(50.0, 0.0),
            rect(-30.0, 40.0, 10.0, 200.0),
            square(0.0, 10.0)
        ]),
        Some(rect(-30.0, 0.0, 180.0, 240.0))
    );
}

#[test]
fn u3_b3_overlap_needs_more_than_one_pixel_on_both_axes() {
    let pair = graph(2, &[]);
    let overlap = vec![LayoutIssue::Overlap { a: 0, b: 1 }];
    assert_eq!(
        check_layout(&pair, &[square(0.0, 0.0), square(98.0, 98.0)]),
        overlap
    );
    assert_eq!(
        check_layout(&pair, &[square(0.0, 0.0), square(0.0, 0.0)]),
        overlap
    );
    for other in [
        square(99.5, 99.5),
        square(99.5, 0.0),
        square(0.0, 99.5),
        square(100.0, 0.0),
        square(0.0, 300.0),
        // Không nối nhau: khoảng cách hẹp không phải lỗi.
        square(0.0, 101.0),
        square(101.0, 0.0),
    ] {
        assert_eq!(
            check_layout(&pair, &[square(0.0, 0.0), other]),
            vec![],
            "{other:?}"
        );
    }
}

#[test]
fn u3_b3_row_gap_between_connected_nodes_of_one_layer() {
    let pair = graph(2, &[(0, 1)]);
    let top = square(0.0, 0.0);
    for y in [140.0, 139.5, 500.0] {
        assert_eq!(check_layout(&pair, &[top, square(0.0, y)]), vec![], "y {y}");
    }
    for (x, y, gap) in [(0.0, 130.0, 30.0), (1.0, 138.0, 38.0), (0.0, 100.0, 0.0)] {
        assert_eq!(
            check_layout(&pair, &[top, square(x, y)]),
            vec![LayoutIssue::RowGap { a: 0, b: 1, gap }],
            "x {x} y {y}"
        );
    }
    // Node sau nằm trên node trước: khoảng cách vẫn đo đúng.
    assert_eq!(
        check_layout(&pair, &[square(0.0, 130.0), top]),
        vec![LayoutIssue::RowGap {
            a: 0,
            b: 1,
            gap: 30.0
        }]
    );
}

#[test]
fn u3_b3_layer_gap_between_connected_nodes_of_two_layers() {
    let pair = graph(2, &[(0, 1)]);
    let left = square(0.0, 0.0);
    for x in [220.0, 219.5, 900.0] {
        assert_eq!(
            check_layout(&pair, &[left, square(x, 0.0)]),
            vec![],
            "x {x}"
        );
    }
    for (other, gap) in [
        (square(218.0, 0.0), 118.0),
        (square(200.0, 500.0), 100.0),
        (square(-200.0, 0.0), 100.0),
        // Hai khoảng ngang phủ nhau 50 px nhưng khung không giao nhau.
        (square(50.0, 300.0), -50.0),
    ] {
        assert_eq!(
            check_layout(&pair, &[left, other]),
            vec![LayoutIssue::LayerGap { a: 0, b: 1, gap }],
            "{other:?}"
        );
    }
}

#[test]
fn u3_b3_each_pair_reports_at_most_one_issue() {
    let double = graph(2, &[(0, 1), (0, 1), (1, 0), (0, 0)]);
    assert_eq!(
        check_layout(&double, &[square(0.0, 0.0), square(50.0, 0.0)]),
        vec![LayoutIssue::Overlap { a: 0, b: 1 }]
    );
    assert_eq!(
        check_layout(&double, &[square(0.0, 0.0), square(0.0, 130.0)]),
        vec![LayoutIssue::RowGap {
            a: 0,
            b: 1,
            gap: 30.0
        }]
    );
}

#[test]
fn u3_b3_connection_is_transitive_and_issues_are_ordered() {
    // 0 và 2 chỉ nối qua 1, cạnh ngược chiều nhau; 3 đứng riêng, đè lên 1.
    let chain = graph(4, &[(0, 1), (2, 1)]);
    let nodes = [
        square(0.0, 0.0),
        square(1000.0, 0.0),
        square(0.0, 130.0),
        square(1050.0, 0.0),
    ];
    assert_eq!(
        check_layout(&chain, &nodes),
        vec![
            LayoutIssue::RowGap {
                a: 0,
                b: 2,
                gap: 30.0
            },
            LayoutIssue::Overlap { a: 1, b: 3 },
        ]
    );
    assert_eq!(check_layout(&graph(0, &[]), &[]), vec![]);
}

/// Kích thước đúng `node_size`, góc (0, 0), không vi phạm khoảng cách.
fn assert_good_layout(graph: &Graph, size: UiSize) -> Vec<Rect> {
    let nodes = layout_graph(graph, size, LAYOUT_ENGINE).expect("layout");
    assert_eq!(nodes.len(), graph.column_counts.len());
    for (index, (node, &columns)) in nodes.iter().zip(&graph.column_counts).enumerate() {
        let expected = node_size(columns, size);
        assert_px(node.width, expected.width, &format!("width {index}"));
        assert_px(node.height, expected.height, &format!("height {index}"));
        assert!(
            node.x.is_finite() && node.y.is_finite(),
            "node {index}: {node:?}"
        );
    }
    let all = bounds(&nodes).expect("bounds");
    assert!(all.x.abs() <= 1.0 && all.y.abs() <= 1.0, "góc {all:?}");
    let issues = check_layout(graph, &nodes);
    assert!(
        issues.is_empty(),
        "{} lỗi, đầu tiên: {:?}",
        issues.len(),
        &issues[..issues.len().min(5)]
    );
    nodes
}

#[test]
fn u3_b2_layout_of_empty_graph_is_empty() {
    assert_eq!(
        layout_graph(&graph(0, &[]), UiSize::Medium, LAYOUT_ENGINE),
        Ok(vec![])
    );
}

#[test]
fn u3_b2_layout_runs_left_to_right_in_every_ui_size() {
    let mut chain = graph(3, &[(0, 1), (1, 2)]);
    chain.column_counts = vec![0, 1, 20];
    for (size, _) in SIZES {
        let nodes = assert_good_layout(&chain, size);
        assert!(
            nodes[0].x < nodes[1].x && nodes[1].x < nodes[2].x,
            "{size:?}: {nodes:?}"
        );
    }
}

#[test]
fn u3_b2_layout_handles_cycles_self_references_and_separate_parts() {
    for links in [
        &[(0, 1), (1, 0)][..],
        &[(0, 1), (1, 2), (2, 0)],
        &[(0, 0), (1, 1)],
        &[(0, 0), (0, 1), (0, 1)],
        &[],
    ] {
        assert_good_layout(&graph(5, links), UiSize::Medium);
    }
}

#[test]
fn u3_b3_layout_of_1000_generated_tables_passes_check_layout() {
    let graph = build_graph(&generate(1000, 1));
    assert_good_layout(&graph, UiSize::Medium);
}
