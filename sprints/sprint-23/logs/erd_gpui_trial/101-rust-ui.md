# rust-ui — SP-23/erd_gpui_trial — U23 "Làm nốt U23" bước 7–13 — 2026-12-30

- Trạng thái: XONG tới bước 13; bản A KHÔNG ĐẠT bước 11, chưa tìm ra nguyên nhân đỉnh zoom qua ngưỡng
- Phản hồi log: 100-planner.md

## Cần xử lý

- Planner: xem "Báo cho planner".
- Người dùng thử chuột (a) bấm chọn/bỏ chọn bảng, (b) kéo bảng, (d) con trỏ bàn tay trên card, bằng `tools/erd-gpui-trial/target/release/erd-gpui-trial.exe`.

## Thiết kế

- `CompactCard::element` (`src/erd/screen.rs`): prepaint trả `()`, closure paint giữ card, gọi `shape_name` rồi `paint`. `shape_name` chạy trước `with_content_mask` như cũ. Không thêm hàm, struct, `Box`.

## Kết quả

### Bước 9 — ảnh, thao tác, tốc độ (ĐẠT)

- 14 ảnh bước 4 (`out/u23/after` so `out/u23/after-a`): không điểm ảnh nào lệch quá 1 px; tên dài cắt cùng ký tự.
- (b), (f): khớp u23. `c-fit-held` lệch ở một trạng thái phụ thuộc thời điểm chụp; ảnh của u23a khớp u22 và một lần chạy khác của u23.
- `pan --zoom 0.49`, 3 cặp xen kẽ, trung vị avgMs / p95: u23 16,66 / 18,01; u23a 16,66 / 18,14 (`out/u23/bench-pan-a.csv`).

### Bước 10 — PWS (MB), 5 vòng, trung vị (thấp nhất–cao nhất)

| Ca | u22 | u23 | u23a |
|---|---|---|---|
| Vừa khung | không đo | 85,9 (85,8–87,3) | 84,3 (83,3–85,2) |
| Pan, đỉnh | không đo | 96,4 (95,7–97,9) | 95,7 (95,1–96,7) |
| Pan, sau khi dừng | không đo | 86,7 (85,4–86,9) | 85,1 (85,1–85,4) |
| Zoom qua ngưỡng, đỉnh | 105,4 (104,2–106,2) | 109,6 (107,8–110,7) | 109,1 (108,3–109,4) |
| Zoom qua ngưỡng, sau 5 s | 94,2 (93,2–94,4) | 93,4 (93,2–93,8) | 93,2 (91,8–93,5) |

Đỉnh zoom qua ngưỡng của từng vòng 1–5 (nấc / zoom danh nghĩa; tất cả ở chiều thu nhỏ):

| Vòng | u22 | u23 | u23a |
|---|---|---|---|
| 1 | 106,2 (29 / 0,1) | 107,8 (28 / 0,127) | 109,1 (29 / 0,1) |
| 2 | 105,4 (29 / 0,1) | 109,9 (28 / 0,127) | 109,1 (27 / 0,179) |
| 3 | 105,5 (29 / 0,1) | 110,7 (28 / 0,127) | 109,4 (28 / 0,127) |
| 4 | 104,2 (29 / 0,1) | 109,6 (28 / 0,127) | 108,8 (27 / 0,179) |
| 5 | 104,7 (27 / 0,179) | 108,1 (28 / 0,127) | 108,3 (28 / 0,127) |

PWS trung vị theo vùng zoom:

| Exe | Phóng to <0,29 | Phóng to 0,29–0,5 | Phóng to ≥0,5 | Thu nhỏ <0,29 | Thu nhỏ 0,29–0,5 | Thu nhỏ ≥0,5 | Sau khi dừng |
|---|---|---|---|---|---|---|---|
| u22 | 91,8 | 92,6 (1 mẫu) | 90,5 | 96,2 | 101,9 (4 mẫu) | 91,8 | 94,4 |
| u23 | 88,6 | không có mẫu | 88,3 | 95,2 | 106,0 (1 mẫu) | 90,3 | 93,5 |
| u23a | 86,7 | không có mẫu | 87,5 | 95,1 | 106,4 (4 mẫu) | 88,2 | 93,3 |

- Nấc và zoom trong CSV là giá trị danh nghĩa: zoom thật đi sau vì có spring, và mỗi mẫu cách nhau khoảng 200 ms (khoảng 55 mẫu mỗi lần chạy).
- Hệ số mỗi nấc: `exp(3 dòng × 23 px × 0,005) ≈ 1,412`. Nguồn: `jellyflow-0.21.0/src/engine/camera.rs:2070-2071`, `jellyflow-0.21.0/src/input.rs:888`, `jellyflow-gpui-kit-0.21.0/src/shared/canvas/input.rs:589`; chặn 0,1–2,0 ở `src/erd/canvas.rs:6-7`.

### Bước 11 — chấm

A không đạt: trung vị 109,1 ≤ 109,2 đạt, vừa khung và pan đạt, nhưng đỉnh zoom qua ngưỡng không thấp hơn u23 ở cả 5 vòng (vòng 1: 109,1 so 107,8; vòng 5: 108,3 so 108,1).

### Bước 13 — bản thử `name: None` (u23n), zoom qua ngưỡng

| Vòng | u23a đỉnh | u23n đỉnh | u23a sau khi dừng | u23n sau khi dừng |
|---|---|---|---|---|
| 6 (hỏng) | 108,8 | 95,6 | 93,3 | 95,6 |
| 7 | 107,7 | 110,3 | 93,2 | 93,9 |
| 8 | 107,9 | 108,6 | 93,1 | 93,5 |
| 9 | 109,2 | 109,0 | 93,4 | 92,8 |
| 10 | 109,2 | 108,1 | 93,3 | 93,4 |
| 11 | 108,4 | 107,5 | 93,4 | 93,4 |

- Vòng 6 của u23n bỏ: lệnh CIM của bộ lấy mẫu đứng khoảng 101 s, chỉ được 2 mẫu. Đo thêm vòng 11 cho đủ 5 cặp. Dòng hỏng còn trong CSV.
- Vòng 7–11: u23a trung vị 108,4 (107,7–109,2), u23n 108,6 (107,5–110,3). u23n chỉ thấp hơn ở vòng 9, 10, 11. Theo quy tắc bước 13: chữ trên card không phải nguyên nhân; còn lại là canvas, quad hoặc việc đổi qua lại giữa hai nhánh.
- Đỉnh của u23n cũng ở chiều thu nhỏ, zoom 0,1–0,127. PWS theo vùng của u23n (vòng 7–11): phóng to <0,29 85,9, ≥0,5 87,8; thu nhỏ <0,29 95,5, 0,29–0,5 105,9 (1 mẫu), ≥0,5 89,4; sau khi dừng 93,5.
- CSV: `tools/erd-gpui-trial/out/u23/zoom-series.csv`, `ram-series.csv` (fit, pan, zoom vòng 1–5), `ram-series-n.csv` (vòng 6–11).
- Bản u23n là bản sao crate trong thư mục tạm, build riêng; cây chính không có code của nó.

### Giữ A

Giữ A theo điều kiện của bước 13: vừa khung thấp hơn u23 ở cả 5 vòng; đỉnh pan và zoom qua ngưỡng (đọc theo trung vị, như bước 11) không cao hơn u23 quá 0,5 MB.

## Kiểm tra

- `s3b-check verify --only ui`: ĐẠT; fmt, clippy, test PASS; 387/387 test. Cảnh báo "Test cũ không bị sửa" là ở file test tôi không sửa trong lượt này.
- Build release thường và `cargo check --all-targets --features measure`: không lỗi, không cảnh báo. Một lần build thường báo không xoá được exe (không thấy tiến trình nào đang chạy exe); build lại thì qua.
- Đã rà lại 2/2 file đổi trong lượt (`src/erd/screen.rs`, `REPORT.md`).

## Hàm đã sửa

- `CompactCard::element`, `tools/erd-gpui-trial/src/erd/screen.rs`: dựng tên bảng trong pha paint thay vì prepaint. Hình vẽ không đổi. Chưa có test: nhánh canvas cần cửa sổ thật.

## Báo cho planner

1. A không đạt bước 11 và u23n cho thấy chữ trên card không phải nguyên nhân. Không thử cách sửa thứ hai; cần người dùng chọn: chấp nhận / vẽ lại như trước / điều tra tiếp.
2. Điều kiện giữ A ở bước 13 không ghi đỉnh tính theo trung vị hay từng vòng. Tôi tính theo trung vị. Nếu tính từng vòng thì vòng 1 cao hơn u23 1,3 MB, và phải trả `element` về bản u23.
3. `REPORT.md`: chỉ thay câu "Chưa tìm nguyên nhân" dưới bảng RAM; kết luận cổng 2 giữ nguyên. Bảng RAM cột `u23` vẫn là số của bản chưa có A.

## Log đã đọc

- 97-rust-ui.md, 99-investigator.md, 100-planner.md; `investigation/bs-15.md`
