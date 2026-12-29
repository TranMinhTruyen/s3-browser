//! U2 bước 1-2: `theme/tokens.rs`, `rem`, `even_px`.

mod ui;

use std::collections::BTreeMap;

use erd_gpui_trial::theme::tokens::{Palette, fade, font_sizes, mix, nav, palette, radii, scales};
use erd_gpui_trial::theme::{UiMode, UiSize, even_px, rem, root_px};
use gpui_kit::Hsla;
use ui::{assert_color, assert_px, assert_rgb, hex, with_alpha};

const DESIGN_CSS: &str = concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../frontend/src/common/theme/design.css"
);

type Vars = BTreeMap<String, String>;

/// Các khai báo trong khối mở đầu bằng dòng `selector {`.
fn css_block(selector: &str) -> Vars {
    let css = std::fs::read_to_string(DESIGN_CSS).expect("đọc design.css");
    let header = format!("{selector} {{");
    let mut lines = css.lines().skip_while(|line| *line != header);
    assert!(
        lines.next().is_some(),
        "design.css không còn khối {selector}"
    );
    lines
        .take_while(|line| *line != "}")
        .filter_map(|line| line.trim().strip_suffix(';')?.split_once(':'))
        .map(|(name, value)| (name.trim().to_owned(), value.trim().to_owned()))
        .collect()
}

/// `#rgb`, `#rrggbb` hoặc `rgb(r g b / a%)`; giá trị khác không phải màu.
fn css_color(value: &str) -> Option<Hsla> {
    if let Some(digits) = value.strip_prefix('#') {
        let full: String = match digits.len() {
            3 => digits.chars().flat_map(|c| [c, c]).collect(),
            _ => digits.to_owned(),
        };
        return Some(hex(u32::from_str_radix(&full, 16).expect("mã hex")));
    }
    let body = value.strip_prefix("rgb(")?.strip_suffix("%)")?;
    let (rgb, alpha) = body.split_once('/').expect("rgb có alpha");
    let packed = rgb.split_whitespace().fold(0, |acc, part| {
        acc * 256 + part.parse::<u32>().expect("kênh")
    });
    Some(with_alpha(
        hex(packed),
        alpha.trim().parse::<f32>().expect("alpha") / 100.0,
    ))
}

/// Biến màu `--ds-*` của một khối, khoá là tên đã bỏ `--ds-` và đổi `-` thành `_`.
fn ds_colors(selector: &str) -> BTreeMap<String, Hsla> {
    css_block(selector)
        .iter()
        .filter_map(|(name, value)| {
            let name = name.strip_prefix("--ds-")?.replace('-', "_");
            Some((name, css_color(value)?))
        })
        .collect()
}

fn palette_field(p: &Palette, name: &str) -> Hsla {
    match name {
        "page" => p.page,
        "surface" => p.surface,
        "chrome" => p.chrome,
        "frost" => p.frost,
        "fill" => p.fill,
        "hairline" => p.hairline,
        "line" => p.line,
        "grid" => p.grid,
        "grid_major" => p.grid_major,
        "ink" => p.ink,
        "muted" => p.muted,
        "accent" => p.accent,
        "danger" => p.danger,
        "warning" => p.warning,
        "on_dark" => p.on_dark,
        "accent_fill" => p.accent_fill,
        "focus" => p.focus,
        other => panic!("design.css có màu --ds-{other} mà Palette chưa có"),
    }
}

#[test]
fn u2_b1_palette_matches_every_ds_color_of_design_css() {
    let shared = ds_colors(":root");
    for (mode, scheme) in [(UiMode::Light, "light"), (UiMode::Dark, "dark")] {
        let themed = ds_colors(&format!(":root[data-mantine-color-scheme=\"{scheme}\"]"));
        let vars: Vec<(&String, &Hsla)> = themed
            .iter()
            .chain(shared.iter().filter(|(name, _)| !name.starts_with("nav")))
            .collect();
        assert_eq!(vars.len(), 17, "{scheme}: số màu --ds-* đọc được");
        let p = palette(mode);
        for (name, expected) in vars {
            let label = format!("{scheme} {name}");
            if name == "frost" {
                assert_rgb(p.frost, *expected, &label);
                assert_px(p.frost.a, 1.0, "frost đục 100% (D5)");
            } else {
                assert_color(palette_field(&p, name), *expected, &label);
            }
        }
    }
}

#[test]
fn u2_b1_nav_matches_design_css() {
    let shared = ds_colors(":root");
    let n = nav();
    for (name, actual) in [
        ("nav", n.bg),
        ("nav_ink", n.ink),
        ("nav_muted", n.muted),
        ("nav_active", n.active),
        ("nav_hover", n.hover),
    ] {
        assert_color(actual, shared[name], name);
    }
    let count = shared.keys().filter(|k| k.starts_with("nav")).count();
    assert_eq!(count, 5, "design.css có màu nav mà NavPalette chưa có");
}

#[test]
fn u2_b1_palette_fields_without_a_css_color() {
    let p = palette(UiMode::Light);
    let d = palette(UiMode::Dark);
    let rows = [
        (
            "kind_database",
            p.kind_database,
            d.kind_database,
            0x6741d9,
            0x9775fa,
        ),
        (
            "kind_schema",
            p.kind_schema,
            d.kind_schema,
            0x9c36b5,
            0xda77f2,
        ),
        ("kind_group", p.kind_group, d.kind_group, 0xe67700, 0xffd43b),
        ("kind_table", p.kind_table, d.kind_table, 0x0066cc, 0x2997ff),
        ("kind_view", p.kind_view, d.kind_view, 0x099268, 0x38d9a9),
        ("kind_index", p.kind_index, d.kind_index, 0xe8590c, 0xffa94d),
        (
            "kind_trigger",
            p.kind_trigger,
            d.kind_trigger,
            0xe03131,
            0xff8787,
        ),
        (
            "filled_hover",
            p.filled_hover,
            d.filled_hover,
            0x005bb5,
            0x005bb5,
        ),
        ("green", p.green, d.green, 0x1f7a33, 0x1f7a33),
        (
            "green_hover",
            p.green_hover,
            d.green_hover,
            0x19662b,
            0x19662b,
        ),
        ("gray", p.gray, d.gray, 0x6e6e73, 0x6e6e73),
        ("gray_hover", p.gray_hover, d.gray_hover, 0x515154, 0x515154),
        ("red", p.red, d.red, 0xe03131, 0xe03131),
        ("red_hover", p.red_hover, d.red_hover, 0xc92a2a, 0xc92a2a),
        (
            "disabled_bg",
            p.disabled_bg,
            d.disabled_bg,
            0xf0f0f0,
            0x2a2a2c,
        ),
        ("input_bg", p.input_bg, d.input_bg, 0xffffff, 0x2a2a2c),
        (
            "input_border",
            p.input_border,
            d.input_border,
            0xd2d2d7,
            0x424245,
        ),
    ];
    for (name, light, dark, want_light, want_dark) in rows {
        assert_color(light, hex(want_light), &format!("light {name}"));
        assert_color(dark, hex(want_dark), &format!("dark {name}"));
    }
}

#[test]
fn u2_b1_scales_from_step_0_to_9() {
    let s = scales();
    let rows = [
        (
            "blue",
            s.blue,
            [
                0xe8f2fc, 0xcfe4f9, 0x9ec9f3, 0x66abec, 0x2997ff, 0x0071e3, 0x0066cc, 0x005bb5,
                0x004f9e, 0x003e7d,
            ],
        ),
        (
            "gray",
            s.gray,
            [
                0xfafafc, 0xf5f5f7, 0xf0f0f0, 0xe0e0e0, 0xd2d2d7, 0xa1a1a6, 0x6e6e73, 0x515154,
                0x333333, 0x1d1d1f,
            ],
        ),
        (
            "dark",
            s.dark,
            [
                0xffffff, 0xcccccc, 0xa1a1a6, 0x7a7a7a, 0x424245, 0x333336, 0x2a2a2c, 0x272729,
                0x1d1d1f, 0x000000,
            ],
        ),
    ];
    for (name, actual, expected) in rows {
        for (step, (color, want)) in actual.iter().zip(expected).enumerate() {
            assert_color(*color, hex(want), &format!("{name}[{step}]"));
        }
    }
}

#[test]
fn u2_b1_radii_scale_with_ui_size() {
    for (size, sm, md, pill) in [
        (UiSize::Small, 7.0, 9.625, 8749.125),
        (UiSize::Medium, 8.0, 11.0, 9999.0),
        (UiSize::Large, 9.0, 12.375, 11248.875),
    ] {
        let r = radii(size);
        assert_px(r.sm, sm, &format!("{size:?} sm"));
        assert_px(r.md, md, &format!("{size:?} md"));
        assert_px(r.pill, pill, &format!("{size:?} pill"));
    }
}

#[test]
fn u2_b1_font_sizes_match_design_css() {
    let px = |vars: &Vars, name: &str| -> f32 {
        let value = vars.get(name).unwrap_or_else(|| panic!("thiếu {name}"));
        value.trim_end_matches("px").parse().expect("cỡ chữ px")
    };
    let medium = css_block(":root:root");
    for (size, attr) in [
        (UiSize::Small, Some("small")),
        (UiSize::Medium, None),
        (UiSize::Large, Some("large")),
    ] {
        let mut vars = medium.clone();
        if let Some(attr) = attr {
            vars.extend(css_block(&format!(":root:root[data-ui-size=\"{attr}\"]")));
        }
        let f = font_sizes(size);
        for (name, actual) in [
            ("--ds-text-micro", f.micro),
            ("--mantine-font-size-xs", f.xs),
            ("--mantine-font-size-sm", f.sm),
            ("--mantine-font-size-md", f.md),
            ("--mantine-font-size-lg", f.lg),
            ("--mantine-font-size-xl", f.xl),
        ] {
            assert_px(actual, px(&vars, name), &format!("{size:?} {name}"));
        }
    }
}

#[test]
fn u2_b1_mix_is_share_of_first_color() {
    let (red, blue) = (hex(0xff0000), hex(0x0000ff));
    for (t, expected, label) in [
        (0.0, blue, "t=0"),
        (1.0, red, "t=1"),
        (0.2, hex(0x3300cc), "t=0.2"),
        (-1.0, blue, "t=-1 kẹp về 0"),
        (2.0, red, "t=2 kẹp về 1"),
    ] {
        assert_color(mix(red, blue, t), expected, label);
    }
}

#[test]
fn u2_b1_mix_premultiplies_alpha_like_color_mix() {
    let red = hex(0xff0000);
    let clear = with_alpha(hex(0x0000ff), 0.0);
    // Màu trong suốt không được kéo sắc của màu kia.
    assert_color(
        mix(red, clear, 0.2),
        with_alpha(red, 0.2),
        "trộn trong suốt",
    );
    let half_blue = with_alpha(hex(0x0000ff), 0.5);
    assert_color(
        mix(red, half_blue, 0.5),
        with_alpha(hex(0xaa0055), 0.75),
        "hai alpha khác nhau",
    );
    let none = mix(with_alpha(red, 0.0), clear, 0.5);
    assert_px(none.a, 0.0, "hai màu trong suốt");
    assert!(
        [none.h, none.s, none.l].iter().all(|v| v.is_finite()),
        "không chia cho alpha 0: {none:?}"
    );
}

#[test]
fn u2_b1_fade_keeps_color_and_scales_alpha() {
    let ink = hex(0x1d1d1f);
    assert_color(fade(ink, 0.08), with_alpha(ink, 0.08), "fade 0.08");
    assert_color(
        fade(with_alpha(ink, 0.5), 0.3),
        with_alpha(ink, 0.15),
        "nhân với alpha sẵn có",
    );
    assert_px(fade(ink, 0.0).a, 0.0, "fade 0");
}

#[test]
fn u2_b2_rem_uses_root_px_without_rounding() {
    for (size, root) in [
        (UiSize::Small, 14.0),
        (UiSize::Medium, 16.0),
        (UiSize::Large, 18.0),
    ] {
        assert_px(root_px(size), root, &format!("{size:?} root"));
        assert_px(rem(size, 2.75), root * 2.75, &format!("{size:?} rem"));
        assert_px(rem(size, 0.0), 0.0, "rem 0");
    }
}

#[test]
fn u2_b2_even_px_rounds_to_even_pixels() {
    for (value, expected) in [
        (0.0, 0.0),
        (30.9, 30.0),
        (31.0, 32.0),
        (31.5, 32.0),
        (32.0, 32.0),
        (33.0, 34.0),
    ] {
        assert_px(even_px(value), expected, &format!("even_px({value})"));
    }
}
