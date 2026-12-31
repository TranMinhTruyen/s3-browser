use gpui_kit::component::empty::Empty;
use gpui_kit::component::{Icon, IconName, Sizable};
use gpui_kit::prelude::FluentBuilder;
use gpui_kit::{
    App, Corners, IntoElement, ParentElement, RenderOnce, SharedString, Styled, Window, div, px,
    transparent_black,
};

use crate::gc::glass::layer;
use crate::gc::{ComponentStyle, VisualState};
use crate::theme::glass::{self, Surface};
use crate::theme::{AppTheme, rem, tokens};

pub fn style(state: VisualState, theme: &AppTheme) -> ComponentStyle {
    let p = tokens::palette(theme.mode);
    ComponentStyle {
        bg: transparent_black(),
        fg: if state.error { p.danger } else { p.muted },
        border: transparent_black(),
        border_width: 0.0,
        height: 0.0,
        radius: 0.0,
        font_size: tokens::font_sizes(theme.size).sm,
        padding_x: rem(theme.size, 1.0),
        opacity: 1.0,
    }
}

/// Thông báo căn giữa khi không có gì để hiện, hoặc khi lỗi.
#[derive(IntoElement)]
pub struct EmptyState {
    message: SharedString,
    error: bool,
}

impl EmptyState {
    pub fn new(message: impl Into<SharedString>) -> Self {
        Self {
            message: message.into(),
            error: false,
        }
    }

    pub fn error(mut self) -> Self {
        self.error = true;
        self
    }
}

impl RenderOnce for EmptyState {
    fn render(self, _: &mut Window, cx: &mut App) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let state = VisualState {
            error: self.error,
            ..VisualState::default()
        };
        let style = style(state, &theme);
        let icon = Icon::new(IconName::TriangleAlert)
            .with_size(px(rem(theme.size, 1.5)))
            .text_color(style.fg);
        let message = div()
            .max_w(px(rem(theme.size, 30.0)))
            .text_center()
            .text_size(px(style.font_size))
            .text_color(style.fg)
            .child(self.message);
        Empty::new()
            .gap(px(rem(theme.size, 0.625)))
            .p(px(style.padding_x))
            .rounded(px(style.radius))
            .when(glass::active(cx).is_some(), |this| {
                let face = glass::surface(Surface::Panel, theme.mode);
                this.relative()
                    .child(layer(face, Corners::all(px(style.radius))))
            })
            .when(self.error, |this| this.child(icon))
            .child(message)
    }
}
