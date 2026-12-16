# verifier — SP-21/sql_mode_docs — D1–D5, RG-D1-01, RG-D2-01 — vòng 1 — 2026-12-16
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
- không có lỗi chặn. Ghi chú nhẹ:
  - `.github/scripts/release-notes.sh` cần biến `GITHUB_REPOSITORY` (set -u); trên Actions luôn có, chạy tay phải export.
  - Ảnh verify `erd_view/out/VF-ERD-04-01.png`: ghi chú số 2 đè nhẹ lên nhãn "ON UPDATE" (spec erd_view, không thuộc branch này).
  - Chương S3 có hai chỗ đổi ngoài ghi chú plan: gạch "Interface size" và "Medium" ở mục 10.1 (đã ghi ở log 004, khớp locale), link Troubleshooting #11 → #12.
## Kết quả
- `s3b-check verify`: ĐẠT (fe: tsc, oxlint, biome, knip, vitest 240 files / 5607 tests, console sạch; coverage BỎ QUA vì không có file FE production đổi).
- Ảnh: 7 ngôn ngữ x 44 png, tất cả 1920x1080; mọi ảnh dẫn trong user-guide (44/bản) và README (7/bản) tồn tại; `annotations.json` 44 khoá, đủ 7 ngôn ngữ; 7 PDF mới hơn user-guide.md, mục lục có 11.1–11.9.
- Nhãn UI: script tạm (scratchpad) so chữ in đậm chương 11, [Unreleased] CHANGELOG, README với mọi chuỗi locale cùng ngôn ngữ: CHANGELOG 0 lệch; chương 11 chỉ còn mục không phải nhãn (tên phím, câu dẫn, tên cột "Result 1"...) và dấu hai chấm full-width.
- RG-D2-01: README chỉ đổi dòng 24 + bảng ảnh; ARCHITECTURE chỉ đổi cây repo, mục 2.11, dòng build DLL; user guide chỉ thêm chương 11, các chỗ nêu trên. Bảng method 11 lệnh có đủ ở 7 bản, khớp `dispatch.rs`.
- release-notes.sh: 1.1.0-beta.20 (29 dòng) và 1.0.1 (17 dòng) exit 0; 1.1.0-beta.21, 1.0 exit 1.
- Playwright erd_view (hồi quy annotate.ts, playwright.config.ts): 16 passed; 32 ảnh `out/*.png` 1920x1080. Không sửa scenario.md.
<!-- end -->
