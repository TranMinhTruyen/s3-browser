# 161 — planner — erd_gpui_trial
- Trạng thái: SẴN SÀNG
- Phản hồi: yêu cầu người dùng (2026-12-31) đổi kiểu kính theo `canraenn9/solis`; Q41

## Cần xử lý
| Thứ tự | Agent nhận | Chi tiết |
|---|---|---|
| 1 | rust-tester | Sửa `tools/erd-gpui-trial/tests/gallery_glass.rs` một lượt cho cả U25 và U26 theo §Test phải đổi. Danh sách này **thay** §Test phải đổi của log 160 (chưa làm). Đọc `plan/erd_gpui_trial/kinh.md`, `U25.md`, `U26.md`. Trước khi `rust-ui` xong U25 bước 1 và 3, file không biên dịch: đó là red đúng |
| 2 | rust-ui | U25 bước 1–5, rồi 7. Bước 0 đã xong, giữ nguyên |
| 3 | rust-ui | U26 bước 1a–6 (bước 0, 2 đã bỏ), rồi 8 |

Không mở app tới U28; test gọi exe cũng tính là mở app. Chạy theo `plan/erd_gpui_trial/dong-task.md`.

## Quyết định
- Nguyên nhân: người dùng thấy nút kính kiểu Smooth chưa đẹp. Code làm đúng plan cũ, không phải lỗi agent.
- Mọi phần kính theo thiết kế của Solis (GPL-3.0, commit `f5b8281`), chỉ học thiết kế, không chép code.
- Đặc trưng: mặt mỏng, viền trắng 1 px sáng nhất ở góc trên trái và dưới phải, tắt dần dọc cạnh; nút màu đặc phẳng, không viền; đổi màu 140 ms; icon co 0.9. Bỏ vầng sáng khi bấm, nổi, co nút, bóng.
- Không làm hai hiệu ứng của Solis: mờ nền (Q36 đã bỏ) và khúc xạ ở mép (gần như không thấy). Vì vậy không cần poll.
- RAM: nút bớt lớp vẽ so với kiểu cũ; ngưỡng và cách bỏ kính ở `data_grid`, `mongo` giữ nguyên.

## Test phải đổi
File `tools/erd-gpui-trial/tests/gallery_glass.rs`.

**Giữ nguyên**: `rg_u24_01_*`, `u24_b2_*`, `u24_b3_over_blends_by_alpha`, `u24_b3_contrast_is_the_wcag_ratio`, `u24_b3_backdrop_uses_the_planned_colors`, `u24_b5_active_is_some_only_when_glass_is_on`, `rg_u25_01_*`, `rg_u25_02_*`, `u25_b0_*`, `rg_u26_01_styles_are_unchanged`; helper `near`, `BOOLS`.

**Đổi**
| Test / helper | Đổi thành |
|---|---|
| import, comment đầu file | `glass_style` → `glass_steps`; bỏ import không còn dùng (`linear_gradient`, `linear_color_stop`...) |
| `planned`, `parts`, `assert_style` | sáu số `top, bottom, rim, lit, ring, glow` theo `kinh.md` §Số; thêm bản so cả ba bước |
| `u24_b3_only_floating_and_popover_are_opaque` | bỏ assert `light`, `shade`, `shadow` |
| `u24_b3_surface_uses_the_planned_colors` | theo `planned` mới; `popover` giữ |
| `u24_b3_filled_keeps_white_text_readable` | đổi tên `u24_b3_filled_is_flat`: `filled(màu)` một tham số, `top == bottom == màu`, bốn số kia alpha 0 |
| `u24_b3_text_stays_readable_on_glass` | với `Panel`, `Floating`: thêm đáy có `glow` phủ lên bằng `over` |
| `u24_b3_press_shrinks_only_an_enabled_moving_control` | 0.95 → 0.9 |
| `u25_b1_solid_buttons_…` | `[filled(nền), filled(nền hover), filled(mix(đen, nền hover, 0.10))]`; đang tải giống vậy; khoá `None`; thường và rê cùng kết quả |
| `u25_b1_quiet_buttons_…` | `Quiet`: `tint_steps(surface(Control), nền hover)`; `QuietDanger`: `tint_steps(thin(surface(Panel)), nền hover)`; khoá, đang tải `None` |
| `u25_b1_nav_buttons_have_no_glass` | gọi `glass_steps` |
| `u25_b1_quiet_button_text_stays_readable_on_glass` | cả ba bước × `top`, `bottom` × 5 màu nền × 2 theme; `Quiet` ≥ 4,5, `QuietDanger` ≥ 3 |
| `u26_b0_spring_constants_…` | `SPRING_RESPONSE` 220 ms, `SPRING_DAMPING` 0.6, `SLIDE_DAMPING` 1.0, `TINT` 140 ms |
| `u26_b1a_badge_is_an_opaque_gradient_over_the_surface` | đổi tên `u26_b1a_badge_is_flat_and_opaque`: trả `Hsla` = `over(style.bg, p.surface)`, alpha 1 |
| `u26_b3_input_is_a_control_surface_or_a_panel_when_invalid` | đổi tên `u26_b3_input_is_a_plain_panel_with_a_state_rim`: mọi trạng thái là `plain(surface(Panel))`, chỉ `rim` khác (`input_border`, `focus`, `danger`, `danger`) |
| `u26_b3_invalid_input_text_…` | mọi trạng thái: `ink`, `muted` ≥ 4,5; `danger` ≥ 3 |
| `u26_b6_toast_is_a_floating_surface_…` | đổi tên `u26_b6_toast_is_an_opaque_gradient_tinted_by_its_status`: `top` `mix(color, p.surface, 0.04)`, `bottom` `mix(color, p.surface, 0.08)`, `rim` `mix(color, base.rim, 0.2)`, `lit`, `ring` của `base`, `glow` alpha 0; `top`, `bottom` alpha 1 |
| `u26_b6_toast_text_is_nearly_as_readable_as_the_old_toast` | đổi tên `u26_b6_toast_text_is_no_harder_to_read_than_without_glass`: ngưỡng `before - 0.01`, sửa cả chuỗi báo lỗi |

**Bỏ** (hàm bị xoá)
- `u24_b3_lift_only_when_hovered_and_not_pressed`
- `u24_b3_glow_starts_small_grows_and_fades`, `u24_b3_glow_ends_at_420_ms`, `u24_b3_glow_reach_is_capped_at_160`
- bốn test `u24_b3_strips_*`
- `u26_b1a_badge_text_is_no_harder_to_read_than_without_glass` (nền phẳng bằng đúng nền cũ), `u26_b2_selected_fill_…`
- helper `glow`, `cells`, `check_cells`, type `Cell`

**Thêm** (tiền tố `u25_b1_`)
- `thin`: alpha `rim` × 0,7, `lit` × 0,55; `ring`, `glow` alpha 0; `top`, `bottom` không đổi.
- `plain`: `lit`, `ring`, `glow` alpha 0; ba số kia không đổi.
- `tint_steps`: bước 0 là `base`; `top`, `bottom` phủ `tint` một lần, hai lần bằng `over`; số khác không đổi.
- `edge_steps`: alpha `rim` × 1, × 1,5, × 2, tối đa 1 (có ca chạm trần); số khác không đổi.
- `at`: 0, 1, 2 trả đúng phần tử; 0,5 và 1,5 là trung bình từng kênh Rgba; −1 và 3 bị kẹp.
- `tint_target`: rê 1, nhấn 2, nhấn kèm rê 2, không gì 0, khoá luôn 0.
- Chữ trắng trên ba bước của `Filled`, `Gray`, `Green`, `Red` × 2 theme ≥ `contrast` trên nền thường khi kính tắt.

Test trượt dù code đúng từng số của plan → dừng, "Báo cho planner"; không tự chỉnh số hay ngưỡng.

## Người dùng sẽ thấy
- Nút màu đặc khi bật kính phẳng như Solis, nên gần giống khi tắt kính; chỉ khác chuyển màu mượt và màu khi nhấn. Chất kính thấy rõ ở nút thường (`Quiet`), thẻ, panel, modal.
- Nền không bị làm mờ sau kính, nên không giống hẳn ảnh của Solis.
- Chưa ai nhìn kết quả thật cho tới đợt cuối U28.

## File đã sửa
`plan.md` (R1, Q38, Q41), `plan/erd_gpui_trial.md`, `plan/history.md`, và trong `plan/erd_gpui_trial/`: `kinh.md`, `U24.md` (một dòng ghi chú), `U25.md`, `U26.md`, `U27.md`, `U28.md`, `dot-cuoi.md`, `dong-task.md`, `hoi-quy.md`, `tac-dong.md`, `checklist.md`.
