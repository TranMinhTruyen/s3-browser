# Plan SP-23/erd_gpui_trial (R1)

- Câu trả lời liên quan: Q1 = A, Q2 = B, Q3 = A, Q4 = A, Q5 = A, Q11–Q15, Q16 = B (một branch, đủ N1–N10; file này được phép vượt trần 25 KB).
- Hợp đồng dùng chung cần đọc thêm: không có. Viết tắt: `gt/` = `tools/erd-gpui-trial/`, `gc/` = `gt/src/components/`, `ERD/` = `frontend/src/pages/erd/`, `FC/` = `frontend/src/components/`, `bs-N` = `investigation/bs-N.md`.

## Thứ tự chạy
1. Phần đo: N1 → N2 → N3 → N4. Mỗi task: `rust-tester` viết test trước (fail), `rust-native` làm cho pass.
2. **Cổng dừng** (Q13), orchestrator đọc bảng tóm tắt năm cổng trong `gt/REPORT.md`:
   - Có cổng `KHÔNG ĐẠT` → dừng, chưa viết test hay code N5–N10, hỏi người dùng: dừng ở bản thử, hay vẫn viết component.
   - Không có cổng `KHÔNG ĐẠT` (`chờ người dùng` không chặn) → làm tiếp.
3. Phần component: N5 → N6 → N7 → N8 → N9 → N10, cùng cách TDD. Test của N5–N9 chỉ viết sau cổng dừng. Kết quả phần này không đổi kết luận năm cổng.

Branch tách từ `staging`, không phụ thuộc branch nào của sprint.

## Hiện trạng và bảng tác động
- Không chạm chức năng cũ — căn cứ: `investigation/R1.md` §1.3, §1.4 (process riêng, dữ liệu giả). Vì vậy không có RG.
- Hình phải giống: ERD ở "Đặc tả ERD hiện tại" của `investigation/R1.md`; component ở `bs-4` câu 3 (kích thước, trạng thái, phím) và câu 4; danh sách ở `bs-3` câu 1, 2. API crate, đo RAM, cách ly dữ liệu ở `bs-1` §1–3.
- Chưa xác minh: RAM của ERD hiện tại; thành phần `gpui-component` ứng với từng component (`bs-4` câu 5), N1 bước 6 kiểm.

## Quyết định kỹ thuật
1. Crate `gt/` có `[workspace]` rỗng riêng, `Cargo.lock` được commit, `.gitignore` chứa `/target/` và `/out/` (Q1).
2. Ghim `gpui-kit = "=1.1.0"`, `jellyflow-gpui-kit = "=0.21.0"`, `jellyflow-layout = "=0.21.0"`; đã build đạt trên máy này.
3. Đủ TDD (Q2). Logic nằm ở hàm thuần không phụ thuộc cửa sổ, có unit test. Hàm `render` chỉ dựng phần tử từ dữ liệu đã tính; chứng minh bằng ảnh và số đo, log ghi hàm nào không có unit test và lý do.
4. Layout dùng `jellyflow-layout`, thuật toán `shoal`; không đạt N3 bước 3 thì `dagre`. Không phải ELK nên vị trí bảng khác ERD hiện tại: báo cáo liệt kê, người dùng xem ảnh rồi quyết.
5. Cổng 2 (Q3): RAM bản thử ≤ 50% phần tăng thêm khi mở ERD hiện tại, cùng 2000 bảng.
6. Nét chữ lệch do bộ dựng chữ được chấp nhận khi cỡ, độ đậm, vị trí, chỗ cắt chữ khớp và người dùng đã xem ảnh cặp đôi (Q4).
7. Bộ gõ, DPI, hai màn hình do người dùng kiểm tay (Q5): cổng 3 ghi `chờ người dùng`. Cổng 5 ghi `chờ người dùng` khi điểm khác không sửa được chỉ gồm hai loại ở Quyết định 4 và 6; có loại khác → `KHÔNG ĐẠT`.
8. Component (Q11, Q14) chuyển khi vẽ được chỉ từ prop và callback: không đọc store, không gọi backend hay Wails, không chỉ là lớp nối. Bản GPUI giữ quy tắc đó và không import `schema`, `erd`. Mọi chữ hiển thị truyền qua prop.
9. Nền của từng component: thành phần `gpui-kit` khi chỉnh được đủ màu, cỡ, bo góc, trạng thái và phím ở `bs-4` câu 3; thiếu một điểm → tự vẽ bằng phần tử `gpui`, chỉ dùng `gpui-kit` cho phần nhập chữ và cuộn. Ghi lựa chọn vào `gt/COMPONENTS.md`.
10. Component không chuyển (ghi nguyên bảng này vào `gt/COMPONENTS.md`):

| Component | Lý do |
|---|---|
| `layouts/MainLayout` | khung app: event Wails, workspace, cửa sổ tải của S3 |
| `modals/setting/*` (3 file) | đọc `settingStore`, `updateStore`, mở URL qua Wails |
| `layouts/AppUpdateToast`, `providers/MotionProvider`, `modals/lazyModals`, `tabs/TabStrip` | không có hình riêng, chỉ là lớp nối |
| `pages/*/components`, `pages/*/modals` (gồm `SqlEditor`) | thuộc một màn hình, không nằm trong thư mục dùng chung |

## Hợp đồng giữa các lớp
Không có hợp đồng với app.

### Dòng lệnh
| Lệnh | Kết quả |
|---|---|
| `erd-gpui-trial --tables <N> [--seed <S>] [--theme light\|dark] [--size small\|medium\|large] [--zoom <Z>]` | cửa sổ ERD 1280x800, tối thiểu 1024x640; mặc định 1000 bảng, seed 1, `light`, `medium`, fit toàn sơ đồ |
| thêm `--bench pan\|zoom\|drag --out <file.json>` | chạy 600 khung hình rồi thoát, ghi JSON |
| thêm `--ready-file <file.json>` | ghi JSON khi khung hình đầu có sơ đồ đã hiện, cửa sổ vẫn mở |
| `erd-gpui-trial --emit-sql <file.sql> --tables <N> [--seed <S>]` | ghi DDL PostgreSQL của đúng schema đó, không mở cửa sổ |
| `erd-gpui-gallery [--section <id>] [--open <id>] [--theme ..] [--size ..] [--ready-file <file>]` | cửa sổ mẫu 1280x800; mặc định `buttons`; trong cửa sổ đổi được mục, theme, cỡ |

JSON bench: `{"tables":2000,"columns":75000,"scenario":"pan","zoom":0.1,"frames":600,"avgMs":16.7,"p95Ms":17.0,"maxMs":17.1,"visibleTables":449}`. JSON ready: `{"tables":2000,"columns":75000,"startToReadyMs":0,"layoutMs":0}`; của gallery: `{"section":"buttons"}`. Tham số sai → cách dùng ra stderr, mã thoát 2.

`section`: `buttons`, `display`, `inputs`, `combobox`, `modals`, `tabs`, `data_grid`, `mongo`. `open`: `combobox`, `confirm`, `date_time`, `export_profile`, `import_password`, `toast`, `grid_menu`.

### Khung component (`gc/mod.rs`)
- Thư mục con như `FC/`, tên snake_case: `buttons/`, `display/{data_grid,json_list,mongo_view}/`, `inputs/combobox/`, `layouts/window/`, `modals/header/`, `tabs/`. Một component một file, struct cùng tên với React.
- `VisualState { hovered, selected, disabled, loading, error: bool }` (`Default` là false hết); `ComponentStyle { bg, fg, border: Hsla, height, radius, font_size: f32 }` (px).
- Mỗi component có `style(state: VisualState, theme: &AppTheme) -> ComponentStyle`; `Button`, `ActionIcon` thêm tham số đầu `ButtonVariant { Filled, Gray, Green, Red, Quiet }`.

## Task native (rust-native)
### N1 — Crate và bộ sinh schema (R1)
- **Mục tiêu**: crate build được và một schema giả dùng chung cho bản thử lẫn ERD hiện tại.
- **File (tạo)**: `gt/Cargo.toml`, `gt/Cargo.lock`, `gt/.gitignore`, `gt/rust-toolchain.toml` (theo `tools/s3b-check/`), `gt/README.md`, `gt/COMPONENTS.md`, `gt/src/{lib,main,cli}.rs`, `gt/src/schema/{mod,generate,sql}.rs`; test trong `gt/tests/`.
- **Bước thực hiện**:
  1. Tạo crate theo Quyết định 1–2, feature `profiler` của `gpui-kit` bật sẵn. Chạy `cargo update --precise 1.1.0` cho `gpui-base`, `gpui-component`, `gpui-component-macros`, `gpui-kit-assets`; Cargo từ chối thì giữ 1.2.0 và ghi vào `gt/README.md`. Dependency trực tiếp thêm: chỉ `serde`, `serde_json` (feature `preserve_order`).
  2. `cli.rs`: `parse` phân tích tham số theo Hợp đồng, hàm thuần trả `Result<Args, String>`.
  3. `schema/mod.rs`: `Schema`, `Table`, `Column` (tên, kiểu, `not_null`, `is_pk`, `is_fk`), `ForeignKey` (tên, bảng và cột nguồn, bảng và cột đích, `on_delete`, `on_update`).
  4. `generate.rs`: `generate(tables, seed)` tất định. 1000 bảng → 36.500 cột; 2000 bảng → 75.000 cột; khoảng 467 FK mỗi 1000 bảng; có FK nhiều cột, FK tự trỏ, bảng không có quan hệ, bảng 1 cột, bảng 200 cột, tên dài 63 ký tự, tên chữ Việt, Nhật, Trung, Nga, Đức.
  5. `sql.rs`: `to_sql` xuất DDL vào schema `erd_trial`: `CREATE TABLE` trước, `ALTER TABLE ADD CONSTRAINT` sau; định danh trong dấu nháy kép, dấu nháy kép trong tên được nhân đôi. Ghi file lỗi → stderr, mã thoát 1.
  6. Sau khi build, đọc source `gpui-component` trong cargo registry và `https://gpui-kit.com/component/<tên>/` (slug đã có: `button`, `checkbox`, `switch`, `slider`, `progress`, `badge`, `input`, `textarea`, `number-input`, `otp-input`, `color-picker`, `select`, `combobox`, `tabs`, `dialog`, `notification`, `calendar`, `time-field`, `data-table`, `tree`, `virtual-list`, `menu`, `tooltip`, `title-bar`), lập bảng ở `gt/COMPONENTS.md`: component React → thành phần `gpui-kit` kèm `file:line` → điểm không chỉnh được → bọc hay tự vẽ theo Quyết định 9. Đủ mọi component ở N2, N5–N9.
- **Hiệu năng**: PERF-N1-01: `generate(2000, 1)` ≤ 200 ms bản release.
- **Không được làm**: sửa `rust/`, `Taskfile.yml`, `build/`, `.github/`, `go.mod`, `frontend/`.
- **Test**: rust-tester, bước 2–5; bước 1, 6 không test được: build và tài liệu.
- **Tiêu chí xong**: `cargo build --release --locked` đạt; SQL của 2000 bảng nạp được vào Postgres test; `gt/COMPONENTS.md` không còn dòng "chưa xác minh".

### N2 — Theme và component ERD cần (R1)
- **Mục tiêu**: kiểu hiển thị khai báo một chỗ, component đặt đúng chỗ trong `gc/` từ đầu.
- **File (tạo)**: `gt/src/theme/{mod,tokens}.rs`, `gc/mod.rs`, `gc/buttons/{mod,action_icon,button}.rs`, `gc/display/{mod,badge,list_row,truncated_text}.rs`, `gc/inputs/{mod,field_input}.rs`, `gc/layouts/mod.rs`, `gc/layouts/window/{mod,title_bar,window_controls}.rs`; `gt/src/lib.rs` (sửa).
- **Bước thực hiện**:
  1. `tokens.rs`: hằng số màu sáng, tối, màu loại, thang gray/blue/dark, bo góc 8/11 px và pill, cỡ chữ theo 3 cỡ; chép từ các dòng `design.css` ghi ở `bs-4` §Token chung; mỗi nhóm một struct.
  2. `UiSize { Small, Medium, Large }` → cỡ gốc 14/16/18 px; `rem(size, value)` là nơi duy nhất đổi rem sang px.
  3. `AppTheme { mode, size }` là global; đổi `mode` hoặc `size` cập nhật cả theme của `gpui-kit` và vẽ lại cửa sổ. Trang docs `theme` không nêu API đổi chế độ, bo góc, cỡ chữ: lấy chữ ký từ source crate.
  4. Component theo §Khung component. `title_bar` kéo cửa sổ và chứa `window_controls` (thu nhỏ, phóng to/khôi phục, đóng). `field_input` ở task này: loại chữ có icon trước, báo thay đổi sau khi bộ gõ chốt chữ. `list_row` theo `.ds-row` (React không có file riêng).
- **Phụ thuộc**: N1.
- **Không được làm**: màu hay cỡ viết trực tiếp ngoài `theme/`.
- **Test**: rust-tester, bước 1–4 (bước 4: `style`).
- **Tiêu chí xong**: thay giá trị một token đổi mọi nơi dùng nó.

### N3 — Sơ đồ ERD (R1)
- **Mục tiêu**: vẽ và thao tác sơ đồ như phần canvas của ERD hiện tại.
- **File (tạo)**: `gt/src/erd/{mod,graph,layout,selection,search,table_node,edge,canvas,screen}.rs`; `gt/src/{lib,main}.rs` (sửa).
- **Dùng lại**: `bs-1` §2: `FlowCanvas::new`, `node_renderer`, `track_port`, `edge_label_renderer`, `EdgeRoute::SmoothStep`, `fit_view`, `center_on`, `fit_bounds`, `jellyflow_layout::layout`. Quy tắc đồ thị theo `ERD/utils/erdGraph.ts:32-108`.
- **Bước thực hiện**:
  1. `graph.rs`: `build_graph(&Schema)` → node, một cạnh mỗi cặp cột, nhãn chỉ ở cạnh của cột đầu; cổng theo hàng cột ở hai bên.
  2. `layout.rs`: node rộng 16 rem, header 2 rem, mỗi hàng 1,5 rem theo `UiSize`; `layout_graph` hướng trái sang phải, `nodesep` 40, `ranksep` 120, bỏ FK tự trỏ khi sắp xếp.
  3. Hàm kiểm sau khi sắp xếp: không hai node nào chồng nhau, khoảng cách dọc ≥ 40 px, giữa hai tầng ≥ 120 px (sai số 1 px). `shoal` không đạt với 1000 bảng → `dagre`, ghi vào báo cáo; cả hai không đạt → dừng, "Báo cho planner".
  4. Layout chạy ở luồng nền, cửa sổ hiện trạng thái đang tải; xong thì fit toàn sơ đồ, lề 5%, zoom tối đa 1.
  5. `table_node.rs`: header trộn màu nhấn 20%, hàng cột có nhãn PK/FK, tên, kiểu, `*` khi NOT NULL, chữ dài cắt bằng dấu ba chấm; viền 1,5 px, khi chọn 3 px. Zoom < 0,3: chỉ hiện header, viền 5 px, khi chọn 14 px.
  6. `edge.rs`: đường `SmoothStep` có mũi tên, bám đúng hàng cột ở hai đầu; nhãn FK chỉ hiện ở FK đang chọn và nằm trên node.
  7. `canvas.rs`: zoom 0,1–2; kéo nền để di chuyển, lăn chuột để zoom, nút phóng to, thu nhỏ, fit; lưới 20 px (đậm mỗi 100 px), ẩn khi zoom < 0,3; minimap 176x120 px nhân hệ số cỡ giao diện; kéo bảng. Kéo hay lăn chuột trên minimap không được crate hỗ trợ → ghi vào báo cáo là phải tự viết, không tự viết trong sprint.
  8. Chỉ dựng phần tử cho node và cạnh giao với khung nhìn.
  9. `selection.rs`: chọn bảng → tô bảng, các FK và bảng liên quan; chọn FK → tô FK, hai bảng, hai cột; bấm nền → bỏ chọn. Chọn từ danh sách: bảng → đưa vào giữa, zoom ít nhất 0,3; FK → hiện đủ hai bảng.
  10. `search.rs`, `screen.rs`: ô tìm theo tên bảng (không phân biệt hoa thường, đúng Unicode), danh sách kết quả chỉ dựng dòng đang hiện, bấm một dòng → chọn và đưa bảng vào giữa; nút đổi sáng/tối và 3 cỡ; đổi cỡ → tính lại layout, giữ bảng đang chọn.
- **Hiệu năng**: PERF-N3-01: `build_graph` + `layout_graph` 2000 bảng ≤ 1,1 s bản release. PERF-N3-02: tìm trong 2000 bảng ≤ 5 ms.
- **Phụ thuộc**: N2.
- **Không được làm**: nối database, tab, panel thuộc tính, modal Create FK, bảng ghost.
- **Test**: rust-tester, bước 1–3, 5–6 (hàm kiểu), 8–10; bước 4, 7 kiểm bằng ảnh và số đo N4, giới hạn zoom có unit test.
- **Tiêu chí xong**: mở 1000 và 2000 bảng, mọi thao tác ở bước 7, 9, 10 chạy được ở hai theme và 3 cỡ.

### N4 — Đo và báo cáo (R1)
- **Mục tiêu**: đủ số liệu để chấm năm cổng của `requirement.md:39-45`.
- **File**: `gt/src/bench.rs`, `gt/scripts/measure.ps1`, `gt/scripts/README.md`, `gt/REPORT.md`, `gt/report-images/*.png` (tạo); `gt/src/{main,lib}.rs` (sửa).
- **Dùng lại**: `App::foreground_journal()` (`bs-1` §2), `test-env/mem-bench.ps1` (`-ProcessName`, cách ly `APPDATA`), không sửa script này.
- **Bước thực hiện**:
  1. `bench.rs`: `pan`, `zoom`, `drag` 600 khung hình, mỗi khung gọi `request_animation_frame`; thời điểm hiển thị lấy từ journal; `summarize(&[f64])` trả trung bình, p95, lớn nhất. Journal không có sự kiện hiển thị → lỗi ra stderr, mã thoát 1, không ghi số suy đoán.
  2. `measure.ps1`: mỗi phép đo 3 lần, lấy trung vị; đo Private Working Set, bộ nhớ GPU của process (bộ đếm `GPU Process Memory`), thời gian tới khi thấy sơ đồ, thời gian layout; ghi CSV vào `gt/out/`. Chỉ dừng process do chính script mở, theo id.
  3. Chuẩn bị ERD hiện tại: build bản đo và cách ly theo `bs-1` §3; nạp SQL từ `--emit-sql` vào Postgres test (profile `db`, cổng 10032); mở ERD bằng chuột phải node schema. Có `S3Browser.exe` khác đang chạy → không tắt nó; ghi `BLOCKED`, đưa vào "Cần hỏi người dùng".
  4. Đo ERD hiện tại với 1000 và 2000 bảng: RAM cả cây process trước và sau khi mở ERD, tách process WebView2 và process Go; khung hình `pan`, `zoom`, `drag` qua CDP bằng `requestAnimationFrame`, cùng 600 khung, cùng cỡ cửa sổ.
  5. Đo bản thử cùng dữ liệu, cửa sổ, zoom 0,1 và 1; thêm cỡ exe release, thời gian build sạch (`CARGO_TARGET_DIR` mới ở thư mục tạm).
  6. Ảnh cặp đôi cùng dữ liệu, cỡ cửa sổ, DPI: sáng/tối × 3 cỡ ở zoom 1; thêm zoom 0,1, 0,3, 2 ở cỡ medium, theme sáng. Vị trí bảng khác do layout → đưa cùng một bảng vào giữa ở cả hai ảnh.
  7. `REPORT.md` (tiếng Việt), theo thứ tự: tóm tắt năm cổng (`ĐẠT`, `KHÔNG ĐẠT`, `chờ người dùng`, theo Quyết định 5–7); máy và cách đo; bảng số đo; ảnh cặp đôi và mọi điểm khác (sửa được hay không); component đã có và còn thiếu so với ERD; ma trận chức năng đủ mục của `requirement.md:37` (có sẵn, phải tự viết, không làm được; kèm trang tài liệu hoặc `file:line` của crate); phần chưa vẽ; quy ước dự án phải đổi (Playwright, i18n, theme); rủi ro bảo trì; ước lượng khối lượng nếu chuyển thật.
  8. Rủi ro bảo trì nêu ít nhất: `jellyflow` có từ 2026-05-30, một người bảo trì; `gpui-kit` thiếu bản dịch vi, de, ru, zh-TW; phiên bản crate con lệch; các spec E2E đang mở ERD.
  9. Mục "Người dùng kiểm tay": từng bước gõ tiếng Việt, tiếng Nhật trong ô tìm kiếm, hiện chữ 5 ngôn ngữ, DPI 100/125/150%, kéo giữa hai màn hình; mỗi bước có ô kết quả để trống.
- **Phụ thuộc**: N3.
- **Không được làm**: sửa app, ERD; chấm ĐẠT cho mục chưa đo; đưa đường dẫn máy cá nhân vào báo cáo hay ảnh.
- **Test**: rust-tester, bước 1; bước 2–9 kiểm bằng CSV, ảnh, báo cáo.
- **Tiêu chí xong**: mọi mục của `requirement.md:28-38` có số liệu, ảnh hoặc `chờ người dùng` (chỉ mục ở bước 9 và Quyết định 7).

### Quy tắc chung N5–N9 (Q11, Q14, Q15)
- Phụ thuộc: cổng dừng, rồi task liền trước. Mỗi file `gc/` làm đúng hình, trạng thái, phím của file React cùng tên theo `bs-4` câu 3; nền theo `gt/COMPONENTS.md`.
- Nguồn case: `rust-tester` chuyển mọi case về logic trong test React của component đó (`frontend/src/test/components/**`) thành test Rust, cộng bảng "Case mới" và `style` ở 2 theme, 3 cỡ. Phần vẽ, focus, animation không unit test được: kiểm bằng gallery.
- Mỗi task thêm mục của mình vào `gt/src/gallery/<section>.rs` và dữ liệu mẫu vào `gt/gallery-data.json` (khoá = `section`): đủ biến thể và trạng thái, chữ dài bị cắt, chữ Việt, Nhật. Mục chạy đúng ở 2 theme, 3 cỡ là tiêu chí xong chung.
- Không được làm: sửa `frontend/`, số đo N4; thêm tính năng React không có; để chữ hiển thị cố định trong `gc/`.

### N5 — Component nhỏ và cửa sổ mẫu (R1)
- **Mục tiêu**: nhóm nút, hiển thị, ô nhập đơn giản và khung gallery.
- **File**: `gc/buttons/{loading,close_button}.rs`, `gc/display/{empty_state,status_dot,update_progress,warning_icon,profile_card}.rs`, `gc/inputs/{check_box_input,switch_input,select_input,tags_input,search_input,segmented_control,slider_input}.rs`, `gt/src/bin/erd-gpui-gallery.rs`, `gt/src/gallery/{mod,buttons,display,inputs}.rs`, `gt/gallery-data.json` (tạo); `gc/buttons/{action_icon,button}.rs`, các `mod.rs`, `gt/src/{lib,cli}.rs`, `gt/Cargo.toml` (sửa).
- **Bước thực hiện**:
  1. `cli.rs`: `parse_gallery` theo Hợp đồng; `Cargo.toml` thêm `[[bin]] erd-gpui-gallery`, `default-run = "erd-gpui-trial"`.
  2. `loading.rs`: `LoadingState::{start() -> bool, finish()}`; `start` trả false khi đang chạy. `ActionIcon`, `Button` dùng nó cho callback bất đồng bộ; thêm `Group`, `GroupSection`.
  3. `update_progress.rs`: `progress_view(written: u64, total: u64) -> ProgressView { percent: Option<f32>, animated: bool }`.
  4. `search_input.rs`: `submit_value(&str) -> String`; `slider_input.rs`: `snap(value, min, max, step: f64) -> f64`; `tags_input.rs`: `add_tag(&[String], &str) -> Vec<String>`.
  5. Các file còn lại: chỉ `style` và `render`.
- **Test**: rust-tester, bước 1–5.
- **Tiêu chí xong**: gallery mở được ba mục `buttons`, `display`, `inputs`.

### N6 — FieldInput đủ loại, Combobox, modal, toast (R1)
- **Mục tiêu**: nhóm nhập liệu phức tạp và lớp nổi.
- **File**: `gc/inputs/combobox/{mod,combobox,clear_button,options}.rs`, `gc/layouts/app_toaster.rs`, `gc/modals/{mod,confirm_modal,date_time_picker_modal,export_profile_modal,import_password_modal}.rs`, `gc/modals/header/{mod,modal_header}.rs`, `gt/src/gallery/{combobox,modals}.rs` (tạo); `gc/inputs/field_input.rs`, `gt/src/theme/tokens.rs` (màu và chiều cao của `modalColors`, `modalLayout`), các `mod.rs`, `gt/gallery-data.json` (sửa).
- **Bước thực hiện**:
  1. `field_input.rs`: `FieldKind` đủ 12 loại của `FC/inputs/FieldInput.tsx`; `accepts(kind, &str) -> bool`, `shows_error(kind) -> bool`.
  2. `combobox.rs`: `ComboItem { name, value }`, `filter(&[ComboItem], &str) -> Vec<usize>`, `dropdown_width(content: f32, trigger: f32) -> f32`.
  3. `confirm_modal.rs`: `button_variants(danger: bool) -> (ButtonVariant, ButtonVariant)` (Cancel, OK). Hai modal mật khẩu: `validate(..) -> Result<(), PasswordError>`, kết quả trả qua callback, chữ lỗi truyền qua prop.
  4. `date_time_picker_modal.rs`: tự vẽ lưới ngày vì docs `calendar` không nêu bản địa hoá; `month_grid(year: i32, month: u32, first_weekday: u32) -> [CalendarDay; 42]`, tên tháng và thứ truyền qua prop; giờ, phút, giây có danh sách thả; nút Today. Thư viện ngày: chỉ crate đã có trong `gt/Cargo.lock`.
  5. `app_toaster.rs`: cấu hình đúng dòng AppToaster của `bs-4`.
- **Test**: rust-tester, bước 1–4; bước 5 kiểm bằng ảnh.
- **Tiêu chí xong**: gallery mở được sáu `open` của task (`combobox` tới `toast`).

### N7 — Tab kiểu Chrome (R1)
- **Mục tiêu**: dải tab kéo đổi chỗ, cuộn ngang như `FC/tabs/`.
- **File**: `gc/tabs/{mod,tab_frame,sortable_tab,sortable_tab_row,tab_drag_preview,tab_scroller,tab_const}.rs`, `gt/src/gallery/tabs.rs` (tạo); `gc/mod.rs`, `gt/gallery-data.json` (sửa).
- **Bước thực hiện**:
  1. `sortable_tab_row.rs`: `pick_slot(active, current: usize, drag: (f32, f32), rects: &[(f32, f32)]) -> usize` đúng thuật toán `SortableTabRow.tsx:63-91`; `drag_started(dx: f32) -> bool` ở 5 px; `clamp_drag(left, width, min, max: f32) -> f32`.
  2. `sortable_tab.rs`: `key_action(key: &str, ctrl: bool, shift: bool) -> Option<TabAction>` với `TabAction { Select, MoveLeft, MoveRight }`.
  3. `tab_scroller.rs`: `scroll_step(current, target, dt_ms, tau_ms: f32) -> f32`, `overflows(content, view: f32) -> bool`; giảm chuyển động → tới đích ngay.
  4. `tab_frame.rs`: nhận `tab_ids`, `active_tab` và callback chọn, thêm, đóng, chuyển; chân cong của tab đang chọn vẽ bằng path.
- **Hiệu năng**: PERF-N7-01: kéo qua 100 tab, thứ tự chỉ đổi khi `pick_slot` trả chỗ mới.
- **Test**: rust-tester, bước 1–3; bước 4 kiểm bằng ảnh.
- **Tiêu chí xong**: gallery có 30 tab: kéo, đóng, cuộn, thêm được.

### N8 — DataGrid (R1)
- **Mục tiêu**: lưới ảo hoá, chọn vùng, sửa ô như `FC/display/dataGrid/`.
- **File**: `gc/display/data_grid/{mod,data_grid,selection,edit}.rs`, `gt/src/gallery/data_grid.rs` (tạo); `gc/display/mod.rs`, `gt/gallery-data.json` (sửa).
- **Bước thực hiện**:
  1. `selection.rs`: `GridSelection` với `click(cell, shift, ctrl)`, `drag_to(cell)`, `key(arrow, shift)`, `cells()`, `to_tsv(columns, rows, with_headers) -> String`; dùng model này kể cả khi nền là `data-table`.
  2. `edit.rs`: `GridEdit` cùng trường với `useGridEdit.ts:39-55`; `key_action(key, ctrl, editing) -> Option<EditAction>` theo dòng "Phím lưới" của `bs-4`.
  3. `data_grid.rs`: hằng số `DataGrid.tsx:16-30`; `visible_range(offset, viewport, item: f32, count, overscan: usize) -> Range<usize>`, `should_load_more(last_visible, count, has_more, loading, requested_at)`, `fit_width(measured, scale: f32) -> f32`, `clip(&str, usize) -> &str` cắt theo ký tự.
  4. Vẽ: header và cột số thứ tự đứng yên, kéo cột, double click tự vừa, ô đang sửa giữ nguyên khi cuộn khuất, menu chuột phải.
- **Hiệu năng**: PERF-N8-01: 100.000 dòng × 100 cột, khung 800 px → tối đa 35 dòng được dựng (overscan 5), chi phí không theo tổng số dòng.
- **Test**: rust-tester, bước 1–3; bước 4 kiểm bằng gallery.
- **Tiêu chí xong**: gallery cuộn 100.000 dòng sinh sẵn, chọn, copy, sửa được; `open` `grid_menu` hiện menu.

### N9 — Xem document (R1)
- **Mục tiêu**: `JsonDocumentList` và bộ `mongoView` Grid/Tree/JSON.
- **File**: `gc/display/json_list/{mod,json_document_list}.rs`, `gc/display/mongo_view/{mod,mongo_value,mongo_docs,expansion,mongo_grid,mongo_tree,mongo_document_view}.rs`, `gt/src/gallery/mongo.rs` (tạo); `gc/display/mod.rs`, `gt/gallery-data.json` (sửa).
- **Bước thực hiện**:
  1. `mongo_value.rs`: chuyển từng hàm export của `mongoValue.ts` sang snake_case trên `serde_json::Value`, giữ thứ tự khoá và kết quả. `Date` chỉ nhận ISO 8601; khác `Date.parse` thì ghi vào `gt/COMPONENTS.md`.
  2. `expansion.rs`, `mongo_docs.rs`: như `expansion.ts`, `useMongoDocs.ts`, dữ liệu vào qua prop, sửa trả qua callback.
  3. `mongo_tree.rs`: `tree_rows(&[Value], &Expansion) -> Vec<TreeRow>`; chọn nhiều, sửa tại chỗ, form thêm field. `mongo_grid.rs`: mở cột Document/Array, dùng `GridSelection` và `key_action` của N8.
  4. `json_document_list.rs`: hàng cao động, cỡ chữ truyền qua prop. `mongo_document_view.rs`: đổi ba chế độ, mở/đóng tất cả.
- **Hiệu năng**: PERF-N9-01: 10.000 document đang đóng → `tree_rows` trả 10.000 dòng, không duyệt field con.
- **Test**: rust-tester, bước 1–3; bước 4 kiểm bằng gallery.
- **Tiêu chí xong**: mục `mongo` đổi được Grid, Tree, JSON và sửa được một giá trị.

### N10 — Ảnh cặp đôi component và báo cáo (R1)
- **Mục tiêu**: so component GPUI với React (Q15).
- **File**: `gt/scripts/gallery.ps1`, `gt/scripts/react-gallery/{index.html,main.tsx,shot.mjs}`, `gt/report-images/components/*.png` (tạo); `gt/REPORT.md`, `gt/COMPONENTS.md`, `gt/scripts/README.md` (sửa).
- **Bước thực hiện**:
  1. `main.tsx`: render component React thật với `gt/gallery-data.json`, provider như `frontend/src/main.tsx:24-38`, i18n từ `frontend/src/locales/i18n.ts` (en); nhận `?section=&open=&theme=`.
  2. `gallery.ps1`: chép `react-gallery/` và file dữ liệu vào `frontend/gallery-tmp/`, chạy Vite dev của `frontend/` ở cổng 5199, `shot.mjs` chụp `/gallery-tmp/index.html` bằng Playwright 1280x800, `deviceScaleFactor` bằng DPI máy; khối `finally` dừng đúng process đã mở và xoá `frontend/gallery-tmp/`. `s3b-check e2e` không có việc này nên gọi Playwright trực tiếp, ghi lý do vào log. Trang không nạp được → dừng, "Báo cho planner".
  3. Chụp cỡ medium, sáng và tối, 8 `section` và 7 `open`: 30 cặp, tên `<id>-<theme>-<react|gpui>.png`. Chụp thêm GPUI cỡ small, large vào `gt/out/`, xem từng ảnh: không vỡ, không chồng chữ.
  4. `REPORT.md` thêm mục cuối "Component dùng chung": bảng component, nền, điểm khác (sửa được hay không), ảnh; bảng không chuyển. Điểm khác sửa được bằng token hay kích thước → sửa trong `gc/` rồi chụp lại. Không sửa phần năm cổng.
- **Phụ thuộc**: N9.
- **Test**: không unit test được: script và ảnh; kiểm bằng 60 file ảnh và báo cáo.
- **Tiêu chí xong**: mọi component của `bs-3` câu 1 có dòng trong `gt/COMPONENTS.md`: đã chuyển, hoặc không chuyển kèm lý do; `git status` không còn `frontend/gallery-tmp/`.

## Test
### Case mới
Tester của mọi dòng: rust-tester.

| Task | Hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|
| N1 b2 | `cli::parse` | mặc định; đủ tham số; số bảng 0, chữ, theme lạ, `--bench` thiếu `--out` → lỗi |
| N1 b3–4 | `generate` | 1000 và 2000 bảng → đúng số cột; cùng seed → giống hệt; khác seed → khác; mọi FK trỏ tới bảng, cột có thật; đủ các dạng bảng đặc biệt; PERF-N1-01 |
| N1 b5 | `to_sql` | `CREATE` trước `ALTER`; tên có dấu nháy kép, Unicode; FK nhiều cột một constraint; đường dẫn không ghi được → lỗi |
| N2 b1–3 | `tokens`, `rem`, `AppTheme` | màu nhấn `#06c`; mỗi token có giá trị sáng và tối; `rem` ở 3 cỡ; đổi chế độ, cỡ → token mới |
| N2 b4 | `style` | thường, hover, chọn, khoá → đúng token |
| N3 b1 | `build_graph` | FK 2 cột → 2 cạnh, 1 nhãn; FK tự trỏ; bảng không quan hệ; schema rỗng |
| N3 b2–3 | `layout_graph` | kích thước node theo số cột và 3 cỡ; không chồng nhau; khoảng cách 40/120; vòng A→B→A không treo; PERF-N3-01 |
| N3 b5–6 | hàm kiểu node, cạnh | zoom 0,29 và 0,3; chọn, liên quan, thường; nhãn chỉ ở FK được chọn |
| N3 b7–8 | giới hạn zoom, lọc khung nhìn | 0,05 → 0,1; 3 → 2; node ngoài khung bị bỏ; cạnh cắt ngang khung được giữ |
| N3 b9 | `selection` | chọn bảng, FK, bỏ chọn; bảng không có FK |
| N3 b10 | `search` | hoa thường, chữ Việt có dấu, chữ Nhật, không khớp, rỗng → tất cả; PERF-N3-02 |
| N4 b1 | `summarize`, JSON bench | dãy đều, một khung chậm, một phần tử; rỗng → lỗi; tên field đúng Hợp đồng |
| N5 b1–2 | `parse_gallery`, `LoadingState` | mặc định `buttons`; section, open lạ → lỗi; `start` hai lần → true, false; sau `finish` → true |
| N5 b3–4 | `progress_view`, `submit_value`, `snap`, `add_tag` | 50/100 → 50; total 0 → `None`, animated; `" a "` → `a`; ngoài biên → min, max; tag trắng, trùng → không thêm |
| N6 b1–2 | `accepts`, `shows_error`, `filter`, `dropdown_width` | số nhận `-1.5`, từ chối `a`; pin, color → false; rỗng → tất cả; không khớp → rỗng; 100/200 → 200 |
| N6 b3–4 | `button_variants`, `validate`, `month_grid` | true → Gray, Red; false → Red, Green; 7 ký tự → lỗi, 8 → đạt; tháng 2/2028 có ngày 29, tuần từ thứ hai |
| N7 b1 | `pick_slot`, `drag_started`, `clamp_drag` | phủ 49% → giữ, 50% → đổi; quay lại chênh < 0,2 → giữ; 4 px → false, 5 → true; vượt hai biên; PERF-N7-01 |
| N7 b2–3 | `key_action`, `scroll_step`, `overflows` | Space, Enter; Ctrl+Shift+Left/Right; phím khác → `None`; `dt` 0 → đứng yên, lớn → tới đích |
| N8 b1 | `GridSelection` | click, Shift, Ctrl, kéo, mũi tên ở biên; TSV có và không header, NULL, tab trong giá trị |
| N8 b2–3 | `key_action`, `visible_range`, `should_load_more`, `fit_width`, `clip` | F2, Ctrl+0, Delete, gõ chữ, Enter, Escape, Tab; còn 10 dòng → true, đang tải → false; 48 và 600 là biên; cắt chữ Nhật không panic; PERF-N8-01 |
| N9 b1 | `mongo_value` | đủ 20 kiểu BSON; biên Int32, Int64; `parse_input` sai → `None`; `set_at`, `remove_at` giữ thứ tự khoá |
| N9 b2–3 | `mongo_docs`, `tree_rows` | sửa, thêm, xoá field → callback nhận JSON mới; đóng, mở lồng nhau, mảng rỗng, JSON hỏng; PERF-N9-01 |

### Test hồi quy
Không có RG: không symbol nào của app bị sửa.
- Test cũ phải pass nguyên trạng: toàn bộ.
- Test cũ được phép sửa theo plan: không có.

## Checklist verifier
- [ ] `s3b-check verify` không kiểm crate dưới `tools/`; chạy thêm với `--manifest-path tools/erd-gpui-trial/Cargo.toml`: `cargo fmt -- --check`, `cargo clippy --locked --all-targets -- -D warnings`, `cargo test --locked --release`.
- [ ] `git diff --stat` so với staging chỉ có `tools/erd-gpui-trial/**` và file của `sprints/sprint-23/`; `git status` không hiện `target/`, `out/`.
- [ ] `gc/` không có `use crate::erd` hay `use crate::schema`; mã màu chỉ có trong `gt/src/theme/`.
- [ ] Mọi số trong `REPORT.md` có dòng CSV hoặc JSON tương ứng ghi trong log N4.
- [ ] Mở gallery ở 8 mục, 2 theme, 3 cỡ: không lỗi; đủ 30 cặp ảnh (chỉ khi đã qua cổng dừng).

## Checklist review
- Bản thử không nằm trong bản cài, bản portable hay workflow; không đổi dependency của app.
- Báo cáo không kết luận quá số đo; N5–N10 không đổi phần năm cổng.
- Hàm `render` không tính layout, không tìm kiếm, không cấp phát theo tổng số bảng hay số dòng.
- Không được đổi: app, ERD hiện tại, `frontend/`, các DLL, `test-env/`.

## Tiêu chí xong của branch
- Bản thử mở được 1000 và 2000 bảng, thao tác đủ như N3; test của crate pass; `REPORT.md` chấm đủ năm cổng.
- Qua cổng dừng: `gc/` có đủ component chuyển được và ảnh cặp đôi. Người dùng dừng ở cổng: branch xong sau N4, N5–N10 ghi `(bỏ: người dùng dừng ở cổng)`.
- Mục `chờ người dùng` và ảnh cặp đôi giao người dùng ở bước UAT.
