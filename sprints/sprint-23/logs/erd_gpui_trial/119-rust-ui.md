# rust-ui — SP-23/erd_gpui_trial — U10 — vòng 1 (tiếp 118) — 2026-12-31
- Trạng thái: XONG
- Tiếp tục từ: log 118 (script, `main.tsx`, 30 cặp ảnh đã có; sửa U10c dở: `mongo_grid.rs` gọi `row_mark` chưa định nghĩa)
- Gọi Playwright trực tiếp qua `gallery.ps1` vì `s3b-check e2e` không có việc chụp gallery.

## Tiến độ
- [x] Thêm `row_mark` (`mongo_grid.rs`), `cargo build --release --locked` đạt
- [x] Chụp lại (`scripts/gallery.ps1`), xem đủ 30 cặp medium và 60 ảnh small/large. `tabs-dark-gpui.png` chụp ra đen, đã chụp lại
- [x] `REPORT.md` thêm mục "Component dùng chung" (không sửa phần năm cổng)
- [x] `s3b-check verify --only ui`: ĐẠT; fmt, clippy PASS; test 486/486

## Ghi chú
- Cảnh báo "Test cũ không bị sửa" (`tests/gallery_u9.rs`): rust-ui không sửa test ở vòng này.
- `gallery.ps1` có thể chụp trúng khung đen nếu cửa sổ chưa vẽ xong sau 1,5 s (gặp 1/90 ảnh); xem ảnh sau khi chạy.
- `frontend/gallery-tmp` không còn.
