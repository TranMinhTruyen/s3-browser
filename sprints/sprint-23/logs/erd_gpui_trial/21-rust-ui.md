# rust-ui — SP-23/erd_gpui_trial — U11 bước 4, 5 — 2026-12-29
- Trạng thái: XONG (cổng 1 KHÔNG ĐẠT)
- Log đã đọc: 18-rust-ui.md, 20-rust-tester.md

## Thiết kế
- `erd/table_node.rs`: hàm thuần `quantize_font(size) = max(round(size * 4) / 4, 0,25)`.
- `erd/screen.rs` `node_renderer`: một closure `text_px(font)` cạnh `scaled`, dùng cho ba chỗ `text_size`. Không thêm trạng thái, kiểu.

## Kết quả
- `s3b-check verify --only ui`: ĐẠT (fmt, clippy, test 128/128, gồm 5 test `erd_font`).
- Đo lại: `scripts/measure.ps1` mặc định, 1 lần chạy script (3 lần mỗi tổ hợp). CSV: `out/u11-b4-runs.csv`, `out/u11-b4-median.csv`. `S3Browser-dev.exe` chạy lúc đo, không phải do tôi mở, không tắt.
- Đã rà lại: 3/3 file (`table_node.rs`, `screen.rs` đoạn sửa, `REPORT.md` §1-4); không có lỗi.

### Cổng 1, 2000 bảng, trung bình / chậm nhất (ms)
| Zoom | Kịch bản | U4 | Sau b2 | Sau b4 | React | Đạt |
|---|---|---|---|---|---|---|
| 0,1 | pan | 16,7/22,1 | 16,7/21,0 | 16,7/22,2 | 16,9/39,6 | có |
| 0,1 | zoom | 16,7/29,7 | 16,7/21,7 | 16,7/21,3 | 16,7/30,8 | có |
| 0,1 | drag | 16,7/26,0 | 16,7/20,2 | 16,7/22,1 | 16,7/19,9 | không |
| 1 | pan | 19,0/42,8 | 16,7/20,9 | 16,7/21,0 | 16,7/21,1 | có |
| 1 | zoom | 31,5/54,1 | 16,8/33,9 | 16,8/30,0 | 16,7/19,7 | không |
| 1 | drag | 17,6/34,8 | 16,7/22,1 | 16,7/29,2 | 16,7/20,6 | không |

- Ba lần riêng, chậm nhất: zoom 1 zoom 32,5 / 21,0 / 30,0; zoom 1 drag 30,6 / 29,2 / 21,8; zoom 0,1 drag 21,5 / 22,1 / 25,6.
- 1000 bảng zoom 1 pan (tham khảo): trung bình 30,5 / 30,2 / 16,7; sau b2 là 17,2 / 16,9 / 16,8.

## Báo cho planner
- Cổng 1 còn 3 ô không đạt, đều do khung chậm nhất (zoom 1 zoom thêm trung bình +0,1). Chưa có nguyên nhân đo được, nên không sửa thêm.
- Hiện tượng đo được nhưng chưa giải thích: có lần chạy cả kịch bản rơi xuống trung bình khoảng 30 ms (1000 bảng zoom 1 pan, 2 trên 3 lần; pan không đổi cỡ chữ) rồi lần sau về 16,7 với cùng exe.
- Đề xuất (chưa làm): một bước chẩn đoán trước khi sửa tiếp: ghi từng khung (`draw`, `present`, khoảng cách khung) thay vì chỉ trung bình, chạy lặp nhiều lần zoom 1 cho pan, zoom, drag, để biết khung chậm và lần chạy 30 ms nằm ở `draw` (sửa được trong code) hay ở `present`/chờ vsync (môi trường, cách đo); đo khi không có `S3Browser-dev.exe` và app khác.

## Chưa làm
- Chưa xem lại cửa sổ thật sau b4.
