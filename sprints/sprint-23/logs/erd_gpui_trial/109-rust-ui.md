# rust-ui — SP-23/erd_gpui_trial — U8 bước 7 — 2026-12-30
- Trạng thái: XONG (code và kiểm tự động); năm phép thử giao người dùng
- Phản hồi log: sprints/sprint-23/logs/erd_gpui_trial/108-planner.md, 107-rust-ui.md

## Đã làm
- `tools/erd-gpui-trial/src/gallery/data_grid.rs`: thêm `toolbar` (ba nút `Gray` giữa tiêu đề và lưới chính).
- `tools/erd-gpui-trial/gallery-data.json`: thêm `add_row`, `remove_new_row`, `fit_columns`.
- Không sửa `gc/`, không sửa test, không thêm crate.

## Thiết kế
- `DataGridSection::toolbar` (thêm): vào là ba khoá chữ của JSON; ra là chèn/bỏ hàng ở vị trí 0 của `new_rows` qua `change`, hoặc gọi `DataGrid::fit_columns`; không có hàng mới thì không làm gì. Dùng lại `change` và `row()`.

## Kết quả
- `cargo check` và build release `erd-gpui-gallery` (`x86_64-pc-windows-msvc`): sạch.
- `gallery_u8`: 41/41 PASS.
- `s3b-check verify --only ui`: ĐẠT (fmt, clippy, test cả crate PASS). CẢNH BÁO "Test cũ không bị sửa" như log 107, không do lượt này.
- Chạy thử khởi động `--section data_grid --ready-file <file tạm>`: ghi được file, sau 8 giây còn chạy, không in lỗi; đã tắt đúng tiến trình này. Không có gallery nào khác đang chạy lúc build.
- Đã rà lại: 2/2 file đã đổi, không thấy lỗi.
- Giao diện: chưa xem tay (chưa nhìn thấy ba nút trên màn hình).

## Người dùng cần thử
Mở từ gốc repo: `tools/erd-gpui-trial/target/x86_64-pc-windows-msvc/release/erd-gpui-gallery.exe --section data_grid`. Ba nút nằm ngay trên lưới lớn.
1. Cuộn xuống và sang phải rồi bấm "Thêm dòng mới" → lưới nhảy về góc trên trái, trên đầu có một dòng mới màu xanh, ô đầu tiên của nó đang mở, gõ được ngay.
2. Đang gõ dở trong một ô của dòng cũ thì bấm "Thêm dòng mới" → chữ đang gõ vẫn nằm đúng dòng cũ (dòng đó nay lùi xuống một hàng), không chạy vào dòng mới.
3. Bấm "Thêm dòng mới" hai lần, nhấn Escape, kéo chọn một vùng ô, rồi bấm "Bỏ dòng mới" → mất một dòng mới, không còn ô nào được chọn.
4. Khi một ô của dòng mới đang mở, bấm "Bỏ dòng mới" → ô đóng lại, dòng đó mất, không báo lỗi.
5. Bấm "Tự vừa mọi cột" → các cột co giãn vừa chữ, cột chữ rất dài dừng ở một bề rộng tối đa, cửa sổ không bị đứng lâu.

Các điểm còn lại chưa thử: mục "Người dùng cần thử" của `107-rust-ui.md`.
