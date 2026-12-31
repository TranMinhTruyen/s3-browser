# rust-ui — SP-23/erd_gpui_trial — U9 bước 7 (a–e), RG-U9-01 — vòng 1 — 2026-12-31
- Trạng thái: XONG
- Phản hồi log: 124, 126
- Tiếp tục từ: không có

## Cần xử lý
- Chờ người dùng kiểm tay (U9 7e i, ii): mở `erd-gpui-gallery.exe --section mongo`, chế độ Cây, bấm nút thêm trường và nhấp đúp một giá trị; thử sáng/tối và 3 cỡ: cùng tâm dọc, không tràn dòng, chữ không bị cắt. Chưa thao tác cửa sổ để tránh chiếm chuột của người dùng, nên chưa có hai ảnh này trong `gt/out/`.

## Thiết kế
- U9 b7: `TreeLineStyle`, `line_style(theme)` (thuần, thay hằng `ROW_HEIGHT`) trong `mongo_tree.rs`; `style_xs`, `SelectInput::xs` dùng lại `style`. `line`, `add_form`, `editor_box` lấy số từ hai hàm này. Ước lượng +50 dòng.
  Vì sao: hợp đồng ở plan §Dữ liệu và chữ ký của U5–U9. `add_form` vốn đã dài hơn 50 dòng, chỉ thêm 3 dòng.

## Kết quả
- File sửa: `tools/erd-gpui-trial/src/gc/display/mongo_view/mongo_tree.rs`, `tools/erd-gpui-trial/src/gc/inputs/select_input.rs`; ảnh `report-images/components/mongo-{light,dark}-gpui.png`. Không thêm crate, không sửa test.
- `s3b-check verify --only ui`: fmt, clippy, test PASS (491/491). `gallery_u9` 57/57, `gallery_u5` 44/44. Cảnh báo "tests/gallery_u9.rs: sửa/xoá 1 dòng cũ" là thay đổi `use` của rust-tester (log 126).
- Build release `x86_64-pc-windows-msvc`, không feature measure: đạt, `tools/erd-gpui-trial/target/x86_64-pc-windows-msvc/release/erd-gpui-gallery.exe`.
- `gallery.ps1 -SkipReact`: 90 ảnh; chỉ hai ảnh mongo được đổi, ảnh khác đã chép lại từ `out/components-before/`. Hai ảnh mongo (cỡ vừa, sáng/tối) chụp ở chế độ Lưới, không cho thấy phần sửa.
- Đã rà lại: 2/2 file code đã đổi (đọc diff), không thấy lỗi.
- Giao diện: chưa xem tay phần dòng cây.
- RAM, độ mượt: không đo (ngoài yêu cầu).
- Dòng chưa có test: phần vẽ trong `line`, `add_form`, `editor_box`, `SelectInput::xs`/`render`.
- Hàm đã sửa: `line_style` (mới), `MongoTree::{line, editor_box, add_form}` và chỗ tính `sizes` (`mongo_tree.rs`); `style_xs`, `SelectInput::xs` (mới), `SelectInput::render` (`select_input.rs`).
