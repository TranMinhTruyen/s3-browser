//! U3 bước 7–8: zoom, lưới, minimap, lọc theo khung nhìn.

mod fixtures;
mod ui;

use erd_gpui_trial::erd::Point;
use erd_gpui_trial::erd::canvas::{
    clamp_zoom, minimap_size, shows_minor_grid, visible_edges, visible_nodes, zoom_in, zoom_out,
};
use erd_gpui_trial::erd::edge::EdgeEnds;
use erd_gpui_trial::theme::UiSize;
use fixtures::{rect, square};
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
