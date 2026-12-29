pub mod action_icon;
pub mod button;

use gpui_kit::prelude::FluentBuilder;
use gpui_kit::{
    App, Div, ElementId, Hsla, InteractiveElement, ParentElement, Stateful,
    StatefulInteractiveElement, Styled, Window, div, px, relative, transparent_black,
};

use crate::gc::{ClickHandler, ComponentStyle, ControlSize, VisualState, clickable, focus_ring};
use crate::theme::{AppTheme, tokens};

/// Tên nhóm hover/nhấn; nút không lồng nhau nên dùng chung một tên.
const GROUP: &str = "button";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ButtonVariant {
    Filled,
    Gray,
    Green,
    Red,
    Quiet,
    QuietDanger,
    Nav,
    NavClose,
}

pub fn press_scale(pressed: bool, state: VisualState, reduced_motion: bool) -> f32 {
    if pressed && !state.disabled && !state.loading && !reduced_motion {
        0.95
    } else {
        1.0
    }
}

/// (nền, chữ); khoá thắng đang tải, đang tải thắng hover.
fn colors(variant: ButtonVariant, state: VisualState, theme: &AppTheme) -> (Hsla, Hsla) {
    use ButtonVariant::*;

    let p = tokens::palette(theme.mode);
    let nav = tokens::nav();
    let clear = transparent_black();
    let blocked = state.disabled || state.loading;
    let filled = |bg: Hsla, hover: Hsla| {
        if state.disabled {
            (p.disabled_bg, p.line)
        } else if state.hovered && !state.loading {
            (hover, p.on_dark)
        } else {
            (bg, p.on_dark)
        }
    };
    let bare = |ink: Hsla, hover: (Hsla, Hsla), off: Hsla| {
        if blocked {
            (clear, off)
        } else if state.hovered {
            hover
        } else {
            (clear, ink)
        }
    };
    match variant {
        Filled => filled(p.accent_fill, p.filled_hover),
        Gray => filled(p.gray, p.gray_hover),
        Green => filled(p.green, p.green_hover),
        Red => filled(p.red, p.red_hover),
        Quiet => bare(p.ink, (tokens::fade(p.ink, 0.08), p.ink), p.line),
        QuietDanger => bare(p.danger, (tokens::fade(p.danger, 0.1), p.danger), p.line),
        Nav => bare(nav.ink, (nav.hover, nav.ink), nav.muted),
        NavClose => bare(nav.ink, (p.red, p.on_dark), nav.muted),
    }
}

fn font_size(size: ControlSize, theme: &AppTheme) -> f32 {
    let fonts = tokens::font_sizes(theme.size);
    match size {
        ControlSize::Xs => fonts.xs,
        ControlSize::Sm => fonts.sm,
        ControlSize::Md => fonts.md,
        ControlSize::Lg => fonts.lg,
        ControlSize::Xl => fonts.xl,
    }
}

/// Nền là lớp riêng để co khi nhấn mà chữ và chỗ của nút giữ nguyên.
fn background(style: ComponentStyle, hover: ComponentStyle, inset: f32) -> Stateful<Div> {
    div()
        .id("background")
        .absolute()
        .top_0()
        .left_0()
        .right_0()
        .bottom_0()
        .rounded(px(style.radius))
        .bg(style.bg)
        .group_hover(GROUP, move |s| s.bg(hover.bg))
        .group_active(GROUP, move |s| {
            s.top(relative(inset))
                .left(relative(inset))
                .right(relative(inset))
                .bottom(relative(inset))
        })
}

/// Khung chung của mọi nút; bên gọi thêm nội dung.
struct ButtonShell {
    id: ElementId,
    state: VisualState,
    on_click: Option<ClickHandler>,
}

/// Khung đã dựng kèm style lúc thường và lúc hover để vẽ nội dung.
struct Built {
    element: Stateful<Div>,
    style: ComponentStyle,
    hover: ComponentStyle,
}

impl ButtonShell {
    fn build(
        self,
        style_of: impl Fn(VisualState) -> ComponentStyle,
        window: &mut Window,
        cx: &mut App,
    ) -> Built {
        let style = style_of(self.state);
        let hover = style_of(VisualState {
            hovered: true,
            ..self.state
        });
        let reduced_motion = cx.global::<AppTheme>().reduced_motion;
        let inset = (1.0 - press_scale(true, self.state, reduced_motion)) / 2.0;
        let (focus, ring) = focus_ring(&self.id, style.radius, window, cx);
        let element = div()
            .id(self.id)
            .group(GROUP)
            .relative()
            .flex()
            .items_center()
            .justify_center()
            .h(px(style.height))
            .text_size(px(style.font_size))
            .text_color(style.fg)
            .hover(move |s| s.text_color(hover.fg))
            .child(background(style, hover, inset))
            .children(ring)
            .when(!self.state.disabled && !self.state.loading, |this| {
                clickable(this, &focus, self.on_click)
            });
        Built {
            element,
            style,
            hover,
        }
    }
}
