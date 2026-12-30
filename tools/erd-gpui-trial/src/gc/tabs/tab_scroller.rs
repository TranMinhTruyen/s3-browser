//! Vị trí cuộn ngang của hàng tab, chép `TabScroller.tsx`.

/// Sai số dưới một pixel khi so vị trí cuộn.
const EPS: f32 = 1.0;
const STOP_DISTANCE: f32 = 0.5;
/// Con lăn: quãng còn lại giảm 1/e sau mỗi `WHEEL_TAU` ms.
const WHEEL_TAU: f32 = 90.0;
const CLICK_MS: f32 = 300.0;

pub fn scroll_step(current: f32, target: f32, dt_ms: f32, tau_ms: f32) -> f32 {
    if dt_ms <= 0.0 {
        return current;
    }
    current + (target - current) * (1.0 - (-dt_ms / tau_ms).exp())
}

pub fn overflows(content: f32, view: f32) -> bool {
    content - view > EPS
}

/// Vị trí dừng thay cho `left` để tab đang chọn đủ chân cong.
pub fn keep_foot(left: f32, tab_left: f32, content: f32, view: f32, inset: f32) -> f32 {
    let gap = tab_left - left.min(content - view);
    if gap >= 0.0 && gap <= 2.0 * inset {
        tab_left - 2.0 * inset - 1.0
    } else {
        left
    }
}

/// Hàng tab rộng bằng nhau trong khung nhìn `view`; vị trí cuộn tính từ mép trái tab đầu.
#[derive(Debug, Clone, Copy)]
pub(super) struct Strip {
    pub count: usize,
    pub step: f32,
    pub width: f32,
    pub view: f32,
    pub foot: f32,
    pub selected: Option<usize>,
}

impl Strip {
    pub fn content(&self) -> f32 {
        (self.count as f32 * self.step - (self.step - self.width)).max(0.0)
    }

    pub fn max(&self) -> f32 {
        (self.content() - self.view).max(0.0)
    }

    pub fn clamp(&self, pos: f32) -> f32 {
        pos.clamp(0.0, self.max())
    }

    pub fn keep(&self, left: f32) -> f32 {
        let Some(selected) = self.selected else {
            return left;
        };
        let pad = 2.0 * self.foot;
        keep_foot(
            left,
            self.foot + selected as f32 * self.step,
            self.content() + pad,
            self.view + pad,
            self.foot,
        )
    }

    /// Cuộn ít nhất để tab `index` hiện trọn.
    pub fn reveal(&self, pos: f32, index: usize) -> f32 {
        let left = index as f32 * self.step;
        let lowest = left + self.width - self.view;
        self.clamp(pos.max(lowest).min(left - 2.0))
    }

    pub fn at_start(&self, heading: f32) -> bool {
        heading <= EPS
    }

    pub fn at_end(&self, heading: f32) -> bool {
        heading >= self.keep(self.max()) - EPS
    }

    pub fn more(&self, heading: f32) -> bool {
        heading < self.max() - EPS
    }

    /// Đích khi bấm mũi tên phải: tab đầu tiên chưa hiện trọn thành tab đầu.
    pub fn next(&self, current: f32) -> Option<f32> {
        let edge = current + self.view;
        let index = (0..self.count).find(|&i| i as f32 * self.step + self.width > edge + EPS)?;
        let left = index as f32 * self.step;
        let target = self.keep(left);
        // Lùi cho đủ chân mà không tiến được thì đi qua hẳn tab đó.
        if target != left && target <= current + EPS {
            Some(left + self.width)
        } else {
            Some(target)
        }
    }

    pub fn previous(&self, current: f32) -> f32 {
        let target = current - self.view;
        let mut index = (0..self.count).find(|&i| i as f32 * self.step >= target - EPS);
        if index.is_some_and(|i| i as f32 * self.step >= current - EPS) {
            index = index.and_then(|i| i.checked_sub(1));
        }
        self.keep(index.map_or(0.0, |i| i as f32 * self.step))
    }
}

/// Chuyển động cuộn đang chạy.
#[derive(Debug, Clone, Copy)]
pub(super) enum Scroll {
    Wheel {
        target: f32,
    },
    Click {
        from: f32,
        target: f32,
        elapsed: f32,
        ease_in: bool,
    },
}

impl Scroll {
    pub fn target(&self) -> f32 {
        match *self {
            Self::Wheel { target } | Self::Click { target, .. } => target,
        }
    }

    /// Vị trí mới và còn chạy tiếp hay không.
    pub fn advance(&mut self, pos: f32, dt_ms: f32) -> (f32, bool) {
        let next = match self {
            Self::Wheel { target } => scroll_step(pos, *target, dt_ms, WHEEL_TAU),
            Self::Click {
                from,
                target,
                elapsed,
                ease_in,
            } => {
                *elapsed += dt_ms;
                let t = (*elapsed / CLICK_MS).min(1.0);
                let eased = if *ease_in {
                    (1.0 - (std::f32::consts::PI * t).cos()) / 2.0
                } else {
                    (std::f32::consts::FRAC_PI_2 * t).sin()
                };
                *from + (*target - *from) * eased
            }
        };
        if (self.target() - next).abs() < STOP_DISTANCE {
            (self.target(), false)
        } else {
            (next, true)
        }
    }
}
