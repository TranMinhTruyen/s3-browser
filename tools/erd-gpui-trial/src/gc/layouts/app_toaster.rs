//! Cấu hình toast như `AppToaster` bên React: trên giữa, màu theo loại, có nút đóng.

use std::time::Duration;

use gpui_kit::component::notification::{Notification, NotificationType};
use gpui_kit::component::{Theme, WindowExt};
use gpui_kit::{Anchor, App, IntoElement, ParentElement, SharedString, Styled, Window, div, px};

use crate::gc::glass::floating;
use crate::theme::glass;
use crate::theme::{AppTheme, rem, tokens};

const DURATION: Duration = Duration::from_millis(5000);

pub fn show_toast(
    kind: NotificationType,
    message: impl Into<SharedString>,
    window: &mut Window,
    cx: &mut App,
) {
    let theme = *cx.global::<AppTheme>();
    let p = tokens::palette(theme.mode);
    let color = match kind {
        NotificationType::Info => p.info,
        NotificationType::Success => p.green,
        NotificationType::Warning => p.warning_icon,
        NotificationType::Error => p.danger,
    };
    let width = px(rem(theme.size, 22.25));
    Theme::update(cx, |t| t.notification.width = width);
    let message: SharedString = message.into();
    // `content` thay `message`: kit ép `text_sm` theo rem của cửa sổ cho `message`.
    let note = Notification::new()
        .content(move |_, _, _| div().child(message.clone()).into_any_element())
        .with_type(kind)
        .placement(Anchor::TopCenter)
        .timeout(Some(DURATION))
        .p(px(rem(theme.size, 1.0)))
        .rounded(px(tokens::radii(theme.size).md))
        .border_1()
        .border_color(tokens::mix(color, p.surface, 0.2))
        .bg(tokens::mix(color, p.surface, 0.08))
        .text_color(color)
        .text_size(px(tokens::font_sizes(theme.size).sm))
        .shadow_none();
    let note = match glass::active(cx) {
        Some(_) => floating(note, glass::toast(color, theme.mode)),
        None => note,
    };
    window.push_notification(note, cx);
}
