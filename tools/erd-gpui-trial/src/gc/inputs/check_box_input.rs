use std::rc::Rc;

use gpui_kit::base::motion::transition;
use gpui_kit::component::{Icon, IconName, Sizable};
use gpui_kit::prelude::FluentBuilder;
use gpui_kit::{
    App, ElementId, IntoElement, ParentElement, RenderOnce, SharedString, Styled, Window, div, px,
};

use super::{ToggleHandler, ToggleRow, accent_glass, glassy};
use crate::gc::glass::framed;
use crate::gc::{ComponentStyle, VisualState, ease, mix};
use crate::theme::{AppTheme, even_px, rem, tokens};

/// Màu ô và dấu tích, như `Checkbox` của Mantine.
const FADE_MS: u64 = 100;
/// Dấu tích hiện ra: trượt lên từ độ lệch này (rem) và lớn từ nửa cỡ.
const TICK_DROP: f32 = 0.3125;

/// Style của ô vuông; `state.selected` là đã tích.
pub fn style(state: VisualState, theme: &AppTheme) -> ComponentStyle {
    let p = tokens::palette(theme.mode);
    let (bg, fg, border) = match (state.disabled, state.selected) {
        (true, _) => (p.disabled_bg, p.line, p.input_border),
        (false, true) => (p.accent_fill, p.on_dark, p.accent_fill),
        (false, false) => (p.input_bg, p.ink, p.input_border),
    };
    ComponentStyle {
        bg,
        fg,
        border,
        border_width: 1.0,
        height: even_px(rem(theme.size, 1.25)),
        radius: tokens::radii(theme.size).sm,
        font_size: tokens::font_sizes(theme.size).sm,
        padding_x: 0.0,
        opacity: 1.0,
    }
}

#[derive(IntoElement)]
pub struct CheckBoxInput {
    id: ElementId,
    label: SharedString,
    checked: bool,
    disabled: bool,
    on_change: Option<ToggleHandler>,
}

impl CheckBoxInput {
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

impl RenderOnce for CheckBoxInput {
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
            ease(&theme, FADE_MS),
            window,
            cx,
        );
        let tick = Icon::new(IconName::Check)
            .with_size(px((on.height - 4.0) * (0.5 + 0.5 * t)))
            .text_color(on.fg.opacity(t));
        let square = div()
            .flex()
            .items_center()
            .justify_center()
            .size(px(on.height))
            .rounded(px(on.radius));
        let square = if glassy(self.disabled, cx) {
            let face = accent_glass(on.bg, t, theme.mode);
            framed(square.relative(), face, on.radius)
        } else {
            square
                .bg(mix(off.bg, on.bg, t))
                .border_1()
                .border_color(mix(off.border, on.border, t))
        };
        let square = square.when(t > 0.0, |this| {
            let drop = rem(theme.size, TICK_DROP) * (1.0 - t);
            this.child(div().relative().top(px(drop)).child(tick))
        });
        let row = ToggleRow {
            id: self.id,
            label: self.label,
            checked: self.checked,
            disabled: self.disabled,
            on_change: self.on_change,
        };
        row.build(square, on.radius, window, cx)
    }
}
