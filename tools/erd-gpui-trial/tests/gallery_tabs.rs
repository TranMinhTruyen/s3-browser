//! U7 bước 5: chân cong bên trái của tab đang chọn và khoảng sau tab cố định.

use erd_gpui_trial::gc::tabs::fixed_tab::fixed_gap;
use erd_gpui_trial::gc::tabs::sortable_tab::{TabPlace, has_left_foot};

const FOOT: f32 = 11.0;

const NO_FIXED: TabPlace = TabPlace::Row { after_fixed: false };
const AFTER_FIXED: TabPlace = TabPlace::Row { after_fixed: true };

// ---------- b5: has_left_foot ----------

/// Lỗi (b): cạnh trái của tab cố định đi thẳng xuống khung nội dung.
#[test]
fn u7_b5_the_fixed_tab_never_has_a_left_foot() {
    for x in [0.0, FOOT, 500.0] {
        for pos in [0.0, 50.0] {
            assert!(
                !has_left_foot(TabPlace::Fixed, x, pos, FOOT),
                "x {x}, pos {pos}"
            );
        }
    }
}

/// Lỗi (a): tab cuộn đầu tiên đứng sau tab cố định không sát mép khung.
#[test]
fn u7_b5_the_first_tab_after_a_fixed_tab_has_a_left_foot_before_scrolling() {
    assert!(has_left_foot(AFTER_FIXED, 0.0, 0.0, FOOT));
    assert!(
        has_left_foot(AFTER_FIXED, 0.0, 0.5, FOOT),
        "pos đúng ngưỡng"
    );
    assert!(has_left_foot(AFTER_FIXED, 500.0, 0.0, FOOT), "tab ở xa mép");
}

#[test]
fn u7_b5_after_a_fixed_tab_a_scrolled_strip_keeps_the_edge_rule() {
    assert!(
        !has_left_foot(AFTER_FIXED, 0.0, 0.6, FOOT),
        "vừa qua ngưỡng"
    );
    assert!(!has_left_foot(AFTER_FIXED, FOOT - 0.1, 0.6, FOOT));
    assert!(!has_left_foot(AFTER_FIXED, -30.0, 50.0, FOOT), "bị mép cắt");
    assert!(has_left_foot(AFTER_FIXED, FOOT, 50.0, FOOT));
}

// ---------- b5: fixed_gap ----------

#[test]
fn u7_b5_the_gap_after_the_fixed_tab_is_one_and_a_half_gaps_rounded() {
    assert_eq!(fixed_gap(4.0), 6.0);
    assert_eq!(fixed_gap(5.0), 8.0, "7,5 làm tròn lên");
    assert_eq!(fixed_gap(0.0), 0.0);
}

// ---------- RG-U7-01 ----------

#[test]
fn rg_u7_01_without_a_fixed_tab_the_left_foot_needs_room_from_the_edge() {
    for pos in [0.0, 50.0] {
        for (x, expected) in [
            (-30.0, false),
            (0.0, false),
            (FOOT - 0.1, false),
            (FOOT, true),
            (500.0, true),
        ] {
            assert_eq!(
                has_left_foot(NO_FIXED, x, pos, FOOT),
                expected,
                "x {x}, pos {pos}"
            );
        }
    }
}

// ---------- RG-U7-02 ----------

/// Tab đầu bị kéo đi giữa 0 và `foot` khi dải chưa cuộn: chân theo cùng luật với tab đứng yên.
#[test]
fn rg_u7_02_a_first_tab_dragged_near_the_edge_keeps_the_foot_rule() {
    for pos in [0.0, 0.5] {
        for x in [0.0, 5.0, FOOT - 0.1, FOOT] {
            assert!(has_left_foot(AFTER_FIXED, x, pos, FOOT), "x {x}, pos {pos}");
            assert_eq!(
                has_left_foot(NO_FIXED, x, pos, FOOT),
                x == FOOT,
                "x {x}, pos {pos}"
            );
        }
    }
}
