# planner — SP-23/erd_gpui_trial — U2–U4 (bước 3b) — vòng 1 — 2026-12-29
- Trạng thái: XONG
- Phản hồi log: `03-planner.md` (đề nghị chốt chữ ký U2–U4), `05-rust-ui.md` (kết quả kiểm API)
- Tiếp tục từ: không có

## Cần xử lý
Không có câu hỏi cho người dùng.

### Việc cho rust-tester
Chữ ký, giá trị, dung sai: `plan/erd_gpui_trial.md` §Dữ liệu và chữ ký của U2, U3, U4. Case: §Case mới. Viết test theo từng task, ngay trước khi giao task đó cho rust-ui. Giữ nguyên test của U1.

| File (`tools/erd-gpui-trial/tests/`) | Nội dung | Mã |
|---|---|---|
| `theme_tokens.rs` | `palette`, `nav`, `scales`, `radii`, `font_sizes`, `mix`, `fade`, `rem`, `even_px` | U2 b1–2 |
| `theme_kit.rs` | `AppTheme`, `kit_theme`, `apply_kit_colors` | U2 b3 |
| `component_style.rs` | `style` của mọi component, `icon_color`, `press_scale`, `title_bar::height`, `is_truncated` | U2 b4 |
| `erd_graph.rs`, `erd_layout.rs` | `build_graph`; `node_size`, `row_center`, `bounds`, `layout_graph`, `check_layout` | U3 b1–3 |
| `erd_style.rs` | `node_style`, `column_view`, `edge_style`, `edge_ends` | U3 b5–6 |
| `erd_canvas.rs`, `erd_selection.rs`, `erd_search.rs` | zoom, lưới, minimap, lọc khung nhìn; `fit`, `focus_*`; `SearchIndex`, `ListRow` | U3 b7–10 |
| `perf_erd.rs` | PERF-U3-01, PERF-U3-02, theo mẫu `perf_generate.rs` | U3 |
| `bench.rs` | `frame_intervals`, `summarize`, `scenario_name`, `write_json` | U4 b1 |

- Test layout chỉ gọi `LAYOUT_ENGINE`, không nêu tên `Shoal` hay `Dagre`: rust-ui đổi hằng này theo U3 bước 3 thì test không phải sửa.
- `kind_*` trong `design.css` trỏ tới biến Mantine: so với bảng ở §U2, không đọc từ CSS.

### Lưu ý cho rust-ui
- `Theme::change` gọi trước, `Theme::update` sau; gọi ngược thì bo góc, phông, màu vừa gán bị ghi đè.
- `node_style`, `column_view`, `edge_style` nhận `&Palette`: `render` gọi `palette` một lần mỗi khung hình.

### Báo cho orchestrator
Ba chỗ của U3 đã sửa cho khớp ERD React, vì R1 đòi giống hoàn toàn:
1. Bước 7: lưới 100 px luôn hiện, chỉ lưới 20 px ẩn khi zoom < 0,3.
2. Bước 9: chỉ tô đối tượng được chọn, không tô FK, bảng, cột liên quan.
3. Bước 10: danh sách và ô tìm gồm cả FK.

Chưa xác minh trên source, U4 bước 6 so bằng ảnh: lề mặc định 0,1 của React Flow (`focus_foreign_key`); nền 10%/15% của Badge `Light` (ERD không dùng Badge).

## Kết quả
- `plan/erd_gpui_trial.md`: thêm ba mục chữ ký; sửa D1, D4, §Khung component, §API component, bước của U2–U4, 10 dòng ở §Case mới. File vẫn vượt 25 KB theo Q16 = B.
- `plan/history.md`: thêm một dòng.
- Không đổi mã task, U5–U10, cổng dừng Q13, `plan.md`. Không chạy build hay test.
