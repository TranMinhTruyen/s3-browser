pub mod check_box_input;
pub mod combobox;
pub mod field_input;
pub mod search_input;
pub mod segmented_control;
pub mod select_input;
pub mod slider_input;
pub mod switch_input;
pub mod tags_input;

use std::rc::Rc;

use gpui_kit::prelude::FluentBuilder;
use gpui_kit::{
    App, Div, ElementId, Hsla, InteractiveElement, IntoElement, ParentElement, SharedString,
    Styled, Window, div, px,
};

use crate::gc::display::truncated_text::TruncatedText;
use crate::gc::glass::framed;
use crate::gc::{ClickHandler, ComponentStyle, VisualState, clickable, focus_ring};
use crate::theme::glass::{self, GlassStyle, Surface};
use crate::theme::{AppTheme, UiMode, rem, tokens};

pub type ToggleHandler = Rc<dyn Fn(bool, &mut Window, &mut App)>;

/// Kính bật; điều khiển bị khoá giữ cách vẽ cũ.
fn glassy(disabled: bool, cx: &App) -> bool {
    !disabled && glass::active(cx).is_some()
}

/// Nền và viền của ô nhập.
fn input_frame<E: Styled + ParentElement>(
    element: E,
    state: VisualState,
    style: ComponentStyle,
    cx: &App,
) -> E {
    if !glassy(state.disabled, cx) {
        return element.bg(style.bg).border_1().border_color(style.border);
    }
    let face = glass::input(state.focused, state.error, cx.global::<AppTheme>());
    framed(element.relative(), face, style.radius)
}

/// Mặt của ô, rãnh bật tắt: `t` đi từ kính (tắt) tới màu nhấn phẳng (bật).
fn accent_glass(accent: Hsla, t: f32, mode: UiMode) -> GlassStyle {
    let on = glass::filled(accent);
    glass::at(&[glass::surface(Surface::Control, mode), on, on], t)
}

/// Dòng "ô chọn + nhãn" của checkbox và switch; bấm cả dòng để đổi.
struct ToggleRow {
    id: ElementId,
    label: SharedString,
    checked: bool,
    disabled: bool,
    on_change: Option<ToggleHandler>,
}

impl ToggleRow {
    /// `radius` là góc của ô chọn, để viền focus ôm đúng ô.
    fn build(
        self,
        indicator: Div,
        radius: f32,
        window: &mut Window,
        cx: &mut App,
    ) -> impl IntoElement + use<> {
        let theme = *cx.global::<AppTheme>();
        let p = tokens::palette(theme.mode);
        let (focus, ring) = focus_ring(&self.id, radius, window, cx);
        let checked = self.checked;
        let on_click = self.on_change.map(|on_change| -> ClickHandler {
            Rc::new(move |_, window, cx| on_change(!checked, window, cx))
        });
        div()
            .id(self.id)
            .flex()
            .items_center()
            .gap(px(rem(theme.size, 0.625)))
            .min_w_0()
            .max_w_full()
            .text_size(px(tokens::font_sizes(theme.size).sm))
            .text_color(if self.disabled { p.line } else { p.ink })
            .child(div().relative().flex_none().child(indicator).children(ring))
            .child(TruncatedText::new("label", self.label))
            .when(!self.disabled, |this| clickable(this, &focus, on_click))
    }
}
