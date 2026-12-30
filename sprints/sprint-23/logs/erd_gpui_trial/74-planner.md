# 74 — planner — erd_gpui_trial
- Trạng thái: SẴN SÀNG
- Phản hồi log: `73-rust-ui.md` (U6: `Combobox` tự vẽ; ô `Color` không gõ được trong ô)

## Cần xử lý
| Mã | Agent nhận | Chi tiết |
|---|---|---|
| U6 b1 màu | rust-tester | Làm trước. Thêm vào `gt/tests/gallery_u6.rs` các ca ở dòng "U6 b1 màu" của §Case mới (`parse_color`, `color_text`, `settle_color`). Case đã viết giữ nguyên |
| U6 | rust-ui | Làm sau lượt trên. Sửa `gt/src/gc/inputs/field_input.rs` và `gt/src/gallery/combobox.rs` theo phần ô `Color` trong §Dữ liệu và chữ ký của U6. Thử tay các ca ô màu ở dòng Test của U6, cùng lượt với M1 của log 73 |
| U6 | rust-ui | Sửa `gt/COMPONENTS.md`: lý do ở dòng `Combobox` (kit có `menu_width`; lý do đúng là màu, bo góc của dòng theo theme chung và nút xoá không nhận tooltip); dòng `Color` và dòng giờ, phút, giây ở phần khác React |

## Quyết định
1. `Combobox`: giữ bản tự vẽ, modal ngày giờ dùng nó cho giờ, phút, giây. Không sửa code, không thêm case.
   - Quyết định 9: kit thiếu một mục là tự vẽ. `gpui-component` 1.2.0 lấy nền và bo góc của dòng từ theme chung (`searchable_list/item.rs:107-125`), `clear_button` không nhận tooltip.
   - Plan U6 bước 4 chỉ đòi "có danh sách thả". React (`TimePicker`, `withDropdown`) còn cho gõ số trực tiếp; bản thử chỉ chọn từ danh sách. Ghi là điểm khác React theo Q17.
2. `Color`: hợp đồng đúng, code phải sửa. Không hỏi người dùng vì không phải đánh đổi: React dùng `ColorInput`, gõ được trong ô, ở form kết nối S3 và form profile SQL; kit đủ API để ghép `Input` với `ColorPicker`.
   - Chỉ hiểu hex 3, 4, 6, 8 chữ số để giữ đơn giản; `rgb()`, `hsl()` ghi là khác React.
   - Bảng màu mở khi bấm ô màu, không mở khi focus ô chữ. Các điểm khác còn lại nằm trong plan.

## Chưa xác minh
- Hành vi React và kit đọc từ mã nguồn thư viện, chưa chạy thử.
- Cách nối hai state (`link_color`) chưa build; phần này chỉ thử tay được, không có unit test.

## File đã sửa
- `plan/erd_gpui_trial.md` (§Dữ liệu và chữ ký của U6, U6 bước 1 và dòng Test, §Case mới), `plan/history.md`. RG và phạm vi không đổi. File branch vượt trần 25 KB theo Q16 = B.
