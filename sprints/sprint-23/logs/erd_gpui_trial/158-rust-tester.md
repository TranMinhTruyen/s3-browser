# rust-tester — SP-23/erd_gpui_trial — U26 (viết trước) — vòng 1 — 2026-12-31
- Trạng thái: XONG
- Phản hồi log: `157-planner.md`
- Tiếp tục từ: không có

## Cần xử lý
| Mã | Agent nhận | Chi tiết |
|---|---|---|
| U26-b6 | planner (Báo cho planner), trước khi rust-ui làm bước 6 | Case b6 mâu thuẫn với hợp đồng `toast`: code đúng hợp đồng vẫn trượt |
| U26-verify | orchestrator | `s3b-check verify --only ui` chưa chạy (ràng buộc người dùng: chỉ `gallery_glass`), như dòng 3 của log 157 |

### Báo cho planner — U26 bước 6, case b6
- Plan: `top`, `bottom` = trộn màu trạng thái 8% vào `Floating`; tương phản chữ không thấp hơn quá 0,3 so với nền toast hiện tại `mix(color, surface, 0,08)`.
- Đã thử: bản sao crate trong scratchpad, stub đúng hợp đồng, chạy `--test gallery_glass`: 45 pass, 1 fail `u26_b6_toast_text_is_nearly_as_readable_as_the_old_toast` (đã xoá bản sao). Nguyên văn:
  ```
  Light info bottom: 4.58 < 5.07 - 0,3
  Light success bottom: 4.38 < 4.84 - 0,3
  Light error bottom: 4.36 < 4.82 - 0,3
  Dark info top: 4.44 < 5.33 - 0,3
  Dark success top: 2.17 < 2.59 - 0,3
  Dark warning top: 7.16 < 8.61 - 0,3
  Dark error top: 4.01 < 4.80 - 0,3
  ```
- Vì sao: theme sáng, đáy `Floating` `#f1f3f8` tối hơn `surface` trắng; theme tối, đỉnh `#343438` sáng hơn `surface` `#272729`. Giảm tỉ lệ 8% không sửa được vì chênh lệch đến từ màu nền.
- Phương án:
  1. Toast trộn trên `surface` thay vì `Floating.top/bottom` (`top` = nền toast cũ, `bottom` lệch rất nhẹ theo hướng không giảm quá 0,3): giữ độ rõ, toast tối trông tối hơn các lớp nổi khác. Đổi hợp đồng và `u26_b6_toast_is_a_floating_surface_tinted_by_its_status`.
  2. Giữ màu theo hợp đồng, nới ngưỡng lên ≥ 1,5 (chênh lớn nhất 1,45): chữ `error` tối còn 4,01, `success` tối 2,17. Đổi ngưỡng trong test tương phản.
- Test giữ đúng ngưỡng 0,3 của plan, chưa đổi.

## Kết quả
`cargo test --locked --release --test gallery_glass`:
- Chỉ thêm `rg_u26_01` (code hiện tại): 38 pass, 0 fail.
- Thêm test mới: không biên dịch (FAIL đúng dự kiến), 10 lỗi E0425: `glass::{SPRING_RESPONSE, SPRING_DAMPING, SLIDE_DAMPING, badge, selected_fill, input, toast}` chưa có.
- Với stub (bản sao, xem trên): 45 pass, 1 fail; `clippy --test gallery_glass` sạch. `rustfmt --check` trên file thật sạch.
- Skip: 0.

### Test viết trước
| Test | Mã | Code cũ | Code mới (stub) |
|---|---|---|---|
| `u26_b0_spring_constants_are_the_planned_ones` | b0 | FAIL (biên dịch) | PASS |
| `u26_b1a_badge_is_an_opaque_gradient_over_the_surface` | b1a | FAIL (biên dịch) | PASS |
| `u26_b1a_badge_text_is_no_harder_to_read_than_without_glass` | b1a | FAIL (biên dịch) | PASS |
| `u26_b2_selected_fill_is_the_gradient_of_the_filled_accent` | b2, b5 | FAIL (biên dịch) | PASS |
| `u26_b3_input_is_a_control_surface_or_a_panel_when_invalid` | b3 | FAIL (biên dịch) | PASS |
| `u26_b3_invalid_input_text_stays_readable_on_glass` | b3 | FAIL (biên dịch) | PASS |
| `u26_b6_toast_is_a_floating_surface_tinted_by_its_status` | b6 | FAIL (biên dịch) | PASS |
| `u26_b6_toast_text_is_nearly_as_readable_as_the_old_toast` | b6 | FAIL (biên dịch) | FAIL (xem Báo cho planner) |

`selected_fill` assert điểm dừng 0 và 1 (như `layer`).

### Kịch bản hồi quy
| Mã | Test | Kết quả |
|---|---|---|
| RG-U26-01 | `rg_u26_01_styles_are_unchanged` (mới: `style()` của `field_input`, `select_input`, `list_row`, `badge`, mọi `VisualState`, 2 theme, 3 cỡ) | PASS trên code hiện tại. Test sẵn có ở file khác: không chạy (ràng buộc người dùng). Phần chạy thật: đợt cuối |
| RG-U25-01 | `rg_u25_01_button_colors_are_unchanged`, `rg_u25_01_press_scale_is_unchanged` | PASS trên code hiện tại; assert giữ nguyên |
| RG-U24-02 | `theme_tokens`, `theme_kit`, `component_style`, `gallery_u5..u9`, `gallery_tabs`, `field_input_u6` | không chạy (ràng buộc người dùng) |

### Không test được
- b1b, b1c, b4, b5, b6 phần vẽ (`layer`, `Pane` với `shrink: false`, `spring`, `.shadow`), số `layer` và entity (§Hiệu năng): cần mở cửa sổ, để đợt cuối.
- `glide`: plan không yêu cầu case.

### File đã đổi
- `tools/erd-gpui-trial/tests/gallery_glass.rs`

`hash --base bcf8c200`: `rust=e69de29bb2d1 go=9aec05b056ee fe=aebc10daeb34 ui=f55d4f009357 gotest=9c791e95fbc4 fetest=0f490360c5f6 rusttest=5733d270861f`. Đã chạy `recheck`.
