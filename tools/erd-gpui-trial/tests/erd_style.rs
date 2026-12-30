//! U3 bước 5–6: `node_style`, `column_view`, `edge_style`, `edge_ends`.

mod fixtures;
mod ui;

use erd_gpui_trial::erd::edge::{edge_ends, edge_style};
use erd_gpui_trial::erd::selection::Selection;
use erd_gpui_trial::erd::table_node::{DETAIL_MIN_ZOOM, column_view, node_style};
use erd_gpui_trial::theme::tokens::{mix, palette};
use erd_gpui_trial::theme::{UiMode, UiSize};
use fixtures::{column, edge, rect};
use ui::{assert_color, assert_px};

const MODES: [UiMode; 2] = [UiMode::Light, UiMode::Dark];

#[test]
fn u3_b5_node_style_by_zoom_and_selection() {
    let below = DETAIL_MIN_ZOOM - 0.01;
    for mode in MODES {
        let p = palette(mode);
        for (zoom, selected, compact, width) in [
            (1.0, false, false, 1.5),
            (1.0, true, false, 3.0),
            (DETAIL_MIN_ZOOM, false, false, 1.5),
            (DETAIL_MIN_ZOOM, true, false, 3.0),
            (below, false, true, 5.0),
            (below, true, true, 14.0),
            (0.1, false, true, 5.0),
            (2.0, true, false, 3.0),
        ] {
            let style = node_style(zoom, selected, &p);
            let case = format!("{mode:?} zoom {zoom} selected {selected}");
            assert_eq!(style.compact, compact, "{case}");
            assert_px(style.border_width, width, &case);
            assert_color(style.bg, p.surface, &case);
            assert_color(style.header_bg, mix(p.accent, p.surface, 0.2), &case);
            assert_color(style.header_border, p.line, &case);
            assert_color(
                style.border,
                if selected { p.focus } else { p.muted },
                &case,
            );
        }
    }
}

#[test]
fn u3_b5_column_view_key_label_weight_and_colors() {
    for mode in MODES {
        let p = palette(mode);
        for (is_pk, is_fk, key, weight) in [
            (true, false, "PK", 600),
            (true, true, "PK", 600),
            (false, true, "FK", 400),
            (false, false, "", 400),
        ] {
            for (not_null, name) in [(true, "mã_đơn *"), (false, "mã_đơn")] {
                let mut source = column("mã_đơn");
                (source.is_pk, source.is_fk, source.not_null) = (is_pk, is_fk, not_null);
                let view = column_view(&source, &p);
                let case = format!("{mode:?} pk {is_pk} fk {is_fk} nn {not_null}");
                assert_eq!(view.key, key, "{case}");
                assert_eq!(view.name, name, "{case}");
                assert_eq!(view.name_weight, weight, "{case}");
                assert_color(view.key_color, if is_pk { p.ink } else { p.muted }, &case);
                assert_color(view.type_color, p.muted, &case);
            }
        }
    }
}

#[test]
fn u3_b6_only_the_selected_fk_is_highlighted_and_labelled() {
    let labelled = edge(1, 0, 2);
    let mut second_pair = labelled.clone();
    second_pair.label = None;
    for mode in MODES {
        let p = palette(mode);
        for (edge, show_label) in [(&labelled, true), (&second_pair, false)] {
            let style = edge_style(edge, Selection::ForeignKey(1), &p);
            assert_color(style.color, p.accent, "selected color");
            assert_color(style.label_color, p.accent, "selected label");
            assert_px(style.width, 2.0, "selected width");
            assert_eq!(style.show_label, show_label);
        }
        // Chọn bảng ở một đầu cạnh, hoặc bảng cùng chỉ số với FK, không đổi kiểu cạnh.
        for selection in [
            Selection::None,
            Selection::ForeignKey(0),
            Selection::Table(0),
            Selection::Table(1),
            Selection::Table(2),
        ] {
            let style = edge_style(&labelled, selection, &p);
            let case = format!("{mode:?} {selection:?}");
            assert_color(style.color, p.line, &case);
            assert_color(style.label_color, p.muted, &case);
            assert_px(style.width, 1.25, &case);
            assert!(!style.show_label, "{case}");
        }
    }
}

#[test]
fn u3_b6_edge_ends_sit_on_the_column_rows_of_both_sides() {
    let nodes = [
        rect(10.0, 20.0, 300.0, 200.0),
        rect(500.0, -40.0, 250.0, 100.0),
    ];
    for (size, root) in [
        (UiSize::Small, 14.0),
        (UiSize::Medium, 16.0),
        (UiSize::Large, 18.0),
    ] {
        let mut link = edge(0, 0, 1);
        (link.source_column, link.target_column) = (Some(2), Some(0));
        let ends = edge_ends(&link, &nodes, size);
        assert_px(ends.source.x, 310.0, "source x");
        assert_px(ends.source.y, 20.0 + 5.75 * root, "source y");
        assert_px(ends.target.x, 500.0, "target x");
        assert_px(ends.target.y, -40.0 + 2.75 * root, "target y");

        (link.source_column, link.target_column) = (None, None);
        let ends = edge_ends(&link, &nodes, size);
        assert_px(ends.source.y, 20.0 + 1.25 * root, "header source y");
        assert_px(ends.target.y, -40.0 + 1.25 * root, "header target y");
    }
}

#[test]
fn u3_b6_edge_ends_use_edge_direction_not_node_order() {
    let nodes = [rect(0.0, 0.0, 100.0, 100.0), rect(400.0, 0.0, 100.0, 100.0)];
    let back = edge_ends(&edge(0, 1, 0), &nodes, UiSize::Medium);
    assert_px(back.source.x, 500.0, "source x");
    assert_px(back.target.x, 0.0, "target x");
    let own = edge_ends(&edge(0, 1, 1), &nodes, UiSize::Medium);
    assert_px(own.source.x, 500.0, "self source x");
    assert_px(own.target.x, 400.0, "self target x");
}
