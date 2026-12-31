# U11 bước 8, vòng 2 (CHƯA MỞ) — SP-23/erd_gpui_trial

- Phần của [U11.md](U11.md). Chỉ làm khi planner mở vòng này theo điều kiện dưới đây.

## Hợp đồng riêng của vòng 2
Bước 8, vòng 2 (chỉ khi vòng 2 được mở):
```rust
// erd/card.rs (tạo; `pub mod card` trong erd/mod.rs). Mọi số là px màn hình, gốc ở góc trên trái card.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct RowCells { pub key_x: f32, pub name_x: f32, pub name_width: f32, pub type_x: f32, pub type_width: f32 }
pub fn header_text(width: f32, zoom: f32, size: UiSize) -> (f32, f32); // (x, bề rộng tối đa của chữ)
pub fn row_top(row: usize, zoom: f32, size: UiSize) -> f32;
pub fn row_cells(width: f32, zoom: f32, type_text: f32, size: UiSize) -> RowCells;

// erd/edge.rs
pub fn labelled_edges(graph: &Graph, selection: Selection) -> Vec<usize>;
```
- `width`: bề rộng card trên màn hình (`extent.width * zoom`). `pad = rem(size, 0.5) * zoom`, `gap = rem(size, 0.375) * zoom`, `key = rem(size, 1.5) * zoom`, `content = width - 2 * pad`.
- `header_text` = `(pad, max(0, content))`. `row_top` = `(rem(size, 2.0) + row * rem(size, 1.5)) * zoom`.
- `row_cells`: `type_text` là bề rộng chữ kiểu dữ liệu khi chưa cắt, đã làm tròn lên. `type_width = min(type_text, 0.4 * content)`, `key_x = pad`, `name_x = pad + key + gap`, `type_x = width - pad - type_width`, `name_width = max(0, type_x - gap - name_x)`.
- `labelled_edges`: chỉ số tăng dần trong `graph.edges` của các cạnh có `label` và thuộc đúng FK đang chọn; `Selection::None`, `Selection::Table` → rỗng.
- `Diagram` thêm `labelled: Vec<usize>`: các cạnh đang có nhãn trong `store`; lúc tạo là mọi cạnh có `label`.

## Bước
     **Vòng 2 — CHƯA MỞ** (số ở log 44; dữ kiện crate ở `bs-8`). Card thu gọn đã vẽ bằng `canvas` ở U23: khi mở, planner sửa vòng này để chỉ làm phần chi tiết (có cột) và nhãn cạnh. Không viết test, không sửa code của vòng này khi planner chưa ghi "mở vòng 2" ở §Thứ tự chạy. Planner chỉ mở khi 8b hoặc 8c không đạt **và** khung lỡ đi cùng `drawMs` dài: vòng này làm rẻ nhãn cạnh và nội dung card, tức chỉ rút ngắn `drawMs`, **không đổi hình**. `drawMs` đã ≤ 16,7 mà vẫn lỡ khung → vòng này không chữa được, planner tìm nguyên nhân khác.
       1. **Chụp ảnh gốc trước khi sửa code**, bản release hiện tại, 2000 bảng, seed 1, cửa sổ phóng to, lưu ở `gt/out/card/before/`:
          - sáng, `medium`, zoom 0,1; 0,29; 0,3; 1 (`--zoom`), không chọn gì;
          - tối, `medium`, zoom 1; sáng `small`, `large`, zoom 1; tối `medium`, zoom 0,1;
          - sáng, `medium`, zoom 1: đầu, giữa, cuối của bảng dài nhất; một bảng có tên cột hoặc kiểu đang bị cắt `…`;
          - sáng, `medium`, bấm ở thanh bên: một bảng; một FK đơn; một FK nhiều cột; một trong hai FK cùng cặp bảng, nếu schema có;
          - sáng, `medium`: kéo một bảng có FK sang phải khoảng 200 px khi chưa chọn FK nào, rồi bấm FK đó ở thanh bên. Ghi tên bảng, tên FK, toạ độ chuột đầu và cuối vào log để làm lại y hệt ở điểm 4.
       2. **Nhãn chỉ gắn vào cạnh của FK đang chọn**:
          - `canvas_graph` giữ nguyên: nhãn vẫn có ở lần dựng đầu để crate dàn vị trí nhãn như hiện nay (`bs-8` ý 1, dòng `auto_label_progress`).
          - `screen.rs`, thêm `Screen::sync_labels(&mut self, cx)`: `next = labelled_edges(&self.graph, self.selection.get())`; bằng `diagram.labelled` → thôi. Khác → một `remote_transaction`: cạnh có trong `labelled` mà không có trong `next` đặt `None`, cạnh mới có trong `next` đặt `edge.label.clone()`; `cx.notify()` trong `store.update`; `Ok` thì gán `labelled = next`, `Err` thì `eprintln!` một dòng, giữ `labelled` cũ.
          - Gọi ở hai chỗ: trong `after_first_paint`, sau khi khung sơ đồ đã có cỡ và trước `start_measure`; trong `select`, ngay trước `diagram.canvas.update(..)`.
          - `label_renderer` giữ nguyên.
       3. **Card là một phần tử `canvas`**. `node_renderer` trả về một `canvas(prepaint, paint)` cỡ `extent * zoom` thay cho cây `div`; `ctx.set_corner_radius(..)`, `node_style`, `visible_rows` (cùng tham số), `column_view`, `quantize_font` dùng như hiện nay. Hình học lấy từ `card.rs`.
          - Closure `prepaint`: `bounds` không giao `window.content_mask().bounds` → trả `None`, `paint` không vẽ gì (crate dựng cả node ngoài khung nhìn: 184 node, 138 thấy được). Còn lại thì shape chữ của header và các hàng thấy được.
          - Phông: lấy `window.text_style()`, đổi `font_size` và `font_weight` (header 600, khoá 400, tên theo `view.name_weight`, kiểu 400), màu như cây `div` cũ; chiều cao dòng là `line_height_in_pixels(window.rem_size())` của chính style đó.
          - Cắt chữ tên bảng, tên cột, kiểu: `shape_line` cả chữ trước; chỉ khi `width` lớn hơn chỗ mới gọi `truncate_line` với `…`, `TruncateFrom::End`, rồi shape lại. Chữ khoá không cắt. Tên bảng hay cột có `\n` → thay bằng dấu cách trước khi shape (`shape_line` không nhận).
          - Closure `paint`, trong `with_content_mask` bằng `bounds`, đúng thứ tự cũ: nền `style.bg` bo góc; nền header và viền dưới 1 px (`header_border`); chữ header; chữ từng hàng; cuối cùng viền ngoài `style.border_width * zoom` bo góc, nền trong suốt. Chữ căn giữa dọc trong header và hàng, căn trái.
       4. **So ảnh**: chụp lại đúng danh sách ở điểm 1 vào `gt/out/card/after/`, so từng pixel bằng script tạm trong `gt/out/`. Ghi số pixel khác của từng ảnh vào log.
          - Chấp nhận: giống hệt, hoặc chỉ khác vì chữ hay viền lệch ≤ 1 px do làm tròn. Phải giống: nội dung chữ, chỗ cắt `…`, màu, độ đậm, thứ tự lớp, bo góc, vị trí hàng và cạnh.
          - Card khác quá mức đó → sửa cho khớp trước khi đo. Không khớp được → bỏ điểm 3, giữ cây `div` cũ, "Báo cho planner" kèm cặp ảnh.
          - Nhãn FK lệch > 1 px ở bất kỳ ảnh nào → bỏ điểm 2 (gồm `sync_labels`, field `labelled`; giữ `labelled_edges` và test), ghi rõ ảnh nào lệch bao nhiêu, vẫn làm tiếp 8a.
       5. **Kiểm tay** trên bản release: bấm FK A, FK B, một bảng, chỗ trống → mỗi lúc chỉ có nhãn của FK đang chọn; đổi theme và cỡ khi đang chọn FK → nhãn còn, đúng chỗ; kéo bảng → card theo chuột, cạnh đúng hàng; bấm nhanh nhiều FK → không khựng.

## Case mới
| Task | Hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|
| U11 b8 v2 (chỉ khi vòng 2 được mở) | `card::header_text`, `card::row_top` | `medium`: `header_text(256, 1)` → (8, 240); `header_text(128, 0.5)` → (4, 120); rộng 10, zoom 1 → bề rộng 0. `row_top(0, 1)` → 32, `row_top(3, 1)` → 104, `row_top(3, 0.5)` → 52; ở 3 cỡ, `row_top(n) + rem(size, 1.5) * zoom / 2` bằng `row_center(Some(n), size) * zoom` (cạnh đúng hàng); so tới 1e-3 |
| U11 b8 v2 (chỉ khi vòng 2 được mở) | `card::row_cells` | `medium`, (rộng, zoom, chữ kiểu) → (`key_x`, `name_x`, `name_width`, `type_x`, `type_width`): (256, 1, 50) → (8, 38, 154, 198, 50); (256, 1, 200) → (8, 38, 108, 152, 96); (128, 0.5, 25) → (4, 19, 77, 99, 25); chữ kiểu 0 → `type_width` 0, `type_x` 248; (40, 1, 50) → `name_width` 0, `type_width` 9,6; `small`, `large` theo công thức; so tới 1e-3 |
| U11 b8 v2 (chỉ khi vòng 2 được mở) | `edge::labelled_edges` | FK 2 cột và FK 1 cột: chọn FK 2 cột → đúng 1 chỉ số, là cặp cột đầu; chọn FK kia → chỉ số của nó; hai FK cùng cặp bảng → chỉ FK được chọn; `None`, `Table(0)`, FK không có cạnh, đồ thị rỗng → rỗng |
