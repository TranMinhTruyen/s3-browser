//! U11 bước 8: chiều cao toolbar khi nó thành view riêng có cache.

use erd_gpui_trial::erd::chrome::toolbar_height;
use erd_gpui_trial::theme::{UiSize, even_px, rem};

#[test]
fn u11_b8_toolbar_height_is_padding_button_and_bottom_border() {
    assert_eq!(toolbar_height(UiSize::Medium), 53.0);
    for (size, want) in [
        (UiSize::Small, 47.0),
        (UiSize::Medium, 53.0),
        (UiSize::Large, 59.0),
    ] {
        let parts = 2.0 * rem(size, 0.5) + even_px(rem(size, 2.25)) + 1.0;
        assert_eq!(toolbar_height(size), parts, "{size:?} parts");
        assert_eq!(toolbar_height(size), want, "{size:?}");
    }
}
