use std::rc::Rc;

use gpui_kit::base::motion::transition;
use gpui_kit::{
    App, ElementId, IntoElement, ParentElement, RenderOnce, SharedString, Styled, Window, div, px,
    transparent_black,
};

use super::{ToggleHandler, ToggleRow};
use crate::gc::{ComponentStyle, VisualState, ease, mix};
use crate::theme::{AppTheme, even_px, rem, tokens};

/// Khoảng hở giữa núm và mép rãnh.
const INSET: f32 = 2.0;
/// Núm và màu rãnh chuyển cùng nhịp, như `Switch` của Mantine.
const SLIDE_MS: u64 = 150;

/// Style của rãnh (`fg` là núm); `state.selected` là đang bật.
pub fn style(state: VisualState, theme: &AppTheme) -> ComponentStyle {
    let p = tokens::palette(theme.mode);
    let (bg, fg) = match (state.disabled, state.selected) {
        (true, _) => (p.disabled_bg, p.line),
        (false, true) => (p.accent_fill, p.on_dark),
        (false, false) => (p.line, p.on_dark),
    };
    ComponentStyle {
        bg,
        fg,
        border: transparent_black(),
        border_width: 0.0,
        height: even_px(rem(theme.size, 1.25)),
        radius: tokens::radii(theme.size).pill,
        font_size: tokens::font_sizes(theme.size).sm,
        padding_x: INSET,
        opacity: 1.0,
    }
}

#[derive(IntoElement)]
pub struct SwitchInput {
    id: ElementId,
    label: SharedString,
    checked: bool,
    disabled: bool,
    on_change: Option<ToggleHandler>,
}

impl SwitchInput {
    pub fn new(id: impl Into<ElementId>, label: impl Into<SharedString>, checked: bool) -> Self {
        Self {
            id: id.into(),
            label: label.into(),
            checked,
            disabled: false,
            on_change: None,
        }
    }

    pub fn disabled(mut self, disabled: bool) -> Self {
        self.disabled = disabled;
        self
    }

    pub fn on_change(mut self, on_change: impl Fn(bool, &mut Window, &mut App) + 'static) -> Self {
        self.on_change = Some(Rc::new(on_change));
        self
    }
}

impl RenderOnce for SwitchInput {
    fn render(self, window: &mut Window, cx: &mut App) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let styled = |selected| {
            let state = VisualState {
                selected,
                disabled: self.disabled,
                ..VisualState::default()
            };
            style(state, &theme)
        };
        let (off, on) = (styled(false), styled(true));
        let t = transition(
            (self.id.clone(), "on"),
            if self.checked { 1.0_f32 } else { 0.0 },
            ease(&theme, SLIDE_MS),
            window,
            cx,
        );
        let style = if self.checked { on } else { off };
        let width = even_px(rem(theme.size, 2.25));
        let thumb = style.height - 2.0 * style.padding_x;
        let travel = width - thumb - 2.0 * style.padding_x;
        let left = style.padding_x + travel * t;
        let track = div()
            .relative()
            .w(px(width))
            .h(px(style.height))
            .rounded(px(style.radius))
            .bg(mix(off.bg, on.bg, t))
            .child(
                div()
                    .absolute()
                    .top(px(style.padding_x))
                    .left(px(left))
                    .size(px(thumb))
                    .rounded(px(style.radius))
                    .bg(mix(off.fg, on.fg, t)),
            );
        let row = ToggleRow {
            id: self.id,
            label: self.label,
            checked: self.checked,
            disabled: self.disabled,
            on_change: self.on_change,
        };
        row.build(track, style.radius, window, cx)
    }
}
