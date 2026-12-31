use std::cell::Cell;
use std::rc::Rc;

use gpui_kit::prelude::FluentBuilder;
use gpui_kit::{
    App, AppContext, Bounds, Corners, Div, DragMoveEvent, ElementId, Empty, FocusHandle,
    InteractiveElement, IntoElement, KeyDownEvent, MouseButton, MouseDownEvent, ParentElement,
    Pixels, RenderOnce, SharedString, Stateful, StatefulInteractiveElement, Styled, Window, canvas,
    div, px, relative,
};

use crate::gc::display::truncated_text::TruncatedText;
use crate::gc::glass::layer;
use crate::gc::inputs::glassy;
use crate::gc::{ComponentStyle, VisualState, focus_ring};
use crate::theme::glass::{self, Surface};
use crate::theme::{AppTheme, even_px, rem, tokens};

/// Bề rộng chỗ của nhãn một mốc, tính bằng rem.
const MARK_WIDTH: f32 = 4.0;

/// Style của núm và nhãn; `bg` là rãnh chưa tô.
pub fn style(state: VisualState, theme: &AppTheme) -> ComponentStyle {
    let p = tokens::palette(theme.mode);
    let (fg, border) = if state.disabled {
        (p.line, p.line)
    } else {
        (p.ink, p.accent_fill)
    };
    ComponentStyle {
        bg: p.hairline,
        fg,
        border,
        border_width: 1.0,
        height: even_px(rem(theme.size, 1.25)),
        radius: tokens::radii(theme.size).pill,
        font_size: tokens::font_sizes(theme.size).sm,
        padding_x: 0.0,
        opacity: 1.0,
    }
}

/// Giá trị trong khoảng, làm tròn theo bước tính từ `min`.
pub fn snap(value: f64, min: f64, max: f64, step: f64) -> f64 {
    let value = value.min(max).max(min);
    if step <= 0.0 {
        return value;
    }
    (min + ((value - min) / step).round() * step)
        .min(max)
        .max(min)
}

fn fraction(value: f64, min: f64, max: f64) -> f32 {
    if max > min {
        ((value - min) / (max - min)).clamp(0.0, 1.0) as f32
    } else {
        0.0
    }
}

type ValueHandler = Rc<dyn Fn(f64, &mut Window, &mut App)>;

#[derive(Clone, Copy)]
struct Range {
    min: f64,
    max: f64,
    step: f64,
}

impl Range {
    fn at(&self, x: Pixels, bounds: Bounds<Pixels>) -> f64 {
        let width = f32::from(bounds.size.width).max(1.0);
        let t = f64::from(f32::from(x - bounds.origin.x) / width);
        snap(
            self.min + t * (self.max - self.min),
            self.min,
            self.max,
            self.step,
        )
    }

    fn key(&self, key: &str, value: f64) -> Option<f64> {
        let next = match key {
            "left" | "down" => value - self.step,
            "right" | "up" => value + self.step,
            "home" => self.min,
            "end" => self.max,
            _ => return None,
        };
        Some(snap(next, self.min, self.max, self.step))
    }
}

/// Đang kéo núm của thanh trượt nào.
struct DragSlider(ElementId);

#[derive(IntoElement)]
pub struct SliderInput {
    id: ElementId,
    label: SharedString,
    value: f64,
    range: Range,
    marks: Vec<(f64, SharedString)>,
    disabled: bool,
    on_change: Option<ValueHandler>,
}

impl SliderInput {
    pub fn new(id: impl Into<ElementId>, label: impl Into<SharedString>, value: f64) -> Self {
        Self {
            id: id.into(),
            label: label.into(),
            value,
            range: Range {
                min: 0.0,
                max: 100.0,
                step: 1.0,
            },
            marks: Vec::new(),
            disabled: false,
            on_change: None,
        }
    }

    pub fn range(mut self, min: f64, max: f64, step: f64) -> Self {
        self.range = Range { min, max, step };
        self
    }

    pub fn marks(mut self, marks: Vec<(f64, SharedString)>) -> Self {
        self.marks = marks;
        self
    }

    pub fn disabled(mut self, disabled: bool) -> Self {
        self.disabled = disabled;
        self
    }

    pub fn on_change(mut self, on_change: impl Fn(f64, &mut Window, &mut App) + 'static) -> Self {
        self.on_change = Some(Rc::new(on_change));
        self
    }

    fn rail(&self, style: ComponentStyle, theme: &AppTheme, cx: &App) -> impl IntoElement + use<> {
        let thickness = rem(theme.size, 0.5);
        let filled = fraction(self.value, self.range.min, self.range.max);
        let rail = div()
            .absolute()
            .top(px((style.height - thickness) / 2.0))
            .left_0()
            .w_full()
            .h(px(thickness))
            .rounded(px(style.radius));
        let bar = div().h_full().w(relative(filled)).rounded(px(style.radius));
        if !glassy(self.disabled, cx) {
            return rail.bg(style.bg).child(bar.bg(style.border));
        }
        let corners = Corners::all(px(style.radius));
        let base = glass::surface(Surface::Control, theme.mode);
        let on = layer(glass::filled(style.border), corners);
        rail.child(layer(base, corners)).child(bar.child(on))
    }

    fn thumb(&self, style: ComponentStyle, theme: &AppTheme) -> Div {
        let filled = fraction(self.value, self.range.min, self.range.max);
        div()
            .absolute()
            .top_0()
            .left(relative(filled))
            .ml(px(-style.height / 2.0))
            .size(px(style.height))
            .rounded(px(style.radius))
            .bg(tokens::palette(theme.mode).on_dark)
            .border_1()
            .border_color(style.border)
    }

    fn track(&self, window: &mut Window, cx: &mut App) -> impl IntoElement + use<> {
        let theme = *cx.global::<AppTheme>();
        let state = VisualState {
            disabled: self.disabled,
            ..VisualState::default()
        };
        let style = style(state, &theme);
        let bounds = window
            .use_keyed_state((self.id.clone(), "bounds"), cx, |_, _| {
                Rc::new(Cell::new(Bounds::<Pixels>::default()))
            })
            .read(cx)
            .clone();
        let (focus, ring) = focus_ring(&self.id, style.radius, window, cx);
        let record = bounds.clone();
        let probe = canvas(move |area, _, _| record.set(area), |_, _, _, _| {})
            .absolute()
            .top_0()
            .left_0()
            .size_full();
        let track = div()
            .id(self.id.clone())
            .relative()
            .w_full()
            .h(px(style.height))
            .child(probe)
            .child(self.rail(style, &theme, cx))
            .child(self.thumb(style, &theme).children(ring));
        let Some(on_change) = self.on_change.clone().filter(|_| !self.disabled) else {
            return track;
        };
        self.listen(track, on_change, &focus, bounds)
    }

    /// Gắn chuột, kéo và phím cho thanh đang bật.
    fn listen(
        &self,
        track: Stateful<Div>,
        on_change: ValueHandler,
        focus: &FocusHandle,
        bounds: Rc<Cell<Bounds<Pixels>>>,
    ) -> Stateful<Div> {
        let (range, value, id) = (self.range, self.value, self.id.clone());
        let (on_down, on_key) = (on_change.clone(), on_change.clone());
        let focus_on_down = focus.clone();
        track
            .track_focus(focus)
            .cursor_pointer()
            .on_mouse_down(
                MouseButton::Left,
                move |event: &MouseDownEvent, window, cx| {
                    window.focus(&focus_on_down, cx);
                    on_down(range.at(event.position.x, bounds.get()), window, cx);
                },
            )
            .on_drag(DragSlider(id.clone()), |_, _, _, cx| cx.new(|_| Empty))
            .on_drag_move(move |event: &DragMoveEvent<DragSlider>, window, cx| {
                if event.drag(cx).0 == id {
                    on_change(range.at(event.event.position.x, event.bounds), window, cx);
                }
            })
            .on_key_down(move |event: &KeyDownEvent, window, cx| {
                if let Some(next) = range.key(&event.keystroke.key, value) {
                    cx.stop_propagation();
                    on_key(next, window, cx);
                }
            })
    }

    fn mark_labels(&self, theme: &AppTheme) -> impl IntoElement + use<> {
        let font = tokens::font_sizes(theme.size).xs;
        let width = rem(theme.size, MARK_WIDTH);
        let muted = tokens::palette(theme.mode).muted;
        let labels = self
            .marks
            .iter()
            .enumerate()
            .map(|(index, (value, label))| {
                div()
                    .absolute()
                    .top_0()
                    .left(relative(fraction(*value, self.range.min, self.range.max)))
                    .ml(px(-width / 2.0))
                    .w(px(width))
                    .flex()
                    .justify_center()
                    .child(TruncatedText::new(("mark", index), label.clone()))
            });
        div()
            .relative()
            .w_full()
            .h(px(even_px(font * 1.5)))
            .text_size(px(font))
            .text_color(muted)
            .children(labels)
    }
}

impl RenderOnce for SliderInput {
    fn render(self, window: &mut Window, cx: &mut App) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let state = VisualState {
            disabled: self.disabled,
            ..VisualState::default()
        };
        let style = style(state, &theme);
        // Chừa chỗ cho nửa nhãn mốc ở hai đầu.
        let side = if self.marks.is_empty() {
            style.height / 2.0
        } else {
            rem(theme.size, MARK_WIDTH) / 2.0
        };
        let body = div()
            .flex()
            .flex_col()
            .gap(px(rem(theme.size, 0.25)))
            .w_full()
            .px(px(side))
            .child(self.track(window, cx))
            .when(!self.marks.is_empty(), |this| {
                this.child(self.mark_labels(&theme))
            });
        div()
            .flex()
            .flex_col()
            .gap(px(rem(theme.size, 0.25)))
            .w_full()
            .text_size(px(style.font_size))
            .text_color(style.fg)
            .child(TruncatedText::new(
                (self.id.clone(), "label"),
                self.label.clone(),
            ))
            .child(body)
    }
}
