# rust-tester — SP-23/erd_gpui_trial — U5 (bổ sung), RG-U5-03, RG-U16-01 — vòng 1 (viết trước) — 2026-12-30
- Trạng thái: XONG
- Phản hồi log: `sprints/sprint-23/logs/erd_gpui_trial/66-planner.md`
- Tiếp tục từ: `sprints/sprint-23/logs/erd_gpui_trial/65-rust-tester.md`

## Cần xử lý
- Cần hỏi người dùng: không có.
- `rust-ui` (ghi chú, không phải lỗi):
  - `status_dot` cao đúng `rem` 0,625 (8,75 / 10 / 11,25), không qua `even_px`, theo Hợp đồng U5.
  - `LoadingState` cần field để giữ trạng thái và `impl Default` bằng `new()`.
  - `Palette` thêm `status_on`, `status_off`, `warning_icon`; `tags_input` thêm `split_tags`, `typed_tags`.

## Kết quả

### Sửa test
- `tests/assets.rs`: viết lại `u16_b1_list_merges_both_sources_sorted_without_duplicates` theo case U16 b1 mới (chứa bộ mặc định và 4 icon, tăng chặt, mọi đường dẫn load được, thêm ngoài mặc định ≤ 60). Không so bằng đúng danh sách nữa.
- `tests/gallery_u5.rs` (file của log 65, chưa có code): sửa theo quyết định ở log 66, vì bản cũ đòi `status_dot` cao `even_px(rem 0,625)`, trái plan hiện tại.
  - `u5_b5_every_style_keeps_to_the_design_scales`: miễn điều kiện chiều cao chẵn cho riêng `status_dot`.
  - Thay `u5_b5_status_dot_is_a_0625rem_circle`, `u5_b5_warning_icon_is_1rem` bằng hai test mới bao trùm (thêm màu, mọi `VisualState`).

### Test viết trước (thêm ở lượt này, `tests/gallery_u5.rs`, nay 43 test)
| Test | Mã | PASS cũ / FAIL mới |
|---|---|---|
| `u5_b2_loading_state_default_equals_new` | U5 b2 bổ sung | FAIL mới |
| `u5_b4_add_tag_keeps_commas_inside_one_tag` | U5 b4 bổ sung | FAIL mới |
| `u5_b4_split_tags_adds_every_part_between_commas` | U5 b4 bổ sung | FAIL mới |
| `u5_b4_typed_tags_leaves_the_input_alone_until_a_tag_precedes_a_comma` | U5 b4 bổ sung | FAIL mới |
| `u5_b4_typed_tags_splits_once_a_tag_precedes_the_last_comma` | U5 b4 bổ sung | FAIL mới |
| `u5_b5_new_palette_tokens_match_the_mantine_colors` | U5 b5 bổ sung | FAIL mới |
| `u5_b5_status_dot_is_green_until_the_connection_is_lost` | U5 b5 bổ sung | FAIL mới |
| `u5_b5_warning_icon_is_yellow_on_a_transparent_background` | U5 b5 bổ sung | FAIL mới |

### Đã chạy
- `--test assets`: PASS 6/6, 0 skip (RG-U5-03 `u16_b1_*`, RG-U16-01 `rg_u16_01_*`).
- `--test gallery_u5`: exit 101, 13 lỗi biên dịch, đều là tên plan sẽ thêm (module, hàm, 3 field `Palette`, bin `erd-gpui-gallery`).
- Biên dịch thử với stub trên bản sao crate trong scratchpad (đã xoá): `cargo clippy --test gallery_u5 --test assets` không lỗi, không cảnh báo. Assert của `gallery_u5` chưa chạy được cho tới khi có code.
- `rustfmt --check` hai file test sạch; `s3b-check recheck` đã chạy.
- Không chạy `verify` (chế độ viết trước), nên chưa dùng `--base bcf8c200`.

### File
- `tools/erd-gpui-trial/tests/assets.rs`, `tools/erd-gpui-trial/tests/gallery_u5.rs`. Không sửa code production. Chưa viết U6–U9.
