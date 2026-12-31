//! Vẽ một mặt kính bằng một `canvas`, và state rê, nhấn của mặt kính bấm được.

use gpui_kit::base::motion::{Transition, transition};
use gpui_kit::{
    App, BorderStyle, Bounds, BoxShadow, ContentMask, Corners, Div, ElementId, Entity, Hsla,
    InteractiveElement, IntoElement, MouseButton, ParentElement, Pixels, Stateful,
    StatefulInteractiveElement, Styled, Window, canvas, linear_color_stop, linear_gradient, point,
    px, quad, size, transparent_black,
};

use crate::theme::glass::{self, GlassStyle};
use crate::theme::tokens;

/// Phủ kín phần tử cha: cha phải `relative` và đặt nó làm con đầu tiên.
pub fn layer(style: GlassStyle, radius: Corners<Pixels>) -> impl IntoElement + Styled {
    canvas(
        |_, _, _| (),
        move |bounds, (), window, _| {
            let radius = radius.clamp_radii_for_quad_size(bounds.size);
            paint_body(bounds, radius, style, window);
            if style.glow.a > 0.0 {
                paint_glow(bounds, radius, style.glow, window);
            }
            if style.ring.a > 0.0 {
                paint_ring(bounds, radius, style.ring, window);
            }
            if style.lit.a > 0.0 {
                paint_lit(bounds, radius, style, window);
            }
        },
    )
    .absolute()
    .inset_0()
}

/// Mặt kính làm nền cho khung viền 1 px: viền thành trong suốt để giữ bố cục, lớp kính phủ ra ngoài nó.
/// Gọi trước mọi `child` khác.
pub(in crate::gc) fn framed<E: Styled + ParentElement>(
    frame: E,
    style: GlassStyle,
    radius: f32,
) -> E {
    let face = layer(style, Corners::all(px(radius))).inset(px(-1.0));
    frame
        .border_1()
        .border_color(transparent_black())
        .child(face)
}

/// Nền, viền và hai bóng trong của lớp nổi do kit vẽ (`Dialog`, `Notification`).
pub(in crate::gc) fn floating<E: Styled>(element: E, style: GlassStyle) -> E {
    let fill = linear_gradient(
        180.0,
        linear_color_stop(style.top, 0.0),
        linear_color_stop(style.bottom, 1.0),
    );
    let shade = |offset: f32, alpha: f32| {
        let color = tokens::fade(style.lit, alpha);
        BoxShadow::new(px(offset), px(offset), color).inset()
    };
    let shadows = if style.lit.a > 0.0 {
        vec![shade(1.0, 0.5), shade(-1.0, 0.4)]
    } else {
        Vec::new()
    };
    element
        .bg(fill)
        .border_1()
        .border_color(style.rim)
        .shadow(shadows)
}

fn paint_body(
    frame: Bounds<Pixels>,
    radius: Corners<Pixels>,
    style: GlassStyle,
    window: &mut Window,
) {
    let fill = if style.top == style.bottom {
        style.top.into()
    } else {
        linear_gradient(
            180.0,
            linear_color_stop(style.top, 0.0),
            linear_color_stop(style.bottom, 1.0),
        )
    };
    window.paint_quad(quad(
        frame,
        radius,
        fill,
        px(1.0),
        style.rim,
        BorderStyle::Solid,
    ));
}

fn paint_glow(frame: Bounds<Pixels>, radius: Corners<Pixels>, glow: Hsla, window: &mut Window) {
    // Thấp hơn hai góc thì dải đáy lòi ra ngoài cung bo.
    if frame.size.height < radius.max() * 2.0 {
        return;
    }
    let height = (frame.size.height * 0.38).min(px(70.0));
    let strip = Bounds::new(
        point(frame.left(), frame.bottom() - height),
        size(frame.size.width, height),
    );
    let corners = Corners {
        top_left: px(0.0),
        top_right: px(0.0),
        ..radius
    };
    let fill = linear_gradient(
        180.0,
        linear_color_stop(tokens::fade(glow, 0.0), 0.0),
        linear_color_stop(glow, 1.0),
    );
    window.paint_quad(quad(
        strip,
        corners,
        fill,
        px(0.0),
        transparent_black(),
        BorderStyle::Solid,
    ));
}

/// Viền 1 px không nền, lùi vào `inset` px.
fn outline(
    frame: Bounds<Pixels>,
    radius: Corners<Pixels>,
    inset: Pixels,
    color: Hsla,
    window: &mut Window,
) {
    window.paint_quad(quad(
        frame.dilate(-inset),
        radius.map(|r| (*r - inset).max(px(0.0))),
        transparent_black(),
        px(1.0),
        color,
        BorderStyle::Solid,
    ));
}

fn paint_ring(frame: Bounds<Pixels>, radius: Corners<Pixels>, ring: Hsla, window: &mut Window) {
    outline(frame, radius, px(1.0), ring, window);
    outline(frame, radius, px(2.0), tokens::fade(ring, 0.4), window);
}

/// Sáng nhất ở góc trên trái và dưới phải, tắt dần theo bốn cạnh.
fn paint_lit(
    frame: Bounds<Pixels>,
    radius: Corners<Pixels>,
    style: GlassStyle,
    window: &mut Window,
) {
    let short = frame.size.width.min(frame.size.height);
    let corner = radius.max().max(px(6.0)).min(short / 2.0);
    let square = size(corner, corner);
    let far = point(frame.right() - corner, frame.bottom() - corner);
    for (origin, color) in [
        (frame.origin, style.lit),
        (far, tokens::fade(style.lit, 0.8)),
    ] {
        let mask = ContentMask {
            bounds: Bounds::new(origin, square),
        };
        window.with_content_mask(Some(mask), |window| {
            outline(frame, radius, px(0.0), color, window);
        });
    }
    paint_long_edges(frame, corner, style, window);
    paint_side_edges(frame, corner, style.lit, window);
}

/// Đoạn thẳng 1 px chuyển màu; `angle` 90 là trái sang phải, 180 là trên xuống.
fn line(area: Bounds<Pixels>, angle: f32, from: Hsla, to: Hsla, window: &mut Window) {
    let fill = linear_gradient(
        angle,
        linear_color_stop(from, 0.0),
        linear_color_stop(to, 1.0),
    );
    window.paint_quad(gpui_kit::fill(area, fill));
}

/// Cạnh trên và dưới, mỗi cạnh hai đoạn nối ở 55% tính từ góc sáng.
fn paint_long_edges(frame: Bounds<Pixels>, corner: Pixels, style: GlassStyle, window: &mut Window) {
    let length = frame.size.width - corner * 2.0;
    if length <= px(0.0) {
        return;
    }
    let (near, rest) = (length * 0.55, length * 0.45);
    let span = |x: Pixels, y: Pixels, width: Pixels| Bounds::new(point(x, y), size(width, px(1.0)));
    let (start, end) = (frame.left() + corner, frame.right() - corner);

    let top = frame.top();
    let middle = tokens::fade(style.rim, 0.6);
    line(span(start, top, near), 90.0, style.lit, middle, window);
    let clear = tokens::fade(middle, 0.0);
    line(span(start + near, top, rest), 90.0, middle, clear, window);

    let bottom = frame.bottom() - px(1.0);
    let middle = tokens::fade(style.rim, 0.4);
    let lit = tokens::fade(style.lit, 0.8);
    line(span(end - near, bottom, near), 90.0, middle, lit, window);
    let clear = tokens::fade(middle, 0.0);
    line(span(start, bottom, rest), 90.0, clear, middle, window);
}

fn paint_side_edges(frame: Bounds<Pixels>, corner: Pixels, lit: Hsla, window: &mut Window) {
    let length = frame.size.height - corner * 2.0;
    if length <= px(0.0) {
        return;
    }
    let span = |x: Pixels| Bounds::new(point(x, frame.top() + corner), size(px(1.0), length));
    let clear = tokens::fade(lit, 0.0);
    line(span(frame.left()), 180.0, lit, clear, window);
    let right = span(frame.right() - px(1.0));
    line(right, 180.0, clear, tokens::fade(lit, 0.8), window);
}

/// Chuột và phím của một mặt kính.
#[derive(Default, Clone, Copy, PartialEq)]
pub(in crate::gc) struct Press {
    hovered: bool,
    mouse: bool,
    key: bool,
}

/// Sửa state, chỉ vẽ lại khi có thay đổi.
fn set(press: &Entity<Press>, cx: &mut App, edit: impl FnOnce(&mut Press)) {
    press.update(cx, |press, cx| {
        let old = *press;
        edit(press);
        if *press != old {
            cx.notify();
        }
    });
}

/// Mặt kính bấm được: ba mức màu và state rê, nhấn.
pub(in crate::gc) struct Pane {
    pub(in crate::gc) steps: [GlassStyle; 3],
    pub(in crate::gc) press: Entity<Press>,
    /// Khoá hay đang tải thì đứng yên.
    pub(in crate::gc) enabled: bool,
}

impl Pane {
    pub(in crate::gc) fn new(
        id: &ElementId,
        steps: [GlassStyle; 3],
        window: &mut Window,
        cx: &mut App,
    ) -> Self {
        let key = (id.clone(), "glass");
        Self {
            steps,
            press: window.use_keyed_state(key, cx, |_, _| Press::default()),
            enabled: true,
        }
    }

    /// Màu đang vẽ, chuyển dần khi rê và nhấn.
    pub(in crate::gc) fn style(
        &self,
        id: &ElementId,
        focused: bool,
        window: &mut Window,
        cx: &mut App,
    ) -> GlassStyle {
        // Mất focus trước khi nhả phím thì không có sự kiện nhả.
        if !focused {
            set(&self.press, cx, |press| press.key = false);
        }
        let hovered = self.press.read(cx).hovered;
        let target = glass::tint_target(hovered, self.pressed(cx), self.enabled);
        let key = (id.clone(), "tint");
        let t = transition(key, target, Transition::new(glass::TINT), window, cx);
        glass::at(&self.steps, t)
    }

    pub(in crate::gc) fn pressed(&self, cx: &App) -> bool {
        let press = self.press.read(cx);
        press.mouse || press.key
    }

    /// Gắn sự kiện chuột, phím đổi state. Sự kiện nhả gắn cả khi khoá để không kẹt ở trạng thái nhấn.
    pub(in crate::gc) fn watch(&self, element: Stateful<Div>) -> Stateful<Div> {
        let [down, up, out, hover, key_down, key_up] = std::array::from_fn(|_| self.press.clone());
        element
            .on_mouse_down(MouseButton::Left, move |_, _, cx| {
                set(&down, cx, |press| press.mouse = true);
            })
            .on_mouse_up(MouseButton::Left, move |_, _, cx| {
                set(&up, cx, |press| press.mouse = false);
            })
            .on_mouse_up_out(MouseButton::Left, move |_, _, cx| {
                set(&out, cx, |press| press.mouse = false);
            })
            .on_hover(move |&hovered, _, cx| set(&hover, cx, |press| press.hovered = hovered))
            .on_key_down(move |event, _, cx| {
                let stroke = &event.keystroke;
                if matches!(stroke.key.as_str(), "enter" | "space") && !stroke.modifiers.modified()
                {
                    set(&key_down, cx, |press| press.key = true);
                }
            })
            .on_key_up(move |_, _, cx| set(&key_up, cx, |press| press.key = false))
    }
}
