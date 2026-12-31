use std::cell::Cell;
use std::rc::Rc;

use gpui_kit::base::actions::{Cancel, Confirm, SelectDown, SelectUp};
use gpui_kit::base::{POPUP_PRIORITY, layer_priority};
use gpui_kit::component::input::{Input, InputEvent, InputState};
use gpui_kit::component::{Icon, IconName, Sizable};
use gpui_kit::prelude::FluentBuilder;
use gpui_kit::{
    AppContext, Bounds, Context, Div, Entity, EventEmitter, FocusHandle, Focusable,
    InteractiveElement, IntoElement, ParentElement, Pixels, Render, ScrollStrategy, SharedString,
    Stateful, StatefulInteractiveElement, Styled, Subscription, TextRun, UniformListScrollHandle,
    Window, anchored, canvas, deferred, div, px,
};

use super::clear_button::clear_button;
use super::options::ComboboxOptions;
use crate::gc::display::truncated_text::TruncatedText;
use crate::gc::glass::framed;
use crate::gc::inputs::{field_input, input_frame};
use crate::gc::{ComponentStyle, VisualState};
use crate::theme::glass::{self, Surface};
use crate::theme::{AppTheme, rem, tokens};

#[derive(Clone, Debug, PartialEq)]
pub struct ComboItem {
    pub name: SharedString,
    pub value: SharedString,
}

/// Chỉ số các mục có tên chứa từ khoá, không kể hoa thường.
pub fn filter(items: &[ComboItem], keyword: &str) -> Vec<usize> {
    let keyword = keyword.trim().to_lowercase();
    (0..items.len())
        .filter(|&index| items[index].name.to_lowercase().contains(&keyword))
        .collect()
}

/// Danh sách rộng theo mục dài nhất nhưng không hẹp hơn ô chọn.
pub fn dropdown_width(content: f32, trigger: f32) -> f32 {
    content.max(trigger)
}

/// Người dùng chọn hoặc xoá lựa chọn.
pub struct ComboboxChange(pub Option<SharedString>);

/// Ô chọn có danh sách thả, tìm được.
pub struct Combobox {
    items: Rc<[ComboItem]>,
    selected: Option<SharedString>,
    label: Option<SharedString>,
    required: bool,
    placeholder: Option<SharedString>,
    empty_text: SharedString,
    clear_label: SharedString,
    search: Option<(Entity<InputState>, Subscription)>,
    clearable: bool,
    disabled: bool,
    error: bool,
    open: bool,
    matches: Rc<[usize]>,
    highlighted: usize,
    content_width: f32,
    trigger: Rc<Cell<Bounds<Pixels>>>,
    scroll: UniformListScrollHandle,
    focus: FocusHandle,
}

impl EventEmitter<ComboboxChange> for Combobox {}

impl Combobox {
    /// `empty_text` hiện khi không mục nào khớp; `clear_label` là tooltip nút xoá.
    pub fn new(
        items: Vec<ComboItem>,
        empty_text: impl Into<SharedString>,
        clear_label: impl Into<SharedString>,
        cx: &mut Context<Self>,
    ) -> Self {
        Self {
            items: items.into(),
            selected: None,
            label: None,
            required: false,
            placeholder: None,
            empty_text: empty_text.into(),
            clear_label: clear_label.into(),
            search: None,
            clearable: true,
            disabled: false,
            error: false,
            open: false,
            matches: Rc::from([]),
            highlighted: 0,
            content_width: 0.0,
            trigger: Rc::default(),
            scroll: UniformListScrollHandle::new(),
            focus: cx.focus_handle().tab_stop(true),
        }
    }

    pub fn label(mut self, label: impl Into<SharedString>) -> Self {
        self.label = Some(label.into());
        self
    }

    /// Dấu sao sau nhãn.
    pub fn required(mut self) -> Self {
        self.required = true;
        self
    }

    /// Mặc định là nhãn.
    pub fn placeholder(mut self, placeholder: impl Into<SharedString>) -> Self {
        self.placeholder = Some(placeholder.into());
        self
    }

    /// Thêm ô tìm trong danh sách thả.
    pub fn searchable(
        mut self,
        placeholder: impl Into<SharedString>,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) -> Self {
        let input = cx.new(|cx| InputState::new(window, cx).placeholder(placeholder));
        let subscription = cx.subscribe(&input, |this, input, event: &InputEvent, cx| {
            if matches!(event, InputEvent::Change) {
                let keyword = input.read(cx).value();
                this.matches = filter(&this.items, &keyword).into();
                this.highlight(0, cx);
            }
        });
        self.search = Some((input, subscription));
        self
    }

    pub fn value(mut self, value: impl Into<SharedString>) -> Self {
        self.selected = Some(value.into());
        self
    }

    pub fn not_clearable(mut self) -> Self {
        self.clearable = false;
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

    pub fn selected(&self) -> Option<&SharedString> {
        self.selected.as_ref()
    }

    pub fn set_selected(&mut self, value: Option<SharedString>, cx: &mut Context<Self>) {
        self.selected = value;
        cx.notify();
    }

    pub fn open(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if self.disabled {
            return;
        }
        self.open = true;
        self.matches = filter(&self.items, "").into();
        self.content_width = self.measure(window, cx);
        let selected = self.selected.as_ref();
        let current = self.items.iter().position(|i| Some(&i.value) == selected);
        self.highlight(current.unwrap_or(0), cx);
        if let Some((input, _)) = &self.search {
            input.update(cx, |input, cx| {
                input.set_value("", window, cx);
                input.focus(window, cx);
            });
        }
    }

    fn close(&mut self, cx: &mut Context<Self>) {
        self.open = false;
        cx.notify();
    }

    fn highlight(&mut self, position: usize, cx: &mut Context<Self>) {
        self.highlighted = position.min(self.matches.len().saturating_sub(1));
        self.scroll
            .scroll_to_item(self.highlighted, ScrollStrategy::Nearest);
        cx.notify();
    }

    fn select(&mut self, value: Option<SharedString>, cx: &mut Context<Self>) {
        self.selected = value.clone();
        cx.emit(ComboboxChange(value));
        self.close(cx);
    }

    fn pick(&mut self, index: usize, window: &mut Window, cx: &mut Context<Self>) {
        self.focus.focus(window, cx);
        self.select(Some(self.items[index].value.clone()), cx);
    }

    fn confirm(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if !self.open {
            self.open(window, cx);
        } else if let Some(&index) = self.matches.get(self.highlighted) {
            self.pick(index, window, cx);
        }
    }

    /// Bề rộng cần cho mục dài nhất; chỉ đo lúc mở.
    fn measure(&self, window: &mut Window, cx: &mut Context<Self>) -> f32 {
        let theme = *cx.global::<AppTheme>();
        let font = window.text_style().font();
        let size = px(tokens::font_sizes(theme.size).sm);
        let widest = self.items.iter().fold(0.0_f32, |widest, item| {
            let line: SharedString = item.name.replace('\n', " ").into();
            let run = TextRun {
                len: line.len(),
                font: font.clone(),
                color: Default::default(),
                background_color: None,
                underline: None,
                strikethrough: None,
            };
            let shaped = window.text_system().shape_line(line, size, &[run], None);
            widest.max(f32::from(shaped.width))
        });
        // Lề hai bên, dấu tích, khoảng cách và viền.
        widest + rem(theme.size, 2.5) + 4.0
    }

    fn trigger(
        &self,
        theme: &AppTheme,
        (state, style): (VisualState, ComponentStyle),
        cx: &mut Context<Self>,
    ) -> Stateful<Div> {
        let p = tokens::palette(theme.mode);
        let name = self
            .items
            .iter()
            .find(|item| Some(&item.value) == self.selected.as_ref())
            .map(|item| item.name.clone());
        let text = match name {
            Some(name) => div().child(TruncatedText::new("selected", name)),
            None => div()
                .text_color(p.muted)
                .truncate()
                .children(self.placeholder.clone().or_else(|| self.label.clone())),
        };
        let clear = self.clearable && self.selected.is_some() && !self.disabled;
        let right = if clear {
            let this = cx.weak_entity();
            let on_clear = Rc::new(move |_: &mut Window, cx: &mut gpui_kit::App| {
                let _ = this.update(cx, |this, cx| this.select(None, cx));
            });
            clear_button(self.clear_label.clone(), on_clear).into_any_element()
        } else {
            Icon::new(IconName::ChevronsUpDown)
                .with_size(px(rem(theme.size, 0.875)))
                .text_color(p.muted)
                .into_any_element()
        };
        let bounds = self.trigger.clone();
        let probe = canvas(move |b, _, _| bounds.set(b), |_, _, _, _| {});
        let frame = div()
            .id("trigger")
            .track_focus(&self.focus)
            .relative()
            .flex()
            .items_center()
            .gap(px(rem(theme.size, 0.25)))
            .w_full()
            .h(px(style.height))
            .px(px(style.padding_x))
            .rounded(px(style.radius))
            .text_color(style.fg)
            .opacity(style.opacity);
        input_frame(frame, state, style, cx)
            .child(probe.absolute().top_0().left_0().size_full())
            .child(text.flex_1().min_w_0())
            .child(right)
            .when(!self.disabled, |this| {
                this.cursor_pointer()
                    .on_click(cx.listener(|this, _, window, cx| {
                        if this.open {
                            this.close(cx);
                        } else {
                            this.open(window, cx);
                        }
                    }))
            })
    }

    /// Dòng ô tìm đầu danh sách, khi có.
    fn search_row(&self, theme: &AppTheme) -> Option<Div> {
        let p = tokens::palette(theme.mode);
        self.search.as_ref().map(|(input, _)| {
            div()
                .px(px(rem(theme.size, 0.625)))
                .border_b_1()
                .border_color(p.hairline)
                .child(Input::new(input).appearance(false).px_0())
        })
    }

    fn dropdown(&self, theme: &AppTheme, cx: &mut Context<Self>) -> impl IntoElement + use<> {
        let p = tokens::palette(theme.mode);
        let trigger = self.trigger.clone();
        let width = dropdown_width(self.content_width, f32::from(trigger.get().size.width));
        let search = self.search_row(theme);
        let this = cx.weak_entity();
        let options = ComboboxOptions {
            items: self.items.clone(),
            matches: self.matches.clone(),
            selected: self.selected.clone(),
            highlighted: self.highlighted,
            scroll: self.scroll.clone(),
            empty_text: self.empty_text.clone(),
            on_pick: Rc::new(move |index, window, cx| {
                let _ = this.update(cx, |this, cx| this.pick(index, window, cx));
            }),
        };
        let list = div()
            .occlude()
            .flex()
            .flex_col()
            .w(px(width))
            // `deferred` không thừa kế cỡ chữ của ô chọn.
            .text_size(px(tokens::font_sizes(theme.size).sm))
            .mt(px(rem(theme.size, 0.25)))
            .py(px(rem(theme.size, 0.25)))
            .rounded(px(tokens::radii(theme.size).md));
        let list = match glass::active(cx) {
            Some(_) => {
                let face = glass::surface(Surface::Floating, theme.mode);
                framed(list.relative(), face, tokens::radii(theme.size).md)
            }
            None => list.bg(p.surface).border_1().border_color(p.hairline),
        };
        let list = list
            .on_mouse_down_out(
                cx.listener(move |this, event: &gpui_kit::MouseDownEvent, _, cx| {
                    // Bấm vào chính ô chọn thì `on_click` của ô lo việc đóng.
                    if !trigger.get().contains(&event.position) {
                        this.close(cx);
                    }
                }),
            )
            .children(search)
            .child(options);
        let anchor = anchored().snap_to_window_with_margin(px(8.0)).child(list);
        deferred(anchor).with_priority(layer_priority(POPUP_PRIORITY))
    }
}

impl Focusable for Combobox {
    fn focus_handle(&self, _: &gpui_kit::App) -> FocusHandle {
        self.focus.clone()
    }
}

impl Render for Combobox {
    fn render(&mut self, window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let p = tokens::palette(theme.mode);
        let state = VisualState {
            focused: self.open || self.focus.is_focused(window),
            disabled: self.disabled,
            error: self.error,
            ..VisualState::default()
        };
        let style = field_input::style(false, state, &theme);
        let label = self.label.clone().map(|label| {
            div()
                .flex()
                .gap(px(rem(theme.size, 0.25)))
                .child(label)
                .when(self.required, |this| {
                    this.child(div().text_color(p.danger).child("*"))
                })
        });
        let trigger = self.trigger(&theme, (state, style), cx);
        let dropdown = self.open.then(|| self.dropdown(&theme, cx));
        div()
            // Phím mũi tên, Enter, Escape của `Combobox` trong kit; ô tìm chuyển tiếp chúng lên đây.
            .key_context("Combobox")
            .flex()
            .flex_col()
            .gap(px(rem(theme.size, 0.25)))
            .w_full()
            .min_w_0()
            .text_size(px(style.font_size))
            .on_action(cx.listener(|this, _: &SelectDown, window, cx| {
                if this.open {
                    this.highlight(this.highlighted + 1, cx);
                } else {
                    this.open(window, cx);
                }
            }))
            .on_action(cx.listener(|this, _: &SelectUp, _, cx| {
                this.highlight(this.highlighted.saturating_sub(1), cx);
            }))
            .on_action(cx.listener(|this, _: &Confirm, window, cx| this.confirm(window, cx)))
            .on_action(cx.listener(|this, _: &Cancel, window, cx| {
                if this.open {
                    this.focus.focus(window, cx);
                    this.close(cx);
                } else {
                    cx.propagate();
                }
            }))
            .children(label)
            .child(div().child(trigger).children(dropdown))
    }
}
