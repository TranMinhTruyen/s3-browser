# 138 — planner — erd_gpui_trial
- Trạng thái: SẴN SÀNG
- Phản hồi: `134-rust-ui.md`; người dùng chọn "Nén dữ liệu lưới", gallery giữ 100.000 dòng

## Cần xử lý
| Thứ tự | Agent nhận | Chi tiết |
|---|---|---|
| 1 | rust-tester | Case U8 b8 và RG-U8-01 trong `gallery_u8.rs`: chỉ thêm, không sửa 39 test cũ. Đỏ vì chưa có `GridRows` |
| 2 | rust-ui | U8 bước 8 a–f. Làm 8a trước (build code hiện tại, giữ exe "trước", đo), rồi mới sửa code |
| 3 | người dùng | Xem lại mục `data_grid` (không được khác trước) và dòng thêm trường của cây mongo (U9 bước 8, log 137) |
| 4 | verifier, rồi reviewer | §Thứ tự chạy mục 6 |

## Quyết định
- Cấu trúc: `GridRows` trong `data_grid/rows.rs`, một `String` cho mọi ô và một `usize` mỗi ô (vị trí cuối; bit cao nhất là NULL). `GridData.rows` thành `Rc<GridRows>`.
- Dự tính: 16,4 MB chữ + 9,6 MB vị trí = khoảng 26 MB thay cho 60,5 MB; mục `data_grid` đứng yên khoảng 66 MB. Trần đặt 70 MB, đạt mức "khoảng 68 MB" người dùng đã chọn.
- Không chọn: `Option<Box<str>>` (chỉ bớt khoảng 9 MB); mỗi hàng một bộ đệm (nhiều cấp phát hơn, không đơn giản hơn); vị trí `u32` (bớt thêm khoảng 5 MB nhưng giới hạn cỡ dữ liệu).
- Ô NULL: `get` trả `None`, ô rỗng trả `Some("")`, như trước. Ô đang sửa, hàng mới, hàng xoá vẫn ở `GridEdit`; copy và `to_tsv` không đổi, vì chúng đọc qua `GridData::value`.
- Test cũ: không test nào phải sửa. `gallery_u8.rs` không dùng `GridData.rows`; khác với dự đoán "phải đổi test" ở log 134.
- Cuộn: `get` đọc hai số rồi cắt chuỗi, không cấp phát. Kiểm bằng thời gian CPU của cùng đoạn lăn, bản sau không quá 1,10 lần bản trước.
- Đánh đổi: dữ liệu chỉ đọc sau khi dựng. Khi app thật tải thêm trang thì phải dựng lại hoặc thêm hàm nối; bản thử chưa có nơi nào nối trang nên không làm.
- Không poll: người dùng không thấy gì khác, không thêm crate, phạm vi không đổi.

## Chưa xác minh
- Số 26 MB và 66 MB là tính từ số đo của log 134, chưa đo trên code mới.
- Nơi dùng `GridData.rows` ngoài `data_grid/` và `gallery/data_grid.rs`: báo cáo không liệt kê. Bước 8d để trình biên dịch chỉ ra và có luật dừng.
- Ngưỡng 1,10 lần cho CPU cuộn chưa có số đo dao động; có một lần chạy lại.
- Copy cả cột 100.000 dòng vẫn chép tạm nhiều lớp chuỗi như log 134 nêu; không nằm trong lựa chọn của người dùng nên không đổi.
- Planner không build, không chạy test hay gallery.

## File đã sửa
- `plan/erd_gpui_trial.md`: §Thứ tự chạy mục 5d, bảng ảnh hưởng, §Dữ liệu và chữ ký của U5–U9 (phần U8), U8 (bước 8 mới, ngân sách RAM, đo cuộn, test, tiêu chí xong), case U8 b8, RG-U8-01, test được phép sửa, checklist verifier, checklist review.
- `plan.md`: cột RG của branch. `plan/history.md`: một dòng.
