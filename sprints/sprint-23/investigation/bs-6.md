# Điều tra bổ sung #6 — Q27 = A: bản thử vẽ đúng vị trí bảng của ERD React — 2026-12-29

Đường dẫn `trial/` = `tools/erd-gpui-trial/`, `fe/` = `frontend/src/pages/erd/`.

## P1. Lấy vị trí mọi bảng do ERD React xếp

Vị trí đầy đủ nằm sẵn trong trang ERD: `layoutErd` (ELK `layered`, [erdLayout.ts:31](frontend/src/pages/erd/utils/erdLayout.ts)) → `erdStore` `t.positions` (`fe/stores/erdStore.ts:324,343`) → `buildNodes` (`fe/components/ErdCanvas.tsx:54-68`) → prop `nodes={nodes}` của `<ReactFlow>` (`ErdCanvas.tsx:166`). `onlyRenderVisibleElements` (`:185`) chỉ cắt DOM, không cắt mảng.

| Cách | Sửa code app | Đủ 2000 bảng + tên | Ghi chú |
|---|---|---|---|
| A. Bước mới trong `trial/scripts/measure-react.mjs`: `page.evaluate` đi từ DOM `.react-flow` qua khoá `__reactFiber$…`, lần `.return` tới fiber có `memoizedProps.nodes` là mảng | không | có: `id`, `position`, `width`, `height` mọi bảng | dựa vào nội bộ React; **chưa xác minh khi chạy** (bản build production vẫn giữ tên prop). Kiểm: số phần tử = số bảng |
| B. Lia khung nhìn ở zoom 0,1, gom `.react-flow__node[data-id]` và `translate(x,y)` trong `style.transform` | không | có nếu lia phủ hết | chỉ DOM công khai; phải lia nhiều lần (120 bảng mỗi màn) |
| C. Đọc `rect.react-flow__minimap-node` (MiniMap vẽ mọi node, `ErdCanvas.tsx:194`; `@xyflow/react` 13.1.0 `dist/index.js`) | không | đủ toạ độ, **không có id/tên** (chỉ theo thứ tự mảng `nodes`) | chỉ dùng đối chiếu số lượng, khung bao |
| D. Chạy `elkjs` ngoài app trên schema của bản thử | không | phải dựng lại đúng thứ tự vào ELK (thứ tự metadata Postgres `ORDER BY n.nspname, c.relname`, `rust/src/drivers/postgres/schema.rs:133`, theo collation DB) | không phải vị trí app thật |
| E. App tự xuất vị trí (window global, file) | có | có | không cần nếu A hoặc B chạy |

Ưu tiên không sửa app: A, dự phòng B.

Dữ kiện cho bước lấy:
- `id` = `encodeURIComponent(schema)/encodeURIComponent(table)` (`fe/utils/erdGraph.ts:22-23`); tên bảng = `decodeURIComponent(id.split('/')[1])`. Khớp với bản thử **theo tên**, không theo chỉ số (React xếp theo tên trong DB, bản thử theo chỉ số sinh: `trial/src/schema/generate.rs:96-101`).
- Toạ độ là góc trên trái, đơn vị px canvas ở zoom 1; cỡ node hai bên cùng công thức: rộng 16 rem, cao (2 + 1,5 × số cột) rem (`erdLayout.ts:21-24`, `trial/src/erd/layout.rs:22-27`).
- rem theo cỡ giao diện 14/16/18 (`trial/src/theme/mod.rs:39-41`); vị trí React chỉ đúng cho cỡ đã lấy (đổi cỡ thì React xếp lại, `ErdCanvas.tsx:232-234`). Script đo chạy `medium` (`measure-react.ps1` `Start-App`).
- Lấy sau bước `open` (`measure-react.mjs:59-77`); hàm `steps` ở `:198`, `.ps1` gọi qua `Invoke-Step` và chỉ đọc dòng output cuối dạng JSON (`measure-react.ps1` `Invoke-Step`): 2000 bản ghi nên ghi ra file thay vì stdout là một điểm phải tính.
- Bench `drag` dời bảng rồi trả về (`measure-react.mjs:131,143`); lấy vị trí trước bench thì không phụ thuộc việc đó.
- DB `erd<N>` chỉ được tạo khi chưa có (`measure-react.ps1` `Initialize-Database`): DB cũ sinh từ generator cũ sẽ lệch schema. Kiểm: chiều cao từng bảng React = `node_size` của bản thử cùng tên.
- ELK chạy lại có ra đúng vị trí cũ không: **chưa xác minh**; kiểm bằng cách lấy hai lần (hai lần mở app) rồi so.

## P2. Chỗ bản thử nhận vị trí thay `layout_graph`

Luồng: `trial/src/main.rs:12-66` (`cli::parse` → `generate` → `Screen::new`) → `screen.rs:99-134` (`build_graph`, `relayout`) → `screen.rs:146-171` (luồng nền: **`layout_graph` ở `:153`**) → `build_diagram(&rects, …)` `:174-216` → `canvas_graph` (`:801-` , đặt `node.pos` = `rect.x/y`).

| File | Phải đổi gì | Dòng |
|---|---|---|
| `trial/src/cli.rs` | thêm cờ (kiểu `PathBuf`, cùng mẫu `--ready-file`/`--emit-sql`): `USAGE`, field `Args`, mặc định trong `parse`, nhánh `match` | `:4-7,49-58,63-72,79-91` |
| `trial/src/main.rs` | đưa đường dẫn/vị trí đã đọc vào `Screen` (hiện chỉ có `set_measure` sau `new`; `new` gọi `relayout` ngay ở `screen.rs:131`, nên setter đặt sau `new` vẫn kịp đổi chỉ khi task nền đọc từ field sau đó — task chụp giá trị tại `:149-154`) | `main.rs:51-62` |
| `trial/src/erd/screen.rs` | nguồn `rects` tại `:152-154` | `:92,131,146-171` |
| `trial/src/erd/layout.rs` | chỗ đặt hàm dựng `Vec<Rect>` từ vị trí (nếu planner muốn test được): hợp đồng đầu ra như `layout_graph` | `:38-68` |

Hợp đồng `rects` mà `build_diagram` nhận:
- Một `Rect` mỗi bảng, **đúng thứ tự `schema.tables`** (`graph.column_counts`, `graph.rs:35-38`); `width/height` = `node_size(cột, size)`.
- `layout_graph` dời gốc khung bao về (0, 0) (`layout.rs:61-66`); ELK có lề nên toạ độ React không bắt đầu từ 0. `fit_all` và `start_motion` đều tính theo `bounds` (`screen.rs:537-558`, `screen/measure.rs:176-192`); lưới nền theo toạ độ tuyệt đối.
- Thiếu tên bảng trong file: nhánh lỗi sẵn có `Result<Vec<Rect>, String>` → `screen.rs:161-163` (đang đo thì thoát mã 1 kèm một dòng).
- `relayout` còn được gọi khi đổi cỡ giao diện (`screen.rs:583-585`): dùng cùng nguồn.
- `layout_ms` trong ready file (`measure.rs:160`, `bench.rs:38`) khi nạp vị trí không còn là thời gian xếp; số này và `startToReadyMs` không so được với số cũ.
- `serde`, `serde_json` đã có trong `trial/Cargo.toml`.

Nơi gọi và test:

| Symbol | Nơi gọi | Test sẵn có |
|---|---|---|
| `pub struct Args`, `parse(args: &[String]) -> Result<Args, String>` | `main.rs:15` | `trial/tests/cli.rs`: `defaults()` `:121-131` và các literal `Args {…}` `:159,189` không biên dịch nếu thêm field; `:233-249` kiểm `USAGE` chứa từng cờ |
| `Screen::new(schema, start_zoom, window, cx)` | `main.rs:59` | không thấy test gọi `Screen::` (grep `trial/tests`) |
| `layout_graph(graph, size, engine)` | `screen.rs:153` | `trial/tests/erd_layout.rs:189,215`, `trial/tests/perf_erd.rs:33` (không đổi nếu chữ ký giữ nguyên) |

Người gọi cờ mới: `trial/scripts/measure.ps1:43,63` (`-ArgumentList` cho ready và bench); `trial/scripts/README.md`.

## P3. Cùng vị trí vẫn chưa bảo đảm cùng số bảng phải vẽ (ảnh hưởng Q27)

| Khác biệt | React | Bản thử |
|---|---|---|
| Bề rộng canvas | cây 18% + canvas 60% + panel thuộc tính 22% (`fe/components/ErdWorkspace.tsx:66-84`) | chỉ sidebar 0,18, canvas phần còn lại, không có panel phải (`screen.rs:62,652,780-798`) |
| Bảng đưa vào giữa | gần tâm pane nhất **trong số node đang dựng** (`measure-react.mjs:111-113`); khung nhìn lúc đó do lần đo trước để lại | gần tâm khung bao toàn sơ đồ nhất (`screen/measure.rs:176-192`) |
| Sơ đồ mở ra vùng trống | bấm `Größe_107` rồi đo (`measure-react.mjs:67-74`); `out/react-runs-1000.csv` `openedBlank=1` cả 3 lần; dòng 2000 bảng có `startToReadyMs` (không trống) | không có tương đương |

- `drive()` trả `zoom`, `visibleTables` (`:126`), không trả `middle.dataset.id` lẫn cỡ pane (`area`, `:84`): muốn đối chiếu hai bên phải thu thêm hai giá trị này. Bản thử báo `visible_tables` theo `visible_canvas_rect` (`measure.rs:193-214`).
- Cạnh nối (đường đi) hai bên vẫn vẽ khác nhau; Q27 chỉ đồng nhất vị trí bảng.

## Dòng điều tra cũ đã sai
Không có (chủ đề mới).
