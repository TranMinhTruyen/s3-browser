# 159 — planner — erd_gpui_trial
- Trạng thái: SẴN SÀNG
- Phản hồi: `157-planner.md` (Cần xử lý dòng 3), `156-rust-ui.md` (Sai ràng buộc khi chạy test)

## Cần xử lý
| Thứ tự | Agent nhận | Chi tiết |
|---|---|---|
| 1 | rust-tester | U26 (log 158): case không đổi. Chỉ chạy test theo `plan/erd_gpui_trial/dong-task.md` |
| 2 | rust-ui | U26 bước 0 → 6, rồi 8, đóng theo `dong-task.md`, không chạy `verify` |
| 3 | orchestrator | Trước U28 không gọi `s3b-check verify --only ui`, cũng không giao verifier cho branch này |

## Quyết định
1. Người dùng chốt: test tự động gọi exe, kể cả không mở cửa sổ, có tính là "mở app".
2. Trước U28 chỉ chạy `fmt`, `clippy`, build và 10 file test: `gallery_glass`, `gallery_tabs`, `gallery_u6`, `gallery_u7`, `gallery_u8`, `gallery_u9`, `field_input_u6`, `component_style`, `theme_kit`, `theme_tokens`. Đây là các file mà RG-U24-02, RG-U26-01, RG-U27-01 và case U26 cần, trừ `gallery_u5`.
3. Dời sang U28: `cli`, `cli_inputs`, `ram`, `schema_sql`, `gallery_u5` (có test gọi exe, log 153, 156) và các file test còn lại. Bỏ cả file, không dùng `--skip`.
4. U28 bắt đầu bằng `s3b-check verify --only ui` đầy đủ, ĐẠT rồi mới kiểm script và mở app.
5. U25 coi là đã đóng (log 156), không làm lại.

## Rủi ro
- Lỗi mà chỉ các file bị dời bắt được sẽ tới U28 mới lộ, nhất là phần không gọi exe của `gallery_u5` và `cli`.
- Danh sách 10 file dựa trên log 156, chưa có báo cáo điều tra riêng. `dong-task.md` bắt agent `grep` lại trước khi chạy.

## File đã sửa
`plan/erd_gpui_trial/dong-task.md` (mới), `kinh.md`, `dot-cuoi.md`, `hoi-quy.md` (RG-U24-02), `U25.md`, `U26.md`, `U27.md`, `U28.md`, `plan/history.md`. `plan.md`, `plan/erd_gpui_trial.md` không đổi.
