# e2e-writer — SP-22/sql_editor_tools — VF-SET-01..05 — vòng 1 — 2026-12-22
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
không có

## Kết quả
- File: `sprints/sprint-22/verify/sql_editor_tools/scenario.md`, `verify.spec.mts` (biome, oxlint: sạch; chưa chạy Playwright).
- Case: auto-ui 5, manual 0. Docker profile: `db`.
- Lệch nhỏ so với bảng case, không đổi mong đợi: VF-SET-04 không cần DB (gợi ý từ khoá SQL); VF-SET-03 dùng PostgreSQL chỉ để đo chữ lưới, không có DB thì bỏ phần đó.
- Chưa phủ: tên encoding dài nhất có BOM ở 1024px (cần file qua hộp thoại native; ngoài bảng case).
- Ảnh không dùng hồ sơ SQLite để tránh lộ đường dẫn máy trên thẻ hồ sơ.
