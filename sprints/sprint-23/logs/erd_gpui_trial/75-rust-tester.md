# rust-tester — SP-23/erd_gpui_trial — U6 (bổ sung), U6 b1 màu (viết trước) — vòng 1 — 2026-12-30
- Trạng thái: XONG
- Phản hồi log: logs/erd_gpui_trial/73-rust-ui.md, 74-planner.md
- Tiếp tục từ: không có

## Cần xử lý

| Mã | Agent nhận | Chi tiết |
|---|---|---|
| U6 b1 màu | rust-ui | 6 test viết trước trong `tools/erd-gpui-trial/tests/gallery_u6.rs` (red): cần `pub fn parse_color`, `color_text`, `settle_color` trong `gc::inputs::field_input`. Tới khi có 3 hàm, cả file `gallery_u6` không biên dịch (E0432), nên `verify --only ui` sẽ FAIL ở cargo test. `link_color`, `FieldInput::color` chữ ký mới: không test được (cần window), theo plan |

## Kết quả

Ghi chú đầu vào: log 73 không có mục "Dòng chưa có test" hay "Hàm đã sửa". Phần (2) làm theo việc khớp khoá ở log 70 và mục "Sửa ở lượt này" của log 73 (các sửa đó thuộc phần vẽ).

### Phần bổ sung (chạy trước khi thêm ca màu)
- `--test gallery_u6`: 36 passed, 0 failed.
- `s3b-check verify --only ui --base bcf8c200`: ĐẠT (fmt, clippy, cargo test PASS). CẢNH BÁO "Test cũ không bị sửa": `DbProfilesErd.test.tsx`, `DbProfilesFilter.test.tsx` (có sẵn trên branch, lượt này không đụng).
- Test thêm: `u6_b3_each_password_error_shows_its_own_label` (PASS); `u6_b5_gallery_sources_read_only_keys_present_in_the_data` (PASS: key `gallery/{combobox,modals}.rs` đọc đều có trong `gallery-data.json`, 12 tháng, `weekdays` bắt đầu từ Chủ nhật).

### Test viết trước

| Test | Mã | PASS cũ / FAIL mới |
|---|---|---|
| `u6_b1_parse_color_accepts_hex_of_3_4_6_8_digits_with_an_optional_hash` | U6 b1 màu | FAIL (E0432) |
| `u6_b1_parse_color_keeps_the_alpha` | U6 b1 màu | FAIL (E0432) |
| `u6_b1_parse_color_rejects_everything_else` | U6 b1 màu | FAIL (E0432) |
| `u6_b1_color_text_writes_back_what_was_read` | U6 b1 màu | FAIL (E0432) |
| `u6_b1_settle_color_keeps_valid_or_blank_text_whatever_was_picked` | U6 b1 màu | FAIL (E0432) |
| `u6_b1_settle_color_replaces_wrong_text_with_the_picked_color` | U6 b1 màu | FAIL (E0432) |

- Lỗi biên dịch chỉ là 3 tên trên. Kỳ vọng và kiểu của 6 test đã chạy thử với stub tạm (6 passed), file tạm đã xoá.
- Thêm ngoài plan (cùng luật hợp đồng): `#f008` giữ alpha; `#f00 `, `ééé`, 7 và 9 chữ số → None; kênh màu của `#3b82f6` đúng byte.
- Case cũ giữ nguyên. `rustfmt --check` PASS; đã chạy `s3b-check recheck`.

### Không test được
- Coverage: `cargo llvm-cov` chạy lỗi ("failed to merge profile data: not found *.profraw files"), không có số %.
- Vẽ, sự kiện của Combobox, các modal, toast (gồm sửa id nút toast ở log 73): cần window/render.

### File đã đổi
- `tools/erd-gpui-trial/tests/gallery_u6.rs`
