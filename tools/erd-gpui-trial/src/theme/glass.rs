//! Số, màu và hàm thuần của kiểu kính; phần vẽ ở `gc/glass.rs`.

use std::time::Duration;

use gpui_kit::base::motion::Spring;
use gpui_kit::{App, Global, Hsla, Rgba, black, rgb, transparent_black, white};

use super::{AppTheme, GlassMode, UiMode, tokens};

/// Đổi mặt khi rê, nhấn.
pub const TINT: Duration = Duration::from_millis(140);
pub const SPRING_RESPONSE: Duration = Duration::from_millis(220);
/// Icon của `ActionIcon`, núm công tắc.
pub const SPRING_DAMPING: f32 = 0.6;
/// Đoạn đang chọn của `SegmentedControl`.
pub const SLIDE_DAMPING: f32 = 1.0;

const PRESS_SCALE: f32 = 0.9;

impl Global for GlassMode {}

/// `None` khi kính tắt: component đi đúng đường vẽ cũ.
pub fn active(cx: &App) -> Option<GlassMode> {
    cx.try_global::<GlassMode>()
        .copied()
        .filter(|mode| *mode != GlassMode::Off)
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Surface {
    Control,
    Panel,
    /// Lớp nổi: đục, vì gpui không làm mờ được nội dung trong cửa sổ.
    Floating,
}

/// `lit`: viền sáng ở góc trên trái và dưới phải; `ring`: quầng trong; `glow`: hắt ở đáy.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct GlassStyle {
    pub top: Hsla,
    pub bottom: Hsla,
    pub rim: Hsla,
    pub lit: Hsla,
    pub ring: Hsla,
    pub glow: Hsla,
}

fn hex(value: u32) -> Hsla {
    rgb(value).into()
}

fn white_a(alpha: f32) -> Hsla {
    tokens::fade(white(), alpha)
}

fn black_a(alpha: f32) -> Hsla {
    tokens::fade(black(), alpha)
}

pub fn surface(kind: Surface, mode: UiMode) -> GlassStyle {
    let light = mode == UiMode::Light;
    let (top, bottom) = match (kind, light) {
        (Surface::Control, true) => (
            tokens::fade(hex(0x0b0d14), 0.05),
            tokens::fade(hex(0x0b0d14), 0.09),
        ),
        (Surface::Control, false) => (white_a(0.10), white_a(0.06)),
        (Surface::Panel, true) => (white_a(0.78), white_a(0.66)),
        (Surface::Panel, false) => (
            tokens::fade(hex(0x272729), 0.70),
            tokens::fade(hex(0x272729), 0.60),
        ),
        (Surface::Floating, true) => (hex(0xffffff), hex(0xf1f3f8)),
        (Surface::Floating, false) => (hex(0x343438), hex(0x29292d)),
    };
    let rim = match (kind, light) {
        (Surface::Control, true) => white_a(0.35),
        (Surface::Panel, true) => white_a(0.50),
        (Surface::Floating, true) => black_a(0.12),
        (Surface::Control, false) => white_a(0.14),
        (_, false) => white_a(0.20),
    };
    let lit = match (kind, light) {
        (Surface::Control, true) => white_a(0.39),
        (Surface::Panel, true) => white_a(0.71),
        (Surface::Floating, true) => transparent_black(),
        (Surface::Control, false) => white_a(0.32),
        (_, false) => white_a(0.59),
    };
    let ring = match (kind, light) {
        (Surface::Panel, true) => white_a(0.22),
        (Surface::Panel | Surface::Floating, false) => white_a(0.09),
        _ => transparent_black(),
    };
    let glow = match kind {
        Surface::Control => transparent_black(),
        _ => tokens::fade(hex(0x599cde), if light { 0.06 } else { 0.04 }),
    };
    GlassStyle {
        top,
        bottom,
        rim,
        lit,
        ring,
        glow,
    }
}

/// Mặt màu đặc: phẳng, không viền.
pub fn filled(color: Hsla) -> GlassStyle {
    GlassStyle {
        top: color,
        bottom: color,
        rim: transparent_black(),
        lit: transparent_black(),
        ring: transparent_black(),
        glow: transparent_black(),
    }
}

/// Viền mảnh hơn, không quầng.
pub fn thin(style: GlassStyle) -> GlassStyle {
    GlassStyle {
        rim: tokens::fade(style.rim, 0.7),
        lit: tokens::fade(style.lit, 0.55),
        ring: transparent_black(),
        glow: transparent_black(),
        ..style
    }
}

/// Chỉ còn nền và viền.
pub fn plain(style: GlassStyle) -> GlassStyle {
    GlassStyle {
        lit: transparent_black(),
        ring: transparent_black(),
        glow: transparent_black(),
        ..style
    }
}

/// Tách mặt kính thành `[thân, viền]`, để viền vẽ đè lên header đục.
pub fn split(style: GlassStyle) -> [GlassStyle; 2] {
    let body = GlassStyle {
        rim: transparent_black(),
        lit: transparent_black(),
        ..style
    };
    let edge = GlassStyle {
        rim: style.rim,
        lit: style.lit,
        ..filled(transparent_black())
    };
    [body, edge]
}

/// Ba mức thường, rê, nhấn: phủ `tint` lên nền không, một, hai lần.
pub fn tint_steps(base: GlassStyle, tint: Hsla) -> [GlassStyle; 3] {
    let tinted = |style: GlassStyle| GlassStyle {
        top: over(tint, style.top),
        bottom: over(tint, style.bottom),
        ..style
    };
    let hover = tinted(base);
    [base, hover, tinted(hover)]
}

/// Ba mức thường, rê, nhấn: viền đậm dần.
pub fn edge_steps(base: GlassStyle) -> [GlassStyle; 3] {
    let edge = |factor: f32| GlassStyle {
        rim: tokens::fade(base.rim, factor.min(1.0 / base.rim.a.max(f32::EPSILON))),
        ..base
    };
    [base, edge(1.5), edge(2.0)]
}

/// Mặt ở mức `t` trong `0..=2`; đúng mức nguyên thì trả nguyên phần tử, không đổi kiểu màu.
pub fn at(steps: &[GlassStyle; 3], t: f32) -> GlassStyle {
    let t = t.clamp(0.0, 2.0);
    let low = t.floor() as usize;
    let part = t - t.floor();
    if part == 0.0 {
        return steps[low];
    }
    let (a, b) = (steps[low], steps[low + 1]);
    let mix = |a: Hsla, b: Hsla| {
        let (a, b) = (Rgba::from(a), Rgba::from(b));
        let lerp = |a: f32, b: f32| a + (b - a) * part;
        Hsla::from(Rgba {
            r: lerp(a.r, b.r),
            g: lerp(a.g, b.g),
            b: lerp(a.b, b.b),
            a: lerp(a.a, b.a),
        })
    };
    GlassStyle {
        top: mix(a.top, b.top),
        bottom: mix(a.bottom, b.bottom),
        rim: mix(a.rim, b.rim),
        lit: mix(a.lit, b.lit),
        ring: mix(a.ring, b.ring),
        glow: mix(a.glow, b.glow),
    }
}

/// Mức đích cho `at`: thường hay khoá 0, rê 1, nhấn 2.
pub fn tint_target(hovered: bool, pressed: bool, enabled: bool) -> f32 {
    match (enabled, pressed, hovered) {
        (true, true, _) => 2.0,
        (true, false, true) => 1.0,
        _ => 0.0,
    }
}

/// Lò xo chuyển vị trí; `reduced` thì tới nơi ngay.
pub fn glide(damping: f32, reduced: bool) -> Spring {
    Spring::new(SPRING_RESPONSE)
        .with_damping(damping)
        .with_travel(!reduced)
}

/// Nền đục của badge khi có kính.
pub fn badge(bg: Hsla, theme: &AppTheme) -> Hsla {
    over(bg, tokens::palette(theme.mode).surface)
}

/// Toast đục, ngả màu theo loại.
pub fn toast(color: Hsla, mode: UiMode) -> GlassStyle {
    let surface_color = tokens::palette(mode).surface;
    let floating = surface(Surface::Floating, mode);
    GlassStyle {
        top: tokens::mix(color, surface_color, 0.04),
        bottom: tokens::mix(color, surface_color, 0.08),
        rim: tokens::mix(color, floating.rim, 0.2),
        glow: transparent_black(),
        ..floating
    }
}

/// Ô nhập: nền kính, viền báo lỗi (thắng focus) hay focus.
pub fn input(focused: bool, error: bool, theme: &AppTheme) -> GlassStyle {
    let p = tokens::palette(theme.mode);
    let rim = if error {
        p.danger
    } else if focused {
        p.focus
    } else {
        p.input_border
    };
    GlassStyle {
        rim,
        ..plain(surface(Surface::Panel, theme.mode))
    }
}

/// Đục, cho menu và danh sách của kit.
pub fn popover(mode: UiMode) -> Hsla {
    match mode {
        UiMode::Light => hex(0xf8f9fc),
        UiMode::Dark => hex(0x2e2e32),
    }
}

/// Màu thấy được khi phủ `top` lên `under` đục.
pub fn over(top: Hsla, under: Hsla) -> Hsla {
    tokens::mix(Hsla { a: 1.0, ..top }, under, top.a)
}

/// Tỉ lệ WCAG giữa hai màu đục.
pub fn contrast(a: Hsla, b: Hsla) -> f32 {
    let (a, b) = (luminance(a), luminance(b));
    (a.max(b) + 0.05) / (a.min(b) + 0.05)
}

fn luminance(color: Hsla) -> f32 {
    let color = Rgba::from(color);
    let linear = |v: f32| {
        if v <= 0.04045 {
            v / 12.92
        } else {
            ((v + 0.055) / 1.055).powf(2.4)
        }
    };
    0.2126 * linear(color.r) + 0.7152 * linear(color.g) + 0.0722 * linear(color.b)
}

/// Một đốm màu của nền mẫu; `x`, `y` là tỉ lệ cửa sổ, `radius` là px.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Spot {
    pub color: Hsla,
    pub x: f32,
    pub y: f32,
    pub radius: f32,
}

/// Nền mẫu: chuyển sắc chéo `from` → `to` và ba đốm.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Backdrop {
    pub from: Hsla,
    pub to: Hsla,
    pub spots: [Spot; 3],
}

pub fn backdrop(mode: UiMode) -> Backdrop {
    let [from, to, first, second, third] = match mode {
        UiMode::Light => [0xdfe9fb, 0xf3e6f7, 0xa9c8ff, 0xd9b8f5, 0xffc9d6],
        UiMode::Dark => [0x0f1a30, 0x1d1230, 0x1f3f7a, 0x4a2a78, 0x145046],
    }
    .map(hex);
    let spot = |color, x, y, radius| Spot {
        color,
        x,
        y,
        radius,
    };
    Backdrop {
        from,
        to,
        spots: [
            spot(first, 0.15, 0.2, 260.0),
            spot(second, 0.85, 0.3, 220.0),
            spot(third, 0.5, 0.9, 300.0),
        ],
    }
}

/// Hệ số co của icon khi đang nhấn.
pub fn press_target(pressed: bool, enabled: bool, reduced: bool) -> f32 {
    if pressed && enabled && !reduced {
        PRESS_SCALE
    } else {
        1.0
    }
}
