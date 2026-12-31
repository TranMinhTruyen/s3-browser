pub mod glass;
pub mod tokens;

use gpui_kit::component::{Theme, ThemeColor, ThemeMode};
use gpui_kit::{App, Global, px};

pub use crate::cli::{GlassMode, UiMode, UiSize};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct AppTheme {
    pub mode: UiMode,
    pub size: UiSize,
    pub reduced_motion: bool,
}

impl Default for AppTheme {
    fn default() -> Self {
        Self {
            mode: UiMode::Light,
            size: UiSize::Medium,
            reduced_motion: false,
        }
    }
}

impl Global for AppTheme {}

/// Phần của `Theme` GPUI Kit đi theo cỡ giao diện.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct KitTheme {
    pub font_family: &'static str,
    pub font_size: f32,
    pub radius: f32,
    pub radius_lg: f32,
    pub shadow: bool,
}

pub fn root_px(size: UiSize) -> f32 {
    match size {
        UiSize::Small => 14.0,
        UiSize::Medium => 16.0,
        UiSize::Large => 18.0,
    }
}

pub fn rem(size: UiSize, value: f32) -> f32 {
    root_px(size) * value
}

pub fn even_px(value: f32) -> f32 {
    2.0 * (value / 2.0 + 0.5).floor()
}

pub fn kit_theme(theme: &AppTheme) -> KitTheme {
    let radius = tokens::radii(theme.size).md;
    KitTheme {
        font_family: "Segoe UI",
        font_size: tokens::font_sizes(theme.size).sm,
        radius,
        radius_lg: radius,
        shadow: false,
    }
}

pub fn apply_kit_colors(mode: UiMode, colors: &mut ThemeColor) {
    let p = tokens::palette(mode);
    let nav = tokens::nav();
    colors.background = p.surface;
    colors.popover = p.surface;
    colors.list = p.surface;
    colors.foreground = p.ink;
    colors.popover_foreground = p.ink;
    colors.accent_foreground = p.ink;
    colors.caret = p.ink;
    colors.border = p.hairline;
    colors.primary = p.accent_fill;
    colors.progress_bar = p.accent_fill;
    colors.primary_hover = p.filled_hover;
    colors.primary_active = p.filled_hover;
    colors.primary_foreground = p.on_dark;
    colors.secondary = p.fill;
    colors.muted = p.fill;
    colors.accent = p.fill;
    colors.list_hover = p.fill;
    colors.muted_foreground = p.muted;
    colors.danger = p.danger;
    colors.warning = p.warning;
    colors.success = p.green;
    colors.ring = p.focus;
    colors.input = p.input_border;
    colors.selection = tokens::fade(p.accent, 0.3);
    colors.title_bar = nav.bg;
    colors.title_bar_border = nav.bg;
}

/// Lối duy nhất để đổi theme.
pub fn set_app_theme(theme: AppTheme, cx: &mut App) {
    cx.set_global(theme);
    let mode = match theme.mode {
        UiMode::Light => ThemeMode::Light,
        UiMode::Dark => ThemeMode::Dark,
    };
    // `change` nạp lại theme có sẵn của kit nên phải gọi trước `update`.
    Theme::change(mode, None, cx);
    let kit = kit_theme(&theme);
    Theme::update(cx, |t| {
        t.font_family = kit.font_family.into();
        t.font_size = px(kit.font_size);
        t.radius = px(kit.radius);
        t.radius_lg = px(kit.radius_lg);
        t.shadow = kit.shadow;
        apply_kit_colors(theme.mode, &mut t.colors);
        // Độ mờ lớp phủ mặc định của Mantine.
        t.colors.overlay = tokens::fade(gpui_kit::black(), 0.6);
    });
    cx.refresh_windows();
}
