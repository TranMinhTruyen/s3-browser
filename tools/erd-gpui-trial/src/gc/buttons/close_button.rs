use std::rc::Rc;

use gpui_kit::component::IconName;
use gpui_kit::{App, ClickEvent, ElementId, IntoElement, RenderOnce, SharedString, Window};

use super::ButtonVariant;
use super::action_icon::{self, ActionIcon};
use crate::gc::{ClickHandler, ComponentStyle, ControlSize, VisualState};
use crate::theme::AppTheme;

pub fn style(state: VisualState, theme: &AppTheme) -> ComponentStyle {
    action_icon::style(ButtonVariant::Quiet, ControlSize::Md, false, state, theme)
}

/// Nút đóng chỉ có dấu X; `label` là chữ tooltip.
#[derive(IntoElement)]
pub struct CloseButton {
    id: ElementId,
    label: SharedString,
    disabled: bool,
    on_click: Option<ClickHandler>,
}

impl CloseButton {
    pub fn new(id: impl Into<ElementId>, label: impl Into<SharedString>) -> Self {
        Self {
            id: id.into(),
            label: label.into(),
            disabled: false,
            on_click: None,
        }
    }

    pub fn disabled(mut self, disabled: bool) -> Self {
        self.disabled = disabled;
        self
    }

    pub fn on_click(
        mut self,
        on_click: impl Fn(&ClickEvent, &mut Window, &mut App) + 'static,
    ) -> Self {
        self.on_click = Some(Rc::new(on_click));
        self
    }
}

impl RenderOnce for CloseButton {
    fn render(self, _: &mut Window, _: &mut App) -> impl IntoElement {
        let button = ActionIcon::new(self.id, IconName::Close, self.label, ButtonVariant::Quiet)
            .size(ControlSize::Md)
            .disabled(self.disabled);
        match self.on_click {
            Some(on_click) => button.on_click(move |event, window, cx| on_click(event, window, cx)),
            None => button,
        }
    }
}
