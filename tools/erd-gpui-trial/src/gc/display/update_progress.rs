use gpui_kit::component::progress::Progress;
use gpui_kit::component::{Sizable, Size};
use gpui_kit::{
    App, ElementId, IntoElement, ParentElement, RenderOnce, SharedString, Styled, Window, div, px,
    transparent_black,
};

use crate::gc::display::truncated_text::TruncatedText;
use crate::gc::{ComponentStyle, VisualState};
use crate::theme::{AppTheme, even_px, rem, tokens};

#[derive(Debug, Clone, PartialEq)]
pub struct ProgressView {
    /// `None` khi chưa biết tổng.
    pub percent: Option<f32>,
    pub animated: bool,
}

pub fn progress_view(written: u64, total: u64) -> ProgressView {
    // `u128` để `written * 100` không tràn.
    let percent =
        (total > 0).then(|| (u128::from(written) * 100 / u128::from(total)).min(100) as f32);
    ProgressView {
        percent,
        animated: percent.is_none(),
    }
}

/// `height`, `bg` là của thanh; `fg`, `font_size` là của chữ bên dưới.
pub fn style(_: VisualState, theme: &AppTheme) -> ComponentStyle {
    let p = tokens::palette(theme.mode);
    ComponentStyle {
        bg: p.fill,
        fg: p.ink,
        border: transparent_black(),
        border_width: 0.0,
        height: even_px(rem(theme.size, 0.3125)),
        radius: tokens::radii(theme.size).pill,
        font_size: tokens::font_sizes(theme.size).xs,
        padding_x: 0.0,
        opacity: 1.0,
    }
}

/// Thanh tiến độ tải bản cập nhật; `text` là dòng chữ đã dịch.
#[derive(IntoElement)]
pub struct UpdateProgress {
    id: ElementId,
    view: ProgressView,
    text: SharedString,
}

impl UpdateProgress {
    pub fn new(
        id: impl Into<ElementId>,
        view: ProgressView,
        text: impl Into<SharedString>,
    ) -> Self {
        Self {
            id: id.into(),
            view,
            text: text.into(),
        }
    }
}

impl RenderOnce for UpdateProgress {
    fn render(self, _: &mut Window, cx: &mut App) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let style = style(VisualState::default(), &theme);
        // Kit không biết công tắc của app: gallery nối công tắc vào kit, ERD để kit theo hệ điều hành.
        let animated = self.view.animated && !theme.reduced_motion;
        let bar = Progress::new(self.id.clone())
            .value(self.view.percent.unwrap_or(100.0))
            .loading(animated)
            .with_size(Size::Size(px(style.height)));
        div()
            .flex()
            .flex_col()
            .gap(px(rem(theme.size, 0.25)))
            .w_full()
            .child(bar)
            .child(
                div()
                    .text_size(px(style.font_size))
                    .text_color(style.fg)
                    .child(TruncatedText::new((self.id, "text"), self.text)),
            )
    }
}
