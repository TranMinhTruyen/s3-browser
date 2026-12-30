# rust-ui — SP-23/erd_gpui_trial — U9 (split_zone) — vòng 2 — 2026-12-30
- Trạng thái: XONG
- Phản hồi log: 116-rust-tester.md
- Tiếp tục từ: không có

## Cần xử lý
không có

## Thiết kế
- U9: `split_zone` (sửa) — vào: phần giờ; ra: như cũ; lỗi: `None` khi giờ lệch >= 24 hoặc phút lệch >= 60.
  Vì sao: dùng cùng cách chặn khoảng `digits(..).filter(..)` như `parse_time`. Ước lượng: +2 dòng, 0 hàm mới

## Kết quả
- Lỗi `split_zone` (log 116): đã sửa. Nguyên nhân: `digits` chỉ kiểm độ dài và chữ số, không chặn khoảng của độ lệch múi.
- File đã sửa: `tools/erd-gpui-trial/src/gc/display/mongo_view/mongo_value.rs`. Không thêm crate.
- Test viết trước → pass: toàn crate 486/486 (36 target), gồm `u9_b1_parse_input_date_rejects_impossible_zone`.
- `cargo check` (msvc): không lỗi, không cảnh báo. `s3b-check verify --only ui`: fmt PASS, clippy PASS, test PASS, kết luận ĐẠT. Cảnh báo "Test cũ không bị sửa" (`tests/gallery_u9.rs`, 33 dòng) là của tester, có từ trước lượt này (log 116).
- Đã rà lại: 1/1 file đã đổi trong lượt này; lỗi tự tìm thấy: không có.
- Giao diện: không đổi, chưa xem tay. RAM: không áp dụng.
- Hàm đã sửa: `split_zone` (`mongo_value.rs`) — độ lệch múi ngoài khoảng (giờ >= 24, phút >= 60) làm `parse_input` và đọc `$date` dạng chuỗi trả `None`.
- Log đã đọc: `sprints/sprint-23/logs/erd_gpui_trial/116-rust-tester.md`.
