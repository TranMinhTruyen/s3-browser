# Plan SP-23/erd_gpui_trial (R1)

- Câu trả lời liên quan: Q1 = A, Q2 = B, Q3 = A, Q4 = A, Q5 = A.
- Hợp đồng dùng chung cần đọc thêm: không có. Viết tắt: `gt/` = `tools/erd-gpui-trial/`, `ERD/` = `frontend/src/pages/erd/`.

## Thứ tự chạy
Tuần tự: N1 → N2 → N3 → N4. Mỗi task: `rust-tester` viết test trước (fail), `rust-native` làm cho pass. Branch tách từ `staging`, không phụ thuộc branch nào của sprint.

## Hiện trạng và bảng tác động
- Không chạm chức năng cũ — căn cứ: `investigation/R1.md` §1.3, §1.4 (process riêng, dữ liệu giả, không nối backend). Vì vậy không có RG.
- Hình phải giống lấy từ bảng "Đặc tả ERD hiện tại" của `investigation/R1.md`; API crate, đo RAM và cách ly dữ liệu ở `investigation/bs-1.md` §1–3.
- RAM của ERD hiện tại chưa từng đo; bộ sinh schema lớn chưa có. CI không build `tools/`.

## Quyết định kỹ thuật
1. Crate `gt/` có `[workspace]` rỗng riêng, `Cargo.lock` được commit, `.gitignore` chứa `/target/` và `/out/`: `rust/Cargo.lock` không đổi (Q1).
2. Ghim `gpui-kit = "=1.1.0"`, `jellyflow-gpui-kit = "=0.21.0"`, `jellyflow-layout = "=0.21.0"`; đã build đạt trên máy này. Bốn crate con đang lên 1.2.0: N1 thử hạ về 1.1.0, kết quả ghi vào báo cáo.
3. Đủ TDD (Q2). Logic (sinh schema, đồ thị, layout, tìm kiếm, chuyển đổi chọn, tính thống kê) nằm ở module không phụ thuộc cửa sổ và có unit test. Hàm `render` chỉ dựng phần tử từ dữ liệu đã tính; chứng minh bằng ảnh và số đo ở N4, log ghi rõ hàm nào không có unit test và lý do.
4. Layout dùng `jellyflow-layout`, thuật toán mặc định `shoal`; khoảng cách sai khác quá mức ở N3 bước 3 thì chuyển sang `dagre`. Không phải ELK nên vị trí bảng không trùng ERD hiện tại: báo cáo liệt kê là điểm khác, người dùng xem ảnh rồi quyết.
5. Cổng 2 (Q3): RAM bản thử ≤ 50% phần tăng thêm khi mở ERD hiện tại, cùng 2000 bảng.
6. Nét chữ lệch do bộ dựng chữ được chấp nhận khi cỡ, độ đậm, vị trí và chỗ cắt chữ khớp, và người dùng đã xem ảnh cặp đôi (Q4).
7. Bộ gõ, DPI và hai màn hình do người dùng kiểm tay (Q5); báo cáo để "chờ người dùng" cho tới khi có kết quả, agent không tự chấm ĐẠT.

## Hợp đồng giữa các lớp
Không có hợp đồng với app. Dòng lệnh của bản thử, N4 dựa vào:

| Lệnh | Kết quả |
|---|---|
| `erd-gpui-trial --tables <N> [--seed <S>] [--theme light\|dark] [--size small\|medium\|large] [--zoom <Z>]` | mở cửa sổ ERD 1280x800, tối thiểu 1024x640; mặc định 1000 bảng, seed 1, `light`, `medium`, fit toàn sơ đồ |
| như trên thêm `--bench pan\|zoom\|drag --out <file.json>` | chạy kịch bản 600 khung hình rồi thoát, ghi JSON |
| như trên thêm `--ready-file <file.json>` | ghi JSON khi khung hình đầu có sơ đồ đã hiện, cửa sổ vẫn mở |
| `erd-gpui-trial --emit-sql <file.sql> --tables <N> [--seed <S>]` | ghi DDL PostgreSQL của đúng schema đó, không mở cửa sổ |

JSON bench: `{"tables":2000,"columns":75000,"scenario":"pan","zoom":0.1,"frames":600,"avgMs":16.7,"p95Ms":17.0,"maxMs":17.1,"visibleTables":449}`. JSON ready: `{"tables":2000,"columns":75000,"startToReadyMs":0,"layoutMs":0}`. Tham số sai → in cách dùng ra stderr, mã thoát 2.

## Task native (rust-native)
### N1 — Crate và bộ sinh schema (R1)
- **Mục tiêu**: có crate build được và một schema giả dùng chung cho cả bản thử lẫn ERD hiện tại.
- **File (tạo)**: `gt/Cargo.toml`, `gt/Cargo.lock`, `gt/.gitignore`, `gt/rust-toolchain.toml` (theo `tools/s3b-check/`), `gt/README.md`, `gt/src/lib.rs`, `gt/src/main.rs`, `gt/src/cli.rs`, `gt/src/schema/mod.rs`, `gt/src/schema/generate.rs`, `gt/src/schema/sql.rs`; test trong `gt/tests/`.
- **Bước thực hiện**:
  1. Tạo crate theo Quyết định 1–2, feature `profiler` của `gpui-kit` bật sẵn. Chạy `cargo update --precise 1.1.0` cho `gpui-base`, `gpui-component`, `gpui-component-macros`, `gpui-kit-assets`; Cargo từ chối thì giữ 1.2.0 và ghi vào `gt/README.md`. Dependency trực tiếp thêm ngoài ba crate: chỉ `serde`, `serde_json`.
  2. `cli.rs`: phân tích tham số theo bảng Hợp đồng, hàm thuần trả `Result<Args, String>`.
  3. `schema/mod.rs`: `Schema`, `Table`, `Column` (tên, kiểu, `not_null`, `is_pk`, `is_fk`), `ForeignKey` (tên, bảng và cột nguồn, bảng và cột đích, `on_delete`, `on_update`).
  4. `generate.rs`: `generate(tables, seed)` tất định, không dùng số ngẫu nhiên hệ thống. 1000 bảng → 36.500 cột; 2000 bảng → 75.000 cột; khoảng 467 FK mỗi 1000 bảng; có FK nhiều cột, FK tự trỏ, bảng không có quan hệ, bảng 1 cột, bảng 200 cột, tên dài 63 ký tự, tên chữ Việt, Nhật, Trung, Nga, Đức.
  5. `sql.rs`: xuất DDL PostgreSQL vào schema `erd_trial`: `CREATE TABLE` trước, `ALTER TABLE ADD CONSTRAINT` sau; định danh luôn nằm trong dấu nháy kép, dấu nháy kép trong tên được nhân đôi. Ghi file lỗi → stderr, mã thoát 1.
- **Hiệu năng**: PERF-N1-01: `generate(2000, 1)` ≤ 200 ms bản release.
- **Không được làm**: sửa `rust/`, `Taskfile.yml`, `build/`, `.github/`, `go.mod`, `frontend/`.
- **Test**: rust-tester, bước 2–5; bước 1 kiểm bằng build.
- **Tiêu chí xong**: `cargo build --release --locked` đạt; SQL của 2000 bảng nạp được vào Postgres test.

### N2 — Theme và component chung (R1)
- **Mục tiêu**: kiểu hiển thị khai báo một chỗ, component không biết ERD hay database.
- **File (tạo)**: `gt/src/theme/mod.rs`, `gt/src/theme/tokens.rs`, `gt/src/ui/mod.rs`, `gt/src/ui/icon_button.rs`, `gt/src/ui/pill_button.rs`, `gt/src/ui/search_input.rs`, `gt/src/ui/list_row.rs`, `gt/src/ui/badge.rs`, `gt/src/ui/title_bar.rs`; `gt/src/lib.rs` (sửa).
- **Dùng lại**: `gpui_kit::component` (`button::Button`, `input::{Input, InputState, InputEvent}`, `theme`, `title-bar`, `tooltip`, `virtual-list`); tra `https://gpui-kit.com/component/<tên>/` và source crate trong cargo registry trước khi viết. Trang `theme` không nêu cách đổi sáng/tối, bo góc, cỡ chữ bằng API: lấy chữ ký từ source crate.
- **Bước thực hiện**:
  1. `tokens.rs`: hằng số màu sáng, màu tối, màu loại, bo góc 8/11 px và pill, chép giá trị từ `frontend/src/common/theme/design.css:13-78,87-93,150,158,166`; mỗi nhóm một struct.
  2. `UiSize { Small, Medium, Large }` → cỡ gốc 14/16/18 px; hàm `rem(size, value)` là nơi duy nhất đổi rem sang px.
  3. `AppTheme { mode, size }` là global của app; đổi `mode` hoặc `size` cập nhật cả theme của `gpui-kit` và vẽ lại cửa sổ.
  4. Component ở `ui/`: nhận dữ liệu thuần và callback, chỉ lấy màu và cỡ từ `AppTheme`. `title_bar`: kéo cửa sổ, thu nhỏ, phóng to, đóng. `search_input` báo thay đổi sau khi bộ gõ chốt chữ.
- **Phụ thuộc**: N1.
- **Không được làm**: màu hay cỡ viết trực tiếp ngoài `theme/`; `ui/` import `schema` hay `erd`.
- **Test**: rust-tester, bước 1–4 (bước 4: phần chọn màu, cỡ theo trạng thái là hàm thuần).
- **Tiêu chí xong**: thay giá trị một token đổi mọi nơi dùng nó.

### N3 — Sơ đồ ERD (R1)
- **Mục tiêu**: vẽ và thao tác sơ đồ như phần canvas của ERD hiện tại.
- **File (tạo)**: `gt/src/erd/mod.rs`, `gt/src/erd/graph.rs`, `gt/src/erd/layout.rs`, `gt/src/erd/selection.rs`, `gt/src/erd/search.rs`, `gt/src/erd/table_node.rs`, `gt/src/erd/edge.rs`, `gt/src/erd/canvas.rs`, `gt/src/erd/screen.rs`; `gt/src/lib.rs`, `gt/src/main.rs` (sửa).
- **Dùng lại**: API ở `bs-1.md` §2: `FlowCanvas::new`, `node_renderer`, `track_port`, `edge_label_renderer`, `EdgeRoute::SmoothStep`, `fit_view`, `center_on`, `fit_bounds`, `jellyflow_layout::layout`. Quy tắc đồ thị theo `ERD/utils/erdGraph.ts:32-108`.
- **Bước thực hiện**:
  1. `graph.rs`: `build_graph(&Schema)` → node, một cạnh mỗi cặp cột, nhãn chỉ ở cạnh của cột đầu; cổng theo hàng cột ở hai bên.
  2. `layout.rs`: kích thước node: rộng 16 rem, header 2 rem, mỗi hàng 1,5 rem theo `UiSize`; `layout_graph` hướng trái sang phải, `nodesep` 40, `ranksep` 120, bỏ FK tự trỏ khi sắp xếp.
  3. Sau khi sắp xếp, hàm kiểm: không hai node nào chồng nhau, khoảng cách dọc ≥ 40 px, khoảng cách giữa hai tầng ≥ 120 px (sai số 1 px). `shoal` không đạt với schema 1000 bảng → dùng `dagre` và ghi vào báo cáo; cả hai không đạt → dừng, "Báo cho planner".
  4. Layout chạy ở luồng nền, cửa sổ hiện trạng thái đang tải; xong thì fit toàn sơ đồ, lề 5%, zoom tối đa 1.
  5. `table_node.rs`: header trộn màu nhấn 20%, hàng cột có nhãn PK/FK, tên, kiểu, `*` khi NOT NULL, chữ dài bị cắt bằng dấu ba chấm; viền 1,5 px, khi chọn 3 px. Zoom < 0,3: chỉ hiện header, viền 5 px, khi chọn 14 px.
  6. `edge.rs`: đường `SmoothStep` có mũi tên, bám đúng hàng cột ở hai đầu; nhãn FK chỉ hiện ở FK đang chọn và nằm trên node.
  7. `canvas.rs`: zoom 0,1–2; kéo nền để di chuyển, lăn chuột để zoom, nút phóng to, thu nhỏ, fit; lưới 20 px (đậm mỗi 100 px), ẩn khi zoom < 0,3; minimap 176x120 px nhân hệ số cỡ giao diện; kéo bảng. Kéo hay lăn chuột trên minimap không được crate hỗ trợ → ghi vào báo cáo là phải tự viết, không tự viết trong sprint.
  8. Chỉ dựng phần tử cho node và cạnh giao với khung nhìn.
  9. `selection.rs`: chọn bảng → tô bảng, các FK và bảng liên quan; chọn FK → tô FK, hai bảng và hai cột; bấm nền → bỏ chọn. Chọn từ danh sách: bảng → đưa vào giữa, zoom ít nhất 0,3; FK → hiện đủ hai bảng.
  10. `search.rs` và `screen.rs`: ô tìm theo tên bảng (không phân biệt hoa thường, đúng với Unicode), danh sách kết quả chỉ dựng dòng đang hiện, bấm một dòng → chọn và đưa bảng vào giữa; nút đổi sáng/tối và nút chọn 3 cỡ; đổi cỡ → tính lại layout, giữ bảng đang chọn.
- **Hiệu năng**: PERF-N3-01: `build_graph` + `layout_graph` 2000 bảng ≤ 1,1 s bản release (mốc ERD hiện tại 0,9–1,1 s). PERF-N3-02: tìm trong 2000 bảng ≤ 5 ms.
- **Phụ thuộc**: N1, N2.
- **Không được làm**: nối database, tab, panel thuộc tính, modal Create FK, bảng ghost.
- **Test**: rust-tester, bước 1–3, 5–6 (màu, viền, chữ theo trạng thái là hàm thuần), 8–10; bước 4 và 7 kiểm bằng ảnh và số đo N4, giới hạn zoom có unit test.
- **Tiêu chí xong**: mở 1000 và 2000 bảng, mọi thao tác ở bước 7, 9, 10 chạy được ở hai theme và 3 cỡ.

### N4 — Đo và báo cáo (R1)
- **Mục tiêu**: đủ số liệu để người dùng quyết định theo năm cổng của `requirement.md:39-45`.
- **File**: `gt/src/bench.rs`, `gt/scripts/measure.ps1`, `gt/scripts/README.md`, `gt/REPORT.md`, `gt/report-images/*.png` (tạo); `gt/src/main.rs`, `gt/src/lib.rs` (sửa).
- **Dùng lại**: `App::foreground_journal()` (`bs-1.md` §2), `test-env/mem-bench.ps1` (chế độ `-ProcessName`, cách ly `APPDATA`), không sửa script này.
- **Bước thực hiện**:
  1. `bench.rs`: kịch bản `pan`, `zoom`, `drag` 600 khung hình, mỗi khung gọi `request_animation_frame`; lấy thời điểm hiển thị từ journal; hàm thuần `summarize(&[f64])` trả trung bình, p95, lớn nhất. Journal không có sự kiện hiển thị → lỗi ra stderr, mã thoát 1, không ghi số suy đoán.
  2. `measure.ps1`: nhận exe, số bảng, kịch bản; chạy mỗi phép đo 3 lần, lấy trung vị; đo Private Working Set và bộ nhớ GPU riêng của process (bộ đếm Windows `GPU Process Memory`), thời gian tới khi thấy sơ đồ, thời gian layout; ghi CSV vào `gt/out/`. Chỉ dừng process do chính script mở, theo id.
  3. Chuẩn bị ERD hiện tại: build bản đo và cách ly theo `bs-1.md` §3; nạp SQL từ `--emit-sql` vào Postgres test (profile `db`, cổng 10032); mở ERD bằng chuột phải node schema. Có `S3Browser.exe` khác đang chạy → không tắt nó; ghi `BLOCKED`, đưa vào "Cần hỏi người dùng".
  4. Đo ERD hiện tại với 1000 và 2000 bảng: RAM cả cây process trước và sau khi mở ERD (phần tăng thêm), tách riêng process WebView2 và process Go; khung hình `pan`, `zoom`, `drag` qua CDP bằng `requestAnimationFrame`, cùng 600 khung, cùng kích thước cửa sổ.
  5. Đo bản thử cùng dữ liệu, cửa sổ, zoom 0,1 và 1. Thêm: cỡ exe release, thời gian build sạch (`CARGO_TARGET_DIR` mới ở thư mục tạm).
  6. Ảnh cặp đôi cùng dữ liệu, cỡ cửa sổ, DPI: sáng/tối × 3 cỡ ở zoom 1; thêm zoom 0,1, 0,3, 2 ở cỡ medium, theme sáng. Vị trí bảng khác do layout → đưa cùng một bảng vào giữa ở cả hai ảnh.
  7. `REPORT.md` (tiếng Việt), theo thứ tự: tóm tắt năm cổng (ĐẠT, KHÔNG ĐẠT hoặc chờ người dùng); máy và cách đo; bảng số đo; ảnh cặp đôi và danh sách mọi điểm khác (sửa được hay không); component chung đã có và còn thiếu so với component React của ERD; ma trận chức năng đủ mục của `requirement.md:37` (có sẵn, phải tự viết, không làm được; kèm trang tài liệu hoặc `file:line` của crate); phần chưa vẽ; quy ước dự án phải đổi (E2E bằng Playwright, i18n, theme); rủi ro bảo trì; ước lượng khối lượng nếu chuyển thật.
  8. Rủi ro bảo trì nêu ít nhất: `jellyflow` mới có từ 2026-05-30, một người bảo trì; `gpui-kit` thiếu bản dịch vi, de, ru, zh-TW; phiên bản crate con lệch; các spec E2E đang mở ERD bằng Playwright.
  9. Mục "Người dùng kiểm tay" của báo cáo: từng bước gõ tiếng Việt và tiếng Nhật trong ô tìm kiếm, hiện chữ 5 ngôn ngữ, DPI 100/125/150%, kéo giữa hai màn hình; mỗi bước có ô kết quả để trống.
- **Phụ thuộc**: N3.
- **Không được làm**: sửa app, ERD hay `mem-bench.ps1`; chấm ĐẠT cho mục chưa đo; đưa đường dẫn máy cá nhân vào báo cáo hay ảnh.
- **Test**: rust-tester, bước 1; bước 2–9 kiểm bằng CSV, ảnh, báo cáo.
- **Tiêu chí xong**: mọi mục của `requirement.md:28-38` có số liệu, ảnh hoặc ghi "chờ người dùng" (chỉ các mục ở bước 9).

## Test
### Case mới
| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|
| N1 b2 | rust-tester | `cli::parse` | mặc định; đủ tham số; số bảng 0, chữ, theme lạ, `--bench` thiếu `--out` → lỗi |
| N1 b3–4 | rust-tester | `generate` | 1000 và 2000 bảng → đúng số cột; cùng seed → giống hệt; khác seed → khác; mọi FK trỏ tới bảng, cột có thật; có đủ các dạng bảng đặc biệt; PERF-N1-01 |
| N1 b5 | rust-tester | `to_sql` | thứ tự `CREATE` trước `ALTER`; tên có dấu nháy kép, Unicode; FK nhiều cột một constraint; đường dẫn không ghi được → lỗi |
| N2 b1–3 | rust-tester | `tokens`, `rem`, `AppTheme` | màu nhấn `#06c`; mỗi token có giá trị sáng và tối; `rem` ở 3 cỡ; đổi chế độ, đổi cỡ → token mới |
| N2 b4 | rust-tester | hàm chọn kiểu của `ui/` | thường, hover, chọn, khoá → đúng token |
| N3 b1 | rust-tester | `build_graph` | FK 2 cột → 2 cạnh, 1 nhãn; FK tự trỏ; bảng không quan hệ; schema rỗng |
| N3 b2–3 | rust-tester | `layout_graph` | kích thước node theo số cột và 3 cỡ; không chồng nhau; khoảng cách 40/120; vòng FK A→B→A không treo; PERF-N3-01 |
| N3 b5–6 | rust-tester | hàm kiểu của node, cạnh | zoom 0,29 và 0,3; chọn, liên quan, thường; nhãn chỉ ở FK được chọn |
| N3 b7–8 | rust-tester | giới hạn zoom, lọc khung nhìn | zoom 0,05 → 0,1; 3 → 2; node ngoài khung bị bỏ; cạnh cắt ngang khung được giữ |
| N3 b9 | rust-tester | `selection` | chọn bảng, FK, bỏ chọn; bảng không có FK |
| N3 b10 | rust-tester | `search` | hoa thường, chữ Việt có dấu, chữ Nhật, không khớp, chuỗi rỗng → tất cả; PERF-N3-02 |
| N4 b1 | rust-tester | `summarize`, JSON bench | dãy đều, có một khung chậm, một phần tử; dãy rỗng → lỗi; tên field đúng Hợp đồng |

### Test hồi quy
Không có RG: không symbol nào của app bị sửa.

- Test cũ phải pass nguyên trạng: toàn bộ.
- Test cũ được phép sửa theo plan: không có.

## Checklist verifier
- [ ] `s3b-check verify` không kiểm crate dưới `tools/`; chạy thêm với `--manifest-path tools/erd-gpui-trial/Cargo.toml`: `cargo fmt -- --check`, `cargo clippy --locked --all-targets -- -D warnings`, `cargo test --locked --release`.
- [ ] `git diff --stat` so với staging chỉ có `tools/erd-gpui-trial/**` và file của `sprints/sprint-23/`.
- [ ] `git status` sau build không hiện `target/` hay `out/`; `gt/Cargo.lock` được commit.
- [ ] `gt/src/ui/` không có `use crate::erd` hay `use crate::schema`; mã màu chỉ có trong `gt/src/theme/`.
- [ ] Mọi số trong `REPORT.md` có dòng CSV hoặc JSON tương ứng ghi trong log N4.

## Checklist review
- Bản thử không nằm trong bản cài, bản portable hay workflow; không đổi dependency của app.
- Báo cáo không kết luận quá số đo; mục người dùng kiểm tay còn "chờ người dùng".
- Hàm `render` không tính layout, không tìm kiếm, không cấp phát theo tổng số bảng.
- Không được đổi: app, ERD hiện tại, các DLL, `test-env/`.

## Tiêu chí xong của branch
- Bản thử mở được 1000 và 2000 bảng, thao tác đủ như N3; test của crate pass.
- `REPORT.md` chấm đủ năm cổng; cổng 3 và phần người dùng duyệt của cổng 5 để "chờ người dùng" và giao người dùng ở bước UAT.
