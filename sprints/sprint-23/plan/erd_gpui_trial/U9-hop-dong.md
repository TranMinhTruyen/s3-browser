# Hợp đồng của U9 — SP-23/erd_gpui_trial

- Phần của [U9.md](U9.md); `rust-tester` và `rust-ui` đọc cả hai.

Đọc kèm [thiet-ke.md](thiet-ke.md): quy tắc chung U5–U9, D1–D10, khung component.

**U9**
```rust
pub enum BsonType; // 20 kiểu, tên như mongoValue.ts
pub enum MongoEditError { Value { value: String, kind: BsonType }, Name, Exists { name: String } }
pub struct Expansion { pub all: bool, pub ids: HashSet<String> } // is_open(id, auto) = (all && auto) != ids.contains(id); toggle(id)
pub enum PathPart { Key(String), Index(usize) }
pub type Path = Vec<PathPart>;
pub struct MongoColumn { pub id: String, pub path: Path, pub label: String, pub kind: Option<BsonType>, pub container: bool }
pub enum DocState { Loaded, New, Edited, Deleted }
pub struct MongoDocs; // new(rows: Vec<Option<String>>, edit: Option<GridEdit>); hàng mới ở edit.new_rows[i][0], bản sửa ở edit.edited[i][0]
// count, new_count, doc(row) -> Option<&Value>, original(row), state(row) -> DocState, children_of(&Path) -> Vec<MongoColumn>, edit_type(row, &Path) -> Option<BsonType>
// apply(&[(usize, Path)], Option<&str>) -> (DocChanges, Option<MongoEditError>); can_add_field(row, &Path), can_remove_field(row, &Path)
// add_field(row, &Path, name, kind, text) -> Result<DocChanges, MongoEditError>; remove_fields(&[(usize, Path)]) -> DocChanges
pub type DocChanges = BTreeMap<usize, Option<String>>; // component gọi on_set_docs đúng một lần khi không rỗng
pub enum TreeRow { Node { id: String, row: usize, path: Path, depth: usize, has_value: bool }, Add { id: String, row: usize, path: Path, depth: usize } }
```
- Mỗi hàng parse một lần. JSON hỏng hay NULL → `doc` là `None`; hàng mới NULL → `{}`. `edit` là `None` → chỉ đọc.
- `children_of`: theo thứ tự gặp, gồm cả doc đang sửa và hàng mới, `_id` đứng đầu ở gốc; `kind` là kiểu khác Null gặp đầu tiên.
- `edit_type` là `None` khi: chỉ đọc, hàng xoá, `_id` của hàng đã tải, doc `None`, kiểu ngoài `EDITABLE`. Ô thiếu hay Null → theo kiểu cột, không rõ kiểu → String.
- `apply`: `Some("")` ở ô khác String → bỏ qua ô đó, không ghi, **không lỗi** (phím Delete, như `useMongoDocs.ts:304-305`); ở ô String → ghi chuỗi rỗng. Chữ khác rỗng mà sai kiểu → lỗi: ô đó bị bỏ qua, ô khác vẫn ghi, trả lỗi đầu tiên. `None` → Null. Kết quả trùng bản đang hiện → không có trong `DocChanges`; trùng bản gốc → gửi nguyên chuỗi gốc.
- `add_field`: tên trắng hay bắt đầu `$` → `Name`; trùng → `Exists`; Null, Document, Array → `null`, `{}`, `[]`. Chỉ thêm vào Document; chỉ xoá field có khoá trong Document, không xoá gốc.
- `tree_rows`: khoá doc là `N<new_count - 1 - row>` hoặc `L<row - new_count>`; `id` là `<khoá>|<path dạng JSON>`, gốc `<khoá>|[]`, dòng thêm `<khoá>|+<path>`. Doc đóng không đọc field. Dòng thêm đứng sau con của Document đang mở khi `can_add_field`. Hàng mới hiện cả field cột còn thiếu (`has_value` false).
- Kích thước dòng của cây (bước 7); mọi số là px theo cỡ small / medium / large, không phụ thuộc theme. Người dùng yêu cầu hở trên bằng hở dưới, ưu tiên hơn số của React:
  ```rust
  // gc/display/mongo_view/mongo_tree.rs
  #[derive(Debug, Clone, Copy, PartialEq)]
  pub struct TreeLineStyle { pub row_height: f32, pub border_width: f32, pub input_height: f32, pub editor_height: f32 } // không còn `padding_top`
  pub fn line_style(theme: &AppTheme) -> TreeLineStyle;
  // gc/inputs/select_input.rs; `style` giữ nguyên chữ ký và kết quả
  pub fn style_xs(state: VisualState, theme: &AppTheme) -> ComponentStyle;
  // SelectInput::xs(self) -> Self: vẽ bằng `style_xs` thay cho `style`
  // cli.rs: OpenId::{MongoAdd, MongoEdit}, id "mongo_add", "mongo_edit", mục mặc định Section::Mongo
  // mongo_document_view.rs: sang chế độ Cây, mở hết, mở form thêm (`edit` false) hay khung sửa (`edit` true) đầu tiên
  pub fn open_sample(&mut self, edit: bool, window: &mut Window, cx: &mut Context<Self>);
  ```
  | Giá trị | Công thức | S / M / L |
  |---|---|---|
  | `border_width` (viền dưới) | 1 | 1 / 1 / 1 |
  | `row_height` | `even_px(rem` 2`)` + `border_width` | 29 / 33 / 37 |
  | khoảng giữa hai đường kẻ | `row_height - border_width`, luôn chẵn | 28 / 32 / 36 |
  | `input_height` (ô tên, ô giá trị) | `even_px(rem` 1,75`)` | 24 / 28 / 32 |
  | `editor_height` (khung sửa tại chỗ) | `even_px(rem` 1,5`)` | 22 / 24 / 28 |
  | `style_xs.height` (ô chọn kiểu) | `even_px(rem` 1,75`)`, bằng `input_height` | 24 / 28 / 32 |
  | `style_xs.font_size` | `font_sizes.xs` | 10 / 12 / 14 |
  | `style_xs.padding_x` | `height / 3` | |

  `style_xs.border` (bước 8): `style` cùng `state` trả `input_border` → thay bằng token `line`; trả màu khác (focus `accent_fill`, lỗi `danger`) → giữ. Các trường còn lại (nền, màu chữ, độ dày viền, bo góc, độ mờ) bằng đúng `style` cùng `state`. Ô chọn kiểu, ô tên, ô giá trị đều vẽ khung theo `style_xs`. Nút ✓, ✗ là `ActionIcon` `Xs` như hiện có (16 / 18 / 20). Khoảng hở mỗi phía, trên = dưới: ô nhập và ô chọn 2 / 2 / 2, khung sửa 3 / 4 / 4, nút 6 / 7 / 8.
