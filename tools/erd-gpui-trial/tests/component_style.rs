//! U2 bước 4: `style` của component, `icon_color`, `press_scale`,
//! `title_bar::height`, `is_truncated`.

mod ui;

use erd_gpui_trial::gc::buttons::{ButtonVariant, action_icon, button, press_scale};
use erd_gpui_trial::gc::display::badge::{self, BadgeVariant};
use erd_gpui_trial::gc::display::{list_row, truncated_text};
use erd_gpui_trial::gc::inputs::field_input;
use erd_gpui_trial::gc::layouts::window::title_bar;
use erd_gpui_trial::gc::{ComponentStyle, ControlSize, VisualState};
use erd_gpui_trial::theme::tokens::{Palette, nav, palette};
use erd_gpui_trial::theme::{AppTheme, UiMode, UiSize};
use gpui_kit::Hsla;
use ui::{assert_color, assert_px, assert_transparent, with_alpha};

const MODES: [UiMode; 2] = [UiMode::Light, UiMode::Dark];
const SIZES: [UiSize; 3] = [UiSize::Small, UiSize::Medium, UiSize::Large];
const CONTROLS: [ControlSize; 5] = [
    ControlSize::Xs,
    ControlSize::Sm,
    ControlSize::Md,
    ControlSize::Lg,
    ControlSize::Xl,
];
// Hàng: Small, Medium, Large; cột: Xs đến Xl.
const ACTION_ICON_HEIGHT: [[f32; 5]; 3] = [
    [16.0, 20.0, 24.0, 30.0, 38.0],
    [18.0, 22.0, 28.0, 34.0, 44.0],
    [20.0, 24.0, 32.0, 38.0, 50.0],
];
const BUTTON_HEIGHT: [[f32; 5]; 3] = [
    [26.0, 32.0, 36.0, 44.0, 52.0],
    [30.0, 36.0, 42.0, 50.0, 60.0],
    [34.0, 40.0, 48.0, 56.0, 68.0],
];
const BUTTON_PADDING: [[f32; 5]; 3] = [
    [12.25, 15.75, 19.25, 22.75, 28.0],
    [14.0, 18.0, 22.0, 26.0, 32.0],
    [15.75, 20.25, 24.75, 29.25, 36.0],
];
const CONTROL_FONT: [[f32; 5]; 3] = [
    [10.0, 12.0, 14.0, 17.0, 21.0],
    [12.0, 14.0, 17.0, 21.0, 28.0],
    [14.0, 17.0, 21.0, 28.0, 34.0],
];
const RADIUS_SM: [f32; 3] = [7.0, 8.0, 9.0];
const RADIUS_MD: [f32; 3] = [9.625, 11.0, 12.375];
const RADIUS_PILL: [f32; 3] = [8749.125, 9999.0, 11248.875];
const FONT_SM: [f32; 3] = [12.0, 14.0, 17.0];

fn theme(mode: UiMode, size: UiSize) -> AppTheme {
    AppTheme {
        mode,
        size,
        reduced_motion: false,
    }
}

fn state(set: impl FnOnce(&mut VisualState)) -> VisualState {
    let mut s = VisualState::default();
    set(&mut s);
    s
}

/// `None` là "trong suốt".
fn assert_paint(actual: Hsla, expected: Option<Hsla>, label: &str) {
    match expected {
        Some(color) => assert_color(actual, color, label),
        None => assert_transparent(actual, label),
    }
}

fn button_states() -> [(&'static str, VisualState); 9] {
    [
        ("thường", VisualState::default()),
        ("hover", state(|s| s.hovered = true)),
        ("khoá", state(|s| s.disabled = true)),
        ("đang tải", state(|s| s.loading = true)),
        (
            "khoá + hover + đang tải",
            state(|s| {
                s.disabled = true;
                s.hovered = true;
                s.loading = true;
            }),
        ),
        (
            "đang tải + hover",
            state(|s| {
                s.loading = true;
                s.hovered = true;
            }),
        ),
        ("chọn", state(|s| s.selected = true)),
        ("focus", state(|s| s.focused = true)),
        ("lỗi", state(|s| s.error = true)),
    ]
}

/// (nền, chữ) theo bảng `style` của nút.
fn button_colors(variant: ButtonVariant, s: VisualState, p: &Palette) -> (Option<Hsla>, Hsla) {
    let n = nav();
    let filled = |bg: Hsla, hover: Hsla| {
        if s.disabled {
            (Some(p.disabled_bg), p.line)
        } else if s.loading || !s.hovered {
            (Some(bg), p.on_dark)
        } else {
            (Some(hover), p.on_dark)
        }
    };
    let bare = |ink: Hsla, hover_bg: Hsla, hover_ink: Hsla, off: Hsla| {
        if s.disabled || s.loading {
            (None, off)
        } else if s.hovered {
            (Some(hover_bg), hover_ink)
        } else {
            (None, ink)
        }
    };
    match variant {
        ButtonVariant::Filled => filled(p.accent_fill, p.filled_hover),
        ButtonVariant::Gray => filled(p.gray, p.gray_hover),
        ButtonVariant::Green => filled(p.green, p.green_hover),
        ButtonVariant::Red => filled(p.red, p.red_hover),
        ButtonVariant::Quiet => bare(p.ink, with_alpha(p.ink, 0.08), p.ink, p.line),
        ButtonVariant::QuietDanger => bare(p.danger, with_alpha(p.danger, 0.1), p.danger, p.line),
        ButtonVariant::Nav => bare(n.ink, n.hover, n.ink, n.muted),
        ButtonVariant::NavClose => bare(n.ink, p.red, p.on_dark, n.muted),
    }
}

const VARIANTS: [ButtonVariant; 8] = [
    ButtonVariant::Filled,
    ButtonVariant::Gray,
    ButtonVariant::Green,
    ButtonVariant::Red,
    ButtonVariant::Quiet,
    ButtonVariant::QuietDanger,
    ButtonVariant::Nav,
    ButtonVariant::NavClose,
];

type ButtonStyle = fn(ButtonVariant, ControlSize, bool, VisualState, &AppTheme) -> ComponentStyle;

fn check_button_colors(style: ButtonStyle) {
    for mode in MODES {
        let p = palette(mode);
        for variant in VARIANTS {
            for (name, s) in button_states() {
                let got = style(
                    variant,
                    ControlSize::Md,
                    false,
                    s,
                    &theme(mode, UiSize::Medium),
                );
                let label = format!("{mode:?} {variant:?} {name}");
                let (bg, fg) = button_colors(variant, s, &p);
                assert_paint(got.bg, bg, &format!("{label} nền"));
                assert_color(got.fg, fg, &format!("{label} chữ"));
                assert_transparent(got.border, &format!("{label} viền"));
                assert_px(got.border_width, 0.0, &format!("{label} border_width"));
                assert_px(got.opacity, 1.0, &format!("{label} opacity"));
            }
        }
    }
}

#[test]
fn u2_b4_action_icon_colors_per_variant_and_state() {
    check_button_colors(action_icon::style);
}

#[test]
fn u2_b4_button_colors_per_variant_and_state() {
    check_button_colors(button::style);
}

#[test]
fn u2_b4_action_icon_dimensions() {
    for (si, size) in SIZES.into_iter().enumerate() {
        for (ci, control) in CONTROLS.into_iter().enumerate() {
            for pill in [false, true] {
                let got = action_icon::style(
                    ButtonVariant::Quiet,
                    control,
                    pill,
                    VisualState::default(),
                    &theme(UiMode::Light, size),
                );
                let label = format!("{size:?} {control:?} pill={pill}");
                let radius = match (pill, ci) {
                    (true, _) => RADIUS_PILL[si],
                    (false, 0 | 1) => RADIUS_SM[si],
                    (false, _) => RADIUS_MD[si],
                };
                assert_px(
                    got.height,
                    ACTION_ICON_HEIGHT[si][ci],
                    &format!("{label} cao"),
                );
                assert_px(got.radius, radius, &format!("{label} bo"));
                assert_px(got.font_size, CONTROL_FONT[si][ci], &format!("{label} chữ"));
                assert_px(got.padding_x, 0.0, &format!("{label} padding_x"));
            }
        }
    }
}

#[test]
fn u2_b4_button_dimensions() {
    for (si, size) in SIZES.into_iter().enumerate() {
        for (ci, control) in CONTROLS.into_iter().enumerate() {
            for pill in [false, true] {
                let got = button::style(
                    ButtonVariant::Filled,
                    control,
                    pill,
                    VisualState::default(),
                    &theme(UiMode::Light, size),
                );
                let label = format!("{size:?} {control:?} pill={pill}");
                let radius = if pill { RADIUS_PILL[si] } else { RADIUS_MD[si] };
                assert_px(got.height, BUTTON_HEIGHT[si][ci], &format!("{label} cao"));
                assert_px(got.radius, radius, &format!("{label} bo"));
                assert_px(got.font_size, CONTROL_FONT[si][ci], &format!("{label} chữ"));
                assert_px(
                    got.padding_x,
                    BUTTON_PADDING[si][ci],
                    &format!("{label} padding_x"),
                );
            }
        }
    }
}

#[test]
fn u2_b4_press_scale() {
    let normal = VisualState::default();
    assert_px(press_scale(true, normal, false), 0.95, "nhấn");
    assert_px(press_scale(false, normal, false), 1.0, "không nhấn");
    assert_px(press_scale(true, normal, true), 1.0, "giảm chuyển động");
    assert_px(
        press_scale(true, state(|s| s.disabled = true), false),
        1.0,
        "khoá",
    );
    assert_px(
        press_scale(true, state(|s| s.loading = true), false),
        1.0,
        "đang tải",
    );
    for (name, s) in [
        ("hover", state(|s| s.hovered = true)),
        ("chọn", state(|s| s.selected = true)),
        ("focus", state(|s| s.focused = true)),
        ("lỗi", state(|s| s.error = true)),
    ] {
        assert_px(press_scale(true, s, false), 0.95, name);
    }
}

#[test]
fn u2_b4_badge_style() {
    for mode in MODES {
        let p = palette(mode);
        let light_alpha = if mode == UiMode::Light { 0.1 } else { 0.15 };
        for (si, size) in SIZES.into_iter().enumerate() {
            for tint in [p.accent, p.danger] {
                let t = theme(mode, size);
                for variant in [BadgeVariant::Light, BadgeVariant::Outline] {
                    let got = badge::style(variant, tint, &t);
                    let label = format!("{mode:?} {size:?} {variant:?}");
                    assert_color(got.fg, tint, &format!("{label} chữ"));
                    match variant {
                        BadgeVariant::Light => {
                            assert_color(got.bg, with_alpha(tint, light_alpha), &label);
                            assert_transparent(got.border, &format!("{label} viền"));
                            assert_px(got.border_width, 0.0, &format!("{label} border_width"));
                        }
                        BadgeVariant::Outline => {
                            assert_transparent(got.bg, &format!("{label} nền"));
                            assert_color(got.border, tint, &format!("{label} viền"));
                            assert_px(got.border_width, 1.0, &format!("{label} border_width"));
                        }
                    }
                    assert_px(got.height, [18.0, 20.0, 22.0][si], &format!("{label} cao"));
                    assert_px(got.radius, RADIUS_PILL[si], &format!("{label} bo"));
                    assert_px(got.font_size, [9.625, 11.0, 12.375][si], &label);
                    assert_px(got.padding_x, [8.75, 10.0, 11.25][si], &label);
                    assert_px(got.opacity, 1.0, &format!("{label} opacity"));
                }
            }
        }
    }
}

#[test]
fn u2_b4_list_row_style_and_icon_color_by_state_priority() {
    for mode in MODES {
        let p = palette(mode);
        let t = theme(mode, UiSize::Medium);
        // (tên, trạng thái, nền, chữ, icon)
        let rows = [
            ("thường", VisualState::default(), None, p.ink, p.muted),
            (
                "hover",
                state(|s| s.hovered = true),
                Some(p.fill),
                p.ink,
                p.muted,
            ),
            (
                "chọn",
                state(|s| s.selected = true),
                Some(p.accent_fill),
                p.on_dark,
                p.on_dark,
            ),
            (
                "chọn + hover",
                state(|s| {
                    s.selected = true;
                    s.hovered = true;
                }),
                Some(p.accent_fill),
                p.on_dark,
                p.on_dark,
            ),
            ("khoá", state(|s| s.disabled = true), None, p.line, p.line),
            (
                "khoá + chọn + hover",
                state(|s| {
                    s.disabled = true;
                    s.selected = true;
                    s.hovered = true;
                }),
                None,
                p.line,
                p.line,
            ),
        ];
        for (name, s, bg, fg, icon) in rows {
            let got = list_row::style(s, &t);
            let label = format!("{mode:?} {name}");
            assert_paint(got.bg, bg, &format!("{label} nền"));
            assert_color(got.fg, fg, &format!("{label} chữ"));
            assert_transparent(got.border, &format!("{label} viền"));
            assert_px(got.border_width, 0.0, &format!("{label} border_width"));
            assert_px(got.opacity, 1.0, &format!("{label} opacity"));
            assert_color(list_row::icon_color(s, &t), icon, &format!("{label} icon"));
        }
    }
}

#[test]
fn u2_b4_list_row_dimensions() {
    for (si, size) in SIZES.into_iter().enumerate() {
        let got = list_row::style(VisualState::default(), &theme(UiMode::Light, size));
        let label = format!("{size:?}");
        assert_px(got.height, [28.0, 32.0, 36.0][si], &format!("{label} cao"));
        assert_px(got.radius, RADIUS_MD[si], &format!("{label} bo"));
        assert_px(got.font_size, FONT_SM[si], &format!("{label} chữ"));
        assert_px(
            got.padding_x,
            [7.0, 8.0, 9.0][si],
            &format!("{label} padding_x"),
        );
    }
}

#[test]
fn u2_b4_field_input_colors_by_state_priority() {
    for mode in MODES {
        let p = palette(mode);
        let t = theme(mode, UiSize::Medium);
        // (tên, trạng thái, nền, chữ, viền, opacity)
        let rows = [
            (
                "thường",
                VisualState::default(),
                p.input_bg,
                p.ink,
                p.input_border,
                1.0,
            ),
            (
                "hover",
                state(|s| s.hovered = true),
                p.input_bg,
                p.ink,
                p.input_border,
                1.0,
            ),
            (
                "focus",
                state(|s| s.focused = true),
                p.input_bg,
                p.ink,
                p.accent_fill,
                1.0,
            ),
            (
                "lỗi",
                state(|s| s.error = true),
                p.input_bg,
                p.danger,
                p.danger,
                1.0,
            ),
            (
                "lỗi + focus + hover",
                state(|s| {
                    s.error = true;
                    s.focused = true;
                    s.hovered = true;
                }),
                p.input_bg,
                p.danger,
                p.danger,
                1.0,
            ),
            (
                "khoá",
                state(|s| s.disabled = true),
                p.disabled_bg,
                p.line,
                p.input_border,
                0.6,
            ),
            (
                "khoá + lỗi + focus + hover",
                state(|s| {
                    s.disabled = true;
                    s.error = true;
                    s.focused = true;
                    s.hovered = true;
                }),
                p.disabled_bg,
                p.line,
                p.input_border,
                0.6,
            ),
        ];
        for pill in [false, true] {
            for (name, s, bg, fg, border, opacity) in rows {
                let got = field_input::style(pill, s, &t);
                let label = format!("{mode:?} {name} pill={pill}");
                assert_color(got.bg, bg, &format!("{label} nền"));
                assert_color(got.fg, fg, &format!("{label} chữ"));
                assert_color(got.border, border, &format!("{label} viền"));
                assert_px(got.border_width, 1.0, &format!("{label} border_width"));
                assert_px(got.opacity, opacity, &format!("{label} opacity"));
            }
        }
    }
}

#[test]
fn u2_b4_field_input_dimensions() {
    for (si, size) in SIZES.into_iter().enumerate() {
        for pill in [false, true] {
            let got = field_input::style(pill, VisualState::default(), &theme(UiMode::Light, size));
            let label = format!("{size:?} pill={pill}");
            let height = [32.0, 36.0, 40.0][si];
            let radius = if pill { RADIUS_PILL[si] } else { RADIUS_MD[si] };
            assert_px(got.height, height, &format!("{label} cao"));
            assert_px(got.radius, radius, &format!("{label} bo"));
            assert_px(got.font_size, FONT_SM[si], &format!("{label} chữ"));
            assert_px(got.padding_x, height / 3.0, &format!("{label} padding_x"));
        }
    }
}

#[test]
fn u2_b4_title_bar_height_drops_window_border_when_maximized() {
    for (size, normal, maximized) in [
        (UiSize::Small, 39.0, 38.0),
        (UiSize::Medium, 45.0, 44.0),
        (UiSize::Large, 51.0, 50.0),
    ] {
        assert_px(title_bar::height(size, false), normal, &format!("{size:?}"));
        assert_px(
            title_bar::height(size, true),
            maximized,
            &format!("{size:?} phóng to"),
        );
    }
}

#[test]
fn u2_b4_title_bar_style_is_black_in_both_themes() {
    let n = nav();
    for mode in MODES {
        for (si, size) in SIZES.into_iter().enumerate() {
            for maximized in [false, true] {
                let got = title_bar::style(maximized, &theme(mode, size));
                let label = format!("{mode:?} {size:?} maximized={maximized}");
                assert_color(got.bg, n.bg, &format!("{label} nền"));
                assert_color(got.fg, n.ink, &format!("{label} chữ"));
                assert_transparent(got.border, &format!("{label} viền"));
                assert_px(got.border_width, 0.0, &format!("{label} border_width"));
                assert_px(got.height, title_bar::height(size, maximized), &label);
                assert_px(got.radius, 0.0, &format!("{label} bo"));
                assert_px(got.font_size, FONT_SM[si], &format!("{label} cỡ chữ"));
                assert_px(
                    got.padding_x,
                    [11.0, 12.0, 14.0][si],
                    &format!("{label} padding_x"),
                );
                assert_px(got.opacity, 1.0, &format!("{label} opacity"));
            }
        }
    }
}

#[test]
fn u2_b4_is_truncated_tolerates_half_a_pixel() {
    for (text, available, expected) in [
        (0.0, 0.0, false),
        (50.0, 100.0, false),
        (100.0, 100.0, false),
        (100.5, 100.0, false),
        (100.6, 100.0, true),
        (10.0, 0.0, true),
    ] {
        assert_eq!(
            truncated_text::is_truncated(text, available),
            expected,
            "chữ {text}, chỗ {available}"
        );
    }
}
