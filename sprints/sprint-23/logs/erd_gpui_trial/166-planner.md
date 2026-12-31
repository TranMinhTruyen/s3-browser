# 166 — planner — erd_gpui_trial
- Trạng thái: SẴN SÀNG
- Phản hồi: `165-rust-ui.md` (Báo cho planner, hai ý, U27)

## Cần xử lý
| Thứ tự | Agent nhận | Chi tiết |
|---|---|---|
| 1 | rust-tester | Viết case U27 b3 cho `split` trong `tools/erd-gpui-trial/tests/gallery_glass.rs` theo `U27.md` §Case mới. Trước khi có code, file không biên dịch: đó là red đúng. Các test khác giữ nguyên |
| 2 | rust-ui | Làm dòng "Còn lại" của `U27.md`: `split`, viền của hai lưới, khung JSON. Rồi đóng lại theo `dong-task.md`, chép đè hai exe bản `u27` |

Không mở app tới U28; test gọi exe cũng tính là mở app. Chạy theo `plan/erd_gpui_trial/dong-task.md`.

## Quyết định
1. **JSON: chọn (a)**, cho sửa `render` của `json_document_list.rs`. Đã đọc file: khung tô `p.chrome` đục (dòng 245), đúng như log 165. Người dùng đã chốt mọi phần kính theo Solis nên không chọn (b). Hộp của từng document vẫn đục, nên chữ JSON không đổi độ rõ.
2. **Viền bị che: sửa ngay**, không chờ B10, vì viền sáng ở góc trên trái là đặc trưng của Solis và app chỉ mở một đợt. Tách mặt kính thành thân (dưới nội dung) và viền (trên header, cột số).
   - `MongoGrid` có cùng lỗi mà log 165 chưa nêu: header, cột số, ô góc nền `p.chrome` đục. Sửa cùng cách.
   - Mỗi lưới thêm một `canvas`, không theo số hàng, ô. Tree và JSON không cần tách.
3. Khung lưới, cây, JSON giữ góc vuông như khi kính tắt.

## Điểm cần nhìn ở U28
Số hàng của JSON giờ nằm trên kính thay vì nền đục. Tính tay ở chỗ nền mẫu xấu nhất: số thường còn ≥ 4,5:1. Số có màu trạng thái giảm nhẹ so với kính tắt, ví dụ theme sáng: hàng mới 2,17 → 1,88, hàng đã sửa 1,71 → 1,49 (vốn đã thấp, theo màu của bản React; trạng thái còn có tooltip). Đã thêm vào B11.

## File đã sửa
`plan/erd_gpui_trial.md` (trạng thái U27), `plan/history.md`, và trong `plan/erd_gpui_trial/`: `U27.md`, `kinh.md`, `dot-cuoi.md`, `dong-task.md`, `tac-dong.md`.
