use gpui_kit::{App, IntoElement, RenderOnce, Styled, Window, div, px, transparent_black};

use crate::gc::{ComponentStyle, VisualState};
use crate::theme::{AppTheme, rem, tokens};

/// `state.error` là mất kết nối.
pub fn style(state: VisualState, theme: &AppTheme) -> ComponentStyle {
    let p = tokens::palette(theme.mode);
    ComponentStyle {
        bg: if state.error {
            p.status_off
        } else {
            p.status_on
        },
        fg: transparent_black(),
        border: transparent_black(),
        border_width: 0.0,
        height: rem(theme.size, 0.625),
        radius: tokens::radii(theme.size).pill,
        font_size: 0.0,
        padding_x: 0.0,
        opacity: 1.0,
    }
}

#[derive(IntoElement)]
pub struct StatusDot {
    connected: bool,
}

impl StatusDot {
    pub fn new(connected: bool) -> Self {
        Self { connected }
    }
}

impl RenderOnce for StatusDot {
    fn render(self, _: &mut Window, cx: &mut App) -> impl IntoElement {
        let state = VisualState {
            error: !self.connected,
            ..VisualState::default()
        };
        let style = style(state, cx.global::<AppTheme>());
        div()
            .flex_none()
            .size(px(style.height))
            .rounded(px(style.radius))
            .bg(style.bg)
    }
}
