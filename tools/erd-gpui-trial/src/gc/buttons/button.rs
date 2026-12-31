use std::rc::Rc;

use gpui_kit::component::Sizable;
use gpui_kit::component::spinner::Spinner;
use gpui_kit::prelude::FluentBuilder;
use gpui_kit::{
    App, ClickEvent, Div, ElementId, FontWeight, IntoElement, ParentElement, RenderOnce,
    SharedString, Styled, Task, Window, div, px, transparent_black,
};

use super::{ButtonShell, ButtonVariant, OnClick, bind_click, colors, font_size};
use crate::gc::display::truncated_text::TruncatedText;
use crate::gc::{ComponentStyle, ControlSize, VisualState};
use crate::theme::{AppTheme, even_px, rem, tokens};

pub fn style(
    variant: ButtonVariant,
    size: ControlSize,
    pill: bool,
    state: VisualState,
    theme: &AppTheme,
) -> ComponentStyle {
    let (bg, fg) = colors(variant, state, theme);
    let (height, padding) = match size {
        ControlSize::Xs => (1.875, 0.875),
        ControlSize::Sm => (2.25, 1.125),
        ControlSize::Md => (2.625, 1.375),
        ControlSize::Lg => (3.125, 1.625),
        ControlSize::Xl => (3.75, 2.0),
    };
    let radii = tokens::radii(theme.size);
    ComponentStyle {
        bg,
        fg,
        border: transparent_black(),
        border_width: 0.0,
        height: even_px(rem(theme.size, height)),
        radius: if pill { radii.pill } else { radii.md },
        font_size: font_size(size, theme),
        padding_x: rem(theme.size, padding),
        opacity: 1.0,
    }
}

#[derive(IntoElement)]
pub struct Button {
    id: ElementId,
    label: SharedString,
    variant: ButtonVariant,
    size: ControlSize,
    pill: bool,
    disabled: bool,
    loading: bool,
    on_click: Option<OnClick>,
}

impl Button {
    pub fn new(
        id: impl Into<ElementId>,
        label: impl Into<SharedString>,
        variant: ButtonVariant,
    ) -> Self {
        Self {
            id: id.into(),
            label: label.into(),
            variant,
            size: ControlSize::Sm,
            pill: false,
            disabled: false,
            loading: false,
            on_click: None,
        }
    }

    pub fn size(mut self, size: ControlSize) -> Self {
        self.size = size;
        self
    }

    pub fn pill(mut self) -> Self {
        self.pill = true;
        self
    }

    pub fn disabled(mut self, disabled: bool) -> Self {
        self.disabled = disabled;
        self
    }

    pub fn loading(mut self, loading: bool) -> Self {
        self.loading = loading;
        self
    }

    pub fn on_click(
        mut self,
        on_click: impl Fn(&ClickEvent, &mut Window, &mut App) + 'static,
    ) -> Self {
        self.on_click = Some(OnClick::Now(Rc::new(on_click)));
        self
    }

    pub fn on_click_async(
        mut self,
        run: impl Fn(&mut Window, &mut App) -> Task<()> + 'static,
    ) -> Self {
        self.on_click = Some(OnClick::Async(Rc::new(run)));
        self
    }
}

fn loading_spinner(style: ComponentStyle) -> Div {
    div()
        .absolute()
        .top_0()
        .left_0()
        .size_full()
        .flex()
        .items_center()
        .justify_center()
        .child(
            Spinner::new()
                .color(style.fg)
                .with_size(px(style.font_size)),
        )
}

impl RenderOnce for Button {
    fn render(self, window: &mut Window, cx: &mut App) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let (busy, on_click) = bind_click(&self.id, self.on_click, window, cx);
        let loading = self.loading || busy;
        let shell = ButtonShell {
            id: self.id,
            variant: self.variant,
            state: VisualState {
                disabled: self.disabled,
                loading,
                ..VisualState::default()
            },
            on_click,
        };
        let style_of = |state| style(self.variant, self.size, self.pill, state, &theme);
        let built = shell.build(style_of, window, cx);
        // Đang tải vẫn giữ bề rộng của nhãn.
        let label = div()
            .relative()
            .min_w_0()
            .max_w_full()
            .when(loading, |this| this.invisible())
            .child(TruncatedText::new("label", self.label));
        built
            .element
            .max_w_full()
            .min_w_0()
            .px(px(built.style.padding_x))
            .font_weight(FontWeight::SEMIBOLD)
            .child(label)
            .children(loading.then(|| loading_spinner(built.style)))
    }
}
