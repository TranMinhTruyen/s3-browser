use std::rc::Rc;

use gpui_kit::component::{IconName, WindowExt};
use gpui_kit::{
    App, IntoElement, ParentElement, RenderOnce, SharedString, Styled, TextAlign, Window, div, px,
};

use super::header::modal_header::ModalHeader;
use super::{divider, footer, frame};
use crate::gc::ControlSize;
use crate::gc::buttons::ButtonVariant;
use crate::gc::buttons::button::Button;
use crate::theme::{AppTheme, rem, tokens};

/// Màu (huỷ, đồng ý): việc nguy hiểm thì nút đồng ý mang màu đỏ.
pub fn button_variants(danger: bool) -> (ButtonVariant, ButtonVariant) {
    if danger {
        (ButtonVariant::Gray, ButtonVariant::Red)
    } else {
        (ButtonVariant::Red, ButtonVariant::Green)
    }
}

pub type ConfirmHandler = Rc<dyn Fn(&mut Window, &mut App)>;

#[derive(Clone, IntoElement)]
pub struct ConfirmModal {
    /// Loại `warning`; `false` là `info`.
    pub warning: bool,
    pub danger: bool,
    pub title: SharedString,
    pub message: SharedString,
    pub cancel: SharedString,
    pub ok: SharedString,
    pub close: SharedString,
    pub on_confirm: ConfirmHandler,
}

impl ConfirmModal {
    pub fn open(self, window: &mut Window, cx: &mut App) {
        window.open_dialog(cx, move |dialog, _, cx| {
            let theme = *cx.global::<AppTheme>();
            // Enter không tự đóng: chỉ nút được bấm mới quyết định.
            frame(dialog, 23.75, &theme, cx)
                .on_ok(|_, _, _| false)
                .child(self.clone())
        });
    }
}

impl RenderOnce for ConfirmModal {
    fn render(self, _: &mut Window, cx: &mut App) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let p = tokens::palette(theme.mode);
        let (icon, color) = if self.warning {
            (IconName::TriangleAlert, p.warning_icon)
        } else {
            (IconName::Info, p.info)
        };
        let (cancel_variant, ok_variant) = button_variants(self.danger);
        let cancel = Button::new("cancel", self.cancel, cancel_variant)
            .size(ControlSize::Sm)
            .pill()
            .on_click(|_, window, cx| window.close_dialog(cx));
        let on_confirm = self.on_confirm;
        let ok = Button::new("ok", self.ok, ok_variant)
            .size(ControlSize::Sm)
            .pill()
            .on_click(move |_, window, cx| {
                window.close_dialog(cx);
                on_confirm(window, cx);
            });
        div()
            .w_full()
            .child(
                ModalHeader::new(self.title)
                    .icon(icon, color)
                    .close(self.close, |window, cx| window.close_dialog(cx)),
            )
            .child(divider(&theme))
            .child(
                div()
                    .p(px(rem(theme.size, 0.5)))
                    .text_align(TextAlign::Center)
                    .child(self.message),
            )
            .child(divider(&theme))
            .child(footer(&theme).child(cancel).child(ok))
    }
}
