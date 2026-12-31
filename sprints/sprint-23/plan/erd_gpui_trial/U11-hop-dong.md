# Hợp đồng của U11 — SP-23/erd_gpui_trial

- Phần của [U11.md](U11.md); `rust-tester` và `rust-ui` đọc cả hai.

### Dữ liệu và chữ ký của U11
```rust
// erd/table_node.rs
pub fn visible_rows(node_top: f32, zoom: f32, view_height: f32, columns: usize, size: UiSize) -> Range<usize>;
pub fn quantize_font(size: f32) -> f32; // chỉ tạo khi tới U11 bước 4
```
- `visible_rows`: các hàng cột giao với dải dọc `0..view_height`; `node_top`, `view_height` là px màn hình đã nhân zoom. Hàng cao `h = rem(size, 1.5) * zoom`, hàng 0 bắt đầu ở `y0 = node_top + rem(size, 2.0) * zoom`. `start = floor(-y0 / h)`, `end = ceil((view_height - y0) / h)`, cả hai kẹp vào `0..=columns`. Không hàng nào thấy → khoảng rỗng (`start == end`).
- `quantize_font`: làm tròn tới bội 0,25 px gần nhất, nhỏ nhất 0,25.

Bước 6a:
```rust
// cli.rs, thêm vào Args; mặc định None
positions: Option<PathBuf>,
frames: Option<PathBuf>, // có mà không có --bench → Err

// erd/positions.rs
pub struct Positions { rects: Vec<Rect>, center: usize, view_width: f32, view_height: f32 }
pub fn parse_positions(json: &str, schema: &Schema, size: UiSize) -> Result<Positions, String>;

// erd/trace.rs; ms tính từ khung đầu của chuyển động
pub struct FrameTimes { draw_start: f64, draw_end: f64, present_start: f64, present_end: f64 }
pub struct TraceFrame { gap_ms: f64, draw_ms: f64, present_ms: f64 }
pub struct FrameTrace {
    begin_ms: f64, end_ms: f64, // epoch, hiển thị xong khung đầu và khung cuối
    view_width: f32, view_height: f32, center: String, visible_tables: usize,
    frames: Vec<TraceFrame>,
}
pub fn frame_trace(times: &[FrameTimes]) -> Vec<TraceFrame>;
```
- File vị trí: `{"tables":[{"name":"t1","x":12.0,"y":8.0,"width":256.0,"height":512.0}],"center":"t1","view":{"width":1500.0,"height":980.0}}`. Đơn vị px ở zoom 1, `x`, `y` là góc trên trái.
- `parse_positions`: `rects` theo thứ tự `schema.tables`, rộng và cao lấy từ `node_size`, dời để khung bao bắt đầu ở (0, 0); `center` là chỉ số bảng trong schema. `Err` một dòng nêu tên bảng khi thiếu, thừa, trùng tên, cao hay rộng lệch `node_size` quá 1 px, `center` lạ, số không hữu hạn, `view` ≤ 0.
- `frame_trace`: `gap_ms` = `present_end` trừ `present_end` khung trước (khung đầu 0), `draw_ms` = `draw_end - draw_start`, `present_ms` = `present_end - present_start`.
- JSON của `--frames`, đúng thứ tự khoá: `beginMs`, `endMs`, `viewWidth`, `viewHeight`, `center`, `visibleTables`, `frames` (mỗi phần tử `gapMs`, `drawMs`, `presentMs`). JSON bench và ready không đổi; có `--positions` thì `layoutMs`, `startToReadyMs` không so với số cũ.

Bước 8, vòng 1:
```rust
// erd/canvas.rs: chuyển nguyên từ erd/screen.rs, thêm minimap_show_edges = false
pub fn appearance(mode: UiMode) -> CanvasAppearance;

// erd/chrome.rs (tạo; `pub mod chrome` trong erd/mod.rs)
pub fn toolbar_height(size: UiSize) -> f32;
pub struct Toolbar { screen: WeakEntity<Screen> }
pub struct Sidebar {
    screen: WeakEntity<Screen>,
    schema: Rc<Schema>,
    selection: Rc<Cell<Selection>>, // chung với Screen và các renderer
    index: SearchIndex,
    rows: Rc<Vec<SearchRow>>,
    row_sizes: Rc<Vec<Size<Pixels>>>,
    list_scroll: VirtualListScrollHandle,
    query: Entity<InputState>,
    _query_changes: Subscription,
}
```
- `toolbar_height` = 2 × `rem(size, 0.5)` + `even_px(rem(size, 2.25))` + 1 (hai lề, nút `Button` Sm, viền dưới). `medium` là 53.
- `Screen` giữ `toolbar: Entity<Toolbar>`, `sidebar: Entity<Sidebar>` thay cho `index`, `rows`, `row_sizes`, `list_scroll`, `query`, `_query_changes`. `set_rows`, `list_row` chuyển sang `Sidebar`.
