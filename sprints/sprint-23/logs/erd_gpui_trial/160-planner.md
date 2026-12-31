# 160 — planner — erd_gpui_trial
- Trạng thái: SẴN SÀNG
- Phản hồi: `158-rust-tester.md` (Báo cho planner, U26 bước 6, case b6)

## Cần xử lý
| Thứ tự | Agent nhận | Chi tiết |
|---|---|---|
| 1 | rust-tester | Sửa hai test b6 theo §Test phải đổi. Các test khác giữ nguyên. Chạy theo `plan/erd_gpui_trial/dong-task.md`, không mở app |
| 2 | rust-ui | U26 bước 0 → 6, rồi 8. `toast` theo hợp đồng mới trong `U26.md` |

## Quyết định
Nguyên nhân: plan sai. Chữ toast mang chính màu trạng thái, còn nền `Floating` tối hơn `surface` ở theme sáng và sáng hơn ở theme tối, nên hợp đồng cũ không thể đạt ngưỡng của chính nó.

Nền toast đổi sang chuyển sắc đục trên `surface`:
- `top = mix(color, p.surface, 0.04)`
- `bottom = mix(color, p.surface, 0.08)`, đúng bằng nền toast khi kính tắt (`gt/src/gc/layouts/app_toaster.rs:40`)
- `rim`, `light`, `shade`, `shadow`: không đổi so với hợp đồng cũ.

Đây là phương án 1 của tester, chốt thêm con số. Đỉnh ít màu trạng thái hơn đáy nên chữ ở đỉnh rõ hơn, ở đáy bằng khi kính tắt; với cả bốn màu ở hai theme, độ sáng nền đổi một chiều khi giảm tỉ lệ trộn (suy từ `tokens.rs`, chưa chạy test).

Loại phương án 2 (nới ngưỡng lên 1,5): bật kính sẽ làm chữ toast khó đọc hơn, riêng `success` theme tối còn 2,17:1.

Tự quyết được vì Q36–Q40 chưa chốt nền của toast, kính tắt không đổi, không thêm phụ thuộc hay phạm vi.

## Test phải đổi
File `tools/erd-gpui-trial/tests/gallery_glass.rs`:
1. `u26_b6_toast_is_a_floating_surface_tinted_by_its_status`: đổi tên thành `u26_b6_toast_is_an_opaque_gradient_tinted_by_its_status`; mong đợi `top: mix(color, surface, 0.04)`, `bottom: mix(color, surface, 0.08)` với `surface = palette(mode).surface`. Giữ `rim: mix(color, base.rim, 0.2)`, `..base` và hai assert alpha.
2. `u26_b6_toast_text_is_nearly_as_readable_as_the_old_toast`: đổi tên thành `u26_b6_toast_text_is_no_harder_to_read_than_without_glass`; ngưỡng `before - 0.3` → `before - 0.01`, sửa chuỗi báo lỗi theo. `before` giữ nguyên.

## Người dùng sẽ thấy
Kính bật: toast có viền, vạch sáng và bóng của lớp nổi, nền gần như toast cũ, chuyển sắc rất nhẹ. Ở theme tối, toast tối hơn modal một chút. Xem ở đợt cuối B8.

## File đã sửa
`plan/erd_gpui_trial/U26.md` (hợp đồng `toast`, bước 6, case b6), `kinh.md` (§Quy tắc cho mọi component), `plan/history.md`. `plan.md`, `plan/erd_gpui_trial.md` không đổi.
