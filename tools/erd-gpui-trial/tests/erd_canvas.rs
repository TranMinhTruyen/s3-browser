//! U3 bước 7–8: zoom, lưới, minimap, lọc theo khung nhìn.
//! U11 bước 8: giao diện canvas.
//! U18: khung vùng đang xem trên minimap.

mod fixtures;
mod ui;

use erd_gpui_trial::erd::canvas::{
    LENS_INSET, LENS_MIN, appearance, clamp_zoom, lens_frame, minimap_size, shows_minor_grid,
    visible_edges, visible_nodes, zoom_in, zoom_out,
};
use erd_gpui_trial::erd::edge::EdgeEnds;
use erd_gpui_trial::erd::{Extent, Point, Rect};
use erd_gpui_trial::theme::{UiMode, UiSize, tokens::palette};
use fixtures::{rect, square};
use jellyflow_gpui_kit::{BackgroundPattern, CanvasAppearance, CanvasBackground, CanvasTheme};
use ui::assert_px;

#[test]
fn u3_b7_zoom_is_clamped_and_steps_by_1_2() {
    for (zoom, want) in [
        (0.05, 0.1),
        (-1.0, 0.1),
        (0.0, 0.1),
        (0.1, 0.1),
        (1.0, 1.0),
        (2.0, 2.0),
        (3.0, 2.0),
    ] {
        assert_px(clamp_zoom(zoom), want, &format!("clamp {zoom}"));
    }
    assert_px(zoom_in(1.0), 1.2, "in 1");
    assert_px(zoom_in(1.9), 2.0, "in 1.9");
    assert_px(zoom_in(2.0), 2.0, "in 2");
    assert_px(zoom_out(1.2), 1.0, "out 1.2");
    assert_px(zoom_out(0.11), 0.1, "out 0.11");
    assert_px(zoom_out(0.1), 0.1, "out 0.1");
}

#[test]
fn u3_b7_minor_grid_and_minimap_size() {
    assert!(!shows_minor_grid(0.1));
    assert!(!shows_minor_grid(0.29));
    assert!(shows_minor_grid(0.3));
    assert!(shows_minor_grid(2.0));
    for (size, width, height) in [
        (UiSize::Small, 154.0, 105.0),
        (UiSize::Medium, 176.0, 120.0),
        (UiSize::Large, 198.0, 135.0),
    ] {
        let minimap = minimap_size(size);
        assert_px(minimap.width, width, &format!("{size:?} width"));
        assert_px(minimap.height, height, &format!("{size:?} height"));
    }
}

#[test]
fn u3_b8_visible_nodes_keeps_intersecting_and_touching_nodes() {
    // Khung nhìn x: -200..800, y: -100..500.
    let view = rect(-200.0, -100.0, 1000.0, 600.0);
    let nodes = [
        square(0.0, 0.0),                     // trong
        square(-301.0, 0.0),                  // ngoài trái
        square(-300.0, 0.0),                  // chạm trái
        square(800.0, 0.0),                   // chạm phải
        square(801.0, 0.0),                   // ngoài phải
        square(0.0, -201.0),                  // ngoài trên
        square(0.0, -200.0),                  // chạm trên
        square(0.0, 500.0),                   // chạm dưới
        square(0.0, 501.0),                   // ngoài dưới
        square(800.0, 500.0),                 // chạm góc
        square(750.0, 450.0),                 // giao một phần
        rect(-500.0, -500.0, 2000.0, 2000.0), // bao cả khung nhìn
        square(5000.0, 5000.0),               // ngoài xa
    ];
    assert_eq!(visible_nodes(&nodes, view), vec![0, 2, 3, 6, 7, 9, 10, 11]);
    assert_eq!(visible_nodes(&[], view), Vec::<usize>::new());
}

fn ends(source: (f32, f32), target: (f32, f32)) -> EdgeEnds {
    EdgeEnds {
        source: Point {
            x: source.0,
            y: source.1,
        },
        target: Point {
            x: target.0,
            y: target.1,
        },
    }
}

#[test]
fn u3_b8_visible_edges_uses_the_box_of_both_ends() {
    let view = rect(0.0, 0.0, 1000.0, 600.0);
    let edges = [
        ends((-500.0, 300.0), (1500.0, 300.0)), // cắt ngang, hai đầu ở ngoài
        ends((500.0, -300.0), (500.0, 900.0)),  // cắt dọc, hai đầu ở ngoài
        ends((10.0, 10.0), (20.0, 20.0)),       // trong
        ends((-300.0, 100.0), (-100.0, 100.0)), // ngoài trái
        ends((1100.0, 100.0), (1300.0, 100.0)), // ngoài phải
        ends((100.0, -50.0), (300.0, -1.0)),    // ngoài trên
        ends((100.0, 601.0), (300.0, 900.0)),   // ngoài dưới
        ends((1500.0, 900.0), (-500.0, -300.0)), // ngược chiều, khung bao cả khung nhìn
    ];
    assert_eq!(visible_edges(&edges, view), vec![0, 1, 2, 7]);
    assert_eq!(visible_edges(&[], view), Vec::<usize>::new());
}

#[test]
fn u3_b8_visible_edges_widens_20_px_horizontally_only() {
    let view = rect(0.0, 0.0, 1000.0, 600.0);
    let edges = [
        ends((-100.0, 100.0), (-20.0, 100.0)), // đoạn gập chạm mép trái
        ends((-100.0, 100.0), (-21.0, 100.0)), // còn cách 1 px
        ends((1020.0, 100.0), (1200.0, 100.0)), // chạm mép phải
        ends((1021.0, 100.0), (1200.0, 100.0)),
        ends((1200.0, 100.0), (1020.0, 100.0)), // đích ở bên trái nguồn
        ends((100.0, -10.0), (200.0, -10.0)),   // không nới theo chiều dọc
        ends((100.0, 610.0), (200.0, 610.0)),
        ends((100.0, 0.0), (200.0, 0.0)),     // nằm đúng mép trên
        ends((100.0, 600.0), (200.0, 600.0)), // nằm đúng mép dưới
    ];
    assert_eq!(visible_edges(&edges, view), vec![0, 2, 4, 7, 8]);
}

const MODES: [UiMode; 2] = [UiMode::Light, UiMode::Dark];

#[test]
fn rg_u11_02_appearance_keeps_the_canvas_settings() {
    for mode in MODES {
        let p = palette(mode);
        let got = appearance(mode);
        assert!(!got.default_edge_labels, "{mode:?} default_edge_labels");
        assert_eq!(got.ui_scale, Some(1.0), "{mode:?} ui_scale");
        assert!(got.lock_simplified_lod_size, "{mode:?} lod size");
        assert_eq!(got.theme.surface.background, p.page, "{mode:?} page");
        assert_eq!(got.theme.edges.selected, p.accent, "{mode:?} selected");
    }
}

#[test]
fn u11_b8_minimap_has_no_edges() {
    for mode in MODES {
        assert!(!appearance(mode).minimap_show_edges, "{mode:?}");
    }
}

/// Bản dựng của `screen.rs` trước U11 bước 8, chỉ khác `minimap_show_edges`.
#[test]
fn u11_b8_nothing_else_in_the_appearance_changes() {
    for (mode, mut theme) in [
        (UiMode::Light, CanvasTheme::light()),
        (UiMode::Dark, CanvasTheme::dark()),
    ] {
        let p = palette(mode);
        theme.surface.background = p.page;
        theme.edges.structural = p.line;
        theme.edges.reference = p.line;
        theme.edges.flow = p.line;
        theme.edges.selected = p.accent;
        let mut want = CanvasAppearance::default()
            .with_theme(theme)
            .with_background(CanvasBackground::new(BackgroundPattern::None))
            .with_default_edge_labels(false);
        want.ui_scale = Some(1.0);
        want.lock_simplified_lod_size = true;
        want.minimap_show_edges = false;
        assert_eq!(appearance(mode), want, "{mode:?}");
    }
}

// U18 bước 1: lens_frame

fn panel() -> Rect {
    rect(0.0, 0.0, 176.0, 120.0)
}

fn assert_frame(lens: Rect, panel: Rect, want: Rect) {
    let what = format!("lens {lens:?} panel {panel:?}");
    let got = lens_frame(lens, panel).unwrap_or_else(|| panic!("{what}: None"));
    for (got, want, field) in [
        (got.x, want.x, "x"),
        (got.y, want.y, "y"),
        (got.width, want.width, "width"),
        (got.height, want.height, "height"),
    ] {
        assert!(
            (got - want).abs() <= 1e-3,
            "{what}: {field} = {got}, muốn {want}"
        );
    }
}

#[test]
fn u18_b1_constants() {
    let Extent { width, height } = LENS_MIN;
    assert_eq!((width, height, LENS_INSET), (16.0, 10.0, 2.0));
}

#[test]
fn u18_b1_tiny_lens_grows_around_its_center() {
    let lens = rect(87.0, 59.0, 2.0, 2.0);
    assert_frame(lens, panel(), rect(80.0, 55.0, 16.0, 10.0));
}

#[test]
fn u18_b1_tiny_lens_in_a_corner_stays_inside_the_inset_panel() {
    for (lens, want) in [
        ((0.0, 0.0), (2.0, 2.0)),
        ((174.0, 0.0), (158.0, 2.0)),
        ((0.0, 118.0), (2.0, 108.0)),
        ((174.0, 118.0), (158.0, 108.0)),
    ] {
        assert_frame(
            rect(lens.0, lens.1, 2.0, 2.0),
            panel(),
            rect(want.0, want.1, 16.0, 10.0),
        );
    }
}

#[test]
fn u18_b1_only_the_short_side_grows() {
    for (lens, want) in [
        // Rộng đủ, thấp.
        (rect(50.0, 40.0, 30.0, 6.0), rect(50.0, 38.0, 30.0, 10.0)),
        // Cao đủ, hẹp.
        (rect(60.0, 30.0, 4.0, 20.0), rect(54.0, 30.0, 16.0, 20.0)),
    ] {
        assert_frame(lens, panel(), want);
    }
}

#[test]
fn u18_b1_just_below_the_minimum_on_one_side_still_gets_a_frame() {
    assert_frame(
        rect(50.0, 40.0, 15.9, 10.0),
        panel(),
        rect(49.95, 40.0, 16.0, 10.0),
    );
    assert_frame(
        rect(50.0, 40.0, 16.0, 9.9),
        panel(),
        rect(50.0, 39.95, 16.0, 10.0),
    );
}

#[test]
fn u18_b1_long_side_never_exceeds_the_inset_panel() {
    assert_frame(
        rect(60.0, -40.0, 4.0, 200.0),
        panel(),
        rect(54.0, 2.0, 16.0, 116.0),
    );
    assert_frame(
        rect(-20.0, 50.0, 300.0, 4.0),
        panel(),
        rect(2.0, 47.0, 172.0, 10.0),
    );
}

#[test]
fn u18_b1_offset_panel_moves_the_frame_by_the_same_amount() {
    let moved = rect(500.0, 300.0, 176.0, 120.0);
    assert_frame(
        rect(587.0, 359.0, 2.0, 2.0),
        moved,
        rect(580.0, 355.0, 16.0, 10.0),
    );
    assert_frame(
        rect(500.0, 300.0, 2.0, 2.0),
        moved,
        rect(502.0, 302.0, 16.0, 10.0),
    );
    assert_frame(
        rect(674.0, 418.0, 2.0, 2.0),
        moved,
        rect(658.0, 408.0, 16.0, 10.0),
    );
}

#[test]
fn u18_b1_panel_smaller_than_the_minimum_limits_the_frame() {
    assert_frame(
        rect(5.0, 3.0, 2.0, 2.0),
        rect(0.0, 0.0, 12.0, 8.0),
        rect(2.0, 2.0, 8.0, 4.0),
    );
}

#[test]
fn u18_b1_no_room_inside_the_panel_draws_nothing() {
    let lens = rect(1.0, 1.0, 2.0, 2.0);
    for panel in [
        rect(0.0, 0.0, 4.0, 4.0),
        rect(0.0, 0.0, 4.0, 120.0),
        rect(0.0, 0.0, 176.0, 4.0),
        rect(0.0, 0.0, 0.0, 0.0),
        rect(0.0, 0.0, -176.0, -120.0),
    ] {
        assert_eq!(lens_frame(lens, panel), None, "{panel:?}");
    }
}

#[test]
fn u18_b1_non_finite_numbers_draw_nothing() {
    fn with(mut rect: Rect, field: usize, value: f32) -> Rect {
        *[&mut rect.x, &mut rect.y, &mut rect.width, &mut rect.height][field] = value;
        rect
    }
    let lens = rect(87.0, 59.0, 2.0, 2.0);
    for value in [f32::NAN, f32::INFINITY, f32::NEG_INFINITY] {
        for field in 0..4 {
            assert_eq!(
                lens_frame(with(lens, field, value), panel()),
                None,
                "lens field {field} = {value}"
            );
            assert_eq!(
                lens_frame(lens, with(panel(), field, value)),
                None,
                "panel field {field} = {value}"
            );
        }
    }
}

// RG-U18-01

#[test]
fn rg_u18_01_a_large_enough_lens_gets_no_extra_frame() {
    for lens in [
        rect(50.0, 40.0, 16.0, 10.0),
        rect(50.0, 40.0, 22.0, 13.0),
        rect(0.0, 0.0, 16.0, 10.0),
        panel(),
        rect(-50.0, -50.0, 400.0, 300.0),
    ] {
        assert_eq!(lens_frame(lens, panel()), None, "{lens:?}");
    }
}
