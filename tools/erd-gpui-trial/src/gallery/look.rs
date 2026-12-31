//! Lối duy nhất gallery đổi theme hay kiểu kính.

use gpui_kit::base::{ReduceMotionPreference, set_reduce_motion_preference};
use gpui_kit::component::Theme;
use gpui_kit::{App, transparent_black};

use crate::theme::{AppTheme, GlassMode, glass, set_app_theme};

pub fn set_look(theme: AppTheme, mode: GlassMode, cx: &mut App) {
    // Gallery chỉ theo công tắc của mình, không theo "Animation effects" của Windows.
    let motion = if theme.reduced_motion {
        ReduceMotionPreference::Reduce
    } else {
        ReduceMotionPreference::Allow
    };
    set_reduce_motion_preference(motion, cx);
    cx.set_global(mode);
    set_app_theme(theme, cx);
    if mode == GlassMode::Off {
        return;
    }
    // Sau `set_app_theme` vì hàm đó đặt lại màu; nhờ vậy về `Off` không phải khôi phục.
    Theme::update(cx, |t| {
        // `Root` của kit không được che nền của gallery.
        t.colors.background = transparent_black();
        t.colors.popover = glass::popover(theme.mode);
    });
}
