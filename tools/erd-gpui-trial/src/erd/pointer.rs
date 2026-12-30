//! Chuột trái trên canvas: kéo nền thì di chuyển, kéo hay click vật thể thì như mode chọn.

use gpui_kit::CursorStyle;
use jellyflow_gpui_kit::jellyflow::{CanvasPart, ToolMode};

use super::Point;

/// Mode của canvas khi không nhấn chuột.
pub const IDLE_MODE: ToolMode = ToolMode::Hand;
/// Bằng ngưỡng bắt đầu kéo của engine.
pub const CLICK_SLOP: f32 = 5.0;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Press {
    pub mode: ToolMode,
    /// Nhấn trên nền: nếu là click thì bỏ chọn.
    pub background: bool,
}

/// `part` là `None` khi khung hình chưa vẽ lại.
pub fn press(part: Option<CanvasPart>, shift: bool) -> Press {
    let (mode, background) = match part {
        // `Custom`: Shift+kéo nền không làm gì, như React.
        Some(CanvasPart::Canvas) if shift => (ToolMode::Custom, true),
        Some(CanvasPart::Canvas) => (ToolMode::Hand, true),
        Some(CanvasPart::MiniMap) | None => (ToolMode::Hand, false),
        Some(_) => (ToolMode::Select, false),
    };
    Press { mode, background }
}

/// Con trỏ thay cho con trỏ `kit` của canvas, `None` thì giữ nguyên. `gpui` trên Windows vẽ
/// bàn tay mở và nắm thành mũi tên.
pub fn hand_cursor(part: Option<CanvasPart>, kit: CursorStyle) -> Option<CursorStyle> {
    let movable = matches!(part, Some(CanvasPart::Canvas | CanvasPart::Node(_)));
    let grabs = matches!(kit, CursorStyle::OpenHand | CursorStyle::ClosedHand);
    (movable && grabs).then_some(CursorStyle::PointingHand)
}

pub fn is_click(down: Point, up: Point) -> bool {
    (up.x - down.x).hypot(up.y - down.y) <= CLICK_SLOP
}
