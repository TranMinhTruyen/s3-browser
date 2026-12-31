# U9 bước 7, 8: dòng của cây và ô nhập — SP-23/erd_gpui_trial

- Phần của [U9.md](U9.md); chữ ký ở file đó.

  7. XONG (log 127, 132, cả 7a–7h). Căn giữa dòng của cây: hở trên = hở dưới giữa hai đường kẻ, cho dòng thêm trường và khung sửa tại chỗ. Bản đầu (log 127) vẫn lệch; đo trên ảnh người dùng gửi (medium, 100%), hở trên/dưới: ô chọn 1/0, ô nhập 2/1, nút 7/6. Nguyên nhân: hàng 32 px chỉ có viền dưới nên giữa hai đường kẻ còn 31 px (số lẻ), và `padding_top` 1 px đẩy nội dung xuống trong khi đường kẻ trên là viền của hàng trước, không nằm trong hàng này. File: `mongo_tree.rs`, `mongo_document_view.rs`, `gc/inputs/select_input.rs`, `gt/src/cli.rs`, `gt/src/gallery/{mod,mongo,modals}.rs`, `gt/scripts/{gallery.ps1,README.md}`, `gt/REPORT.md`. Số lấy từ `line_style`, `style_xs` ở §Dữ liệu và chữ ký của U5–U9:
     a. XONG (log 127): `line`: cao `row_height`, viền dưới `border_width`, **bỏ `.pt(..)`** và field `padding_top`.
     b. XONG (log 127): `add_form`: `SelectInput` gọi `.xs()`.
     c. XONG (log 127): `editor_box`: khung cao đúng `editor_height` **gồm cả** viền 2 px, `items_center`; `Input` bên trong cao `editor_height - 4`.
     d. XONG (log 127): `style_xs`: cao bằng ô nhập (28 ở medium, không còn 30 như React).
     e. XONG (log 127): Cách mở để chụp, không cần chuột: `cli.rs` thêm `OpenId::MongoAdd`, `MongoEdit` (cả `OPEN_IDS`, `GALLERY_USAGE`, mục mặc định `Section::Mongo`); `modals.rs` cho hai id vào nhánh không làm gì.
     f. XONG (log 127): `gallery.ps1` thêm `-MongoRow`: chỉ chụp `--open mongo_add`, `--open mongo_edit` × 2 theme × 3 cỡ bằng `Save-Shot` vào `gt/out/mongo-row/<id>-<theme>-<size>.png`, không chụp mục khác, không đụng `report-images/`.
     g. XONG (log 132). Build `cargo build --release --locked --target x86_64-pc-windows-msvc` ở `gt/`, chạy `gallery.ps1 -MongoRow` trên đúng exe đó. **Chỉ báo XONG khi**: scale 100% hay 200% → mọi dòng của bảng có hở trên = hở dưới và bằng số ở bảng kích thước nhân scale; scale lẻ (125%, 150%) → chênh không quá 1 điểm ảnh, ghi rõ scale. Tự mở xem đủ 12 ảnh: chữ trong ô nằm giữa ô, không bị cắt, không gì tràn đường kẻ; ảnh đen → chụp lại. Lệch → sửa trong bước này rồi đo lại; đã sửa một lần mà vẫn lệch → dừng, "Báo cho planner" kèm bảng số. Bảng 36 dòng và đường dẫn ảnh ghi vào log. Exe bị cửa sổ đang mở giữ, hoặc màn hình khoá → BLOCKED, nêu việc người dùng cần làm (đóng cửa sổ gallery, mở khoá); chỉ tắt gallery do script vừa mở, theo process id, không tắt theo tên; không báo XONG khi chưa có số đo.
     h. XONG (log 132): `REPORT.md` §Điểm khác khác, ngay sau dòng `mongo` thêm một dòng, ba cột: ảnh `mongo` (chế độ Cây, không có trong ảnh cặp đôi); điểm khác "Dòng của cây cao hơn React 1 px, ô chọn kiểu cao bằng ô nhập, để hở trên và hở dưới bằng nhau".
  8. XONG (log 137, cả 8a–8f). Ô trên dòng thêm trường tách khỏi nền hàng (người dùng coi việc ô chìm vào hàng là lỗi, ưu tiên hơn giống React). Nguyên nhân: khung `boxed` trong `add_form` không đặt nền nên lộ nền hàng (hàng đang chọn tô `accent` 12%), viền là `hairline` gần trùng nền đó. Ô chọn kiểu đã có nền `input_bg` nhưng viền `input_border` cũng nhạt. File: `gc/inputs/select_input.rs`, `mongo_tree.rs`, `gt/scripts/{gallery.ps1,README.md}`, `gt/COMPONENTS.md`, `gt/REPORT.md`. Không thêm token, không đổi `style`, `field_input::style`, `line`, `mongo_grid.rs`.
     a. XONG (log 137): **Trước khi sửa code Rust**, mở rộng `gallery.ps1 -MongoRow`. Bảng đỏ: nền ô của `name`, `value` lệch hàng 0, đúng lỗi đã báo.
     b. XONG (log 137): `style_xs`: viền theo §Dữ liệu và chữ ký của U9.
     c. XONG (log 137): `add_form` nhận thêm `window: &Window` (`visible_lines`, `add_line` truyền xuống).
     d. XONG (log 137): `editor_box` không đổi: đã có nền `surface` riêng và viền `accent` 2 px, không bị lỗi này.
     e. XONG (log 137, đạt cả bốn ngay lần đầu). Build release như 7g, chạy lại `gallery.ps1 -MongoRow`. **Chỉ báo XONG khi** đủ cả bốn:
        - Khoảng hở vẫn đạt điều kiện của 7g ở cả 66 dòng.
        - `mongo_add_selected`: nền ô lệch hàng ≥ 20 (dự tính sáng 31, tối 23) ở `name`, `value`, `type`.
        - `mongo_add` và `mongo_add_selected`: viền lệch hàng ≥ 75 ở ba ô (dự tính thấp nhất 83; ô đang focus có viền `accent_fill`, lệch nhiều hơn). Ở hàng không chọn, nền ô gần trùng nền bảng như mọi ô nhập khác của app, ô tách ra nhờ viền; không đặt ngưỡng nền ở đó.
        - Tự mở xem đủ 12 ảnh `mongo_add*`: ba ô cùng nền, cùng kiểu viền, nhìn ra ngay trên hàng; ảnh đen → chụp lại.
        Hai bảng (trước, sau) và đường dẫn ảnh ghi vào log. Đã sửa một lần mà chưa đạt, hoặc `PostMessage` không chọn được hàng → dừng, "Báo cho planner" kèm bảng số. Exe bị cửa sổ đang mở giữ, màn hình khoá → BLOCKED như 7g.
     f. XONG (log 137): Ghi điểm khác React.
