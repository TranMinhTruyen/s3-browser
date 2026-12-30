# rust-tester — SP-23/erd_gpui_trial — M2 bổ sung + U8 viết trước — vòng 1 — 2026-12-30
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-23/logs/erd_gpui_trial/81-rust-ui.md, 79-rust-ui.md
- Tiếp tục từ: không có

## Cần xử lý
- Cho bên gọi: `81-rust-ui.md` không có mục "Dòng chưa có test"; đã phủ logic mới `gc::mix`.
- Cho rust-ui (U8): module `data_grid::{data_grid, selection, edit}` phải `pub`; `data_grid::data_grid` sẽ dính clippy `module_inception`, cần `allow` ở `mod.rs`.
- Cho rust-ui (U8): `target()` không được trả chỉ số vượt số dòng, cột sau `set_count` kể cả khi con trỏ còn trong lưới mà anchor đã ra ngoài (test `u8_b1_the_target_never_points_past_the_new_count`; React và plan chỉ xét con trỏ, ở Rust sẽ panic khi đọc dữ liệu).
- Cho rust-ui (U8): `key_action` gộp Alt vào `modifier` nên không phân biệt được Alt+0 với Ctrl+0 (plan: "0" chỉ nhận với Ctrl, Meta) → component không được gọi với Alt+0. Phím cách phải truyền `" "` (ký tự), không phải tên `"space"`.

## Kết quả
### Phần 1: M2 bổ sung
- `tools/erd-gpui-trial/tests/unit/gc.rs` (mới, 3 test `m2_mix_*`), 3 dòng nối ở cuối `src/gc/mod.rs`.
- `cargo test --lib`: 3 passed. `s3b-check verify --only ui --base bcf8c200` (trước khi thêm test đỏ): ĐẠT. Cảnh báo "Test cũ không bị sửa" ở hai file `DbProfiles*.test.tsx` là thay đổi có sẵn, không phải của lượt này.

### Phần 2: U8 viết trước
| Test (`tests/gallery_u8.rs`, 39 test) | Mã | Code cũ | Code mới |
|---|---|---|---|
| `u8_b1_*` (chọn ô, cột, hàng, mũi tên, chuột phải, đổi số dòng, TSV) | U8 b1 | chưa có | FAIL (không biên dịch) |
| `u8_b2_*` (`key_action`, `should_save`, `can_edit`, `GridPicker`) | U8 b2 | chưa có | FAIL (không biên dịch) |
| `u8_b3_*` (`should_load_more`, `fit_width`, `clip`, `visible_range`, `style`) | U8 b3, PERF-U8-01 | chưa có | FAIL (không biên dịch) |

- `cargo test --test gallery_u8`: 3 lỗi E0433 `data_grid` chưa có. Thân test đã kiểm kiểu với stub đúng chữ ký ở scratchpad (biên dịch sạch).
- Không có RG nào riêng cho U8. `cargo test` cả crate sẽ fail tới khi U8 xong.
- Chỗ test tự chốt vì plan không ghi: `to_tsv` ở `selection.rs`; `style`, `should_load_more` ở `data_grid.rs`; `offset`, `viewport` của `visible_range` là `f32`; `fit_width` = ceil(đo / tỷ lệ) + 17, kẹp 48..600 (theo `DataGrid.tsx`); `selected_rows` của vùng ô là hàng con trỏ (theo React).
- `style`: plan không nói mô tả phần tử nào của lưới nên chỉ assert `font_size` = sm và `fg` = `ink`.
- `tools/s3b-check recheck`: đã chạy.

### Không test được
- `gc::ease`: trường của `Transition` là private. Phần vẽ, chuyển động của `SwitchInput`, `CheckBoxInput`, `SegmentedControl`: cần cửa sổ, kiểm bằng gallery.
- U8 kiểm bằng gallery: bước 4; Tab qua biên sang dòng kế; thêm hàng mới → cuộn đầu, mở ô (0, 0); mục "Restore row" khi mọi hàng chọn đã xoá; kéo cột không hẹp hơn 48; không có nút khi `can_pick` false; ảo hoá cột có bề rộng khác nhau. Hợp đồng không có hàm thuần cho các mục này.
