# rust-tester — SP-23/erd_gpui_trial — U9 bước 7 — viết trước — 2026-12-31
- Trạng thái: XONG (đỏ đúng lý do)
- Phản hồi log: 124 (B1: plan đã chốt `line_style`, `style_xs`)
- Tiếp tục từ: 124

## Cần xử lý
- Không có. rust-ui làm U9 bước 7; khi có `TreeLineStyle`, `line_style` (`mongo_tree.rs`) và `style_xs` (`select_input.rs`) thì `gallery_u9.rs` mới biên dịch lại được.

## Kết quả
### Test viết trước (`tools/erd-gpui-trial/tests/gallery_u9.rs`)
| Test | Mã | Code cũ | Code mới |
|---|---|---|---|
| `u9_rg_01_select_input_style_is_the_field_input_one` | RG-U9-01 | PASS | phải PASS |
| `u9_b7_line_style_of_the_tree` | U9 b7 | FAIL (biên dịch) | |
| `u9_b7_style_xs_is_the_small_select` | U9 b7 | FAIL (biên dịch) | |
| `u9_b7_every_control_fits_inside_the_line` | U9 b7 | FAIL (biên dịch) | |

- Chạy trước khi thêm b7: `gallery_u9` 44 pass (43 case cũ + RG-U9-01), `gallery_u5` 54 pass.
- Sau khi thêm b7: `cargo test --locked --release --test gallery_u9` lỗi biên dịch, chỉ E0432 (`TreeLineStyle`, `line_style`) và E0425 (`style_xs`, 2 chỗ). Kiểm kiểu phần thân test b7 chỉ chạy được sau khi có ba tên này.
- Case cũ không sửa; thay đổi ngoài phần thêm cuối file chỉ là các dòng `use`.
- `rustfmt --check` file test: đạt. `s3b-check recheck`: đã chạy. Không chạy `verify` (viết trước).

### Không test được
- Phần nối vào `line`, `add_form`, `editor_box`, `SelectInput::xs`: phần vẽ, kiểm bằng ảnh ở 7e và reviewer đọc diff.
- RG-U9-01, phần chạy thật (ba ô chọn ở mục `inputs` không đổi cỡ): kiểm bằng gallery.
