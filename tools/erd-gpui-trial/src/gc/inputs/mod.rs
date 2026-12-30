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
    App, Div, ElementId, InteractiveElement, IntoElement, ParentElement, SharedString, Styled,
    Window, div, px,
};

use crate::gc::display::truncated_text::TruncatedText;
use crate::gc::{ClickHandler, clickable, focus_ring};
use crate::theme::{AppTheme, rem, tokens};

pub type ToggleHandler = Rc<dyn Fn(bool, &mut Window, &mut App)>;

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
