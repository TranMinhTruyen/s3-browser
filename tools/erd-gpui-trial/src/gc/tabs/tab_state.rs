//! Trạng thái giữ qua các khung hình của một dải tab; không phụ thuộc cửa sổ.

use std::collections::HashMap;
use std::time::Instant;

use gpui_kit::SharedString;

use super::sortable_tab_row::{autoscroll_speed, clamp_drag, drag_started, pick_slot, shifted};
use super::tab_scroller::{Scroll, Strip, scroll_step};

/// Chờ sau khi cuộn xong rồi mới chỉnh cho tab đang chọn đủ chân.
const SETTLE_MS: f32 = 150.0;
/// Tab trượt về chỗ mới xong trong khoảng 150 ms.
const SLIDE_TAU: f32 = 35.0;

pub(super) struct Drag {
    pub id: SharedString,
    pub active: usize,
    pub current: usize,
    /// Con trỏ lúc nhấn (toạ độ cửa sổ) và mép trái tab trong khung nhìn lúc đó.
    pub press_x: f32,
    pub grab_left: f32,
    /// Con trỏ (toạ độ cửa sổ) và mép trái hiện tại của tab trong khung nhìn.
    pub pointer_x: f32,
    pub left: f32,
    pub started: bool,
}

impl Drag {
    pub fn new(id: SharedString, index: usize, press_x: f32, grab_left: f32) -> Self {
        Self {
            id,
            active: index,
            current: index,
            press_x,
            grab_left,
            pointer_x: press_x,
            left: grab_left,
            started: false,
        }
    }

    fn follow(&mut self, strip: &Strip, pos: f32) {
        let left = self.grab_left + self.pointer_x - self.press_x;
        self.left = clamp_drag(left, strip.width, 0.0, strip.view);
        let x = self.left + pos;
        let rects: Vec<(f32, f32)> = (0..strip.count)
            .map(|i| i as f32 * strip.step)
            .map(|left| (left, left + strip.width))
            .collect();
        self.current = pick_slot(self.active, self.current, (x, x + strip.width), &rects);
    }
}

#[derive(Default)]
pub(super) struct TabState {
    /// Bề rộng cho khung cuộn cùng các nút, và mép trái khung cuộn trong cửa sổ.
    pub avail: f32,
    pub origin: f32,
    pub pos: f32,
    pub scroll: Option<Scroll>,
    pub drag: Option<Drag>,
    /// Tab cần cuộn tới ở khung hình sau.
    pub reveal: Option<usize>,
    pub focused: Option<SharedString>,
    /// Hoành độ đang hiện của từng tab (tính từ đầu hàng).
    pub shown: HashMap<SharedString, f32>,
    /// (số tab, tab đang chọn, bề rộng khung, bề rộng tab) của khung hình trước.
    seen: Option<(usize, SharedString, f32, f32)>,
    settle_in: Option<f32>,
    /// Khung hình trước, khi còn chuyển động.
    last_frame: Option<Instant>,
}

impl TabState {
    pub fn heading(&self) -> f32 {
        self.scroll.map_or(self.pos, |scroll| scroll.target())
    }

    pub fn wheel(&mut self, strip: &Strip, delta: f32, reduced_motion: bool) {
        let target = strip.clamp(self.heading() + delta);
        if reduced_motion {
            self.pos = target;
            self.settle_in = Some(SETTLE_MS);
        } else {
            self.scroll = Some(Scroll::Wheel { target });
            self.settle_in = None;
        }
    }

    pub fn scroll_to(&mut self, strip: &Strip, left: f32, reduced_motion: bool) {
        let target = strip.clamp(left);
        self.settle_in = None;
        if reduced_motion {
            (self.pos, self.scroll) = (target, None);
        } else {
            self.scroll = Some(Scroll::Click {
                from: self.pos,
                target,
                elapsed: 0.0,
                ease_in: self.scroll.is_none(),
            });
        }
    }

    pub fn pointer_moved(&mut self, strip: &Strip, x: f32) -> Option<SharedString> {
        let pos = self.pos;
        let drag = self.drag.as_mut()?;
        drag.pointer_x = x;
        let starting = !drag.started && drag_started(x - drag.press_x);
        drag.started |= starting;
        if drag.started {
            drag.follow(strip, pos);
        }
        starting.then(|| drag.id.clone())
    }

    /// Thả (hoặc huỷ): tab trượt từ chỗ ảnh kéo về ô của nó. Trả (chỗ cũ, chỗ mới) khi có đổi chỗ.
    pub fn release(&mut self, cancel: bool) -> Option<(usize, usize)> {
        let drag = self.drag.take()?;
        if !drag.started {
            return None;
        }
        let to = if cancel { drag.active } else { drag.current };
        self.shown.insert(drag.id, drag.left + self.pos);
        self.reveal = Some(to);
        (to != drag.active).then_some((drag.active, to))
    }

    /// Theo thay đổi từ bên ngoài: danh sách tab và tab nhận focus bàn phím.
    pub fn track(&mut self, ids: &[SharedString], focused: Option<usize>) {
        // Tab đang kéo bị đóng hay dời bởi nơi khác: bỏ lượt kéo.
        if self
            .drag
            .as_ref()
            .is_some_and(|drag| ids.get(drag.active) != Some(&drag.id))
        {
            self.drag = None;
        }
        let focused_id = focused.map(|index| ids[index].clone());
        if self.focused != focused_id {
            self.focused = focused_id;
            self.reveal = focused.or(self.reveal);
        }
    }

    /// Đưa trạng thái tới khung hình này; trả `true` khi còn chuyển động.
    pub fn frame(
        &mut self,
        strip: &Strip,
        ids: &[SharedString],
        active: &SharedString,
        reduced_motion: bool,
    ) -> bool {
        let now = Instant::now();
        let dt = self
            .last_frame
            .map_or(0.0, |last| (now - last).as_secs_f32() * 1000.0);
        self.follow_changes(strip, active);
        let scrolling = self.advance(strip, dt, reduced_motion);
        let autoscroll = self.autoscroll(strip, dt);
        let sliding = self.slide(strip, ids, dt, reduced_motion);
        let animating = scrolling || autoscroll || sliding;
        self.last_frame = animating.then_some(now);
        animating
    }

    fn follow_changes(&mut self, strip: &Strip, active: &SharedString) {
        let seen = (strip.count, active.clone(), self.avail, strip.width);
        if self.seen.as_ref() != Some(&seen) && self.drag.is_none() {
            if self.seen.as_ref().is_some_and(|old| old.3 != strip.width) {
                self.shown.clear();
            }
            self.seen = Some(seen);
            self.reveal = self.reveal.or(strip.selected);
        }
        // Chưa đo được khung thì giữ yêu cầu cuộn lại.
        if self.avail > 0.0
            && let Some(index) = self.reveal.take()
        {
            self.pos = strip.clamp(strip.keep(strip.reveal(self.pos, index)));
            (self.scroll, self.settle_in) = (None, None);
        }
        self.pos = strip.clamp(self.pos);
    }

    fn advance(&mut self, strip: &Strip, dt: f32, reduced_motion: bool) -> bool {
        if let Some(scroll) = &mut self.scroll {
            let (pos, running) = scroll.advance(self.pos, dt);
            self.pos = strip.clamp(pos);
            if !running {
                // Cuộn do chính lần chỉnh chân thì lần hẹn sau không còn gì để chỉnh.
                self.scroll = None;
                self.settle_in = Some(SETTLE_MS);
            }
        } else if let Some(left) = self.settle_in {
            self.settle_in = Some(left - dt);
            if left <= dt && self.drag.is_none() {
                self.settle_in = None;
                let kept = strip.clamp(strip.keep(self.pos));
                if kept != self.pos {
                    self.scroll_to(strip, kept, reduced_motion);
                }
            }
        }
        self.scroll.is_some() || self.settle_in.is_some()
    }

    fn autoscroll(&mut self, strip: &Strip, dt: f32) -> bool {
        let Some(drag) = self.drag.as_mut().filter(|drag| drag.started) else {
            return false;
        };
        let speed = autoscroll_speed(drag.pointer_x - self.origin, strip.view);
        let pos = strip.clamp(self.pos + speed * dt);
        let moving = speed != 0.0 && (pos != self.pos || dt == 0.0);
        if pos != self.pos {
            self.pos = pos;
            drag.follow(strip, pos);
        }
        moving
    }

    fn slide(
        &mut self,
        strip: &Strip,
        ids: &[SharedString],
        dt: f32,
        reduced_motion: bool,
    ) -> bool {
        let held = self.drag.as_ref().map(|drag| (drag.active, drag.current));
        let mut moving = false;
        let mut shown = HashMap::with_capacity(ids.len());
        for (index, id) in ids.iter().enumerate() {
            let slot = held.map_or(index, |(active, current)| shifted(index, active, current));
            let target = slot as f32 * strip.step;
            let mut x = match self.shown.get(id) {
                Some(&x) if !reduced_motion => scroll_step(x, target, dt, SLIDE_TAU),
                _ => target,
            };
            if (x - target).abs() < 0.5 {
                x = target;
            }
            moving |= x != target;
            shown.insert(id.clone(), x);
        }
        self.shown = shown;
        moving
    }
}
