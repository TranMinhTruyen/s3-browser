//! Khung một tab, dùng chung cho tab kéo được, tab cố định và ảnh tab đang kéo.

use gpui_kit::{
    Bounds, Div, ElementId, InteractiveElement, ParentElement, PathBuilder, Pixels, Point,
    Stateful, Styled, canvas, div, point, px, transparent_black,
};

use super::tab_const::Metrics;
use crate::gc::{ComponentStyle, VisualState};
use crate::theme::glass::{self, Surface};
use crate::theme::{AppTheme, rem, tokens};

pub fn style(state: VisualState, theme: &AppTheme) -> ComponentStyle {
    let p = tokens::palette(theme.mode);
    let (bg, fg) = if state.selected {
        (p.surface, p.accent)
    } else if state.hovered {
        (tokens::mix(p.ink, p.fill, 0.08), p.ink)
    } else {
        (p.fill, p.ink)
    };
    let metrics = Metrics::of(theme);
    ComponentStyle {
        bg,
        fg,
        border: p.hairline,
        border_width: 1.0,
        height: metrics.height,
        radius: metrics.radius,
        font_size: tokens::font_sizes(theme.size).sm,
        padding_x: rem(theme.size, 0.5),
        opacity: 1.0,
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TabAction {
    Select,
    MoveLeft,
    MoveRight,
}

pub fn key_action(key: &str, ctrl: bool, shift: bool) -> Option<TabAction> {
    match key {
        "space" | "enter" => Some(TabAction::Select),
        "left" if ctrl && shift => Some(TabAction::MoveLeft),
        "right" if ctrl && shift => Some(TabAction::MoveRight),
        _ => None,
    }
}

/// Chỗ đứng của một tab, quyết định chân cong bên trái.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TabPlace {
    Fixed,
    Row { after_fixed: bool },
}

/// Không có chân trái thì cạnh tab đi thẳng xuống khung. `x` là mép trái tab trong khung cuộn.
pub fn has_left_foot(place: TabPlace, x: f32, pos: f32, foot: f32) -> bool {
    match place {
        TabPlace::Fixed => false,
        // Chưa cuộn thì tab đầu còn cách mép khung một tab cố định.
        TabPlace::Row { after_fixed } => after_fixed && pos <= 0.5 || x >= foot,
    }
}

/// Hộp tab; tab đang chọn vẽ nền và viền bằng đường cong liền với nội dung bên dưới.
pub(super) fn tab_box(
    id: impl Into<ElementId>,
    selected: bool,
    left_foot: bool,
    theme: &AppTheme,
) -> Stateful<Div> {
    if selected {
        return selected_box(id, left_foot, theme, false);
    }
    let own = style(VisualState::default(), theme);
    let hover = style(
        VisualState {
            hovered: true,
            ..VisualState::default()
        },
        theme,
    );
    base_box(id, own)
        .bg(own.bg)
        .border_color(own.border)
        .hover(move |s| s.bg(hover.bg))
}

/// `floating`: tab đang kéo nằm trên các tab khác nên nền phải đục.
pub(super) fn selected_box(
    id: impl Into<ElementId>,
    left_foot: bool,
    theme: &AppTheme,
    floating: bool,
) -> Stateful<Div> {
    let state = VisualState {
        selected: true,
        ..VisualState::default()
    };
    let own = style(state, theme);
    base_box(id, own)
        .border_color(transparent_black())
        .child(shape(*theme, own, left_foot, floating))
}

fn base_box(id: impl Into<ElementId>, own: ComponentStyle) -> Stateful<Div> {
    div()
        .id(id)
        .relative()
        .flex()
        .items_center()
        .h(px(own.height))
        .px(px(own.padding_x))
        .border_1()
        .rounded(px(own.radius))
        .text_size(px(own.font_size))
        .text_color(own.fg)
}

/// Viền focus nằm trong tab vì khung cuộn cắt viền vẽ ra ngoài.
pub(super) fn focus_outline(theme: &AppTheme) -> Div {
    div()
        .absolute()
        .top_0()
        .left_0()
        .right_0()
        .bottom_0()
        .rounded(px(Metrics::of(theme).radius))
        .border_2()
        .border_color(tokens::palette(theme.mode).focus)
}

fn shape(
    theme: AppTheme,
    own: ComponentStyle,
    left_foot: bool,
    floating: bool,
) -> impl gpui_kit::IntoElement {
    let metrics = Metrics::of(&theme);
    canvas(
        |_, _, _| {},
        move |bounds, _, window, cx| {
            // Kính: cùng màu đỉnh của khung nội dung để hai phần liền nhau.
            let bg = match glass::active(cx) {
                None => own.bg,
                Some(_) => {
                    let top = glass::surface(Surface::Panel, theme.mode).top;
                    if floating {
                        glass::over(top, own.bg)
                    } else {
                        top
                    }
                }
            };
            let mut fill = PathBuilder::fill();
            let (start, end) = outline(&mut fill, bounds, metrics, left_foot);
            fill.line_to(point(end, bounds.bottom()));
            fill.line_to(point(start, bounds.bottom()));
            fill.close();
            let mut stroke = PathBuilder::stroke(px(1.0));
            outline(&mut stroke, bounds, metrics, left_foot);
            for (path, color) in [(fill, bg), (stroke, own.border)] {
                if let Ok(path) = path.build() {
                    window.paint_path(path, color);
                }
            }
        },
    )
    .absolute()
    .top(px(-1.0))
    .left(px(-1.0))
    .right(px(-1.0))
    .h(px(metrics.height + metrics.join()))
}

/// Đường từ chân trái, qua đỉnh, tới chân phải; trả hoành độ hai đầu.
fn outline(
    path: &mut PathBuilder,
    bounds: Bounds<Pixels>,
    metrics: Metrics,
    left_foot: bool,
) -> (Pixels, Pixels) {
    // Hệ số Bezier bậc ba xấp xỉ một phần tư đường tròn.
    const K: f32 = 0.552;
    let (x0, x1) = (bounds.left() + px(0.5), bounds.right() - px(0.5));
    let (y0, y1) = (bounds.top() + px(0.5), bounds.bottom() - px(0.5));
    let (r, f) = (px(metrics.radius), px(metrics.foot - 1.0));
    let (cr, cf) = (r * (1.0 - K), f * (1.0 - K));
    let at = |x: Pixels, y: Pixels| -> Point<Pixels> { point(x, y) };
    let start = if left_foot {
        path.move_to(at(x0 - f, y1));
        path.cubic_bezier_to(at(x0, y1 - f), at(x0 - cf, y1), at(x0, y1 - cf));
        x0 - f
    } else {
        path.move_to(at(x0, bounds.bottom()));
        x0
    };
    path.line_to(at(x0, y0 + r));
    path.cubic_bezier_to(at(x0 + r, y0), at(x0, y0 + cr), at(x0 + cr, y0));
    path.line_to(at(x1 - r, y0));
    path.cubic_bezier_to(at(x1, y0 + r), at(x1 - cr, y0), at(x1, y0 + cr));
    path.line_to(at(x1, y1 - f));
    path.cubic_bezier_to(at(x1 + f, y1), at(x1, y1 - cf), at(x1 + cf, y1));
    (start, x1 + f)
}
