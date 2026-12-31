# 125 — planner — erd_gpui_trial
- Trạng thái: SẴN SÀNG
- Phản hồi log: 124 (B1–B5)

## Cần xử lý
| Thứ tự | Agent nhận | Chi tiết |
|---|---|---|
| 1 | rust-tester | Case U9 b7, RG-U9-01 trong `tools/erd-gpui-trial/tests/gallery_u9.rs`; không sửa case có sẵn |
| 2 | rust-ui | U9 bước 7 (a–e): sửa B2–B5, build release, chụp ảnh |
| 3 | người dùng | Xem lại dòng thêm trường và ô sửa giá trị ở `erd-gpui-gallery.exe --section mongo`, trên exe build ở việc 2 |
| 4 | verifier, rồi reviewer | §Thứ tự chạy mục 6 |

## Quyết định
- B1: test được bằng hàm thuần. Khác tên tester đề xuất: `mongo_tree::line_style` chỉ giữ số chưa có ở nơi khác (chiều cao ô chọn và nút đã có trong `style` của chúng); `select_input::style_xs` thay cho `style_sized(ControlSize, ..)` vì bản thử chỉ dùng cỡ mặc định và xs. `select_input::style` giữ nguyên.
- B2–B5: vào U9 bước 7. B2 là nguyên nhân chính: ô chọn kiểu cao 36 px trong hàng 32 px, cạnh hai ô 28 px.
- Câu 2 của log 124 (30/28 hay bằng nhau) không hỏi: người dùng đã chốt React là chuẩn. Cái người dùng nhìn thấy là 36/28 tràn hàng, chưa phải 30/28 cùng tâm. Xem bản mới vẫn thấy lệch thì mới là câu hỏi thật.

## Chưa xác minh
- Số của React suy từ CSS (log 124), chưa đo trong trình duyệt.
- Tôi chỉ đọc code, chưa build hay chạy gallery.

## File đã sửa
- `plan/erd_gpui_trial.md`: §Thứ tự chạy mục 5d, §Dữ liệu và chữ ký của U9, U9 bước 7, test, tiêu chí, case U9 b7, RG-U9-01, test được phép sửa, checklist verifier.
- `plan/history.md`: một dòng. `plan.md` không đổi.
