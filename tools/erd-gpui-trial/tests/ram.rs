//! U19, U20, U21, U22, U23: giảm RAM (M3).

mod common;
mod ui;

use std::alloc::{GlobalAlloc, Layout, System};
use std::cell::Cell;
use std::hint::black_box;
use std::path::PathBuf;
use std::time::{Duration, Instant};

use erd_gpui_trial::cli::{self, Args, Bench, Scenario, UiMode, UiSize, check_measure};
use erd_gpui_trial::erd::Rect;
use erd_gpui_trial::erd::canvas::{
    MIN_ZOOM, MINIMAP_MERGE_MIN, MINOR_GRID_MIN_ZOOM, merge_minimap, shows_minor_grid,
};
use erd_gpui_trial::erd::graph::build_graph;
use erd_gpui_trial::erd::layout::{LAYOUT_ENGINE, bounds, layout_graph, node_size};
use erd_gpui_trial::erd::selection::focus_table;
use erd_gpui_trial::erd::table_node::{
    DETAIL_MIN_ZOOM, HEADER_TEXT_MIN_PX, NodeStyle, column_view, compact_card, node_style,
    shows_header_text,
};
use erd_gpui_trial::schema::generate::generate;
use erd_gpui_trial::schema::metadata::from_metadata;
use erd_gpui_trial::schema::sql::to_sql;
use erd_gpui_trial::schema::{Column, FkAction, ForeignKey, Schema, Table};
use erd_gpui_trial::theme::rem;
use erd_gpui_trial::theme::tokens::{font_sizes, mix, palette, radii};
use gpui_kit::{BorderStyle, Bounds, PaintQuad, Pixels, SharedString, point, px, size};
use serde_json::{Value, json};
use ui::{assert_color, assert_px, assert_transparent};

fn parse(args: &[&str]) -> Args {
    let args: Vec<String> = args.iter().map(|arg| arg.to_string()).collect();
    cli::parse(&args).expect("tham số hợp lệ")
}

#[test]
fn rg_u19_01_parse_keeps_measure_flags() {
    let plain = parse(&[]);
    assert_eq!((&plain.bench, &plain.ready_file), (&None, &None));
    for (name, scenario) in [
        ("pan", Scenario::Pan),
        ("zoom", Scenario::Zoom),
        ("drag", Scenario::Drag),
    ] {
        let bench = Some(Bench {
            scenario,
            out: PathBuf::from("o.json"),
        });
        assert_eq!(
            parse(&["--bench", name, "--out", "o.json"]),
            Args {
                bench: bench.clone(),
                ..plain.clone()
            }
        );
        assert_eq!(
            parse(&["--bench", name, "--out", "o.json", "--frames", "f.json"]),
            Args {
                bench,
                frames: Some(PathBuf::from("f.json")),
                ..plain.clone()
            }
        );
    }
    assert_eq!(
        parse(&["--ready-file", "r.json"]),
        Args {
            ready_file: Some(PathBuf::from("r.json")),
            ..plain
        }
    );
}

#[test]
fn rg_u20_01_node_style_keeps_colors_and_border_widths() {
    for mode in [UiMode::Light, UiMode::Dark] {
        let p = palette(mode);
        for (zoom, selected, width) in [
            (1.0, false, 1.5),
            (1.0, true, 3.0),
            (0.1, false, 5.0),
            (0.1, true, 14.0),
        ] {
            let style = node_style(zoom, selected, &p);
            let case = format!("{mode:?} zoom {zoom} selected {selected}");
            assert_px(style.border_width, width, &case);
            assert_color(style.bg, p.surface, &case);
            assert_color(style.header_bg, mix(p.accent, p.surface, 0.2), &case);
            assert_color(style.header_border, p.line, &case);
            let border = if selected { p.focus } else { p.muted };
            assert_color(style.border, border, &case);
        }
    }
}

#[test]
fn rg_u20_02_minor_grid_appears_at_the_same_zoom() {
    for (zoom, shown) in [
        (0.1, false),
        (0.29, false),
        (0.3, true),
        (1.0, true),
        (2.0, true),
    ] {
        assert_eq!(shows_minor_grid(zoom), shown, "zoom {zoom}");
    }
}

const CANNOT_MEASURE: &str = "This build cannot measure. Rebuild with --features measure.";

const MEASURE_FLAGS: [&[&str]; 3] = [
    &["--bench", "pan", "--out", "o.json"],
    &["--ready-file", "r.json"],
    &[
        "--bench",
        "zoom",
        "--out",
        "o.json",
        "--ready-file",
        "r.json",
    ],
];

#[test]
fn u19_b2_measure_flags_need_a_build_that_can_measure() {
    for flags in MEASURE_FLAGS {
        let args = parse(flags);
        assert_eq!(
            check_measure(&args, false),
            Err(CANNOT_MEASURE.to_string()),
            "{flags:?}"
        );
        assert_eq!(check_measure(&args, true), Ok(()), "{flags:?}");
    }
}

#[test]
fn u19_b2_other_flags_run_in_every_build() {
    let cases: [&[&str]; 4] = [
        &[],
        &["--tables", "2000", "--zoom", "0.3", "--positions", "p.json"],
        &["--schema-stdin", "public", "--theme", "dark"],
        &["--emit-sql", "s.sql"],
    ];
    for flags in cases {
        let args = parse(flags);
        for can_measure in [false, true] {
            assert_eq!(check_measure(&args, can_measure), Ok(()), "{flags:?}");
        }
    }
}

/// Stdin rỗng: nếu `main` đọc stdin trước khi từ chối thì lý do in ra sẽ khác,
/// và không cửa sổ nào được mở.
#[cfg(not(feature = "measure"))]
#[test]
fn u19_b3_normal_build_refuses_to_measure_before_reading_the_schema() {
    let dir = common::scratch("u19_b3_refuses");
    let out = dir.join("out.json");
    let path = out.to_str().expect("utf-8");
    let cases: [&[&str]; 2] = [
        &["--schema-stdin", "public", "--ready-file", path],
        &["--schema-stdin", "public", "--bench", "pan", "--out", path],
    ];
    for args in cases {
        let (status, stderr) = common::run(args);
        assert_eq!(status.code(), Some(1), "{args:?}: {stderr}");
        assert_eq!(stderr.trim(), CANNOT_MEASURE, "{args:?}");
        assert!(!out.exists(), "{args:?}");
    }
}

#[test]
fn u20_b1_minor_grid_has_its_own_threshold() {
    assert_px(MINOR_GRID_MIN_ZOOM, 0.3, "MINOR_GRID_MIN_ZOOM");
    assert!(!shows_minor_grid(0.29));
    assert!(shows_minor_grid(MINOR_GRID_MIN_ZOOM));
    // Giữa hai ngưỡng: lưới đã hiện, cột chưa.
    let between = (MINOR_GRID_MIN_ZOOM + DETAIL_MIN_ZOOM) / 2.0;
    assert!(between > MINOR_GRID_MIN_ZOOM && between < DETAIL_MIN_ZOOM);
    assert!(shows_minor_grid(between), "zoom {between}");
    assert!(node_style(between, false, &palette(UiMode::Light)).compact);
}

#[test]
fn u20_b2_header_text_is_hidden_below_four_pixels() {
    assert_px(HEADER_TEXT_MIN_PX, 4.0, "HEADER_TEXT_MIN_PX");
    for (font_px, shown) in [(0.0, false), (3.99, false), (4.0, true), (12.0, true)] {
        assert_eq!(shows_header_text(font_px), shown, "{font_px} px");
    }
    for size in [UiSize::Small, UiSize::Medium, UiSize::Large] {
        let sm = font_sizes(size).sm;
        assert!(!shows_header_text(sm * 0.1), "{size:?} zoom 0.1");
        assert!(
            shows_header_text(sm * DETAIL_MIN_ZOOM),
            "{size:?} zoom {DETAIL_MIN_ZOOM}"
        );
    }
}

#[test]
fn u20_b4_columns_appear_at_a_later_zoom() {
    let detail = DETAIL_MIN_ZOOM;
    assert!(detail > 0.3 && detail <= 0.6, "DETAIL_MIN_ZOOM {detail}");
    let p = palette(UiMode::Light);
    for selected in [false, true] {
        assert!(node_style(detail - 0.001, selected, &p).compact);
        assert!(!node_style(detail, selected, &p).compact);
        // 0,3 là ngưỡng cũ: nay còn thu gọn.
        assert!(node_style(0.3, selected, &p).compact);
    }
    let node = Rect {
        x: 100.0,
        y: 200.0,
        width: 256.0,
        height: 80.0,
    };
    assert_px(focus_table(node, 0.1).zoom, detail, "từ 0,1");
    assert_px(focus_table(node, 1.0).zoom, 1.0, "từ 1");
}

// U21: minimap vẽ gộp.

fn rect(x: f32, y: f32, width: f32, height: f32) -> Rect {
    Rect {
        x,
        y,
        width,
        height,
    }
}

/// Khung minimap 20×10 px ở gốc (0, 0).
fn small_panel() -> Rect {
    rect(0.0, 0.0, 20.0, 10.0)
}

#[track_caller]
fn assert_merged(nodes: &[Rect], panel: Rect, want: &[Rect]) {
    let got = merge_minimap(nodes, panel);
    let what = format!("{nodes:?} trong {panel:?} -> {got:?}");
    assert_eq!(got.len(), want.len(), "{what}");
    for (got, want) in got.iter().zip(want) {
        assert_px(got.x, want.x, &what);
        assert_px(got.y, want.y, &what);
        assert_px(got.width, want.width, &what);
        assert_px(got.height, want.height, &what);
    }
}

#[test]
fn rg_u21_01_merging_starts_at_300_tables() {
    assert_eq!(MINIMAP_MERGE_MIN, 300);
}

#[test]
fn u21_b2_no_node_draws_nothing() {
    assert_merged(&[], small_panel(), &[]);
}

#[test]
fn u21_b2_node_edges_are_rounded_to_whole_pixels() {
    // Cột 2..5, hàng 2..4.
    assert_merged(
        &[rect(2.3, 1.7, 3.0, 2.5)],
        small_panel(),
        &[rect(2.0, 2.0, 3.0, 2.0)],
    );
}

#[test]
fn u21_b2_node_under_one_pixel_keeps_one_cell() {
    assert_merged(
        &[rect(4.2, 3.1, 0.2, 0.2)],
        small_panel(),
        &[rect(4.0, 3.0, 1.0, 1.0)],
    );
    // Làm tròn ra ngoài mép phải và dưới: kẹp vào lưới mà vẫn còn một ô.
    assert_merged(
        &[rect(19.8, 9.8, 0.1, 0.1)],
        small_panel(),
        &[rect(19.0, 9.0, 1.0, 1.0)],
    );
}

#[test]
fn u21_b2_overlapping_nodes_are_painted_once() {
    let one = rect(1.0, 1.0, 4.0, 3.0);
    assert_merged(&[one, one], small_panel(), &[one]);
    assert_merged(
        &[one, rect(3.0, 2.0, 4.0, 3.0)],
        small_panel(),
        &[
            rect(1.0, 1.0, 4.0, 1.0),
            rect(1.0, 2.0, 6.0, 2.0),
            rect(3.0, 4.0, 4.0, 1.0),
        ],
    );
}

#[test]
fn u21_b2_side_by_side_nodes_of_one_height_become_one_shape() {
    assert_merged(
        &[rect(4.0, 1.0, 3.0, 2.0), rect(1.0, 1.0, 3.0, 2.0)],
        small_panel(),
        &[rect(1.0, 1.0, 6.0, 2.0)],
    );
}

#[test]
fn u21_b2_ten_stacked_nodes_become_one_shape() {
    let nodes: Vec<Rect> = (0..10)
        .map(|row| rect(5.0, row as f32 * 2.5, 3.0, 2.5))
        .collect();
    assert_merged(
        &nodes,
        rect(0.0, 0.0, 20.0, 40.0),
        &[rect(5.0, 0.0, 3.0, 25.0)],
    );
}

#[test]
fn u21_b2_l_shape_needs_two_shapes() {
    assert_merged(
        &[rect(1.0, 1.0, 2.0, 4.0), rect(3.0, 3.0, 3.0, 2.0)],
        small_panel(),
        &[rect(1.0, 1.0, 2.0, 2.0), rect(1.0, 3.0, 5.0, 2.0)],
    );
}

#[test]
fn u21_b2_a_one_pixel_gap_is_kept() {
    let left = rect(1.0, 1.0, 3.0, 2.0);
    let right = rect(5.0, 1.0, 3.0, 2.0);
    let below = rect(1.0, 4.0, 3.0, 2.0);
    assert_merged(&[left, right], small_panel(), &[left, right]);
    assert_merged(&[left, below], small_panel(), &[left, below]);
}

#[test]
fn u21_b2_shapes_are_sorted_by_top_then_left() {
    let top_right = rect(10.0, 1.0, 2.0, 2.0);
    let low_left = rect(1.0, 5.0, 2.0, 2.0);
    let low_right = rect(6.0, 5.0, 2.0, 2.0);
    assert_merged(
        &[low_right, low_left, top_right],
        small_panel(),
        &[top_right, low_left, low_right],
    );
}

#[test]
fn u21_b2_grid_starts_at_the_panel_corner() {
    for (left, top) in [(100.5, 50.25), (-30.25, -7.5)] {
        assert_merged(
            &[rect(left + 2.0, top + 3.0, 3.0, 2.0)],
            rect(left, top, 20.0, 10.0),
            &[rect(left + 2.0, top + 3.0, 3.0, 2.0)],
        );
        // Toạ độ lẻ so với gốc khung, không phải so với gốc cửa sổ.
        assert_merged(
            &[rect(left + 2.3, top + 1.7, 3.0, 2.5)],
            rect(left, top, 20.0, 10.0),
            &[rect(left + 2.0, top + 2.0, 3.0, 2.0)],
        );
    }
}

#[test]
fn u21_b2_nodes_over_the_edge_are_cut() {
    assert_merged(
        &[rect(-2.0, -1.0, 5.0, 4.0), rect(18.0, 8.0, 10.0, 10.0)],
        small_panel(),
        &[rect(0.0, 0.0, 3.0, 3.0), rect(18.0, 8.0, 2.0, 2.0)],
    );
    assert_merged(
        &[rect(-1e9, -1e9, 2e9, 2e9)],
        small_panel(),
        &[small_panel()],
    );
}

#[test]
fn u21_b2_shapes_never_leave_a_panel_of_fractional_size() {
    assert_merged(
        &[rect(9.0, 4.0, 5.0, 5.0)],
        rect(0.0, 0.0, 10.4, 5.6),
        &[rect(9.0, 4.0, 1.4, 1.6)],
    );
    assert_merged(
        &[rect(0.0, 0.0, 3.0, 2.5)],
        rect(0.0, 0.0, 0.5, 0.5),
        &[rect(0.0, 0.0, 0.5, 0.5)],
    );
}

#[test]
fn u21_b2_nodes_outside_the_panel_are_dropped() {
    assert_merged(
        &[
            rect(25.0, 1.0, 3.0, 3.0),
            rect(-10.0, 1.0, 3.0, 3.0),
            rect(1.0, 20.0, 3.0, 3.0),
            rect(1.0, -10.0, 3.0, 3.0),
        ],
        small_panel(),
        &[],
    );
}

/// `base` với một trong bốn số được thay bằng `value`.
fn with_field(base: Rect, field: usize, value: f32) -> Rect {
    let mut fields = [base.x, base.y, base.width, base.height];
    fields[field] = value;
    rect(fields[0], fields[1], fields[2], fields[3])
}

const NOT_FINITE: [f32; 3] = [f32::NAN, f32::INFINITY, f32::NEG_INFINITY];

#[test]
fn u21_b2_broken_nodes_are_dropped() {
    let node = rect(2.0, 2.0, 3.0, 3.0);
    let good = rect(10.0, 5.0, 3.0, 2.0);
    let mut broken = Vec::new();
    for field in 0..4 {
        broken.extend(NOT_FINITE.map(|value| with_field(node, field, value)));
    }
    for field in 2..4 {
        broken.extend([0.0, -2.0].map(|value| with_field(node, field, value)));
    }
    for bad in broken {
        assert_merged(&[bad, good], small_panel(), &[good]);
    }
}

#[test]
fn u21_b2_broken_or_empty_panel_draws_nothing() {
    let nodes = [rect(1.0, 1.0, 3.0, 3.0)];
    for field in 0..4 {
        for value in NOT_FINITE {
            assert_merged(&nodes, with_field(small_panel(), field, value), &[]);
        }
    }
    for field in 2..4 {
        for value in [0.0, -5.0] {
            assert_merged(&nodes, with_field(small_panel(), field, value), &[]);
        }
    }
}

const MINIMAP_WIDTH: usize = 176;
const MINIMAP_HEIGHT: usize = 120;

fn minimap_panel() -> Rect {
    rect(0.0, 0.0, MINIMAP_WIDTH as f32, MINIMAP_HEIGHT as f32)
}

/// Sơ đồ đã xếp, thu vừa minimap 176×120, mỗi node tối thiểu 3×2,5 như kit.
fn minimap_nodes(tables: usize) -> Vec<Rect> {
    let graph = build_graph(&generate(tables, 1));
    let nodes = layout_graph(&graph, UiSize::Medium, LAYOUT_ENGINE).expect("layout");
    let all = bounds(&nodes).expect("có node");
    let panel = minimap_panel();
    let scale = (panel.width / all.width).min(panel.height / all.height);
    nodes
        .iter()
        .map(|node| {
            rect(
                (node.x - all.x) * scale,
                (node.y - all.y) * scale,
                (node.width * scale).max(3.0),
                (node.height * scale).max(2.5),
            )
        })
        .collect()
}

/// Ô mà một node chiếm một mình, theo luật làm tròn của plan (gốc khung (0, 0)).
fn cells(node: Rect) -> impl Iterator<Item = usize> {
    let axis = |start: f32, len: f32, room: usize| {
        let from = (start.round().max(0.0) as usize).min(room - 1);
        let to = ((start + len).round().max(0.0) as usize).clamp(from + 1, room);
        from..to
    };
    let columns = axis(node.x, node.width, MINIMAP_WIDTH);
    axis(node.y, node.height, MINIMAP_HEIGHT).flat_map(move |row| {
        columns
            .clone()
            .map(move |column| row * MINIMAP_WIDTH + column)
    })
}

#[test]
fn u21_b2_merged_shapes_cover_exactly_the_cells_of_300_tables() {
    let nodes = minimap_nodes(300);
    let merged = merge_minimap(&nodes, minimap_panel());

    let mut want = vec![false; MINIMAP_WIDTH * MINIMAP_HEIGHT];
    for node in &nodes {
        for cell in cells(*node) {
            want[cell] = true;
        }
    }
    let mut got = vec![false; MINIMAP_WIDTH * MINIMAP_HEIGHT];
    for shape in &merged {
        for value in [shape.x, shape.y, shape.width, shape.height] {
            assert_eq!(value.fract(), 0.0, "{shape:?} không nằm trên lưới");
        }
        assert!(shape.width >= 1.0 && shape.height >= 1.0, "{shape:?}");
        for cell in cells(*shape) {
            assert!(!got[cell], "{shape:?} chồng lên hình khác");
            got[cell] = true;
        }
    }
    let wrong = want.iter().zip(&got).filter(|(a, b)| a != b).count();
    assert_eq!(wrong, 0, "số ô khác nhau");

    assert!(
        merged
            .windows(2)
            .all(|p| (p[0].y, p[0].x) < (p[1].y, p[1].x)),
        "chưa sắp theo y rồi x"
    );
    for a in &merged {
        for b in &merged {
            // Cùng cột ở hai hàng liền nhau phải đã được nối.
            assert!(
                !(a.x == b.x && a.width == b.width && a.y + a.height == b.y),
                "{a:?} và {b:?} chưa nối dọc"
            );
            // Đoạn trên mỗi hàng là đoạn dài nhất.
            let share_rows = a.y < b.y + b.height && b.y < a.y + a.height;
            assert!(
                !(share_rows && a.x + a.width == b.x),
                "{a:?} và {b:?} chưa nối ngang"
            );
        }
    }

    let reversed: Vec<Rect> = nodes.iter().rev().copied().collect();
    assert_eq!(merge_minimap(&reversed, minimap_panel()), merged);
}

#[test]
fn perf_u21_01_2000_tables_become_at_most_1000_shapes() {
    let nodes = minimap_nodes(2000);
    assert_eq!(nodes.len(), 2000);
    let shapes = merge_minimap(&nodes, minimap_panel()).len();
    println!("PERF-U21-01: 2000 bảng -> {shapes} hình");
    assert!(shapes > 0 && shapes <= 1000, "{shapes} hình");
}

// U22: chuỗi của schema dùng `SharedString`.

/// FNV-1a 64 bit, viết tay để không thêm crate.
fn fnv1a(bytes: &[u8]) -> u64 {
    bytes.iter().fold(0xcbf2_9ce4_8422_2325, |hash, &byte| {
        (hash ^ u64::from(byte)).wrapping_mul(0x0000_0100_0000_01b3)
    })
}

/// Hai số ghi từ code trước U22 (tên, kiểu còn là `String`).
#[test]
fn rg_u22_01_sql_of_200_tables_is_unchanged() {
    let sql = to_sql(&generate(200, 1));
    assert_eq!(
        (sql.len(), fnv1a(sql.as_bytes())),
        (262_878, 11_710_885_820_745_950_780)
    );
}

/// Tên rỗng, 23 byte (dài nhất còn nằm trong struct), 24 byte, chữ Nhật, có `"`.
const NAMES: [&str; 5] = [
    "",
    "abcdefghijklmnopqrstuvw",
    "abcdefghijklmnopqrstuvwx",
    "ユーザー一覧テーブル",
    r#"mã "số""#,
];

/// Không biên dịch được khi field còn là `String`.
fn shared(_: &SharedString) {}

#[track_caller]
fn assert_bytes(got: &str, want: &str) {
    assert_eq!(got.as_bytes(), want.as_bytes());
}

/// Mỗi tên trong `NAMES` làm tên bảng, cột, kiểu, khoá và đầu khoá.
fn names_metadata() -> String {
    let tables: Vec<Value> = NAMES
        .iter()
        .map(|name| {
            json!({
                "name": name,
                "columns": [
                    {"name": name, "type": name, "notNull": true, "pk": 1},
                    {"name": "plain", "type": "int4", "notNull": false},
                ],
                "foreignKeys": [
                    {"name": name, "columns": [name], "refTable": name, "refColumns": [name]},
                    {
                        "name": name,
                        "columns": [name],
                        "refSchema": "other",
                        "refTable": name,
                        "refColumns": [name],
                    },
                ],
            })
        })
        .collect();
    json!({"schemas": [{"name": "public", "tables": tables}]}).to_string()
}

#[test]
fn u22_b1_every_string_of_the_metadata_is_kept_byte_for_byte() {
    let got = from_metadata(&names_metadata(), "public").expect("JSON hợp lệ");
    assert_eq!(got.tables.len(), NAMES.len());
    assert_eq!(got.foreign_keys.len(), 2 * NAMES.len());
    for (index, name) in NAMES.into_iter().enumerate() {
        let table = &got.tables[index];
        shared(&table.name);
        shared(&table.columns[0].name);
        shared(&table.columns[0].data_type);
        assert_bytes(&table.name, name);
        assert_bytes(&table.columns[0].name, name);
        assert_bytes(&table.columns[0].data_type, name);
        assert_bytes(&table.columns[1].name, "plain");
        assert_bytes(&table.columns[1].data_type, "int4");
        let targets = [name.to_string(), format!("other.{name}")];
        for (key, target) in got.foreign_keys[2 * index..][..2].iter().zip(targets) {
            shared(&key.name);
            shared(&key.source_table);
            shared(&key.target_table);
            shared(&key.source_columns[0]);
            shared(&key.target_columns[0]);
            assert_bytes(&key.name, name);
            assert_bytes(&key.source_table, name);
            assert_bytes(&key.target_table, &target);
            assert_eq!(key.source_columns.len(), 1);
            assert_eq!(key.target_columns.len(), 1);
            assert_bytes(&key.source_columns[0], name);
            assert_bytes(&key.target_columns[0], name);
        }
    }
}

#[test]
fn u22_b2_generate_gives_the_same_strings_every_time() {
    let schema = generate(50, 1);
    assert_eq!(schema, generate(50, 1));
    assert_bytes(&schema.tables[0].name, "users_0");
    assert_bytes(&schema.tables[2].name, "đơn_hàng_2");
    assert_bytes(&schema.tables[4].name, "ユーザー_4");
    // Bảng tên dài 63 byte: quá chỗ trong struct.
    assert_bytes(
        &schema.tables[5].name,
        &format!("{:x<63}", "long_table_name_"),
    );
    for table in &schema.tables {
        assert_bytes(&table.columns[0].name, "id");
    }
    assert_bytes(&schema.foreign_keys[0].name, "fk_0");
    assert_bytes(&schema.foreign_keys[0].source_table, &schema.tables[3].name);
    assert_bytes(&schema.foreign_keys[0].target_table, &schema.tables[2].name);
}

/// Phép kiểm cột thuộc FK so tên trước khi chuyển kiểu.
#[test]
fn u22_b3_columns_of_a_foreign_key_are_still_marked() {
    let got = from_metadata(&names_metadata(), "public").expect("JSON hợp lệ");
    for table in &got.tables {
        let marked: Vec<bool> = table.columns.iter().map(|column| column.is_fk).collect();
        assert_eq!(marked, [true, false], "bảng {:?}", &*table.name);
    }
}

fn column(name: &str, data_type: &str, is_pk: bool) -> Column {
    Column {
        name: name.into(),
        data_type: data_type.into(),
        not_null: is_pk,
        is_pk,
        is_fk: false,
    }
}

/// Bảng `cha` có khoá chính hai cột, bảng con tên 24 byte trỏ tới nó; tên khoá có `"`.
fn composite_schema() -> Schema {
    Schema {
        tables: vec![
            Table {
                name: r#"bảng "cha""#.into(),
                columns: vec![column("", "bigint", true), column(NAMES[1], "text", true)],
            },
            Table {
                name: NAMES[2].into(),
                columns: vec![
                    column(NAMES[3], "text", false),
                    column(NAMES[4], "bigint", false),
                ],
            },
        ],
        foreign_keys: vec![ForeignKey {
            name: r#"khoá ngoại "kép" của bảng con"#.into(),
            source_table: NAMES[2].into(),
            source_columns: vec![NAMES[4].into(), NAMES[3].into()],
            target_table: r#"bảng "cha""#.into(),
            target_columns: vec!["".into(), NAMES[1].into()],
            on_delete: FkAction::Cascade,
            on_update: FkAction::SetNull,
        }],
    }
}

#[test]
fn u22_b4_sql_keeps_column_lists_order_and_quotes() {
    let want = r#"CREATE SCHEMA IF NOT EXISTS "erd_trial";
CREATE TABLE "erd_trial"."bảng ""cha""" (
    "" bigint NOT NULL,
    "abcdefghijklmnopqrstuvw" text NOT NULL,
    PRIMARY KEY ("", "abcdefghijklmnopqrstuvw")
);
CREATE TABLE "erd_trial"."abcdefghijklmnopqrstuvwx" (
    "ユーザー一覧テーブル" text,
    "mã ""số""" bigint
);
ALTER TABLE "erd_trial"."abcdefghijklmnopqrstuvwx" ADD CONSTRAINT "khoá ngoại ""kép"" của bảng con" FOREIGN KEY ("mã ""số""", "ユーザー一覧テーブル") REFERENCES "erd_trial"."bảng ""cha""" ("", "abcdefghijklmnopqrstuvw") ON DELETE CASCADE ON UPDATE SET NULL;
"#;
    // File nguồn có thể bị đổi sang CRLF khi lấy về.
    assert_eq!(to_sql(&composite_schema()), want.replace("\r\n", "\n"));
}

#[test]
fn u22_b5_graph_labels_the_first_pair_with_the_key_name() {
    let graph = build_graph(&composite_schema());
    let columns: Vec<_> = graph
        .edges
        .iter()
        .map(|edge| (edge.source_column, edge.target_column))
        .collect();
    assert_eq!(columns, [(Some(1), Some(0)), (Some(0), Some(1))]);
    assert_eq!(
        graph.edges[0].label.as_deref(),
        Some(r#"khoá ngoại "kép" của bảng con"#)
    );
    assert_eq!(graph.edges[1].label.as_deref(), None);
    let _: &Option<SharedString> = &graph.edges[0].label;
}

/// Hai tên cuối: thêm dấu thì vừa 23 byte, và vượt sang 24 byte.
#[test]
fn u22_b5_column_view_name_with_and_without_the_marker() {
    let p = palette(UiMode::Light);
    let around = ["abcdefghijklmnopqrstu", "abcdefghijklmnopqrstuv"];
    for name in NAMES.into_iter().chain(around) {
        let mut source = column(name, "text", false);
        shared(&column_view(&source, &p).name);
        assert_bytes(&column_view(&source, &p).name, name);
        source.not_null = true;
        assert_bytes(&column_view(&source, &p).name, &format!("{name} *"));
    }
}

/// Đếm lần cấp phát của riêng luồng đang test.
struct CountingAlloc;

thread_local! {
    static ALLOCATIONS: Cell<usize> = const { Cell::new(0) };
}

// SAFETY: chuyển nguyên mọi lời gọi cho `System`; phần thêm chỉ tăng một số đếm
// thread-local khởi tạo hằng, không cấp phát.
unsafe impl GlobalAlloc for CountingAlloc {
    unsafe fn alloc(&self, layout: Layout) -> *mut u8 {
        let _ = ALLOCATIONS.try_with(|count| count.set(count.get() + 1));
        // SAFETY: `layout` là của người gọi, giữ nguyên điều kiện của `alloc`.
        unsafe { System.alloc(layout) }
    }

    unsafe fn dealloc(&self, ptr: *mut u8, layout: Layout) {
        // SAFETY: `ptr` do `System.alloc` ở trên cấp với đúng `layout` này.
        unsafe { System.dealloc(ptr, layout) }
    }
}

#[global_allocator]
static ALLOCATOR: CountingAlloc = CountingAlloc;

#[test]
fn perf_u22_01_column_is_not_bigger_than_with_two_strings() {
    let (got, limit) = (size_of::<Column>(), 2 * size_of::<String>() + 8);
    assert!(got <= limit, "Column {got} byte, tối đa {limit}");
}

/// Chép một schema chỉ cấp phát cho các `Vec`: không chuỗi nào tốn thêm một lần.
#[test]
fn perf_u22_01_cloning_a_schema_allocates_only_its_vectors() {
    let schema = generate(200, 1);
    // `tables`, `columns` của từng bảng, `foreign_keys`, hai danh sách cột của từng khoá.
    let vectors = 1 + schema.tables.len() + 1 + 2 * schema.foreign_keys.len();
    let before = ALLOCATIONS.get();
    let copy = black_box(schema.clone());
    let allocations = ALLOCATIONS.get() - before;
    assert_eq!(copy, schema);
    assert_eq!(allocations, vectors);
}

#[test]
#[cfg_attr(debug_assertions, ignore = "mốc chỉ áp dụng cho bản release")]
fn perf_u21_01_merging_2000_tables_within_1_ms() {
    let nodes = minimap_nodes(2000);
    let best = (0..5)
        .map(|_| {
            let start = Instant::now();
            let shapes = black_box(merge_minimap(black_box(&nodes), minimap_panel()));
            let elapsed = start.elapsed();
            drop(shapes);
            elapsed
        })
        .min()
        .expect("5 lần đo");
    assert!(best <= Duration::from_millis(1), "mất {best:?}");
}

// U23: card thu gọn vẽ bằng quad.

/// Cỡ card, bo góc và các ngưỡng mà card thu gọn dùng không được đổi.
#[test]
fn rg_u23_01_card_size_radius_and_thresholds_are_unchanged() {
    assert_px(MIN_ZOOM, 0.1, "MIN_ZOOM");
    assert_px(DETAIL_MIN_ZOOM, 0.5, "DETAIL_MIN_ZOOM");
    for (ui_size, width, header, row, radius) in [
        (UiSize::Small, 224.0, 28.0, 21.0, 9.625),
        (UiSize::Medium, 256.0, 32.0, 24.0, 11.0),
        (UiSize::Large, 288.0, 36.0, 27.0, 12.375),
    ] {
        let case = format!("{ui_size:?}");
        for columns in [0, 3] {
            let extent = node_size(columns, ui_size);
            assert_px(extent.width, width, &case);
            assert_px(extent.height, header + row * columns as f32, &case);
        }
        assert_px(radii(ui_size).md, radius, &case);
    }
}

fn card_bounds(origin: (f32, f32), columns: usize, ui_size: UiSize, zoom: f32) -> Bounds<Pixels> {
    let extent = node_size(columns, ui_size);
    Bounds {
        origin: point(px(origin.0), px(origin.1)),
        size: size(px(extent.width * zoom), px(extent.height * zoom)),
    }
}

#[track_caller]
fn assert_bounds(got: Bounds<Pixels>, want: Bounds<Pixels>, case: &str) {
    for (got, want) in [
        (got.origin.x, want.origin.x),
        (got.origin.y, want.origin.y),
        (got.size.width, want.size.width),
        (got.size.height, want.size.height),
    ] {
        assert_px(f32::from(got), f32::from(want), case);
    }
}

/// Góc theo thứ tự trên trái, trên phải, dưới phải, dưới trái; viền trên, phải, dưới, trái.
#[track_caller]
fn assert_shape(quad: &PaintQuad, corners: [f32; 4], widths: [f32; 4], case: &str) {
    let radii = &quad.corner_radii;
    for (got, want) in [
        radii.top_left,
        radii.top_right,
        radii.bottom_right,
        radii.bottom_left,
    ]
    .into_iter()
    .zip(corners)
    {
        assert_px(f32::from(got), want, &format!("{case}: bo góc"));
    }
    let edges = &quad.border_widths;
    for (got, want) in [edges.top, edges.right, edges.bottom, edges.left]
        .into_iter()
        .zip(widths)
    {
        assert_px(f32::from(got), want, &format!("{case}: bề dày viền"));
    }
    assert!(
        quad.border_style == BorderStyle::Solid,
        "{case}: viền không liền"
    );
}

/// Màu nền đặc của quad; nền chuyển sắc hay hoa văn làm test fail.
#[track_caller]
fn fill_of(quad: &PaintQuad, case: &str) -> gpui_kit::Hsla {
    quad.background
        .as_solid()
        .unwrap_or_else(|| panic!("{case}: nền không phải một màu"))
}

#[test]
fn u23_b2_compact_card_is_background_header_then_border() {
    let zooms = [MIN_ZOOM, DETAIL_MIN_ZOOM - 0.01, DETAIL_MIN_ZOOM - 0.001];
    for zoom in zooms {
        for ui_size in [UiSize::Small, UiSize::Medium, UiSize::Large] {
            for mode in [UiMode::Light, UiMode::Dark] {
                for (selected, border_width) in [(false, 5.0), (true, 14.0)] {
                    // Bảng 0 cột: header cao đúng bằng card.
                    for (origin, columns) in [((37.5, 12.25), 0), ((-300.5, -40.0), 7)] {
                        let case = format!(
                            "zoom {zoom} {ui_size:?} {mode:?} selected {selected} gốc {origin:?}"
                        );
                        let p = palette(mode);
                        let style = node_style(zoom, selected, &p);
                        let bounds = card_bounds(origin, columns, ui_size, zoom);
                        let [card, header, border] = compact_card(bounds, &style, zoom, ui_size);
                        let radius = radii(ui_size).md * zoom;

                        let what = format!("{case}, quad 0");
                        assert_bounds(card.bounds, bounds, &what);
                        assert_shape(&card, [radius; 4], [0.0; 4], &what);
                        assert_color(fill_of(&card, &what), style.bg, &what);
                        assert_transparent(card.border_color, &what);

                        let what = format!("{case}, quad 1");
                        let mut top = bounds;
                        top.size.height = px(rem(ui_size, 2.0) * zoom);
                        assert_bounds(header.bounds, top, &what);
                        assert!(
                            f32::from(header.bounds.size.height)
                                <= f32::from(bounds.size.height) + 0.001,
                            "{what}: header cao hơn card"
                        );
                        assert_shape(
                            &header,
                            [radius, radius, 0.0, 0.0],
                            [0.0, 0.0, 1.0, 0.0],
                            &what,
                        );
                        assert_color(fill_of(&header, &what), style.header_bg, &what);
                        assert_color(header.border_color, style.header_border, &what);

                        let what = format!("{case}, quad 2");
                        assert_bounds(border.bounds, bounds, &what);
                        assert_shape(&border, [radius; 4], [border_width * zoom; 4], &what);
                        assert_transparent(fill_of(&border, &what), &what);
                        assert_color(border.border_color, style.border, &what);
                    }
                }
            }
        }
    }
}

/// Màu và bề dày viền lấy từ `style` được truyền vào, không tính lại.
#[test]
fn u23_b2_compact_card_paints_the_given_style() {
    let style = NodeStyle {
        compact: true,
        bg: ui::hex(0x102030),
        header_bg: ui::hex(0x405060),
        header_border: ui::hex(0x708090),
        border: ui::hex(0xa0b0c0),
        border_width: 9.0,
    };
    let bounds = card_bounds((0.0, 0.0), 2, UiSize::Medium, 0.25);
    let [card, header, border] = compact_card(bounds, &style, 0.25, UiSize::Medium);
    assert_color(fill_of(&card, "nền"), style.bg, "nền");
    assert_color(fill_of(&header, "header"), style.header_bg, "header");
    assert_color(header.border_color, style.header_border, "viền header");
    assert_color(border.border_color, style.border, "viền ngoài");
    assert_shape(&border, [2.75; 4], [2.25; 4], "viền ngoài");
}

/// Một lần gọi `compact_card` cho mỗi bảng trong 2000 bảng ở zoom nhỏ nhất.
fn cards_of_2000_tables() -> (Vec<Bounds<Pixels>>, NodeStyle) {
    let cards = generate(2000, 1)
        .tables
        .iter()
        .map(|table| card_bounds((0.0, 0.0), table.columns.len(), UiSize::Medium, MIN_ZOOM))
        .collect();
    let style = node_style(MIN_ZOOM, false, &palette(UiMode::Light));
    (cards, style)
}

#[test]
fn perf_u23_01_2000_tables_are_6000_quads_without_allocating() {
    let (cards, style) = cards_of_2000_tables();
    let mut quads = Vec::with_capacity(3 * cards.len());
    let before = ALLOCATIONS.get();
    for &bounds in &cards {
        quads.extend(compact_card(bounds, &style, MIN_ZOOM, UiSize::Medium));
    }
    let allocations = ALLOCATIONS.get() - before;
    assert_eq!(quads.len(), 6000);
    assert_eq!(allocations, 0);
}

#[test]
#[cfg_attr(debug_assertions, ignore = "mốc chỉ áp dụng cho bản release")]
fn perf_u23_01_cards_of_2000_tables_within_1_ms() {
    let (cards, style) = cards_of_2000_tables();
    let best = (0..5)
        .map(|_| {
            let start = Instant::now();
            for &bounds in &cards {
                black_box(compact_card(
                    black_box(bounds),
                    &style,
                    MIN_ZOOM,
                    UiSize::Medium,
                ));
            }
            start.elapsed()
        })
        .min()
        .expect("5 lần đo");
    assert!(best <= Duration::from_millis(1), "mất {best:?}");
}
