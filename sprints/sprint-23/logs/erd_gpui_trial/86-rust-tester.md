# rust-tester — SP-23/erd_gpui_trial — U19, U20 viết trước; RG-U19-01, RG-U20-01, RG-U20-02 — vòng 1 — 2026-12-30
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
- Cho rust-ui (U19): RG-U19-01 còn một nửa chưa chạy được: sau bước 1 phải chạy `cargo test` ở cả hai kiểu (thường và `--features measure`). `u19_b3_*` chỉ có ở bản thường (`#[cfg(not(feature = "measure"))]`).
- Cho rust-ui (U19): `u19_b3_*` chạy binary thật với `--schema-stdin public` và stdin rỗng, nên `check_measure` phải được gọi trước khi đọc stdin (bước 3); stderr đúng nguyên câu ở §Dòng lệnh, mã thoát 1.
- Cho verifier/reviewer: `verify` có thể cảnh báo "Test cũ không bị sửa" cho `erd_style.rs`, `erd_selection.rs`, `gallery_u8.rs`; cả ba thuộc §"Test cũ được phép sửa" (xem dưới).

## Kết quả
### Test viết trước (`tools/erd-gpui-trial/tests/ram.rs`, mới)
| Test | Mã | Code cũ | Code mới |
|---|---|---|---|
| `rg_u19_01_parse_keeps_measure_flags` | RG-U19-01 | PASS | chưa biên dịch |
| `rg_u20_01_node_style_keeps_colors_and_border_widths` | RG-U20-01 | PASS | chưa biên dịch |
| `rg_u20_02_minor_grid_appears_at_the_same_zoom` | RG-U20-02 | PASS | chưa biên dịch |
| `u19_b2_measure_flags_need_a_build_that_can_measure` | U19 b2 | chưa có | FAIL (không biên dịch) |
| `u19_b2_other_flags_run_in_every_build` | U19 b2 | chưa có | FAIL (không biên dịch) |
| `u19_b3_normal_build_refuses_to_measure_before_reading_the_schema` | U19 b3 | chưa có | FAIL (không biên dịch) |
| `u20_b1_minor_grid_has_its_own_threshold` | U20 b1 | chưa có | FAIL (không biên dịch) |
| `u20_b2_header_text_is_hidden_below_four_pixels` | U20 b2 | chưa có | FAIL (không biên dịch) |
| `u20_b4_columns_appear_at_a_later_zoom` | U20 b4 | chưa có | FAIL (không biên dịch) |

- PASS cũ của RG: chạy `ram.rs` khi mới chỉ có 3 test RG.
- `cargo test --locked --release --test ram` sau khi thêm test mới: exit 101, chỉ E0432 cho `check_measure`, `MINOR_GRID_MIN_ZOOM`, `HEADER_TEXT_MIN_PX`, `shows_header_text`; thêm một cảnh báo `unexpected cfg value measure` (hết khi U19 bước 1 khai báo feature).
- Thân test đã `cargo check` sạch với stub đúng chữ ký trên bản sao ở scratchpad (đã xoá).
- Exe cũ với `--schema-stdin public --ready-file` và stdin rỗng: exit 1 với `invalid schema metadata: ...`, không mở cửa sổ, nên `u19_b3_*` cũng fail về hành vi.

### Test cũ đã sửa theo plan
- `tests/gallery_u8.rs`: thêm đúng dòng đầu `#![cfg(any())]` (U8 tạm dừng).
- `tests/erd_style.rs` (`u3_b5_node_style_by_zoom_and_selection`): ngưỡng 0,3 / 0,29 thành `DETAIL_MIN_ZOOM` / `DETAIL_MIN_ZOOM - 0.01`. Bỏ `assert_px(DETAIL_MIN_ZOOM, 0.3)` vì thay số bằng tên hằng chỉ còn là so hằng với chính nó; giá trị hằng nay do `u20_b4_*` kiểm (> 0,3 và ≤ 0,6).
- `tests/erd_selection.rs` (`u3_b9_focus_table_*`): cùng cách thay, thêm `use` `DETAIL_MIN_ZOOM`.
- Sau khi sửa, trên code hiện tại: `erd_style`, `erd_selection`, `erd_canvas`, `cli`, `bench`, `trace`, `positions` đều PASS (`gallery_u8` 0 test). `erd_canvas.rs` không sửa trong lượt này.

### Không test được
- U19 b1 (feature trong `Cargo.toml`), b4 (tách `measure_run.rs`): kiểm bằng build hai kiểu và `cargo tree`; b5–b7: script đo, số đo, tài liệu.
- U20 b3 (`node_renderer` bỏ `div` tên header): cần cửa sổ, kiểm bằng ảnh ở bước 7. b5, b6 và PERF-U20-01: số đo RAM.
- `measure-ram.ps1` thuộc file của rust-ui (U19 bước 5), lượt này không viết.

### Khác
- Không sửa code production. Không chạy `verify` (chế độ viết trước). `s3b-check recheck`: đã chạy.
