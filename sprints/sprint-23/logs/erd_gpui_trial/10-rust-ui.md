# rust-ui — SP-23/erd_gpui_trial — U3 (tiếp) — 2026-12-29

- Trạng thái: XONG
- Phản hồi log: 09-rust-tester.md

## Cần xử lý

(chưa có)

## Kết quả

- Phiên trước đã xong: `erd/{mod,graph,layout,search,selection,table_node,edge}.rs` (đã rà, đủ).
- Còn lại: `erd/canvas.rs`, `erd/screen.rs`, `pub mod erd;` trong `lib.rs`, mở cửa sổ trong `main.rs`, verify.

## Thiết kế

- `erd/canvas.rs`: hàm thuần (zoom, lưới, minimap, lọc phần tử trong khung nhìn) không phụ thuộc cửa sổ.
- `erd/screen.rs`: view GPUI `Screen` giữ schema, graph, rects, selection; layout chạy ở background executor; chỉ dựng phần tử từ dữ liệu đã tính.

## Kết quả cuối (thay cho phần "còn lại" ở trên)
- Xong: erd/canvas.rs, erd/screen.rs, lib.rs, main.rs (mở cửa sổ maximize). `s3b-check verify --only ui`: fmt, clippy, test PASS (104 PASS, 0 FAIL).
- LAYOUT_ENGINE đổi Shoal -> Dagre: Shoal fail u3_b3 (13 lỗi LayerGap với 1000 bảng).
- gc ActionIcon, ListRow nhận `impl Into<gpui_kit::assets::IconName>` (enum IconName của gpui-component thiếu Table2, Spline, ZoomIn, ZoomOut).
- Đầu cạnh dùng `EdgeAnchor::NodeSide{ratio = row_center / cao node}`, không dùng track_port (đúng cả với node ngoài màn hình).
- Chạy thử exe `--tables 200` 20 giây: không panic, không in lỗi. Giao diện chưa xem tay.
- Chưa làm/chưa kiểm: nút xoá trong ô tìm; kéo/cuộn trên minimap chưa kiểm crate có hỗ trợ; minimap hiện hay không chưa xem.

## API thiếu trong plan
gpui_kit::assets::IconName, FlowCanvas (set_appearance, set_selection, center_on, set_zoom, viewport_size), canvas_layer_painter, edge_style_resolver, edge_label_renderer, node_renderer, SceneSettings, EdgeAnchor, v_virtual_list (tra trong cargo registry).
