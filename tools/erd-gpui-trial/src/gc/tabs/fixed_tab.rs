use gpui_kit::{
    App, ClickEvent, ElementId, InteractiveElement, IntoElement, ParentElement, RenderOnce,
    SharedString, StatefulInteractiveElement, Styled, Window, div, px,
};

use super::sortable_tab::{self, TabPlace, focus_outline, has_left_foot, tab_box};
use super::tab_const::TAB_WIDTH_REM;
use crate::gc::display::truncated_text::TruncatedText;
use crate::gc::{ClickHandler, ComponentStyle, VisualState, focus_ring};
use crate::theme::{AppTheme, rem};

pub fn style(state: VisualState, theme: &AppTheme) -> ComponentStyle {
    sortable_tab::style(state, theme)
}

/// Khoảng tới tab cuộn đầu tiên: nửa khe của tab cộng khe của `.fixed` bên React.
pub fn fixed_gap(gap: f32) -> f32 {
    (gap * 1.5).round()
}

/// Tab đứng đầu dải: cùng khung với tab kéo được nhưng không đóng, không kéo.
#[derive(IntoElement)]
pub struct FixedTab {
    id: ElementId,
    label: SharedString,
    selected: bool,
    on_click: Option<ClickHandler>,
}

impl FixedTab {
    pub fn new(id: impl Into<ElementId>, label: impl Into<SharedString>) -> Self {
        Self {
            id: id.into(),
            label: label.into(),
            selected: false,
            on_click: None,
        }
    }

    pub fn selected(mut self, selected: bool) -> Self {
        self.selected = selected;
        self
    }

    pub fn on_click(
        mut self,
        on_click: impl Fn(&ClickEvent, &mut Window, &mut App) + 'static,
    ) -> Self {
        self.on_click = Some(std::rc::Rc::new(on_click));
        self
    }
}

impl RenderOnce for FixedTab {
    fn render(self, window: &mut Window, cx: &mut App) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let (focus, ring) = focus_ring(&self.id, 0.0, window, cx);
        let label = TruncatedText::new((self.id.clone(), "label"), self.label);
        let left_foot = has_left_foot(TabPlace::Fixed, 0.0, 0.0, 0.0);
        let mut tab = tab_box(self.id, self.selected, left_foot, &theme)
            .track_focus(&focus)
            .cursor_pointer()
            .child(
                div()
                    .relative()
                    .min_w_0()
                    .max_w(px(rem(theme.size, TAB_WIDTH_REM)))
                    .child(label),
            );
        if ring.is_some() {
            tab = tab.child(focus_outline(&theme));
        }
        match self.on_click {
            Some(on_click) => tab.on_click(move |event, window, cx| on_click(event, window, cx)),
            None => tab,
        }
    }
}
