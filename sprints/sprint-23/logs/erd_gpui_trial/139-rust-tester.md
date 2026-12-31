# rust-tester — SP-23/erd_gpui_trial — U8 bước 8 (case U8 b8, RG-U8-01) — vòng 1 — 2026-12-31
- Trạng thái: XONG
- Phản hồi log: `138-planner.md`
- Tiếp tục từ: không có

## Cần xử lý
không có

## Kết quả
### Test viết trước (`tools/erd-gpui-trial/tests/gallery_u8.rs`, chỉ thêm, không sửa case cũ)
| Test | Mã | Code cũ | Code mới (kỳ vọng) |
|---|---|---|---|
| 41 test có sẵn (`u8_b1..b4`) | RG-U8-01 | PASS (chạy trước khi thêm test) | giữ PASS |
| `u8_b8_rg_u8_01_tsv_of_rows_read_back_matches_the_source_rows` | RG-U8-01 | FAIL (E0432) | PASS |
| `u8_b8_reads_back_text_of_every_kind` | U8 b8 | FAIL (E0432) | PASS |
| `u8_b8_a_million_character_cell_does_not_shift_its_neighbours` | U8 b8 | FAIL (E0432) | PASS |
| `u8_b8_null_and_empty_stay_different_wherever_they_are` | U8 b8 | FAIL (E0432) | PASS |
| `u8_b8_short_rows_are_padded_with_null_and_long_rows_are_cut` | U8 b8 | FAIL (E0432) | PASS |
| `u8_b8_zero_rows_and_zero_columns` | U8 b8 | FAIL (E0432) | PASS |
| `u8_b8_indexes_outside_the_grid_are_none` (cả `row * cols` tràn số) | U8 b8 | FAIL (E0432) | PASS |
| `u8_b8_cells_share_one_text_buffer` | U8 b8 (một bộ đệm chữ, `get` trả lát cắt) | FAIL (E0432) | PASS |
| `u8_b8_a_hundred_thousand_rows_read_back_at_both_ends_and_the_middle` | U8 b8 | FAIL (E0432) | PASS |

- Đỏ: cả target `gallery_u8` không biên dịch, lỗi duy nhất `E0432 unresolved import erd_gpui_trial::gc::display::data_grid::rows` (vì vậy 41 test cũ cũng không chạy cho tới khi có `rows.rs`).
- Test mới đã chạy thử ngoài repo với một `GridRows` tham chiếu tạm và `selection.rs` thật: 9/9 PASS, nghĩa là assert thoả được.
- Plan ghi "39 test có sẵn"; thực tế file có 41. Không ảnh hưởng case nào.
- `GridData` của `data_grid` chỉ có `gallery/data_grid.rs` import ngoài module (grep); `rows` của `mongo_view`, `json_list` là kiểu riêng. `cargo check` ở bước 8d vẫn là nơi xác nhận.

### Không test được
- `GridData::value`, gallery (8d, 8f): hàm riêng, kiểm ở 8f theo plan.
- RAM, CPU cuộn (8a, 8e): đo bằng bảng số trong log.
- `GridRows::new` đọc từng hàng rồi bỏ và `shrink_to_fit`: field riêng, không quan sát được từ test; thuộc "Checklist review".

### File đã đổi
- `tools/erd-gpui-trial/tests/gallery_u8.rs` (+239 dòng, thêm một `use`); `rustfmt --check` đạt; đã chạy `s3b-check recheck`.
