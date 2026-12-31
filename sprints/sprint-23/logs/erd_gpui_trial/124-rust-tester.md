# rust-tester — SP-23/erd_gpui_trial — U9 — vòng 1 — 2026-12-31
- Trạng thái: DỪNG: chưa viết được test đỏ, plan chưa chốt tên nào để test chiều cao và vị trí trong dòng thêm trường
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
- B1 (planner rồi rust-tester) chốt tên để test được. Xem "Cần hỏi người dùng" câu 1.
- B2 (rust-ui) `tools/erd-gpui-trial/src/gc/display/mongo_view/mongo_tree.rs:764` (`add_form`, select ở 809-812). Mong đợi theo React (cỡ vừa): hàng 32px, hai ô 28px, ô chọn kiểu 30px (`size="xs"`), ✓ ✗ 18px, tất cả cùng tâm y=16. Thực tế (tính từ code): ô chọn kiểu 36px (`field_input::style`, 2.25rem; `SelectInput` không có tuỳ chọn cỡ) nên tràn hàng; hai ô 28px nhìn thấp hơn rõ, khoảng hở không đều.
- B3 (rust-ui) `mongo_tree.rs:548` (`line`): React có `padding-top: 1px` bù viền dưới (`MongoTree.module.css`, `.row`), GPUI thiếu nên tâm nội dung là 15,5 thay vì 16.
- B4 (rust-ui) `mongo_tree.rs:645` (`editor_box`, sửa giá trị tại chỗ trong cây): mong đợi khung cao 24px (1.5rem), căn giữa hàng (`.valueEditing`); thực tế 28 + 2x2 = 32px, chiếm cả hàng.
- B5 (rust-ui, nhỏ) cỡ chữ ô chọn kiểu: React xs là 12px, GPUI dùng sm 14px.

## Kết quả
### Test viết trước
Không có. Không file nào dưới `tools/erd-gpui-trial/tests/` bị thêm hay sửa; không chạy test, không chạy `recheck`.

Lý do:
- `testing.md` §TDD: tester: chỉ dùng tên plan đã chốt. U9 không có tên nào cho hình học của dòng thêm/sửa, `SelectInput` không có cỡ.
- API công khai hiện có đều đúng ở giá trị mặc định (`select_input::style` 36px khớp Select mặc định của React; `action_icon` Xs 18px khớp), nên assert lên chúng không đỏ đúng lý do.
- Không đo được layout thật từ `tests/`: cần feature `test-support` của gpui-kit (sửa `Cargo.toml`) và `debug_selector` trong code production.

### Số liệu React (suy từ CSS, chưa đo trong trình duyệt), dùng làm kỳ vọng khi viết test
Cỡ small / medium / large (px):

| Phần tử | rem | Cao |
|---|---|---|
| Hàng (`.row`, padding-top 1px, border-bottom 1px) | 2 | 28 / 32 / 36 |
| Ô "Tên trường" (rộng 8rem), ô "Giá trị" (co giãn) | 1,75 | 24,5 / 28 / 31,5 |
| Ô chọn kiểu (rộng 7rem, Mantine xs) | 1,875 | 26 / 30 / 34 (làm tròn chẵn như `Button` Xs) |
| Nút ✓, ✗ | 1,125 làm tròn chẵn | 16 / 18 / 20 |
| Khung sửa tại chỗ trong cây | 1,5 | 21 / 24 / 27 |

Khoảng cách ngang giữa các phần tử 0,25rem; mọi phần tử căn giữa theo trục dọc. Ở cỡ vừa, hở trên/dưới: hai ô 2/2, ô chọn 1/1, nút 7/7.

### Phạm vi grid / JSON
- Grid (`mongo_grid.rs`, `data_grid.rs` `editor_cell`): editor lấp đầy ô như React (`.editor {height:100%}`), đọc code không thấy lệch.
- JSON (`JsonDocumentList.tsx`): dùng `FieldInput` nhiều dòng, không có dòng thêm kiểu này.

## Cần hỏi người dùng
1. Chốt tên để viết được test đỏ cho dòng thêm/sửa?
   - Thêm vào plan hai tên rồi gọi lại rust-tester (Recommended): `select_input::style_sized(ControlSize, VisualState, &AppTheme) -> ComponentStyle` (kèm `SelectInput::size`; giữ nguyên `style` vì `gallery_u5.rs` đang dùng) và `mongo_tree::add_row_style(&AppTheme) -> AddRowStyle { row_height, padding_top, input_height, select_height, button_size, editor_height }`.
   - Không test tự động: rust-ui sửa theo bảng số ở trên, kiểm bằng gallery `--section mongo` (U9 bước 4, 5 vốn kiểm bằng gallery). Lưu ý luật test hồi quy cho hàm bị sửa sẽ không được đáp ứng cho phần này.
2. React cố ý cho ô chọn kiểu (30px) cao hơn hai ô nhập (28px) 2px. GPUI làm theo mức nào?
   - Giống React 30/28 (Recommended): React là chuẩn.
   - Cả ba cùng 28px: đều hơn nhưng lệch React.
