# 133 — planner — erd_gpui_trial
- Trạng thái: SẴN SÀNG
- Phản hồi: người dùng báo ô trên dòng thêm trường của cây mongo chìm vào nền hàng (sau log 132)

## Cần xử lý
| Thứ tự | Agent nhận | Chi tiết |
|---|---|---|
| 1 | rust-tester | Case U9 b8 trong `gallery_u9.rs`: sửa `u9_b7_style_xs_is_the_small_select`, thêm `u9_b8_a_field_in_a_row_has_a_visible_border`, `u9_b8_a_field_in_a_row_stands_out_from_the_row`. Cả ba phải đỏ trên code hiện tại |
| 2 | rust-ui | U9 bước 8 a–f. Làm 8a trước (mở rộng script, chạy trên exe chưa sửa để lấy bảng "đỏ"), rồi mới sửa code và build |
| 3 | người dùng | Đóng cửa sổ gallery trước khi `rust-ui` build. Sau đó xem lại dòng thêm trường ở hàng đang chọn, sáng và tối |
| 4 | verifier, rồi reviewer | §Thứ tự chạy mục 6 |

## Quyết định
- Nguyên nhân: `boxed` trong `add_form` (`mongo_tree.rs:812-824`) không đặt nền, viền `hairline`; `line` (`:608`) tô hàng đang chọn bằng `accent` 12%. Ô chọn kiểu có nền `input_bg` nhưng viền `input_border` cũng nhạt.
- Sửa: cả ba ô vẽ khung theo `style_xs`: nền `input_bg`, viền thường `line` thay cho `input_border`, viền khi focus `accent_fill`. `style_xs` chỉ có `add_form` dùng nên không ảnh hưởng ô chọn khác. Không thêm token.
- Focus: viền nhấn đến sẵn từ `style_xs`, cùng cách với ô chọn và các ô nhập khác của gallery; trước đây hai ô này không có.
- Khung sửa tại chỗ không đổi: đã có nền `surface` và viền nhấn 2 px (`:695-699`).
- Ảnh hiện có không tái hiện được lỗi vì `--open mongo_add` không chọn hàng. `-MongoRow` thêm ảnh có hàng đang chọn, bằng một lần bấm giả vào dòng `_id`.
- Không poll: hướng người dùng cần đã rõ, token sẵn có đáp ứng.

## Chưa xác minh
- Số dự tính (nền ô lệch 31 ở sáng, 23 ở tối; viền thấp nhất 83) tính tay từ token, chưa đo trên ảnh. Ngưỡng đặt thấp hơn: 20 và 75.
- Bấm giả để chọn hàng chưa thử trên cây mongo; đã dùng được cho kéo tab (log 132). Không được → `rust-ui` dừng và trả lại.
- Planner không build, không chạy test hay gallery.

## File đã sửa
- `plan/erd_gpui_trial.md`: §Thứ tự chạy mục 5d, `style_xs` ở §Dữ liệu và chữ ký của U9, U9 (bước 8 mới, test, tiêu chí xong), case U9 b7, U9 b8 (mới), test được phép sửa, checklist verifier.
- `plan/history.md`: một dòng. `plan.md` không đổi.
