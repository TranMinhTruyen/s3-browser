use gpui_kit::component::select::{Select, SelectState};
use gpui_kit::{
    App, Entity, Focusable, IntoElement, ParentElement, RenderOnce, SharedString, Styled, Window,
    div, px,
};

use super::field_input;
use crate::gc::{ComponentStyle, VisualState};
use crate::theme::AppTheme;

pub fn style(state: VisualState, theme: &AppTheme) -> ComponentStyle {
    field_input::style(false, state, theme)
}

/// Ô chọn một giá trị; danh sách và lựa chọn nằm trong `SelectState` của bên gọi.
#[derive(IntoElement)]
pub struct SelectInput {
    state: Entity<SelectState<Vec<SharedString>>>,
    placeholder: SharedString,
    disabled: bool,
    error: bool,
}

impl SelectInput {
    pub fn new(
        state: &Entity<SelectState<Vec<SharedString>>>,
        placeholder: impl Into<SharedString>,
    ) -> Self {
        Self {
            state: state.clone(),
            placeholder: placeholder.into(),
            disabled: false,
            error: false,
        }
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

impl RenderOnce for SelectInput {
    fn render(self, window: &mut Window, cx: &mut App) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let state = VisualState {
            focused: self.state.read(cx).focus_handle(cx).is_focused(window),
            disabled: self.disabled,
            error: self.error,
            ..VisualState::default()
        };
        let style = style(state, &theme);
        let select = Select::new(&self.state)
            .appearance(false)
            .disabled(self.disabled)
            .placeholder(self.placeholder)
            // Kit đặt chiều cao riêng và ô nằm sát mép trên của khung.
            .h(px(style.height - 2.0 * style.border_width))
            .px(px(style.padding_x))
            .text_size(px(style.font_size));
        div()
            .flex()
            .items_center()
            .w_full()
            .h(px(style.height))
            .rounded(px(style.radius))
            .bg(style.bg)
            .border_1()
            .border_color(style.border)
            .text_size(px(style.font_size))
            .text_color(style.fg)
            .opacity(style.opacity)
            .child(select)
    }
}
