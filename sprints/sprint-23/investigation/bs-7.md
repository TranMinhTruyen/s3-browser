# Điều tra bổ sung #7 — U11 bước 8, ý 1–6 (chi phí vẽ ERD) — 2026-12-29

Ký hiệu: `JF/` = `jellyflow-0.21.0/src/`, `JK/` = `jellyflow-gpui-kit-0.21.0/src/shared/`, `GP/` = `gpui-0.3.0/src/` (cargo registry); `gt/` = `tools/erd-gpui-trial/`.
gt không bật `gpui-fast` (gt/Cargo.toml:12-13), nên bản áp dụng là gpui 0.3.0.

## Ý 1 — Minimap

| Dữ kiện | Vị trí |
|---|---|
| Mỗi lần paint dựng lại scene từ toàn bộ source rồi vẽ; không giữ gì giữa hai frame | JK/canvas/element.rs:995-1012, ~:1033 |
| Core có `build_minimap_scene_cached` nhưng kit không gọi | JF/scene/minimap.rs:559 |
| Scene duyệt mọi node (không cull viewport), rồi edge (đường thẳng tâm–tâm) tới `max_edges` | JF/scene/minimap.rs:~461-465 |
| Mặc định `show_edges=true`, `max_edges=Some(300)`; gt không đổi | JK/source.rs:65,69; gt/src/erd/screen.rs:864-883 |
| Vẽ: 1 quad mỗi node (+ accent); toàn bộ edge gộp 1 `PathBuilder` stroke, 1 `paint_path` | JK/paint/minimap.rs:45-145 (edge :116-126, node :96-110) |
| Tắt/giảm: `minimap_show_edges=false` (bỏ cả duyệt edge), `minimap_max_edges` | JK/source.rs:37,47,184; element.rs:999-1001 |
| `edge_width=0` chỉ bỏ vẽ, scene vẫn dựng | JK/paint/minimap.rs:117; JF/paint/style.rs:397-442 |
| Không thấy hook công khai để giữ ảnh minimap; chỉ có style resolver (node) và overlay painter | JK/canvas/mod.rs:659,666 |
| Bấm/kéo minimap **có** pan | JF/engine/pointer.rs:280,984,1395-1425; JF/engine/frame.rs:855-884 |
| Placement `Hidden`: không projection nên không dựng/vẽ, **không gọi overlay painter**, mất bấm/kéo và landmark a11y | JK/canvas/mod.rs:1042,1049; element.rs:792-820,995 |
| Tự vẽ thay: `MiniMapPaintContext` có `projection`, `panel_rect`, `frozen`, chỉ tồn tại khi minimap hiện; khi ẩn phải tự chiếu và tự pan | JK/node.rs:111-160 |

## Ý 2 — Edge trên canvas

| Dữ kiện | Vị trí |
|---|---|
| Mỗi frame vẽ từng edge trong plan | JK/paint/edges.rs:117-227; JK/paint/stroke.rs:393-~722 |
| Nhánh cubic native chỉ khi marker là None/Arrow (không dash, taper...); gt dùng `ArrowClosed` nên đi nhánh polyline: chuẩn bị, cắt run, build path, `paint_path` mỗi frame | stroke.rs:365-375, ~:590-720; gt/src/erd/screen.rs:855 |
| Mỗi edge = 1 path thân + 1 path mũi tên (thêm 1 nếu có halo) | JK/paint/markers.rs:62-97; stroke.rs ~:720 |
| Có culling theo viewport nới lề, và clip stroke | JF/scene/edge_paint.rs:925-945; stroke.rs ~:607 |
| Pan **không** tính lại route (`ReuseResting`, `EdgePathRef::Cached`); chiếu màn hình, flatten, tessellate, chia tile vẫn làm lại | JF/scene/edge_paint.rs:443,1182-1206 |
| `resolve_edge_ink` mỗi frame | JK/canvas/element.rs:641,1484 |
| Label: gt đặt label renderer nên mỗi frame mỗi edge có label đều clone String, gọi renderer, `layout_as_root` (kể cả trả div rỗng) | element.rs:1185-1232; gt/src/erd/screen.rs:205,366-388,856 |
| `EdgeLodPolicy` mặc định `Full`; `adaptive()`: simplify 0.35, hide_markers 0.45, hide_labels 0.55, fade 0.25 (opacity 0.45); edge selected/hovered giữ đủ; ở zoom 1 không đổi gì | JF/profile.rs:718-745; JF/scene/edge_paint.rs:1267-1290 |
| `EdgeCrossingPolicy` mặc định `Off`; bật là thêm việc | JF/profile.rs:~665,1083-1125 |
| `CrossingBudgetPolicy`/`FrameBudgetPolicy` chỉ ảnh hưởng crossing và route dirty, không đổi chi phí pan/zoom mặc định | JF/profile.rs:828-872; JF/engine/frame.rs:51-60 |
| Không có công tắc công khai tắt vẽ edge canvas trong `CanvasAppearance` | JK/source.rs:25-47 |

## Ý 3 — Painter tự viết

| Dữ kiện | Vị trí |
|---|---|
| `CanvasPaintContext`: `frame`, `hits` là `pub(crate)`, painter không đọc path edge từ context; chỉ có viewport, lod, hàm đổi toạ độ | JK/node.rs:31-103 |
| Đường công khai khác: `FlowCanvas::engine()` → `view()` → `edge_route` (toạ độ canvas). Đọc canvas entity trong painter của chính nó: **chưa xác minh** (viết painter thử) | JK/canvas/mod.rs:793; JF/engine.rs:655; JF/view/routes.rs:660 |
| `PathBuilder` stroke nhận nhiều đoạn rời (minimap đang làm vậy), build qua tiny-skia | GP/path_builder.rs:126-284 |
| `Path` là Clone nhưng không có translate công khai; `paint_path` chia tile lại mỗi lần. Dùng lại chỉ khi toạ độ cửa sổ không đổi; pan phải build lại | GP/path_builder.rs:~385-400; GP/window.rs:5605-5618; GP/scene.rs:1262-1284 |

## Ý 4 — Node

| Dữ kiện | Vị trí |
|---|---|
| `node_renderer` gọi cho mọi node mounted (nhìn thấy + overscan 128 px) mỗi frame; không cache element | JK/canvas/element.rs:462-598 (:482,519,536) |
| `NodeViewCache` (công khai) là LRU giữ `Entity<V>`, không giữ kết quả render | JK/node.rs:950-~1010; JK/mod.rs:22 |
| Khoá cache của view `.cached()` gồm bounds, nên pan vẫn render lại; tác dụng khi đặt trong card: **chưa xác minh** (đo) | GP/view.rs:540-575 |
| Zoom 0.1: chữ header 14 → 1.5 px; không vẽ row (dưới 0.3) | gt/src/theme/tokens.rs:200-214; gt/src/erd/screen.rs:286,295-304 |
| Ảnh zoom 0.1 (gpui): không thấy chữ header, chỉ hộp có vạch mảnh trên đầu; ảnh React chưa xem | gt/report-images/light-medium-zoom-0.1.png |

## Ý 5 — Invalidate phần khung (title bar, toolbar, sidebar, nút zoom)

| Dữ kiện | Vị trí |
|---|---|
| Pan/zoom làm `FlowCanvas` notify | JK/canvas/viewport.rs:118-128,636-647,1092-1122; JK/canvas/input.rs:69-90 |
| Bench còn `cx.notify()` trên `Screen` cuối mỗi bước (input thật không có; `on_canvas_event` chỉ xử lý chọn) | gt/src/measure.rs:~262-281; gt/src/erd/screen.rs:413-444 |
| Dù vậy canvas notify đánh dấu dirty mọi view tổ tiên, nên `Screen` vẫn render lại cả khung | GP/window.rs:2860-2872; gt/src/erd/screen.rs:768-819 |
| `AnyView::cached` chỉ áp cho view có entity và kích thước xác định; sidebar/toolbar/nút zoom hiện là method của `Screen` | GP/view.rs:41-47,252-258,549-550 |
| Ba phần này không đọc zoom/vị trí viewport | gt/src/erd/screen.rs:610-649,651-691,733-765 |

## Ý 6 — Test trong `gt/tests`

| File | Phủ |
|---|---|
| erd_canvas.rs:37-50,54-120 | minor grid, `minimap_size`, hàm thuần `visible_nodes`/`visible_edges` |
| erd_style.rs:17-35,80-137 | `node_style`, `edge_style`, `edge_ends` |
| erd_font.rs:10-49 | `quantize_font` |
| perf_erd.rs:33-35 | chỉ số node của layout |

Không thấy test nào kiểm số lượng kit thực vẽ (minimap, edge, node), đã grep `gt/tests`.

## So với plan / investigation.md
- Suy đoán "minimap dựng và vẽ lại mỗi frame" đúng (ý 1).
- Không thấy dòng nào của `investigation.md` nói về minimap, LOD, node renderer (grep); không đối chiếu toàn file.
- Chưa xác minh thêm: theme có halo cho edge đang chọn không (gt chỉ đặt color/width, screen.rs:390-411).

## Lệnh đã chạy
- `graphify update .`: thành công (22569 node, 51743 edge).
- Grep/đọc source `jellyflow`, `jellyflow-gpui-kit`, `gpui`, `gt/src`, `gt/tests`; xem một ảnh `gt/report-images`.
