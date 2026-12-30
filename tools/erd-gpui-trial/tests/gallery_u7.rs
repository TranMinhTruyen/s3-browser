//! U7: tab kiểu Chrome. Kỳ vọng theo plan và component React hiện tại (`FC/tabs/`).
//!
//! Nghĩa của các cặp số trong `pick_slot` (plan chỉ ghi kiểu): `drag` = (mép trái, mép phải)
//! của tab đang kéo, `rects[i]` = (mép trái, mép phải) của chỗ thứ i, `active` = chỉ số của tab
//! đang kéo (chỗ xuất phát). `clamp_drag` trả mép trái đã kẹp.

mod ui;

use erd_gpui_trial::cli::{UiMode, UiSize};
use erd_gpui_trial::gc::tabs::fixed_tab;
use erd_gpui_trial::gc::tabs::sortable_tab::{self, TabAction, key_action};
use erd_gpui_trial::gc::tabs::sortable_tab_row::{clamp_drag, drag_started, pick_slot};
use erd_gpui_trial::gc::tabs::tab_scroller::{keep_foot, overflows, scroll_step};
use erd_gpui_trial::gc::{ComponentStyle, VisualState};
use erd_gpui_trial::theme::{AppTheme, even_px, rem, tokens};
use ui::{assert_color, assert_px};

/// `n` chỗ liền nhau rộng `width`.
fn slots(n: usize, width: f32) -> Vec<(f32, f32)> {
    (0..n)
        .map(|i| (i as f32 * width, (i + 1) as f32 * width))
        .collect()
}

/// Chỗ mới khi tab rộng 100 có mép trái ở `left`, trên 6 chỗ rộng 100.
fn pick100(active: usize, current: usize, left: f32) -> usize {
    pick_slot(active, current, (left, left + 100.0), &slots(6, 100.0))
}

// ---------- b1: pick_slot ----------

#[test]
fn u7_b1_a_place_is_taken_from_half_covered() {
    assert_eq!(pick100(0, 0, 0.0), 0);
    assert_eq!(pick100(0, 0, 49.0), 0, "phủ 49%");
    assert_eq!(pick100(0, 0, 50.0), 1, "phủ đúng 50%");
    // Sang trái.
    assert_eq!(pick100(1, 1, 51.0), 1, "phủ 49%");
    assert_eq!(pick100(1, 1, 50.0), 0, "phủ đúng 50%");
}

#[test]
fn u7_b1_going_back_needs_the_covered_ratios_to_differ_by_a_fifth() {
    // Đã sang chỗ 1, quay về chỗ xuất phát 0.
    assert_eq!(pick100(0, 1, 50.0), 1, "hai bên bằng nhau");
    assert_eq!(pick100(0, 1, 41.0), 1, "chênh 0,18");
    assert_eq!(pick100(0, 1, 40.0), 0, "chênh đúng 0,2");
    assert_eq!(pick100(0, 1, 39.0), 0, "chênh 0,22");
    // Đối xứng: xuất phát ở 2, đang ở 1.
    assert_eq!(pick100(2, 1, 159.0), 1, "chênh 0,18");
    assert_eq!(pick100(2, 1, 160.0), 2, "chênh đúng 0,2");
    assert_eq!(pick100(2, 1, 161.0), 2, "chênh 0,22");
}

#[test]
fn u7_b1_a_shaking_hand_on_the_half_line_does_not_swap_back_and_forth() {
    let mut current = 0;
    current = pick100(0, current, 50.0);
    assert_eq!(current, 1);
    for left in [49.0, 51.0, 49.0, 51.0] {
        current = pick100(0, current, left);
        assert_eq!(current, 1, "left {left}");
    }
}

#[test]
fn u7_b1_further_from_the_start_needs_only_half_covered() {
    assert_eq!(pick100(0, 1, 149.0), 1);
    assert_eq!(pick100(0, 1, 150.0), 2);
    assert_eq!(pick100(0, 1, 151.0), 2);
    // Sang trái, xuất phát ở 2.
    assert_eq!(pick100(2, 1, 51.0), 1);
    assert_eq!(pick100(2, 1, 50.0), 0);
}

#[test]
fn u7_b1_a_jump_takes_the_covered_place() {
    assert_eq!(pick100(0, 0, 500.0), 5, "nhảy tới cuối dải");
    assert_eq!(pick100(5, 5, 0.0), 0, "nhảy về đầu dải");
    // Chỗ bên kia cách chỗ xuất phát bằng nhau.
    assert_eq!(pick100(1, 2, 0.0), 0);
}

#[test]
fn u7_b1_covering_no_place_keeps_the_current_one() {
    for current in [0, 1, 3] {
        assert_eq!(pick100(0, current, -500.0), current, "xa bên trái");
        assert_eq!(pick100(0, current, 5000.0), current, "xa bên phải");
    }
    assert_eq!(pick_slot(0, 0, (0.0, 100.0), &[(0.0, 100.0)]), 0, "một tab");
    assert_eq!(
        pick_slot(0, 0, (500.0, 600.0), &[(0.0, 100.0)]),
        0,
        "một tab"
    );
}

#[test]
fn u7_b1_the_covered_ratio_is_over_the_width_of_the_place() {
    let rects = [(0.0, 200.0), (200.0, 300.0)];
    // Chỗ 1 phủ 50% nhưng chỗ 0 còn phủ 75%.
    assert_eq!(pick_slot(0, 0, (50.0, 250.0), &rects), 0);
    // Chỗ 1 phủ 80%, chỗ 0 phủ 60%.
    assert_eq!(pick_slot(0, 0, (80.0, 280.0), &rects), 1);
}

#[test]
fn u7_b1_a_place_without_a_size_is_never_taken() {
    let rects = [(0.0, 100.0), (100.0, 200.0), (0.0, 0.0)];
    assert_eq!(pick_slot(0, 0, (50.0, 150.0), &rects), 1);
    assert_eq!(pick_slot(0, 0, (0.0, 100.0), &rects), 0);
}

/// PERF-U7-01: kéo tab đầu qua 100 tab, thứ tự chỉ đổi 99 lần, mỗi lần một chỗ, kể cả khi
/// tay rung quanh chỗ vừa đổi.
#[test]
fn perf_u7_01_the_order_changes_only_when_a_new_place_is_picked() {
    let rects = slots(100, 200.0);
    let mut current = 0;
    let mut changes = 0;
    for step in 0..=(99 * 20) {
        let left = step as f32 * 10.0;
        let next = pick_slot(0, current, (left, left + 200.0), &rects);
        if next == current {
            continue;
        }
        assert_eq!(next, current + 1, "left {left}");
        current = next;
        changes += 1;
        for jitter in [-5.0, 5.0, -5.0, 0.0] {
            let at = left + jitter;
            let shaken = pick_slot(0, current, (at, at + 200.0), &rects);
            assert_eq!(shaken, current, "rung ở left {at}");
        }
    }
    assert_eq!(changes, 99);
    assert_eq!(current, 99);
}

// ---------- b1: drag_started, clamp_drag ----------

#[test]
fn u7_b1_a_drag_starts_at_five_pixels_either_way() {
    for dx in [0.0, 1.0, 4.0, -4.0] {
        assert!(!drag_started(dx), "{dx}");
    }
    for dx in [5.0, -5.0, 40.0, -40.0] {
        assert!(drag_started(dx), "{dx}");
    }
}

#[test]
fn u7_b1_a_dragged_tab_stays_inside_the_strip() {
    let clamp = |left: f32| clamp_drag(left, 200.0, 16.0, 816.0);
    assert_px(clamp(300.0), 300.0, "trong dải");
    assert_px(clamp(16.0), 16.0, "đúng biên trái");
    assert_px(clamp(616.0), 616.0, "đúng biên phải");
    assert_px(clamp(-50.0), 16.0, "vượt trái");
    assert_px(clamp(900.0), 616.0, "vượt phải");
}

#[test]
fn u7_b1_a_tab_wider_than_the_strip_is_left_alone() {
    for left in [-50.0, 0.0, 300.0] {
        assert_px(clamp_drag(left, 400.0, 0.0, 300.0), left, "rộng hơn dải");
    }
}

// ---------- b2: key_action ----------

#[test]
fn u7_b2_space_and_enter_select_the_tab() {
    for key in ["space", "enter"] {
        assert_eq!(
            key_action(key, false, false),
            Some(TabAction::Select),
            "{key}"
        );
    }
}

#[test]
fn u7_b2_ctrl_shift_arrow_moves_the_tab() {
    assert_eq!(key_action("left", true, true), Some(TabAction::MoveLeft));
    assert_eq!(key_action("right", true, true), Some(TabAction::MoveRight));
}

#[test]
fn u7_b2_other_keys_do_nothing() {
    for key in ["left", "right"] {
        for (ctrl, shift) in [(false, false), (true, false), (false, true)] {
            assert_eq!(key_action(key, ctrl, shift), None, "{key} {ctrl} {shift}");
        }
    }
    for key in ["a", "tab", "escape", "up", "down", "delete", ""] {
        for (ctrl, shift) in [(false, false), (true, true)] {
            assert_eq!(key_action(key, ctrl, shift), None, "{key:?} {ctrl} {shift}");
        }
    }
}

// ---------- b3: scroll_step, overflows, keep_foot ----------

#[test]
fn u7_b3_no_time_passed_means_no_movement() {
    assert_px(scroll_step(100.0, 400.0, 0.0, 90.0), 100.0, "dt 0");
    assert_px(scroll_step(400.0, 100.0, 0.0, 90.0), 400.0, "dt 0, về trái");
    assert_px(scroll_step(100.0, 400.0, -16.0, 90.0), 100.0, "dt âm");
    assert_px(scroll_step(250.0, 250.0, 16.0, 90.0), 250.0, "đã ở đích");
}

#[test]
fn u7_b3_a_long_frame_lands_on_the_target() {
    assert_px(
        scroll_step(100.0, 400.0, 10_000.0, 90.0),
        400.0,
        "sang phải",
    );
    assert_px(scroll_step(400.0, 0.0, 10_000.0, 90.0), 0.0, "sang trái");
}

#[test]
fn u7_b3_one_tau_covers_one_minus_one_over_e_of_the_way() {
    let part = 1.0 - (-1.0f32).exp();
    for (from, to) in [(0.0, 300.0), (300.0, 0.0)] {
        let got = scroll_step(from, to, 90.0, 90.0);
        let want = from + (to - from) * part;
        assert!((got - want).abs() < 0.01, "{got}, mong đợi {want}");
    }
}

#[test]
fn u7_b3_frames_approach_the_target_without_passing_it() {
    let mut at = 0.0;
    for frame in 0..60 {
        let next = scroll_step(at, 300.0, 16.0, 90.0);
        assert!(next >= at && next <= 300.0, "khung {frame}: {at} -> {next}");
        at = next;
    }
    assert!(300.0 - at < 0.5, "sau 960 ms còn ở {at}");
}

#[test]
fn u7_b3_the_strip_overflows_only_past_one_pixel() {
    assert!(!overflows(0.0, 300.0));
    assert!(!overflows(299.0, 300.0));
    assert!(!overflows(300.0, 300.0));
    assert!(!overflows(301.0, 300.0), "lệch 1 px do làm tròn");
    assert!(overflows(302.0, 300.0));
    assert!(overflows(3000.0, 300.0));
}

/// Nội dung 1000, khung 300 (cuộn tối đa 700), đệm 10.
fn keep(left: f32, tab_left: f32) -> f32 {
    keep_foot(left, tab_left, 1000.0, 300.0, 10.0)
}

#[test]
fn u7_b3_keep_foot_scrolls_back_to_show_the_foot() {
    assert_px(keep(400.0, 400.0), 379.0, "gap 0");
    assert_px(keep(400.0, 410.0), 389.0, "gap một lần đệm");
    assert_px(keep(400.0, 420.0), 399.0, "gap hai lần đệm");
}

#[test]
fn u7_b3_keep_foot_leaves_other_positions_alone() {
    assert_px(keep(400.0, 421.0), 400.0, "gap lớn hơn hai lần đệm");
    assert_px(keep(400.0, 399.0), 400.0, "gap âm");
    assert_px(keep(400.0, 900.0), 400.0, "tab ở xa bên phải");
}

#[test]
fn u7_b3_keep_foot_clamps_to_the_scroll_range_before_measuring() {
    assert_px(keep(900.0, 710.0), 689.0, "gap tính từ 700");
    assert_px(keep(900.0, 750.0), 900.0, "ngoài khoảng: trả left nguyên");
}

// ---------- b4: style của FixedTab, SortableTab ----------

fn themes() -> Vec<AppTheme> {
    let mut all = Vec::new();
    for mode in [UiMode::Light, UiMode::Dark] {
        for size in [UiSize::Small, UiSize::Medium, UiSize::Large] {
            all.push(AppTheme {
                mode,
                size,
                reduced_motion: false,
            });
        }
    }
    all
}

fn state(hovered: bool, selected: bool) -> VisualState {
    VisualState {
        hovered,
        selected,
        ..VisualState::default()
    }
}

fn both(state: VisualState, theme: &AppTheme) -> [(&'static str, ComponentStyle); 2] {
    [
        ("FixedTab", fixed_tab::style(state, theme)),
        ("SortableTab", sortable_tab::style(state, theme)),
    ]
}

#[test]
fn u7_b4_fixed_and_sortable_tabs_share_one_frame() {
    for theme in themes() {
        for bits in 0u8..64 {
            let state = VisualState {
                hovered: bits & 1 != 0,
                selected: bits & 2 != 0,
                focused: bits & 4 != 0,
                disabled: bits & 8 != 0,
                loading: bits & 16 != 0,
                error: bits & 32 != 0,
            };
            let [(_, fixed), (_, sortable)] = both(state, &theme);
            let label = format!("{theme:?} {state:?}");
            assert_px(fixed.height, sortable.height, &label);
            assert_px(fixed.padding_x, sortable.padding_x, &label);
            assert_px(fixed.font_size, sortable.font_size, &label);
            assert_px(fixed.radius, sortable.radius, &label);
            assert_px(fixed.border_width, sortable.border_width, &label);
            assert_color(fixed.bg, sortable.bg, &label);
            assert_color(fixed.fg, sortable.fg, &label);
            assert_color(fixed.border, sortable.border, &label);
        }
    }
}

#[test]
fn u7_b4_tab_sizes_follow_the_theme() {
    for theme in themes() {
        for hover in [false, true] {
            for selected in [false, true] {
                for (name, style) in both(state(hover, selected), &theme) {
                    let label = format!("{name} {theme:?} {hover} {selected}");
                    assert_px(style.height, even_px(rem(theme.size, 2.125)), &label);
                    assert_px(style.padding_x, rem(theme.size, 0.5), &label);
                    assert_px(style.font_size, tokens::font_sizes(theme.size).sm, &label);
                    assert_px(style.radius, tokens::radii(theme.size).md, &label);
                    assert_px(style.border_width, 1.0, &label);
                }
            }
        }
    }
}

#[test]
fn u7_b4_an_unselected_tab_is_a_grey_chip() {
    for theme in themes() {
        let palette = tokens::palette(theme.mode);
        for (name, style) in both(state(false, false), &theme) {
            let label = format!("{name} {theme:?}");
            assert_color(style.bg, palette.fill, &label);
            assert_color(style.fg, palette.ink, &label);
            assert_color(style.border, palette.hairline, &label);
        }
        for (name, style) in both(state(true, false), &theme) {
            let label = format!("{name} hover {theme:?}");
            assert_color(
                style.bg,
                tokens::mix(palette.ink, palette.fill, 0.08),
                &label,
            );
        }
    }
}

#[test]
fn u7_b4_the_selected_tab_joins_the_content_with_accent_text() {
    for theme in themes() {
        let palette = tokens::palette(theme.mode);
        for hover in [false, true] {
            for (name, style) in both(state(hover, true), &theme) {
                let label = format!("{name} hover {hover} {theme:?}");
                assert_color(style.bg, palette.surface, &label);
                assert_color(style.fg, palette.accent, &label);
                assert_color(style.border, palette.hairline, &label);
            }
        }
    }
}
