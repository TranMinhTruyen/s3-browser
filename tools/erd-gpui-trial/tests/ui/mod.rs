//! So màu và số theo dung sai ở §Dữ liệu và chữ ký của U2.
#![allow(dead_code)]

use gpui_kit::{Hsla, Rgba};

pub fn hex(value: u32) -> Hsla {
    gpui_kit::rgb(value).into()
}

fn channels(color: Hsla) -> ([f32; 3], f32) {
    let c = Rgba::from(color);
    let byte = |v: f32| (v * 255.0).round();
    ([byte(c.r), byte(c.g), byte(c.b)], c.a)
}

pub fn assert_rgb(actual: Hsla, expected: Hsla, label: &str) {
    let ((got, _), (want, _)) = (channels(actual), channels(expected));
    assert!(
        got.iter().zip(want).all(|(g, w)| (g - w).abs() <= 1.0),
        "{label}: rgb {got:?}, mong đợi {want:?}"
    );
}

pub fn assert_color(actual: Hsla, expected: Hsla, label: &str) {
    assert_rgb(actual, expected, label);
    let ((_, got), (_, want)) = (channels(actual), channels(expected));
    assert!(
        (got - want).abs() <= 0.005,
        "{label}: alpha {got}, mong đợi {want}"
    );
}

/// "Trong suốt": alpha 0, không so ba kênh màu.
pub fn assert_transparent(actual: Hsla, label: &str) {
    let (_, alpha) = channels(actual);
    assert!(alpha.abs() <= 0.005, "{label}: alpha {alpha}, mong đợi 0");
}

pub fn with_alpha(color: Hsla, a: f32) -> Hsla {
    Hsla { a, ..color }
}

pub fn assert_px(actual: f32, expected: f32, label: &str) {
    assert!(
        (actual - expected).abs() <= 0.001,
        "{label}: {actual}, mong đợi {expected}"
    );
}
