use gpui_kit::component::select::{Select, SelectState};
use gpui_kit::{
    App, Entity, Focusable, IntoElement, ParentElement, RenderOnce, SharedString, Styled, Window,
    div, px,
};

use super::{field_input, input_frame};
use crate::gc::{ComponentStyle, VisualState};
use crate::theme::{AppTheme, even_px, rem, tokens};

pub fn style(state: VisualState, theme: &AppTheme) -> ComponentStyle {
    field_input::style(false, state, theme)
}

/// Cỡ `xs` của Mantine, cho ô nằm trong một dòng (cả ô nhập cạnh ô chọn).
pub fn style_xs(state: VisualState, theme: &AppTheme) -> ComponentStyle {
    let height = even_px(rem(theme.size, 1.75));
    let p = tokens::palette(theme.mode);
    let base = style(state, theme);
    ComponentStyle {
        height,
        font_size: tokens::font_sizes(theme.size).xs,
        padding_x: height / 3.0,
        // `input_border` chìm vào nền tô của hàng.
        border: if base.border == p.input_border {
            p.line
        } else {
            base.border
        },
        ..base
    }
}

/// Ô chọn một giá trị; danh sách và lựa chọn nằm trong `SelectState` của bên gọi.
#[derive(IntoElement)]
pub struct SelectInput {
    state: Entity<SelectState<Vec<SharedString>>>,
    placeholder: SharedString,
    disabled: bool,
    error: bool,
    xs: bool,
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
            xs: false,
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

    pub fn xs(mut self) -> Self {
        self.xs = true;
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
        let style = match self.xs {
            true => style_xs(state, &theme),
            false => style(state, &theme),
        };
        let select = Select::new(&self.state)
            .appearance(false)
            .disabled(self.disabled)
            .placeholder(self.placeholder)
            // Kit đặt chiều cao riêng và ô nằm sát mép trên của khung.
            .h(px(style.height - 2.0 * style.border_width))
            .px(px(style.padding_x))
            .text_size(px(style.font_size));
        let frame = div()
            .flex()
            .items_center()
            .w_full()
            .h(px(style.height))
            .rounded(px(style.radius))
            .text_size(px(style.font_size))
            .text_color(style.fg)
            .opacity(style.opacity);
        input_frame(frame, state, style, cx).child(select)
    }
}
