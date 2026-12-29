use gpui_kit::component::input::{Input, InputEvent, InputState};
use gpui_kit::component::{Icon, IconName, Sizable};
use gpui_kit::{
    App, Context, Entity, Focusable, IntoElement, ParentElement, RenderOnce, SharedString, Styled,
    Subscription, Window, div, px,
};

use crate::gc::buttons::ButtonVariant;
use crate::gc::buttons::action_icon::ActionIcon;
use crate::gc::{ComponentStyle, ControlSize, VisualState};
use crate::theme::{AppTheme, even_px, rem, tokens};

pub fn style(pill: bool, state: VisualState, theme: &AppTheme) -> ComponentStyle {
    let p = tokens::palette(theme.mode);
    let (bg, fg, border, opacity) = if state.disabled {
        (p.disabled_bg, p.line, p.input_border, 0.6)
    } else if state.error {
        (p.input_bg, p.danger, p.danger, 1.0)
    } else if state.focused {
        (p.input_bg, p.ink, p.accent_fill, 1.0)
    } else {
        (p.input_bg, p.ink, p.input_border, 1.0)
    };
    let height = even_px(rem(theme.size, 2.25));
    let radii = tokens::radii(theme.size);
    ComponentStyle {
        bg,
        fg,
        border,
        border_width: 1.0,
        height,
        radius: if pill { radii.pill } else { radii.md },
        font_size: tokens::font_sizes(theme.size).sm,
        padding_x: height / 3.0,
        opacity,
    }
}

/// Báo giá trị mới, bỏ qua lúc bộ gõ còn đang ghép chữ.
pub fn on_committed_change<V: 'static>(
    state: &Entity<InputState>,
    cx: &mut Context<V>,
    on_change: impl Fn(&mut V, SharedString, &mut Context<V>) + 'static,
) -> Subscription {
    cx.subscribe(state, move |view, state, event: &InputEvent, cx| {
        if matches!(event, InputEvent::Change) && !state.read(cx).is_composing() {
            let value = state.read(cx).value();
            on_change(view, value, cx);
        }
    })
}

// Nút riêng vì `Input::cleanable` không nhận tooltip.
fn clear_button(state: Entity<InputState>, label: SharedString) -> ActionIcon {
    ActionIcon::new("clear", IconName::Close, label, ButtonVariant::Quiet)
        .size(ControlSize::Xs)
        .pill()
        .on_click(move |_, window, cx| {
            state.update(cx, |input, cx| {
                input.set_value("", window, cx);
                // `set_value` không phát `Change`.
                cx.emit(InputEvent::Change);
                input.focus(window, cx);
            });
        })
}

/// Ô nhập chữ có icon trước.
#[derive(IntoElement)]
pub struct FieldInput {
    state: Entity<InputState>,
    icon: IconName,
    pill: bool,
    clear_label: Option<SharedString>,
    disabled: bool,
    error: bool,
}

impl FieldInput {
    pub fn new(state: &Entity<InputState>, icon: IconName) -> Self {
        Self {
            state: state.clone(),
            icon,
            pill: false,
            clear_label: None,
            disabled: false,
            error: false,
        }
    }

    pub fn pill(mut self) -> Self {
        self.pill = true;
        self
    }

    /// Shows a clear button while there is text.
    pub fn cleanable(mut self, label: impl Into<SharedString>) -> Self {
        self.clear_label = Some(label.into());
        self
    }

    pub fn disabled(mut self, disabled: bool) -> Self {
        self.disabled = disabled;
        self
    }

    pub fn error(mut self, error: bool) -> Self {
        self.error = error;
        self
    }
}

impl RenderOnce for FieldInput {
    fn render(self, window: &mut Window, cx: &mut App) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let state = VisualState {
            focused: self.state.read(cx).focus_handle(cx).is_focused(window),
            disabled: self.disabled,
            error: self.error,
            ..VisualState::default()
        };
        let style = style(self.pill, state, &theme);
        let icon = Icon::new(self.icon)
            .with_size(px(rem(theme.size, 1.0)))
            .text_color(tokens::palette(theme.mode).muted);
        let input = Input::new(&self.state)
            .appearance(false)
            .disabled(self.disabled)
            .prefix(icon)
            .px_0()
            .text_size(px(style.font_size))
            .text_color(style.fg);
        let has_text = !self.state.read(cx).value().is_empty();
        let clear = self.clear_label.filter(|_| has_text && !self.disabled);
        let input = match clear {
            Some(label) => input.suffix(clear_button(self.state, label)),
            None => input,
        };
        div()
            .flex()
            .items_center()
            .w_full()
            .h(px(style.height))
            .px(px(style.padding_x))
            .rounded(px(style.radius))
            .bg(style.bg)
            .border_1()
            .border_color(style.border)
            .opacity(style.opacity)
            .child(input)
    }
}
