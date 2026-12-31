//! Dải tab cùng nội dung phía dưới, chép `TabFrame.tsx`.

use std::rc::Rc;

use gpui_kit::component::IconName;
use gpui_kit::component::tooltip::Tooltip;
use gpui_kit::prelude::FluentBuilder;
use gpui_kit::{
    AnyElement, App, Corners, CursorStyle, DispatchPhase, Div, ElementId, Entity, FocusHandle,
    InteractiveElement, IntoElement, KeyDownEvent, MouseButton, MouseDownEvent, MouseMoveEvent,
    MouseUpEvent, ParentElement, Pixels, RenderOnce, ScrollEvent, SharedString, Stateful,
    StatefulInteractiveElement, Styled, Window, canvas, div, px, transparent_black,
};

use super::fixed_tab::fixed_gap;
use super::sortable_tab::{TabAction, TabPlace, focus_outline, has_left_foot, key_action, tab_box};
use super::tab_const::Metrics;
use super::tab_drag_preview::tab_drag_preview;
use super::tab_scroller::{Strip, overflows};
use super::tab_state::{Drag, TabState};
use crate::gc::buttons::ButtonVariant;
use crate::gc::buttons::action_icon::ActionIcon;
use crate::gc::display::truncated_text::TruncatedText;
use crate::gc::glass::layer;
use crate::gc::{ControlSize, TOOLTIP_DELAY, focus_ring};
use crate::theme::glass::{self, GlassStyle, Surface};
use crate::theme::{AppTheme, tokens};

#[derive(Clone)]
pub struct TabItem {
    pub id: SharedString,
    pub label: SharedString,
}

/// Chữ tooltip của các nút trên dải.
#[derive(Clone, Default)]
pub struct TabLabels {
    pub add: SharedString,
    pub close: SharedString,
    pub scroll_left: SharedString,
    pub scroll_right: SharedString,
    /// Gợi ý trên tab khi kéo được (có từ hai tab).
    pub drag: SharedString,
}

type IdHandler = Rc<dyn Fn(&SharedString, &mut Window, &mut App)>;
type AddHandler = Rc<dyn Fn(&mut Window, &mut App)>;
type MoveHandler = Rc<dyn Fn(usize, usize, &mut Window, &mut App)>;

#[derive(Clone, Default)]
struct Handlers {
    select: Option<IdHandler>,
    add: Option<AddHandler>,
    close: Option<IdHandler>,
    reorder: Option<MoveHandler>,
}

/// Thứ mọi phần của dải cùng cần trong một khung hình.
struct Ctx {
    frame: ElementId,
    theme: AppTheme,
    metrics: Metrics,
    strip: Strip,
    state: Entity<TabState>,
    /// Chỗ đứng của các tab trong hàng cuộn.
    place: TabPlace,
    /// Tab đang kéo: ô gốc chỉ giữ chỗ.
    hidden: Option<usize>,
    labels: TabLabels,
    handlers: Handlers,
}

#[derive(IntoElement)]
pub struct TabFrame {
    id: ElementId,
    tabs: Vec<TabItem>,
    active: SharedString,
    labels: TabLabels,
    leading: Option<AnyElement>,
    content: Option<AnyElement>,
    handlers: Handlers,
}

impl TabFrame {
    /// `active` không có trong `tabs` nghĩa là tab ở `leading` đang chọn.
    pub fn new(
        id: impl Into<ElementId>,
        tabs: Vec<TabItem>,
        active: impl Into<SharedString>,
        labels: TabLabels,
    ) -> Self {
        Self {
            id: id.into(),
            tabs,
            active: active.into(),
            labels,
            leading: None,
            content: None,
            handlers: Handlers::default(),
        }
    }

    pub fn leading(mut self, leading: impl IntoElement) -> Self {
        self.leading = Some(leading.into_any_element());
        self
    }

    pub fn content(mut self, content: impl IntoElement) -> Self {
        self.content = Some(content.into_any_element());
        self
    }

    pub fn on_select(
        mut self,
        run: impl Fn(&SharedString, &mut Window, &mut App) + 'static,
    ) -> Self {
        self.handlers.select = Some(Rc::new(run));
        self
    }

    pub fn on_add(mut self, run: impl Fn(&mut Window, &mut App) + 'static) -> Self {
        self.handlers.add = Some(Rc::new(run));
        self
    }

    /// Có `on_close` thì tab có nút đóng.
    pub fn on_close(
        mut self,
        run: impl Fn(&SharedString, &mut Window, &mut App) + 'static,
    ) -> Self {
        self.handlers.close = Some(Rc::new(run));
        self
    }

    /// (chỗ cũ, chỗ mới): bên gọi gỡ tab ở chỗ cũ rồi chèn vào chỗ mới.
    pub fn on_move(mut self, run: impl Fn(usize, usize, &mut Window, &mut App) + 'static) -> Self {
        self.handlers.reorder = Some(Rc::new(run));
        self
    }
}

/// Khung cuộn vừa đủ hàng tab; tràn thì nhường chỗ cho hai mũi tên.
fn view_width(content: f32, avail: f32, button_step: f32) -> f32 {
    if avail <= 0.0 || !overflows(content, avail - button_step) {
        content
    } else {
        (avail - 3.0 * button_step).max(0.0)
    }
}

impl RenderOnce for TabFrame {
    fn render(self, window: &mut Window, cx: &mut App) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let metrics = Metrics::of(&theme);
        let state = window.use_keyed_state(self.id.clone(), cx, |_, _| TabState::default());
        let ids: Vec<SharedString> = self.tabs.iter().map(|tab| tab.id.clone()).collect();
        let focus = focus_handles(&self.id, &ids, window, cx);
        let avail = state.read(cx).avail;
        let selected = ids.iter().position(|id| *id == self.active);
        let strip = frame_strip(metrics, ids.len(), selected, avail);
        let focused = focus.iter().position(|(_, visible)| *visible);
        let animating = state.update(cx, |state, _| {
            state.track(&ids, focused);
            state.frame(&strip, &ids, &self.active, theme.reduced_motion)
        });
        if animating {
            window.request_animation_frame();
        }
        let after_fixed = self.leading.is_some();
        let square = corner_is_square(state.read(cx), &strip, &ids, after_fixed);
        let hidden = state
            .read(cx)
            .drag
            .as_ref()
            .filter(|drag| drag.started)
            .map(|drag| drag.active);
        let ctx = Ctx {
            frame: self.id,
            theme,
            metrics,
            strip,
            state,
            place: TabPlace::Row { after_fixed },
            hidden,
            labels: self.labels,
            handlers: self.handlers,
        };
        let strip_row = strip_row(&ctx, &self.tabs, focus, self.leading, cx);
        let mut radius = Corners::all(px(metrics.radius));
        if square {
            radius.top_left = px(0.0);
        }
        let glassy = glass::active(cx).is_some();
        div()
            .flex()
            .flex_col_reverse()
            .size_full()
            .min_w_0()
            .child(content_box(&theme, radius, glassy, self.content))
            .child(strip_row)
    }
}

/// Focus của từng tab, kèm cờ đang hiện viền (focus do bàn phím).
fn focus_handles(
    frame: &ElementId,
    ids: &[SharedString],
    window: &mut Window,
    cx: &mut App,
) -> Vec<(FocusHandle, bool)> {
    ids.iter()
        .map(|id| {
            let (handle, ring) = focus_ring(&tab_id(frame, id), 0.0, window, cx);
            (handle, ring.is_some())
        })
        .collect()
}

fn frame_strip(metrics: Metrics, count: usize, selected: Option<usize>, avail: f32) -> Strip {
    let mut strip = Strip {
        count,
        step: metrics.step(),
        width: metrics.width,
        view: 0.0,
        foot: metrics.foot,
        selected,
    };
    strip.view = view_width(strip.content(), avail, metrics.height + metrics.gap);
    strip
}

fn tab_id(frame: &ElementId, id: &SharedString) -> ElementId {
    ElementId::from((frame.clone(), id.clone()))
}

/// Góc trên trái của nội dung vuông khi cạnh trái tab đang chọn nối thẳng xuống.
fn corner_is_square(state: &TabState, strip: &Strip, ids: &[SharedString], leading: bool) -> bool {
    let Some(selected) = strip.selected else {
        return leading;
    };
    let left = match state.drag.as_ref().filter(|drag| drag.started) {
        Some(drag) => drag.left,
        None => state
            .shown
            .get(&ids[selected])
            .map_or(0.0, |x| x - state.pos),
    };
    !leading && left < strip.foot && left + strip.width > 0.0
}

fn content_box(
    theme: &AppTheme,
    radius: Corners<Pixels>,
    glassy: bool,
    content: Option<AnyElement>,
) -> Div {
    let p = tokens::palette(theme.mode);
    let frame = div().flex_1().min_h_0().border_1();
    let frame = if glassy {
        // Không `lit`: tránh vạch sáng cắt ngang dưới tab đang chọn.
        let style = GlassStyle {
            lit: transparent_black(),
            ..glass::surface(Surface::Panel, theme.mode)
        };
        // Viền trong suốt giữ bố cục, lớp kính phủ ra ngoài nó.
        frame
            .relative()
            .border_color(transparent_black())
            .child(layer(style, radius).inset(px(-1.0)))
    } else {
        frame
            .border_color(p.hairline)
            .bg(p.surface)
            .rounded_tl(radius.top_left)
            .rounded_tr(radius.top_right)
            .rounded_bl(radius.bottom_left)
            .rounded_br(radius.bottom_right)
    };
    frame.children(content)
}

fn strip_row(
    ctx: &Ctx,
    tabs: &[TabItem],
    focus: Vec<(FocusHandle, bool)>,
    leading: Option<AnyElement>,
    cx: &App,
) -> Div {
    let Metrics { height, gap, .. } = ctx.metrics;
    let region = region(ctx, tabs, focus, cx);
    let overflow = overflows(ctx.strip.content(), ctx.strip.view);
    let slot = |button: ActionIcon| div().flex_none().ml(px(gap)).child(button);
    let rest = div()
        .relative()
        .flex_1()
        .min_w_0()
        .flex()
        .items_start()
        .h(px(height + ctx.metrics.join()))
        .child(measure(ctx.state.clone()))
        .child(region)
        .when(overflow, |this| {
            let [left, right] = arrows(ctx, cx);
            this.child(slot(left)).child(slot(right))
        })
        .when_some(ctx.handlers.add.clone(), |this, add| {
            this.child(slot(add_button(ctx, add)))
        });
    div()
        .flex()
        .flex_none()
        .items_start()
        .h(px(height + gap))
        .when_some(leading, |this, leading| {
            this.child(div().flex_none().mr(px(fixed_gap(gap))).child(leading))
        })
        .child(rest)
}

/// Đo chỗ còn lại cho khung cuộn cùng các nút, dùng từ khung hình sau.
fn measure(state: Entity<TabState>) -> impl IntoElement {
    canvas(
        move |bounds, window, cx| {
            let (width, left) = (f32::from(bounds.size.width), f32::from(bounds.left()));
            let old = state.read(cx);
            if (old.avail - width).abs() > 0.5 || (old.origin - left).abs() > 0.5 {
                let state = state.clone();
                // Đang vẽ thì `notify` không sinh khung hình mới.
                window.on_next_frame(move |_, cx| {
                    state.update(cx, |state, cx| {
                        (state.avail, state.origin) = (width, left);
                        cx.notify();
                    });
                });
            }
        },
        |_, _, _, _| {},
    )
    .absolute()
    .top_0()
    .left_0()
    .size_full()
}

fn add_button(ctx: &Ctx, add: AddHandler) -> ActionIcon {
    ActionIcon::new(
        (ctx.frame.clone(), "add"),
        IconName::Plus,
        ctx.labels.add.clone(),
        ButtonVariant::Filled,
    )
    .icon_rem(1.5)
    .on_click(move |_, window, cx| add(window, cx))
}

fn arrows(ctx: &Ctx, cx: &App) -> [ActionIcon; 2] {
    let heading = ctx.state.read(cx).heading();
    let strip = ctx.strip;
    let reduced_motion = ctx.theme.reduced_motion;
    let arrow = |key: &'static str, icon, label, disabled, forward: bool| {
        let state = ctx.state.clone();
        ActionIcon::new((ctx.frame.clone(), key), icon, label, ButtonVariant::Gray)
            .icon_rem(1.5)
            .disabled(disabled)
            .on_click(move |_, _, cx| {
                state.update(cx, |state, cx| {
                    let current = state.heading();
                    let target = if forward {
                        strip.next(current)
                    } else {
                        Some(strip.previous(current))
                    };
                    if let Some(target) = target {
                        state.scroll_to(&strip, target, reduced_motion);
                        cx.notify();
                    }
                });
            })
    };
    [
        arrow(
            "scroll-left",
            IconName::ChevronLeft,
            ctx.labels.scroll_left.clone(),
            strip.at_start(heading),
            false,
        ),
        arrow(
            "scroll-right",
            IconName::ChevronRight,
            ctx.labels.scroll_right.clone(),
            strip.at_end(heading),
            true,
        ),
    ]
}

/// Khung cuộn: cắt tab ở hai mép, chừa chân cong ở đầu chưa cuộn và cuối đã hết tab.
fn region(ctx: &Ctx, tabs: &[TabItem], focus: Vec<(FocusHandle, bool)>, cx: &App) -> Stateful<Div> {
    let state = ctx.state.read(cx);
    let (strip, foot) = (ctx.strip, ctx.metrics.foot);
    let clip_left = if state.pos <= 0.5 { foot } else { 0.0 };
    let clip_right = if strip.more(state.heading()) {
        0.0
    } else {
        foot
    };
    let row = tab_row(ctx, tabs, focus, state).left(px(clip_left));
    let clip = div()
        .absolute()
        .top_0()
        .bottom_0()
        .left(px(-clip_left))
        .right(px(-clip_right))
        .overflow_hidden()
        .child(row);
    div()
        .id((ctx.frame.clone(), "viewport"))
        .relative()
        .flex_none()
        .w(px(strip.view))
        .h_full()
        .child(drag_listeners(ctx))
        .child(clip)
        .on_scroll(wheel_handler(ctx))
}

fn tab_row(ctx: &Ctx, tabs: &[TabItem], focus: Vec<(FocusHandle, bool)>, state: &TabState) -> Div {
    let mut row = div().absolute().top_0();
    for ((index, item), (handle, ring)) in tabs.iter().enumerate().zip(focus) {
        let tab = tab(ctx, index, item, state)
            .track_focus(&handle)
            .when(ring, |this| this.child(focus_outline(&ctx.theme)));
        row = row.child(tab);
    }
    if let Some(drag) = state.drag.as_ref().filter(|drag| drag.started)
        && let Some(item) = tabs.get(drag.active)
    {
        let left_foot = has_left_foot(ctx.place, drag.left, state.pos, ctx.metrics.foot);
        let preview = tab_drag_preview(item.label.clone(), drag.left, left_foot, &ctx.theme);
        row = row.child(preview);
    }
    row
}

/// Lăn dọc cuộn ngang dải; cuộn ngang (touchpad) đi thẳng theo chiều của nó.
fn wheel_handler(ctx: &Ctx) -> impl Fn(&ScrollEvent, &mut Window, &mut App) + 'static {
    let (state, strip) = (ctx.state.clone(), ctx.strip);
    let reduced_motion = ctx.theme.reduced_motion;
    move |event, window, cx| {
        if !overflows(strip.content(), strip.view) {
            return;
        }
        let delta = event.delta.pixel_delta(window.line_height());
        let (x, y) = (f32::from(delta.x), f32::from(delta.y));
        let by = if x.abs() >= 1.0 { -x } else { -y };
        state.update(cx, |state, cx| {
            state.wheel(&strip, by, reduced_motion);
            cx.notify();
        });
        cx.stop_propagation();
    }
}

fn tab(ctx: &Ctx, index: usize, item: &TabItem, state: &TabState) -> Stateful<Div> {
    let Ctx { metrics, strip, .. } = ctx;
    let id = tab_id(&ctx.frame, &item.id);
    let selected = strip.selected == Some(index);
    let x = state.shown.get(&item.id).map_or(0.0, |x| x - state.pos);
    let left_foot = has_left_foot(ctx.place, x, state.pos, metrics.foot);
    let sortable = strip.count > 1;
    let hidden = ctx.hidden == Some(index);
    let (item_id, select) = (item.id.clone(), ctx.handlers.select.clone());
    let mut tab = tab_box(id.clone(), selected, left_foot, &ctx.theme)
        .absolute()
        .top_0()
        .left(px(x))
        .w(px(metrics.width))
        .when(hidden, |this| this.opacity(0.0))
        .cursor(if sortable {
            CursorStyle::OpenHand
        } else {
            CursorStyle::PointingHand
        })
        .child(
            div()
                .relative()
                .flex_1()
                .min_w_0()
                .child(TruncatedText::new(
                    (id.clone(), "label"),
                    item.label.clone(),
                )),
        )
        .when_some(select, |this, select| {
            this.on_click(move |_, window, cx| select(&item_id, window, cx))
        })
        .on_key_down(key_handler(ctx, index));
    if sortable {
        let hint = ctx.labels.drag.clone();
        tab = tab
            .on_mouse_down(MouseButton::Left, press_handler(ctx, index, &item.id, x))
            .tooltip(move |window, cx| Tooltip::new(hint.clone()).build(window, cx))
            .tooltip_show_delay(TOOLTIP_DELAY);
    }
    match ctx.handlers.close.clone() {
        Some(run) => {
            let label = ctx.labels.close.clone();
            tab.child(close_button(id, item.id.clone(), label, run))
        }
        None => tab,
    }
}

fn press_handler(
    ctx: &Ctx,
    index: usize,
    id: &SharedString,
    left: f32,
) -> impl Fn(&MouseDownEvent, &mut Window, &mut App) + 'static {
    let (state, id) = (ctx.state.clone(), id.clone());
    move |event, _, cx| {
        let press_x = f32::from(event.position.x);
        state.update(cx, |state, cx| {
            state.drag = Some(Drag::new(id.clone(), index, press_x, left));
            cx.notify();
        });
    }
}

/// Escape huỷ lượt kéo (tab đang giữ có focus), Ctrl+Shift+mũi tên đổi chỗ. Space, Enter đã thành `on_click`.
fn key_handler(ctx: &Ctx, index: usize) -> impl Fn(&KeyDownEvent, &mut Window, &mut App) + 'static {
    let state = ctx.state.clone();
    let reorder = ctx.handlers.reorder.clone();
    let count = ctx.strip.count;
    move |event, window, cx| {
        let key = &event.keystroke;
        if key.key == "escape" && state.read(cx).drag.is_some() {
            state.update(cx, |state, cx| {
                state.release(true);
                cx.notify();
            });
            cx.stop_propagation();
            return;
        }
        let to = match key_action(&key.key, key.modifiers.control, key.modifiers.shift) {
            Some(TabAction::MoveLeft) => index.checked_sub(1),
            Some(TabAction::MoveRight) => Some(index + 1).filter(|to| *to < count),
            _ => None,
        };
        let (Some(to), Some(reorder)) = (to, reorder.as_ref()) else {
            return;
        };
        state.update(cx, |state, _| state.reveal = Some(to));
        reorder(index, to, window, cx);
        cx.stop_propagation();
    }
}

fn close_button(tab: ElementId, id: SharedString, label: SharedString, run: IdHandler) -> Div {
    let button = ActionIcon::new((tab, "close"), IconName::Close, label, ButtonVariant::Quiet)
        .size(ControlSize::Sm)
        .on_click(move |_, window, cx| {
            cx.stop_propagation();
            run(&id, window, cx);
        });
    div()
        .flex_none()
        .on_mouse_down(MouseButton::Left, |_, _, cx| cx.stop_propagation())
        .child(button)
}

/// Theo con trỏ ở cả ngoài dải trong lúc đang giữ tab.
fn drag_listeners(ctx: &Ctx) -> impl IntoElement + use<> {
    let (state, strip) = (ctx.state.clone(), ctx.strip);
    let (select, reorder) = (ctx.handlers.select.clone(), ctx.handlers.reorder.clone());
    canvas(
        |_, _, _| {},
        move |_, _, window, cx| {
            let Some(drag) = state.read(cx).drag.as_ref() else {
                return;
            };
            if drag.started {
                window.set_window_cursor_style(CursorStyle::ClosedHand);
            }
            follow_pointer(&state, strip, select, window);
            drop_on_release(&state, reorder, window);
        },
    )
    .absolute()
    .size_0()
}

fn follow_pointer(
    state: &Entity<TabState>,
    strip: Strip,
    select: Option<IdHandler>,
    window: &mut Window,
) {
    let state = state.clone();
    window.on_mouse_event(move |event: &MouseMoveEvent, phase, window, cx| {
        if phase != DispatchPhase::Bubble {
            return;
        }
        // Mất sự kiện nhả chuột (ví dụ đổi cửa sổ) thì coi như huỷ.
        if event.pressed_button != Some(MouseButton::Left) {
            state.update(cx, |state, cx| {
                state.release(true);
                cx.notify();
            });
            return;
        }
        let started = state.update(cx, |state, cx| {
            cx.notify();
            state.pointer_moved(&strip, f32::from(event.position.x))
        });
        if let (Some(id), Some(select)) = (started, select.as_ref()) {
            select(&id, window, cx);
        }
    });
}

fn drop_on_release(state: &Entity<TabState>, reorder: Option<MoveHandler>, window: &mut Window) {
    let state = state.clone();
    window.on_mouse_event(move |event: &MouseUpEvent, phase, window, cx| {
        if phase != DispatchPhase::Bubble || event.button != MouseButton::Left {
            return;
        }
        let moved = state.update(cx, |state, cx| {
            cx.notify();
            state.release(false)
        });
        if let (Some((from, to)), Some(reorder)) = (moved, reorder.as_ref()) {
            reorder(from, to, window, cx);
        }
    });
}
