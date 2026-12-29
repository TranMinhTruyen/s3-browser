# planner — SP-23/erd_gpui_trial — U11 bước 8, cách sửa — 2026-12-29

- Trạng thái: CẦN ĐIỀU TRA (chưa viết cách sửa của bước 8)
- Yêu cầu: viết cách sửa cụ thể cho edges, minimap, nội dung node, chrome từ số của log 39
- Log đã đọc: 38-planner.md, 39-rust-ui.md. Đã xem thêm: `bs-1`, `bs-6`, `gt/COMPONENTS.md`, docs.rs của `jellyflow`, `jellyflow-gpui-kit` 0.21.0 và `gpui` 0.3.0

## Vì sao chưa viết được
- Log 39 cho biết phần nào tốn, chưa cho biết vì sao. Không báo cáo nào có `file:line` của đoạn crate vẽ cạnh và minimap; docs.rs chỉ có chữ ký.

## Suy ra được từ số của log 39 (`paint`, trung vị)
- Zoom 1: tắt minimap còn 0,8–0,9 ms dù cạnh trên canvas vẫn vẽ. Vậy cạnh trên canvas chính tốn dưới 0,9 ms.
- Zoom 1: tắt cạnh vẫn giảm 2,8 ms. Mức này chỉ có thể nằm chủ yếu trong minimap. Giả thuyết: minimap vẽ lại mọi cạnh ở mỗi khung. Chưa kiểm trên source.
- Zoom 0,1: tắt minimap còn 1,9–2,3 ms, gồm cả cạnh trên canvas chính.
- Hệ quả nếu giả thuyết đúng: sửa minimap trước, vì đó là phần giảm nhiều nhất ở zoom 1 và gần bằng edges ở zoom 0,1.
- Chỉ sửa minimap là chưa đủ: tắt hẳn minimap, `draw` dài nhất vẫn 7,8–11,8 ms. Cần thêm phần nội dung node hoặc chrome; tổ hợp nào đủ thì chưa đo.
- `drag` chưa có lần đo nào tắt từng phần.

## Đường sửa có thể, chờ xác minh
| Phần | API thấy trên docs.rs hoặc source đã trích | Cần biết trước khi dùng |
|---|---|---|
| minimap | `MiniMapPlacement::Hidden` rồi tự vẽ; `with_minimap_style_resolver`; `with_minimap_overlay_painter` (vẽ dưới khung nhìn thu nhỏ) | tắt riêng cạnh được không; tự vẽ thì mất thao tác nào |
| edges | `SceneSettings.edge_lod_policy`, `edge_crossings`; `FrameBudgetPolicy::{unbounded, balanced, strict}` | mặc định đang là gì; hình có đổi không |
| node | `compact_zoom`, `overview_zoom`, `NodeViewCache` | node có được giữ lại giữa hai khung không |
| chrome | `AnyView::cached(StyleRefinement)`: dùng lại phần đã vẽ tới khi view gọi `notify`; `Window::refresh` bỏ qua cache | vòng đo và pan có gọi `refresh` không |

## Đã đổi trong plan
- `plan/erd_gpui_trial.md` §Thứ tự chạy mục 4: 6c lần hai và bước 7 đã xong, việc kế là điều tra bổ sung. Bước 8 (8a, 8b, 8c), ngưỡng, hợp đồng, test không đổi. `plan.md` không đổi.

## Cần điều tra bổ sung
`JF/` = `jellyflow-0.21.0/src/`, `JK/` = `jellyflow-gpui-kit-0.21.0/src/shared/`. Mỗi ý cần `file:line`.
1. Minimap: mỗi khung vẽ gì (mọi node, mọi cạnh, hay chỉ phần thấy được), mỗi cạnh là một path hay gộp, có giữ lại giữa hai khung không. Cách công khai để tắt riêng cạnh hay giữ hình minimap (`MiniMapStyle`, `MiniMapStyleResolver`, `MiniMapOptions`, `MiniMapScene`). Hiện click hay kéo trên minimap có pan không; nếu `Hidden` và tự vẽ thì mất gì. `MiniMapPaintContext` có những trường nào.
2. Cạnh trên canvas chính: mỗi cạnh mấy lệnh vẽ (đường, đầu mũi tên, halo, vùng bấm), có cắt theo khung nhìn không, đường đi có tính lại khi chỉ pan không. Các biến thể và mặc định của `EdgeLodPolicy`, `EdgeCrossingPolicy`, `CrossingBudgetPolicy`, `FrameBudgetPolicy`; từng cái đổi hình thế nào ở zoom 0,1 và 1.
3. Painter tự viết: `CanvasPaintContext` cho đủ dữ liệu để vẽ gộp nhiều cạnh vào một path không; `gpui` 0.3.0 có `PathBuilder` nét vẽ nhiều đoạn rời, và có giữ lại được path đã dựng khi chỉ dịch khung nhìn không.
4. Nội dung node: `node_renderer` có được gọi lại cho mọi node ở mỗi khung không; `NodeViewCache` dùng cho việc gì, có công khai để dùng với `node_renderer` không. Ở zoom 0,1 chữ header khoảng 1,4 px có thật sự hiện trên màn hình không (ảnh chụp).
5. Chrome: khi pan, zoom, kéo và khi chạy bench, ai gọi `notify`, `refresh`, `request_animation_frame` (`gt/src/erd/screen.rs`, `gt/src/erd/screen/measure.rs`, `JK/canvas/`). `AnyView::cached` có tác dụng trong đường đó không, và phần nào của thanh công cụ, sidebar đổi theo zoom hay vị trí.
6. Test bị ảnh hưởng: file nào trong `gt/tests/` kiểm hình hoặc số lượng của minimap, cạnh, node (`erd_canvas`, `erd_style`, `erd_graph`, `erd_font`).
7. Đo ngắn, code tạm rồi bỏ (`rust-ui`, chỉ bản thử, như bước 7), không bắt buộc nhưng nên có: `ERD_OFF` với `minimap+node`, `minimap+chrome`, `minimap+node+chrome`, `minimap+edges`, và `minimap` ở `drag`; sáu ô, mỗi tổ hợp một lần. Cho biết phải sửa tới phần nào mới qua 8a.

## Cần xử lý
- Orchestrator: giao `investigator` ý 1–6 (báo cáo `investigation/bs-7.md`), giao `rust-ui` ý 7, rồi gọi lại planner với log này và hai kết quả đó.
- Ý 7 chiếm màn hình khoảng 3 phút, chưa kể build (26 lần, suy từ 36 lần trong khoảng 4 phút ở log 39): báo người dùng trước, không che cửa sổ. Không chạy cùng lúc với `investigator` nếu việc đó làm máy bận.
- Chưa giao `rust-tester`: chưa có hợp đồng hàm nào của bước 8.
