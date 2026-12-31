pub mod confirm_modal;
pub mod date_time_picker_modal;
pub mod export_profile_modal;
pub mod header;
pub mod import_password_modal;

use gpui_kit::component::dialog::Dialog;
use gpui_kit::{App, Div, ParentElement, Styled, div, px};

use crate::gc::glass::floating;
use crate::theme::glass::{self, Surface};
use crate::theme::{AppTheme, rem, tokens};

/// Khung chung: giữa màn hình, đầu, thân, chân tự chia nên bỏ lề và nút đóng của kit.
fn frame(dialog: Dialog, width_rem: f32, theme: &AppTheme, cx: &App) -> Dialog {
    let dialog = dialog
        .p_0()
        .gap_0()
        .close_button(false)
        .shadow(Vec::new())
        .centered()
        .w(px(rem(theme.size, width_rem)));
    match glass::active(cx) {
        Some(_) => floating(dialog, glass::surface(Surface::Floating, theme.mode)),
        None => dialog,
    }
}

fn divider(theme: &AppTheme) -> Div {
    div()
        .w_full()
        .h(px(1.0))
        .bg(tokens::palette(theme.mode).hairline)
}

/// Dải nút cuối modal: huỷ bên trái, nút chính bên phải.
fn footer(theme: &AppTheme) -> Div {
    div()
        .flex()
        .justify_between()
        .w_full()
        .p(px(rem(theme.size, 0.5)))
}

/// Thân có khung viền của các modal nhập liệu.
fn paper(theme: &AppTheme, content: Div) -> Div {
    div().w_full().p(px(rem(theme.size, 0.5))).child(
        content
            .flex()
            .flex_col()
            .gap(px(rem(theme.size, 0.5)))
            .p(px(rem(theme.size, 0.5)))
            .rounded(px(tokens::radii(theme.size).md))
            .border_1()
            .border_color(tokens::palette(theme.mode).hairline),
    )
}
