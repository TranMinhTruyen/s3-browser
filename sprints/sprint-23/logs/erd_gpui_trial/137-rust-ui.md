# rust-ui — SP-23/erd_gpui_trial — U9 bước 8 — vòng 1 — 2026-12-31
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-23/logs/erd_gpui_trial/133-planner.md, 135-rust-tester.md
- Tiếp tục từ: không có

## Cần xử lý
Không có.

Người dùng xem lại dòng thêm trường ở hàng đang chọn (sáng, tối): `erd-gpui-gallery --open mongo_add`, bấm vào dòng `_id`.

## Thiết kế
- `style_xs` (sửa): `style` trả `input_border` thì đổi thành `line`; trường khác giữ.
- `add_form` (sửa): nhận thêm `&Window`; closure `boxed(&Entity<InputState>, disabled)` vẽ khung theo `style_xs` cho ô tên, ô giá trị. `add_line` truyền `window` xuống.
- Không thêm hàm, kiểu, token, crate.

## Kết quả
- U9 8a–8f đã làm. 8d: `editor_box` không đổi. Scale màn hình: 1.
- Sửa: `src/gc/inputs/select_input.rs`, `src/gc/display/mongo_view/mongo_tree.rs`, `scripts/gallery.ps1`, `scripts/README.md`, `COMPONENTS.md`, `REPORT.md` (đều trong `tools/erd-gpui-trial/`).
- Theo mã: 8a bảng đỏ trên exe chưa sửa (`name`, `value` ở `mongo_add_selected` nền ô lệch hàng = 0); 8e đạt cả bốn ngay lần sửa đầu.
- `s3b-check verify --only ui`: ĐẠT (fmt, clippy, test PASS). Cảnh báo "Test cũ không bị sửa" ở `gallery_u5.rs`, `gallery_u9.rs` là phần tester sửa, không phải của tôi. Ba case đỏ của log 135 nằm trong lượt test này và pass.
- Giao diện: đã mở đủ 12 ảnh `mongo_add*` (sáng, tối, ba cỡ): ba ô cùng nền, cùng kiểu viền, tách rõ khỏi hàng; không ảnh đen, không tràn đường kẻ.
- RAM: không đo lại (plan 8f). Không còn process gallery nào đang chạy.
- Đã rà lại: 6/6 file; không có lỗi.
- Phần vẽ `add_form` chưa có unit test (kiểm bằng hai bảng dưới).
- Hàm đã sửa: `style_xs` (`select_input.rs`): viền thường là `line`. `add_form`, `add_line` (`mongo_tree.rs`): ô tên, ô giá trị có nền `input_bg`, viền theo trạng thái (kể cả focus), mờ theo `style.opacity` khi loại không có giá trị.
- Ảnh (không commit): trước `tools/erd-gpui-trial/out/mongo-row-before/`, sau `tools/erd-gpui-trial/out/mongo-row/` (mỗi nơi 18 ảnh).
- Log đã đọc: 133-planner.md, 135-rust-tester.md.

### Trước khi sửa (8a, "đỏ")
| ảnh | scale | phần tử | hở trên | hở dưới | nền ô lệch hàng | viền lệch hàng |
|---|---|---|---|---|---|---|
| mongo_add-light-small | 1 | name | 2 | 2 | 0 | 31 |
| mongo_add-light-small | 1 | value | 2 | 2 | 0 | 31 |
| mongo_add-light-small | 1 | type | 2 | 2 | 0 | 45 |
| mongo_add-light-small | 1 | ok | 6 | 6 | - | - |
| mongo_add-light-small | 1 | x | 6 | 6 | - | - |
| mongo_add_selected-light-small | 1 | name | 2 | 2 | 0 | 25 |
| mongo_add_selected-light-small | 1 | value | 2 | 2 | 0 | 25 |
| mongo_add_selected-light-small | 1 | type | 2 | 2 | 31 | 34 |
| mongo_add_selected-light-small | 1 | ok | 6 | 6 | - | - |
| mongo_add_selected-light-small | 1 | x | 6 | 6 | - | - |
| mongo_add-light-medium | 1 | name | 2 | 2 | 0 | 31 |
| mongo_add-light-medium | 1 | value | 2 | 2 | 0 | 31 |
| mongo_add-light-medium | 1 | type | 2 | 2 | 0 | 45 |
| mongo_add-light-medium | 1 | ok | 7 | 7 | - | - |
| mongo_add-light-medium | 1 | x | 7 | 7 | - | - |
| mongo_add_selected-light-medium | 1 | name | 2 | 2 | 0 | 25 |
| mongo_add_selected-light-medium | 1 | value | 2 | 2 | 0 | 25 |
| mongo_add_selected-light-medium | 1 | type | 2 | 2 | 31 | 34 |
| mongo_add_selected-light-medium | 1 | ok | 7 | 7 | - | - |
| mongo_add_selected-light-medium | 1 | x | 7 | 7 | - | - |
| mongo_add-light-large | 1 | name | 2 | 2 | 0 | 31 |
| mongo_add-light-large | 1 | value | 2 | 2 | 0 | 31 |
| mongo_add-light-large | 1 | type | 2 | 2 | 0 | 45 |
| mongo_add-light-large | 1 | ok | 8 | 8 | - | - |
| mongo_add-light-large | 1 | x | 8 | 8 | - | - |
| mongo_add_selected-light-large | 1 | name | 2 | 2 | 0 | 25 |
| mongo_add_selected-light-large | 1 | value | 2 | 2 | 0 | 25 |
| mongo_add_selected-light-large | 1 | type | 2 | 2 | 31 | 34 |
| mongo_add_selected-light-large | 1 | ok | 8 | 8 | - | - |
| mongo_add_selected-light-large | 1 | x | 8 | 8 | - | - |
| mongo_add-dark-small | 1 | name | 2 | 2 | 0 | 28 |
| mongo_add-dark-small | 1 | value | 2 | 2 | 0 | 28 |
| mongo_add-dark-small | 1 | type | 2 | 2 | 3 | 28 |
| mongo_add-dark-small | 1 | ok | 6 | 6 | - | - |
| mongo_add-dark-small | 1 | x | 6 | 6 | - | - |
| mongo_add_selected-dark-small | 1 | name | 2 | 2 | 0 | 27 |
| mongo_add_selected-dark-small | 1 | value | 2 | 2 | 0 | 27 |
| mongo_add_selected-dark-small | 1 | type | 2 | 2 | 23 | 27 |
| mongo_add_selected-dark-small | 1 | ok | 6 | 6 | - | - |
| mongo_add_selected-dark-small | 1 | x | 6 | 6 | - | - |
| mongo_add-dark-medium | 1 | name | 2 | 2 | 0 | 28 |
| mongo_add-dark-medium | 1 | value | 2 | 2 | 0 | 28 |
| mongo_add-dark-medium | 1 | type | 2 | 2 | 3 | 28 |
| mongo_add-dark-medium | 1 | ok | 7 | 7 | - | - |
| mongo_add-dark-medium | 1 | x | 7 | 7 | - | - |
| mongo_add_selected-dark-medium | 1 | name | 2 | 2 | 0 | 27 |
| mongo_add_selected-dark-medium | 1 | value | 2 | 2 | 0 | 27 |
| mongo_add_selected-dark-medium | 1 | type | 2 | 2 | 23 | 27 |
| mongo_add_selected-dark-medium | 1 | ok | 7 | 7 | - | - |
| mongo_add_selected-dark-medium | 1 | x | 7 | 7 | - | - |
| mongo_add-dark-large | 1 | name | 2 | 2 | 0 | 28 |
| mongo_add-dark-large | 1 | value | 2 | 2 | 0 | 28 |
| mongo_add-dark-large | 1 | type | 2 | 2 | 3 | 28 |
| mongo_add-dark-large | 1 | ok | 8 | 8 | - | - |
| mongo_add-dark-large | 1 | x | 8 | 8 | - | - |
| mongo_add_selected-dark-large | 1 | name | 2 | 2 | 0 | 27 |
| mongo_add_selected-dark-large | 1 | value | 2 | 2 | 0 | 27 |
| mongo_add_selected-dark-large | 1 | type | 2 | 2 | 23 | 27 |
| mongo_add_selected-dark-large | 1 | ok | 8 | 8 | - | - |
| mongo_add_selected-dark-large | 1 | x | 8 | 8 | - | - |
| mongo_edit-light-small | 1 | editor | 3 | 3 | - | - |
| mongo_edit-light-medium | 1 | editor | 4 | 4 | - | - |
| mongo_edit-light-large | 1 | editor | 4 | 4 | - | - |
| mongo_edit-dark-small | 1 | editor | 3 | 3 | - | - |
| mongo_edit-dark-medium | 1 | editor | 4 | 4 | - | - |
| mongo_edit-dark-large | 1 | editor | 4 | 4 | - | - |

### Sau khi sửa (8e, đạt)
| ảnh | scale | phần tử | hở trên | hở dưới | nền ô lệch hàng | viền lệch hàng |
|---|---|---|---|---|---|---|
| mongo_add-light-small | 1 | name | 2 | 2 | 0 | 255 |
| mongo_add-light-small | 1 | value | 2 | 2 | 0 | 94 |
| mongo_add-light-small | 1 | type | 2 | 2 | 0 | 94 |
| mongo_add-light-small | 1 | ok | 6 | 6 | - | - |
| mongo_add-light-small | 1 | x | 6 | 6 | - | - |
| mongo_add_selected-light-small | 1 | name | 2 | 2 | 31 | 83 |
| mongo_add_selected-light-small | 1 | value | 2 | 2 | 31 | 83 |
| mongo_add_selected-light-small | 1 | type | 2 | 2 | 31 | 83 |
| mongo_add_selected-light-small | 1 | ok | 6 | 6 | - | - |
| mongo_add_selected-light-small | 1 | x | 6 | 6 | - | - |
| mongo_add-light-medium | 1 | name | 2 | 2 | 0 | 255 |
| mongo_add-light-medium | 1 | value | 2 | 2 | 0 | 94 |
| mongo_add-light-medium | 1 | type | 2 | 2 | 0 | 94 |
| mongo_add-light-medium | 1 | ok | 7 | 7 | - | - |
| mongo_add-light-medium | 1 | x | 7 | 7 | - | - |
| mongo_add_selected-light-medium | 1 | name | 2 | 2 | 31 | 83 |
| mongo_add_selected-light-medium | 1 | value | 2 | 2 | 31 | 83 |
| mongo_add_selected-light-medium | 1 | type | 2 | 2 | 31 | 83 |
| mongo_add_selected-light-medium | 1 | ok | 7 | 7 | - | - |
| mongo_add_selected-light-medium | 1 | x | 7 | 7 | - | - |
| mongo_add-light-large | 1 | name | 2 | 2 | 0 | 255 |
| mongo_add-light-large | 1 | value | 2 | 2 | 0 | 94 |
| mongo_add-light-large | 1 | type | 2 | 2 | 0 | 94 |
| mongo_add-light-large | 1 | ok | 8 | 8 | - | - |
| mongo_add-light-large | 1 | x | 8 | 8 | - | - |
| mongo_add_selected-light-large | 1 | name | 2 | 2 | 31 | 83 |
| mongo_add_selected-light-large | 1 | value | 2 | 2 | 31 | 83 |
| mongo_add_selected-light-large | 1 | type | 2 | 2 | 31 | 83 |
| mongo_add_selected-light-large | 1 | ok | 8 | 8 | - | - |
| mongo_add_selected-light-large | 1 | x | 8 | 8 | - | - |
| mongo_add-dark-small | 1 | name | 2 | 2 | 3 | 163 |
| mongo_add-dark-small | 1 | value | 2 | 2 | 3 | 83 |
| mongo_add-dark-small | 1 | type | 2 | 2 | 3 | 83 |
| mongo_add-dark-small | 1 | ok | 6 | 6 | - | - |
| mongo_add-dark-small | 1 | x | 6 | 6 | - | - |
| mongo_add_selected-dark-small | 1 | name | 2 | 2 | 23 | 83 |
| mongo_add_selected-dark-small | 1 | value | 2 | 2 | 23 | 83 |
| mongo_add_selected-dark-small | 1 | type | 2 | 2 | 23 | 83 |
| mongo_add_selected-dark-small | 1 | ok | 6 | 6 | - | - |
| mongo_add_selected-dark-small | 1 | x | 6 | 6 | - | - |
| mongo_add-dark-medium | 1 | name | 2 | 2 | 3 | 163 |
| mongo_add-dark-medium | 1 | value | 2 | 2 | 3 | 83 |
| mongo_add-dark-medium | 1 | type | 2 | 2 | 3 | 83 |
| mongo_add-dark-medium | 1 | ok | 7 | 7 | - | - |
| mongo_add-dark-medium | 1 | x | 7 | 7 | - | - |
| mongo_add_selected-dark-medium | 1 | name | 2 | 2 | 23 | 83 |
| mongo_add_selected-dark-medium | 1 | value | 2 | 2 | 23 | 83 |
| mongo_add_selected-dark-medium | 1 | type | 2 | 2 | 23 | 83 |
| mongo_add_selected-dark-medium | 1 | ok | 7 | 7 | - | - |
| mongo_add_selected-dark-medium | 1 | x | 7 | 7 | - | - |
| mongo_add-dark-large | 1 | name | 2 | 2 | 3 | 163 |
| mongo_add-dark-large | 1 | value | 2 | 2 | 3 | 83 |
| mongo_add-dark-large | 1 | type | 2 | 2 | 3 | 83 |
| mongo_add-dark-large | 1 | ok | 8 | 8 | - | - |
| mongo_add-dark-large | 1 | x | 8 | 8 | - | - |
| mongo_add_selected-dark-large | 1 | name | 2 | 2 | 23 | 83 |
| mongo_add_selected-dark-large | 1 | value | 2 | 2 | 23 | 83 |
| mongo_add_selected-dark-large | 1 | type | 2 | 2 | 23 | 83 |
| mongo_add_selected-dark-large | 1 | ok | 8 | 8 | - | - |
| mongo_add_selected-dark-large | 1 | x | 8 | 8 | - | - |
| mongo_edit-light-small | 1 | editor | 3 | 3 | - | - |
| mongo_edit-light-medium | 1 | editor | 4 | 4 | - | - |
| mongo_edit-light-large | 1 | editor | 4 | 4 | - | - |
| mongo_edit-dark-small | 1 | editor | 3 | 3 | - | - |
| mongo_edit-dark-medium | 1 | editor | 4 | 4 | - | - |
| mongo_edit-dark-large | 1 | editor | 4 | 4 | - | - |
