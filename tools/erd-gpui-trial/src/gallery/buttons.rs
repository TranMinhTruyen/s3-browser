use std::time::Duration;

use gpui_kit::assets::IconName as FullIcon;
use gpui_kit::component::IconName;
use gpui_kit::{
    App, Context, IntoElement, ParentElement, Render, SharedString, Styled, Task, Window, div, px,
};
use serde_json::Value;

use super::{block, list, narrow, row, text};
use crate::gc::ControlSize;
use crate::gc::buttons::action_icon::ActionIcon;
use crate::gc::buttons::button::Button;
use crate::gc::buttons::close_button::CloseButton;
use crate::gc::buttons::{ButtonVariant, Group, GroupSection};
use crate::theme::{AppTheme, rem, tokens};

const VARIANTS: [ButtonVariant; 8] = [
    ButtonVariant::Filled,
    ButtonVariant::Gray,
    ButtonVariant::Green,
    ButtonVariant::Red,
    ButtonVariant::Quiet,
    ButtonVariant::QuietDanger,
    ButtonVariant::Nav,
    ButtonVariant::NavClose,
];
const SIZES: [ControlSize; 5] = [
    ControlSize::Xs,
    ControlSize::Sm,
    ControlSize::Md,
    ControlSize::Lg,
    ControlSize::Xl,
];

fn wait(_: &mut Window, cx: &mut App) -> Task<()> {
    cx.background_executor().timer(Duration::from_secs(2))
}

pub struct ButtonsSection {
    data: Value,
}

impl ButtonsSection {
    pub fn new(data: Value) -> Self {
        Self { data }
    }

    /// Một biến thể: thường, khoá, đang tải, bo tròn và nút icon.
    fn variant(&self, index: usize, label: SharedString, theme: &AppTheme) -> gpui_kit::Div {
        let variant = VARIANTS[index];
        let button = |key: &'static str| Button::new((key, index), label.clone(), variant);
        let icon = |key: &'static str| {
            ActionIcon::new((key, index), IconName::Search, label.clone(), variant)
        };
        let row = row(theme)
            .child(button("normal"))
            .child(button("disabled").disabled(true))
            .child(button("loading").loading(true))
            .child(button("pill").pill())
            .child(icon("icon"))
            .child(icon("icon-disabled").disabled(true))
            .child(icon("icon-loading").loading(true));
        // Hai biến thể Nav chỉ dùng trên thanh tiêu đề đen.
        match variant {
            ButtonVariant::Nav | ButtonVariant::NavClose => {
                row.p(px(rem(theme.size, 0.25))).bg(tokens::nav().bg)
            }
            _ => row,
        }
    }

    fn others(&self, theme: &AppTheme) -> gpui_kit::Div {
        let close = text(&self.data, "close");
        let action = text(&self.data, "action");
        let group = Group::new()
            .child(ActionIcon::new(
                "group-zoom-in",
                FullIcon::ZoomIn,
                action.clone(),
                ButtonVariant::Gray,
            ))
            .child(GroupSection::new("group-text", text(&self.data, "section")))
            .child(ActionIcon::new(
                "group-zoom-out",
                FullIcon::ZoomOut,
                action.clone(),
                ButtonVariant::Gray,
            ));
        row(theme)
            .child(
                Button::new("async", text(&self.data, "async"), ButtonVariant::Filled)
                    .on_click_async(wait),
            )
            .child(
                ActionIcon::new("async-icon", IconName::Search, action, ButtonVariant::Gray)
                    .on_click_async(wait),
            )
            .child(CloseButton::new("close", close.clone()))
            .child(CloseButton::new("close-disabled", close).disabled(true))
            .child(group)
    }
}

impl Render for ButtonsSection {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let variants = list(&self.data, "variants")
            .into_iter()
            .take(VARIANTS.len())
            .enumerate()
            .map(|(index, label)| self.variant(index, label, &theme));
        let sizes = list(&self.data, "sizes")
            .into_iter()
            .zip(SIZES)
            .enumerate()
            .map(|(index, (label, size))| {
                Button::new(("size", index), label, ButtonVariant::Filled).size(size)
            });
        let long = ["long", "vietnamese", "japanese"].map(|key| {
            Button::new(key, text(&self.data, key), ButtonVariant::Gray).into_any_element()
        });
        div()
            .child(block("Button, ActionIcon", &theme).children(variants))
            .child(block("Size", &theme).child(row(&theme).children(sizes)))
            .child(block("Async, CloseButton, Group", &theme).child(self.others(&theme)))
            .child(block("Long text", &theme).child(narrow(&theme).children(long)))
    }
}
