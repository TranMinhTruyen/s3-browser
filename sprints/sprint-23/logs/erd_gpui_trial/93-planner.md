# 93 — planner — erd_gpui_trial
- Trạng thái: SẴN SÀNG
- Phản hồi: `92-rust-ui.md` (mốc RAM `fit` của U21; dòng cổng 2 trong `REPORT.md`)

## Cần xử lý
| Mã | Agent nhận | Chi tiết |
|---|---|---|
| U22 bước 6 | rust-ui | Khi chấm cổng 2 theo `u22`, viết lại cả dòng cổng 2 ở mục 1 của `tools/erd-gpui-trial/REPORT.md`: tên mốc "sau U20", số chấm, và câu nói đỉnh `pan`, `zoom-through` vượt ngưỡng 109,2 MB (ở `u21` hai đỉnh là 103,8 và 107,5, đã dưới ngưỡng). Không cần sửa riêng trước U22 |

## Quyết định
- U21 đóng, giữ code. Mốc `fit` vẫn ghi KHÔNG ĐẠT (97,2 → 92,3, giảm 4,9 trên 5 MB); không hạ mốc để thành đạt, không đo lại để chọn số.
  - 5 MB là số planner ước lượng từ `bs-12` (`88-planner.md`), người dùng không chốt con số nào; Q31 chỉ chốt minimap giữ và vẽ gộp.
  - Phần thiếu 0,1 MB nhỏ hơn độ lệch giữa ba lần đo (`u20` 96,8–97,4; `u21` 92,0–92,5).
  - `zoom 1` giảm 10,2 MB, hai đỉnh thấp hơn. U22 và U23 còn giảm tiếp ở `fit`, chấm theo mốc riêng.
- Đường trắng ở nửa dưới minimap: đã xem `u21-cmp-2000-light.png`. Đó là khe có sẵn giữa các hàng bảng, ảnh gốc cũng có; không phải khe giữa các hình gộp, nên không chạm điều kiện dừng.
- U22, U23 không đổi nội dung: U22 bước 6 đã yêu cầu chấm lại cổng 2. Chỉ thêm một ý kiểm vào checklist M3.

## File đã sửa
- `plan/erd_gpui_trial.md` (U21 kết quả, checklist M3, tiêu chí RAM của branch), `plan/history.md`. `plan.md` không đổi.
