use std::rc::Rc;

use gpui_kit::assets::IconName as FullIcon;
use gpui_kit::component::spinner::Spinner;
use gpui_kit::component::{Icon, Sizable};
use gpui_kit::prelude::FluentBuilder;
use gpui_kit::{
    AnyElement, App, ClickEvent, Corners, Div, ElementId, FontWeight, Hsla, InteractiveElement,
    IntoElement, ParentElement, RenderOnce, SharedString, Stateful, StatefulInteractiveElement,
    Styled, Window, div, px,
};

use crate::gc::display::badge::{Badge, BadgeVariant};
use crate::gc::display::truncated_text::TruncatedText;
use crate::gc::glass::{Pane, layer};
use crate::gc::{ClickHandler, ComponentStyle, VisualState};
use crate::theme::glass::{self, Surface};
use crate::theme::{AppTheme, even_px, rem, tokens};

/// React `CARD_HEIGHT`: cố định, không theo cỡ giao diện.
const CARD_HEIGHT: f32 = 68.0;

pub fn style(state: VisualState, theme: &AppTheme) -> ComponentStyle {
    let p = tokens::palette(theme.mode);
    ComponentStyle {
        bg: if state.hovered { p.fill } else { p.surface },
        fg: p.ink,
        border: p.hairline,
        border_width: 1.0,
        height: even_px(CARD_HEIGHT),
        radius: tokens::radii(theme.size).md,
        font_size: tokens::font_sizes(theme.size).sm,
        padding_x: rem(theme.size, 0.5),
        opacity: 1.0,
    }
}

/// Thẻ kết nối trong thanh bên; bấm đúp để kết nối.
#[derive(IntoElement)]
pub struct ProfileCard {
    id: ElementId,
    name: SharedString,
    provider: SharedString,
    auth_label: SharedString,
    color: Hsla,
    connected: bool,
    connecting: bool,
    on_double_click: Option<ClickHandler>,
}

impl ProfileCard {
    pub fn new(id: impl Into<ElementId>, name: impl Into<SharedString>, color: Hsla) -> Self {
        Self {
            id: id.into(),
            name: name.into(),
            provider: SharedString::default(),
            auth_label: SharedString::default(),
            color,
            connected: false,
            connecting: false,
            on_double_click: None,
        }
    }

    pub fn details(
        mut self,
        provider: impl Into<SharedString>,
        auth_label: impl Into<SharedString>,
    ) -> Self {
        self.provider = provider.into();
        self.auth_label = auth_label.into();
        self
    }

    pub fn connected(mut self, connected: bool) -> Self {
        self.connected = connected;
        self
    }

    pub fn connecting(mut self, connecting: bool) -> Self {
        self.connecting = connecting;
        self
    }

    pub fn on_double_click(
        mut self,
        on_double_click: impl Fn(&ClickEvent, &mut Window, &mut App) + 'static,
    ) -> Self {
        self.on_double_click = Some(Rc::new(on_double_click));
        self
    }

    fn status(&self, theme: &AppTheme) -> impl IntoElement + use<> {
        let p = tokens::palette(theme.mode);
        let tint = if self.connected {
            p.status_on
        } else {
            p.status_off
        };
        let size = px(rem(theme.size, 1.25));
        let icon: AnyElement = if self.connecting {
            Spinner::new()
                .color(p.accent)
                .with_size(size)
                .into_any_element()
        } else {
            let name = if self.connected {
                FullIcon::Cable
            } else {
                FullIcon::Unplug
            };
            Icon::new(name)
                .with_size(size)
                .text_color(tint)
                .into_any_element()
        };
        div()
            .flex()
            .flex_none()
            .items_center()
            .justify_center()
            .h_full()
            .min_w(px(rem(theme.size, 2.5)))
            .bg(tokens::fade(tint, 0.1))
            .border_r_1()
            .border_color(p.hairline)
            .child(icon)
    }

    fn content(&self, theme: &AppTheme, padding: f32) -> impl IntoElement + use<> {
        let muted = tokens::palette(theme.mode).muted;
        // Như React: provider bị cắt trước, badge giữ nguyên.
        let provider = div()
            .min_w(px(rem(theme.size, 1.5)))
            .text_color(muted)
            .child(TruncatedText::new("provider", self.provider.clone()));
        let badge = (!self.auth_label.is_empty()).then(|| {
            Badge::new(
                "auth",
                self.auth_label.clone(),
                muted,
                BadgeVariant::Outline,
            )
        });
        div()
            .flex()
            .flex_col()
            .justify_center()
            .flex_1()
            .min_w_0()
            .px(px(padding))
            .child(
                div()
                    .font_weight(FontWeight::SEMIBOLD)
                    .child(TruncatedText::new("name", self.name.clone())),
            )
            .child(
                div()
                    .flex()
                    .items_center()
                    .gap(px(rem(theme.size, 0.625)))
                    .child(provider)
                    .children(badge.map(|badge| div().flex_none().child(badge))),
            )
    }
}

impl ProfileCard {
    /// Nền và viền của thẻ; kính bật thì viền sáng lên khi rê, nhấn. Gọi trước mọi `child` khác.
    fn face(&self, card: Stateful<Div>, window: &mut Window, cx: &mut App) -> Stateful<Div> {
        let theme = *cx.global::<AppTheme>();
        let idle = style(VisualState::default(), &theme);
        if glass::active(cx).is_none() {
            let state = VisualState {
                hovered: true,
                ..VisualState::default()
            };
            let hover = style(state, &theme);
            return card
                .bg(idle.bg)
                .border_1()
                .border_color(idle.border)
                .hover(move |s| s.bg(hover.bg));
        }
        let steps = glass::edge_steps(glass::surface(Surface::Panel, theme.mode));
        let pane = Pane::new(&self.id, steps, window, cx);
        let face = pane.style(&self.id, false, window, cx);
        let layer = layer(face, Corners::all(px(idle.radius)));
        // Lề 1 px thế chỗ viền, để lớp kính phủ tới mép mà bố cục không đổi.
        pane.watch(card.relative().p(px(idle.border_width)).child(layer))
    }
}

impl RenderOnce for ProfileCard {
    fn render(mut self, window: &mut Window, cx: &mut App) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let style = style(VisualState::default(), &theme);
        let status = self.status(&theme);
        let content = self.content(&theme, style.padding_x);
        let card = self.face(div().id(self.id.clone()), window, cx);
        card.flex()
            .w_full()
            .h(px(style.height))
            .overflow_hidden()
            .rounded(px(style.radius))
            .text_size(px(style.font_size))
            .text_color(style.fg)
            .when_some(self.on_double_click.take(), |this, handler| {
                this.on_click(move |event, window, cx| {
                    if event.click_count() == 2 {
                        handler(event, window, cx);
                    }
                })
            })
            .child(
                div()
                    .flex_none()
                    .h_full()
                    .w(px(rem(theme.size, 0.25)))
                    .bg(self.color),
            )
            .child(status)
            .child(content)
    }
}
