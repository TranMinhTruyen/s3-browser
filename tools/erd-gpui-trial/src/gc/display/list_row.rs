use std::rc::Rc;

use gpui_kit::component::{Icon, Sizable};
use gpui_kit::prelude::FluentBuilder;
use gpui_kit::{
    App, ClickEvent, ElementId, Hsla, InteractiveElement, IntoElement, ParentElement, RenderOnce,
    SharedString, Styled, Window, div, px, transparent_black,
};

use crate::gc::display::truncated_text::TruncatedText;
use crate::gc::{ClickHandler, ComponentStyle, VisualState, clickable, focus_ring};
use crate::theme::{AppTheme, rem, tokens};

pub fn style(state: VisualState, theme: &AppTheme) -> ComponentStyle {
    let p = tokens::palette(theme.mode);
    let clear = transparent_black();
    let (bg, fg) = if state.disabled {
        (clear, p.line)
    } else if state.selected {
        (p.accent_fill, p.on_dark)
    } else if state.hovered {
        (p.fill, p.ink)
    } else {
        (clear, p.ink)
    };
    ComponentStyle {
        bg,
        fg,
        border: clear,
        border_width: 0.0,
        height: rem(theme.size, 2.0),
        radius: tokens::radii(theme.size).md,
        font_size: tokens::font_sizes(theme.size).sm,
        padding_x: rem(theme.size, 0.5),
        opacity: 1.0,
    }
}

pub fn icon_color(state: VisualState, theme: &AppTheme) -> Hsla {
    let p = tokens::palette(theme.mode);
    if state.disabled {
        p.line
    } else if state.selected {
        p.on_dark
    } else {
        p.muted
    }
}

#[derive(IntoElement)]
pub struct ListRow {
    id: ElementId,
    icon: gpui_kit::assets::IconName,
    label: SharedString,
    selected: bool,
    disabled: bool,
    on_click: Option<ClickHandler>,
}

impl ListRow {
    pub fn new(
        id: impl Into<ElementId>,
        icon: impl Into<gpui_kit::assets::IconName>,
        label: impl Into<SharedString>,
    ) -> Self {
        Self {
            id: id.into(),
            icon: icon.into(),
            label: label.into(),
            selected: false,
            disabled: false,
            on_click: None,
        }
    }

    pub fn selected(mut self, selected: bool) -> Self {
        self.selected = selected;
        self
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

impl RenderOnce for ListRow {
    fn render(self, window: &mut Window, cx: &mut App) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let state = VisualState {
            selected: self.selected,
            disabled: self.disabled,
            ..VisualState::default()
        };
        let hovered = VisualState {
            hovered: true,
            ..state
        };
        let normal = style(state, &theme);
        let hover = style(hovered, &theme);
        let (focus, ring) = focus_ring(&self.id, normal.radius, window, cx);
        let icon = Icon::new(self.icon)
            .with_size(px(rem(theme.size, 1.0)))
            .text_color(icon_color(state, &theme));
        div()
            .id(self.id)
            .relative()
            .flex()
            .items_center()
            .gap(px(rem(theme.size, 0.5)))
            .w_full()
            .h(px(normal.height))
            .px(px(normal.padding_x))
            .rounded(px(normal.radius))
            .bg(normal.bg)
            .text_color(normal.fg)
            .text_size(px(normal.font_size))
            .hover(move |s| s.bg(hover.bg).text_color(hover.fg))
            .child(icon)
            .child(
                div()
                    .flex_1()
                    .min_w_0()
                    .child(TruncatedText::new("label", self.label)),
            )
            .children(ring)
            .when(!self.disabled, |this| {
                clickable(this, &focus, self.on_click)
            })
    }
}
