# rust-tester — SP-23/erd_gpui_trial — U7 (viết trước) — vòng 1 — 2026-12-30
- Trạng thái: XONG
- Phản hồi log: logs/erd_gpui_trial/76-rust-ui.md
- Tiếp tục từ: không có

## Cần xử lý

| Mã | Agent nhận | Chi tiết |
|---|---|---|
| U7 b1–b4 | rust-ui | 27 test viết trước trong `tools/erd-gpui-trial/tests/gallery_u7.rs` (red). Cần trong `gc::tabs`: `sortable_tab_row::{pick_slot, drag_started, clamp_drag}`; `sortable_tab::{TabAction, key_action, style}`; `fixed_tab::style`; `tab_scroller::{scroll_step, overflows, keep_foot}`. `style(VisualState, &AppTheme) -> ComponentStyle`; `TabAction` cần `Debug, PartialEq` |
| U7 b1 | rust-ui | Test hiểu các cặp số là `drag` = (mép trái, mép phải), `rects[i]` = (mép trái, mép phải), `active` = chỉ số tab đang kéo; `clamp_drag` trả mép trái đã kẹp, giữ `left` khi tab rộng hơn dải (như React) |

Cần hỏi người dùng (chuyển planner trước; không chặn rust-ui nếu nhận cách hiểu đề xuất): hợp đồng U7 chưa ghi nghĩa của `(f32, f32)` trong `pick_slot`.
1. (Recommended) (mép trái, mép phải), như `collisionRect` của `SortableTabRow.tsx`; test giữ nguyên.
2. (mép trái, bề rộng); tester sửa dữ liệu các test `pick_slot`.

## Kết quả

- `--test gallery_u7` (release): không biên dịch, chỉ E0432/E0433 vì chưa có `gc::tabs`.
- Kỳ vọng đã chạy thử với stub tạm chép thuật toán React: 27 passed; file tạm đã xoá.
- `rustfmt --check` PASS; đã chạy `s3b-check recheck`.
- U7 không có `RG-...` và không có "Hành vi cũ phải giữ".

### Test viết trước (PASS cũ / FAIL mới: tất cả FAIL do E0432/E0433)

| Test | Mã |
|---|---|
| `u7_b1_a_place_is_taken_from_half_covered` | U7 b1 |
| `u7_b1_going_back_needs_the_covered_ratios_to_differ_by_a_fifth` | U7 b1 |
| `u7_b1_a_shaking_hand_on_the_half_line_does_not_swap_back_and_forth` | U7 b1 |
| `u7_b1_further_from_the_start_needs_only_half_covered` | U7 b1 |
| `u7_b1_a_jump_takes_the_covered_place` | U7 b1 |
| `u7_b1_covering_no_place_keeps_the_current_one` | U7 b1 |
| `u7_b1_the_covered_ratio_is_over_the_width_of_the_place` | U7 b1 |
| `u7_b1_a_place_without_a_size_is_never_taken` | U7 b1 |
| `perf_u7_01_the_order_changes_only_when_a_new_place_is_picked` | PERF-U7-01 |
| `u7_b1_a_drag_starts_at_five_pixels_either_way` | U7 b1 |
| `u7_b1_a_dragged_tab_stays_inside_the_strip` | U7 b1 |
| `u7_b1_a_tab_wider_than_the_strip_is_left_alone` | U7 b1 |
| `u7_b2_space_and_enter_select_the_tab` | U7 b2 |
| `u7_b2_ctrl_shift_arrow_moves_the_tab` | U7 b2 |
| `u7_b2_other_keys_do_nothing` | U7 b2 |
| `u7_b3_no_time_passed_means_no_movement` | U7 b3 |
| `u7_b3_a_long_frame_lands_on_the_target` | U7 b3 |
| `u7_b3_one_tau_covers_one_minus_one_over_e_of_the_way` | U7 b3 |
| `u7_b3_frames_approach_the_target_without_passing_it` | U7 b3 |
| `u7_b3_the_strip_overflows_only_past_one_pixel` | U7 b3 |
| `u7_b3_keep_foot_scrolls_back_to_show_the_foot` | U7 b3 |
| `u7_b3_keep_foot_leaves_other_positions_alone` | U7 b3 |
| `u7_b3_keep_foot_clamps_to_the_scroll_range_before_measuring` | U7 b3 |
| `u7_b4_fixed_and_sortable_tabs_share_one_frame` | U7 b4 |
| `u7_b4_tab_sizes_follow_the_theme` | U7 b4 |
| `u7_b4_an_unselected_tab_is_a_grey_chip` | U7 b4 |
| `u7_b4_the_selected_tab_joins_the_content_with_accent_text` | U7 b4 |

### Không test được (cần window/render, kiểm bằng gallery)
- Chân cong, `TabFrame` và các callback chọn/thêm/đóng/chuyển; click và focus (case duy nhất của `FixedTab.test.tsx`); `FixedTab` không nút đóng, không kéo, đứng yên khi cuộn.
- Kéo thật, Escape trả tab về, cuộn và mũi tên, đổi cỡ vùng nhìn đưa tab đang chọn vào khung.
- Giảm chuyển động: chữ ký `scroll_step` không có cờ này nên không assert.

### File đã đổi
- `tools/erd-gpui-trial/tests/gallery_u7.rs` (mới)
