use std::rc::Rc;

use gpui_kit::component::IconName;
use gpui_kit::{
    App, InteractiveElement, IntoElement, MouseButton, ParentElement, SharedString, Window, div,
};

use crate::gc::ControlSize;
use crate::gc::buttons::ButtonVariant;
use crate::gc::buttons::action_icon::ActionIcon;

pub type ClearHandler = Rc<dyn Fn(&mut Window, &mut App)>;

/// Nút xoá lựa chọn nằm trong ô chọn: bấm vào không mở danh sách, không lấy focus.
pub fn clear_button(label: SharedString, on_clear: ClearHandler) -> impl IntoElement {
    let button = ActionIcon::new("clear", IconName::Close, label, ButtonVariant::Quiet)
        .size(ControlSize::Sm)
        .icon_rem(0.875)
        .on_click(move |_, window, cx| {
            cx.stop_propagation();
            on_clear(window, cx);
        });
    div()
        .on_mouse_down(MouseButton::Left, |_, window, cx| {
            window.prevent_default();
            cx.stop_propagation();
        })
        .child(button)
}
