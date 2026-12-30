use std::rc::Rc;

use gpui_kit::component::{Icon, Sizable};
use gpui_kit::{
    App, FontWeight, Hsla, IntoElement, ParentElement, RenderOnce, SharedString, Styled, Window,
    div, px, relative,
};

use crate::gc::buttons::close_button::CloseButton;
use crate::gc::display::truncated_text::TruncatedText;
use crate::theme::{AppTheme, rem, tokens};

type CloseHandler = Rc<dyn Fn(&mut Window, &mut App)>;

/// Thanh đầu modal: icon và tiêu đề ở giữa, nút đóng bên phải.
#[derive(IntoElement)]
pub struct ModalHeader {
    title: SharedString,
    icon: Option<(Icon, Hsla)>,
    close: Option<(SharedString, CloseHandler)>,
    close_disabled: bool,
}

impl ModalHeader {
    pub fn new(title: impl Into<SharedString>) -> Self {
        Self {
            title: title.into(),
            icon: None,
            close: None,
            close_disabled: false,
        }
    }

    pub fn icon(mut self, icon: impl Into<Icon>, color: Hsla) -> Self {
        self.icon = Some((icon.into(), color));
        self
    }

    /// Không gọi thì không có nút đóng, cột của nó vẫn giữ. `label` là tooltip.
    pub fn close(
        mut self,
        label: impl Into<SharedString>,
        on_close: impl Fn(&mut Window, &mut App) + 'static,
    ) -> Self {
        self.close = Some((label.into(), Rc::new(on_close)));
        self
    }

    pub fn close_disabled(mut self, disabled: bool) -> Self {
        self.close_disabled = disabled;
        self
    }
}

impl RenderOnce for ModalHeader {
    fn render(self, _: &mut Window, cx: &mut App) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        // Hai cột bên bằng nhau để tiêu đề nằm đúng giữa.
        let side = || div().flex().flex_1().min_w(px(rem(theme.size, 2.25)));
        let icon = self
            .icon
            .map(|(icon, color)| icon.with_size(px(rem(theme.size, 1.25))).text_color(color));
        let close = self.close.map(|(label, on_close)| {
            CloseButton::new("modal-close", label)
                .disabled(self.close_disabled)
                .on_click(move |_, window, cx| on_close(window, cx))
        });
        div()
            .flex()
            .items_center()
            .gap(px(rem(theme.size, 0.5)))
            .w_full()
            .min_h(px(rem(theme.size, 2.75)))
            .px(px(rem(theme.size, 0.5)))
            .py(px(rem(theme.size, 0.375)))
            .child(side())
            .child(
                div()
                    .flex()
                    .items_center()
                    .gap(px(rem(theme.size, 0.5)))
                    .min_w_0()
                    .text_size(px(tokens::font_sizes(theme.size).md))
                    .font_weight(FontWeight::SEMIBOLD)
                    .line_height(relative(1.24))
                    .children(icon)
                    .child(TruncatedText::new("modal-title", self.title)),
            )
            .child(side().justify_end().children(close))
    }
}
