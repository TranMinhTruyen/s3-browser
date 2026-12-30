# rust-ui — SP-23/erd_gpui_trial — U6 (ô Color) — vòng 2 — 2026-12-30
- Trạng thái: XONG (code, verify); còn thử tay (M1)
- Phản hồi log: `74-planner.md`, `75-rust-tester.md`

## Thiết kế
- U6 b1 màu: `parse_color`, `color_text`, `settle_color` (thêm, thuần, theo plan); `link_color` nối hai chiều, `preview_typed` là chiều chữ -> bảng; `FieldInput::color(input, picker)`, vẽ ở `color_line` để `control` không quá 50 dòng.
- `write_text` (thêm): "set_value rồi phát Change", dùng 3 chỗ (`settle_on_blur`, `link_color` x2).
- Gallery: ô khoá có state riêng vì `Input::disabled` ghi vào `InputState`.

## Kết quả
- File: `gc/inputs/field_input.rs`, `gallery/combobox.rs`, `COMPONENTS.md` (lý do dòng `Combobox`; dòng `Color`; giờ, phút, giây). Không thêm crate, không sửa test.
- `s3b-check verify --only ui --base bcf8c200`: ĐẠT (fmt, clippy, test PASS). `cargo test --release`: 315/315 PASS, gồm 6 test "U6 b1 màu". `cargo build --release --locked`: đạt, không cảnh báo.
- Cảnh báo "Test cũ không bị sửa" (`DbProfilesErd.test.tsx`, `DbProfilesFilter.test.tsx`): có sẵn, không do lượt này.
- Lỗi tự tìm thấy và đã sửa: ô chữ `Text` trong gallery dùng chung `InputState` với ô khoá (pill) nên bị khoá theo; ô khoá nay có state riêng.

## Xem tay
- Máy đang khoá (`LockApp` ở foreground): CHƯA thử tương tác nào.

## Cần xử lý
| Mã | Agent nhận | Chi tiết |
|---|---|---|
| M1 | rust-ui / verifier | Thử khi màn hình mở. Ô số: `-1.5` từng phím; `a` không vào; `-` rồi rời ô -> rỗng; `007` rồi rời ô -> `7`. Ô màu: `#f00` -> ô đỏ, rời ô giữ `#f00`; `zz` rời ô -> `#ff0000`; chọn trong bảng -> chữ đổi; kéo thanh trượt -> chữ đổi, không giật; xoá hết chữ -> ô trống; ô khoá không gõ, không mở bảng. Gallery: gõ được vào ô `Text`. ERD `--tables 50`: ô tìm gõ thì hiện nút xoá; bấm thì ô rỗng, đủ bảng, con trỏ còn trong ô. |
