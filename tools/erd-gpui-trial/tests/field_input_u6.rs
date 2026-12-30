//! RG-U6-01: `field_input::style` giữ nguyên khi `FieldInput` thêm đủ loại ở U6. Ô tìm của ERD dùng
//! khung này.

mod ui;

use erd_gpui_trial::gc::VisualState;
use erd_gpui_trial::gc::inputs::field_input;
use erd_gpui_trial::theme::{AppTheme, UiMode, UiSize};
use ui::{assert_color, assert_px, hex};

struct Colors {
    bg: u32,
    fg: u32,
    border: u32,
    opacity: f32,
}

#[test]
fn rg_u6_01_field_input_style_is_unchanged_for_every_state_theme_and_size() {
    let colors = |bg, fg, border, opacity| Colors {
        bg,
        fg,
        border,
        opacity,
    };
    // disabled, error, focused, thường.
    let light = [
        colors(0xf0f0f0, 0xa1a1a6, 0xd2d2d7, 0.6),
        colors(0xffffff, 0xc92a2a, 0xc92a2a, 1.0),
        colors(0xffffff, 0x1d1d1f, 0x0066cc, 1.0),
        colors(0xffffff, 0x1d1d1f, 0xd2d2d7, 1.0),
    ];
    let dark = [
        colors(0x2a2a2c, 0x7a7a7a, 0x424245, 0.6),
        colors(0x2a2a2c, 0xff6b6b, 0xff6b6b, 1.0),
        colors(0x2a2a2c, 0xffffff, 0x0066cc, 1.0),
        colors(0x2a2a2c, 0xffffff, 0x424245, 1.0),
    ];
    // cỡ, cao, bo md, bo pill, chữ.
    let sizes = [
        (UiSize::Small, 32.0, 9.625, 8749.125, 12.0),
        (UiSize::Medium, 36.0, 11.0, 9999.0, 14.0),
        (UiSize::Large, 40.0, 12.375, 11248.875, 17.0),
    ];
    for (mode, table) in [(UiMode::Light, &light), (UiMode::Dark, &dark)] {
        for (size, height, md, pill_radius, font_size) in sizes {
            let theme = AppTheme {
                mode,
                size,
                reduced_motion: false,
            };
            for bits in 0u8..64 {
                let state = VisualState {
                    hovered: bits & 1 != 0,
                    selected: bits & 2 != 0,
                    focused: bits & 4 != 0,
                    disabled: bits & 8 != 0,
                    loading: bits & 16 != 0,
                    error: bits & 32 != 0,
                };
                let row = if state.disabled {
                    0
                } else if state.error {
                    1
                } else if state.focused {
                    2
                } else {
                    3
                };
                let want = &table[row];
                for pill in [false, true] {
                    let got = field_input::style(pill, state, &theme);
                    let label = format!("{mode:?} {size:?} pill={pill} {state:?}");
                    assert_color(got.bg, hex(want.bg), &format!("{label} nền"));
                    assert_color(got.fg, hex(want.fg), &format!("{label} chữ"));
                    assert_color(got.border, hex(want.border), &format!("{label} viền"));
                    assert_px(got.opacity, want.opacity, &format!("{label} opacity"));
                    assert_px(got.border_width, 1.0, &format!("{label} border_width"));
                    assert_px(got.height, height, &format!("{label} cao"));
                    let radius = if pill { pill_radius } else { md };
                    assert_px(got.radius, radius, &format!("{label} bo"));
                    assert_px(got.font_size, font_size, &format!("{label} cỡ chữ"));
                    assert_px(got.padding_x, height / 3.0, &format!("{label} padding_x"));
                }
            }
        }
    }
}
