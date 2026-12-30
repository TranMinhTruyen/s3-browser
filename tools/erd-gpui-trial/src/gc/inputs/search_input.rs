use std::rc::Rc;

use gpui_kit::component::IconName;
use gpui_kit::component::input::{Enter, Input, InputEvent, InputState};
use gpui_kit::{
    App, ElementId, Entity, Focusable, InteractiveElement, IntoElement, ParentElement, RenderOnce,
    SharedString, Styled, Window, div, px,
};

use super::field_input;
use crate::gc::buttons::ButtonVariant;
use crate::gc::buttons::action_icon::ActionIcon;
use crate::gc::{ComponentStyle, ControlSize, VisualState};
use crate::theme::{AppTheme, rem};

pub fn style(state: VisualState, theme: &AppTheme) -> ComponentStyle {
    field_input::style(true, state, theme)
}

/// Từ khoá sẽ gửi đi; rỗng nghĩa là xoá tìm kiếm.
pub fn submit_value(text: &str) -> String {
    text.trim().to_owned()
}

type SearchHandler = Rc<dyn Fn(SharedString, &mut Window, &mut App)>;
type ClearHandler = Rc<dyn Fn(&mut Window, &mut App)>;

#[derive(Clone)]
struct Submit {
    state: Entity<InputState>,
    on_search: Option<SearchHandler>,
    on_clear: Option<ClearHandler>,
}

impl Submit {
    fn search(&self, window: &mut Window, cx: &mut App) {
        let keyword = submit_value(&self.state.read(cx).value());
        if keyword.is_empty() {
            self.cleared(window, cx);
        } else if let Some(on_search) = &self.on_search {
            on_search(keyword.into(), window, cx);
        }
    }

    fn cleared(&self, window: &mut Window, cx: &mut App) {
        if let Some(on_clear) = &self.on_clear {
            on_clear(window, cx);
        }
    }

    fn clear(&self, window: &mut Window, cx: &mut App) {
        self.state.update(cx, |input, cx| {
            input.set_value("", window, cx);
            // `set_value` không phát `Change`.
            cx.emit(InputEvent::Change);
            input.focus(window, cx);
        });
        self.cleared(window, cx);
    }
}

/// Ô tìm có nút xoá và nút tìm; Enter hoặc nút tìm gửi chữ đã cắt khoảng trắng.
#[derive(IntoElement)]
pub struct SearchInput {
    id: ElementId,
    submit: Submit,
    clear_label: SharedString,
    search_label: SharedString,
    disabled: bool,
}

impl SearchInput {
    pub fn new(
        id: impl Into<ElementId>,
        state: &Entity<InputState>,
        search_label: impl Into<SharedString>,
        clear_label: impl Into<SharedString>,
    ) -> Self {
        Self {
            id: id.into(),
            submit: Submit {
                state: state.clone(),
                on_search: None,
                on_clear: None,
            },
            clear_label: clear_label.into(),
            search_label: search_label.into(),
            disabled: false,
        }
    }

    pub fn disabled(mut self, disabled: bool) -> Self {
        self.disabled = disabled;
        self
    }

    pub fn on_search(
        mut self,
        on_search: impl Fn(SharedString, &mut Window, &mut App) + 'static,
    ) -> Self {
        self.submit.on_search = Some(Rc::new(on_search));
        self
    }

    pub fn on_clear(mut self, on_clear: impl Fn(&mut Window, &mut App) + 'static) -> Self {
        self.submit.on_clear = Some(Rc::new(on_clear));
        self
    }

    fn field(&self, window: &mut Window, cx: &mut App) -> impl IntoElement + use<> {
        let theme = *cx.global::<AppTheme>();
        let input_state = &self.submit.state;
        let state = VisualState {
            focused: input_state.read(cx).focus_handle(cx).is_focused(window),
            disabled: self.disabled,
            ..VisualState::default()
        };
        let style = style(state, &theme);
        let mut input = Input::new(input_state)
            .appearance(false)
            .disabled(self.disabled)
            .px_0()
            .text_size(px(style.font_size))
            .text_color(style.fg);
        if !self.disabled && !input_state.read(cx).value().is_empty() {
            let submit = self.submit.clone();
            let clear = ActionIcon::new(
                "clear",
                IconName::Close,
                self.clear_label.clone(),
                ButtonVariant::Quiet,
            )
            .size(ControlSize::Sm)
            .icon_rem(1.5)
            .pill()
            .on_click(move |_, window, cx| submit.clear(window, cx));
            input = input.suffix(clear);
        }
        div()
            .flex()
            .flex_1()
            .items_center()
            .min_w_0()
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

impl RenderOnce for SearchInput {
    fn render(self, window: &mut Window, cx: &mut App) -> impl IntoElement {
        let gap = rem(cx.global::<AppTheme>().size, 0.625);
        let field = self.field(window, cx);
        let submit = self.submit.clone();
        let search = ActionIcon::new(
            "search",
            IconName::Search,
            self.search_label,
            ButtonVariant::Gray,
        )
        .icon_rem(1.5)
        .disabled(self.disabled)
        .on_click(move |_, window, cx| submit.search(window, cx));
        let (submit, disabled) = (self.submit, self.disabled);
        div()
            .id(self.id)
            .flex()
            .items_center()
            .w_full()
            .min_w_0()
            .gap(px(gap))
            .capture_action(move |_: &Enter, window, cx| {
                if !disabled && !submit.state.read(cx).is_composing() {
                    submit.search(window, cx);
                }
            })
            .child(field)
            .child(search)
    }
}
