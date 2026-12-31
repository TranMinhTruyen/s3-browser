# Hợp đồng của U8 — SP-23/erd_gpui_trial

- Phần của [U8.md](U8.md); `rust-tester` và `rust-ui` đọc cả hai.

Đọc kèm [thiet-ke.md](thiet-ke.md): quy tắc chung U5–U9, D1–D10, khung component.

**U8**
```rust
pub struct Cell { pub row: usize, pub col: usize }
pub enum SelKind { Cell, Col, Row }
pub enum Arrow { Left, Right, Up, Down }
pub struct GridSelection; // new(rows, cols); set_count(rows, cols); cursor() -> Option<Cell>; kind() -> Option<SelKind>;
// click(cell, shift: bool, ctrl: bool); drag_to(cell); key(arrow, shift: bool); select_col(col, shift, ctrl); select_row(row, shift, ctrl);
// context(cell: Option<Cell>) -> bool (false = không mở menu); selected_rows() -> Vec<usize>; target() -> (Vec<usize>, Vec<usize>) tăng dần
pub fn to_tsv(columns: &[String], rows: &[Vec<Option<String>>], with_headers: bool) -> String;
pub struct GridEdit { pub new_rows: Vec<Vec<Option<String>>>, pub edited: HashMap<usize, HashMap<usize, Option<String>>>, pub deleted: HashSet<usize> }
// GridEdit::can_edit(&self, row: usize) -> bool: false khi hàng đã xoá; component hỏi nó trước key_action và double click
pub struct GridPicker { pub label: SharedString, pub can_pick: Rc<dyn Fn(usize, usize) -> bool>, pub on_pick: Rc<dyn Fn(usize, usize, &str, &mut Window, &mut App)> } // chỉ Clone
pub enum EditAction { Open(Option<String>), SetNull, SetEmpty, Commit, Cancel, CommitMove(i32) }
pub fn key_action(key: &str, modifier: bool, shift: bool, editing: bool) -> Option<EditAction>; // modifier = Ctrl, Meta hay Alt; "0" chỉ nhận với Ctrl, Meta
pub fn should_save(original: Option<&str>, text: &str, typed: bool) -> bool;
pub fn should_load_more(last_index: usize, new_count: usize, loaded: usize, has_more: bool, loading: bool, requested_at: Option<usize>) -> bool;

// data_grid.rs, prop của component; Handler<A> = Rc<dyn Fn(A, &mut Window, &mut App)>
pub struct GridLabels { pub null: SharedString, pub copy: SharedString, pub copy_with_headers: SharedString }
pub struct GridEditLabels { pub set_null: SharedString, pub delete_rows: SharedString, pub restore_rows: SharedString }
pub struct GridData { pub columns: Rc<Vec<String>>, pub rows: Rc<GridRows>, pub has_more: bool, pub loading: bool, pub edit: Option<Rc<GridEdit>> }
pub struct GridEditHooks { pub labels: GridEditLabels, pub on_set_cell: Handler<(usize, usize, Option<String>)>, pub on_set_cells: Handler<(Vec<usize>, Vec<usize>, Option<String>)>,
    pub on_toggle_delete_rows: Handler<Vec<usize>>, pub on_selection_change: Handler<Vec<usize>>, pub picker: Option<GridPicker> }
pub struct DataGrid; // Entity: new(data: GridData, labels: GridLabels, on_end_reached: Option<Handler<()>>, edit_hooks: Option<GridEditHooks>, window, cx);
// set_data(data, window, cx); fit_columns(window, cx). Sửa được khi có cả data.edit và edit_hooks; nơi dùng giữ dữ liệu, lưới chỉ báo callback

// rows.rs: mọi ô đã tải nằm trong một bộ đệm chữ, chỉ đọc sau khi dựng
pub struct GridRows { cols: usize, len: usize, text: String, ends: Vec<u32> } // ends[row * cols + col] = vị trí cuối của ô trong text; bit cao nhất (1 << 31) = ô NULL, nên text phải ngắn hơn 2^31 byte, `new` assert điều này
impl GridRows {
    pub fn new(cols: usize, rows: impl IntoIterator<Item = Vec<Option<String>>>) -> Self; // đọc từng hàng rồi bỏ; hàng thiếu ô → bù NULL, thừa ô → bỏ phần thừa; cuối cùng shrink_to_fit cả hai bộ đệm
    pub fn len(&self) -> usize; // số hàng, đúng cả khi cols = 0
    pub fn is_empty(&self) -> bool;
    pub fn get(&self, row: usize, col: usize) -> Option<&str>; // NULL, row >= len hay col >= cols → None; ô rỗng → Some("")
}
```
- `GridRows` chỉ giữ hàng **đã tải**. Hàng mới, ô đã sửa, hàng đã xoá vẫn nằm ở `GridEdit` với kiểu `Option<String>`; `to_tsv`, `should_save`, các hook không đổi chữ ký. Không có hàm nối thêm hàng: chưa nơi nào nối trang.
- Module `data_grid::{data_grid, selection, edit, rows}` là `pub`, `mod.rs` có `#[allow(clippy::module_inception)]`. `to_tsv` ở `selection.rs`; `style`, `should_load_more` ở `data_grid.rs`. `GridEdit` chỉ có ba field trên (U9 dùng lại), callback nằm ở `GridEditHooks`.
- Dữ liệu qua `Rc`, không chép khi vẽ; chữ chỉ dựng cho ô đang thấy, cắt bằng `clip`: 200 ký tự trong ô, 1000 trong tooltip.
- `style(state, theme)` mô tả **ô dữ liệu thường** (có giá trị, hàng không có trạng thái): `font_size` sm; `fg` `ink`; `bg` trong suốt (alpha 0, nền `surface` do khung lưới vẽ); `border` `grid_major`, `border_width` 1 (viền phải; viền dưới 1 px màu `grid` do component vẽ); `height` `rem` 2; `padding_x` `rem` 0,5; `radius` 0; `opacity` 1. `selected` → `bg` = `fade(accent, 0.12)`. `focused` → `border` `accent`, `border_width` 2, là khung trong ô, vẽ thêm trên viền thường. `hovered`, `disabled`, `loading`, `error` không đổi gì. `selected` và `focused` cộng dồn.
- Phần còn lại do component vẽ theo `DataGrid.module.css`, không nằm trong `style`: header, cột số thứ tự, NULL, hàng mới/đã sửa/đã xoá, ô đã sửa, ô đang sửa, trạng thái trộn với chọn. Màu hàng mới là `row_new`, đã sửa là `row_edited`, đã xoá là `red`, chữ `danger`; độ đậm nền và vạch trái theo file CSS đó. `Palette` thêm `row_new`, `row_edited` theo bảng Giá trị token. Không dùng `green` cho hàng mới: đó là màu nút.
- `offset`, `viewport` của `visible_range` là `f32`, kết quả luôn nằm trong `0..count`. `fit_width` = `ceil(measured / scale) + 17`, kẹp 48–600.
- `row` là vị trí trên lưới: hàng mới đứng trước, hàng đã tải ở `new_rows.len() + i`; khoá của `edited`, `deleted` là chỉ số hàng đã tải.
- Chọn: Shift giữ anchor cũ; Shift+mũi tên mở rộng từ anchor; mũi tên đầu tiên khi chưa có con trỏ → (0, 0); mũi tên kẹp trong lưới; click lại hàng duy nhất đang chọn → bỏ chọn; Ctrl đảo hàng, cột; chuột phải trong vùng giữ vùng, ngoài vùng chọn ô đó, ngoài ô (`None`) → false; con trỏ vượt số dòng, cột → bỏ chọn.
- Chọn, trường hợp biên: chưa chọn gì mà Shift+click → chọn ô đó; Ctrl+click ô như click thường; `drag_to` không có tác dụng khi đang chọn cột hay hàng; mũi tên khi đang chọn cột, hàng → về chọn ô, đi từ con trỏ; `select_col` giữ hàng của con trỏ, `select_row` giữ cột của con trỏ; click lại cột đang chọn → giữ nguyên; Ctrl bỏ mục cuối cùng → bỏ chọn hết; Ctrl vào hàng tính cả hàng của ô đang hoạt động; lưới rỗng bỏ qua mũi tên và click header. `selected_rows` của vùng ô là hàng của con trỏ.
- `target()` không bao giờ trả chỉ số vượt số dòng, cột sau `set_count`, kể cả khi chỉ anchor ra ngoài.
- TSV: cột cách bằng tab, dòng bằng `\n`, NULL là rỗng; giá trị có tab, `\n`, `\r` hay `"` → bọc trong `"` và nhân đôi `"`. Ctrl+C copy không kèm tên cột.
- Phím ngoài ô sửa: `f2` → `Open(None)` (giữ giá trị); Ctrl+0 → `SetNull`; `delete` → `SetEmpty`; `process` → `Open(Some(""))`; một ký tự không kèm modifier → `Open(Some(ký tự))`. Trong ô sửa: `enter` → `Commit`; `escape` → `Cancel`; `tab` → `CommitMove(1)`, kèm Shift → `CommitMove(-1)`, qua biên thì sang dòng kế. `key_action` không phân biệt Alt với Ctrl nên component không gọi nó khi giữ Alt cùng `0`; phím cách truyền là `" "`, không phải `"space"`.
- `should_save`: gốc NULL → lưu khi đã gõ hoặc chữ khác rỗng; gốc có giá trị → lưu khi chữ khác gốc. Thêm hàng mới → cuộn lên đầu, mở ô (0, 0).
- `should_load_more`: `has_more`, không `loading`, `requested_at != Some(loaded)` và `last_index + 11 >= new_count + loaded`.
