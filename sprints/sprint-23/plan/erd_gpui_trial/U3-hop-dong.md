# Hợp đồng của U3 — SP-23/erd_gpui_trial

- Phần của [U3.md](U3.md); `rust-tester` và `rust-ui` đọc cả hai.

### Dữ liệu và chữ ký của U3
Theo quy ước, dung sai của U2. Bảng, FK, node chỉ định bằng chỉ số trong `Schema::tables`, `Schema::foreign_keys`. Không lộ kiểu của `jellyflow` ra chữ ký. Hàm chạy cho từng node, cạnh nhận `&Palette`, để `render` gọi `palette` một lần mỗi khung hình.

```rust
// erd/mod.rs
pub struct Point { x: f32, y: f32 }
pub struct Extent { width: f32, height: f32 }
pub struct Rect { x: f32, y: f32, width: f32, height: f32 } // x, y là góc trên trái

// erd/graph.rs
pub struct Graph { column_counts: Vec<usize>, edges: Vec<Edge> } // column_counts[i] = số cột của bảng i
pub struct Edge {
    foreign_key: usize, source: usize, target: usize,
    source_column: Option<usize>, target_column: Option<usize>,
    label: Option<String>, // tên FK, chỉ ở cặp cột đầu
}
pub fn build_graph(schema: &Schema) -> Graph;

// erd/layout.rs
pub enum LayoutEngine { Shoal, Dagre }
pub const LAYOUT_ENGINE: LayoutEngine; // bản đang dùng, test chỉ dùng hằng này
pub fn node_size(columns: usize, size: UiSize) -> Extent;
pub fn row_center(column: Option<usize>, size: UiSize) -> f32; // từ mép trên của node
pub fn layout_graph(graph: &Graph, size: UiSize, engine: LayoutEngine) -> Result<Vec<Rect>, String>;
pub fn bounds(nodes: &[Rect]) -> Option<Rect>; // rỗng → None
pub enum LayoutIssue { // a < b
    Overlap { a: usize, b: usize },
    RowGap { a: usize, b: usize, gap: f32 },
    LayerGap { a: usize, b: usize, gap: f32 },
}
pub fn check_layout(graph: &Graph, nodes: &[Rect]) -> Vec<LayoutIssue>;

// erd/selection.rs
pub enum Selection { None, Table(usize), ForeignKey(usize) } // Default: None
pub struct Focus { center: Point, zoom: f32 } // tâm theo toạ độ sơ đồ
pub fn fit(target: Rect, viewport: Extent, margin: f32, max_zoom: f32) -> Focus;
pub fn focus_table(node: Rect, zoom: f32) -> Focus;
pub fn focus_foreign_key(source: Rect, target: Rect, viewport: Extent, zoom: f32) -> Focus;

// erd/search.rs
pub enum ListRow { TableGroup { count: usize }, Table(usize), ForeignKeyGroup { count: usize }, ForeignKey(usize) }
pub struct SearchIndex { .. } // field riêng tư: tên đã đổi sang chữ thường
impl SearchIndex { pub fn new(schema: &Schema) -> Self; pub fn search(&self, query: &str) -> Vec<ListRow>; }
impl ListRow { pub fn selection(self) -> Option<Selection>; } // dòng nhóm → None

// erd/table_node.rs
pub const DETAIL_MIN_ZOOM: f32 = 0.4;            // U20 bước 5 chốt theo số đo: 0.4, 0.5 hay 0.6
pub const HEADER_TEXT_MIN_PX: f32 = 4.0;         // U20
pub fn shows_header_text(font_px: f32) -> bool;  // U20: font_px >= HEADER_TEXT_MIN_PX; font_px = font.sm * zoom, chưa làm tròn
pub struct NodeStyle { compact: bool, bg: Hsla, header_bg: Hsla, header_border: Hsla, border: Hsla, border_width: f32 }
pub struct ColumnView { key: &'static str, key_color: Hsla, name: String, name_weight: u16, type_color: Hsla }
pub fn node_style(zoom: f32, selected: bool, palette: &Palette) -> NodeStyle;
pub fn column_view(column: &Column, palette: &Palette) -> ColumnView;

// erd/edge.rs
pub struct EdgeStyle { color: Hsla, width: f32, label_color: Hsla, show_label: bool }
pub struct EdgeEnds { source: Point, target: Point }
pub fn edge_style(edge: &Edge, selection: Selection, palette: &Palette) -> EdgeStyle;
pub fn edge_ends(edge: &Edge, nodes: &[Rect], size: UiSize) -> EdgeEnds;

// erd/canvas.rs
pub fn clamp_zoom(zoom: f32) -> f32;             // 0,1–2
pub fn zoom_in(zoom: f32) -> f32;                // clamp_zoom(zoom * 1.2)
pub fn zoom_out(zoom: f32) -> f32;               // clamp_zoom(zoom / 1.2)
pub const MINOR_GRID_MIN_ZOOM: f32 = 0.3;        // U20, tách khỏi DETAIL_MIN_ZOOM
pub fn shows_minor_grid(zoom: f32) -> bool;      // zoom >= MINOR_GRID_MIN_ZOOM
pub fn minimap_size(size: UiSize) -> Extent;     // làm tròn 176, 120 × root_px/16: 154x105, 176x120, 198x135
pub fn visible_nodes(nodes: &[Rect], view: Rect) -> Vec<usize>;
pub fn visible_edges(ends: &[EdgeEnds], view: Rect) -> Vec<usize>;
```
- `build_graph`: cạnh theo thứ tự FK rồi thứ tự cặp cột; số cặp là số nhỏ hơn giữa `source_columns` và `target_columns`. Bảng nguồn hoặc đích không có trong schema → bỏ FK đó. Không thấy cột → `None`. FK tự trỏ vẫn có cạnh.
- `node_size`: rộng 16 rem, cao 2 + 1,5 × số cột rem. `row_center`: `Some(i)` → 2 + 1,5 × (i + 0,5) rem; `None` → 1,25 rem (như React). Cả hai **không** `even_px` (D4).
- `layout_graph`: kết quả cùng thứ tự với `column_counts`, `width`, `height` đúng `node_size`, góc trên trái của `bounds` ở (0, 0) sai số 1 px. Đồ thị rỗng → `Ok(vec![])`. Cách xếp khối và yêu cầu hai lần gọi ra cùng vị trí: U15.
- `check_layout`: xét mỗi cặp node một lần, mỗi cặp nhiều nhất một lỗi, sai số 1 px, theo thứ tự `a`, `b`. (1) Hai khung giao nhau hơn 1 px ở cả hai trục → `Overlap`. (2) Hai node nối được với nhau qua các cạnh (không tính FK tự trỏ): cùng tầng, tức `x` lệch ≤ 1 px → khoảng cách dọc < 40 là `RowGap`; khác tầng → khoảng cách ngang < 120 là `LayerGap`. (3) Hai node không nối được với nhau: chỉ xét `Overlap`. `gap` là khoảng cách đo được, âm khi hai khoảng phủ nhau.
- `fit`: zoom = nhỏ hơn giữa `viewport.width * (1 - 2 * margin) / target.width` và tỉ lệ cùng cách của chiều cao, chặn trên bởi `max_zoom`, rồi `clamp_zoom`; tâm là tâm `target`. Fit toàn sơ đồ dùng `margin` 0,05, `max_zoom` 1.
- `focus_table`: tâm node, zoom = `max(zoom, DETAIL_MIN_ZOOM)`. `focus_foreign_key`: `fit` khung bao hai bảng, `margin` 1/22 (lề mặc định 0,1 của React Flow, chưa xác minh trên source; U4 bước 6 so ảnh), `max_zoom` = `max(zoom, 1)`.
- `search`: `query.trim().to_lowercase()` nằm trong tên đã `to_lowercase()` của bảng hoặc FK. Luôn trả đủ hai dòng nhóm, `count` là số dòng khớp của nhóm: `TableGroup`, các bảng, `ForeignKeyGroup`, các FK, theo thứ tự trong schema. Rỗng hay toàn dấu cách → tất cả.
- `node_style`: `compact` = `zoom < DETAIL_MIN_ZOOM`. Nền `surface`, nền header `mix(accent, surface, 0.2)`, viền dưới header `line`; viền `muted`, khi chọn `focus`; dày 1,5, chọn 3, thu gọn 5, thu gọn và chọn 14.
- `column_view`: `key` là `"PK"`, `"FK"` hoặc `""`, cột vừa PK vừa FK → `"PK"`; `key_color` là `ink` khi PK, còn lại `muted`; `name` thêm `" *"` khi NOT NULL; `name_weight` 600 khi PK, còn lại 400; `type_color` `muted`.
- `edge_style`: FK được chọn (mọi cạnh của nó) → `accent`, dày 2, chữ nhãn `accent`; còn lại `line`, 1,25, `muted`. `show_label` khi FK được chọn và `label` là `Some`. Chọn bảng không đổi kiểu của cạnh.
- `edge_ends`: `source` ở mép phải node nguồn, `target` ở mép trái node đích, `y` = `y` của node + `row_center`.
- `visible_nodes`, `visible_edges`: chỉ số tăng dần; chạm mép tính là thấy. Cạnh xét theo khung bao hai đầu, nới 20 px mỗi phía theo chiều ngang (đoạn gập của `SmoothStep`).
