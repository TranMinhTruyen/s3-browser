//! U3 bước 2–3: `node_size`, `row_center`, `bounds`, `layout_graph`, `check_layout`.
//! U15 bước 2–4: `layout_graph` xếp nhóm thành khối (RG-U15-01).

mod fixtures;
mod ui;

use std::hint::black_box;
use std::time::{Duration, Instant};

use erd_gpui_trial::erd::arrange::shelf;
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

/// Chuỗi 0→1→2→3, hai nhánh 1→4 và 1→5; số cột khác nhau để khung không giống nhau.
const SMALL_COLUMNS: [usize; 6] = [3, 5, 2, 4, 1, 6];
const SMALL_LINKS: [(usize, usize); 5] = [(0, 1), (1, 2), (2, 3), (1, 4), (1, 5)];

fn small_group() -> Graph {
    let mut group = graph(6, &SMALL_LINKS);
    group.column_counts = SMALL_COLUMNS.to_vec();
    group
}

#[test]
fn rg_u15_01_one_small_group_keeps_its_old_layout() {
    // Ghi từ `layout_graph` trước khi có code U15.
    let old = [
        rect(0.0, 120.0, 256.0, 104.0),
        rect(376.0, 96.0, 256.0, 152.0),
        rect(752.0, 24.0, 256.0, 80.0),
        rect(1128.0, 0.0, 256.0, 128.0),
        rect(752.0, 144.0, 256.0, 56.0),
        rect(752.0, 240.0, 256.0, 176.0),
    ];
    let nodes = layout_graph(&small_group(), UiSize::Medium, LAYOUT_ENGINE).expect("layout");
    assert_eq!(nodes.len(), old.len(), "{nodes:?}");
    for (index, (node, expected)) in nodes.iter().zip(old).enumerate() {
        for (actual, wanted) in [
            (node.x, expected.x),
            (node.y, expected.y),
            (node.width, expected.width),
            (node.height, expected.height),
        ] {
            assert!(
                (actual - wanted).abs() <= 1.0,
                "bảng {index}: {node:?}, cũ {expected:?}"
            );
        }
    }
}

fn assert_landscape(nodes: &[Rect]) {
    let all = bounds(nodes).expect("bounds");
    let ratio = all.width / all.height;
    assert!(
        (0.8..=3.0).contains(&ratio),
        "tỉ lệ {ratio}: {} x {}",
        all.width,
        all.height
    );
}

/// Bảng rời chỉ xếp bằng `shelf` với khe `NODE_SEP`.
fn assert_is_shelf(nodes: &[Rect]) {
    let sizes: Vec<Extent> = nodes
        .iter()
        .map(|node| Extent {
            width: node.width,
            height: node.height,
        })
        .collect();
    for (index, (node, at)) in nodes.iter().zip(shelf(&sizes, 40.0)).enumerate() {
        assert!(
            (node.x - at.x).abs() <= 1.0 && (node.y - at.y).abs() <= 1.0,
            "bảng {index}: {node:?}, shelf {at:?}"
        );
    }
}

fn mixed_columns(tables: usize) -> Vec<usize> {
    (0..tables).map(|table| table * 8 % 21).collect()
}

#[test]
fn u15_b3_unrelated_tables_form_a_landscape_block() {
    let mut loose = graph(1031, &[]);
    loose.column_counts = mixed_columns(1031);
    let nodes = assert_good_layout(&loose, UiSize::Medium);
    assert_landscape(&nodes);
    assert_is_shelf(&nodes);
    for size in [UiSize::Small, UiSize::Large] {
        assert_landscape(&assert_good_layout(&loose, size));
    }
}

#[test]
fn u15_b3_self_references_count_as_unrelated() {
    let links: Vec<_> = (0..300).map(|table| (table, table)).collect();
    let nodes = assert_good_layout(&graph(300, &links), UiSize::Medium);
    assert_landscape(&nodes);
    assert_is_shelf(&nodes);
    assert_eq!(
        layout_graph(&graph(300, &[]), UiSize::Medium, LAYOUT_ENGINE),
        Ok(nodes)
    );
    let one = assert_good_layout(&graph(1, &[(0, 0)]), UiSize::Medium);
    assert_eq!((one[0].x, one[0].y), (0.0, 0.0));
}

/// Khung bao của hai nhóm bất kỳ cách nhau ít nhất `RANK_SEP` theo một trục.
fn assert_groups_apart(nodes: &[Rect], groups: &[Vec<usize>]) {
    let boxes: Vec<Rect> = groups
        .iter()
        .map(|group| {
            let members: Vec<Rect> = group.iter().map(|&table| nodes[table]).collect();
            bounds(&members).expect("nhóm rỗng")
        })
        .collect();
    for (a, first) in boxes.iter().enumerate() {
        for (b, second) in boxes.iter().enumerate().skip(a + 1) {
            let gap_x = (second.x - first.x - first.width).max(first.x - second.x - second.width);
            let gap_y = (second.y - first.y - first.height).max(first.y - second.y - second.height);
            assert!(
                gap_x >= 119.0 || gap_y >= 119.0,
                "nhóm {a} {first:?} và {b} {second:?}"
            );
        }
    }
}

/// `chains` chuỗi `length` bảng, chỉ số xen kẽ (bảng thứ k của chuỗi c là `k * chains + c`),
/// rồi `loose` bảng rời ở cuối.
fn chains(chains: usize, length: usize, loose: usize) -> (Graph, Vec<Vec<usize>>) {
    let links: Vec<_> = (0..chains)
        .flat_map(|c| (1..length).map(move |k| ((k - 1) * chains + c, k * chains + c)))
        .collect();
    let mut graph = graph(chains * length + loose, &links);
    graph.column_counts = mixed_columns(graph.column_counts.len());
    let groups = (0..chains)
        .map(|c| (0..length).map(|k| k * chains + c).collect())
        .collect();
    (graph, groups)
}

fn assert_chains_read_left_to_right(nodes: &[Rect], groups: &[Vec<usize>]) {
    for group in groups {
        for pair in group.windows(2) {
            assert!(
                nodes[pair[0]].x < nodes[pair[1]].x,
                "chuỗi {group:?}: {:?} rồi {:?}",
                nodes[pair[0]],
                nodes[pair[1]]
            );
        }
    }
}

#[test]
fn u15_b4_many_chains_and_loose_tables_form_a_landscape_block() {
    let (graph, mut groups) = chains(340, 3, 11);
    let nodes = assert_good_layout(&graph, UiSize::Medium);
    assert_landscape(&nodes);
    assert_chains_read_left_to_right(&nodes, &groups);
    // Các bảng rời là một khối riêng.
    groups.push((1020..1031).collect());
    assert_groups_apart(&nodes, &groups);
    assert_eq!(
        layout_graph(&graph, UiSize::Medium, LAYOUT_ENGINE),
        Ok(nodes)
    );
}

#[test]
fn u15_b4_many_pairs_form_a_landscape_block() {
    let (graph, groups) = chains(500, 2, 0);
    let nodes = assert_good_layout(&graph, UiSize::Medium);
    assert_landscape(&nodes);
    assert_chains_read_left_to_right(&nodes, &groups);
    assert_groups_apart(&nodes, &groups);
}

#[test]
fn u15_b2_a_group_keeps_its_own_layout_among_other_tables() {
    // Bảng k của nhóm nhỏ nằm ở chỉ số 3k + 1; còn lại là bảng rời.
    let spread = |table: usize| 3 * table + 1;
    let links = SMALL_LINKS.map(|(a, b)| (spread(a), spread(b)));
    let mut mixed = graph(40, &links);
    mixed.column_counts = mixed_columns(40);
    for (table, columns) in SMALL_COLUMNS.into_iter().enumerate() {
        mixed.column_counts[spread(table)] = columns;
    }
    let alone = layout_graph(&small_group(), UiSize::Medium, LAYOUT_ENGINE).expect("layout");
    let nodes = assert_good_layout(&mixed, UiSize::Medium);
    let group: Vec<usize> = (0..6).map(spread).collect();
    let loose = (0..40).filter(|table| !group.contains(table)).collect();
    assert_groups_apart(&nodes, &[group, loose]);
    let members: Vec<Rect> = (0..6).map(|table| nodes[spread(table)]).collect();
    let corner = bounds(&members).expect("bounds");
    for (table, (node, old)) in members.iter().zip(alone).enumerate() {
        assert!(
            (node.x - corner.x - old.x).abs() <= 1.0 && (node.y - corner.y - old.y).abs() <= 1.0,
            "bảng {table}: {node:?} trong khung {corner:?}, đứng riêng {old:?}"
        );
    }
}

#[test]
fn u15_b2_hub_referenced_by_600_tables_is_not_one_tall_column() {
    let links: Vec<_> = (1..=600).map(|table| (table, 0)).collect();
    let mut star = graph(601, &links);
    star.column_counts = vec![4; 601];
    let nodes = assert_good_layout(&star, UiSize::Medium);
    assert_landscape(&nodes);
    // Vòng tròn đi qua cùng đường xếp nhóm.
    assert_good_layout(&graph(3, &[(0, 1), (1, 2), (2, 0)]), UiSize::Medium);
}

#[test]
#[cfg_attr(debug_assertions, ignore = "mốc chỉ áp dụng cho bản release")]
fn perf_u15_01_layout_of_1000_pairs_within_1100_ms() {
    let (graph, _) = chains(1000, 2, 0);
    let mut best = Duration::MAX;
    let mut nodes = Vec::new();
    // Lấy lần nhanh nhất để máy đang tải không làm test fail giả.
    for _ in 0..5 {
        let start = Instant::now();
        nodes = layout_graph(black_box(&graph), UiSize::Medium, LAYOUT_ENGINE).expect("layout");
        best = best.min(start.elapsed());
    }
    assert!(best <= Duration::from_millis(1100), "mất {best:?}");
    assert_eq!(nodes.len(), 2000);
    assert_landscape(&nodes);
}
