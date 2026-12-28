# verifier — SP-22/mongo_documents — Verify Playwright VF-MGD-01..13 — vòng 3 — 2026-12-23
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/040-e2e-writer.md
- Tiếp tục từ: sprints/sprint-22/logs/mongo_documents/037-verifier.md

## Cần xử lý
Verify Playwright: FAIL, 12 ĐẠT, 1 KHÔNG ĐẠT (VF-MGD-13, do spec; chưa thấy lỗi code).

### Lỗi cho e2e-writer
1. `sprints/sprint-22/verify/mongo_documents/verify.spec.mts:1347` (VF-MGD-13): `locator.click: strict mode violation ... resolved to 3 elements`. `dirty` (dòng 1346) lấy mọi tab có icon "Unsaved changes"; khi chạy cả spec, các case trước để lại tab chưa lưu (ví dụ tab "VF MGD Mongo"), nên có 3 tab. Mong đợi: chỉ tab vừa thêm. Cách sửa gợi ý: giới hạn vào tab đang chọn, `page.getByRole('tab', { selected: true }).filter({ has: ... })`; dòng 1350 dùng cùng locator.
   - Chạy riêng `-g "VF-MGD-13"`: đạt (4,2 s), đủ cả ba hộp thoại.
   - Lần đầu case này chạy trong lượt nối tiếp đầy đủ (vòng 2 chỉ đạt khi chạy bằng `-g`).
   - Ảnh `out/results/VF-MGD-13-fail.png`, trace `out/results/VF-MGD-13-trace.zip`.

## Kết quả
| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| s3b-check verify, RG, checklist | BỎ QUA | không chạy lại theo yêu cầu (code không đổi từ log 037, khi đó ĐẠT) |
| bindings mới nhất | BỎ QUA | không đổi file Go |
| Verify Playwright (`verify/mongo_documents/`) | FAIL | ĐẠT 12, KHÔNG ĐẠT 1, BLOCKED 0, MANUAL 0 |
| Bảng kết quả `scenario.md` | ĐÃ CẬP NHẬT | 13 dòng và dòng ngày/log |

Lệnh: `bun run e2e:build` (exit 0), rồi `E2E_DIR=../sprints/sprint-22/verify/mongo_documents playwright test` với `E2E_S3_*` theo giá trị test của repo. Cả spec: 21 test đạt, 1 lỗi (3,0 phút); sau đó một lượt `-g "VF-MGD-13"` để xác định nguyên nhân. Container test đã chạy sẵn, verifier không bật, không dừng; server của Playwright đã tự tắt.

### Verify Playwright
| Case | Kết quả | Ghi chú |
|---|---|---|
| VF-MGD-01..06 | ĐẠT | |
| VF-MGD-07 | ĐẠT | Chromium, 5 lượt: Expand All 103–113 ms; đóng 16–19 ms, mở 15–21 ms; cuộn 120px dài nhất 17–33 ms, cuộn 4000px dài nhất 33–50 ms, 0 khung > 50 ms. WebView2 chưa kiểm |
| VF-MGD-08 | ĐẠT | ba cỡ |
| VF-MGD-09 | ĐẠT | light và dark, gồm phần S3 (drawer, tab) |
| VF-MGD-10 | ĐẠT | |
| VF-MGD-11 | ĐẠT | cây PostgreSQL, MySQL, MongoDB, Redis và S3 |
| VF-MGD-12 | ĐẠT | ba cỡ và S3 |
| VF-MGD-13 | KHÔNG ĐẠT | spec (mục 1); chạy riêng thì đạt. e2e-writer |
