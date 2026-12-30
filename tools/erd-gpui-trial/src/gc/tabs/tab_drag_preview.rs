use gpui_kit::{Div, ParentElement, SharedString, Styled, div, px};

use super::sortable_tab::tab_box;
use super::tab_const::Metrics;
use crate::theme::AppTheme;

/// Ảnh tab đang kéo: dáng tab đang chọn, đặt tại `x` trong khung cuộn.
pub(super) fn tab_drag_preview(label: SharedString, x: f32, theme: &AppTheme) -> Div {
    let metrics = Metrics::of(theme);
    // Chạm đầu dải thì bỏ chân trái, mép ngoài thẳng như tab đầu.
    let tab = tab_box("drag-preview", true, x >= metrics.foot, theme)
        .w(px(metrics.width))
        .child(div().relative().flex_1().min_w_0().truncate().child(label));
    div().absolute().top_0().left(px(x)).child(tab)
}
