# rust-ui — SP-23/erd_gpui_trial — U20 — vòng 1 — 2026-12-30
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-23/logs/erd_gpui_trial/86-rust-tester.md, 87-rust-ui.md
- Tiếp tục từ: không có

## Cần xử lý
Không có.

## Thiết kế
- `canvas::MINOR_GRID_MIN_ZOOM = 0.3` (thêm): `shows_minor_grid` dùng nó, bỏ import `DETAIL_MIN_ZOOM` (lưới không đổi theo ngưỡng mới).
- `table_node::HEADER_TEXT_MIN_PX = 4.0`, `shows_header_text(font_px) -> bool` (thêm); `DETAIL_MIN_ZOOM` đo ở 0,4 / 0,5 / 0,6 rồi chốt.
- `node_renderer`: `div` tên và `name.clone()` chỉ dựng khi `shows_header_text(font.sm * zoom)`, qua `.children(Option)`; vỏ header giữ nguyên. `focus_table` đã dùng hằng nên không sửa. Ước lượng +12 dòng.

## Kết quả
- Task: U20 xong.
- File (trong `tools/erd-gpui-trial/`): `src/erd/canvas.rs`, `src/erd/table_node.rs`, `src/erd/screen.rs`, `REPORT.md`. Không thêm crate.
- Ngưỡng cột: `DETAIL_MIN_ZOOM = 0.5` (Quyết định 15).
- Hàm đã sửa: `shows_minor_grid` (`canvas.rs`): dùng ngưỡng riêng 0,3, hành vi không đổi; `shows_header_text` (`table_node.rs`, mới): chữ từ 4 px mới vẽ; `node_renderer` (`screen.rs`): không dựng tên bảng khi chữ dưới 4 px; `node_style` (không đổi code): gọn (`compact`) khi zoom < 0,5 thay vì 0,3.

### Đo (PWS MB, trung vị 3 lần, bản thường, 2000 bảng, seed 1; trong ngoặc là đỉnh)
| Ca | before | u19 | u20 |
|---|---|---|---|
| fit | 108,9 | 104,5 | 97,2 |
| zoom 0,3 | 152,1 | 148,4 | không đo |
| zoom 0,5 | không đo | không đo | 102,9 |
| zoom 1 | 90,4 | 86,5 | 86,5 |
| pan | 112,1 (121,9) | 105,0 (116,3) | 98,8 (109,8) |
| zoom-through (N=20) | 128,2 (142,2) | 123,0 (134,8) | 104,7 (115,6) |

Chọn ngưỡng (PWS tại ngưỡng / tại fit): 0,4 = 116,3 / 98,2 (không đạt); 0,5 = 102,5 / 98,2 (đạt); 0,6 = 94,7 / 98,1.

- Tiêu chí: fit giảm 11,7 MB (cần >= 8); zoom 0,5 thấp hơn `before` zoom 0,3; đỉnh pan và zoom-through không cao hơn `before`.
- Cổng 2: ĐẠT, 102,9 MB <= 109,2 MB (trạng thái đứng yên). Đỉnh pan 109,8 và zoom-through 115,6 vượt 109,2; đã ghi trong `REPORT.md`.

### Kiểm tra
- `s3b-check verify --only ui`: ĐẠT (fmt, clippy, test PASS). Dòng CẢNH BÁO "Test cũ không bị sửa" là các file test tester đã sửa ở task trước; lượt này không sửa test.
- Test viết trước: `ram`, `erd_canvas`, `erd_selection`, `erd_style` 40/40 PASS ở ngưỡng 0,5.
- Đã rà lại: 4/4 file đã đổi; lỗi tự tìm thấy: không có.
- Giao diện: cỡ medium, cửa sổ thật (ảnh `out/u20-{fit,below,at}-{light,dark}.png`, `out/u20-click-light.png`). Fit: không chữ, còn nền và viền header; zoom 0,49: có tên, không cột; zoom 0,5: có cột; đang fit bấm bảng ở thanh bên (theme sáng): thấy cột. Chưa xem cỡ small, large.
- Dòng chưa có test: điều kiện `.children(...)` trong `node_renderer`.
- Lưu ý: ảnh zoom 0,3 trong `report-images/` chụp trước U20 (còn cột), chưa chụp lại.
