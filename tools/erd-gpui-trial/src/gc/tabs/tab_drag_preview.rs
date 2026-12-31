use gpui_kit::{Div, ParentElement, SharedString, Styled, div, px};

use super::sortable_tab::selected_box;
use super::tab_const::Metrics;
use crate::theme::AppTheme;

/// Ảnh tab đang kéo: dáng tab đang chọn, đặt tại `x` trong khung cuộn.
pub(super) fn tab_drag_preview(
    label: SharedString,
    x: f32,
    left_foot: bool,
    theme: &AppTheme,
) -> Div {
    let metrics = Metrics::of(theme);
    let tab = selected_box("drag-preview", left_foot, theme, true)
        .w(px(metrics.width))
        .child(div().relative().flex_1().min_w_0().truncate().child(label));
    div().absolute().top_0().left(px(x)).child(tab)
}
