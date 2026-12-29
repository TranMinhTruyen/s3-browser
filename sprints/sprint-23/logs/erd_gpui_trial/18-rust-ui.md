# rust-ui — SP-23/erd_gpui_trial — U11 — 2026-12-29
- Trạng thái: chờ test U11 b4 (bước 2 xong, cổng 1 chưa đạt)
- Log đã đọc: 15-rust-ui.md, 16-planner.md, 17-rust-tester.md

## Thiết kế
- `erd/table_node.rs`: hàm thuần `visible_rows` (chữ ký theo plan), không thêm kiểu.
- `erd/screen.rs` `node_renderer`: chỉ dựng hàng trong khoảng `visible_rows`, một `div` trống giữ chỗ phía trên. Không thêm trạng thái.
- Bước 1: đo tạm trong `screen.rs` và `screen/measure.rs`, bỏ sau khi ghi số.

## Tiến độ
### Bước 1: đo từng pha (2000 bảng, zoom 1, 600 khung, 1 lần mỗi kịch bản, ms trung bình/chậm nhất)
| Lần | Kịch bản | request_layout | prepaint | paint | draw | present | Khung trung bình/chậm nhất | Hàng dựng / hàng thấy mỗi khung |
|---|---|---|---|---|---|---|---|---|
| trước sửa | pan | 1,36/2,54 | 2,70/64,73 | 3,75/11,80 | 8,27/73,37 | 0,56/2,17 | 17,08/37,54 | 198,1 / 98,2 |
| trước sửa | zoom | 1,05/2,78 | 14,78/206,93 | 7,01/20,66 | 23,56/230,24 | 0,83/4,47 | 36,86/245,21 | 262,8 / 105,2 |
| trước sửa | drag | 0,26/1,66 | 2,36/10,97 | 3,58/6,81 | 6,55/18,41 | 0,52/1,70 | 16,67/22,46 | 293,0 / 132,0 |
| sau bước 2 | pan | 1,08/2,33 | 2,29/8,41 | 2,66/6,30 | 6,35/15,80 | 0,44/2,26 | 16,67/24,45 | 98,2 / 98,2 |
| sau bước 2 | zoom | 1,07/2,74 | 4,96/8,84 | 3,57/7,67 | 9,96/15,41 | 0,52/1,20 | 16,74/31,09 | 105,2 / 105,2 |
| sau bước 2 | drag | 0,25/1,22 | 1,74/6,23 | 3,39/6,68 | 5,72/10,71 | 0,53/1,99 | 16,68/26,47 | 132,0 / 132,0 |

- Giả thuyết đúng: trước sửa hàng dựng = 2,5 lần hàng thấy, `draw` của zoom 23,56 ms > 16,7. Chi phí chính nằm ở `prepaint` (layout cả cây node).

### Bước 2: `visible_rows` + chỉ dựng hàng thấy được
- `cargo test --test erd_rows`: 8/8 PASS. Code đo tạm đã bỏ.

### Bước 3: đo chính thức (`scripts/measure.ps1`)
- Số U4 giữ ở `out/u4-runs.csv`, `out/u4-median.csv`. Đã chạy xong (bản chỉ có bước 2); CSV giữ thêm ở `out/u11-b2-runs.csv`, `out/u11-b2-median.csv`.

2000 bảng, trung vị 3 lần, trung bình / chậm nhất (ms):

| Zoom | Kịch bản | Trước (U4) | Sau bước 2 | React | Cổng 1 |
|---|---|---|---|---|---|
| 0,1 | pan | 16,7 / 22,1 | 16,7 / 21,0 | 16,9 / 39,6 | đạt |
| 0,1 | zoom | 16,7 / 29,7 | 16,7 / 21,7 | 16,7 / 30,8 | đạt |
| 0,1 | drag | 16,7 / 26,0 | 16,7 / 20,2 | 16,7 / 19,9 | không: chậm nhất +0,3 |
| 1 | pan | 19,0 / 42,8 | 16,7 / 20,9 | 16,7 / 21,1 | đạt |
| 1 | zoom | 31,5 / 54,1 | 16,8 / 33,9 | 16,7 / 19,7 | không: trung bình +0,1, chậm nhất +14,2 |
| 1 | drag | 17,6 / 34,8 | 16,7 / 22,1 | 16,7 / 20,6 | không: chậm nhất +1,5 |

- Ba lần ở zoom 1 không đều: zoom trung bình 16,8 / 16,7 / 24,6, chậm nhất 33,9 / 21,6 / 54,7; drag chậm nhất 20,4 / 22,1 / 40,8. Chưa rõ nguyên nhân lần 3. Lúc đo có `S3Browser-dev.exe` đang chạy (không do tôi mở, không tắt).
- 1000 bảng (tham khảo): trung bình 16,7-17,0, chậm nhất 19,4-35,8.

### Bước 4
**cần test U11 b4** (`quantize_font`). Chưa viết code bước 4. Bước 5 (`REPORT.md`) làm sau bước 4.

### Kiểm
- `s3b-check verify --only ui`: fmt, clippy, test PASS (lần đầu fail fmt một chỗ, đã `cargo fmt`).
- Ảnh cửa sổ thật (theme sáng, medium, zoom 1, 2000 bảng, trong lúc bench pan và drag): đã xem 3 ảnh, hàng phủ kín phần thấy được, cạnh đúng hàng PK/FK. Chưa xem theme tối, small, large.
