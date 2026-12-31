use gpui_kit::component::IconName;
use gpui_kit::component::input::{Backspace, Input, InputEvent, InputState};
use gpui_kit::prelude::FluentBuilder;
use gpui_kit::{
    App, AppContext, ClipboardItem, Context, Entity, Focusable, InteractiveElement, IntoElement,
    ParentElement, Render, SharedString, Styled, Subscription, Window, div, px,
};

use super::field_input;
use crate::gc::buttons::ButtonVariant;
use crate::gc::buttons::action_icon::ActionIcon;
use crate::gc::display::truncated_text::TruncatedText;
use crate::gc::inputs::input_frame;
use crate::gc::{ComponentStyle, ControlSize, VisualState};
use crate::theme::{AppTheme, even_px, rem, tokens};

pub fn style(state: VisualState, theme: &AppTheme) -> ComponentStyle {
    field_input::style(false, state, theme)
}

/// Thêm một thẻ đã cắt khoảng trắng; bỏ chữ trống và thẻ đã có (không kể hoa thường).
pub fn add_tag(current: &[String], text: &str) -> Vec<String> {
    let mut tags = current.to_vec();
    let tag = text.trim();
    let lower = tag.to_lowercase();
    if !tag.is_empty() && !tags.iter().any(|old| old.to_lowercase() == lower) {
        tags.push(tag.to_owned());
    }
    tags
}

pub fn split_tags(current: &[String], text: &str) -> Vec<String> {
    text.split(',')
        .fold(current.to_vec(), |tags, part| add_tag(&tags, part))
}

/// `Some`: thay danh sách và xoá ô nhập; `None`: chữ đang gõ chưa thành thẻ.
pub fn typed_tags(current: &[String], text: &str) -> Option<Vec<String>> {
    let (before, _) = text.rsplit_once(',')?;
    before
        .chars()
        .any(|c| c != ',' && !c.is_whitespace())
        .then(|| split_tags(current, text))
}

/// Ô nhập nhiều thẻ.
pub struct TagsInput {
    input: Entity<InputState>,
    tags: Vec<String>,
    disabled: bool,
    error: bool,
    _subscription: Subscription,
}

impl TagsInput {
    pub fn new(
        placeholder: impl Into<SharedString>,
        tags: Vec<String>,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) -> Self {
        let input = cx.new(|cx| InputState::new(window, cx).placeholder(placeholder));
        let subscription = cx.subscribe_in(&input, window, Self::on_input);
        Self {
            input,
            tags,
            disabled: false,
            error: false,
            _subscription: subscription,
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

    fn on_input(
        &mut self,
        input: &Entity<InputState>,
        event: &InputEvent,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        let text = input.read(cx).value();
        let tags = match event {
            InputEvent::Change if !input.read(cx).is_composing() => typed_tags(&self.tags, &text),
            InputEvent::PressEnter { .. } | InputEvent::Blur if !text.trim().is_empty() => {
                Some(add_tag(&self.tags, &text))
            }
            _ => None,
        };
        if let Some(tags) = tags {
            self.replace(tags, window, cx);
        }
    }

    /// Đặt danh sách mới và xoá ô nhập.
    fn replace(&mut self, tags: Vec<String>, window: &mut Window, cx: &mut Context<Self>) {
        self.tags = tags;
        self.input
            .update(cx, |input, cx| input.set_value("", window, cx));
        cx.notify();
    }

    /// `true` khi đã nhận chữ dán, ô nhập không chèn thêm gì.
    fn paste(&mut self, item: &ClipboardItem, window: &mut Window, cx: &mut Context<Self>) -> bool {
        let Some(pasted) = item.text() else {
            return false;
        };
        let text = format!("{}{pasted}", self.input.read(cx).value());
        self.replace(split_tags(&self.tags, &text), window, cx);
        true
    }

    fn remove(&mut self, index: usize, cx: &mut Context<Self>) {
        self.tags.remove(index);
        cx.notify();
    }

    fn pill(
        &self,
        index: usize,
        theme: &AppTheme,
        cx: &mut Context<Self>,
    ) -> impl IntoElement + use<> {
        let p = tokens::palette(theme.mode);
        let tag = SharedString::from(self.tags[index].clone());
        // Tooltip của nút xoá là chính tên thẻ: `gc/` không giữ chữ cố định.
        let remove = (!self.disabled).then(|| {
            ActionIcon::new(
                ("remove", index),
                IconName::Close,
                tag.clone(),
                ButtonVariant::Quiet,
            )
            .size(ControlSize::Xs)
            .icon_rem(0.75)
            .pill()
            .on_click(cx.listener(move |this, _, _, cx| this.remove(index, cx)))
        });
        div()
            .flex()
            .items_center()
            .min_w_0()
            .max_w_full()
            .h(px(even_px(rem(theme.size, 1.375))))
            .pl(px(rem(theme.size, 0.625)))
            .pr(px(if self.disabled {
                rem(theme.size, 0.625)
            } else {
                2.0
            }))
            .rounded(px(tokens::radii(theme.size).pill))
            .bg(p.fill)
            // Như Mantine: lỗi chỉ tô đỏ chữ đang gõ, không tô thẻ.
            .when(self.error, |this| this.text_color(p.ink))
            .child(TruncatedText::new(("tag", index), tag))
            .children(remove)
    }
}

impl Render for TagsInput {
    fn render(&mut self, window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let state = VisualState {
            focused: self.input.read(cx).focus_handle(cx).is_focused(window),
            disabled: self.disabled,
            error: self.error,
            ..VisualState::default()
        };
        let style = style(state, &theme);
        let pills: Vec<_> = (0..self.tags.len())
            .map(|index| self.pill(index, &theme, cx))
            .collect();
        let weak = cx.weak_entity();
        let input = Input::new(&self.input)
            .appearance(false)
            .disabled(self.disabled)
            .px_0()
            .text_size(px(style.font_size))
            .text_color(style.fg)
            .on_paste(move |item, window, cx: &mut App| {
                weak.update(cx, |this, cx| this.paste(item, window, cx))
                    .unwrap_or(false)
            });
        let frame = div()
            .flex()
            .flex_wrap()
            .items_center()
            .w_full()
            .min_h(px(style.height))
            .gap(px(rem(theme.size, 0.25)))
            .px(px(style.padding_x))
            .py(px(2.0))
            .rounded(px(style.radius))
            .text_size(px(style.font_size))
            .text_color(style.fg)
            .opacity(style.opacity);
        input_frame(frame, state, style, cx)
            .capture_action(cx.listener(|this, _: &Backspace, _, cx| {
                let empty = this.input.read(cx).value().is_empty();
                if empty && !this.disabled && this.tags.pop().is_some() {
                    cx.notify();
                }
            }))
            .children(pills)
            .child(div().flex_1().min_w(px(rem(theme.size, 6.0))).child(input))
            .when(self.disabled, |this| this.cursor_not_allowed())
    }
}
