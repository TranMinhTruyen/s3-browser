//! Test của U24–U26: cờ `--glass`, `--still`, hàm thuần của `theme::glass`, `glass_steps`.

mod ui;

use std::cell::RefCell;
use std::path::PathBuf;
use std::rc::Rc;
use std::time::Duration;

use erd_gpui_trial::cli::{
    GALLERY_USAGE, GalleryArgs, GlassMode, OpenId, Section, USAGE, UiMode, UiSize, parse,
    parse_gallery,
};
use erd_gpui_trial::gc::buttons::{ButtonVariant, action_icon, button, glass_steps, press_scale};
use erd_gpui_trial::gc::display::badge::{self, BadgeVariant};
use erd_gpui_trial::gc::display::list_row;
use erd_gpui_trial::gc::inputs::{field_input, select_input};
use erd_gpui_trial::gc::{ComponentStyle, ControlSize, VisualState};
use erd_gpui_trial::theme::glass::{self, GlassStyle, Surface};
use erd_gpui_trial::theme::tokens::{self, palette};
use erd_gpui_trial::theme::{self, AppTheme};
use gpui_kit::{Hsla, Rgba, transparent_black};
use ui::{assert_color, assert_rgb, assert_transparent, hex, with_alpha};

const MODES: [UiMode; 2] = [UiMode::Light, UiMode::Dark];

fn strings(args: &[&str]) -> Vec<String> {
    args.iter().map(|a| a.to_string()).collect()
}

#[track_caller]
fn gallery(args: &[&str]) -> GalleryArgs {
    parse_gallery(&strings(args)).unwrap_or_else(|e| panic!("{args:?}: {e}"))
}

type OldFields = (Section, Option<OpenId>, UiMode, UiSize, Option<PathBuf>);

fn old_fields(args: GalleryArgs) -> OldFields {
    (
        args.section,
        args.open,
        args.theme,
        args.size,
        args.ready_file,
    )
}

// ---------- RG-U24-01 ----------

/// So từng field cũ để test chạy được cả trước khi có `glass`.
#[test]
fn rg_u24_01_gallery_reads_old_flags_as_before() {
    use Section::{Buttons, Mongo, Tabs};
    use UiMode::{Dark, Light};
    use UiSize::{Large, Medium};
    let cases: [(&[&str], OldFields); 6] = [
        (&[], (Buttons, None, Light, Medium, None)),
        (&["--section", "tabs"], (Tabs, None, Light, Medium, None)),
        (
            &["--open", "mongo_edit"],
            (Mongo, Some(OpenId::MongoEdit), Light, Medium, None),
        ),
        (&["--theme", "dark"], (Buttons, None, Dark, Medium, None)),
        (&["--size", "large"], (Buttons, None, Light, Large, None)),
        (
            &["--ready-file", "r.json"],
            (Buttons, None, Light, Medium, Some(PathBuf::from("r.json"))),
        ),
    ];
    for (args, expected) in cases {
        assert_eq!(old_fields(gallery(args)), expected, "{args:?}");
    }
}

#[test]
fn rg_u24_01_erd_parse_rejects_the_glass_flag() {
    for args in [
        &["--glass", "off"][..],
        &["--glass", "sample"],
        &["--tables", "5", "--glass", "sample"],
        &["--glass"],
    ] {
        assert!(parse(&strings(args)).is_err(), "{args:?}");
    }
}

// ---------- U24 b2: cờ --glass ----------

const GLASS: [(&str, GlassMode); 2] = [("off", GlassMode::Off), ("sample", GlassMode::Sample)];

#[test]
fn u24_b2_glass_is_off_without_the_flag() {
    assert_eq!(GlassMode::default(), GlassMode::Off);
    assert_eq!(gallery(&[]).glass, GlassMode::Off);
}

#[test]
fn u24_b2_gallery_reads_each_glass_value() {
    for (id, glass) in GLASS {
        // `theme` re-export cùng một kiểu như `UiMode`.
        let got: theme::GlassMode = gallery(&["--glass", id]).glass;
        assert_eq!(got, glass, "{id}");
    }
}

#[test]
fn u24_b2_glass_leaves_the_other_fields_alone() {
    let others: [&[&str]; 7] = [
        &[],
        &["--section", "tabs"],
        &["--open", "confirm"],
        &["--open", "grid_menu"],
        &["--theme", "dark"],
        &["--size", "small"],
        &[
            "--section",
            "mongo",
            "--open",
            "mongo_add",
            "--theme",
            "dark",
            "--size",
            "large",
            "--ready-file",
            "r.json",
        ],
    ];
    for other in others {
        for (id, glass) in GLASS {
            let expected = GalleryArgs {
                glass,
                ..gallery(other)
            };
            let flag = ["--glass", id];
            let after = [other, &flag[..]].concat();
            let before = [&flag[..], other].concat();
            assert_eq!(gallery(&after), expected, "{after:?}");
            assert_eq!(gallery(&before), expected, "{before:?}");
        }
    }
}

#[test]
fn u24_b2_bad_glass_value_fails_like_a_bad_theme() {
    for value in ["blur", "", "Sample", "on", "window"] {
        let theme = parse_gallery(&strings(&["--theme", value])).unwrap_err();
        assert_eq!(
            parse_gallery(&strings(&["--glass", value])),
            Err(theme.replace("--theme", "--glass")),
            "{value:?}"
        );
    }
    let theme = parse_gallery(&strings(&["--theme"])).unwrap_err();
    assert_eq!(
        parse_gallery(&strings(&["--glass"])),
        Err(theme.replace("--theme", "--glass"))
    );
}

#[test]
fn u24_b2_only_the_gallery_usage_lists_glass() {
    assert!(
        GALLERY_USAGE.contains("[--glass off|sample]"),
        "{GALLERY_USAGE}"
    );
    assert!(!USAGE.contains("--glass"), "{USAGE}");
}

// ---------- U24 b3: theme::glass ----------

fn white(a: f32) -> Hsla {
    with_alpha(hex(0xffffff), a)
}

fn black(a: f32) -> Hsla {
    with_alpha(hex(0x000000), a)
}

fn alpha(color: Hsla) -> f32 {
    Rgba::from(color).a
}

fn luminance(color: Hsla) -> f32 {
    let c = Rgba::from(color);
    let linear = |v: f32| {
        if v <= 0.04045 {
            v / 12.92
        } else {
            ((v + 0.055) / 1.055).powf(2.4)
        }
    };
    0.2126 * linear(c.r) + 0.7152 * linear(c.g) + 0.0722 * linear(c.b)
}

/// Tỉ lệ WCAG tính riêng trong test, không dựa vào `glass::contrast`.
fn ratio(a: Hsla, b: Hsla) -> f32 {
    let (a, b) = (luminance(a), luminance(b));
    (a.max(b) + 0.05) / (a.min(b) + 0.05)
}

/// Trộn alpha trong sRGB trên nền đục, không dựa vào `glass::over`.
fn blend(top: Hsla, under: Hsla) -> Hsla {
    let (t, u) = (Rgba::from(top), Rgba::from(under));
    let channel = |x: f32, y: f32| x * t.a + y * (1.0 - t.a);
    Rgba {
        r: channel(t.r, u.r),
        g: channel(t.g, u.g),
        b: channel(t.b, u.b),
        a: 1.0,
    }
    .into()
}

/// `kinh.md` §Số: top, bottom, rim, lit, ring, glow.
fn planned(kind: Surface, mode: UiMode) -> [Hsla; 6] {
    let light = mode == UiMode::Light;
    let clear = transparent_black();
    let (top, bottom) = match (kind, light) {
        (Surface::Control, true) => (
            with_alpha(hex(0x0b0d14), 0.05),
            with_alpha(hex(0x0b0d14), 0.09),
        ),
        (Surface::Control, false) => (white(0.10), white(0.06)),
        (Surface::Panel, true) => (white(0.78), white(0.66)),
        (Surface::Panel, false) => (
            with_alpha(hex(0x272729), 0.70),
            with_alpha(hex(0x272729), 0.60),
        ),
        (Surface::Floating, true) => (hex(0xffffff), hex(0xf1f3f8)),
        (Surface::Floating, false) => (hex(0x343438), hex(0x29292d)),
    };
    let rim = match (kind, light) {
        (Surface::Control, true) => white(0.35),
        (Surface::Panel, true) => white(0.50),
        (Surface::Floating, true) => black(0.12),
        (Surface::Control, false) => white(0.14),
        (_, false) => white(0.20),
    };
    let lit = match (kind, light) {
        (Surface::Control, true) => white(0.39),
        (Surface::Panel, true) => white(0.71),
        (Surface::Floating, true) => clear,
        (Surface::Control, false) => white(0.32),
        (_, false) => white(0.59),
    };
    let ring = match (kind, light) {
        (Surface::Panel, true) => white(0.22),
        (Surface::Panel | Surface::Floating, false) => white(0.09),
        _ => clear,
    };
    let glow = match kind {
        Surface::Control => clear,
        _ => with_alpha(hex(0x599cde), if light { 0.06 } else { 0.04 }),
    };
    [top, bottom, rim, lit, ring, glow]
}

fn parts(style: GlassStyle) -> [(&'static str, Hsla); 6] {
    [
        ("top", style.top),
        ("bottom", style.bottom),
        ("rim", style.rim),
        ("lit", style.lit),
        ("ring", style.ring),
        ("glow", style.glow),
    ]
}

fn surfaces() -> [(&'static str, Surface); 3] {
    [
        ("control", Surface::Control),
        ("panel", Surface::Panel),
        ("floating", Surface::Floating),
    ]
}

#[test]
fn u24_b3_only_floating_and_popover_are_opaque() {
    for mode in MODES {
        for (name, kind) in surfaces() {
            let style = glass::surface(kind, mode);
            for (part, color) in [("top", style.top), ("bottom", style.bottom)] {
                if name == "floating" {
                    assert!(alpha(color) >= 0.999, "{mode:?} {name} {part}");
                } else {
                    assert!(alpha(color) < 1.0, "{mode:?} {name} {part}");
                }
            }
        }
        assert!(alpha(glass::popover(mode)) >= 0.999, "{mode:?} popover");
    }
}

#[test]
fn u24_b3_surface_uses_the_planned_colors() {
    for mode in MODES {
        for (name, kind) in surfaces() {
            let got = parts(glass::surface(kind, mode));
            for ((part, color), want) in got.into_iter().zip(planned(kind, mode)) {
                assert_color(color, want, &format!("{mode:?} {name} {part}"));
            }
        }
    }
    let [light, dark] = MODES;
    assert_color(glass::popover(light), hex(0xf8f9fc), "popover sáng");
    assert_color(glass::popover(dark), hex(0x2e2e32), "popover tối");
}

#[test]
fn u24_b3_filled_is_flat() {
    for mode in MODES {
        let p = palette(mode);
        for (name, color) in [
            ("accent_fill", p.accent_fill),
            ("filled_hover", p.filled_hover),
            ("gray", p.gray),
            ("gray_hover", p.gray_hover),
            ("green", p.green),
            ("green_hover", p.green_hover),
            ("red", p.red),
            ("red_hover", p.red_hover),
        ] {
            let label = format!("{mode:?} {name}");
            let style = glass::filled(color);
            assert_eq!((style.top, style.bottom), (color, color), "{label}");
            for (part, edge) in [
                ("rim", style.rim),
                ("lit", style.lit),
                ("ring", style.ring),
                ("glow", style.glow),
            ] {
                assert_transparent(edge, &format!("{label} {part}"));
            }
        }
    }
}

#[test]
fn u24_b3_over_blends_by_alpha() {
    let (ink, paper) = (hex(0x123456), hex(0xfedcba));
    assert_rgb(glass::over(with_alpha(ink, 0.0), paper), paper, "alpha 0");
    assert_rgb(glass::over(ink, paper), ink, "alpha 1");
    assert_color(
        glass::over(white(0.5), black(1.0)),
        hex(0x808080),
        "alpha 0,5",
    );
    let top = with_alpha(ink, 0.3);
    assert_color(glass::over(top, paper), blend(top, paper), "alpha 0,3");
}

#[test]
fn u24_b3_contrast_is_the_wcag_ratio() {
    let near = |a: Hsla, b: Hsla, want: f32| {
        let got = glass::contrast(a, b);
        assert!((got - want).abs() <= 0.02, "{got}, mong đợi {want}");
    };
    near(white(1.0), black(1.0), 21.0);
    near(black(1.0), white(1.0), 21.0);
    for color in [white(1.0), black(1.0), hex(0x66666b)] {
        near(color, color, 1.0);
    }
    for (a, b) in [
        (0x66666b, 0xffffff),
        (0xa1a1a6, 0x272729),
        (0x0066cc, 0xdfe9fb),
    ] {
        near(hex(a), hex(b), ratio(hex(a), hex(b)));
    }
}

/// Hai màu nền chéo và ba đốm ở U24 bước 3.
fn backdrop_colors(mode: UiMode) -> [Hsla; 5] {
    match mode {
        UiMode::Light => [0xdfe9fb, 0xf3e6f7, 0xa9c8ff, 0xd9b8f5, 0xffc9d6],
        UiMode::Dark => [0x0f1a30, 0x1d1230, 0x1f3f7a, 0x4a2a78, 0x145046],
    }
    .map(hex)
}

#[test]
fn u24_b3_backdrop_uses_the_planned_colors() {
    // Tâm (tỉ lệ cửa sổ) và bán kính (px) của ba đốm.
    let places = [(0.15, 0.2, 260.0), (0.85, 0.3, 220.0), (0.5, 0.9, 300.0)];
    for mode in MODES {
        let got = glass::backdrop(mode);
        let [from, to, spots @ ..] = backdrop_colors(mode);
        assert_color(got.from, from, &format!("{mode:?} from"));
        assert_color(got.to, to, &format!("{mode:?} to"));
        for (i, ((spot, color), (x, y, radius))) in
            got.spots.into_iter().zip(spots).zip(places).enumerate()
        {
            let label = format!("{mode:?} đốm {i}");
            assert_color(spot.color, color, &label);
            near(spot.x, x, 0.001, &format!("{label} x"));
            near(spot.y, y, 0.001, &format!("{label} y"));
            near(spot.radius, radius, 0.001, &format!("{label} radius"));
        }
    }
}

/// Năm màu nền mẫu mà bề mặt kính có thể nằm lên.
fn samples(mode: UiMode) -> [Hsla; 5] {
    let backdrop = glass::backdrop(mode);
    let [first, second, third] = backdrop.spots.map(|spot| spot.color);
    [backdrop.from, backdrop.to, first, second, third]
}

#[test]
fn u24_b3_text_stays_readable_on_glass() {
    let mut low = Vec::new();
    for mode in MODES {
        let p = palette(mode);
        let mut check = |text: Hsla, under: Hsla, min: f32, label: String| {
            let got = ratio(text, under);
            if got < min {
                low.push(format!("{mode:?} {label}: {got:.2} < {min}"));
            }
        };
        // Nền màu mẫu: bề mặt nằm thẳng trên nền mẫu.
        for (i, under) in samples(mode).into_iter().enumerate() {
            for (name, kind) in surfaces() {
                let style = glass::surface(kind, mode);
                let mut faces = vec![
                    ("top", blend(style.top, under)),
                    ("bottom", blend(style.bottom, under)),
                ];
                if name != "control" {
                    faces.push(("bottom + glow", blend(style.glow, faces[1].1)));
                }
                for (part, face) in faces {
                    check(p.ink, face, 4.5, format!("mẫu {i} ink {name} {part}"));
                    if name != "control" {
                        check(p.muted, face, 4.5, format!("mẫu {i} muted {name} {part}"));
                    }
                }
            }
            let menu = blend(glass::popover(mode), under);
            check(p.ink, menu, 4.5, format!("mẫu {i} ink popover"));
        }
    }
    assert!(low.is_empty(), "{}", low.join("\n"));
}

fn near(got: f32, want: f32, tolerance: f32, label: &str) {
    assert!(
        (got - want).abs() <= tolerance,
        "{label}: {got}, mong đợi {want}"
    );
}

const BOOLS: [bool; 2] = [false, true];

#[test]
fn u24_b3_press_shrinks_only_an_enabled_moving_control() {
    for pressed in BOOLS {
        for enabled in BOOLS {
            for reduced in BOOLS {
                let want = if pressed && enabled && !reduced {
                    0.9
                } else {
                    1.0
                };
                assert_eq!(
                    glass::press_target(pressed, enabled, reduced),
                    want,
                    "pressed {pressed}, enabled {enabled}, reduced {reduced}"
                );
            }
        }
    }
}

// ---------- U24 b5: active ----------

#[test]
fn u24_b5_active_is_some_only_when_glass_is_on() {
    let seen = Rc::new(RefCell::new(Vec::new()));
    let inside = seen.clone();
    gpui_kit::platform::headless().run(move |cx| {
        inside.borrow_mut().push(glass::active(cx));
        for mode in [GlassMode::Off, GlassMode::Sample, GlassMode::Off] {
            cx.set_global(mode);
            inside.borrow_mut().push(glass::active(cx));
        }
        cx.quit();
    });
    assert_eq!(*seen.borrow(), [None, None, Some(GlassMode::Sample), None]);
}

// ---------- RG-U25-01 ----------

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

/// Bit: hover, chọn, focus, khoá, đang tải, lỗi.
fn all_states() -> impl Iterator<Item = VisualState> {
    (0..64u8).map(|bits| VisualState {
        hovered: bits & 1 != 0,
        selected: bits & 2 != 0,
        focused: bits & 4 != 0,
        disabled: bits & 8 != 0,
        loading: bits & 16 != 0,
        error: bits & 32 != 0,
    })
}

fn theme_of(mode: UiMode) -> AppTheme {
    AppTheme {
        mode,
        ..AppTheme::default()
    }
}

/// (nền, chữ); `None` là trong suốt.
type Paint = (Option<Hsla>, Hsla);

/// Giá trị của `colors()` ghi trước khi có code U25: thường, rê, khoá, đang tải.
fn recorded(variant: ButtonVariant, mode: UiMode) -> [Paint; 4] {
    let light = mode == UiMode::Light;
    let pick = |l: u32, d: u32| hex(if light { l } else { d });
    let solid = |bg: u32, hover: u32| {
        let on = hex(0xffffff);
        [
            (Some(hex(bg)), on),
            (Some(hex(hover)), on),
            (Some(pick(0xf0f0f0, 0x2a2a2c)), pick(0xa1a1a6, 0x7a7a7a)),
            (Some(hex(bg)), on),
        ]
    };
    let bare = |ink: Hsla, hover: (Hsla, Hsla), off: Hsla| {
        [
            (None, ink),
            (Some(hover.0), hover.1),
            (None, off),
            (None, off),
        ]
    };
    let ink = pick(0x1d1d1f, 0xffffff);
    let danger = pick(0xc92a2a, 0xff6b6b);
    let line = pick(0xa1a1a6, 0x7a7a7a);
    let (nav_ink, nav_muted) = (hex(0xffffff), hex(0xa1a1a6));
    match variant {
        ButtonVariant::Filled => solid(0x0066cc, 0x005bb5),
        ButtonVariant::Gray => solid(0x6e6e73, 0x515154),
        ButtonVariant::Green => solid(0x1f7a33, 0x19662b),
        ButtonVariant::Red => solid(0xe03131, 0xc92a2a),
        ButtonVariant::Quiet => bare(ink, (with_alpha(ink, 0.08), ink), line),
        ButtonVariant::QuietDanger => bare(danger, (with_alpha(danger, 0.1), danger), line),
        ButtonVariant::Nav => bare(nav_ink, (hex(0x1d1d1f), nav_ink), nav_muted),
        ButtonVariant::NavClose => bare(nav_ink, (hex(0xe03131), hex(0xffffff)), nav_muted),
    }
}

/// Cột của `recorded`: khoá thắng đang tải, đang tải thắng rê.
fn column(state: VisualState) -> usize {
    if state.disabled {
        2
    } else if state.loading {
        3
    } else if state.hovered {
        1
    } else {
        0
    }
}

/// `colors` là hàm riêng nên đọc qua `style` của hai loại nút dùng nó.
#[test]
fn rg_u25_01_button_colors_are_unchanged() {
    for mode in MODES {
        let theme = theme_of(mode);
        for variant in VARIANTS {
            let table = recorded(variant, mode);
            for state in all_states() {
                let (bg, fg) = table[column(state)];
                let want = (bg.unwrap_or_else(transparent_black), fg);
                for (name, style) in [
                    ("button", button::style as StyleFn),
                    ("action_icon", action_icon::style as StyleFn),
                ] {
                    let got = style(variant, ControlSize::Md, false, state, &theme);
                    assert_eq!(
                        (got.bg, got.fg),
                        want,
                        "{name} {mode:?} {variant:?} {state:?}"
                    );
                }
            }
        }
    }
}

type StyleFn = fn(ButtonVariant, ControlSize, bool, VisualState, &AppTheme) -> ComponentStyle;

/// `press_scale` không nhận biến thể và theme: chỉ phụ thuộc trạng thái và giảm chuyển động.
#[test]
fn rg_u25_01_press_scale_is_unchanged() {
    for state in all_states() {
        for pressed in BOOLS {
            for reduced in BOOLS {
                let want = if pressed && !state.disabled && !state.loading && !reduced {
                    0.95
                } else {
                    1.0
                };
                assert_eq!(
                    press_scale(pressed, state, reduced),
                    want,
                    "pressed {pressed}, reduced {reduced}, {state:?}"
                );
            }
        }
    }
}

// ---------- RG-U25-02 ----------

#[test]
fn rg_u25_02_gallery_reads_old_flags_and_glass_as_before() {
    use Section::{Buttons, Mongo, Tabs};
    use UiMode::{Dark, Light};
    use UiSize::{Large, Medium};
    let (off, sample) = (GlassMode::Off, GlassMode::Sample);
    let cases: [(&[&str], OldFields, GlassMode); 8] = [
        (&[], (Buttons, None, Light, Medium, None), off),
        (
            &["--section", "tabs"],
            (Tabs, None, Light, Medium, None),
            off,
        ),
        (
            &["--open", "mongo_edit"],
            (Mongo, Some(OpenId::MongoEdit), Light, Medium, None),
            off,
        ),
        (
            &["--theme", "dark"],
            (Buttons, None, Dark, Medium, None),
            off,
        ),
        (
            &["--size", "large"],
            (Buttons, None, Light, Large, None),
            off,
        ),
        (
            &["--ready-file", "r.json"],
            (Buttons, None, Light, Medium, Some(PathBuf::from("r.json"))),
            off,
        ),
        (
            &["--glass", "off"],
            (Buttons, None, Light, Medium, None),
            off,
        ),
        (
            &["--glass", "sample"],
            (Buttons, None, Light, Medium, None),
            sample,
        ),
    ];
    for (args, expected, glass) in cases {
        let got = gallery(args);
        assert!(!got.still, "{args:?}");
        assert_eq!(got.glass, glass, "{args:?}");
        assert_eq!(old_fields(got), expected, "{args:?}");
    }
}

// ---------- U25 b0: cờ --still ----------

#[test]
fn u25_b0_still_is_off_without_the_flag() {
    assert!(!gallery(&[]).still);
}

#[test]
fn u25_b0_still_turns_on_and_keeps_the_defaults() {
    let expected = GalleryArgs {
        still: true,
        ..gallery(&[])
    };
    assert_eq!(gallery(&["--still"]), expected);
}

#[test]
fn u25_b0_still_leaves_the_other_flags_alone() {
    let others: [&[&str]; 7] = [
        &["--section", "tabs"],
        &["--open", "mongo_edit"],
        &["--theme", "dark"],
        &["--size", "large"],
        &["--ready-file", "r.json"],
        &["--glass", "sample"],
        &[
            "--section",
            "mongo",
            "--open",
            "mongo_add",
            "--theme",
            "dark",
            "--size",
            "small",
            "--glass",
            "sample",
            "--ready-file",
            "r.json",
        ],
    ];
    for other in others {
        let expected = GalleryArgs {
            still: true,
            ..gallery(other)
        };
        let after = [other, &["--still"][..]].concat();
        let before = [&["--still"][..], other].concat();
        assert_eq!(gallery(&after), expected, "{after:?}");
        assert_eq!(gallery(&before), expected, "{before:?}");
    }
}

/// `--still` không nhận giá trị: từ đứng sau được đọc như một cờ.
#[test]
fn u25_b0_still_takes_no_value() {
    for value in ["true", "on", "sample", ""] {
        let unknown = parse_gallery(&strings(&[value])).unwrap_err();
        assert_eq!(
            parse_gallery(&strings(&["--still", value])),
            Err(unknown),
            "{value:?}"
        );
    }
}

#[test]
fn u25_b0_only_the_gallery_usage_lists_still() {
    assert!(GALLERY_USAGE.contains("[--still]"), "{GALLERY_USAGE}");
    assert!(!USAGE.contains("--still"), "{USAGE}");
}

#[test]
fn u25_b0_erd_parse_rejects_still_like_an_unknown_flag() {
    let unknown = parse(&strings(&["--nope"])).unwrap_err();
    for args in [&["--still"][..], &["--tables", "5", "--still"]] {
        assert_eq!(
            parse(&strings(args)),
            Err(unknown.replace("--nope", "--still")),
            "{args:?}"
        );
    }
}

// ---------- U25 b1: thin, plain, tint_steps, edge_steps, at, tint_target ----------

/// Sáu trường khác nhau cả màu lẫn alpha, để trường bị đổi nhầm hay tráo chỗ đều lộ ra.
fn sample_style(shift: u32, a: f32) -> GlassStyle {
    let color = |rgb: u32, step: f32| with_alpha(hex(rgb + shift), a + step);
    GlassStyle {
        top: color(0x102030, 0.00),
        bottom: color(0x405060, 0.02),
        rim: color(0x708090, 0.04),
        lit: color(0xa0b0c0, 0.06),
        ring: color(0x203010, 0.08),
        glow: color(0x506040, 0.10),
    }
}

/// `plain` tính riêng trong test.
fn flat_edges(style: GlassStyle) -> GlassStyle {
    GlassStyle {
        lit: transparent_black(),
        ring: transparent_black(),
        glow: transparent_black(),
        ..style
    }
}

/// `thin` tính riêng trong test.
fn thinned(style: GlassStyle) -> GlassStyle {
    GlassStyle {
        rim: with_alpha(style.rim, style.rim.a * 0.7),
        lit: with_alpha(style.lit, style.lit.a * 0.55),
        ring: transparent_black(),
        glow: transparent_black(),
        ..style
    }
}

/// Mọi bề mặt của hai theme và một style sáu trường đều có alpha.
fn styles() -> Vec<(String, GlassStyle)> {
    let mut all = vec![("mẫu".to_string(), sample_style(0, 0.5))];
    for mode in MODES {
        for (name, kind) in surfaces() {
            all.push((format!("{mode:?} {name}"), glass::surface(kind, mode)));
        }
    }
    all
}

#[track_caller]
fn assert_style(got: Option<GlassStyle>, want: Option<GlassStyle>, label: &str) {
    match (got, want) {
        (None, None) => {}
        (Some(got), Some(want)) => {
            for ((part, color), (_, expected)) in parts(got).into_iter().zip(parts(want)) {
                let label = format!("{label} {part}");
                // Trong suốt: kênh màu không nhìn thấy.
                if alpha(expected) == 0.0 {
                    assert_transparent(color, &label);
                } else {
                    assert_color(color, expected, &label);
                }
            }
        }
        (got, want) => panic!("{label}: {got:?}, mong đợi {want:?}"),
    }
}

#[track_caller]
fn assert_steps(got: Option<[GlassStyle; 3]>, want: Option<[GlassStyle; 3]>, label: &str) {
    match (got, want) {
        (None, None) => {}
        (Some(got), Some(want)) => {
            for (i, (got, want)) in got.into_iter().zip(want).enumerate() {
                assert_style(Some(got), Some(want), &format!("{label} bước {i}"));
            }
        }
        (got, want) => panic!("{label}: {got:?}, mong đợi {want:?}"),
    }
}

#[test]
fn u25_b1_thin_fades_the_edges_and_keeps_the_face() {
    for (label, style) in styles() {
        let got = glass::thin(style);
        assert_eq!(
            (got.top, got.bottom),
            (style.top, style.bottom),
            "{label}: mặt không đổi"
        );
        assert_style(Some(got), Some(thinned(style)), &label);
    }
}

#[test]
fn u25_b1_plain_keeps_only_the_face_and_the_rim() {
    for (label, style) in styles() {
        let got = glass::plain(style);
        assert_eq!(
            (got.top, got.bottom, got.rim),
            (style.top, style.bottom, style.rim),
            "{label}: ba số giữ nguyên"
        );
        assert_style(Some(got), Some(flat_edges(style)), &label);
    }
}

/// Source-over của `top` lên `under`, `under` có thể trong.
fn compose(top: Hsla, under: Hsla) -> Hsla {
    let (t, u) = (Rgba::from(top), Rgba::from(under));
    let under_weight = u.a * (1.0 - t.a);
    let a = t.a + under_weight;
    let channel = |x: f32, y: f32| (x * t.a + y * under_weight) / a;
    Rgba {
        r: channel(t.r, u.r),
        g: channel(t.g, u.g),
        b: channel(t.b, u.b),
        a,
    }
    .into()
}

/// `tint_steps` tính riêng trong test.
fn tinted(base: GlassStyle, tint: Hsla) -> [GlassStyle; 3] {
    let cover = |style: GlassStyle| GlassStyle {
        top: compose(tint, style.top),
        bottom: compose(tint, style.bottom),
        ..style
    };
    [base, cover(base), cover(cover(base))]
}

#[test]
fn u25_b1_tint_steps_cover_the_face_once_then_twice() {
    for tint in [
        with_alpha(hex(0x1d1d1f), 0.08),
        with_alpha(hex(0xff6b6b), 0.1),
        with_alpha(hex(0x00ff00), 0.5),
    ] {
        for (label, base) in styles() {
            let got = glass::tint_steps(base, tint);
            assert_eq!(got[0], base, "{label}: bước 0");
            for (i, step) in got.into_iter().enumerate() {
                assert_eq!(
                    (step.rim, step.lit, step.ring, step.glow),
                    (base.rim, base.lit, base.ring, base.glow),
                    "{label} bước {i}: bốn số còn lại không đổi"
                );
            }
            assert_steps(Some(got), Some(tinted(base, tint)), &label);
        }
    }
}

#[test]
fn u25_b1_edge_steps_brighten_only_the_rim_up_to_opaque() {
    let mut all = styles();
    // Chạm trần: 0,6 → 0,9 → 1 và 0,8 → 1 → 1.
    all.push(("chạm trần 0,6".to_string(), sample_style(0, 0.56)));
    all.push(("chạm trần 0,8".to_string(), sample_style(0, 0.76)));
    for (label, base) in all {
        let got = glass::edge_steps(base);
        assert_eq!(got[0], base, "{label}: bước 0");
        for (i, (step, factor)) in got.into_iter().zip([1.0, 1.5, 2.0]).enumerate() {
            let label = format!("{label} bước {i}");
            assert_eq!(
                (step.top, step.bottom, step.lit, step.ring, step.glow),
                (base.top, base.bottom, base.lit, base.ring, base.glow),
                "{label}: chỉ viền đổi"
            );
            let want = (alpha(base.rim) * factor).min(1.0);
            near(alpha(step.rim), want, 0.001, &format!("{label} alpha viền"));
            assert_rgb(step.rim, base.rim, &format!("{label} màu viền"));
        }
    }
}

/// Ba bước khác nhau cả màu lẫn alpha: trộn có nhân alpha sẽ ra số khác trộn thẳng.
fn three_steps() -> [GlassStyle; 3] {
    [
        sample_style(0, 0.1),
        sample_style(0x4f3f2f, 0.5),
        sample_style(0x0f6f9f, 0.9),
    ]
}

#[test]
fn u25_b1_at_returns_each_step_exactly_and_clamps() {
    let steps = three_steps();
    for (t, i) in [(0.0, 0), (1.0, 1), (2.0, 2), (-1.0, 0), (3.0, 2)] {
        assert_eq!(glass::at(&steps, t), steps[i], "t = {t}");
    }
}

#[test]
fn u25_b1_at_halfway_is_the_mean_of_each_rgba_channel() {
    let steps = three_steps();
    for (t, i) in [(0.5, 0), (1.5, 1)] {
        let got = parts(glass::at(&steps, t));
        for ((part, color), ((_, from), (_, to))) in got
            .into_iter()
            .zip(parts(steps[i]).into_iter().zip(parts(steps[i + 1])))
        {
            let (got, from, to) = (Rgba::from(color), Rgba::from(from), Rgba::from(to));
            for (channel, got, from, to) in [
                ("r", got.r, from.r, to.r),
                ("g", got.g, from.g, to.g),
                ("b", got.b, from.b, to.b),
                ("a", got.a, from.a, to.a),
            ] {
                near(
                    got,
                    (from + to) / 2.0,
                    0.003,
                    &format!("t = {t} {part} {channel}"),
                );
            }
        }
    }
}

#[test]
fn u25_b1_tint_target_prefers_press_over_hover() {
    for hovered in BOOLS {
        for pressed in BOOLS {
            for enabled in BOOLS {
                let want = if !enabled {
                    0.0
                } else if pressed {
                    2.0
                } else if hovered {
                    1.0
                } else {
                    0.0
                };
                assert_eq!(
                    glass::tint_target(hovered, pressed, enabled),
                    want,
                    "hovered {hovered}, pressed {pressed}, enabled {enabled}"
                );
            }
        }
    }
}

// ---------- U25 b3: glass_steps ----------

/// Chữ và màu hover lấy từ `colors()`, đọc qua `style` của nút.
fn paint(variant: ButtonVariant, state: VisualState, theme: &AppTheme) -> ComponentStyle {
    button::style(variant, ControlSize::Md, false, state, theme)
}

fn idle() -> VisualState {
    VisualState::default()
}

fn hovered() -> VisualState {
    VisualState {
        hovered: true,
        ..VisualState::default()
    }
}

const SOLID: [ButtonVariant; 4] = [
    ButtonVariant::Filled,
    ButtonVariant::Gray,
    ButtonVariant::Green,
    ButtonVariant::Red,
];

/// `all_states` có cả rê và không rê, nên cũng kiểm `glass_steps` bỏ qua `hovered`.
#[test]
fn u25_b1_solid_buttons_are_flat_steps_of_their_own_color() {
    for mode in MODES {
        let theme = theme_of(mode);
        for variant in SOLID {
            let base = paint(variant, idle(), &theme).bg;
            let hover = paint(variant, hovered(), &theme).bg;
            let want = [
                glass::filled(base),
                glass::filled(hover),
                glass::filled(tokens::mix(hex(0x000000), hover, 0.10)),
            ];
            for state in all_states() {
                assert_steps(
                    glass_steps(variant, state, &theme),
                    (!state.disabled).then_some(want),
                    &format!("{mode:?} {variant:?} {state:?}"),
                );
            }
        }
    }
}

#[test]
fn u25_b1_white_text_is_no_harder_to_read_on_any_solid_step() {
    let mut low = Vec::new();
    for mode in MODES {
        let theme = theme_of(mode);
        for variant in SOLID {
            let before = ratio(white(1.0), paint(variant, idle(), &theme).bg);
            let steps = glass_steps(variant, idle(), &theme)
                .unwrap_or_else(|| panic!("{mode:?} {variant:?}: không có kính"));
            for (i, style) in steps.into_iter().enumerate() {
                for (part, face) in [("top", style.top), ("bottom", style.bottom)] {
                    assert!(
                        alpha(face) >= 0.999,
                        "{mode:?} {variant:?} bước {i} {part}: phải đục"
                    );
                    let got = ratio(white(1.0), face);
                    if got < before - 0.001 {
                        low.push(format!(
                            "{mode:?} {variant:?} bước {i} {part}: {got:.2} < {before:.2}"
                        ));
                    }
                }
            }
        }
    }
    assert!(low.is_empty(), "{}", low.join("\n"));
}

#[test]
fn u25_b1_quiet_buttons_are_glass_tinted_step_by_step() {
    use ButtonVariant::{Quiet, QuietDanger};
    for mode in MODES {
        let theme = theme_of(mode);
        for (variant, base) in [
            (Quiet, glass::surface(Surface::Control, mode)),
            (QuietDanger, thinned(glass::surface(Surface::Panel, mode))),
        ] {
            let tint = paint(variant, hovered(), &theme).bg;
            for state in all_states() {
                let want = (!state.disabled && !state.loading).then(|| tinted(base, tint));
                assert_steps(
                    glass_steps(variant, state, &theme),
                    want,
                    &format!("{mode:?} {variant:?} {state:?}"),
                );
            }
        }
    }
}

#[test]
fn u25_b1_nav_buttons_have_no_glass() {
    for mode in MODES {
        let theme = theme_of(mode);
        for variant in [ButtonVariant::Nav, ButtonVariant::NavClose] {
            for state in all_states() {
                assert_eq!(
                    glass_steps(variant, state, &theme),
                    None,
                    "{mode:?} {variant:?} {state:?}"
                );
            }
        }
    }
}

#[test]
fn u25_b1_quiet_button_text_stays_readable_on_glass() {
    use ButtonVariant::{Quiet, QuietDanger};
    let [light, dark] = MODES;
    let mut low = Vec::new();
    for (mode, variant, min) in [
        (light, Quiet, 4.5),
        (dark, Quiet, 4.5),
        (light, QuietDanger, 3.0),
        (dark, QuietDanger, 3.0),
    ] {
        let theme = theme_of(mode);
        let steps = glass_steps(variant, idle(), &theme)
            .unwrap_or_else(|| panic!("{mode:?} {variant:?}: không có kính"));
        for (step, style) in steps.into_iter().enumerate() {
            // Bước 0 là lúc thường, hai bước sau chỉ tới khi rê hoặc nhấn.
            let state = if step == 0 { idle() } else { hovered() };
            let text = paint(variant, state, &theme).fg;
            for (i, under) in samples(mode).into_iter().enumerate() {
                for (part, layer) in [("top", style.top), ("bottom", style.bottom)] {
                    let got = ratio(text, blend(layer, under));
                    if got < min {
                        low.push(format!(
                            "{mode:?} {variant:?} bước {step} mẫu {i} {part}: {got:.2} < {min}"
                        ));
                    }
                }
            }
        }
    }
    assert!(low.is_empty(), "{}", low.join("\n"));
}

// ---------- RG-U26-01 ----------

const SIZES: [UiSize; 3] = [UiSize::Small, UiSize::Medium, UiSize::Large];

/// Giá trị của `style()` ghi trước khi có code U26. `select_input` dùng chung kiểu ô không bo tròn.
#[test]
fn rg_u26_01_styles_are_unchanged() {
    for mode in MODES {
        let p = palette(mode);
        let clear = transparent_black();
        for size in SIZES {
            let theme = AppTheme {
                size,
                ..theme_of(mode)
            };
            let radii = tokens::radii(size);
            let font_size = tokens::font_sizes(size).sm;
            let height = theme::even_px(theme::rem(size, 2.25));
            for state in all_states() {
                let label = format!("{mode:?} {size:?} {state:?}");
                let (bg, fg, border, opacity) = if state.disabled {
                    (p.disabled_bg, p.line, p.input_border, 0.6)
                } else if state.error {
                    (p.input_bg, p.danger, p.danger, 1.0)
                } else if state.focused {
                    (p.input_bg, p.ink, p.accent_fill, 1.0)
                } else {
                    (p.input_bg, p.ink, p.input_border, 1.0)
                };
                for pill in BOOLS {
                    let want = ComponentStyle {
                        bg,
                        fg,
                        border,
                        border_width: 1.0,
                        height,
                        radius: if pill { radii.pill } else { radii.md },
                        font_size,
                        padding_x: height / 3.0,
                        opacity,
                    };
                    assert_eq!(
                        field_input::style(pill, state, &theme),
                        want,
                        "field_input pill={pill} {label}"
                    );
                    if !pill {
                        assert_eq!(
                            select_input::style(state, &theme),
                            want,
                            "select_input {label}"
                        );
                    }
                }

                let (bg, fg) = if state.disabled {
                    (clear, p.line)
                } else if state.selected {
                    (p.accent_fill, p.on_dark)
                } else if state.hovered {
                    (p.fill, p.ink)
                } else {
                    (clear, p.ink)
                };
                let want = ComponentStyle {
                    bg,
                    fg,
                    border: clear,
                    border_width: 0.0,
                    height: theme::rem(size, 2.0),
                    radius: radii.md,
                    font_size,
                    padding_x: theme::rem(size, 0.5),
                    opacity: 1.0,
                };
                assert_eq!(list_row::style(state, &theme), want, "list_row {label}");
            }

            // `badge` không nhận `VisualState`.
            let alpha = if mode == UiMode::Light { 0.1 } else { 0.15 };
            for (name, tint) in badge_tints(mode) {
                for (variant, bg, border, border_width) in [
                    (BadgeVariant::Light, tokens::fade(tint, alpha), clear, 0.0),
                    (BadgeVariant::Outline, clear, tint, 1.0),
                ] {
                    let want = ComponentStyle {
                        bg,
                        fg: tint,
                        border,
                        border_width,
                        height: theme::even_px(theme::rem(size, 1.25)),
                        radius: radii.pill,
                        font_size: theme::rem(size, 0.6875),
                        padding_x: theme::rem(size, 0.625),
                        opacity: 1.0,
                    };
                    assert_eq!(
                        badge::style(variant, tint, &theme),
                        want,
                        "badge {mode:?} {size:?} {variant:?} {name}"
                    );
                }
            }
        }
    }
}

fn badge_tints(mode: UiMode) -> [(&'static str, Hsla); 6] {
    let p = palette(mode);
    [
        ("accent", p.accent),
        ("danger", p.danger),
        ("warning", p.warning),
        ("muted", p.muted),
        ("info", p.info),
        ("green", p.green),
    ]
}

// ---------- U26 b0: số chuyển động ----------

#[test]
fn u26_b0_spring_constants_are_the_planned_ones() {
    assert_eq!(glass::SPRING_RESPONSE, Duration::from_millis(220));
    assert_eq!(glass::SPRING_DAMPING, 0.6);
    assert_eq!(glass::SLIDE_DAMPING, 1.0);
    assert_eq!(glass::TINT, Duration::from_millis(140));
}

// ---------- U26 b1a: nền badge ----------

#[test]
fn u26_b1a_badge_is_flat_and_opaque() {
    for mode in MODES {
        let theme = theme_of(mode);
        let surface = palette(mode).surface;
        for (name, tint) in badge_tints(mode) {
            for variant in [BadgeVariant::Light, BadgeVariant::Outline] {
                let label = format!("{mode:?} {variant:?} {name}");
                let bg = badge::style(variant, tint, &theme).bg;
                let got: Hsla = glass::badge(bg, &theme);
                let want = match variant {
                    BadgeVariant::Light => blend(bg, surface),
                    BadgeVariant::Outline => surface,
                };
                assert_color(got, want, &label);
                assert!(alpha(got) >= 0.999, "{label}: phải đục");
            }
        }
    }
}

// ---------- U26 b3: ô nhập ----------

/// (focus, lỗi).
const INPUT_STATES: [(bool, bool); 4] =
    [(false, false), (true, false), (false, true), (true, true)];

#[test]
fn u26_b3_input_is_a_plain_panel_with_a_state_rim() {
    for mode in MODES {
        let theme = theme_of(mode);
        let p = palette(mode);
        for (focused, error) in INPUT_STATES {
            // Lỗi thắng focus.
            let rim = if error {
                p.danger
            } else if focused {
                p.focus
            } else {
                p.input_border
            };
            assert_style(
                Some(glass::input(focused, error, &theme)),
                Some(GlassStyle {
                    rim,
                    ..flat_edges(glass::surface(Surface::Panel, mode))
                }),
                &format!("{mode:?} focus={focused} lỗi={error}"),
            );
        }
    }
}

#[test]
fn u26_b3_invalid_input_text_stays_readable_on_glass() {
    let mut low = Vec::new();
    for mode in MODES {
        let theme = theme_of(mode);
        let p = palette(mode);
        for (focused, error) in INPUT_STATES {
            let style = glass::input(focused, error, &theme);
            for (i, under) in samples(mode).into_iter().enumerate() {
                for (part, layer) in [("top", style.top), ("bottom", style.bottom)] {
                    let face = blend(layer, under);
                    for (name, text, min) in [
                        ("ink", p.ink, 4.5),
                        ("muted", p.muted, 4.5),
                        ("danger", p.danger, 3.0),
                    ] {
                        let got = ratio(text, face);
                        if got < min {
                            low.push(format!(
                                "{mode:?} focus={focused} lỗi={error} mẫu {i} {name} {part}: {got:.2} < {min}"
                            ));
                        }
                    }
                }
            }
        }
    }
    assert!(low.is_empty(), "{}", low.join("\n"));
}

// ---------- U26 b6: toast ----------

/// Bốn màu `show_toast` chọn theo loại.
fn toast_colors(mode: UiMode) -> [(&'static str, Hsla); 4] {
    let p = palette(mode);
    [
        ("info", p.info),
        ("success", p.green),
        ("warning", p.warning_icon),
        ("error", p.danger),
    ]
}

#[test]
fn u26_b6_toast_is_an_opaque_gradient_tinted_by_its_status() {
    for mode in MODES {
        let base = glass::surface(Surface::Floating, mode);
        let surface = palette(mode).surface;
        for (name, color) in toast_colors(mode) {
            let label = format!("{mode:?} {name}");
            let got = glass::toast(color, mode);
            assert!(alpha(got.top) >= 0.999, "{label}: top phải đục");
            assert!(alpha(got.bottom) >= 0.999, "{label}: bottom phải đục");
            assert_style(
                Some(got),
                Some(GlassStyle {
                    top: tokens::mix(color, surface, 0.04),
                    bottom: tokens::mix(color, surface, 0.08),
                    rim: tokens::mix(color, base.rim, 0.2),
                    glow: transparent_black(),
                    ..base
                }),
                &label,
            );
        }
    }
}

#[test]
fn u26_b6_toast_text_is_no_harder_to_read_than_without_glass() {
    let mut low = Vec::new();
    for mode in MODES {
        let surface = palette(mode).surface;
        for (name, color) in toast_colors(mode) {
            // Nền toast khi kính tắt, như `show_toast`.
            let before = ratio(color, tokens::mix(color, surface, 0.08));
            let style = glass::toast(color, mode);
            for (part, face) in [("top", style.top), ("bottom", style.bottom)] {
                let got = ratio(color, face);
                if got < before - 0.01 {
                    low.push(format!(
                        "{mode:?} {name} {part}: {got:.2} < {before:.2} - 0,01"
                    ));
                }
            }
        }
    }
    assert!(low.is_empty(), "{}", low.join("\n"));
}

// ---------- U27 b3: split ----------

#[test]
fn u27_b3_split_body_keeps_the_face_without_rim_and_lit() {
    for (label, style) in styles() {
        let [body, _] = glass::split(style);
        assert_eq!(
            body,
            GlassStyle {
                rim: transparent_black(),
                lit: transparent_black(),
                ..style
            },
            "{label}: thân"
        );
    }
}

#[test]
fn u27_b3_split_edge_keeps_only_rim_and_lit() {
    for (label, style) in styles() {
        let [_, edge] = glass::split(style);
        assert_eq!(
            edge,
            GlassStyle {
                top: transparent_black(),
                bottom: transparent_black(),
                ring: transparent_black(),
                glow: transparent_black(),
                ..style
            },
            "{label}: viền"
        );
    }
}
