//! M2: pha màu của chuyển động công tắc và control chọn (hàm private của `gc/mod.rs`).

use gpui_kit::{Hsla, Rgba, rgb, rgba};

use super::mix;

fn color(value: u32) -> Hsla {
    rgb(value).into()
}

fn assert_rgba(actual: Hsla, expected: [f32; 4], label: &str) {
    let c = Rgba::from(actual);
    let got = [c.r, c.g, c.b, c.a];
    assert!(
        got.iter()
            .zip(expected)
            .all(|(g, w)| (g - w).abs() <= 0.005),
        "{label}: {got:?}, mong đợi {expected:?}"
    );
}

#[test]
fn m2_mix_starts_and_ends_on_the_given_colors() {
    let (from, to) = (color(0xd2d2d7), color(0x0066cc));
    let channels = |c: Hsla| {
        let c = Rgba::from(c);
        [c.r, c.g, c.b, c.a]
    };
    assert_rgba(mix(from, to, 0.0), channels(from), "t = 0");
    assert_rgba(mix(from, to, 1.0), channels(to), "t = 1");
}

/// Pha theo Hsla sẽ đi vòng qua sắc màu khác; CSS pha từng kênh sRGB.
#[test]
fn m2_mix_interpolates_each_srgb_channel_without_passing_other_hues() {
    let (red, blue) = (color(0xff0000), color(0x0000ff));
    assert_rgba(mix(red, blue, 0.5), [0.5, 0.0, 0.5, 1.0], "giữa đỏ và lam");
    assert_rgba(mix(red, blue, 0.25), [0.75, 0.0, 0.25, 1.0], "một phần tư");
}

#[test]
fn m2_mix_interpolates_alpha() {
    let (from, to): (Hsla, Hsla) = (rgba(0x0066cc00).into(), rgba(0x0066ccff).into());
    assert_rgba(mix(from, to, 0.5), [0.0, 0.4, 0.8, 0.5], "alpha giữa");
}
