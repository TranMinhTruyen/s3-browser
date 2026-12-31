pub mod action_icon;
pub mod button;
pub mod close_button;
pub mod loading;

use std::rc::Rc;

use gpui_kit::prelude::FluentBuilder;
use gpui_kit::{
    AnyElement, App, Corners, Div, ElementId, Hsla, InteractiveElement, IntoElement, ParentElement,
    RenderOnce, SharedString, Stateful, StatefulInteractiveElement, Styled, Task, Window, black,
    div, px, relative, transparent_black,
};

use self::loading::LoadingState;
use crate::gc::display::truncated_text::TruncatedText;
use crate::gc::glass::{Pane, layer};
use crate::gc::{ClickHandler, ComponentStyle, ControlSize, VisualState, clickable, focus_ring};
use crate::theme::glass::{self, GlassStyle, Surface};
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

/// Việc chạy sau cú bấm; nút quay vòng và khoá tới khi việc xong.
pub type AsyncHandler = Rc<dyn Fn(&mut Window, &mut App) -> Task<()>>;

enum OnClick {
    Now(ClickHandler),
    Async(AsyncHandler),
}

/// (đang chạy việc bất đồng bộ, cú bấm để gắn vào nút).
fn bind_click(
    id: &ElementId,
    on_click: Option<OnClick>,
    window: &mut Window,
    cx: &mut App,
) -> (bool, Option<ClickHandler>) {
    let run = match on_click {
        None => return (false, None),
        Some(OnClick::Now(handler)) => return (false, Some(handler)),
        Some(OnClick::Async(run)) => run,
    };
    let state = window.use_keyed_state((id.clone(), "loading"), cx, |_, _| LoadingState::new());
    let busy = state.read(cx).is_loading();
    let handler: ClickHandler = Rc::new(move |_, window, cx| {
        let started = state.update(cx, |state, cx| {
            cx.notify();
            state.start()
        });
        if !started {
            return;
        }
        let task = run(window, cx);
        let state = state.clone();
        window
            .spawn(cx, async move |cx| {
                task.await;
                cx.update(|_, cx| {
                    state.update(cx, |state, cx| {
                        state.finish();
                        cx.notify();
                    });
                })
            })
            .detach();
    });
    (busy, Some(handler))
}

/// Hàng nút của `ActionIcon.Group` và `Button.Group`.
#[derive(IntoElement, Default)]
pub struct Group {
    children: Vec<AnyElement>,
}

impl Group {
    pub fn new() -> Self {
        Self::default()
    }
}

impl ParentElement for Group {
    fn extend(&mut self, elements: impl IntoIterator<Item = AnyElement>) {
        self.children.extend(elements);
    }
}

impl RenderOnce for Group {
    fn render(self, _: &mut Window, _: &mut App) -> impl IntoElement {
        div()
            .flex()
            .items_center()
            .min_w_0()
            .gap(px(1.0))
            .children(self.children)
    }
}

/// Ô chữ không bấm được đứng trong `Group`.
#[derive(IntoElement)]
pub struct GroupSection {
    id: ElementId,
    label: SharedString,
}

impl GroupSection {
    pub fn new(id: impl Into<ElementId>, label: impl Into<SharedString>) -> Self {
        Self {
            id: id.into(),
            label: label.into(),
        }
    }
}

impl RenderOnce for GroupSection {
    fn render(self, _: &mut Window, cx: &mut App) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let p = tokens::palette(theme.mode);
        let style = button::style(
            ButtonVariant::Gray,
            ControlSize::Sm,
            false,
            VisualState::default(),
            &theme,
        );
        div()
            .flex()
            .items_center()
            .min_w_0()
            .h(px(style.height))
            .px(px(style.padding_x))
            .rounded(px(style.radius))
            .map(|this| match glass::active(cx) {
                Some(_) => {
                    let pane = glass::surface(Surface::Panel, theme.mode);
                    this.relative()
                        .child(layer(pane, Corners::all(px(style.radius))))
                }
                None => this.bg(p.fill),
            })
            .text_color(p.ink)
            .text_size(px(style.font_size))
            .child(TruncatedText::new(self.id, self.label))
    }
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

/// Ba mức thường, rê, nhấn của mặt kính; `None` thì nút vẽ như khi kính tắt. Bỏ qua
/// `state.hovered`; chữ vẫn lấy từ `colors`.
pub fn glass_steps(
    variant: ButtonVariant,
    state: VisualState,
    theme: &AppTheme,
) -> Option<[GlassStyle; 3]> {
    use ButtonVariant::*;

    let bg = |hovered| {
        let state = VisualState {
            hovered,
            ..VisualState::default()
        };
        colors(variant, state, theme).0
    };
    let base = match variant {
        Filled | Gray | Green | Red => {
            let hover = bg(true);
            let pressed = tokens::mix(black(), hover, 0.10);
            return (!state.disabled).then(|| [bg(false), hover, pressed].map(glass::filled));
        }
        Quiet => glass::surface(Surface::Control, theme.mode),
        QuietDanger => glass::thin(glass::surface(Surface::Panel, theme.mode)),
        Nav | NavClose => return None,
    };
    (!state.disabled && !state.loading).then(|| glass::tint_steps(base, bg(true)))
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
    variant: ButtonVariant,
    state: VisualState,
    on_click: Option<ClickHandler>,
}

/// Khung đã dựng kèm style lúc thường và lúc hover để vẽ nội dung.
struct Built {
    element: Stateful<Div>,
    style: ComponentStyle,
    hover: ComponentStyle,
    /// Đang nhấn; `None` khi nút không có kính.
    pressed: Option<bool>,
}

impl ButtonShell {
    fn pane(&self, window: &mut Window, cx: &mut App) -> Option<Pane> {
        glass::active(cx)?;
        let steps = glass_steps(self.variant, self.state, cx.global::<AppTheme>())?;
        Some(Pane {
            enabled: !self.state.disabled && !self.state.loading,
            ..Pane::new(&self.id, steps, window, cx)
        })
    }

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
        let glass = self.pane(window, cx);
        let face = match &glass {
            Some(pane) => {
                let focused = focus.is_focused(window);
                let pane_style = pane.style(&self.id, focused, window, cx);
                layer(pane_style, Corners::all(px(style.radius))).into_any_element()
            }
            None => background(style, hover, inset).into_any_element(),
        };
        let mut element = div()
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
            .child(face)
            .children(ring)
            .when(!self.state.disabled && !self.state.loading, |this| {
                clickable(this, &focus, self.on_click)
            });
        if let Some(pane) = &glass {
            element = pane.watch(element);
        }
        Built {
            element,
            style,
            hover,
            pressed: glass.map(|pane| pane.pressed(cx)),
        }
    }
}
