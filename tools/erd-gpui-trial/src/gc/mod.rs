pub mod buttons;
pub mod display;
pub mod glass;
pub mod inputs;
pub mod layouts;
pub mod modals;
pub mod tabs;

use std::rc::Rc;
use std::time::Duration;

use gpui_kit::base::animation::cubic_bezier;
use gpui_kit::base::motion::Transition;
use gpui_kit::prelude::FluentBuilder;
use gpui_kit::{
    App, ClickEvent, Div, ElementId, FocusHandle, Hsla, InteractiveElement, Rgba, Stateful,
    StatefulInteractiveElement, Styled, Window, div, px,
};

use crate::theme::{AppTheme, tokens};

const TOOLTIP_DELAY: Duration = Duration::from_millis(300);

pub type ClickHandler = Rc<dyn Fn(&ClickEvent, &mut Window, &mut App)>;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct VisualState {
    pub hovered: bool,
    pub selected: bool,
    pub focused: bool,
    pub disabled: bool,
    pub loading: bool,
    pub error: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ControlSize {
    Xs,
    Sm,
    Md,
    Lg,
    Xl,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct ComponentStyle {
    pub bg: Hsla,
    pub fg: Hsla,
    pub border: Hsla,
    pub border_width: f32,
    pub height: f32,
    pub radius: f32,
    pub font_size: f32,
    pub padding_x: f32,
    pub opacity: f32,
}

/// Chuyển tiếp như CSS `<ms> ease` của Mantine. `App::reduce_motion` do `transition` tự xử lý.
fn ease(theme: &AppTheme, ms: u64) -> Transition {
    let ms = if theme.reduced_motion { 0 } else { ms };
    Transition::new(Duration::from_millis(ms)).ease(cubic_bezier(0.25, 0.1, 0.25, 1.0))
}

/// Pha màu trong sRGB như trình duyệt; pha theo Hsla sẽ đi vòng qua các sắc màu khác.
fn mix(from: Hsla, to: Hsla, t: f32) -> Hsla {
    let (a, b) = (Rgba::from(from), Rgba::from(to));
    let lerp = |a: f32, b: f32| a + (b - a) * t;
    Hsla::from(Rgba {
        r: lerp(a.r, b.r),
        g: lerp(a.g, b.g),
        b: lerp(a.b, b.b),
        a: lerp(a.a, b.a),
    })
}

/// Handle focus giữ qua các khung hình và viền 2 px ngoài khi focus bằng phím.
/// Phần tử cha phải `relative` và không cắt phần tràn.
fn focus_ring(
    id: &ElementId,
    radius: f32,
    window: &mut Window,
    cx: &mut App,
) -> (FocusHandle, Option<Div>) {
    let handle = window
        .use_keyed_state(id.clone(), cx, |_, cx| cx.focus_handle().tab_stop(true))
        .read(cx)
        .clone();
    let visible = handle.is_focused(window) && window.last_input_was_keyboard();
    let ring = visible.then(|| {
        let color = tokens::palette(cx.global::<AppTheme>().mode).focus;
        div()
            .absolute()
            .top(px(-2.0))
            .left(px(-2.0))
            .right(px(-2.0))
            .bottom(px(-2.0))
            .rounded(px(radius + 2.0))
            .border_2()
            .border_color(color)
    });
    (handle, ring)
}

/// Gắn focus, con trỏ và cú bấm cho phần tử không bị khoá.
fn clickable(
    element: Stateful<Div>,
    focus: &FocusHandle,
    on_click: Option<ClickHandler>,
) -> Stateful<Div> {
    element
        .track_focus(focus)
        .cursor_pointer()
        .when_some(on_click, |this, on_click| {
            this.on_click(move |event, window, cx| on_click(event, window, cx))
        })
}

#[cfg(test)]
#[path = "../../tests/unit/gc.rs"]
mod tests;
