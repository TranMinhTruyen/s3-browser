use gpui_kit::component::tooltip::Tooltip;
use gpui_kit::component::{Icon, IconName, Sizable};
use gpui_kit::{
    App, ElementId, InteractiveElement, IntoElement, ParentElement, RenderOnce, SharedString,
    StatefulInteractiveElement, Styled, Window, div, px, transparent_black,
};

use crate::gc::{ComponentStyle, TOOLTIP_DELAY, VisualState};
use crate::theme::{AppTheme, rem, tokens};

pub fn style(_: VisualState, theme: &AppTheme) -> ComponentStyle {
    ComponentStyle {
        bg: transparent_black(),
        fg: tokens::palette(theme.mode).warning_icon,
        border: transparent_black(),
        border_width: 0.0,
        height: rem(theme.size, 1.0),
        radius: 0.0,
        font_size: 0.0,
        padding_x: 0.0,
        opacity: 1.0,
    }
}

/// Tam giác cảnh báo; `label` là chữ tooltip.
#[derive(IntoElement)]
pub struct WarningIcon {
    id: ElementId,
    label: SharedString,
    size: f32,
}

impl WarningIcon {
    pub fn new(id: impl Into<ElementId>, label: impl Into<SharedString>) -> Self {
        Self {
            id: id.into(),
            label: label.into(),
            size: 16.0,
        }
    }

    /// Cỡ tính theo px của gốc 16, co theo cỡ giao diện.
    pub fn size(mut self, size: f32) -> Self {
        self.size = size;
        self
    }
}

impl RenderOnce for WarningIcon {
    fn render(self, _: &mut Window, cx: &mut App) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let style = style(VisualState::default(), &theme);
        let icon = Icon::new(IconName::TriangleAlert)
            .with_size(px(rem(theme.size, self.size / 16.0)))
            .text_color(style.fg);
        let label = self.label;
        div()
            .id(self.id)
            .flex_none()
            .child(icon)
            .tooltip(move |window, cx| Tooltip::new(label.clone()).build(window, cx))
            .tooltip_show_delay(TOOLTIP_DELAY)
    }
}
