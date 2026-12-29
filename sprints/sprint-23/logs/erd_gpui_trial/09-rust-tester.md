# rust-tester — SP-23/erd_gpui_trial — U3 (viết trước) — vòng 1 — 2026-12-29
- Trạng thái: XONG
- Phản hồi log: `sprints/sprint-23/logs/erd_gpui_trial/08-rust-ui.md` (và `06-planner.md`)
- Tiếp tục từ: không có

## Cần xử lý
### Test cần lưu ý (rust-ui)
- Đường dẫn module theo plan: `erd::{Point, Extent, Rect}`, `erd::graph::{Graph, Edge, build_graph}`, `erd::layout::{LAYOUT_ENGINE, LayoutIssue, bounds, check_layout, layout_graph, node_size, row_center}`, `erd::selection::{Selection, Focus, fit, focus_foreign_key, focus_table}`, `erd::search::{ListRow, SearchIndex}`, `erd::table_node::{DETAIL_MIN_ZOOM, column_view, node_style}`, `erd::edge::{EdgeEnds, edge_ends, edge_style}`, `erd::canvas::{clamp_zoom, minimap_size, shows_minor_grid, visible_edges, visible_nodes, zoom_in, zoom_out}`. Trường phải `pub`; derive theo quy ước của plan.
- `tests/erd_layout.rs`: 4 test gọi `layout_graph` chỉ dùng `LAYOUT_ENGINE`. Chuỗi FK phải chạy trái sang phải; layout của `generate(1000, 1)` phải cho `check_layout` rỗng. 4 test này chưa được kiểm bằng bản tham chiếu (xem "Kết quả").

### Dòng chưa có test
- Từ `08-rust-ui.md`, đều cần cửa sổ hoặc `App` của GPUI (crate không bật test-support, tester chỉ ghi dưới `tests/`): phần vẽ của component (lớp nền co khi nhấn, ring focus, tooltip, spinner, icon co); `TitleBar`, `WindowControls` (kéo cửa sổ, thu nhỏ/phóng to/đóng); `set_app_theme`; `on_committed_change` (IME). Bỏ qua.
- U3 bước 4 (layout chạy nền, trạng thái đang tải, fit ban đầu), bước 7 (vẽ, tương tác, minimap, kéo), bước 8 (dựng element), bước 9 (chuyển 300 ms, `reduced_motion`, bấm nền bỏ chọn), bước 10 (`screen.rs`: danh sách ảo hoá, nút theme/cỡ, giữ bảng đang chọn khi đổi cỡ): cần cửa sổ GPUI. Chỉ phần hàm thuần có test; phần còn lại xác nhận bằng ảnh và số đo U4.

### Cần hỏi người dùng
- không có

## Kết quả
- Chế độ: viết trước, task U3. Không có RG (không symbol nào của app bị sửa).
- Chạy hẹp trên crate thật: `cargo test --locked --release --no-fail-fast --test erd_graph --test erd_layout --test erd_style --test erd_canvas --test erd_selection --test erd_search --test perf_erd` → exit 101, chỉ 4 lỗi E0432 và 15 lỗi E0433 (chưa có `erd` trong `erd_gpui_trial`). 41 test + 2 case PERF FAIL vì không biên dịch.
- Kiểm chính test: dựng bản tham chiếu tạm theo chữ ký của plan trong thư mục tạm ngoài repo → 37 passed; 4 test gọi `layout_graph` panic ở `todo!()` (bản tham chiếu không cài layout, nên chỉ chứng minh 4 test đó biên dịch được); 2 case PERF bị ignore ở debug. `cargo clippy --tests -- -D warnings` exit 0; `rustfmt` đã chạy trên file mới. Thư mục tạm đã xoá và đã `cargo clean -p erd-gpui-trial --profile dev` để artifact của bản tham chiếu không lẫn vào crate thật.
- Theo chế độ viết trước: không chạy `verify`, không chạy lại test U1, U2; không sửa file test U1, U2.
- `s3b-check recheck`: đã chạy.

### Test viết trước
| Test | Mã | Cũ | Mới |
|---|---|---|---|
| `erd_graph`: 7 test `u3_b1_*` (FK ghép, danh sách cột lệch, FK tới bảng thiếu, cột lạ, tự trỏ và unicode, schema rỗng, schema sinh) | U3 b1 | không có | FAIL |
| `erd_layout`: `u3_b2_node_size_follows_column_count_without_even_rounding`, `u3_b2_row_center_of_header_and_rows`, `u3_b2_layout_of_empty_graph_is_empty`, `u3_b2_layout_runs_left_to_right_in_every_ui_size`, `u3_b2_layout_handles_cycles_self_references_and_separate_parts` | U3 b2 | không có | FAIL |
| `erd_layout`: 7 test `u3_b3_*` (`bounds`, chồng nhau, khoảng cách dòng, khoảng cách lớp, mỗi cặp một lỗi, liên thông bắc cầu và thứ tự, layout 1000 bảng) | U3 b3 | không có | FAIL |
| `erd_style`: `u3_b5_node_style_by_zoom_and_selection`, `u3_b5_column_view_key_label_weight_and_colors` | U3 b5 | không có | FAIL |
| `erd_style`: `u3_b6_only_the_selected_fk_is_highlighted_and_labelled`, `u3_b6_edge_ends_sit_on_the_column_rows_of_both_sides`, `u3_b6_edge_ends_use_edge_direction_not_node_order` | U3 b6 | không có | FAIL |
| `erd_canvas`: 2 test `u3_b7_*` (zoom, lưới phụ, cỡ minimap) | U3 b7 | không có | FAIL |
| `erd_canvas`: 3 test `u3_b8_*` (node và cạnh trong khung nhìn) | U3 b8 | không có | FAIL |
| `erd_selection`: 7 test `u3_b9_*` | U3 b9 | không có | FAIL |
| `erd_search`: 5 test `u3_b10_*` | U3 b10 | không có | FAIL |
| `perf_erd`: `perf_u3_01_graph_and_layout_of_2000_tables_within_1100_ms`, `perf_u3_02_one_search_in_2000_tables_within_5_ms` | PERF | không có | FAIL |

### Cách hiểu plan khi viết assert
- Dung sai 1 px của `check_layout`: chấp nhận khoảng cách 39,5 và 119,5; báo lỗi ở 38 và 118.
- `LayerGap` của hai node trùng khoảng ngang có `gap` âm.
- `visible_edges` chỉ nới 20 px theo chiều ngang.
- `focus_foreign_key` dùng `margin` 1/22 theo plan (plan ghi chưa xác minh trên source React Flow; U4 bước 6 so ảnh).

### File đã thêm (dưới `tools/erd-gpui-trial/tests/`)
- `fixtures/mod.rs`, `erd_graph.rs` (7), `erd_layout.rs` (12), `erd_style.rs` (5), `erd_canvas.rs` (5), `erd_selection.rs` (7), `erd_search.rs` (5), `perf_erd.rs` (2).
