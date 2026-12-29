# Điều tra bổ sung #8 — U11 bước 8 (vòng 2): đổi nhãn cạnh, vẽ card trong `canvas` — 2026-12-29

Ký hiệu (cargo registry): `JF/` = `jellyflow-0.21.0/src/`, `JK/` = `jellyflow-gpui-kit-0.21.0/src/shared/`, `GP/` = `gpui-0.3.0/src/`; `gt/` = `tools/erd-gpui-trial/`. Graph: `graphify update .` thành công (22601 node). Không build, không chạy thử.

## 1. Đổi `label` của cạnh trong `GraphStore`

**Có**, nhưng không phải method trực tiếp trên `GraphStore` mà qua transaction.

| Dữ kiện | Vị trí |
|---|---|
| `pub fn set_edge_label(&mut self, edge: EdgeId, label: Option<String>) -> Result<bool, StoreError>` trên `GraphTransaction`; trùng giá trị → `Ok(false)` | JF/store/transaction/mod.rs:87-107 |
| `pub fn transaction<R>(&mut self, f: impl FnOnce(&mut GraphTransaction<'_, N, E, P>) -> Result<R, StoreError>) -> Result<R, StoreError>` trên `GraphStore` | JF/store/transaction/commit.rs:45-50 |
| `pub fn remote_transaction<R>(...) -> Result<(R, Option<ChangeReceipt>), StoreError>`: không ghi undo, không huỷ redo; validate cả graph, seal undo group | JF/store/transaction/commit.rs:61-66, 179-181, 204-206 |
| `transaction` **ghi 1 mục undo** (`UndoOp::Batch`); nhiều `set_edge_label` trong một transaction = một mục | JF/store/transaction/commit.rs:200-209 |
| `pub fn mutate(...)` cũng đổi được nhưng clone cả graph và ghi undo dạng snapshot | JF/store/transaction/commit.rs:15-38 |
| Không có `GraphChange` đổi nhãn chính (chỉ `SetEdgeLabelPlacement`, `SetEdgeExtraLabels`) | grep `SetEdgeLabel` trong JF: chỉ `UndoOp` |
| Đổi nhãn chỉ tăng `revisions.content` | JF/store/history.rs:241-244 |
| **Không tính lại route**: `sync_graph` là no-op khi `(topology, geometry)` không đổi | JF/view/sync.rs:16-31; JF/store/source.rs:21-23 |
| Kit `observe` store → `sync_now` → `engine.sync`; bên gọi phải `cx.notify()` trong `store.update` | JK/canvas/mod.rs:378, 1213-1225 |
| Frame plan đọc nhãn từ source mỗi frame: nhãn `None`/rỗng → không có slot, label renderer không được gọi (kit và gt không bật `include_unlabeled_edge_labels`, mặc định `false`) | JF/scene/chrome.rs:98-101, ~155-165; JF/profile.rs:655; JK/canvas/element.rs:1205-1232 |
| Cache view (`fp.primary_label`, dùng cho drop-hit) giữ giá trị cũ sau đổi chỉ-content | JF/view/mod.rs:1411-1420; JF/engine/frame.rs:739-747 |
| Vị trí nhãn tự dàn (`auto_label_progress`) lọc theo "có nhãn" lúc resolve route; cạnh tạo không nhãn rồi mới thêm thì chưa được dàn lại tới lần sync đầy đủ (suy từ code, chưa chạy) | JF/view/routes.rs:986-993 |
| Nơi gt tạo store và gán nhãn lúc dựng | gt/src/erd/screen.rs:187, 856 |
| Không thấy đường undo trong `JK/canvas/{mod,input}.rs` và `gt/src/erd` (grep `undo`) | — |

## 2. `gpui` 0.3.0: vẽ quad và một dòng chữ cắt `…` trong `canvas`

| Việc | Chữ ký | Vị trí |
|---|---|---|
| Phần tử | `pub fn canvas<T>(prepaint: impl 'static + FnOnce(Bounds<Pixels>, &mut Window, &mut App) -> T, paint: impl 'static + FnOnce(Bounds<Pixels>, T, &mut Window, &mut App)) -> Canvas<T>` (`Styled`, phải tự đặt kích thước) | GP/elements/canvas.rs:10-13, 40-55 |
| Vẽ quad | `Window::paint_quad(&mut self, quad: PaintQuad)` (chỉ trong paint; tự snap bounds) | GP/window.rs:5493-5497 |
| Quad đầy đủ | `quad(bounds: Bounds<Pixels>, corner_radii: impl Into<Corners<Pixels>>, background: impl Into<Background>, border_widths: impl Into<Edges<Pixels>>, border_color: impl Into<Hsla>, border_style: BorderStyle) -> PaintQuad` | GP/window.rs:8848-8855 |
| Quad rút gọn | `fill(bounds: impl Into<Bounds<Pixels>>, background)`; `outline(bounds, border_color, border_style)` | GP/window.rs:8867, 8879-8883 |
| Shape chữ | `WindowTextSystem::shape_line(&self, text: SharedString, font_size: Pixels, runs: &[TextRun], force_width: Option<Pixels>) -> ShapedLine` (qua `window.text_system()`; không nhận `\n`) | GP/text_system.rs:784-793 |
| `TextRun` | `{ len (byte utf8), font: Font, color: Hsla, background_color, underline, strikethrough }` | GP/text_system.rs:1186-1199 |
| `Font` | `font(family)` rồi đặt `weight`; hoặc `window.text_style().font()` | GP/text_system.rs:1276; GP/style.rs:543 |
| Lấy wrapper | `TextSystem::line_wrapper(self: &Arc<Self>, font: Font, font_size: Pixels) -> LineWrapperHandle` (qua `cx.text_system()`; `DerefMut` tới `LineWrapper`) | GP/text_system.rs:520, 1076 |
| Cắt | `LineWrapper::truncate_line<'a>(&mut self, line: SharedString, truncate_width: Pixels, truncation_affix: &str, runs: &'a [TextRun], truncate_from: TruncateFrom) -> (SharedString, Cow<'a, [TextRun]>)`; `TruncateFrom::End` | GP/text_system/line_wrapper.rs:8-15, 332-361 |
| Vẽ chữ | `ShapedLine::paint(&self, origin: Point<Pixels>, line_height: Pixels, align: TextAlign, align_width: Option<Pixels>, window: &mut Window, cx: &mut App) -> Result<()>` | GP/text_system/line.rs:107-115 |
| Rộng đã shape | `ShapedLine` deref `LineLayout`, đọc `shaped.width` | GP/text_system/line.rs:42-50 |
| Cắt vùng vẽ | `Window::with_content_mask(Some(ContentMask { bounds }), \|window\| ...)` (prepaint hoặc paint); `canvas` không tự clip | GP/window.rs:4972-4989, 2839-2842 |

Điều phải giữ để hình giống cây `div` hiện nay:

| Dữ kiện | Vị trí |
|---|---|
| Ký tự cắt là `…`; `truncate` = overflow hidden + nowrap + ellipsis | GP/styled.rs:13, 139-141 |
| `Div` chỉ gọi `truncate_line` khi chữ **đã shape** rộng hơn chỗ; `truncate_line` cộng advance từng ký tự (không kerning) nên gọi thẳng có thể cắt chữ vừa khít | GP/elements/text.rs:~726-746 |
| Chiều cao dòng mặc định `phi()` × cỡ chữ, làm tròn | GP/style.rs:494, 554-556 |
| Header: cao `2.0 rem`, padding ngang `0.5 rem`, căn giữa dọc, viền dưới 1 px, cỡ `quantize_font(font.sm * zoom)`, SEMIBOLD | gt/src/erd/screen.rs:278-300 |
| Card: `overflow_hidden`, bo `radii.md * zoom`, viền là lớp phủ rộng `style.border_width * zoom` | gt/src/erd/screen.rs:~343-362 |
| gt đã có mẫu `canvas` và `shape_line` (chỉ đo chữ, không vẽ) | gt/src/gc/display/truncated_text.rs:49, 87-101 |

Chưa xác minh: card vẽ bằng `canvas` khớp pixel với cây `div` (cách kiểm: chụp so hai bản ở zoom 0,1 và 0,29); lợi ích thời gian `draw` (cách kiểm: đo).

## So với plan / investigation.md
Không thấy dòng nào sai; câu "chưa biết API đổi nhãn" ở log 42 được trả lời ở mục 1.

## Lệnh đã chạy
- `graphify update .`; grep/đọc source `jellyflow`, `jellyflow-gpui-kit`, `gpui` 0.3.0 và `gt/src`.
