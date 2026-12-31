use std::rc::Rc;

use gpui_kit::base::motion::{spring, transition};
use gpui_kit::prelude::FluentBuilder;
use gpui_kit::{
    App, Bounds, Corners, Div, ElementId, Entity, FontWeight, InteractiveElement, IntoElement,
    ParentElement, Pixels, RenderOnce, SharedString, Styled, Window, canvas, div, px,
    transparent_black,
};

use crate::gc::display::truncated_text::TruncatedText;
use crate::gc::glass::layer;
use crate::gc::inputs::glassy;
use crate::gc::{ClickHandler, ComponentStyle, VisualState, clickable, ease, focus_ring, mix};
use crate::theme::glass::{self, SLIDE_DAMPING, Surface};
use crate::theme::{AppTheme, even_px, rem, tokens};

/// Nền trượt và màu chữ, như `SegmentedControl` của Mantine.
const SLIDE_MS: u64 = 200;

/// Vị trí đo được của các đoạn, để một nền chọn trượt giữa chúng.
#[derive(Default)]
struct Slots {
    origin: f32,
    /// (mép trái so với khung, rộng)
    items: Vec<(f32, f32)>,
}

/// Phủ kín phần tử cha để lấy khung của nó; `write` trả `true` thì vẽ thêm một khung hình.
fn probe(
    slots: Entity<Slots>,
    write: impl FnOnce(&mut Slots, Bounds<Pixels>) -> bool + 'static,
) -> impl IntoElement {
    canvas(
        move |bounds, window, cx| {
            if slots.update(cx, |slots, _| write(slots, bounds)) {
                window.request_animation_frame();
            }
        },
        |_, _, _, _| {},
    )
    .absolute()
    .top_0()
    .left_0()
    .size_full()
}

/// Style của một đoạn; `state.selected` là đoạn đang chọn.
pub fn style(state: VisualState, theme: &AppTheme) -> ComponentStyle {
    let p = tokens::palette(theme.mode);
    let (bg, fg) = match (state.disabled, state.selected, state.hovered) {
        (true, true, _) => (p.hairline, p.line),
        (true, false, _) => (transparent_black(), p.line),
        (false, true, _) => (p.accent_fill, p.on_dark),
        (false, false, true) => (tokens::fade(p.ink, 0.08), p.ink),
        (false, false, false) => (transparent_black(), p.ink),
    };
    ComponentStyle {
        bg,
        fg,
        border: transparent_black(),
        border_width: 0.0,
        height: even_px(rem(theme.size, 1.75)),
        radius: tokens::radii(theme.size).md,
        font_size: tokens::font_sizes(theme.size).sm,
        padding_x: rem(theme.size, 0.625),
        opacity: 1.0,
    }
}

type SelectHandler = Rc<dyn Fn(usize, &mut Window, &mut App)>;

#[derive(IntoElement)]
pub struct SegmentedControl {
    id: ElementId,
    options: Vec<SharedString>,
    selected: usize,
    disabled: bool,
    on_change: Option<SelectHandler>,
}

impl SegmentedControl {
    pub fn new(id: impl Into<ElementId>, options: Vec<SharedString>, selected: usize) -> Self {
        Self {
            id: id.into(),
            options,
            selected,
            disabled: false,
            on_change: None,
        }
    }

    pub fn disabled(mut self, disabled: bool) -> Self {
        self.disabled = disabled;
        self
    }

    pub fn on_change(mut self, on_change: impl Fn(usize, &mut Window, &mut App) + 'static) -> Self {
        self.on_change = Some(Rc::new(on_change));
        self
    }

    /// Nền chọn trượt tới `slot` (mép trái, rộng).
    fn indicator(&self, slot: (f32, f32), window: &mut Window, cx: &mut App) -> Div {
        let theme = *cx.global::<AppTheme>();
        let on = style(
            VisualState {
                selected: true,
                disabled: self.disabled,
                ..VisualState::default()
            },
            &theme,
        );
        let glassy = glassy(self.disabled, cx);
        let mut slide = |name: &'static str, target: f32| {
            let key = (self.id.clone(), name);
            if glassy {
                let motion = glass::glide(SLIDE_DAMPING, theme.reduced_motion);
                spring(key, target, motion, window, cx)
            } else {
                transition(key, target, ease(&theme, SLIDE_MS), window, cx)
            }
        };
        let (left, width) = (slide("left", slot.0), slide("width", slot.1));
        let bar = div()
            .absolute()
            .top(px(2.0))
            .left(px(left))
            .w(px(width))
            .h(px(on.height))
            .rounded(px(on.radius));
        if glassy {
            bar.child(layer(glass::filled(on.bg), Corners::all(px(on.radius))))
        } else {
            bar.bg(on.bg)
        }
    }

    /// `sliding`: nền chọn đã do lớp trượt vẽ.
    fn segment(
        &self,
        index: usize,
        slots: &Entity<Slots>,
        sliding: bool,
        window: &mut Window,
        cx: &mut App,
    ) -> impl IntoElement + use<> {
        let theme = *cx.global::<AppTheme>();
        let state = VisualState {
            selected: index == self.selected,
            disabled: self.disabled,
            ..VisualState::default()
        };
        let base = style(state, &theme);
        let styled = |selected, hovered| {
            style(
                VisualState {
                    selected,
                    hovered,
                    ..state
                },
                &theme,
            )
        };
        let hover = styled(false, true);
        let id = ElementId::from((self.id.clone(), index.to_string()));
        let t = transition(
            (id.clone(), "on"),
            if state.selected { 1.0_f32 } else { 0.0 },
            ease(&theme, SLIDE_MS),
            window,
            cx,
        );
        let fg = mix(styled(false, false).fg, styled(true, false).fg, t);
        let slots = slots.clone();
        let measure = probe(slots, move |slots, bounds| {
            let slot = (
                f32::from(bounds.origin.x) - slots.origin,
                f32::from(bounds.size.width),
            );
            if slots.items.len() <= index {
                slots.items.resize(index + 1, (0.0, 0.0));
            }
            std::mem::replace(&mut slots.items[index], slot) != slot
        });
        let (focus, ring) = focus_ring(&id, base.radius, window, cx);
        let on_click = self.on_change.clone().map(|on_change| -> ClickHandler {
            Rc::new(move |_, window, cx| on_change(index, window, cx))
        });
        div()
            .id(id)
            .relative()
            .flex()
            .items_center()
            .justify_center()
            .min_w_0()
            .h(px(base.height))
            .px(px(base.padding_x))
            .rounded(px(base.radius))
            .text_color(fg)
            .when(!(sliding && state.selected), |this| this.bg(base.bg))
            // Hover của đoạn đang chọn sẽ che nền đang trượt tới.
            .when(!state.selected, |this| this.hover(move |s| s.bg(hover.bg)))
            .child(measure)
            .child(TruncatedText::new("label", self.options[index].clone()))
            .children(ring)
            .when(!self.disabled, |this| clickable(this, &focus, on_click))
    }
}

impl RenderOnce for SegmentedControl {
    fn render(self, window: &mut Window, cx: &mut App) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let track = style(VisualState::default(), &theme);
        let slots = window.use_keyed_state((self.id.clone(), "slots"), cx, |_, _| Slots::default());
        let selected = slots.read(cx).items.get(self.selected).copied();
        let indicator = selected.map(|slot| self.indicator(slot, window, cx));
        let segments: Vec<_> = (0..self.options.len())
            .map(|index| self.segment(index, &slots, indicator.is_some(), window, cx))
            .collect();
        let origin = probe(slots, |slots, bounds| {
            slots.origin = bounds.origin.x.into();
            false
        });
        div()
            .relative()
            .flex()
            .items_center()
            .max_w_full()
            .min_w_0()
            .p(px(2.0))
            .gap(px(2.0))
            .rounded(px(track.radius))
            .map(|this| {
                if !glassy(self.disabled, cx) {
                    return this.bg(tokens::palette(theme.mode).fill);
                }
                let face = glass::surface(Surface::Control, theme.mode);
                this.child(layer(face, Corners::all(px(track.radius))))
            })
            .text_size(px(track.font_size))
            .font_weight(FontWeight::SEMIBOLD)
            .child(origin)
            .children(indicator)
            .children(segments)
    }
}
