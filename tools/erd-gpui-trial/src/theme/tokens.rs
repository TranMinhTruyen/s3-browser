//! Token chép từ `frontend/src/common/theme/design.css`.

use gpui_kit::{Hsla, Rgba, rgb};

use super::{UiMode, UiSize, rem};

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Palette {
    pub page: Hsla,
    pub surface: Hsla,
    pub chrome: Hsla,
    pub frost: Hsla,
    pub fill: Hsla,
    pub hairline: Hsla,
    pub line: Hsla,
    pub grid: Hsla,
    pub grid_major: Hsla,
    pub ink: Hsla,
    pub muted: Hsla,
    pub accent: Hsla,
    pub danger: Hsla,
    pub warning: Hsla,
    pub on_dark: Hsla,
    pub accent_fill: Hsla,
    pub focus: Hsla,
    pub kind_database: Hsla,
    pub kind_schema: Hsla,
    pub kind_group: Hsla,
    pub kind_table: Hsla,
    pub kind_view: Hsla,
    pub kind_index: Hsla,
    pub kind_trigger: Hsla,
    pub filled_hover: Hsla,
    pub green: Hsla,
    pub green_hover: Hsla,
    pub gray: Hsla,
    pub gray_hover: Hsla,
    pub red: Hsla,
    pub red_hover: Hsla,
    pub disabled_bg: Hsla,
    pub input_bg: Hsla,
    pub input_border: Hsla,
    pub status_on: Hsla,
    pub status_off: Hsla,
    pub warning_icon: Hsla,
    /// Màu loại `info` của modal và toast.
    pub info: Hsla,
    /// Hàng mới, hàng đã sửa trên lưới dữ liệu.
    pub row_new: Hsla,
    pub row_edited: Hsla,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct NavPalette {
    pub bg: Hsla,
    pub ink: Hsla,
    pub muted: Hsla,
    pub active: Hsla,
    pub hover: Hsla,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Scales {
    pub blue: [Hsla; 10],
    pub gray: [Hsla; 10],
    pub dark: [Hsla; 10],
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Radii {
    pub sm: f32,
    pub md: f32,
    pub pill: f32,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct FontSizes {
    pub micro: f32,
    pub xs: f32,
    pub sm: f32,
    pub md: f32,
    pub lg: f32,
    pub xl: f32,
}

fn hex(value: u32) -> Hsla {
    rgb(value).into()
}

pub fn palette(mode: UiMode) -> Palette {
    match mode {
        UiMode::Light => light(),
        UiMode::Dark => dark(),
    }
}

fn light() -> Palette {
    Palette {
        page: hex(0xf5f5f7),
        surface: hex(0xffffff),
        chrome: hex(0xf5f5f7),
        // --ds-frost đục 100% vì GPUI không làm mờ nền.
        frost: hex(0xf5f5f7),
        fill: hex(0xf0f0f0),
        hairline: hex(0xe0e0e0),
        line: hex(0xa1a1a6),
        grid: hex(0xebebee),
        grid_major: hex(0xdcdce0),
        ink: hex(0x1d1d1f),
        muted: hex(0x66666b),
        accent: hex(0x0066cc),
        danger: hex(0xc92a2a),
        warning: hex(0xb84a00),
        on_dark: hex(0xffffff),
        accent_fill: hex(0x0066cc),
        focus: hex(0x0071e3),
        kind_database: hex(0x6741d9),
        kind_schema: hex(0x9c36b5),
        kind_group: hex(0xe67700),
        kind_table: hex(0x0066cc),
        kind_view: hex(0x099268),
        kind_index: hex(0xe8590c),
        kind_trigger: hex(0xe03131),
        filled_hover: hex(0x005bb5),
        green: hex(0x1f7a33),
        green_hover: hex(0x19662b),
        gray: hex(0x6e6e73),
        gray_hover: hex(0x515154),
        red: hex(0xe03131),
        red_hover: hex(0xc92a2a),
        disabled_bg: hex(0xf0f0f0),
        input_bg: hex(0xffffff),
        input_border: hex(0xd2d2d7),
        status_on: hex(0x40c057),
        status_off: hex(0xfa5252),
        warning_icon: hex(0xfab005),
        info: hex(0x3b5bdb),
        row_new: hex(0x40c057),
        row_edited: hex(0xfab005),
    }
}

/// Chỉ ghi các màu khác theme sáng.
fn dark() -> Palette {
    let accent = hex(0x2997ff);
    Palette {
        page: hex(0x1d1d1f),
        surface: hex(0x272729),
        chrome: hex(0x252527),
        frost: hex(0x272729),
        fill: hex(0x333336),
        hairline: hex(0x424245),
        line: hex(0x7a7a7a),
        grid: hex(0x252527),
        grid_major: hex(0x313134),
        ink: hex(0xffffff),
        muted: hex(0xa1a1a6),
        accent,
        danger: hex(0xff6b6b),
        warning: hex(0xffa94d),
        kind_database: hex(0x9775fa),
        kind_schema: hex(0xda77f2),
        kind_group: hex(0xffd43b),
        kind_table: accent,
        kind_view: hex(0x38d9a9),
        kind_index: hex(0xffa94d),
        kind_trigger: hex(0xff8787),
        disabled_bg: hex(0x2a2a2c),
        input_bg: hex(0x2a2a2c),
        input_border: hex(0x424245),
        warning_icon: hex(0xffd43b),
        info: hex(0x66abec),
        row_new: hex(0x2f9e44),
        row_edited: hex(0xf08c00),
        ..light()
    }
}

/// Thanh tiêu đề đen ở cả hai theme.
pub fn nav() -> NavPalette {
    NavPalette {
        bg: hex(0x000000),
        ink: hex(0xffffff),
        muted: hex(0xa1a1a6),
        active: hex(0x333336),
        hover: hex(0x1d1d1f),
    }
}

pub fn scales() -> Scales {
    Scales {
        blue: [
            0xe8f2fc, 0xcfe4f9, 0x9ec9f3, 0x66abec, 0x2997ff, 0x0071e3, 0x0066cc, 0x005bb5,
            0x004f9e, 0x003e7d,
        ]
        .map(hex),
        gray: [
            0xfafafc, 0xf5f5f7, 0xf0f0f0, 0xe0e0e0, 0xd2d2d7, 0xa1a1a6, 0x6e6e73, 0x515154,
            0x333333, 0x1d1d1f,
        ]
        .map(hex),
        dark: [
            0xffffff, 0xcccccc, 0xa1a1a6, 0x7a7a7a, 0x424245, 0x333336, 0x2a2a2c, 0x272729,
            0x1d1d1f, 0x000000,
        ]
        .map(hex),
    }
}

pub fn radii(size: UiSize) -> Radii {
    Radii {
        sm: rem(size, 0.5),
        md: rem(size, 0.6875),
        pill: rem(size, 624.9375),
    }
}

pub fn font_sizes(size: UiSize) -> FontSizes {
    let [micro, xs, sm, md, lg, xl] = match size {
        UiSize::Small => [10.0, 10.0, 12.0, 14.0, 17.0, 21.0],
        UiSize::Medium => [10.0, 12.0, 14.0, 17.0, 21.0, 28.0],
        UiSize::Large => [12.0, 14.0, 17.0, 21.0, 28.0, 34.0],
    };
    FontSizes {
        micro,
        xs,
        sm,
        md,
        lg,
        xl,
    }
}

/// Như `color-mix(in srgb, a t, b)`: trộn có nhân alpha, `t` là phần của `a`.
pub fn mix(a: Hsla, b: Hsla, t: f32) -> Hsla {
    let t = t.clamp(0.0, 1.0);
    let (a, b) = (Rgba::from(a), Rgba::from(b));
    let (wa, wb) = (a.a * t, b.a * (1.0 - t));
    let alpha = wa + wb;
    let channel = |x: f32, y: f32| {
        if alpha > 0.0 {
            (x * wa + y * wb) / alpha
        } else {
            0.0
        }
    };
    Rgba {
        r: channel(a.r, b.r),
        g: channel(a.g, b.g),
        b: channel(a.b, b.b),
        a: alpha,
    }
    .into()
}

pub fn fade(color: Hsla, t: f32) -> Hsla {
    Hsla {
        a: color.a * t,
        ..color
    }
}
