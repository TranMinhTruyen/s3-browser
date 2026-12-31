use gpui_kit::prelude::FluentBuilder;
use gpui_kit::{
    App, ElementId, FontWeight, Hsla, IntoElement, ParentElement, RenderOnce, SharedString, Styled,
    Window, div, px, transparent_black,
};

use crate::gc::ComponentStyle;
use crate::gc::display::truncated_text::TruncatedText;
use crate::theme::glass;
use crate::theme::{AppTheme, UiMode, even_px, rem, tokens};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BadgeVariant {
    Light,
    Outline,
}

pub fn style(variant: BadgeVariant, tint: Hsla, theme: &AppTheme) -> ComponentStyle {
    let alpha = match theme.mode {
        UiMode::Light => 0.1,
        UiMode::Dark => 0.15,
    };
    let (bg, border, border_width) = match variant {
        BadgeVariant::Light => (tokens::fade(tint, alpha), transparent_black(), 0.0),
        BadgeVariant::Outline => (transparent_black(), tint, 1.0),
    };
    ComponentStyle {
        bg,
        fg: tint,
        border,
        border_width,
        height: even_px(rem(theme.size, 1.25)),
        radius: tokens::radii(theme.size).pill,
        font_size: rem(theme.size, 0.6875),
        padding_x: rem(theme.size, 0.625),
        opacity: 1.0,
    }
}

#[derive(IntoElement)]
pub struct Badge {
    id: ElementId,
    label: SharedString,
    tint: Hsla,
    variant: BadgeVariant,
}

impl Badge {
    pub fn new(
        id: impl Into<ElementId>,
        label: impl Into<SharedString>,
        tint: Hsla,
        variant: BadgeVariant,
    ) -> Self {
        Self {
            id: id.into(),
            label: label.into(),
            tint,
            variant,
        }
    }
}

impl RenderOnce for Badge {
    fn render(self, _: &mut Window, cx: &mut App) -> impl IntoElement {
        let theme = cx.global::<AppTheme>();
        let style = style(self.variant, self.tint, theme);
        let bg = match glass::active(cx) {
            Some(_) => glass::badge(style.bg, theme),
            None => style.bg,
        };
        div()
            .flex()
            .items_center()
            .max_w_full()
            .min_w_0()
            .h(px(style.height))
            .px(px(style.padding_x))
            .rounded(px(style.radius))
            .bg(bg)
            .when(style.border_width > 0.0, |this| {
                this.border_1().border_color(style.border)
            })
            .text_color(style.fg)
            .text_size(px(style.font_size))
            .font_weight(FontWeight::SEMIBOLD)
            .child(TruncatedText::new(self.id, self.label))
    }
}
