# U8 bước 8: nén dữ liệu lưới — SP-23/erd_gpui_trial

- Phần của [U8.md](U8.md); chữ ký ở file đó.

  8. XONG (log 139–143, cả 8a–8g). Nén dữ liệu lưới (người dùng chọn). Mỗi ô đang là một `Option<String>` riêng nên 100.000 × 12 ô chiếm 60,5 MB cho 16,4 MB chữ; một bộ đệm chữ cộng một `u32` mỗi ô còn khoảng 21 MB. Người dùng không thấy gì khác. Gallery giữ 100.000 dòng. File: `gc/display/data_grid/rows.rs` (tạo), `gc/display/data_grid/{mod,data_grid}.rs`, `gt/src/gallery/data_grid.rs`, `gt/REPORT.md` (sửa). Không đổi `edit.rs`, `selection.rs`, `Cargo.toml`, `gallery-data.json`.
     a. XONG (log 139–141): **Trước khi sửa code Rust**: build release từ code hiện tại, chép exe gallery thành `gt/out/u8-b8-before.exe` (exe đang bị cửa sổ khác giữ → như bước 6: `CARGO_TARGET_DIR` riêng, không tắt cửa sổ đó).
     b. XONG (log 139–141): `rows.rs`: `GridRows` theo §Dữ liệu và chữ ký của U5–U9; `mod.rs` thêm `pub mod rows;`.
     c. XONG (log 139–141): `data_grid.rs`: `GridData.rows` là `Rc<GridRows>`; nhánh cuối của `GridData::value` là `self.rows.get(loaded, col)`.
     d. XONG (log 139–141): `gallery/data_grid.rs`: `generate` trả iterator của `Row` (bỏ `collect`), để 100.000 hàng không cùng nằm trong RAM; lưới chính dựng bằng `GridRows::new(<số cột>, generate(&samples, ROWS))`, `wide_data` bằng `GridRows::new(WIDE_COLUMNS, rows)`.
     e. Build release, đo lại như a, ghi cột "sau" cạnh cột "trước".
     f. Mở exe mới `--section data_grid`, ghi log đạt hay không từng dòng: ô NULL hiện chữ NULL, ô rỗng để trống; cuộn tới dòng 100.000 và về; sửa một ô ở giữa lưới rồi sửa lại, Ctrl+0 ra NULL; `Thêm dòng mới`, xoá và khôi phục hàng; copy vùng có NULL, chữ Việt, Nhật, dán ra đúng; `Tự vừa mọi cột`; lưới rộng cuộn ngang. Sau đó `REPORT.md` §Component đã chuyển, ngay dưới bảng có dòng `data_grid`, thêm một câu: RAM đứng yên của mục `data_grid` trước và sau, 100.000 dòng × 12 cột, kèm số của log.
     g. XONG (log 143): Vị trí cuối của ô từ 8 byte xuống 4 byte (a–f đã xong; bản dùng `usize` đo đứng yên 70,9 MB, log 141). `NULL_BIT` và `ends` là `u32`; đứng yên 67,6 MB (trần 70), cả bốn trạng thái đạt.
- **Ngân sách RAM** (bước 8), 100.000 dòng × 12 cột, Private Working Set, MB:
  | Trạng thái | Thao tác | Trước (log 134) | Trần sau |
  |---|---|---|---|
  | đứng yên | mở `--section data_grid`, không chạm | 100,9 | 70 |
  | sau khi cuộn | đọc 5 s và 30 s sau thao tác cuộn | 105,2 | 75 |
  | đỉnh khi cuộn | số lớn nhất trong lúc cuộn | 111,7 | 82 |
  | sau `Tự vừa mọi cột` | đọc 30 s sau khi bấm | 102,1 | 73 |
  - Dự tính đứng yên sau 8g khoảng 66 MB (70,9 đo ở log 141, trừ 1.200.000 ô × 4 byte); trần 70 gồm dao động giữa các lần đo.
  - Cách đo như log 134: exe release thường, cửa sổ 1280x800, theme light, cỡ medium, mỗi lần một process mới, 3 lần, trung vị, đọc theo process id. Thao tác cuộn: lăn 300 + 100 nấc, kéo thanh cuộn dọc tới hàng cuối và về nhiều lần, kéo ngang hết 12 cột, lăn dọc lưới rộng. Trước và sau dùng **cùng một script**, cùng máy, cùng phiên. Chỉ tắt process do mình mở. Máy khoá, không thao tác được cửa sổ → ghi BLOCKED.
  - Vượt trần ở bất kỳ trạng thái nào sau 8g → dừng, "Báo cho planner" kèm bảng số.
- **Đo cuộn** (bước 8): thời gian CPU của process (user + kernel, đọc trước và sau) cho đúng đoạn lăn 400 nấc với khoảng nghỉ cố định giữa các nấc, chạy xen kẽ trước, sau, 5 lượt mỗi exe. Trung vị của bản sau không quá 1,10 lần bản trước. Vượt → chạy lại một lần 5 lượt; vẫn vượt → dừng, "Báo cho planner".
