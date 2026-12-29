use gpui_kit::component::TitleBar as KitTitleBar;
use gpui_kit::{
    App, IntoElement, ParentElement, RenderOnce, Styled, Window, div, px, transparent_black,
};

use super::window_controls::{WindowControls, WindowLabels};
use crate::gc::ComponentStyle;
use crate::theme::{AppTheme, UiSize, even_px, rem, tokens};

const HEIGHT_REM: f32 = 2.75;

/// Cộng 1 px cho viền Windows vẽ đè lên mép trên, trừ khi phóng to.
pub fn height(size: UiSize, maximized: bool) -> f32 {
    let border = if maximized { 0.0 } else { 1.0 };
    even_px(rem(size, HEIGHT_REM)) + border
}

pub fn style(maximized: bool, theme: &AppTheme) -> ComponentStyle {
    let nav = tokens::nav();
    ComponentStyle {
        bg: nav.bg,
        fg: nav.ink,
        border: transparent_black(),
        border_width: 0.0,
        height: height(theme.size, maximized),
        radius: 0.0,
        font_size: tokens::font_sizes(theme.size).sm,
        padding_x: rem(theme.size, 0.75).round(),
        opacity: 1.0,
    }
}

#[derive(IntoElement)]
pub struct TitleBar {
    labels: WindowLabels,
}

impl TitleBar {
    pub fn new(labels: WindowLabels) -> Self {
        Self { labels }
    }
}

impl RenderOnce for TitleBar {
    fn render(self, window: &mut Window, cx: &mut App) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let style = style(window.is_maximized(), &theme);
        let border = style.height - even_px(rem(theme.size, HEIGHT_REM));
        // Kit lo phần kéo cửa sổ và bấm đúp phóng to.
        KitTitleBar::new()
            .window_controls(false)
            .h(px(style.height))
            .pt(px(border))
            .pl(px(style.padding_x))
            .pr(px(rem(theme.size, 0.3125).round() + border))
            .border_b_0()
            .bg(style.bg)
            .text_color(style.fg)
            .text_size(px(style.font_size))
            // Đẩy nút cửa sổ sang phải.
            .child(div().flex_1())
            .child(WindowControls::new(self.labels))
    }
}
