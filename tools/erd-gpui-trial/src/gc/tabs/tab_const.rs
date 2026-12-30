use crate::theme::{AppTheme, even_px, rem, tokens};

pub const TAB_WIDTH_REM: f32 = 12.5;

/// Kích thước dải tab theo cỡ giao diện (px).
#[derive(Debug, Clone, Copy)]
pub struct Metrics {
    pub width: f32,
    pub height: f32,
    pub gap: f32,
    pub radius: f32,
    /// Cỡ ô chân cong của tab đang chọn.
    pub foot: f32,
}

impl Metrics {
    pub fn of(theme: &AppTheme) -> Self {
        let gap = rem(theme.size, 0.25).round();
        let radius = tokens::radii(theme.size).md;
        Self {
            width: rem(theme.size, TAB_WIDTH_REM).round(),
            height: even_px(rem(theme.size, 2.125)),
            gap,
            radius,
            foot: (radius + gap + 1.0).round(),
        }
    }

    /// Khoảng từ mép trái tab này tới tab sau.
    pub fn step(&self) -> f32 {
        self.width + self.gap
    }

    /// Phần tab đang chọn thò xuống dưới hộp: khe cộng viền trên của nội dung.
    pub fn join(&self) -> f32 {
        self.gap + 1.0
    }
}
