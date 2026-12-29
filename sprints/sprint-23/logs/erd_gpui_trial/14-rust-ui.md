# rust-ui — SP-23/erd_gpui_trial — U4 (§Làm nốt U4) — 2026-12-29
- Trạng thái: xong một phần (U4 chưa xong)
- Log đã đọc: 12-rust-ui.md, 13-planner.md

## Thiết kế
- `main.rs`: thêm `window_min_size`. Tooltip "Clear": nút xoá riêng trong `suffix` của `Input` (`cleanable` của crate không nhận tooltip).
- `scripts/measure-react.ps1`: build sẵn, mở app với APPDATA riêng, đo RAM cả cây, gọi mjs, dọn; chỉ dừng cây process do nó mở.
- `scripts/measure-react.mjs`: CDP, mở ERD, 3 kịch bản, ảnh.

## Đã làm
- Bước 1 xong: kích thước cửa sổ tối thiểu 1024x640 (`src/main.rs`); nút xoá riêng có tooltip "Clear" (`src/gc/inputs/field_input.rs`, `src/erd/screen.rs`); trích dẫn cổng 4 và đánh giá phần chưa dựng vào `REPORT.md`. `s3b-check verify --only ui`: fmt, clippy, test ĐẠT.
- Bước 2: viết `scripts/measure-react.ps1`, `measure-react.mjs`; build devtools ra `build/bin/bench`. Kết nối được; bước mở ERD 2000 bảng hết 180 s không thấy node nào. Ảnh `tools/erd-gpui-trial/out/react-error.png` chưa xem.
- Bước 3, 4, 5: chưa làm. Bước 6: cổng thiếu số ghi "chưa chấm".
- Lệnh gốc: `wails3 task windows:build` (s3b-check không có lệnh build).
- Container `db` do `s3b-check env up --profile db` mở vẫn đang chạy; DB `erd2000` còn trong `s3b-test-postgres`.

