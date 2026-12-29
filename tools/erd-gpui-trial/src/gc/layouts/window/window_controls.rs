use gpui_kit::component::IconName;
use gpui_kit::{
    App, ClickEvent, IntoElement, ParentElement, RenderOnce, SharedString, Styled, Window,
    WindowControlArea, div, px,
};

use crate::gc::buttons::ButtonVariant;
use crate::gc::buttons::action_icon::ActionIcon;
use crate::theme::{AppTheme, rem};

/// Chữ tooltip của nút cửa sổ, bên gọi đưa vào.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WindowLabels {
    pub minimize: SharedString,
    pub maximize: SharedString,
    pub restore: SharedString,
    pub close: SharedString,
}

#[derive(IntoElement)]
pub struct WindowControls {
    labels: WindowLabels,
}

impl WindowControls {
    pub fn new(labels: WindowLabels) -> Self {
        Self { labels }
    }
}

impl RenderOnce for WindowControls {
    fn render(self, window: &mut Window, cx: &mut App) -> impl IntoElement {
        let size = cx.global::<AppTheme>().size;
        let (zoom_icon, zoom_label) = if window.is_maximized() {
            (IconName::WindowRestore, self.labels.restore)
        } else {
            (IconName::WindowMaximize, self.labels.maximize)
        };
        let minimize = ActionIcon::new(
            "window-minimize",
            IconName::WindowMinimize,
            self.labels.minimize,
            ButtonVariant::Nav,
        );
        let zoom = ActionIcon::new("window-zoom", zoom_icon, zoom_label, ButtonVariant::Nav)
            .icon_rem(0.875);
        let close = ActionIcon::new(
            "window-close",
            IconName::WindowClose,
            self.labels.close,
            ButtonVariant::NavClose,
        );
        div()
            .flex()
            .flex_none()
            .items_center()
            .gap(px(rem(size, 0.5)))
            .child(window_button(minimize, WindowControlArea::Min, |window| {
                window.minimize_window()
            }))
            .child(window_button(zoom, WindowControlArea::Max, |window| {
                window.zoom_window()
            }))
            .child(window_button(close, WindowControlArea::Close, |window| {
                window.remove_window()
            }))
    }
}

/// Cú bấm chuột đã do Windows xử lý; chỉ làm thêm khi bấm bằng phím, không thì chạy hai lần.
fn window_button(button: ActionIcon, area: WindowControlArea, act: fn(&mut Window)) -> ActionIcon {
    button.window_area(area).on_click(move |event, window, _| {
        if matches!(event, ClickEvent::Keyboard(_)) {
            act(window);
        }
    })
}
