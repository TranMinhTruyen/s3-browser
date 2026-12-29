# rust-tester — SP-23/erd_gpui_trial — U11 b2 (viết trước) — vòng 1 — 2026-12-29
- Trạng thái: XONG
- Phản hồi log: `16-planner.md`
- Tiếp tục từ: không có

## Cần xử lý
- rust-ui: `tests/erd_rows.rs` import `erd_gpui_trial::erd::table_node::visible_rows`, chữ ký theo plan §Dữ liệu và chữ ký của U11.
- Không có "Lỗi cho rust-ui", không có "Cần hỏi người dùng".

## Kết quả
- Chế độ: viết trước, task U11 case b2. Case b4 (`quantize_font`) chưa viết, chờ log rust-ui ghi "cần test U11 b4". Không có RG.
- File thêm: `tools/erd-gpui-trial/tests/erd_rows.rs` (8 test). Không sửa test cũ, không sửa `src/`.
- Chạy hẹp: `cargo test --locked --release -q --test erd_rows` → exit 101, `error[E0432]: unresolved import erd_gpui_trial::erd::table_node::visible_rows`. Cả 8 test FAIL vì không biên dịch; thân test chưa được trình biên dịch kiểm kiểu.
- `rustfmt --check` trên file mới: đạt. Không chạy `verify`, không chạy lại test cũ (viết trước).
- `s3b-check recheck`: đã chạy.
- Ngoài case của plan: biên dòng chỉ chạm mép trên, mép dưới của khung không tính; đối chiếu khoảng trả về với vị trí hàng theo `row_center` (hàm cạnh đang dùng) ở 3 cỡ, zoom 0,3 / 0,73 / 1 / 1,005 / 2, `node_top` lẻ; bảng 1 cột.

### Không test được
- `node_renderer` (khoảng trống trước hàng đầu, chỉ gọi `column_view` cho hàng được dựng, cỡ node giữ nguyên): cần cửa sổ GPUI, kiểm bằng ảnh theo plan U11 §Test.
- U11 bước 1, 3, 5: số đo và báo cáo.

### Test viết trước
| Test (`erd_rows.rs`) | Mã | Cũ | Mới |
|---|---|---|---|
| `u11_b2_rows_of_a_node_at_the_top_edge` | U11 b2 | không có | FAIL |
| `u11_b2_rows_of_a_node_scrolled_above_the_view` | U11 b2 | không có | FAIL |
| `u11_b2_row_height_and_header_follow_zoom` | U11 b2 | không có | FAIL |
| `u11_b2_range_is_clamped_to_the_column_count` | U11 b2 | không có | FAIL |
| `u11_b2_no_visible_row_gives_an_empty_range` | U11 b2 | không có | FAIL |
| `u11_b2_rows_that_only_touch_the_view_edges_are_left_out` | U11 b2 | không có | FAIL |
| `u11_b2_range_matches_the_rows_that_edges_point_at` | U11 b2 | không có | FAIL |
| `perf_u11_01_a_200_column_table_never_builds_more_than_43_rows` | PERF-U11-01 | không có | FAIL |
