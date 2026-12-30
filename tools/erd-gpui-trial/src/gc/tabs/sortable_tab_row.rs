//! Kéo đổi chỗ tab, chép `SortableTabRow.tsx`.

/// Phủ từ mức này (phần bề rộng của chỗ đích) thì đổi chỗ.
const SWAP_COVER_RATIO: f32 = 0.5;
/// Quay lại phía chỗ đầu thì phải phủ hơn chỗ đang giữ ít nhất chừng này.
const RETURN_MARGIN: f32 = 0.2;
const EPSILON: f32 = 1e-6;
const DRAG_DISTANCE: f32 = 5.0;
/// Vùng mép (phần bề rộng khung) và tốc độ tối đa (px/ms) khi tự cuộn lúc kéo.
const AUTOSCROLL_ZONE: f32 = 0.2;
const AUTOSCROLL_SPEED: f32 = 1.0;

/// Chỗ tab đang kéo sẽ vào. Mỗi cặp là (mép trái, mép phải); `active` là chỗ lúc bắt đầu kéo.
pub fn pick_slot(active: usize, current: usize, drag: (f32, f32), rects: &[(f32, f32)]) -> usize {
    let ratio = |(left, right): (f32, f32)| {
        if right > left {
            (drag.1.min(right) - drag.0.max(left)).max(0.0) / (right - left)
        } else {
            0.0
        }
    };
    let (mut best, mut best_ratio) = (current, ratio(rects[current]));
    for (index, &rect) in rects.iter().enumerate() {
        if index == current {
            continue;
        }
        let covered = ratio(rect);
        // Bằng nhau thì chỗ khác `current` thắng: phủ đúng một nửa là đổi chỗ, ở cả hai chiều.
        if covered > best_ratio + EPSILON || (best == current && covered >= best_ratio - EPSILON) {
            (best, best_ratio) = (index, covered);
        }
    }
    if best_ratio < SWAP_COVER_RATIO - EPSILON {
        return current;
    }
    let distance = |index: usize| (rects[index].0 - rects[active].0).abs();
    if distance(best) > distance(current)
        || best_ratio - ratio(rects[current]) >= RETURN_MARGIN - EPSILON
    {
        best
    } else {
        current
    }
}

pub fn drag_started(dx: f32) -> bool {
    dx.abs() >= DRAG_DISTANCE
}

/// Mép trái của tab đang kéo, giữ trong [`min`, `max`].
pub fn clamp_drag(left: f32, width: f32, min: f32, max: f32) -> f32 {
    if width > max - min {
        left
    } else {
        left.clamp(min, max - width)
    }
}

/// Chỗ hiện của tab `index` khi tab `active` đang được giữ ở chỗ `current`.
pub(super) fn shifted(index: usize, active: usize, current: usize) -> usize {
    if index == active {
        current
    } else if index > active && index <= current {
        index - 1
    } else if index >= current && index < active {
        index + 1
    } else {
        index
    }
}

/// Tốc độ tự cuộn (px/ms) theo vị trí con trỏ `x` trong khung rộng `view`.
pub(super) fn autoscroll_speed(x: f32, view: f32) -> f32 {
    let zone = view * AUTOSCROLL_ZONE;
    if zone <= 0.0 {
        return 0.0;
    }
    let near = ((zone - x) / zone).clamp(0.0, 1.0);
    let far = ((x - (view - zone)) / zone).clamp(0.0, 1.0);
    (far - near) * AUTOSCROLL_SPEED
}
