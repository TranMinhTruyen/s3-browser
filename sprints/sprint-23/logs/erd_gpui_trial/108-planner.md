# 108 — planner — erd_gpui_trial
- Trạng thái: SẴN SÀNG
- Phản hồi: `107-rust-ui.md` ("Báo cho planner")

## Cần xử lý
| Thứ tự | Agent nhận | Chi tiết |
|---|---|---|
| 1 | rust-ui | U8 bước 7: ba nút ở gallery mục `DataGrid`. Chỉ sửa `gt/src/gallery/data_grid.rs`, `gt/gallery-data.json`. Build lại exe release; log có "Người dùng cần thử" gồm năm phép thử của bước 7 |
| 2 | người dùng | Kiểm tay danh sách của log 107 và năm phép thử mới, trên exe build ở việc 1. Không chặn việc 3; điểm không đạt → rust-ui sửa vào lúc không task nào khác đang chạy, xong trước U10 |
| 3 | rust-tester | Test U9 (`gt/tests/gallery_u9.rs`, case U9 b1–b3), chỉ bắt đầu khi việc 1 xong |
| 4 | rust-ui | U9 → U10 → mục 6 của §Thứ tự chạy |

## Quyết định
- Thêm nút ở gallery thay vì để task sau kiểm: U9 dùng component khác, không chạy qua `set_data` hay `fit_columns` của `DataGrid`, nên không task nào sau đó kiểm được hai điểm này. Lỗi là plan thiếu: bước 5 không có cách kích hoạt hai điểm mà bước 4 đòi.
- Không thêm phạm vi: hai hành vi đã có trong bước 4 và trong code (`data_grid.rs:311-354`); nút chỉ nằm trong cửa sổ mẫu, `gc/` không đổi. Không cần test mới.
- Phép thử "đang sửa dở mà thêm hàng" được thêm vì `set_data` có nhánh riêng cho nó (`data_grid.rs:316-319`) và chưa ai thử.
- Test U9 không chạy song song với việc 1: test chưa biên dịch được làm hỏng `cargo test` cả crate và `s3b-check verify --only ui` mà việc 1 phải chạy. Chắn bằng `#![cfg(any())]` thì tránh được, nhưng rust-tester không chạy được bước red cho tới khi việc 1 xong; việc 1 nhỏ nên không đáng.
- U9 không chờ người dùng kiểm tay: U9 chỉ dùng `GridSelection`, `GridEdit`, `key_action`, đều đã có test pass.
- U10 bước 1: trang React ở mục `data_grid` có cùng hàng nút, để cặp ảnh không lệch bố cục.
- "Xoá dòng" trong menu trên hàng mới không làm gì ở gallery (`gallery/data_grid.rs:95-105`), vì xoá hàng mới là việc của nơi dùng. Người dùng thử thấy vậy thì không phải lỗi.

## File đã sửa
- `plan/erd_gpui_trial.md`: §Thứ tự chạy mục 5, U8 bước 6, 7, dòng Test, tiêu chí xong, U10 bước 1, checklist verifier.
- `plan/history.md`: một dòng. `plan.md` không đổi.
- Tôi chỉ đọc log, plan và code, không build hay chạy test.
