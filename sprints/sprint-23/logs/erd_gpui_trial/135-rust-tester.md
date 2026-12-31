# rust-tester — SP-23/erd_gpui_trial — U9 bước 8 (viết trước), case U9 b7, b8 — vòng 1 — 2026-12-31
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-23/logs/erd_gpui_trial/133-planner.md
- Tiếp tục từ: không có

## Cần xử lý
không có

## Kết quả

### Test viết trước
| Test | Mã | Trên code hiện tại |
|---|---|---|
| `u9_b7_style_xs_is_the_small_select` (sửa: thêm `border`) | U9 b7/b8 | FAIL (assert: `border` là `input_border`, mong `line`) |
| `u9_b8_a_field_in_a_row_has_a_visible_border` (mới) | U9 b8 | FAIL (assert: trạng thái `default`, mong `line`) |
| `u9_b8_a_field_in_a_row_stands_out_from_the_row` (mới) | U9 b8 | FAIL (assert: viền trên nền `surface` sáng lệch 45, mong >= 75) |

`cargo test --locked --test gallery_u9` (debug): 56 pass, 3 fail (đúng ba case trên), 0 skip. `cargo clippy --test gallery_u9 -D warnings`: sạch. `rustfmt --check` file test: đạt. `s3b-check recheck`: đã chạy. Không chạy `verify`, không build release, không chạy gallery.

### Kịch bản hồi quy của plan
| Mã RG | Tên test | Kết quả trên code hiện tại |
|---|---|---|
| RG-U9-01 | `u9_rg_01_select_input_style_is_the_field_input_one`, các case cũ của `gallery_u9.rs` | PASS (`gallery_u5.rs` không chạy lượt này) |

### Không test được
- `add_form` (`mongo_tree.rs`) có vẽ khung ba ô theo `style_xs` hay không: phần vẽ. Kiểm bằng hai bảng `gallery.ps1 -MongoRow` của `rust-ui` (U9 8a, 8e).
- Nền hàng trong test được tính lại theo công thức của plan (`mix` với `surface`), không đọc từ `line` của cây; đổi độ đậm tô hàng ở `mongo_tree.rs` thì test này không bắt được.

### File đã đổi
- `tools/erd-gpui-trial/tests/gallery_u9.rs`: sửa `u9_b7_style_xs_is_the_small_select`, thêm hai case `u9_b8_*`, hàm phụ `channel_gap`, import `Hsla`, `Rgba`. Case khác không sửa.
