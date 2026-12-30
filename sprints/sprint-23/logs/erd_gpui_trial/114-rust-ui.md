# rust-ui — SP-23/erd_gpui_trial — U7 b5, RG-U7-01 — vòng 1 — 2026-12-30
- Trạng thái: XONG
- Phản hồi log: `112-rust-tester.md`, `111-planner.md` (việc 3)
- Tiếp tục từ: không có

## Cần xử lý
- Không có lỗi hay "Báo cho planner". `cargo test` cả crate và `s3b-check verify --only ui` chưa chạy được vì `tests/gallery_u9.rs` chờ code U9 (đúng dự kiến).

### Người dùng cần thử (không chặn U9)
Mở từ gốc repo: `tools/erd-gpui-trial/target/x86_64-pc-windows-msvc/release/erd-gpui-gallery.exe --section tabs` (thêm `--theme dark`, `--size small|large`). Dải đầu tiên có tab cố định "Đối tượng".
1. "Bucket 1" đang chọn, chưa cuộn: chân giữa "Đối tượng" và "Bucket 1" cong liền, không đè lên chữ hay viền của "Đối tượng".
2. Chọn "Đối tượng": cạnh trái đi thẳng xuống khung nội dung, góc dưới trái liền.
3. Chọn lại "Bucket 1", lăn chuột nhẹ cho tab bị mép trái cắt: không có chân trái.
4. Kéo "Bucket 1" đổi chỗ rồi trả về: hình tab đang kéo và khoảng cách không đổi so với trước.
5. Hai dải dưới (3 tab, 1 tab): như trước.
6. Nếu mở được app React: so chân trái của tab đầu sau tab cố định. Theo code React thì chỉ còn khoảng 1 px (chưa xác minh trên app chạy); bản thử hiện đủ chân.

## Thiết kế
- U7 b5: `TabPlace`, `has_left_foot` (`sortable_tab.rs`), `fixed_gap` (`fixed_tab.rs`) theo hợp đồng; lỗi: không có. `Ctx` giữ `place: TabPlace` (mang `after_fixed`) thay vì bool; `tab()` nhận `&TabState` thay cho `x`.
  Vì sao: thêm `pos` làm tham số thì `tab()` có 5 tham số và quá 50 dòng. Ước lượng: +30 dòng, 2 hàm thuần.

## Kết quả
### Test viết trước
- `--test gallery_tabs`: PASS 5/5.
- `--test gallery_u7` (RG-U7-01): PASS 27/27.

### Kiểm tra
- `cargo fmt --check`, `cargo check`, `cargo clippy --lib --bins -D warnings`, `cargo build --release --locked` (target `x86_64-pc-windows-msvc`): đạt, không cảnh báo. Clippy không gồm test vì `gallery_u9.rs`.
- Exe đã build: `erd-gpui-gallery.exe`, `erd-gpui-trial.exe` trong `target/x86_64-pc-windows-msvc/release/`. Không chép sang `build/bin` (ERD không dùng dải tab).

### File đã đổi
- `tools/erd-gpui-trial/src/gc/tabs/{sortable_tab,fixed_tab,tab_frame}.rs`, `tools/erd-gpui-trial/COMPONENTS.md`.
- Đã rà lại: 4/4 file qua `git diff`; không tìm thấy lỗi.

### Giao diện
- Đã xem ảnh chụp cửa sổ thật, theme sáng và tối, cỡ small, medium, large. Ảnh ở `tools/erd-gpui-trial/out/u7-b5/` (không commit): `sheet-start.png`, `sheet-cut.png`, `sheet-fixed.png`, mỗi ảnh ghép 6 tổ hợp (nửa trái và nửa phải của dải nên có đường ghép ở giữa).
  - Tab cuộn đầu đang chọn: chân trái cong trong khe, không đè tab cố định.
  - Tab cố định đang chọn (dải đã cuộn một nấc): cạnh trái đi thẳng xuống khung.
  - Tab đang chọn bị mép trái cắt: không có chân.
  - Hai dải không có tab cố định: cạnh trái tab đầu vẫn thẳng như trước.
- Chưa thử tay: kéo tab.

### Hàm đã sửa
- `has_left_foot`, `TabPlace` (mới, `sortable_tab.rs`): chân trái theo hợp đồng.
- `fixed_gap` (mới, `fixed_tab.rs`): `(gap * 1.5).round()`.
- `FixedTab::render`: không còn chân trái.
- `tab`, `tab_row`, `strip_row`, `TabFrame::render` (`tab_frame.rs`): dùng luật mới và khoảng sau tab cố định mới.

### Dòng chưa có test
- Phần vẽ chân tab và khoảng sau tab cố định (kiểm bằng ảnh, theo plan).
