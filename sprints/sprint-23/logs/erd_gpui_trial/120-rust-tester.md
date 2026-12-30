# rust-tester — SP-23/erd_gpui_trial — U10 — vòng 1 — 2026-12-31
- Trạng thái: XONG
- Phản hồi log: 119-rust-ui.md
- Tiếp tục từ: không có

## Cần xử lý
không có

## Kết quả
Chế độ: bổ sung (task U10). Log 119 không có mục "Dòng chưa có test"; danh sách dòng lấy theo prompt, đối chiếu log 118 và `git diff`.

- `s3b-check verify --only ui --base bcf8c200`: ĐẠT. fmt, clippy, test PASS; 36 dòng `test result`, 487 pass, 0 fail, 0 ignored.
- Cảnh báo "Test cũ không bị sửa": 2 file test frontend, ngoài phạm vi lượt này (không đụng).
- `recheck`: đã chạy. Máy không có `cargo llvm-cov` nên không có số coverage.

### Test đã thêm
| Test | File | Kiểm gì | Kết quả |
|---|---|---|---|
| `u10_row_mark_follows_the_data_grid_colors_in_both_modes` | `tools/erd-gpui-trial/tests/unit/gc/display/mongo_view/mongo_grid.rs` | `row_mark`: Loaded không màu, New `row_new`, Edited `row_edited`, Deleted `red`, ở hai chế độ | PASS |

File nguồn chỉ thêm 3 dòng `#[cfg(test)]`/`#[path]`/`mod tests;` ở cuối `src/gc/display/mongo_view/mongo_grid.rs`.

### Không test được
Crate chưa bật `test-support` của `gpui-kit` nên test không dựng được `App`/`Window`.
- Cỡ chữ danh sách thả `Combobox` (`combobox.rs`): style đặt trong hàm vẽ.
- `.content` của toast (`app_toaster.rs::show_toast`): cần `Window`; cỡ chữ chỉ thấy khi vẽ.
- Màu lớp phủ (`theme/mod.rs::set_app_theme`): cần `App`; `apply_kit_colors` (hàm thuần) cố ý không gán `overlay`, test cũ đang giữ điều đó.
- Bỏ bóng modal (`modals/mod.rs::frame`): hàm private nhận `Dialog` của kit, không đọc lại được style.
- `icon_rem(1.5)` (`tab_frame.rs`, `search_input.rs`): gọi trong hàm vẽ; trường `icon_rem` của `ActionIcon` là private.
- Việc tô cả hàng và độ mờ 0.14 của `row_mark` ở ô (`mongo_grid.rs`): code vẽ.
Các dòng trên đã được `rust-ui` kiểm bằng cặp ảnh ở U10 (log 119); lượt này không xem lại ảnh.
