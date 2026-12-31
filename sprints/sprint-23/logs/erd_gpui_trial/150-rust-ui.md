# rust-ui — SP-23/erd_gpui_trial — U24 bước 10b, 10c — vòng 1 — 2026-12-31
- Trạng thái: XONG (10b xong; 10c xong phần không cần mở app, phần còn lại dồn sang đợt cuối)
- Phản hồi log: 149 (test viết trước đã pass)
- Tiếp tục từ: lượt 150 bị ngắt, chưa có log; code 10b đã sửa đủ trong cây làm việc, lượt này không sửa thêm code

## Cần xử lý
### Dồn sang đợt cuối sau U28
Người dùng yêu cầu không mở app, nên các mục sau của bước 10c chưa làm:
1. Bật rồi tắt công tắc "Kiểu kính" ở hai theme: thấy nền mẫu khi bật, nền cũ khi tắt, không vùng đen.
2. `gallery.ps1 -TabDrag`, `-MongoRow`: hai bảng như bước 1 (log 145).
3. Chụp ảnh ERD, so theo `kinh.md` §So ảnh ERD.
4. Đo RAM `buttons`, `data_grid` với `off`, `sample`, `-Label u24b`, chấm theo `kinh.md` §Ngân sách RAM (sáu mục còn lại lấy số log 148). Log chưa có bảng `u24b` (tiêu chí xong của U24).

### Test cần tester xem
- `verify` cảnh báo "Test cũ không bị sửa": `tests/gallery_u5.rs`, `tests/gallery_u9.rs` (mỗi file 2 dòng cũ); đã ghi ở log 148, không phải thay đổi của bước 10.

## Thiết kế
- U24 b10b: chỉ gỡ. `GlassMode` còn `Off`, `Sample`; bỏ `root_tint`, `glass_kind`, `SegmentedControl` "glass-kind", nhánh nền `Window` và `set_background_appearance`; `set_look(theme, mode, cx)`. Không thêm kiểu hay hàm.

## Kết quả
- File của bước 10b (gốc `tools/erd-gpui-trial/`): `src/cli.rs`, `src/theme/glass.rs`, `src/gallery/look.rs`, `src/gallery/mod.rs`, `src/bin/erd-gpui-gallery.rs`, `scripts/gallery.ps1`, `scripts/README.md`. Không thêm crate.
- Grep `src/`, `scripts/`, `tests/`: không còn `GlassMode::Window`, `root_tint`, `glass_kind`, `set_background_appearance`, `WindowBackgroundAppearance`. `"window"` chỉ còn trong danh sách giá trị sai ở `tests/gallery_glass.rs`.
- `cargo check`: không lỗi, không cảnh báo. `s3b-check verify --only ui`: ĐẠT (fmt, clippy, test PASS); 527 test pass, 0 fail. Build release xong.
- Test viết trước: `tests/gallery_glass.rs` 24/24 PASS (2 test đỏ ở log 149 đã pass).
- Đã rà lại: 7/7 file (đọc code hiện tại, đối chiếu từng dòng bước 10b); lỗi tự tìm thấy: không có.
- Giao diện: chưa xem tay (không mở app).
- Dòng chưa có test: `gallery/look.rs`, `glass_bar` và `sample_backdrop` trong `gallery/mod.rs`, `gallery.ps1`.
- Hàm đã sửa (`src/`): `parse_gallery` (`cli.rs`, `--glass` chỉ nhận `off|sample`); `set_look` (`gallery/look.rs`, bỏ tham số `window`); `Gallery::glass_bar` (chỉ còn công tắc), `Gallery::render` (nền `Off` hoặc nền mẫu) (`gallery/mod.rs`); xoá `root_tint` (`theme/glass.rs`).
