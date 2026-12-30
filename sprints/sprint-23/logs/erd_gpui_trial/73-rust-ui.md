# rust-ui — SP-23/erd_gpui_trial — U6 — vòng 1 — 2026-12-30
- Trạng thái: XONG (code, verify); còn thử tương tác tay (M1)
- Phản hồi log: `72-rust-tester.md`, `70-rust-tester.md`
- Lượt trước bị cắt vì giới hạn lượt, chưa ghi log; lượt này rà và làm nốt.

## Thiết kế (ghi theo code đã có; bản gốc của lượt trước không còn)
- Hàm thuần: `accepts`, `shows_error`, `settle_number` (`field_input.rs`); `filter`, `dropdown_width` (`combobox.rs`); `button_variants`, `validate_export`, `validate_import`; `month_grid`, `parse_date_time`, `format_date_time`.
- Modal là entity giữ state, mở bằng `open_dialog`; khung chung ở `gc/modals/mod.rs` (`frame`, `divider`, `footer`, `paper`). Chữ truyền qua `*Labels`.
- Đổi so với `COMPONENTS.md` cũ (đã sửa bảng): `Combobox` tự vẽ thay vì bọc kit; giờ/phút/giây dùng `Combobox` của `gc/` thay vì `Select`.

## Sửa ở lượt này
- Bỏ import thừa `AppContext` (`gallery/modals.rs`).
- Lỗi tự tìm thấy: nút toast `Success` và `Warning` trùng id (cùng dài 7) -> id theo thứ tự.
- Toast thiếu cỡ chữ `sm` như `AppToaster.tsx`.
- 2 lỗi clippy `type_complexity` -> `ClearHandler`, `ConfirmHandler`.
- `COMPONENTS.md`: sửa 2 dòng nền U6, thêm "Điểm khác React của U6".
- Icon thêm vào `icon_assets!`: `FileDown`, `FileUp`. Không thêm crate phụ thuộc.

## Kết quả
- `s3b-check verify --only ui --base bcf8c200`: fmt, clippy, test PASS; ĐẠT. `cargo build --release --locked` đạt, không cảnh báo.
- Test: 307/307 PASS (gồm `gallery_u6`, `field_input_u6`). Không sửa test.
- Cảnh báo "Test cũ không bị sửa" (`DbProfilesErd.test.tsx`, `DbProfilesFilter.test.tsx`): có sẵn trên branch (log 70), không do lượt này.

## Báo cho planner
- `Combobox` không bọc `gpui_kit` như bảng nền trong `COMPONENTS.md` ghi trước đó; lý do không được lượt trước ghi lại, tôi chưa kiểm kit có làm được không.
- `FieldKind::Color` bọc `ColorPicker`: chữ tự do gõ trong bảng chọn, không gõ thẳng vào ô như Hợp đồng U6 ("Color nhận chữ tự do như React").

## Cần xử lý
| Mã | Agent nhận | Chi tiết |
|---|---|---|
| M1 | rust-ui / verifier | Màn hình máy bị khoá (`LockApp`) nên chưa thử tương tác: 4 ca gõ ô số (`-1.5`, `a`, `-` rồi rời ô, `007` rồi rời ô) và bước 2, 3 của nút xoá ô tìm ERD (`--tables 50`: gõ thì hiện nút; bấm thì ô rỗng, đủ bảng, con trỏ còn trong ô). Chạy khi màn hình mở. |

## Xem tay
- Chụp cửa sổ thật (khung đầu, không tương tác; ảnh ở thư mục tạm): gallery mở đủ `combobox` (dark/small), `confirm` (light/medium), `date_time` (dark/large), `export_profile` (light/small), `import_password` (dark/medium), `toast` (light/large). Chữ Việt/Nhật hiển thị đúng.
- ERD `--tables 50`, bước 1: ô tìm rỗng không có nút xoá. Đạt.
- 4 ca ô số, bước 2 và 3 nút xoá ERD: CHƯA thử (M1). Gửi message vào cửa sổ không có tác dụng khi màn hình khoá, không kết luận được gì.
- Thấy trong ảnh: ô `Color` chỉ là ô màu nhỏ, không có ô chữ (xem "Báo cho planner").
