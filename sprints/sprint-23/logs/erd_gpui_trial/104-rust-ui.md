# rust-ui — SP-23/erd_gpui_trial — U23 "Làm nốt U23" bước 14, 15 — 2026-12-30

- Trạng thái: XONG; cổng 2 ĐẠT (đứng yên cao nhất 93,3 MB, ngưỡng 109,2 MB)
- Phản hồi log: 103-planner.md

## Cần xử lý

- Người dùng thử chuột (a) chọn, đổi, bỏ chọn bảng, (b) kéo bảng, (d) con trỏ bàn tay, ở vừa khung và dưới zoom 0,5, bằng `tools/erd-gpui-trial/target/release/erd-gpui-trial.exe`.
- Planner: xem "Báo cho planner" (một chỗ thêm ngoài câu mẫu).

## Thiết kế

- Không sửa code.

## Kết quả

### Bước 14 — `measure-ram.ps1 -Label u23a -Zooms 0.5,1`, đo một lượt, PWS (MB)

| Ca | Trung vị (đỉnh) | Lần 1 | Lần 2 | Lần 3 |
|---|---|---|---|---|
| Vừa khung | 83,5 | 83,6 | 83,5 | 82,6 |
| Zoom 0,5 | 88,9 | 89,2 | 86,9 | 88,9 |
| Zoom 1 | 72,4 | 72,4 | 72,3 | 73,2 |
| Pan | 85,0 (94,9) | 89,2 (97,4) | 85,0 (94,9) | 84,6 (92,8) |
| Zoom qua ngưỡng | 93,3 (108,5) | 93,3 (108,5) | 93,4 (110,4) | 93,3 (108,4) |

- Số thô: `tools/erd-gpui-trial/out/ram-u23a.csv`. Ảnh `ram-u23a-zoom-through.png` cho thấy lăn chuột có tác dụng.
- Đứng yên cao nhất 93,3 MB (5 s sau khi dừng lăn) ≤ 109,2; đỉnh trung vị zoom qua ngưỡng 108,5 ≤ 110,7. Không chạm điều kiện dừng.

### Bước 15 — `REPORT.md`

- Sửa đúng ba chỗ: dòng cổng 2 ở mục 1, bảng RAM và đoạn mở đầu, đoạn "Dưới ngưỡng".

## Kiểm tra

- `s3b-check verify --only ui`: không chạy lại, code không đổi từ `101-rust-ui.md` (ĐẠT, 387/387).
- Không file nào trong `src/`, `Cargo.toml`, `Cargo.lock` mới hơn `target/release/erd-gpui-trial.exe`.
- Giao diện: không đổi; chỉ xem ảnh theme sáng, cỡ medium của lượt đo.
- Đã rà lại 1/1 file đổi (`REPORT.md`).

## Báo cho planner

- Lượt đo bước 14 cũng có 1 lần đỉnh zoom vượt ngưỡng (110,4 MB, lần 2), cao hơn số 109,4 trong câu mẫu. Câu mẫu chỉ nói "11 lần đo thêm có 1 lần vượt" nên tôi thêm vế "trong 3 lần đo của số này cũng có 1 lần vượt (110,4)" ở dòng cổng 2, và một ngoặc tương tự ở đoạn "Dưới ngưỡng". Không đổi kết quả cổng.

## Log đã đọc

- 101-rust-ui.md, 103-planner.md
