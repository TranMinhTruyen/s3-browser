# rust-ui — SP-23/erd_gpui_trial — U8 bước 8 — vòng 1 — 2026-12-31
- Trạng thái: DỪNG: BLOCKED, máy khoá màn hình khi đang đo bản "sau" (8e, 8f chưa xong; chưa XONG)
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
- Mở khoá màn hình rồi gọi lại `rust-ui` để làm nốt 8e, 8f và câu trong `REPORT.md`. Không cần sửa thêm code, trừ khi số đo vượt trần. Không phải lỗ hổng plan.

## Thiết kế
- U8b8: `rows.rs` thêm `GridRows { cols, len, text: String, ends: Vec<usize> }` với `new/len/is_empty/get` theo hợp đồng; bit cao nhất của `ends` là NULL. `get` đọc hai phần tử rồi cắt `text`, không cấp phát.
- `data_grid.rs`: `GridData.rows: Rc<GridRows>`, `value` gọi `self.rows.get(loaded, col)`. `gallery/data_grid.rs`: `generate` trả iterator.
- Vì sao: một bộ đệm chữ và một `usize` mỗi ô, không thêm crate. Ước lượng +55 dòng, 1 struct mới.

## Kết quả

### Code (8b–8d, đã xong)
- Mới: `tools/erd-gpui-trial/src/gc/display/data_grid/rows.rs`.
- Sửa: `src/gc/display/data_grid/{mod,data_grid}.rs`, `src/gallery/data_grid.rs`.
- Không file nào khác phải bọc `GridRows::new`. Không thêm crate.
- `cargo check --all-targets`: sạch. `s3b-check verify --only ui`: ĐẠT (fmt, clippy, test PASS; 503 test, 0 fail; `gallery_u8` 50/50, gồm 9 test `u8_b8`).
- Cảnh báo "Test cũ không bị sửa" (`gallery_u5.rs`, `gallery_u9.rs`): thay đổi có trong cây từ trước, task này không sửa test.
- Đã rà lại: 4/4 file, không thấy lỗi.

### 8a: bản "trước"
- Exe giữ ở `tools/erd-gpui-trial/out/u8-b8-before.exe`, build và chép trước khi sửa code.
- PWS MB, 3 lần, trung vị (lần 1, 2, 3):

| Trạng thái | Trước | Log 134 | Sau | Trần |
|---|---|---|---|---|
| Đứng yên | 101,3 (101,4 / 101,3 / 100,9) | 100,9 | chưa đo | 70 |
| Sau cuộn 5 s | 104,3 (104,3 / 104,1 / 104,7) | 105,2 | chưa đo | 75 |
| Sau cuộn 30 s | 104,3 (104,3 / 104,1 / 104,6) | 105,2 | chưa đo | 75 |
| Đỉnh khi cuộn | 110,8 (108 / 110,8 / 112) | 111,7 | chưa đo | 82 |
| 30 s sau "Tự vừa mọi cột" | 102,3 (102,4 / 102,3 / 102,1) | 102,1 | chưa đo | 73 |

- Thời gian CPU cuộn: chưa đo cả hai bản. Plan yêu cầu đo xen kẽ trước/sau, nên bản "trước" sẽ đo từ exe đã giữ.
- Lần đo "sau" dừng giữa chừng với `BLOCKED: screen locked`, không ghi số nào. Đã chờ thêm 9 phút, máy vẫn khoá.
- Không còn tiến trình gallery nào do lượt này mở.

### 8f: mới có một phần
Chỉ từ ảnh lần đo "sau" đầu tiên, chụp trước khi máy khoá (mục `data_grid`, sáng, cỡ vừa; đã tự xem):

| Dòng kiểm | Kết quả |
|---|---|
| Ô NULL hiện NULL, ô rỗng để trống | đạt |
| Cuộn tới hàng 100000 rồi về | đạt |
| "Tự vừa mọi cột" | đạt |
| Sửa ô giữa lưới rồi sửa lại, Ctrl+0 về NULL | chưa kiểm |
| "Thêm dòng mới", xoá và khôi phục dòng | chưa kiểm |
| Copy vùng có NULL, tiếng Việt, tiếng Nhật rồi dán | chưa kiểm |
| Lưới rộng cuộn ngang | chưa kiểm |

- `REPORT.md`: chưa thêm câu RAM (chưa có số "sau").
