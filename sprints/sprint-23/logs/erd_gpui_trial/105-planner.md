# 105 — planner — erd_gpui_trial
- Trạng thái: SẴN SÀNG
- Phản hồi: `104-rust-ui.md` ("Báo cho planner"), `82-rust-tester.md` (câu hỏi về U8), người dùng thử chuột (a), (b), (d) cả ba đạt và mở lại U8

## Cần xử lý
| Thứ tự | Agent nhận | Chi tiết |
|---|---|---|
| 1 | rust-tester | U8, §Thứ tự chạy mục 5a: bỏ đúng dòng `#![cfg(any())]` ở đầu `gt/tests/gallery_u8.rs`, thêm hai dòng "U8 b3 bổ sung" (`style`) và "U8 b4 token" (`row_new`, `row_edited`) của §Case mới. Không đổi assert khác. Red đúng là lỗi không biên dịch vì thiếu `data_grid`, `row_new`, `row_edited` |
| 2 | rust-ui | U8 bước 1–6 tới khi `gallery_u8`, cả crate và `s3b-check verify --only ui` pass. Không sửa test. Log ghi kết quả từng điểm của bước 4 |
| 3 | rust-tester, rust-ui | U9 (test chỉ viết khi U8 xong) → U10 → 8b → 8c |

Trong lúc 1 và 2 đang làm, `cargo test` cả crate và `verify --only ui` fail là đúng dự kiến.

## Quyết định
- U23, M3 đóng: đứng yên cao nhất 93,3 MB, đỉnh zoom trung vị 108,5 MB, dưới mức phải dừng 110,7. Giữ câu `rust-ui` ghi thêm về lần vượt 110,4 trong `REPORT.md`: báo cáo đủ hơn, kết quả cổng 2 không đổi. Exe người dùng thử là bản `x86_64-pc-windows-msvc` do `measure-ram.ps1` build, tức bản đã đo.
- `style` của `DataGrid` mô tả ô dữ liệu thường; phần khác do component vẽ theo CSS. Hai assert có sẵn (`font_size`, `fg`) vẫn đúng.
- Các chỗ `rust-tester` tự chốt (vị trí hàm, kiểu `f32`, `fit_width`, `selected_rows`, các ca biên khi chọn, `target()` không vượt số dòng) khớp React nên đưa vào hợp đồng. `module_inception`, Alt+0 và phím cách cũng ghi vào đó.
- Tự vẽ lưới, không bọc `DataTable`: component của kit thiếu chọn ô rời và sửa ô, nên theo Quyết định 9 phải tự vẽ. `gt/COMPONENTS.md` đang ghi "bọc", U8 sửa lại.
- Thêm hợp đồng prop của component (`GridData`, `GridEditHooks`...), trước đây plan không có. Dữ liệu đi qua `Rc` để không chép 100.000 dòng mỗi lần vẽ.
- Thêm token `row_new`, `row_edited`: màu xanh, vàng Mantine mà CSS của lưới dùng, chưa có trong `Palette`; `green` là màu nút, khác giá trị. Lấy từ `styles.css` của Mantine và `design.css:193-196, 290-293`.

## Rà U8 so với code sau U19–U23
- Không thấy xung đột: U22 đổi chuỗi của `schema` sang `SharedString`, còn `gc/` không import `schema`.
- Chưa có bằng chứng `--ready-file` của gallery còn chạy sau U19 → U8 bước 6 chạy thử một lần.
- Tôi chỉ đọc log và plan, không build hay chạy test.

## File đã sửa
- `plan/erd_gpui_trial.md`: §Thứ tự chạy mục 5, `Palette` và bảng Giá trị token, Hợp đồng U8, API component (bỏ `DataTable` và ví dụ 4), U23 (kết quả), U8, §Case mới, §Test cũ.
- `plan/history.md`: một dòng.
- `plan.md`: không cần sửa.
