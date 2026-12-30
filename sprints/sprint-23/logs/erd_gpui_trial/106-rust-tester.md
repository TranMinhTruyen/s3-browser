# rust-tester — SP-23/erd_gpui_trial — U8 viết trước, bổ sung — 2026-12-30
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-23/logs/erd_gpui_trial/105-planner.md
- Tiếp tục từ: 82-rust-tester.md

## Cần xử lý
- Cho rust-ui (U8): code tới khi `gallery_u8` (41 test) và cả crate pass, không sửa test. Các lưu ý ở `82-rust-tester.md` (module `pub`, `module_inception`, `target()`, Alt+0, phím cách) đã vào hợp đồng U8.
- Cho rust-ui (U8): `style` được so cả 64 tổ hợp `VisualState`, 2 theme, 3 cỡ; chỉ `selected` (`bg`) và `focused` (`border`, `border_width`) được làm đổi kết quả.

## Kết quả
- Chế độ: Sprint viết trước (U8). Không sửa code production.
- `tools/erd-gpui-trial/tests/gallery_u8.rs`: bỏ dòng `#![cfg(any())]`; thêm 2 test; thêm import `ComponentStyle`, `rem`, `assert_transparent`, `hex`; rustfmt xếp lại thứ tự import. Assert cũ không đổi.

| Test | Mã | Code cũ | Code mới |
|---|---|---|---|
| `u8_b3_style_changes_only_with_selected_and_focused` | U8 b3 bổ sung | chưa có | FAIL (không biên dịch) |
| `u8_b4_row_state_tokens_match_the_mantine_colors` | U8 b4 token | chưa có | FAIL (không biên dịch) |

- `cargo test --locked --release --test gallery_u8`: FAIL đúng dự kiến, 5 lỗi: 3 E0433 (`data_grid` chưa có), 2 E0609 (`row_new`, `row_edited` chưa có trên `Palette`). Không chạy được test nào, skipped: 0.
- Thân hai test mới đã kiểm kiểu bằng file test tạm với stub cùng chữ ký (biên dịch sạch, đã xoá file tạm).
- Không chạy `verify` (chế độ viết trước). Không có RG cho U8.
- `s3b-check recheck`: đã chạy.
