# Plan SP-23/erd_gpui_trial (R1)

- Câu trả lời liên quan: Q1 = A, Q2 = B, Q3 = A, Q4 = A, Q5 = A, Q11–Q15, Q16 = B (một branch, đủ mọi task U; file này được phép vượt trần 25 KB), Q17–Q20, Q21–Q25 = A, Q27 = A, Q30 = B (đo xong mới ship), Q34 = B, Q29 (thay Q26, Q28): chỉ cần mượt ở 60 Hz, vẫn so với React, đo ở màn hình 60 Hz.
- Thư viện UI: GPUI Kit (không dùng egui). Crate: `tools/erd-gpui-trial/`, ngoài `rust/`, nên task của crate là `U` của `rust-ui`; test do `rust-tester` viết ở `tools/erd-gpui-trial/tests/`. Menu trong app: B1 (`go-backend`), F1 (`react-frontend`).
- Hợp đồng dùng chung cần đọc thêm: không có. Viết tắt: `gt/` = `tools/erd-gpui-trial/`, `gc/` = `gt/src/gc/`, `ERD/` = `frontend/src/pages/erd/`, `FC/` = `frontend/src/components/`, `bs-N` = `investigation/bs-N.md`.

## Thứ tự chạy
1. Phần đo: U1 → U2 → U3 → U4. Mỗi task: `rust-tester` viết test trước (fail), `rust-ui` làm cho pass.
2. **Cổng dừng** (Q13): U4 chấm cổng 1 và 5 `KHÔNG ĐẠT`, đã hỏi người dùng. Cổng 5 không chặn nữa (Q17, Quyết định 7); cổng 1 phải sửa trước (Q18).
3. **U11**: bước 1–7, bước 8 vòng 1 và sửa script theo 60 Hz đã xong. 8b, 8c làm ở mục 6; trước khi U10 xong không agent nào đo hai bên hay sửa code vì độ mượt. Giữ `MIN_ZOOM` 10%.
4. Menu và lỗi người dùng báo: U12–U18, B1, F1 đã xong (log 29–33, 53–62), người dùng đã kiểm tay.
5. Phần component, **làm ngay**, không chờ mục tiêu "mượt hơn React": U5 → U6 → U7 → U8 → U9 → U10, tuần tự, không task nào chạy song song (chung `gt/src/gc/mod.rs`, `gallery/`, `COMPONENTS.md`, `assets.rs`). U5–U9: `rust-tester` viết test rồi `rust-ui` code; test của task sau chỉ viết khi code của task trước đã xong, vì test chưa biên dịch được làm hỏng lượt `cargo test`. U10 chỉ `rust-ui`. Kết quả phần này không đổi kết luận năm cổng.
   U5–U8 đã xong, người dùng kiểm tay U8 đạt hết; test U9 đã viết (log 110). Giao tiếp theo đúng thứ tự:
   a. `rust-tester`: test của U7 bước 5 ở `gt/tests/gallery_tabs.rs` (mới); cùng lượt, siết `u9_b2_apply_empty_text_is_only_a_value_for_string` (`gt/tests/gallery_u9.rs:741-744`) thành so cả cặp `(DocChanges::new(), None)` và bỏ dòng ghi chú 743.
   b. `rust-ui`: U7 bước 5 (sửa lỗi tab). `gallery_u9.rs` chưa biên dịch được cho tới khi có code U9, nên a và b chỉ chạy từng file: `cargo test --test gallery_tabs`, `--test gallery_u7`. `cargo test` cả crate và `s3b-check verify --only ui` chạy ở c.
   c. `rust-ui`: U9, sau khi b xong → U10 → mục 6.
   **Giảm RAM (M3)**: U19–U23 đã xong.
6. **Đo xong mới ship** (Q30 = B): U10 xong → 8b → 8c của U11 bước 8, theo phần người dùng chuẩn bị ghi ở đó. Không đạt → "Báo cho planner": planner mở vòng 2 khi đúng điều kiện của nó, hoặc tìm nguyên nhân khác; sửa xong đo lại từ 8a. Đủ sáu ô ở 8c → review, ship. Chưa đủ thì không tạo PR cho branch.

Branch tách từ `staging`, không phụ thuộc branch nào của sprint.

## Hiện trạng và bảng tác động
- Bản thử là process riêng (`investigation/R1.md` §1.3, §1.4). App chỉ bị chạm bởi menu (`bs-5`):

| Symbol bị chạm | Kiểu đổi | Rủi ro thiết kế | RG |
|---|---|---|---|
| `DbProfiles` (menu chuột phải) | thêm mục và effect | mục mới hiện sai chỗ, "View ERD" gửi sai tham số | RG-F1-01, RG-F1-02 |
| `Module`, `NewModule`, `DbHandler` | thêm method, submodule | không đổi method cũ | RG-B1-01 |
| `cli::Args`, `parse`, `Screen::new` của bản thử | thêm field, tham số | cờ cũ đổi nghĩa | RG-U11-01, RG-U12-01 |
| `appearance`, `Screen::{toolbar, sidebar, set_rows}` của bản thử (U11 bước 8) | chuyển file, tách thành view riêng có cache | mất thiết lập canvas; thanh bên giữ hình cũ khi chọn, tìm, đổi theme | RG-U11-02, bảng kiểm tay ở bước 8 |
| `node_renderer`, `select`, `after_first_paint` của `Screen` (U11 bước 8 vòng 2, chỉ khi vòng 2 được mở) | card vẽ bằng một `canvas`; nhãn chỉ gắn vào cạnh của FK đang chọn | chữ, chỗ cắt `…`, hàng hay vị trí nhãn lệch so với hiện nay | RG-U11-03, so ảnh ở vòng 2 |
| `Screen::{build_diagram, render}` của bản thử (U13) | canvas ở `ToolMode::Hand`, mỗi lần nhấn chọn lại mode | mất kéo bảng, click bảng, click đường nối, bỏ chọn khi click nền, minimap | RG-U13-01, RG-U13-02 |
| `node_renderer` của `Screen` (U14) | header bo hai góc trên | chỉ đổi hình ở góc | không cần RG: phần vẽ không unit test được, so ảnh ở U14 bước 2 |
| `layout_graph` của bản thử (U15) | tách nhóm, bẻ tầng cao, xếp khối | nhóm nhỏ mất bố cục trái sang phải; bảng chồng nhau; chậm hơn; đường `--positions` bị ảnh hưởng | RG-U15-01, RG-U15-02, PERF-U3-01 |
| Nguồn asset ở `main.rs:66-67` của bản thử (U16) | thay `Assets` bằng nguồn ghép | icon đang hiện bị mất | RG-U16-01 |
| `Screen::{canvas_host, on_press, release}` của bản thử (U17) | thêm lớp đặt con trỏ, nhớ phần đang giữ | con trỏ trên cạnh, cổng, nút zoom bị đổi; lớp mới chặn chuột | RG-U17-01, bảng kiểm ở U17 bước 4 |
| `build_diagram`, `grid_painter` của bản thử (U18) | thêm lớp phủ minimap, chia sẻ vùng đang xem | khung vẽ hai lần khi khung đã đủ lớn; kéo minimap sai | RG-U18-01, bảng kiểm ở U18 bước 4 |
| `Taskfile.yml` | thêm một task độc lập | không cần RG: không task nào gọi nó | – |
| `cli.rs`, `Cargo.toml` của bản thử (U5) | thêm `parse_gallery`, bin thứ hai | cờ cũ đọc sai; `cargo run` và `tools:erd-gpui-trial` lấy nhầm exe | RG-U5-01 |
| `ActionIcon`, `Button` của bản thử (U5) | thêm trạng thái đang tải, `Group` | nút toolbar, thanh bên, ô tìm đổi hình | RG-U5-02 |
| `AppAssets` (U5–U9) | thêm icon | icon đang hiện bị mất | RG-U5-03, RG-U16-01 |
| `FieldInput` (U6) | thêm 12 loại | ô tìm của ERD mất nút xoá, đổi hình, lọc khi IME đang ghép | RG-U6-01 |
| `theme/tokens.rs` (U5, U6) | thêm token chấm trạng thái, cảnh báo (U5), modal (U6) | màu, cỡ cũ bị đổi | RG-U6-02 |
| `Cargo.toml`, `start_measure`, `main.rs` của bản thử (U19) | profiler chỉ có ở bản build `--features measure` | bản thường nhận `--bench` mà im lặng; bản đo đổi cách đo | RG-U19-01 |
| `DETAIL_MIN_ZOOM`, `node_style`, `focus_table`, `node_renderer` (U20) | nâng ngưỡng, bỏ chữ header khi quá nhỏ | bấm bảng ở thanh bên tới zoom chưa thấy cột; mất nền, viền header | RG-U20-01 |
| `shows_minor_grid` (U20) | dùng hằng riêng | lưới 20 px hiện muộn theo cột, khác React | RG-U20-02 |
| `lens_painter`, `build_diagram` (U21) | từ 300 bảng: node trên minimap vẽ gộp ở lớp phủ | mất node hay màu chọn, minimap trễ khi kéo, mất khung vùng xem; dưới 300 bảng bị đổi hình | RG-U21-01 |
| `Table`, `Column`, `ForeignKey`, `Edge.label`, `ColumnView.name` (U22) | `String` → `SharedString` | tên, SQL, JSON, thứ tự bị đổi; nơi gọi ở `bs-14` | RG-U22-01 |
| `node_renderer`, nhánh `compact` (U23) | cây `div` → một `canvas` vẽ 3 quad và tên | mất viền chọn, card không theo chuột khi kéo, tên dài tràn hay mất `…`; nhánh chi tiết bị đổi | RG-U23-01 |

- Hình phải giống: ERD ở "Đặc tả ERD hiện tại" của `investigation/R1.md`; component ở `bs-4` câu 3 (kích thước, trạng thái, phím) và câu 4; danh sách ở `bs-3` câu 1, 2. API crate, đo RAM, cách ly dữ liệu ở `bs-1` §1–3.
- Chưa xác minh: RAM của ERD hiện tại (U4 đo). §API component đã được U1 bước 6 kiểm trên source crate; `file:line` ở `gt/COMPONENTS.md`.

## Quyết định kỹ thuật
1. Crate `gt/` có `[workspace]` rỗng riêng, `Cargo.lock` được commit, `.gitignore` chứa `/target/` và `/out/` (Q1).
2. Ghim `gpui-kit = "=1.1.0"`, `jellyflow-gpui-kit = "=0.21.0"`, `jellyflow-layout = "=0.21.0"`. Cargo lấy `gpui` 0.3.0 và `gpui-component`, `gpui-base`, `gpui-component-macros`, `gpui-kit-assets` 1.2.0 (`bs-1.md:13`): giữ bộ này bằng `Cargo.lock`, vì đã build đạt và tài liệu ở §API component là của 1.2.0.
3. Đủ TDD (Q2). Logic nằm ở hàm thuần không phụ thuộc cửa sổ, có unit test. Hàm `render` chỉ dựng phần tử từ dữ liệu đã tính; chứng minh bằng ảnh và số đo, log ghi hàm nào không có unit test và lý do.
4. Layout dùng `jellyflow-layout`, thuật toán `shoal`; không đạt U3 bước 3 thì `dagre`. Mỗi nhóm bảng nối nhau sắp riêng rồi xếp các nhóm thành khối, tầng quá cao bẻ thành nhiều cột, bảng không có khoá ngoại xếp lưới (U15; người dùng chọn "Thành khối", không cần giống React). Không phải ELK nên vị trí bảng khác ERD hiện tại: báo cáo liệt kê, người dùng xem ảnh rồi quyết.
5. Cổng 2 (Q3): RAM bản thử ≤ 50% phần tăng thêm khi mở ERD hiện tại, cùng 2000 bảng. Chấm **lúc đứng yên** (Q33): số lớn nhất trong cột PWS của mọi ca, gồm cả PWS 5 s sau khi dừng kéo, dừng lăn. Đỉnh khi kéo và khi zoom không chấm nhưng phải ghi trong báo cáo, kèm lần nào vượt ngưỡng.
6. Nét chữ lệch do bộ dựng chữ được chấp nhận khi cỡ, độ đậm, vị trí, chỗ cắt chữ khớp và người dùng đã xem ảnh cặp đôi (Q4).
7. Bộ gõ, DPI, hai màn hình do người dùng kiểm tay (Q5): cổng 3 ghi `chờ người dùng`. Cổng 5: người dùng không đòi giống React 100% (Q17), nên điểm khác, gồm blur nền (D5) và chữ không co khi nhấn (D7), không làm cổng này `KHÔNG ĐẠT`; ghi `chờ người dùng` (xem ảnh cặp đôi ở UAT). Danh sách điểm khác trong báo cáo vẫn phải đủ, và D1–D10 vẫn là chuẩn thiết kế của U5–U10.
8. Component (Q11, Q14) chuyển khi vẽ được chỉ từ prop và callback: không đọc store, không gọi backend hay Wails, không chỉ là lớp nối. Bản GPUI giữ quy tắc đó và không import `schema`, `erd`. Mọi chữ hiển thị truyền qua prop.
9. Nền của từng component: thành phần `gpui-kit` khi chỉnh được đủ màu, cỡ, bo góc, trạng thái và phím ở `bs-4` câu 3; thiếu một điểm → tự vẽ bằng phần tử `gpui`, chỉ dùng `gpui-kit` cho phần nhập chữ và cuộn. Ghi lựa chọn vào `gt/COMPONENTS.md`. Tự vẽ ngay, không thử bọc: `Button`, `ActionIcon` (nền `ButtonCustomVariant` chỉ tô 20%), nhãn chữ `Badge` (của kit là chấm đếm), `SliderInput` (không có vạch mốc), dải tab (không kéo đổi chỗ), lưới ngày (không bản địa hoá).
10. Phông của bản thử và gallery là `Segoe UI`; ERD hiện tại và trang React khi đo, chụp cũng đặt `segoe-ui` (`settingConst.ts:28`), để hai bên cùng phông mà không phải đóng gói file phông. Chữ CJK để hệ thống tự thay phông.
11. Giao diện giống frontend (yêu cầu 2026-12-29), theo §Hợp đồng thiết kế. Thứ tự nguồn khi lệch: component React và `design.css`, rồi `frontend-ui.md`, rồi `.claude/skills/design/SKILL.md`.
12. Component không chuyển (ghi nguyên bảng này vào `gt/COMPONENTS.md`):

| Component | Lý do |
|---|---|
| `layouts/MainLayout` | khung app: event Wails, workspace, cửa sổ tải của S3 |
| `modals/setting/*` (3 file) | đọc `settingStore`, `updateStore`, mở URL qua Wails |
| `layouts/AppUpdateToast`, `providers/MotionProvider`, `modals/lazyModals`, `tabs/TabStrip` | không có hình riêng, chỉ là lớp nối |
| `pages/*/components`, `pages/*/modals` (gồm `SqlEditor`) | thuộc một màn hình, không nằm trong thư mục dùng chung |

13. **Mục tiêu "mượt hơn React"** (yêu cầu 2026-12-29), chấm riêng, không thay ngưỡng cổng 1. Đo sau U10, trước ship (§Thứ tự chạy mục 6), không chặn U5–U10:
    - Đo và chấm ở màn hình **60 Hz** (Q29): một nhịp là `1000 / 60` ≈ 16,67 ms. Hai bên đo trên cùng một máy; không so số giữa hai máy.
    - Không so chính bằng trung bình: một khung không ngắn hơn được một nhịp, React đã gần mức đó (16,7–16,9 ms ở số cổng 1). Trung bình chỉ là điều kiện sàn (bản thử ≤ React, làm tròn 0,1 ms).
    - Chỉ số chính là **khung lỡ nhịp**: khoảng cách hai khung dài hơn 25 ms (1,5 nhịp) tính là lỡ `round(khoảng / nhịp) - 1` khung (33,3 ms → 1; 50,0 → 2). Chỉ số phụ: khung chậm nhất. Thời gian `draw` không so với React (React không có số tương đương), chỉ chấm theo một nhịp 60 Hz và dùng để tìm nguyên nhân.
    - Sáu ô so: 2000 bảng, zoom 0,1 và 1, `pan`, `zoom`, `drag`.
    - Số React đã có không dùng được cho mục tiêu này: chỉ lưu trung bình, p95, chậm nhất nên không đếm được khung lỡ; mốc lấy ở callback, còn bản thử lấy lúc hiển thị xong. Phải đo lại cả hai bên.
    - Đo bằng PresentMon cho cả hai (Q25): khoảng cách hai lần khung lên màn hình, cùng một luật lọc.
    - Vị trí bảng lấy từ React (Q27). Cùng vị trí chưa đủ (`bs-6` P3), nên bản thử còn dùng đúng cỡ khung sơ đồ và đúng bảng ở giữa của React; số bảng trong khung nhìn phải khớp thì lần đo mới hợp lệ.
    - **Ngưỡng đạt** (Q29), mỗi ô trong sáu ô phải đủ cả ba: (a) tổng khung lỡ nhịp của bản thử nhỏ hơn React; React là 0 thì bản thử cũng phải là 0; (b) trung bình của bản thử ≤ React; (c) `drawMs` dài nhất của bản thử, làm tròn 0,1, ≤ 16,7 ms (vẽ xong trong một nhịp 60 Hz).
14. **Menu "View ERD (Rust)"** (Q19–Q24):
    - Go lấy metadata bằng hàm sẵn có rồi chuyển nguyên JSON qua stdin: không file tạm, không thông tin đăng nhập ra khỏi app. Metadata đã có đủ bảng, cột, khoá.
    - Exe tìm ở thư mục của exe app. `build/bin` là nơi của cả bản dev lẫn bản build, nên lệnh `tools:erd-gpui-trial` chép vào đó. Exe không vào bản cài.
    - Mỗi lần bấm một process, không gắn với ctx hay vòng đời app. Chỉ truyền sáng/tối; cỡ luôn `medium`.
    - Lỗi mở là `Error` `DBE034`. Lỗi đọc metadata giữ message sẵn có.
15. **RAM (M3)**, người dùng chốt 2026-12-30, số nền ở `bs-12`:
    - Số chấm là **Private Working Set** (cột Memory của Task Manager) của bản build **thường**, 2000 bảng, cửa sổ phóng to. GPU shared không cộng vào. Không dùng `EmptyWorkingSet`, không vá gpui.
    - Bản build đo (`--features measure`) chỉ cho `--bench`, `--ready-file`, `--frames`. Số RAM của nó chỉ làm mốc "trước".
    - Tên bảng cao dưới 4 px trên màn hình thì không vẽ (không đọc được); nền và viền header giữ nguyên.
    - Ngưỡng hiện cột: giá trị nhỏ nhất trong 0,4 / 0,5 / 0,6 mà PWS ở đúng ngưỡng ≤ PWS ở fit + 10 MB; không giá trị nào đạt → 0,6. Không vượt 0,6 vì từ đó chữ đã đọc được. Thay mọi chỗ khác của plan nói cột hiện từ 0,3; lưới 20 px vẫn ở 0,3 như React.
    - Minimap (U21): từ `MINIMAP_MERGE_MIN` = 300 bảng, các node được vẽ thành ít hình chữ nhật trên lưới 1 px. Ở cỡ đó node không bo góc và khe dưới 1 px khép lại. Dưới 300 bảng giữ đường vẽ của kit.
    - Chuỗi của schema (U22) là `SharedString`: cùng 24 byte với `String`, chuỗi ≤ 23 byte nằm trong struct, không cấp phát. Không làm bảng gộp chuỗi, không thêm dependency.
    - Card thu gọn (U23) vẽ bằng quad trong một `canvas` do `node_renderer` trả về; layout, hit test, kéo vẫn của engine. Không dùng node rỗng kèm layer painter: card đứng yên khi kéo và đè lên cạnh (`bs-13`). Mức giảm 10–13 MB của `bs-13` đã gồm phần bỏ tên bảng của U20; phần riêng của U23 khoảng 3–5 MB, nên chỉ chấm so với `u22`.

## Hợp đồng giữa các lớp
### Go ↔ Frontend
| Method của `DbHandler` | Vào | Ra |
|---|---|---|
| `HasErdRust() models.Output[bool]` | không | `body` true khi có `erd-gpui-trial.exe` cạnh exe app; không bao giờ có message |
| `OpenErdRust(ctx context.Context, input models.OpenErdInput) models.Output[bool]` | `{request: {profileId, profileName, provider, database, schema}, dark}`, giống `OpenErd` | `body` true khi process đã mở |

FE import hai hàm từ `@wails/S3Browser/internal/handlers/dbhandler`. Không có event, struct mới, migration.

### Go ↔ bản thử
`erd-gpui-trial.exe --schema-stdin <schema> --theme <light|dark> --size medium`, stdin là JSON ở §Dữ liệu và chữ ký của U12, UTF-8, đóng sau khi ghi hết.

### Message code mới
| Mã | Loại | Câu `en` | Tham số |
|---|---|---|---|
| `DBE034` | Error | `Could not open the Rust ERD window.` | không |

### Key i18n mới
| Namespace | Key | Câu `en` |
|---|---|---|
| `pages/sql/sqlNavbar` | `contextMenu.viewErdRust` | `View ERD (Rust)` (cùng chữ ở 7 ngôn ngữ) |

### Dòng lệnh
| Lệnh | Kết quả |
|---|---|
| `erd-gpui-trial --tables <N> [--seed <S>] [--theme light\|dark] [--size small\|medium\|large] [--zoom <Z>]` | cửa sổ ERD mở phóng to như ERD hiện tại (`investigation/R1.md:6`), khôi phục thì 1280x800, tối thiểu 1024x640; mặc định 1000 bảng, seed 1, `light`, `medium`, fit toàn sơ đồ |
| thêm `--bench pan\|zoom\|drag --out <file.json>` | chạy 600 khung hình rồi thoát, ghi JSON |
| thêm `--ready-file <file.json>` | ghi JSON khi khung hình đầu có sơ đồ đã hiện, cửa sổ vẫn mở |
| `--bench` hay `--ready-file` ở bản build thường (không có `--features measure`) | không mở cửa sổ, stderr `This build cannot measure. Rebuild with --features measure.`, mã thoát 1 (U19) |
| thêm `--positions <file.json>` | dùng vị trí bảng của React thay cho layout; định dạng ở §Dữ liệu và chữ ký của U11 |
| thêm `--frames <file.json>` (chỉ cùng `--bench`) | ghi số đo từng khung |
| `erd-gpui-trial --schema-stdin <tên schema> [--theme ..] [--size ..]` | đọc JSON metadata từ stdin tới hết, mở ERD của schema đó (app gọi, U12) |
| `erd-gpui-trial --emit-sql <file.sql> --tables <N> [--seed <S>]` | ghi DDL PostgreSQL của đúng schema đó, không mở cửa sổ |
| `erd-gpui-gallery [--section <id>] [--open <id>] [--theme ..] [--size ..] [--ready-file <file>]` | cửa sổ mẫu 1280x800; mặc định `buttons`; trong cửa sổ đổi được mục, theme, cỡ |

JSON bench: `{"tables":2000,"columns":75000,"scenario":"pan","zoom":0.1,"frames":600,"avgMs":16.7,"p95Ms":17.0,"maxMs":17.1,"visibleTables":449}`. JSON ready: `{"tables":2000,"columns":75000,"startToReadyMs":0,"layoutMs":0}`; của gallery: `{"section":"buttons"}`. Tham số sai → cách dùng ra stderr, mã thoát 2.

`section`: `buttons`, `display`, `inputs`, `combobox`, `modals`, `tabs`, `data_grid`, `mongo`. `open`: `combobox`, `confirm`, `date_time`, `export_profile`, `import_password`, `toast`, `grid_menu`.

### Dữ liệu và chữ ký của U1
Crate thư viện tên `erd_gpui_trial`; mọi field, hàm dưới đây là `pub`. Struct, enum đều derive `Debug, Clone, PartialEq`; enum thêm `Copy, Eq`; `Schema` thêm `Default`.

```rust
// cli.rs
pub const USAGE: &str; // có đủ các cờ của bảng Dòng lệnh
pub enum UiMode { Light, Dark }
pub enum UiSize { Small, Medium, Large }
pub enum Scenario { Pan, Zoom, Drag }
pub struct Bench { scenario: Scenario, out: PathBuf }
pub struct Args {
    tables: usize,               // 1000
    seed: u64,                   // 1
    theme: UiMode,               // Light
    size: UiSize,                // Medium
    zoom: Option<f32>,           // None = fit toàn sơ đồ
    bench: Option<Bench>,        // None
    ready_file: Option<PathBuf>, // None
    emit_sql: Option<PathBuf>,   // None
}
pub fn parse(args: &[String]) -> Result<Args, String>; // args không gồm tên exe

// schema/mod.rs; từ U22 mọi `String` của Table, Column, ForeignKey là SharedString (§Dữ liệu và chữ ký của U21, U22)
pub struct Schema { tables: Vec<Table>, foreign_keys: Vec<ForeignKey> }
pub struct Table { name: String, columns: Vec<Column> }
pub struct Column { name: String, data_type: String, not_null: bool, is_pk: bool, is_fk: bool }
pub struct ForeignKey {
    name: String,
    source_table: String, source_columns: Vec<String>,
    target_table: String, target_columns: Vec<String>,
    on_delete: FkAction, on_update: FkAction,
}
pub enum FkAction { NoAction, Restrict, Cascade, SetNull, SetDefault }

// schema/generate.rs, schema/sql.rs
pub fn generate(tables: usize, seed: u64) -> Schema;
pub fn to_sql(schema: &Schema) -> String;
```
- `parse`: `Err` là một dòng lý do; `main` in lý do rồi `USAGE` ra stderr. Lỗi: cờ lạ, cờ thiếu giá trị, giá trị không đọc được, `--tables 0`, `--zoom` không hữu hạn (`nan`, `inf`), `--bench` thiếu `--out`, `--out` thiếu `--bench`. Zoom ngoài 0,1–2 không phải lỗi: U3 kẹp biên. Có `emit_sql` thì `main` chỉ ghi SQL, bỏ qua các cờ của cửa sổ.
- `Schema`: `is_pk` kéo theo `not_null`; `is_fk` đúng khi và chỉ khi cột nằm trong `source_columns` của một FK thuộc bảng đó; `target_columns` là toàn bộ cột PK của bảng đích (model không có UNIQUE).
- `to_sql`: câu đầu là `CREATE SCHEMA IF NOT EXISTS "erd_trial";`. PK là một mục `PRIMARY KEY (..)` không đặt tên trong `CREATE TABLE`, bảng không có cột PK thì không có mục này. Mỗi FK một câu `ALTER TABLE`, luôn ghi cả `ON DELETE` và `ON UPDATE`. `data_type` ghi nguyên văn. Schema rỗng → chỉ có câu đầu.

### Dữ liệu và chữ ký của U2
Quy ước chung cho U2–U4: mọi field, hàm, hằng dưới đây là `pub`; module cũng `pub`. Struct, enum derive `Debug, Clone, PartialEq`; enum và struct chỉ gồm số, màu, bool thêm `Copy`; enum không chứa số thực thêm `Eq`. `Hsla` lấy từ `gpui_kit::Hsla`, không thêm dependency `gpui`. Kích thước là `f32` px chưa nhân zoom.

Dung sai khi so: màu đổi sang `gpui_kit::Rgba` rồi nhân 255, làm tròn, mỗi kênh lệch ≤ 1; alpha lệch ≤ 0,005; px và tỉ lệ lệch ≤ 0,001. "Trong suốt" = alpha 0, không so ba kênh màu.

```rust
// theme/tokens.rs
pub struct Palette {
    // cùng tên với --ds-* (dấu - thành _)
    page, surface, chrome, frost, fill, hairline, line, grid, grid_major, ink, muted,
    accent, danger, warning, on_dark, accent_fill, focus,
    kind_database, kind_schema, kind_group, kind_table, kind_view, kind_index, kind_trigger,
    // nút và ô nhập
    filled_hover, green, green_hover, gray, gray_hover, red, red_hover,
    disabled_bg, input_bg, input_border,
    // U5 thêm: màu Mantine mà React dùng thẳng, không phải --ds-*
    status_on, status_off, warning_icon,
    // U8 thêm: màu trạng thái hàng của DataGrid
    row_new, row_edited: Hsla,
}
pub struct NavPalette { bg, ink, muted, active, hover: Hsla }
pub struct Scales { blue: [Hsla; 10], gray: [Hsla; 10], dark: [Hsla; 10] }
pub struct Radii { sm: f32, md: f32, pill: f32 }
pub struct FontSizes { micro: f32, xs: f32, sm: f32, md: f32, lg: f32, xl: f32 }
pub fn palette(mode: UiMode) -> Palette;
pub fn nav() -> NavPalette;
pub fn scales() -> Scales;
pub fn radii(size: UiSize) -> Radii;
pub fn font_sizes(size: UiSize) -> FontSizes;
pub fn mix(a: Hsla, b: Hsla, t: f32) -> Hsla;   // t = phần của a
pub fn fade(color: Hsla, t: f32) -> Hsla;       // color-mix(color t, transparent)

// theme/mod.rs
pub use crate::cli::{UiMode, UiSize};
pub struct AppTheme { mode: UiMode, size: UiSize, reduced_motion: bool } // Default: Light, Medium, false
pub struct KitTheme { font_family: &'static str, font_size: f32, radius: f32, radius_lg: f32, shadow: bool }
pub fn root_px(size: UiSize) -> f32;             // 14, 16, 18
pub fn rem(size: UiSize, value: f32) -> f32;     // root_px * value, không làm tròn
pub fn even_px(value: f32) -> f32;               // 2 * floor(value / 2 + 0.5)
pub fn kit_theme(theme: &AppTheme) -> KitTheme;
pub fn apply_kit_colors(mode: UiMode, colors: &mut gpui_kit::component::ThemeColor);

// gc/mod.rs
pub struct VisualState { hovered, selected, focused, disabled, loading, error: bool } // Default: false hết
pub enum ControlSize { Xs, Sm, Md, Lg, Xl }
pub struct ComponentStyle {
    bg: Hsla, fg: Hsla, border: Hsla,
    border_width: f32, height: f32, radius: f32, font_size: f32, padding_x: f32, opacity: f32,
}

// gc/buttons/mod.rs
pub enum ButtonVariant { Filled, Gray, Green, Red, Quiet, QuietDanger, Nav, NavClose }
pub fn press_scale(pressed: bool, state: VisualState, reduced_motion: bool) -> f32;
// gc/buttons/action_icon.rs và gc/buttons/button.rs, cùng chữ ký
pub fn style(variant: ButtonVariant, size: ControlSize, pill: bool, state: VisualState, theme: &AppTheme) -> ComponentStyle;
// gc/display/badge.rs
pub enum BadgeVariant { Light, Outline }
pub fn style(variant: BadgeVariant, tint: Hsla, theme: &AppTheme) -> ComponentStyle;
// gc/display/list_row.rs
pub fn style(state: VisualState, theme: &AppTheme) -> ComponentStyle;
pub fn icon_color(state: VisualState, theme: &AppTheme) -> Hsla;
// gc/display/truncated_text.rs
pub fn is_truncated(text_width: f32, available_width: f32) -> bool; // text_width > available_width + 0.5
// gc/inputs/field_input.rs
pub fn style(pill: bool, state: VisualState, theme: &AppTheme) -> ComponentStyle;
// gc/layouts/window/title_bar.rs
pub fn height(size: UiSize, maximized: bool) -> f32; // even_px(rem 2,75) + 1, phóng to thì không cộng 1
pub fn style(maximized: bool, theme: &AppTheme) -> ComponentStyle;
```

**Giá trị token.** Mọi field cùng tên `--ds-*` lấy từ `design.css` (`nav().bg` là `--ds-nav`, các field khác của `NavPalette` là `--ds-nav-*`); `frost` giữ ba kênh nhưng alpha 1 (D5). `kind_*` trong CSS trỏ tới biến Mantine nên test so với bảng này, cùng các field không có trong CSS:

| Field | Sáng | Tối |
|---|---|---|
| `kind_database`, `kind_schema` | `#6741d9`, `#9c36b5` | `#9775fa`, `#da77f2` |
| `kind_group`, `kind_table` | `#e67700`, bằng `accent` | `#ffd43b`, bằng `accent` |
| `kind_view`, `kind_index`, `kind_trigger` | `#099268`, `#e8590c`, `#e03131` | `#38d9a9`, `#ffa94d`, `#ff8787` |
| `filled_hover` | `#005bb5` | như sáng |
| `green`, `green_hover` | `#1f7a33`, `#19662b` | như sáng |
| `gray`, `gray_hover` | `#6e6e73`, `#515154` | như sáng |
| `red`, `red_hover` | `#e03131`, `#c92a2a` | như sáng |
| `disabled_bg` | `#f0f0f0` | `#2a2a2c` |
| `input_bg`, `input_border` | `#ffffff`, `#d2d2d7` | `#2a2a2c`, `#424245` |
| `status_on`, `status_off` (U5) | `#40c057`, `#fa5252` | như sáng |
| `warning_icon` (U5) | `#fab005` | `#ffd43b` |
| `row_new`, `row_edited` (U8) | `#40c057`, `#fab005` | `#2f9e44`, `#f08c00` |

- `Scales`, bậc 0 → 9: blue `e8f2fc cfe4f9 9ec9f3 66abec 2997ff 0071e3 0066cc 005bb5 004f9e 003e7d`; gray `fafafc f5f5f7 f0f0f0 e0e0e0 d2d2d7 a1a1a6 6e6e73 515154 333333 1d1d1f`; dark `ffffff cccccc a1a1a6 7a7a7a 424245 333336 2a2a2c 272729 1d1d1f 000000`.
- `Radii` theo rem: sm 0,5; md 0,6875 (9,625/11/12,375); pill 624,9375. `FontSizes` theo D3; `micro` 10/10/12.
- `mix`: trộn trong sRGB có nhân alpha như `color-mix`; `t` kẹp về 0–1; `t` = 1 → `a`, 0 → `b`. `fade(c, t)`: giữ màu, alpha = `c.a * t`.
- `kit_theme`: `Segoe UI`, `font_size` = `sm`, `radius` = `radius_lg` = `md`, `shadow` false.
- `apply_kit_colors` chỉ gán các trường dưới đây, trường khác giữ nguyên: `background`, `popover`, `list` = `surface`; `foreground`, `popover_foreground`, `accent_foreground`, `caret` = `ink`; `border` = `hairline`; `primary`, `progress_bar` = `accent_fill`; `primary_hover`, `primary_active` = `filled_hover`; `primary_foreground` = `on_dark`; `secondary`, `muted`, `accent`, `list_hover` = `fill`; `muted_foreground` = `muted`; `danger`, `warning` cùng tên; `success` = `green`; `ring` = `focus`; `input` = `input_border`; `selection` = `fade(accent, 0.3)`; `title_bar`, `title_bar_border` = `nav().bg`.

**`style` của nút.** Ưu tiên: khoá, đang tải, hover, thường (`selected`, `focused`, `error` không đổi gì). `border` trong suốt, `border_width` 0, `opacity` 1.

| Biến thể | Thường (nền / chữ) | Hover | Khoá | Đang tải |
|---|---|---|---|---|
| `Filled` | `accent_fill` / `on_dark` | nền `filled_hover` | `disabled_bg` / `line` | như thường |
| `Gray`, `Green`, `Red` | màu cùng tên / `on_dark` | nền `*_hover` | `disabled_bg` / `line` | như thường |
| `Quiet` | trong suốt / `ink` | nền `fade(ink, 0.08)` | trong suốt / `line` | như khoá |
| `QuietDanger` | trong suốt / `danger` | nền `fade(danger, 0.1)` | trong suốt / `line` | như khoá |
| `Nav` | trong suốt / `nav.ink` | nền `nav.hover` | trong suốt / `nav.muted` | như khoá |
| `NavClose` | trong suốt / `nav.ink` | `red` / `on_dark` | trong suốt / `nav.muted` | như khoá |

- Cao = `even_px(rem(..))`: `ActionIcon` Xs–Xl 1,125/1,375/1,75/2,125/2,75 rem, là hình vuông, `padding_x` 0; `Button` 1,875/2,25/2,625/3,125/3,75 rem, `padding_x` = `rem` 0,875/1,125/1,375/1,625/2. `font_size`: thang chữ cùng tên với `ControlSize`.
- Bo góc: `pill` → `radii.pill`; không thì `md`, riêng `ActionIcon` Xs, Sm là `sm`.
- `press_scale`: 0,95 khi nhấn; 1 khi không nhấn, khoá, đang tải hay `reduced_motion`.

**`style` của phần còn lại.** `opacity` là 1 trừ khi ghi khác.

| Hàm | Kết quả |
|---|---|
| `badge` | `fg` = `tint`; `Light`: nền `fade(tint, 0.1)` sáng, `fade(tint, 0.15)` tối, không viền; `Outline`: nền trong suốt, viền 1 px `tint`. Cao `even_px(rem 1,25)`, bo `pill`, chữ `rem` 0,6875, `padding_x` `rem` 0,625 |
| `list_row` | ưu tiên khoá, chọn, hover, thường. Thường: trong suốt / `ink`; hover: `fill` / `ink`; chọn: `accent_fill` / `on_dark`; khoá: trong suốt / `line`. Không viền; cao `rem` 2, bo `md`, chữ `sm`, `padding_x` `rem` 0,5. `icon_color`: chọn → `on_dark`, khoá → `line`, còn lại `muted` |
| `field_input` | nền `input_bg`, chữ `ink`, viền 1 px. Viền theo ưu tiên: lỗi `danger`, focus `accent_fill`, thường `input_border`; hover không đổi. Lỗi → chữ `danger`. Khoá (thắng mọi trạng thái): nền `disabled_bg`, chữ `line`, viền `input_border`, `opacity` 0,6. Cao `even_px(rem 2,25)`, bo `md` hoặc `pill`, chữ `sm`, `padding_x` = cao / 3 |
| `title_bar` | `nav.bg` / `nav.ink`, không viền, cao theo `height` (39/45/51; phóng to 38/44/50), bo 0, chữ `sm`, `padding_x` = `rem` 0,75 làm tròn px |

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

### Dữ liệu và chữ ký của U4
```rust
// bench.rs
pub const BENCH_FRAMES: usize = 600;
pub struct FrameSummary { avg_ms: f64, p95_ms: f64, max_ms: f64 }
pub fn frame_intervals(present_ms: &[f64]) -> Vec<f64>; // hiệu hai thời điểm liền nhau; dưới 2 phần tử → rỗng
pub fn summarize(frame_ms: &[f64]) -> Result<FrameSummary, String>;
pub fn scenario_name(scenario: Scenario) -> &'static str; // pan, zoom, drag
#[derive(Serialize)] #[serde(rename_all = "camelCase")]
pub struct BenchReport {
    tables: usize, columns: usize, scenario: String, zoom: f32, frames: usize,
    avg_ms: f64, p95_ms: f64, max_ms: f64, visible_tables: usize,
}
#[derive(Serialize)] #[serde(rename_all = "camelCase")]
pub struct ReadyReport { tables: usize, columns: usize, start_to_ready_ms: f64, layout_ms: f64 }
pub fn write_json<T: Serialize>(path: &Path, value: &T) -> Result<(), String>;
```
- `summarize`: p95 là phần tử thứ `ceil(0.95 * n)` (đếm từ 1) của dãy đã sắp tăng; một phần tử → cả ba bằng nó; rỗng → `Err`. Không đổi thứ tự dãy vào. Dung sai 1e-9.
- 600 khung là 600 khoảng cách, nên thu 601 thời điểm hiển thị. `frames` = số khoảng cách.
- JSON có đúng các khoá, đúng thứ tự ở §Dòng lệnh; `zoom` so với dung sai 1e-6. `write_json` ghi đè file cũ; không ghi được → `Err`, `main` in ra stderr, mã thoát 1.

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

### Dữ liệu và chữ ký của U12
```rust
// cli.rs, thêm vào Args; mặc định None; đi cùng --emit-sql → Err
schema_stdin: Option<String>,

// schema/metadata.rs
pub fn from_metadata(json: &str, schema: &str) -> Result<Schema, String>;
```
- JSON là nguyên văn output `schemaMetadata` của native: `{"schemas":[{"name":"public","tables":[{"name":"orders","view":false,"columns":[{"name":"id","type":"int4","notNull":true,"pk":1}],"foreignKeys":[{"name":"fk_user","columns":["user_id"],"refSchema":"public","refTable":"users","refColumns":["id"]}]}]}]}`. Khoá lạ bỏ qua; `view`, `pk`, `foreignKeys`, `refSchema`, `refColumns` thiếu thì lấy false, 0, rỗng.
- Chỉ lấy schema trùng tên với `schema`; không có → `Schema::default()`. Bỏ bảng `view: true`. Thứ tự bảng, cột giữ như JSON. `is_pk` = `pk > 0`; `not_null` = `notNull`; `is_fk` khi cột nằm trong `columns` của một FK cùng bảng; `on_delete`, `on_update` = `NoAction` (metadata không có hai trường này).
- `refSchema` khác rỗng và khác `schema` → `target_table` = `<refSchema>.<refTable>` (không có node nên không vẽ cạnh, vẫn có trong danh sách FK).

### Dữ liệu và chữ ký của U13
```rust
// erd/pointer.rs; CanvasPart, ToolMode lấy từ jellyflow_gpui_kit::jellyflow
pub const IDLE_MODE: ToolMode = ToolMode::Hand;
pub const CLICK_SLOP: f32 = 5.0;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Press { pub mode: ToolMode, pub background: bool }

pub fn press(part: Option<CanvasPart>, shift: bool) -> Press;
pub fn is_click(down: Point, up: Point) -> bool;
```
- `press`, chỉ cho chuột trái:

  | `part` | `shift` | `mode` | `background` | Kết quả người dùng thấy |
  |---|---|---|---|---|
  | `Some(Canvas)` | false | `Hand` | true | kéo → di chuyển canvas; click → bỏ chọn |
  | `Some(Canvas)` | true | `Custom` | true | kéo → không có gì, như React (`bs-9` §4); click → bỏ chọn |
  | `Some(MiniMap)` | bất kỳ | `Hand` | false | kéo minimap như cũ |
  | `None` (khung hình chưa vẽ lại) | bất kỳ | `Hand` | false | kéo → di chuyển canvas |
  | mọi phần khác (bảng, cổng, đường nối, nhãn) | bất kỳ | `Select` | false | như cũ |
- `is_click`: khoảng cách Euclid giữa hai điểm ≤ `CLICK_SLOP` (bằng ngưỡng kéo của engine, `bs-9` §1). `Point` là của `erd/mod.rs`.

### Dữ liệu và chữ ký của U15
```rust
// erd/arrange.rs; Extent, Point, Rect của erd/mod.rs. Hàm thuần, không gọi Dagre
pub const BLOCK_ASPECT: f32 = 1.6;
pub const MAX_LAYER_HEIGHT: f32 = 2400.0;

pub fn shelf(blocks: &[Extent], gap: f32) -> Vec<Point>;
pub fn wrap_layers(nodes: &mut [Rect], row_gap: f32, layer_gap: f32);
```
- `shelf`: góc trên trái của từng khối, cùng thứ tự với `blocks`; rỗng → rỗng.
  - Bề rộng tối đa của hàng = max(khối rộng nhất, √(Σ (rộng + gap) × (cao + gap) × `BLOCK_ASPECT`)).
  - Xếp theo chiều cao giảm dần, bằng nhau thì theo chỉ số. Đặt từ trái sang, cách nhau `gap`; mép phải vượt bề rộng tối đa (sai số 1 px) và hàng đã có khối → xuống hàng mới, y = y của hàng trước + khối cao nhất của hàng đó + `gap`. Hàng đầu ở (0, 0).
- `wrap_layers`: `nodes` là một nhóm bảng nối nhau, mọi bảng cùng bề rộng.
  - Trần `cap` = max(`MAX_LAYER_HEIGHT`, √(Σ (rộng + layer_gap) × (cao + row_gap) / `BLOCK_ASPECT`)).
  - Chiều cao của `bounds(nodes)` ≤ `cap` → không đổi gì.
  - Lớn hơn → xếp lại cả nhóm. Tầng là các bảng có `x` lệch bảng đầu của tầng ≤ 1 px, tầng theo `x` tăng dần. Trong tầng, bảng theo `y` tăng dần (bằng nhau thì theo chỉ số) lần lượt vào cột; thêm bảng làm cột cao hơn `cap` và cột đã có bảng → mở cột mới. Một cột chỉ chứa bảng của một tầng. Các cột nối tiếp từ trái sang, cách nhau `layer_gap`; trong cột cách nhau `row_gap`; tâm dọc của mọi cột ở y = 0.
- `layout_graph` giữ nguyên chữ ký, thứ tự kết quả, góc (0, 0), đồ thị rỗng → `Ok(vec![])`. Bảng rời là bảng không có cạnh nào ngoài FK tự trỏ.

### Dữ liệu và chữ ký của U16, U17, U18
```rust
// src/assets.rs (U16)
pub struct AppAssets; // impl gpui_kit::AssetSource

// erd/pointer.rs (U17); CursorStyle của gpui_kit, CanvasPart của jellyflow
pub fn hand_cursor(part: Option<CanvasPart>, kit: CursorStyle) -> Option<CursorStyle>;

// erd/canvas.rs (U18); Extent, Rect của erd/mod.rs, đơn vị px
pub const LENS_MIN: Extent = Extent { width: 16.0, height: 10.0 };
pub const LENS_INSET: f32 = 2.0;
pub fn lens_frame(lens: Rect, panel: Rect) -> Option<Rect>;
```
- `AppAssets::load(path)`: icon thêm (`ZoomIn`, `ZoomOut`, `Table2`, `Spline`) trước, không có thì trả nguyên kết quả của `gpui_kit::assets::Assets.load(path)`, kể cả lỗi. `list(path)`: gộp hai danh sách, sắp xếp, bỏ trùng.
- `hand_cursor`: `Some(PointingHand)` khi `part` là `Some(Canvas)` hoặc `Some(Node)` **và** `kit` là `OpenHand` hoặc `ClosedHand`. Mọi trường hợp khác `None`, nghĩa là giữ con trỏ của kit (cạnh, cổng, nhãn, minimap, `part` là `None`).
- `lens_frame`: `lens` là khung vùng đang xem, `panel` là khung minimap, cùng hệ toạ độ.
  - Một số không hữu hạn, hoặc `panel` sau khi thụt `LENS_INSET` mỗi phía có rộng hay cao ≤ 0 → `None`.
  - `lens` rộng ≥ 16 và cao ≥ 10 → `None` (khung của kit đủ thấy).
  - Còn lại → mỗi chiều = max(chiều của `lens`, chiều của `LENS_MIN`), không vượt `panel` đã thụt; giữ tâm của `lens`, rồi dời vừa đủ để nằm trọn trong `panel` đã thụt.

### Dữ liệu và chữ ký của U21, U22
```rust
// erd/canvas.rs (U21); Rect của erd/mod.rs, đơn vị px
pub const MINIMAP_MERGE_MIN: usize = 300;
pub fn merge_minimap(rects: &[Rect], panel: Rect) -> Vec<Rect>;

// schema/mod.rs (U22); SharedString của gpui_kit
pub struct Table { name: SharedString, columns: Vec<Column> }
pub struct Column { name: SharedString, data_type: SharedString, not_null: bool, is_pk: bool, is_fk: bool }
pub struct ForeignKey {
    name: SharedString,
    source_table: SharedString, source_columns: Vec<SharedString>,
    target_table: SharedString, target_columns: Vec<SharedString>,
    on_delete: FkAction, on_update: FkAction,
}
// erd/graph.rs: Edge.label: Option<SharedString>; erd/table_node.rs: ColumnView.name: SharedString
```
- `merge_minimap`: `rects` và `panel` cùng hệ toạ độ; kết quả cũng ở hệ đó.
  - `panel` có số không hữu hạn, hay rộng hoặc cao ≤ 0 → rỗng. Rect có số không hữu hạn, rộng hoặc cao ≤ 0, hay không giao `panel` → bỏ.
  - Lưới ô 1×1 px, gốc ở góc trên trái của `panel`, `ceil(rộng)` cột × `ceil(cao)` hàng. Mỗi rect: cạnh đầu = `round` của toạ độ so với gốc, cạnh cuối = `round`, tối thiểu 1 ô mỗi chiều; kẹp trong lưới mà vẫn giữ tối thiểu 1 ô. Tô mọi ô trong đó.
  - Mỗi hàng chia thành các đoạn ô tô liên tục dài nhất. Đoạn có cùng cột đầu và cột cuối với một đoạn ở hàng ngay trên thì nối vào hình của đoạn trên; khác thì mở hình mới.
  - Kết quả: phủ đúng tập ô đã tô, không hình nào chồng nhau, sắp theo `y` rồi `x` của góc trên trái. Hình chạm mép phải hay dưới bị cắt theo `panel`.
- `Schema`, `from_metadata`, `generate`, `to_sql`, `build_graph`, `column_view` giữ tên, tham số và nội dung kết quả; chỉ đổi kiểu chuỗi. Kiểu đọc JSON (`MetaColumn` và các kiểu cùng nhóm) giữ `String`.
- `SharedString` so được với `str`, `&str`, `String` khi đứng **bên trái**; `"a" == ten` không biên dịch. Có `as_str()`, `From<&str>`, `From<String>`, `Serialize` ra chuỗi JSON.

### Dữ liệu và chữ ký của U23
```rust
// erd/table_node.rs; Bounds, Pixels, PaintQuad của gpui_kit
pub fn compact_card(bounds: Bounds<Pixels>, style: &NodeStyle, zoom: f32, size: UiSize) -> [PaintQuad; 3];
```
Không cấp phát, không cần cửa sổ. Ba quad theo thứ tự vẽ, viền nào cũng nét liền (`BorderStyle::Solid`):

| # | `bounds` | `corner_radii` | `background` | `border_widths`, `border_color` |
|---|---|---|---|---|
| 0 nền card | `bounds` | 4 góc `radii(size).md * zoom` | `style.bg` | 0; trong suốt |
| 1 header | gốc và bề rộng của `bounds`, cao `rem(size, 2.0) * zoom` | hai góc trên `radii(size).md * zoom`, hai góc dưới 0 | `style.header_bg` | dưới 1 px, ba cạnh kia 0; `style.header_border` |
| 2 viền ngoài | `bounds` | như quad 0 | trong suốt | 4 cạnh `style.border_width * zoom`; `style.border` |

Tên bảng vẽ giữa quad 1 và quad 2.

### Dữ liệu và chữ ký của U5–U9
Chữ ký ở mục Bước thực hiện của từng task và ở đây là hợp đồng giữa `rust-tester` và `rust-ui`. Mọi hàm là `pub`, thuần, không cần cửa sổ. Kiểu dưới đây có `Clone, Debug, PartialEq`; enum không chứa dữ liệu thêm `Copy, Eq, Hash`.

**U5**
```rust
// cli.rs; THEMES, SIZES dùng lại
pub enum Section { Buttons, Display, Inputs, Combobox, Modals, Tabs, DataGrid, Mongo }
pub enum OpenId { Combobox, Confirm, DateTime, ExportProfile, ImportPassword, Toast, GridMenu }
pub struct GalleryArgs { pub section: Section, pub open: Option<OpenId>, pub theme: UiMode, pub size: UiSize, pub ready_file: Option<PathBuf> }
pub const GALLERY_USAGE: &str;
pub fn parse_gallery(args: &[String]) -> Result<GalleryArgs, String>;
// loading.rs
pub struct LoadingState; // new(), start(&mut self) -> bool, finish(&mut self), is_loading(&self) -> bool; impl Default = new()
// gc/inputs/tags_input.rs
pub fn add_tag(current: &[String], text: &str) -> Vec<String>;             // text là MỘT tag, không tách dấu phẩy
pub fn split_tags(current: &[String], text: &str) -> Vec<String>;          // tách ở ',', lần lượt add_tag từng phần
pub fn typed_tags(current: &[String], text: &str) -> Option<Vec<String>>;  // Some: đổi tag và xoá ô; None: để nguyên ô
```
Mọi component mới của U5 dùng chung chữ ký `style(state: VisualState, theme: &AppTheme) -> ComponentStyle`. Hai component nhỏ, theo file React:
- `status_dot`: `state.error` = true là mất nối. `bg` = `status_off` khi `error`, còn lại `status_on`; `height` = `rem` 0,625, bo `pill`. Prop `connected: bool`, component tự đặt `error: !connected`. Không dùng `green`, `red`: đó là màu nút.
- `warning_icon`: `fg` = `warning_icon`, không dùng `warning`; nền trong suốt; `height` = `rem` 1. Prop `size` (px, mặc định 16): cạnh icon = `rem(size / 16)`.

`TagsInput` (theo Mantine, bản React bọc nguyên):
- `typed_tags`: phần đứng trước dấu phẩy **cuối** có ký tự khác trắng và khác dấu phẩy → `Some(split_tags(current, text))`; còn lại `None`. Vậy `one,` → tách; `,` và `,a` → `None`; `,a,` → `[a]`; toàn tag trùng → `Some` với danh sách cũ, ô vẫn được xoá.
- Gõ: `InputEvent::Change` → `typed_tags`. `InputEvent::PressEnter` và `InputEvent::Blur` → `add_tag` với chữ trong ô rồi xoá ô, kể cả khi trùng; ô trắng thì không làm gì.
- Dán: `Input::on_paste` (`gpui-component` 1.2.0, `input/input.rs`); clipboard có chữ → `split_tags` với chữ đang có trong ô nối chữ dán, xoá ô, trả `true`, kể cả khi không có dấu phẩy; không có chữ → trả `false`.
- Backspace khi ô trắng → bỏ tag cuối.
- Khác React, ghi vào `gt/COMPONENTS.md`: gõ dấu phẩy ở giữa chữ thì tách tại chỗ đó, React lấy cả chữ làm một tag.

`theme` mặc định `Light`, `size` mặc định `Medium`. `open` không kèm `section` → mục chứa nó: `combobox` → `Combobox`, `grid_menu` → `DataGrid`, còn lại → `Modals`.

**U6**
```rust
pub enum FieldKind { Text, Email, Url, Tel, Search, TextArea, Password, Number, Json, Mask, Pin, Color } // shows_error false chỉ ở Pin, Color
pub enum PasswordError { Required, TooShort, Mismatch }
pub struct ExportErrors { pub password: Option<PasswordError>, pub confirm: Option<PasswordError> }
pub fn validate_export(include_secret: bool, password: &str, confirm: &str) -> ExportErrors;
pub fn validate_import(password: &str) -> Option<PasswordError>;
pub struct CalendarDay { pub year: i32, pub month: u32, pub day: u32, pub in_month: bool } // first_weekday: 0 = chủ nhật, 1 = thứ hai
pub enum DateTimeKind { Date, Time, DateTime }
pub struct DateTimeParts { pub date: String, pub time: String, pub sep: char, pub tail: String }
pub fn parse_date_time(text: &str, kind: DateTimeKind) -> Option<DateTimeParts>;
pub fn format_date_time(parts: &DateTimeParts, kind: DateTimeKind) -> String;
```
- `accepts` là bộ lọc **khi đang gõ**, nhận cả chuỗi sắp có trong ô; nối bằng `InputState::validate` (trả false thì lần gõ hay dán đó bị bỏ, ô giữ chữ cũ). Không dùng nó để kiểm số đã hoàn chỉnh.
  - `Number`: đúng dạng `^-?[0-9]*(\.[0-9]*)?$`, viết tay, không thêm crate `regex`. Nhận chuỗi dở: `-`, `.`, `-.`, `1.`, `-1.`, `.5`. Từ chối `+1`, `1e5`, `1,5`, `1-`, `--1`, `1.2.3`, khoảng trắng, chữ số toàn chiều rộng.
  - 11 loại còn lại: luôn true. `Mask` do `mask_pattern` lọc, `Pin` do `OtpState` lọc, `Color` nhận chữ tự do như React.
- Ô `Color` gõ được ngay trong ô, như `ColorInput` của React:
  ```rust
  pub fn parse_color(text: &str) -> Option<Hsla>;                    // bỏ tối đa một `#` đầu, còn lại toàn chữ số hex và dài 3, 4, 6 hoặc 8; khác thế → None
  pub fn color_text(color: Hsla) -> String;                          // `#rrggbb` chữ thường; alpha < 255 → `#rrggbbaa`
  pub fn settle_color(text: &str, picked: Option<Hsla>) -> String;   // rỗng, toàn trắng hoặc hợp lệ → giữ nguyên `text`; sai → `color_text(picked)`, `picked` None → rỗng
  pub fn link_color<V: 'static>(input: &Entity<InputState>, picker: &Entity<ColorPickerState>, window: &mut Window, cx: &mut Context<V>) -> [Subscription; 2];
  // FieldInput::color(input: &Entity<InputState>, picker: &Entity<ColorPickerState>) -> Self; `input` tạo bằng `input_state(FieldKind::Color, ..)`
  ```
  - `link_color`, sự kiện của `input`: `Change` khi không `is_composing` → chữ hợp lệ thì `picker.set_value`, rỗng hay toàn trắng thì `picker.clear_value`, sai thì để yên; bỏ qua khi `color_text` của màu mới bằng `color_text` của `picker.value()`, để không ghi đè thanh trượt đang kéo. `Blur` → `settle_color(chữ, picker.value())`, khác chữ trong ô thì `set_value` rồi phát `InputEvent::Change`.
  - `link_color`, `ColorPickerEvent::Change(Some(màu))` → ghi `color_text(màu)` vào `input`, rồi phát `InputEvent::Change`. Giá trị của ô là chữ trong `input`; giá trị ban đầu do nơi tạo đặt cho cả `input` và `picker`.
  - Vẽ: khung `frame()` cao `style.height`; bên trái là `ColorPicker` `with_size(px(rem(theme.size, 1.25)))`, bên phải là `Input` `appearance(false)` như ô một dòng; viền focus theo `input`. `disabled` → `Input` khoá, thay `ColorPicker` bằng ô vuông cùng cỡ tô màu đang chọn, không bấm hay focus được. Không hiện lỗi (`shows_error` false).
- `field_input.rs` có `settle_number(text: &str) -> String`, dọn chữ khi rời ô số như React: không có chữ số nào → rỗng; phần thập phân từ 15 chữ số → giữ nguyên; còn lại → bỏ số 0 thừa, thêm 0 trước dấu chấm, giữ dấu chấm cuối. Nối ở `InputEvent::Blur`: kết quả khác chữ trong ô → `set_value` rồi phát `InputEvent::Change`, như `clear_button`.
- Khác React, ghi vào `gt/COMPONENTS.md`: ô số bỏ cả lần gõ hay dán có ký tự sai, React chỉ bỏ ký tự đó; gõ `,` bị bỏ, React đổi thành `.`; gõ `-` sau số bị bỏ, React đảo dấu; `Pin` chỉ nhận chữ số vì `OtpState` của kit, React nhận cả chữ cái; `Color` chỉ hiểu hex, React hiểu cả `rgb()`, `hsl()`; bảng màu mở khi bấm ô màu, React mở cả khi focus ô chữ; chữ sai khi rời ô về màu cuối ở dạng `#rrggbb`, React về đúng chữ hợp lệ đã gõ; bảng màu là của kit, có alpha; giờ, phút, giây chỉ chọn từ danh sách, React gõ số được.
- Combobox tự vẽ (Quyết định 9): kit có `menu_width` nhưng màu và bo góc của dòng lấy từ theme chung nên không có nền chọn 12%, 18%, và `clear_button` không nhận tooltip. Modal ngày giờ dùng `Combobox` của `gc/` cho giờ, phút, giây.
- Combobox: `filter` so `name` chữ thường với từ khoá đã `trim` và đổi chữ thường, từ khoá rỗng → mọi mục. Ô tìm chỉ có khi truyền `search_placeholder`; đóng danh sách thì xoá từ khoá; `clearable` mặc định bật, nút xoá chỉ hiện khi có giá trị và không khoá.
- Mật khẩu: tối thiểu 8 ký tự, đếm bằng `chars().count()`. Hai ô kiểm độc lập nên hai lỗi cùng hiện được. `include_secret` tắt → không lỗi. Bấm xuất khi `has_secret` mà không chọn kèm → hỏi `ConfirmModal` cảnh báo trước. Huỷ hỏi, kết quả rỗng hay thất bại → modal giữ mở.
- Ngày giờ: chuỗi không đọc được → dùng prop `now: DateTimeParts`. Nút Today đặt ngày và tháng đang xem. OK khoá khi `kind` khác `Date` và giờ rỗng. Tuần bắt đầu thứ hai. `sqlDateTimeTarget` là của app, không chuyển.

**U7**
```rust
pub fn pick_slot(active: usize, current: usize, drag: (f32, f32), rects: &[(f32, f32)]) -> usize;
pub fn clamp_drag(left: f32, width: f32, min: f32, max: f32) -> f32;
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TabAction { Select, MoveLeft, MoveRight }
pub fn keep_foot(left: f32, tab_left: f32, content: f32, view: f32, inset: f32) -> f32;
// gc/tabs/sortable_tab.rs
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TabPlace { Fixed, Row { after_fixed: bool } }
pub fn has_left_foot(place: TabPlace, x: f32, pos: f32, foot: f32) -> bool;
// gc/tabs/fixed_tab.rs
pub fn fixed_gap(gap: f32) -> f32; // (gap * 1.5).round()
```
- `has_left_foot`: tab đang chọn có chân cong bên trái hay cạnh thẳng. `x` là mép trái tab trong khung cuộn (đã trừ phần cuộn), `pos` là vị trí cuộn, `foot` là `Metrics.foot`; đều là px.
  - `Fixed` → luôn `false`, không phụ thuộc ba số.
  - `Row { after_fixed: false }` (dải không có tab cố định) → `x >= foot`, như code cũ.
  - `Row { after_fixed: true }` → `true` khi `pos <= 0.5` (chưa cuộn, cùng ngưỡng với `clip_left`), kể cả `x` bằng 0; đã cuộn → `x >= foot`.
- `fixed_gap`: khoảng từ tab cố định tới tab cuộn đầu tiên, 1,5 lần khe giữa hai tab, như React (nửa khe của tab cộng một khe của `.fixed`).
- `pick_slot`: mọi cặp số là **(mép trái, mép phải)**, không phải (trái, bề rộng), như `left`, `right` của `collisionRect` và `droppableRects` trong `SortableTabRow.tsx`. `drag` là tab đang kéo **sau** `clamp_drag`: `(x, x + bề rộng)`. `drag` và `rects` cùng một hệ toạ độ, đã tính phần cuộn. Bounds của `gpui` là gốc và cỡ → đổi sang hai mép trước khi gọi.
- `rects[i]` là chỗ thứ `i` theo thứ tự lúc bắt đầu kéo, không cộng phần dịch của các tab đang trượt. `active` là chỉ số chỗ xuất phát, không đổi trong lần kéo. `current` là kết quả lần gọi trước, lần đầu bằng `active`. Tỷ lệ phủ chia cho bề rộng của chỗ; chỗ có bề rộng 0 không bao giờ được chọn. Danh sách tab chỉ đổi khi thả (chuyển `active` tới `current`); trong lúc kéo chỉ dịch hình.
- `clamp_drag` trả **mép trái** đã kẹp trong `[min, max - width]`; `min`, `max` là hai mép của dải sau khi trừ đệm chân cong. `width > max - min` → trả nguyên `left`.

`gap = tab_left - min(left, content - view)`; `0 ≤ gap ≤ 2 × inset` → `tab_left - 2 × inset - 1`; ngoài khoảng → trả `left`. Con lăn cuộn ngang với `tau_ms` 90, bấm mũi tên 300 ms, thả tab 150 ms.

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
pub struct GridData { pub columns: Rc<Vec<String>>, pub rows: Rc<Vec<Vec<Option<String>>>>, pub has_more: bool, pub loading: bool, pub edit: Option<Rc<GridEdit>> }
pub struct GridEditHooks { pub labels: GridEditLabels, pub on_set_cell: Handler<(usize, usize, Option<String>)>, pub on_set_cells: Handler<(Vec<usize>, Vec<usize>, Option<String>)>,
    pub on_toggle_delete_rows: Handler<Vec<usize>>, pub on_selection_change: Handler<Vec<usize>>, pub picker: Option<GridPicker> }
pub struct DataGrid; // Entity: new(data: GridData, labels: GridLabels, on_end_reached: Option<Handler<()>>, edit_hooks: Option<GridEditHooks>, window, cx);
// set_data(data, window, cx); fit_columns(window, cx). Sửa được khi có cả data.edit và edit_hooks; nơi dùng giữ dữ liệu, lưới chỉ báo callback
```
- Module `data_grid::{data_grid, selection, edit}` là `pub`, `mod.rs` có `#[allow(clippy::module_inception)]`. `to_tsv` ở `selection.rs`; `style`, `should_load_more` ở `data_grid.rs`. `GridEdit` chỉ có ba field trên (U9 dùng lại), callback nằm ở `GridEditHooks`.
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

### Khung component (`gc/mod.rs`)
- Thư mục con như `FC/`, tên snake_case: `buttons/`, `display/{data_grid,json_list,mongo_view}/`, `inputs/combobox/`, `layouts/window/`, `modals/header/`, `tabs/`. Một component một file, struct cùng tên với React.
- `VisualState`, `ControlSize`, `ComponentStyle`, `ButtonVariant` và chữ ký `style` của component U2: §Dữ liệu và chữ ký của U2. Component U5–U9 có `style(state: VisualState, theme: &AppTheme) -> ComponentStyle`.

### Hợp đồng thiết kế
Giá trị chép từ `frontend/src/common/theme/design.css` (dòng ở `bs-4` §Token chung) vào `gt/src/theme/tokens.rs`; ngoài `theme/` không có mã màu, cỡ chữ, bo góc viết trực tiếp.

| Mã | Quy tắc |
|---|---|
| D1 màu | Một màu nhấn duy nhất. Nền chọn, nút chính: `accent_fill` `#06c` ở cả hai theme; chữ, viền, icon nhấn: `accent` (`#06c` sáng, `#2997ff` tối). Xanh lá, đỏ, vàng chỉ cho trạng thái và nút `Green`, `Red`. `color-mix` của CSS → `mix`, `fade` (§Dữ liệu và chữ ký của U2) |
| D2 bo góc | md 0,6875 rem cho mọi khung chữ nhật; sm 0,5 rem cho ô ≤ 22 px ở medium (checkbox, nút đóng, `ActionIcon` xs/sm); pill cho nút trong modal và `SearchInput` |
| D3 chữ | xs/sm/md/lg/xl bằng px theo cỡ giao diện: small 10/12/14/17/21, medium 12/14/17/21/28, large 14/17/21/28/34; micro 10 (large 12). Chỉ độ đậm 400 và 600 |
| D4 cỡ | Khoảng cách và khung tính bằng `rem(size, value)` (gốc 14/16/18 px); chiều cao, chiều rộng khung làm tròn về px chẵn, trừ node ERD và hàng danh sách (React không làm tròn); thanh tiêu đề `round(2,75 rem về bội 2 px) + 1 px`, phóng to thì bỏ 1 px |
| D5 chiều sâu | Không đổ bóng, không gradient (`Theme.shadow = false`): dùng màu bề mặt và viền 1 px `hairline`. GPUI không làm mờ nền: chỗ React dùng `--ds-frost` thì tô cùng màu nhưng đục 100% |
| D6 trạng thái | Hover: `Quiet` nền `ink` 8% (nguy hiểm: `danger` 10%), hàng danh sách nền `fill`, hàng chọn nền `accent_fill` chữ trắng; khoá: chữ `line`. Focus bằng phím: viền ngoài 2 px `#0071e3` |
| D7 nhấn | Mọi nút co 0,95 khi nhấn, giữ nguyên chỗ: nền và viền là lớp `absolute`, khi nhấn lùi vào 2,5% mỗi phía; icon × 0,95; chữ giữ cỡ. `reduced_motion`, khoá, đang tải → không co |
| D8 thanh tiêu đề | Nền `#000` ở cả hai theme, chữ trắng, chữ phụ `#a1a1a6`, mục chọn `#333336`, hover `#1d1d1f` |
| D9 modal | Tiêu đề ở giữa, dài thì cắt ba chấm; Cancel (viền) bên trái, nút chính (tô nền) bên phải, đều pill |
| D10 chữ dài | Một dòng, cắt bằng ba chấm, tooltip hiện đủ chữ khi bị cắt |

Các phần của SKILL.md không áp dụng vì frontend khác: chữ thân 17 px, vùng bấm 44 px, mọi nút pill, khối giới thiệu sản phẩm.

Khác biệt do D5 (làm mờ nền) và D7 (chữ không co) ghi vào `REPORT.md` là điểm khác không sửa được, người dùng đã chấp nhận (Q17).

## API component
Phiên bản theo Quyết định 2. Trang GPUI Kit: `https://gpui-kit.com/component/<slug>/` (v1.2.0); import dưới `gpui_kit::component::`. Dùng đúng bảng này, không tra lại trang đã có ở đây.

### Khởi động, theme, nền tảng
| API | Dùng ở | Chữ ký, lưu ý | Tài liệu |
|---|---|---|---|
| `root` | U2, U5 | ví dụ 1. `open_window` tự bọc `Root`, cần cho dialog, thông báo, tooltip | slug `root` |
| `Theme` | U2 | ví dụ 2. Trường: `mode`, `colors: ThemeColor`, `font_family: SharedString`, `font_size`, `mono_font_size`, `radius`, `radius_lg: Pixels`, `shadow: bool` (mặc định true), `focus_ring: bool`. `Theme::change(mode, Option<&mut Window>, cx)`; đọc bằng `cx.theme()` (`ActiveTheme as _`). `Theme::change` nạp lại màu, bo góc, phông nên luôn gọi trước `Theme::update`. `ThemeColor` là `non_exhaustive`, mọi trường là `Hsla`; trường cần gán: §Dữ liệu và chữ ký của U2 | https://docs.rs/gpui-component/1.2.0/gpui_component/theme/struct.Theme.html |
| phần tử `gpui` | mọi task | `div().id(..)` có `.on_click`, `.hover(\|s\| s)`, `.active(\|s\| s)`, `.track_focus`, `.track_scroll`, `.on_drag(value, \|&T, Point<Pixels>, &mut Window, &mut App\| -> Entity<W>)`, `.on_drag_move` | https://docs.rs/gpui/0.3.0/gpui/ |
| `canvas`, `PathBuilder` | U3, U7 | `canvas(prepaint, paint)`; `PathBuilder::fill()` hoặc `::stroke(px)`, `move_to`, `line_to`, `curve_to(to, ctrl)`, `cubic_bezier_to(to, a, b)`, `close`, `build() -> Result<Path, _>` | như trên |
| `Window::request_animation_frame`, `App::foreground_journal` | U4 | `bs-1` §2 (có `file:line`); feature `profiler` | – |
| `TitleBar` | U2 | `TitleBar::new().child(..).h(px).bg(..).border_color(..)`, `WindowOptions { window_bounds, ..TitleBar::window_options() }`. Nút cửa sổ dựng sẵn rộng 34 px. Tắt nút dựng sẵn: `.window_controls(false)`. Vùng kéo và nút: `.window_control_area(WindowControlArea::{Drag, Min, Max, Close})`; `window.minimize_window()`, `zoom_window()`, `remove_window()`, `is_maximized()`, `start_window_move()` | slug `title-bar` |

```rust
// 1
use gpui_kit::TaskExt as _;
gpui_kit::application().with_assets(gpui_kit::assets::Assets).run(|cx| {
    gpui_kit::init(cx);
    gpui_kit::open_window(options, cx, |window, cx| cx.new(|cx| Screen::new(window, cx))).detach_and_log_err(cx);
});
```
```rust
// 2
Theme::change(ThemeMode::Dark, None, cx);
Theme::update(cx, |t| {
    t.shadow = false;
    t.radius = px(tokens.radius_md);
    t.font_size = px(tokens.font.sm);
});
```

### Thành phần GPUI Kit
| API (slug) | Dùng ở | Chữ ký, lưu ý |
|---|---|---|
| `icon::{Icon, IconName}` (`icon`) | U2 trở đi | `Icon::new(IconName::X)`, `Icon::empty().path("icons/x.svg")`, `.with_size(px(n))`, `.text_color(c)`; thiếu icon → `icon_assets!` |
| `tooltip::Tooltip` (`tooltip`) | U2 trở đi | `.id(..).tooltip(\|window, cx\| Tooltip::new(text).max_w(..).build(window, cx))`; trễ mặc định 500 ms, đổi bằng `.tooltip_show_delay(Duration)` |
| `scroll::{ScrollableElement, ScrollbarAxis}` (`scrollable`) | U3, U5–U9 | `.overflow_y_scrollbar()`, `.overflow_x_scrollbar()`, `.vertical_scrollbar(&handle)` |
| `v_virtual_list` (`virtual-list`) | U3, U9 | `v_virtual_list(cx.entity().clone(), "id", Rc<Vec<Size<Pixels>>>, \|view, range, window, cx\| -> Vec<_>).track_scroll(&VirtualListScrollHandle)` |
| `input::{Input, InputState, InputEvent}` (`input`) | U2, U5, U6 | ví dụ 3. State: `.placeholder`, `.default_value`, `.masked(true)`, `.validate(\|s, _\| bool)`; `Input`: `.prefix`, `.suffix`, `.mask_toggle()`, `.disabled`, `.appearance(false)` (tắt khung để tự vẽ); `set_value(v, window, cx)` |
| `input::{Textarea, TextareaState}` (`textarea`) | U6 | `TextareaState::new(window, cx).rows(n)`, `.auto_grow(min, max)`; `Textarea::new(&state).h(px)` |
| `input::{NumberInput, NumberInputEvent, StepAction}` (`number-input`) | U6 | `InputState` thêm `.step(f64).min(..).max(..)`; `NumberInput::new(&state).stepper(bool).appearance(false)`; tự kẹp biên khi rời ô |
| `input::{OtpInput, OtpState, OtpEvent}` (`otp-input`) | U6 | `OtpState::new(len, window, cx).masked(bool)`; `OtpInput::new(&state).groups(n).with_size(px)`; giữ `Subscription` trong struct |
| `color_picker::{ColorPicker, ColorPickerState, ColorPickerEvent}` (`color-picker`) | U6 | `ColorPickerState::new(window, cx).default_value(Hsla)`; `ColorPicker::new(&state).featured_colors(Vec<Hsla>)`; `Change(Option<Hsla>)` |
| `checkbox::Checkbox` (`checkbox`) | U5 | `Checkbox::new(id).label(..).checked(b).indeterminate(b).disabled(b).on_change(\|&bool, window, cx\|)` |
| `switch::Switch` (`switch`) | U5 | `Switch::new(id).checked(b).label(..).color(..).disabled(b).on_change(..)`; cỡ dựng sẵn 36x20 và 28x16 |
| `progress::Progress` (`progress`) | U5 | `Progress::new(id).value(0.0..=100.0).loading(bool).color(..).h(px)` |
| `select::{Select, SelectState, SelectEvent}` (`select`) | U5 | `SelectState::new(items, Option<IndexPath>, window, cx)`; `Select::new(&state).placeholder(..).appearance(false).menu_max_h(..)`; `SelectEvent::Confirm(Option<Value>)` |
| `combobox::{Combobox, ComboboxState, ComboboxEvent}` (`combobox`) | U6 | `ComboboxState::new(items, Vec<IndexPath>, window, cx).searchable(true)`; `Combobox::new(&state).render_trigger(\|ctx, _, cx\|).check_icon(..).footer(..)`; `Change(Vec<Value>)`, `Confirm(Vec<Value>)` |
| `WindowExt`, `dialog` (`dialog`) | U6 | `window.open_dialog(cx, \|dialog, _, _\| dialog.title(..).child(..).footer(..).w(px).close_button(b).overlay_closable(b))`, `window.close_dialog(cx)`. Closure chạy lại nhiều lần: tạo entity trước khi mở |
| `notification::{Notification, NotificationType}` (`notification`) | U6 | `window.push_notification(Notification::new().title(..).message(..).with_type(NotificationType::Success).autohide(b).timeout(Some(d)).placement(Anchor::TopCenter), cx)` |
| `table::{DataTable, TableState, TableDelegate, Column}` (`data-table`) | không dùng | U8 tự vẽ (U8 bước 4): không ghim được ô đang sửa, không chọn ô rời, không sửa ô |
| `menu::{ContextMenuExt, PopupMenuItem}` (`menu`) | U8, U9 | `.id("x").context_menu(\|menu, window, cx\| menu.item(PopupMenuItem::new("Copy").on_click(..)).separator())`; import từ `gpui_kit::component::menu` |

```rust
// 3
let input = cx.new(|cx| InputState::new(window, cx).placeholder(text));
let sub = cx.subscribe_in(&input, window, |view, state, event, window, cx| {
    if let InputEvent::Change = event { view.set_query(state.read(cx).value(), cx); }
});
Input::new(&input).prefix(Icon::new(IconName::Search)).appearance(false)
```

### Sơ đồ (U3)
| API | Chữ ký, lưu ý | Tài liệu |
|---|---|---|
| `FlowCanvas<S>` | `new(id, Entity<S>, NodeRenderer<S>, cx)`, `.with_appearance(..)`, `.with_edge_label_renderer(..)`, `.with_zoom_range(ZoomRange)`; `fit_view(padding_px, transition, window, cx)`, `fit_bounds(rect, padding_px, transition, window, cx) -> bool`, `center_on(point, zoom, transition, window, cx) -> bool`, `set_zoom(zoom, transition, window, cx)`, `viewport()`, `selection()`; phát `FlowCanvasEvent`. Nút phóng to, thu nhỏ gọi `set_zoom` | https://docs.rs/jellyflow-gpui-kit/0.21.0/jellyflow_gpui_kit/struct.FlowCanvas.html |
| `node_renderer`, `NodeRenderContext` | `node_renderer(\|&Entity<S>, &NodeRenderContext, &mut Window, &mut App\| el)`; `ctx.track_port(PortId, HandlePosition, el)`, `ctx.scale_px(f32)`, `ctx.font_px(base, min, max)`, `ctx.zoom`, `ctx.id()`, `ctx.set_corner_radius(f32)` | cùng crate |
| `edge_label_renderer` | `edge_label_renderer(\|&Entity<S>, &EdgeLabelRenderContext, &mut Window, &mut App\| el)` | cùng crate |
| `CanvasAppearance` | `.with_theme(CanvasTheme)`, `.with_background(CanvasBackground)`, `.with_minimap_style(MiniMapStyle)`, `.with_edge_width(f32)`, `.with_default_edge_labels(false)`; cỡ khung minimap: lấy `SceneSettings::default()`, gán `minimap.size` (`ViewSize`) theo `minimap_size`, đưa vào bằng `with_scene_settings(..)` hoặc `set_scene_settings(.., cx)`. Field `minimap_show_edges: bool` (mặc định `true`): `false` thì minimap không duyệt và không vẽ cạnh | cùng crate; `bs-7` ý 1 |
| `Entity<T: Render>::cached` | `entity.cached(StyleRefinement) -> ViewElement<Entity<T>>`: dùng lại hình cũ tới khi chính entity (hay view con của nó) được notify, đổi khung, đổi kiểu chữ thừa kế, hoặc `window.refresh()`. Cỡ lấy từ style truyền vào, không đo từ nội dung | `gpui-0.3.0/src/view.rs:252-258, 540-575`; `bs-7` ý 5 |
| Đổi nhãn cạnh sau khi tạo | `GraphStore::remote_transaction(\|tx\| ..)`, trong đó `tx.set_edge_label(EdgeId, Option<String>) -> Result<bool, StoreError>`; gọi trong `store.update(cx, ..)` rồi `cx.notify()`. Không ghi undo, không tính lại route | `bs-8` ý 1 |
| `canvas`, `paint_quad`, `shape_line`, `truncate_line`, `with_content_mask` | chữ ký và lưu ý ở bảng của `bs-8` ý 2; mẫu có sẵn `gt/src/gc/display/truncated_text.rs:49, 87-101` | `bs-8` ý 2 |
| Mode chuột (U13) | `FlowCanvas::set_tool_mode(ToolMode, cx)`: mode khác thì huỷ cử chỉ đang giữ và bỏ khung hit test, cùng mode thì không làm gì. `pick_detail(&self, pos: Point<Pixels>) -> Option<HitDetail>`: toạ độ cửa sổ, đọc `.part: CanvasPart` (`#[non_exhaustive]`); trả `None` từ lúc đổi mode tới khi vẽ lại, nên gọi **trước** `set_tool_mode` | `bs-9` §2; `jellyflow-gpui-kit-0.21.0/src/shared/canvas/picking.rs:19`; `jellyflow-0.21.0/src/scene/hit.rs:27` |
| Bắt chuột ở div cha (U13) | `capture_any_mouse_down(Fn(&MouseDownEvent, &mut Window, &mut App))`, `capture_any_mouse_up(Fn(&MouseUpEvent, ..))`, `on_mouse_up_out(MouseButton, Fn(&MouseUpEvent, ..))`; chạy ở pha capture, trước khi canvas nhận sự kiện (suy luận, chưa chạy) | https://docs.rs/gpui, trait `InteractiveElement`; `bs-9` §2 |
| Bo riêng góc trên của div (U14) | `Styled::rounded_t(radius)`; `overflow_hidden` của div cha chỉ cắt theo hình chữ nhật, không theo góc bo | `bs-10` §c |
| Nguồn asset (U16) | `gpui_kit::assets::icon_assets!(ExtraIcons, [ZoomIn, ZoomOut, Table2, Spline]);` sinh struct có `AssetSource`, trả `Ok(None)` với đường dẫn không khai. `AssetSource`: `load(&self, &str) -> Result<Option<Cow<'static, [u8]>>>`, `list(&self, &str) -> Result<Vec<SharedString>>`. Trait và `Result` lấy qua `gpui_kit` (suy từ `pub use ::gpui::*`, chưa biên dịch). Mẫu ghép | `gpui-kit-assets-1.2.0/examples/extra_assets.rs` |
| Đặt con trỏ (U17) | `canvas(prepaint, paint)` của `gpui`: prepaint gọi `window.insert_hitbox(bounds, HitboxBehavior::Normal) -> Hitbox`, paint gọi `window.set_cursor_style(CursorStyle, &Hitbox)`. Yêu cầu đẩy sau thắng yêu cầu đẩy trước. `FlowCanvas::cursor_style() -> CursorStyle`, `hovered_part() -> Option<CanvasPart>` | https://docs.rs/gpui/0.3.0/gpui/struct.Window.html; `bs-11` U17 mục 1, 3 |
| Lớp phủ minimap (U18) | `.with_minimap_overlay_painter(\|&S, &MiniMapPaintContext, &mut Window\| ..)`: không có `App`; vẽ dưới khung của kit, bị cắt theo panel. `ctx.canvas_rect_to_window(CanvasRect) -> Option<Bounds<Pixels>>`, `ctx.panel_rect: Bounds<Pixels>` | `bs-11` U18 mục 5 |
| Kiểu node minimap (U21) | `FlowCanvas::with_minimap_style_resolver(minimap_style_resolver(\|&Entity<S>, &MiniMapNodeTarget, &App\| -> MiniMapNodeStyle))`; chạy cho từng node ở mỗi lượt vẽ, trước lớp phủ. `MiniMapNodeTarget` có `rect: ViewRect` (đã gồm vị trí đang kéo), `selected`. `MiniMapNodeStyle` là `#[non_exhaustive]`: tạo bằng `default()` rồi gán `fill`, `border` = `Some(transparent_black())`; để `border` là `None` thì node được chọn vẫn có viền. Quad nền và viền đều trong suốt thì gpui bỏ qua | `jellyflow-gpui-kit-0.21.0/src/shared/node.rs:936-944`, `shared/canvas/mod.rs:659`, `shared/paint/minimap.rs:45-145`; `bs-14` |
| Khung node trên minimap (U21) | `jellyflow_gpui_kit::jellyflow::minimap_node_display_rect(&MiniMapNodeTarget) -> ViewRect` (tối thiểu 3×2,5 px); trong lớp phủ `ctx.view_rect_to_window(ViewRect) -> Bounds<Pixels>` | `jellyflow-0.21.0/src/scene/minimap.rs:293`; `jellyflow-gpui-kit-0.21.0/src/shared/node.rs:159` |
| `SharedString` (U22) | `new_static(&'static str)` không cấp phát; ≤ 23 byte nằm trong struct; dài hơn là `Arc<str>` | `gpui_shared_string-0.3.0/gpui_shared_string.rs` |
| Quad (U23) | `quad(bounds, corner_radii, background, border_widths, border_color, border_style) -> PaintQuad`; `PaintQuad` có các field `pub` cùng tên, chỉ `derive(Clone)` nên test so từng field; `Window::paint_quad(PaintQuad)` tự làm tròn `bounds` theo pixel. Lấy qua `gpui_kit` là suy từ `pub use ::gpui::*`, chưa biên dịch | `gpui-0.3.0/src/window.rs`; `bs-8` ý 2 |
| Vẽ card (U23) | `canvas(prepaint: FnOnce(Bounds<Pixels>, &mut Window, &mut App) -> T, paint: FnOnce(Bounds<Pixels>, T, &mut Window, &mut App))`: không tự cắt, phải đặt `.w()`, `.h()`. Cắt bằng `window.with_content_mask(Some(ContentMask { bounds }), \|window\| ..)` | `bs-8` ý 2; `bs-13` |
| Tên bảng (U23) | `window.text_system().shape_line(text, font_size, &[TextRun], None) -> ShapedLine`: không nhận `\n`, không thêm `…`, đọc `.width`. `ShapedLine::paint(origin, line_height, align, align_width, window, cx) -> Result`. Cắt chữ: `cx.text_system().line_wrapper(font, font_size).truncate_line(line, width, "…", runs, TruncateFrom::End)`; `div` chỉ gọi nó khi chữ đã shape rộng hơn chỗ | `bs-8` ý 2 |
| `EdgeRoute::SmoothStep`, cổng, `ZoomRange` | `bs-1` §2 (có `file:line`); `jellyflow_gpui_kit::jellyflow::ZoomRange::new(0.1, 2.0)` | – |
| `jellyflow_layout::layout` | ví dụ 5; `LayoutResult { bounds, .. }`, `to_view_positions(&graph) -> BTreeMap<NodeId, CanvasPoint>`. `dagre` cần feature Cargo `dagre`, `DagreOptions` cùng trường. Trái sang phải: `LayoutDirection::LeftToRight` (mặc định) | https://docs.rs/jellyflow-layout/0.21.0/jellyflow_layout/ |

```rust
// 5
let mut options = ShoalOptions::default(); // non_exhaustive
options.spacing.nodesep = 40.0;
options.spacing.ranksep = 120.0;
let request = LayoutRequest::new(LayoutAlgorithm::Shoal(options));
let result = jellyflow_layout::layout(&graph, &request)?;
```

## Task UI Rust (rust-ui)
### U1 — Crate và bộ sinh schema (R1)
- **Mục tiêu**: crate build được và một schema giả dùng chung cho bản thử lẫn ERD hiện tại.
- **File (tạo)**: `gt/Cargo.toml`, `gt/Cargo.lock`, `gt/.gitignore`, `gt/rust-toolchain.toml` (theo `tools/s3b-check/`), `gt/README.md`, `gt/COMPONENTS.md`, `gt/src/{lib,main,cli}.rs`, `gt/src/schema/{mod,generate,sql}.rs`; test trong `gt/tests/`.
- **Bước thực hiện**:
  1. Tạo crate theo Quyết định 1–2, feature `profiler` của `gpui-kit` bật sẵn (từ U19 chỉ bật qua feature `measure`). `jellyflow-layout` bật feature `dagre`. Dependency trực tiếp thêm: chỉ `serde`, `serde_json` (feature `preserve_order`), và `gpui = "=0.3.0"` khi `gpui_kit` không xuất lại `gpui`.
  2. `cli.rs`: `parse` là hàm thuần, theo §Dòng lệnh và §Dữ liệu và chữ ký của U1.
  3. `schema/mod.rs`: các kiểu theo §Dữ liệu và chữ ký của U1.
  4. `generate.rs`: `generate(tables, seed)` tất định. 1000 bảng → đúng 36.500 cột, 421–513 FK; 2000 bảng → đúng 75.000 cột, 841–1027 FK (467 mỗi 1000 bảng, ±10%). Số bảng khác: đúng số bảng và nạp được vào Postgres, không bắt buộc số cột, số FK hay các dạng đặc biệt. Không sinh tên chứa `"`. Với 1000 và 2000 bảng, mọi seed đều có FK nhiều cột, FK tự trỏ, bảng không có quan hệ, bảng 1 cột, bảng 200 cột, tên dài 63 ký tự, tên chữ Việt, Nhật, Trung, Nga, Đức.
  5. `sql.rs`: `to_sql` xuất DDL vào schema `erd_trial`: `CREATE TABLE` trước, `ALTER TABLE ADD CONSTRAINT` sau; định danh trong dấu nháy kép, dấu nháy kép trong tên được nhân đôi. Ghi file lỗi → stderr, mã thoát 1.
  6. Sau khi build, đối chiếu §API component với source crate trong cargo registry. Lập hai bảng ở `gt/COMPONENTS.md`: (a) mỗi dòng "chưa xác minh" → chữ ký thật kèm `file:line`; (b) component React → thành phần `gpui-kit` kèm `file:line` → điểm không chỉnh được → bọc hay tự vẽ theo Quyết định 9, đủ mọi component ở U2, U5–U9. Chữ ký trong bảng khác source → dùng theo source và ghi vào bảng (a). Crate không có API đó → "Báo cho planner", riêng minimap ghi vào báo cáo theo U3 bước 7.
- **Hiệu năng**: PERF-U1-01: `generate(2000, 1)` ≤ 200 ms bản release.
- **Không được làm**: sửa `rust/`, `Taskfile.yml`, `build/`, `.github/`, `go.mod`, `frontend/`.
- **Test**: rust-tester, bước 2–5; bước 1, 6 không test được: build và tài liệu.
- **Tiêu chí xong**: `cargo build --release --locked` đạt; SQL của 2000 bảng nạp được vào Postgres test; `gt/COMPONENTS.md` không còn dòng "chưa xác minh".

### U2 — Theme và component ERD cần (R1)
- **Mục tiêu**: kiểu hiển thị khai báo một chỗ, component đặt đúng chỗ trong `gc/` từ đầu.
- **File (tạo)**: `gt/src/theme/{mod,tokens}.rs`, `gc/mod.rs`, `gc/buttons/{mod,action_icon,button}.rs`, `gc/display/{mod,badge,list_row,truncated_text}.rs`, `gc/inputs/{mod,field_input}.rs`, `gc/layouts/mod.rs`, `gc/layouts/window/{mod,title_bar,window_controls}.rs`; `gt/src/lib.rs` (sửa).
- **Bước thực hiện**:
  1. `tokens.rs`: struct, hàm, giá trị đúng §Dữ liệu và chữ ký của U2, gồm `mix`, `fade`.
  2. `theme/mod.rs` xuất lại `UiMode`, `UiSize` của `cli.rs`, không khai báo lại. `rem` là nơi duy nhất đổi rem sang px, `even_px` làm tròn khung về px chẵn (D4).
  3. `AppTheme` là GPUI `Global` (`reduced_motion` không đọc từ Windows); đổi một trường thì gọi `Theme::change` **rồi** `Theme::update` (ví dụ 2 của §API component), trong `update` gán `kit_theme` và `apply_kit_colors`, rồi vẽ lại cửa sổ. Gọi ngược thứ tự thì `change` ghi đè giá trị vừa gán.
  4. Component theo §Khung component, §Dữ liệu và chữ ký của U2, D5–D8, D10. `press_scale` ở `gc/buttons/mod.rs` dùng chung cho mọi nút. `title_bar` kéo cửa sổ và chứa `window_controls` (thu nhỏ, phóng to/khôi phục, đóng). `field_input` ở task này: loại chữ có icon trước, báo thay đổi sau khi bộ gõ chốt chữ. `list_row` theo `.ds-row` (React không có file riêng).
- **Phụ thuộc**: U1.
- **Không được làm**: màu hay cỡ viết trực tiếp ngoài `theme/`.
- **Test**: rust-tester, bước 1–4 (bước 4: `style`).
- **Tiêu chí UI**: mỗi component đúng D1–D8, D10 ở 2 theme, 3 cỡ; cỡ nào cũng tính qua `rem`, `even_px` và thang chữ D3 nên không cần nhánh riêng theo cỡ.
- **Tiêu chí xong**: thay giá trị một token đổi mọi nơi dùng nó.

### U3 — Sơ đồ ERD (R1)
- **Mục tiêu**: vẽ và thao tác sơ đồ như phần canvas của ERD hiện tại.
- **File (tạo)**: `gt/src/erd/{mod,graph,layout,selection,search,table_node,edge,canvas,screen}.rs`; `gt/src/{lib,main}.rs` (sửa).
- **Dùng lại**: `bs-1` §2: `FlowCanvas::new`, `node_renderer`, `track_port`, `edge_label_renderer`, `EdgeRoute::SmoothStep`, `fit_view`, `center_on`, `fit_bounds`, `jellyflow_layout::layout`. Quy tắc đồ thị theo `ERD/utils/erdGraph.ts:32-108`.
- **Bước thực hiện**:
  Chữ ký, field và công thức của mọi hàm thuần ở bước 1–10: §Dữ liệu và chữ ký của U3.
  1. `graph.rs`: `build_graph` → một cạnh mỗi cặp cột, nhãn chỉ ở cạnh của cột đầu; cổng theo hàng cột ở hai bên.
  2. `layout.rs`: node rộng 16 rem, header 2 rem, mỗi hàng 1,5 rem theo `UiSize`; `layout_graph` hướng trái sang phải, `nodesep` 40, `ranksep` 120, bỏ FK tự trỏ khi sắp xếp.
  3. `check_layout` sau khi sắp xếp: không hai node nào chồng nhau; trong cùng nhóm bảng nối nhau, khoảng cách dọc ≥ 40 px, giữa hai tầng ≥ 120 px (sai số 1 px). `shoal` không đạt với 1000 bảng → đổi `LAYOUT_ENGINE` sang `Dagre`, ghi vào báo cáo; cả hai không đạt → dừng, "Báo cho planner".
  4. Layout chạy ở luồng nền, cửa sổ hiện trạng thái đang tải; xong thì fit toàn sơ đồ, lề 5%, zoom tối đa 1.
  5. `table_node.rs`: header trộn màu nhấn 20%, hàng cột có nhãn PK/FK, tên, kiểu, `*` khi NOT NULL, chữ dài cắt bằng dấu ba chấm; viền 1,5 px, khi chọn 3 px. Zoom < `DETAIL_MIN_ZOOM` (U20): chỉ hiện header, viền 5 px, khi chọn 14 px.
  6. `edge.rs`: đường `SmoothStep` có mũi tên, bám đúng hàng cột ở hai đầu; nhãn FK chỉ hiện ở FK đang chọn và nằm trên node.
  7. `canvas.rs`: zoom 0,1–2; kéo nền để di chuyển, lăn chuột để zoom, nút phóng to, thu nhỏ, fit; lưới 20 px (`grid`) ẩn khi zoom < 0,3, lưới 100 px (`grid_major`) luôn hiện như React; minimap cỡ `minimap_size`; kéo bảng. Minimap của ERD hiện tại kéo để di chuyển, lăn chuột để zoom (`ErdCanvas.tsx`, `pannable`, `zoomable`). Bản thử chỉ dùng cái crate có sẵn: kéo có (`jellyflow-gpui-kit-0.21.0/src/shared/canvas/viewport.rs:409`, test `canvas/tests/wave23.rs:52-91`), lăn chuột chưa xác minh. Thao tác nào crate không làm → ghi vào báo cáo là phải tự viết, không tự viết trong sprint.
  8. Chỉ dựng phần tử cho node và cạnh giao với khung nhìn.
  9. `selection.rs`: như ERD hiện tại, chỉ tô đối tượng được chọn: bảng → viền bảng; FK → các cạnh của FK và nhãn; bấm nền → bỏ chọn. Chọn từ danh sách: bảng → `focus_table`; FK → `focus_foreign_key`; chuyển trong 300 ms, `reduced_motion` → tức thì.
  10. `search.rs`, `screen.rs`: ô tìm theo tên bảng và tên FK (không phân biệt hoa thường, đúng Unicode), danh sách hai nhóm `Tables (n)`, `Foreign keys (n)` chỉ dựng dòng đang hiện, bấm một dòng → chọn và đưa vào khung nhìn theo bước 9; nút đổi sáng/tối và 3 cỡ; đổi cỡ → tính lại layout, giữ bảng đang chọn.
- **Hiệu năng**: PERF-U3-01: `build_graph` + `layout_graph` 2000 bảng ≤ 1,1 s bản release. PERF-U3-02: một lần `SearchIndex::search` trong 2000 bảng ≤ 5 ms, không tính `new`. Cả hai đo bản release, lấy lần nhanh nhất trong 5 như `gt/tests/perf_generate.rs`.
- **Phụ thuộc**: U2.
- **Không được làm**: nối database, tab, panel thuộc tính, modal Create FK, bảng ghost.
- **Test**: rust-tester, bước 1–3, 5–6 (hàm kiểu), 8–10; bước 4, 7 kiểm bằng ảnh và số đo U4, giới hạn zoom có unit test.
- **Tiêu chí UI**: màu, viền, chữ của node, cạnh, lưới (`grid`, `grid_major`), minimap, ô tìm, danh sách theo §Hợp đồng thiết kế và "Đặc tả ERD hiện tại" của `R1.md`; node và cổng dùng cùng `rem` với `layout.rs` nên không lệch hàng ở 3 cỡ.
- **Tiêu chí xong**: mở 1000 và 2000 bảng, mọi thao tác ở bước 7, 9, 10 chạy được ở hai theme và 3 cỡ.

### U4 — Đo và báo cáo (R1)
- **Mục tiêu**: đủ số liệu để chấm năm cổng của `requirement.md:39-45`.
- **File**: `gt/src/bench.rs`, `gt/scripts/measure.ps1`, `gt/scripts/measure-react.ps1`, `gt/scripts/measure-react.mjs`, `gt/scripts/README.md`, `gt/REPORT.md`, `gt/report-images/*.png` (tạo); `gt/src/{main,lib}.rs` (sửa).
- **Dùng lại**: `App::foreground_journal()` (`bs-1` §2), `test-env/mem-bench.ps1` (`-ProcessName`, cách ly `APPDATA`), không sửa script này.
- **Bước thực hiện**:
  1. `bench.rs`: `pan`, `zoom`, `drag` 600 khung hình, mỗi khung gọi `request_animation_frame`; thời điểm hiển thị lấy từ journal: `ForegroundJournalEntry::Boundary(IntervalBoundary::Presented(frame))`, `frame.presentation.present_end`. Không đếm `ForegroundEvent::Present`: đó là lần hiện lại khung cũ, không có khung vẽ mới (`gpui-0.3.0/src/profiler/journal.rs:706-723`); hàm và struct theo §Dữ liệu và chữ ký của U4. Journal không có sự kiện hiển thị → lỗi ra stderr, mã thoát 1, không ghi số suy đoán.
  2. `measure.ps1`: mỗi phép đo 3 lần, lấy trung vị; đo Private Working Set, bộ nhớ GPU của process (bộ đếm `GPU Process Memory`), thời gian tới khi thấy sơ đồ, thời gian layout; ghi CSV vào `gt/out/`. Chỉ dừng process do chính script mở, theo id.
  3. Chuẩn bị ERD hiện tại: build bản đo và cách ly theo `bs-1` §3; nạp SQL từ `--emit-sql` vào Postgres test (profile `db`, cổng 10032); chọn phông Segoe UI trong Settings của bản đo (Quyết định 10); mở ERD bằng chuột phải node schema. Có `S3Browser.exe` khác đang chạy → không tắt nó; ghi `BLOCKED`, đưa vào "Cần hỏi người dùng". Cách làm: §Làm nốt U4.
  4. Đo ERD hiện tại với 1000 và 2000 bảng: RAM cả cây process trước và sau khi mở ERD, tách process WebView2 và process Go; khung hình `pan`, `zoom`, `drag` qua CDP bằng `requestAnimationFrame`, cùng 600 khung, zoom 0,1 và 1, cửa sổ phóng to trên cùng màn hình và DPI với bản thử. Mỗi phép đo 3 lần, lấy trung vị.
  5. Đo bản thử cùng dữ liệu, cửa sổ, zoom 0,1 và 1; thêm cỡ exe release, thời gian build sạch (`CARGO_TARGET_DIR` mới ở thư mục tạm).
  6. Ảnh cặp đôi cùng dữ liệu, cùng DPI, cả hai cửa sổ phóng to trên cùng màn hình: sáng/tối × 3 cỡ ở zoom 1; thêm zoom 0,1, 0,3, 2 ở cỡ medium, theme sáng. Vị trí bảng khác do layout → đưa cùng một bảng vào giữa ở cả hai ảnh. So từng cặp theo D1–D6, D8, D10; điểm khác sửa được bằng token hay kích thước → sửa rồi chụp lại.
  7. `REPORT.md` (tiếng Việt), theo thứ tự: tóm tắt năm cổng (`ĐẠT`, `KHÔNG ĐẠT`, `chờ người dùng`, theo Quyết định 5–7); máy và cách đo; bảng số đo; ảnh cặp đôi và mọi điểm khác (sửa được hay không); component đã có và còn thiếu so với ERD; ma trận chức năng đủ mục của `requirement.md:37` (có sẵn, phải tự viết, không làm được; kèm trang tài liệu hoặc `file:line` của crate); phần chưa vẽ, mỗi phần một dòng: làm giống hoàn toàn được hay không, vướng điểm nào, phải tự viết gì (`requirement.md:36`); quy ước dự án phải đổi (Playwright, i18n, theme); rủi ro bảo trì; ước lượng khối lượng nếu chuyển thật. Cổng 4 chấm theo tài liệu và source của crate, không cần dựng phần chưa vẽ: `ĐẠT` khi mọi dòng của ma trận có dẫn chứng và không dòng nào "không làm được", kèm câu "chấm theo tài liệu và source, chưa dựng phần chưa vẽ". Dòng thiếu dẫn chứng → cổng 4 chưa được ghi `ĐẠT`.
  8. Rủi ro bảo trì nêu ít nhất: `jellyflow` có từ 2026-05-30, một người bảo trì; `gpui-kit` thiếu bản dịch vi, de, ru, zh-TW; phiên bản crate con lệch; các spec E2E đang mở ERD.
  9. Mục "Người dùng kiểm tay": từng bước gõ tiếng Việt, tiếng Nhật trong ô tìm kiếm, hiện chữ 5 ngôn ngữ, DPI 100/125/150%, kéo giữa hai màn hình; mỗi bước có ô kết quả để trống.
- **Phụ thuộc**: U3.
- **Không được làm**: sửa app, ERD; chấm ĐẠT cho mục chưa đo; đưa đường dẫn máy cá nhân vào báo cáo hay ảnh.
- **Test**: rust-tester, bước 1; bước 2–9 kiểm bằng CSV, ảnh, báo cáo.
- **Tiêu chí xong**: mọi mục của `requirement.md:28-38` có số liệu, ảnh hoặc `chờ người dùng` (chỉ mục ở bước 9 và Quyết định 7).

#### Làm nốt U4
Làm theo thứ tự; xong phần nào ghi CSV, ảnh, `REPORT.md` ngay phần đó. Hết lượt thì phần còn lại ghi "chưa chấm" trong báo cáo và nêu trong log; U4 chưa xong thì chưa tới cổng dừng.
1. **Sửa nhỏ**: `main.rs` thêm `window_min_size: Some(size(px(1024.0), px(640.0)))` (hiện chưa có; số đo đã có vẫn dùng được); tooltip "Clear" cho nút xoá ô tìm. `REPORT.md` cổng 4: bổ sung dẫn chứng cho các dòng Bảng ghost, Panel thuộc tính, Chọn cột để tạo FK, Cỡ small/medium/large, 7 ngôn ngữ, và phần chưa vẽ theo bước 7.
2. **Mở ERD hiện tại** (bước 3), `measure-react.ps1`:
   - Build: `go tool wails3 task windows:build EXTRA_TAGS=devtools OUT_DIR=build/bin/bench`.
   - Mở với `APPDATA` riêng và `S3B_BENCH_CDP_PORT`, kiểm `--user-data-dir` nằm trong thư mục tạm, đóng và dọn theo mẫu `Start-App`, `Stop-App` của `test-env/mem-bench.ps1:562-660`. RAM theo mẫu `Get-Kind`, `Get-Tree`, `Get-Snapshot` (`:314-357`). Chép phần cần, không dot-source.
   - Hai database riêng cho 1000 và 2000 bảng, cùng seed 1, trong service Postgres của `test-env/docker-compose.yml:266-287`; bật service bằng `s3b-check env up --profile db`. Thông tin đăng nhập đọc từ compose lúc chạy, không in ra log, CSV hay báo cáo.
3. **Điều khiển và đo** (bước 4), `measure-react.mjs`: `chromium.connectOverCDP`, nạp `playwright` bằng `createRequire` trỏ tới `docs/package.json`; tạo hồ sơ theo mẫu `connectSqlite` (`docs/scripts/mem-ui.mjs:387`); ERD là trang CDP thứ hai, URL có `?window=erd`.
   - Chuyển động đúng như `gt/scripts/README.md` của bản thử. Mỗi khung phát một bước trong callback `requestAnimationFrame` và ghi `performance.now()` ở đó, không dùng tham số `timestamp` (đã làm tròn theo nhịp màn hình). Thu 601 mốc, tính như `summarize`.
   - Sau mỗi kịch bản, so transform của `.react-flow__viewport` (`pan`, `zoom`) hoặc của node (`drag`) giữa chừng với lúc đầu; không đổi → phép đo hỏng, không ghi số.
   - Phát bước bằng sự kiện chuột tổng hợp trong trang (`view: window`); transform không đổi thì chuyển sang `Input.dispatchMouseEvent` của CDP.
   - Báo cáo nêu khác biệt cách đo: bản thử lấy lúc hiển thị xong, `drag` dời bằng lệnh của store; ERD hiện tại lấy lúc chạy callback, dời bằng sự kiện chuột. Cổng 1 chấm bằng trung vị thô, không cộng dung sai.
   - 2000 bảng trước (quyết định cổng 1, 2), rồi 1000 bảng.
4. **Ảnh** (bước 6): chụp ERD hiện tại bằng `page.screenshot` ngay trong phiên đo, sau khi đo xong. Thứ tự: zoom 1 × 2 theme × 3 cỡ, rồi zoom 0,1, 0,3, 2.
5. **Minimap** (U3 bước 7): thử một lần kéo, một lần lăn chuột. Không đưa được cửa sổ lên trước → kéo ghi theo source crate; cả hai thao tác thêm vào "Người dùng kiểm tay". Không thử thêm cách khác.
6. **Chấm** năm cổng theo bước 7, cập nhật `REPORT.md`.

### U11 — Tìm và sửa nguyên nhân zoom chậm (R1, Q18)
Chạy sau U4, trước U5.
- **Mục tiêu**: bước 1–5: cổng 1 đạt ở 2000 bảng; bước 6–8: mượt hơn React theo Quyết định 13. Số U4 ở zoom 1 (trung bình / chậm nhất, ms): zoom 31,5 / 54,1; pan 19,0 / 42,8; kéo 17,6 / 34,8. React: 16,7 / 19,7; 16,7 / 21,1; 16,7 / 20,6.
- **File (sửa)**: `gt/src/erd/table_node.rs`, `gt/src/erd/screen.rs`, `gt/REPORT.md`, `gt/report-images/*.png` (chỉ ảnh thay đổi). `gt/src/erd/screen/measure.rs` sửa tạm ở bước 1 rồi trả về như cũ, sửa thật ở bước 6a. Bước 6 thêm: `gt/src/{cli.rs,main.rs}`, `gt/src/erd/mod.rs`, `gt/scripts/{measure-react.mjs,measure-react.ps1,README.md}`. **File (tạo)**: `gt/src/erd/{positions.rs,trace.rs}`, `gt/scripts/measure-smooth.ps1`. Bước 8 sửa `gt/src/erd/{canvas.rs,mod.rs,screen.rs}`, tạo `gt/src/erd/chrome.rs`; vòng 2 (chỉ khi được mở) sửa `gt/src/erd/{edge.rs,mod.rs,screen.rs}`, tạo `gt/src/erd/card.rs`.
- **Hiện trạng**: `screen.rs:277-311` dựng hàng cho **mọi** cột của bảng, kể cả hàng ngoài khung nhìn (bảng dài tới 200 cột). Cỡ chữ là `font * zoom` (`:268, 286, 291`), mà khoá cache layout chữ của `gpui` có `font_size` (`gpui-0.3.0/src/text_system/line_layout.rs:996-998`), nên khi zoom mỗi khung phải tính lại chữ. Đây là **giả thuyết**, bước 1 phải chứng minh bằng số.
- **Bước thực hiện**:
  1. **Tìm nguyên nhân** (rust-ui, trước khi sửa). Trong `measured_frame`, tạm in ra stderr trung bình 600 khung của: `frame.frame.phases.{request_layout, prepaint, paint}`, `draw_end - draw_start`, `present_end - present_start`; trong `node_renderer`, tạm đếm số hàng dựng mỗi khung và số hàng trong khung nhìn. Chạy 2000 bảng, zoom 1, đủ `pan`, `zoom`, `drag`. Ghi bảng số vào log và `REPORT.md` §3, rồi bỏ code tạm.
     - Số hàng dựng lớn hơn số hàng thấy từ 2 lần **và** thời gian vẽ (`draw`) của `zoom` lớn hơn 16,7 ms → giả thuyết đúng, làm bước 2.
     - Khác vậy → dừng, "Báo cho planner" kèm bảng số; không sửa theo phỏng đoán.
  2. **Chỉ dựng hàng thấy được**. `table_node.rs`: `visible_rows` theo §Dữ liệu và chữ ký của U11. `node_renderer`: `node_top` = `ctx.item.screen_top_left.y`, `view_height` = chiều cao `window.viewport_size()` (cả cửa sổ, luôn ≥ vùng sơ đồ nên không cắt nhầm). Sau header là một `div` trống cao `start * 1,5 rem * zoom`, rồi các hàng của khoảng đó; `column_view` chỉ gọi cho hàng được dựng. Khung ngoài giữ `extent` nên cỡ node, viền, cổng nối không đổi.
  3. **Đo lại** theo "Cách đo lại". Cổng 1 đạt → bỏ bước 4, sang bước 5.
  4. **Làm tròn cỡ chữ**, chỉ khi bước 3 chưa đạt. rust-ui trả log ghi "cần test U11 b4"; `rust-tester` viết case b4 (fail) rồi rust-ui làm: ba chỗ `text_size` trong `node_renderer` dùng `px(quantize_font(font * zoom))`. Chiều cao hàng, lề, cỡ node giữ nguyên. Đo lại một lần. Vẫn chưa đạt → không thử cách khác, làm bước 5 với `KHÔNG ĐẠT`.
  5. **`REPORT.md`**: §3 thay số bản thử bằng số mới, giữ số U4 của zoom 1 thành bảng "trước khi sửa", thay "Chưa tìm nguyên nhân" bằng nguyên nhân và bảng số bước 1; §1 chấm lại cổng 1, 2 theo số mới, cổng 5 theo Quyết định 7; §4 ghi D5, D7 "người dùng đã chấp nhận", thêm dòng cỡ chữ làm tròn 0,25 px nếu đã làm bước 4. Sửa câu "Zoom 0,1 ngang nhau" thành số thật: U4 đo kéo bảng chậm nhất 26,0 ms, React 19,9.

  6. **Đo hai bên như nhau** (Q25–Q27, dữ kiện ở `bs-6`). Làm lần lượt 6a → 6d.

     **6a. Bản thử nhận vị trí và ghi từng khung** (rust-tester viết test, rust-ui code), theo §Dữ liệu và chữ ký của U11:
     - `cli.rs`: hai cờ `--positions`, `--frames`.
     - `erd/positions.rs` (tạo): `parse_positions`. `main.rs` đọc file, gọi hàm này sau khi có schema, đưa kết quả vào tham số mới của `Screen::new` (`Screen::new` gọi `relayout` ngay nên không đặt sau được); `Err` → một dòng ra stderr, mã thoát 1.
     - `erd/screen.rs`, có vị trí: `relayout` dùng `rects` đã đọc, không gọi `layout_graph`; khung sơ đồ rộng cao cố định đúng `view` (`flex_none`), nằm sát sidebar, phần thừa bên phải và dưới để trống. `view` lớn hơn chỗ còn lại → `Err` như trên. Không có vị trí: giữ nguyên như hiện nay.
     - `erd/screen/measure.rs`, có vị trí: `start_motion` đưa bảng `center` vào giữa thay cho bảng gần tâm nhất, `drag` cũng kéo bảng đó. Có `--frames`: gom từng khung từ journal đang dùng, ghi file cùng lúc với JSON bench. `erd/trace.rs` (tạo): `frame_trace`.
     - Đổi mốc thời gian sang epoch bằng một cặp `Instant::now()`, `SystemTime::now()` lấy liền nhau khi bắt đầu chuyển động.

     **6b. Script React** (`measure-react.mjs`, `measure-react.ps1`):
     - Bước mới `positions`, chạy sau `open`, trước mọi bench: từ phần tử `.react-flow`, lấy khoá `__reactFiber$`, đi theo `.return` tới fiber có `memoizedProps.nodes` là mảng. Số phần tử khác số bảng, hay không thấy fiber → cách dự phòng: lia ở zoom 0,1, gom `.react-flow__node[data-id]` và `translate(x,y)`. Vẫn không đủ → dừng, "Báo cho planner".
     - Ghi `gt/out/positions-<N>.json` theo §Dữ liệu và chữ ký của U11; tên bảng là `decodeURIComponent(id.split('/')[1])`; `view` là cỡ của `.react-flow`; `center` là bảng có tâm gần tâm khung bao nhất, bằng nhau thì lấy bảng đứng trước. Stdout chỉ in số bảng, `view`, `center`.
     - `drive` nhận `center`: đưa bảng đó vào khung nhìn bằng ô tìm và click như `shots()`, tìm node theo `data-id`, đặt vào giữa. Bench trả thêm `beginMs`, `endMs` (`performance.timeOrigin + performance.now()` ở mốc đầu và cuối), `view`, `center`.
     - Tự kiểm: mở app hai lần, lấy vị trí hai lần. Hai file khác nhau → vị trí phải lấy lại trong mỗi phiên React, và bản thử dùng file của đúng phiên đó; ghi vào `scripts/README.md`. Bản thử báo lệch chiều cao → database `erd<N>` cũ: xoá đúng database `erd<N>` đó, tạo lại, lấy lại.

     **6c. `gt/scripts/measure-smooth.ps1`** (tạo), tham số `-PresentMon` (mặc định `gt/out/tools/PresentMon.exe`), `-Runs` (mặc định 5), `-Zooms`, `-Scenarios`, `-Tables` (mặc định 2000), `-TrialOnly`, `-Analyze <thư mục>`:
     - Trước khi đo: không có PresentMon → `BLOCKED`, "Cần hỏi người dùng": tải bản console từ trang Releases của `GameTechDev/PresentMon`, đặt vào đường dẫn trên. Bị từ chối quyền → `BLOCKED`: chạy lại từ terminal quyền admin, hay thêm tài khoản vào nhóm "Performance Log Users" rồi đăng nhập lại. Có `S3Browser.exe`, `S3Browser-dev.exe` hay `erd-gpui-trial.exe` không do script mở → `BLOCKED`, không tự tắt.
     - Mỗi lần chạy: mở PresentMon với `--session_name erd-smooth --stop_existing_session --qpc_time_ms --no_console_stats --timed 40 --terminate_after_timed --output_file <csv>`, chờ 2 giây, chạy bench, chờ PresentMon tự thoát. Bench xong sau khi PresentMon đã dừng → lần đó không hợp lệ. Trong từng lần: bản thử (`--positions --frames`) rồi React, cùng ô.
     - Đổi `CPUStartQPCTimeInMs` (tên cột của PresentMon 2.6.1 khi có `--qpc_time_ms`) sang epoch bằng một cặp `Stopwatch.GetTimestamp()`, `DateTime.UtcNow` lấy ngay trước bench. Thiếu cột `CPUStartQPCTimeInMs`, `MsBetweenDisplayChange`, `ProcessID`, `SwapChainAddress` → dừng, in tên cột thiếu.
     - Phân tích, cùng luật hai bên: chỉ lấy dòng của process (bản thử: PID đã mở; React: cây process của app theo `Get-Tree`), của `SwapChainAddress` nhiều dòng nhất trong `[beginMs, endMs]`; bỏ dòng không hiển thị (`NA`), bỏ dòng đầu; khoảng cách khung = `MsBetweenDisplayChange`.
     - Lần đo hợp lệ khi: `view` hai bên lệch ≤ 1 px, cùng `center`, cùng zoom, `visibleTables` lệch ≤ max(1; 2%). Không hợp lệ → dừng, "Báo cho planner" kèm hai bộ số.
     - Giữ CSV, trace, JSON của mọi lần ở `gt/out/smooth/`; `-Analyze` tính lại toàn bộ bảng từ đó mà không mở gì.
     - **Sửa script theo 60 Hz (Q29), làm trước 8b** (rust-ui). Trong `measure-smooth.ps1`:
       1. `$frameMs = 1000.0 / 60`, comment: nhịp màn hình 60 Hz. `Measure-Run` đã dùng `$frameMs`, giữ nguyên.
       2. `Show-Summary`: `drawMaxMs -gt 8.3` thành `-gt 16.7`.
       3. Kiểm `CurrentRefreshRate`: 119, 121 thành 59, 61; hai thông báo "120 Hz" thành "60 Hz".
       4. Luật lọc, `Assert-Comparable`, so khung lỡ, so trung bình, luật `NA` giữ nguyên.
     - `gt/scripts/README.md` §So độ mượt: màn hình phải ở 60 Hz (cả dòng `BLOCKED`); khung lỡ: > 25 ms tính `round(khoảng / 16,67) - 1`.
     - Kiểm bản sửa, trước khi đo: thư mục mới `gt/out/selftest-60/` gồm một cặp viết tay (`trial-z1-pan-1`, `react-z1-pan-1`, mỗi bên `.csv` và `.run.json`, đủ cột script đòi, cùng `view`, `center`, zoom, `visibleTables`), rồi `-Analyze` thư mục đó. Khoảng cách sau dòng đầu bị bỏ:
       - React 16,7; 24,9; 33,3; 50,0; `NA`; 16,7 → đúng 3 khung lỡ, chậm nhất 50,0.
       - Bản thử toàn 16,7 → 0 khung lỡ; `drawMaxMs` 16,7 → `ĐẠT`; sửa thành 16,8 → `KHÔNG ĐẠT: drawMs`.
       - `grep -nE '1000\.0 / 120|119|121|120 Hz|8[.,]3|12[.,]5'` trên hai file vừa sửa → rỗng.
     - `-Analyze` ghi đè `runs.csv`, `summary.csv` của thư mục được phân tích: không chạy trên dữ liệu gốc của các lần đo ở 120 Hz, chỉ trên bản chép.
     - **Sửa script lần hai (lần đo bị che, giữ màn hình sáng): đã xong, log 39, giữ nguyên.** Trong `measure-smooth.ps1`:
       1. `Get-Intervals` trả thêm tỉ lệ `NA`: số dòng `NA` chia tổng số dòng, tính trên mọi dòng của swap chain được chọn trong khoảng đo, trước khi lọc `NA`. `Measure-Run` thêm hai trường `naPct` (phần trăm, làm tròn 0,1) và `valid` (`naPct` ≤ 50). `runs.csv` và bảng in ra có hai cột này. Lần có toàn `NA` (không còn khoảng nào) → `valid` sai, `missed`, `avgMs`, `maxMs` để trống, không `throw`.
       2. **Luật**: `naPct` > 50 → lần đo không hợp lệ, cùng ngưỡng cho hai bên. `naPct` ≤ 50 thì luôn tính, kể cả khi bản thử cao hơn React: đó là khung bị bỏ thật. Khoảng cách, khung lỡ, trung bình tính như cũ.
       3. `Show-Summary`: ô có lần không hợp lệ ở một bên → in tên từng lần đó (`side`, `zoom`, `scenario`, `run`, `naPct`), `verdict` của ô là `KHÔNG CHẤM: có lần không hợp lệ`. Các ô khác chấm bình thường.
       4. Vòng đo chính: xong một cặp (với `-TrialOnly`: một lần bản thử), một bên không hợp lệ → chuyển mọi file của cặp vào thư mục con `invalid/` của lần đo, đo lại cả cặp đúng một lần với cùng tên. Vẫn không hợp lệ → `Stop-App` nếu script đã mở app, rồi `Stop-Blocked` với lý do: cửa sổ đo bị che hay màn hình tắt. `Show-Summary` không đọc `invalid/`.
       5. Giữ màn hình sáng: `Add-Type` khai `SetThreadExecutionState` của `kernel32.dll` (`uint` → `uint`). Ngay trước vòng đo gọi với `0x80000003` (`ES_CONTINUOUS`, `ES_SYSTEM_REQUIRED`, `ES_DISPLAY_REQUIRED`); trả về 0 → `Write-Warning` rồi chạy tiếp. Bọc vòng đo trong `try/finally`, `finally` gọi với `0x80000000`. Không đổi cài đặt nguồn điện. Hàm này không chặn trình bảo vệ màn hình hay khoá máy do người dùng; luật 2 bắt các trường hợp đó.
       6. `scripts/README.md` §So độ mượt: thêm luật 2, thư mục `invalid/`, việc giữ màn hình sáng, và lý do `BLOCKED` mới.
     - Điểm 4 và 5 của bản sửa lần hai chưa chạy thật: kiểm ở lần 8b đầu tiên, không mở phiên đo riêng. Log 8b ghi có cảnh báo "Không giữ được màn hình sáng" hay có thư mục `invalid/` không.

     **6d. Đo và chấm**:
     - Cùng buổi, máy, màn hình 60 Hz (người dùng đặt, agent không tự đổi), DPI, cắm điện, cửa sổ phóng to không bị che, bản release mới nhất của hai bên. 5 lần mỗi ô × sáu ô, khoảng 45 phút không ai dùng máy.
     - Log ghi tần số màn hình, `PresentMode` và số dòng `NA` của mỗi bên ở từng ô.
     - Khung lỡ nhịp: tổng 5 lần. Trung bình, chậm nhất: trung vị 5 lần. `drawMs` dài nhất: lớn nhất của cả 5 lần. Chỉ loại lần có `NA` > 50% (6c, sửa script lần hai, luật 2), script tự đo lại cặp đó. Không bỏ lần nào khác; một lần khác hẳn → ghi rõ, đo lại đủ 5 lần của cả hai bên ở ô đó và giữ cả hai bộ số.
     - Kết quả lượt đầu (log 37, trước vòng 1, đo và chấm ở 120 Hz): 6/6 ô `KHÔNG ĐẠT`. Không dùng để chấm theo Q29; bảng ở `REPORT.md` §3 giữ tới khi 8c thay.
     - Bảng "Mượt hơn React" ở `REPORT.md` §3: sáu ô, hai bên, khung lỡ, chậm nhất, trung bình, `drawMs` dài nhất của bản thử, số bảng trong khung nhìn; chấm theo ngưỡng ở Quyết định 13. Ghi tên máy đo (CPU, GPU, độ phân giải), tần số 60 Hz, và một câu: lần đo ở 120 Hz trước vòng 1 không đạt 6/6 ô, sau đó người dùng chọn mức 60 Hz (Q29). Hai bảng số của lần đo 120 Hz bỏ khỏi §3. Số cổng 1 của bước 5 giữ nguyên; ghi rõ hai bảng khác cách đo (và khác máy, nếu đúng vậy) nên không so số với nhau.
  7. **Tìm nguyên nhân khung chậm còn lại**. Phần xem từng khung đã xong từ dữ liệu 6d (planner tính trên CSV và trace, log 38), không đo lại, không chạy 1000 bảng. Bước này đã xong; mọi số trong nó đo ở 120 Hz, trước vòng 1. `drawMs` mỗi khung, gộp 5 lần:

     | Ô | Trung vị | p95 | Dài nhất |
     |---|---|---|---|
     | 0,1 pan / zoom / drag | 10,3 / 9,4 / 10,0 | 12,6 / 12,3 / 11,8 | 20,4 / 18,5 / 15,9 |
     | 1 pan / zoom / drag | 7,4 / 7,7 / 6,7 | 9,3 / 10,8 / 8,7 | 14,1 / 16,1 / 13,0 |

     - Nguyên nhân chính là CPU trong `draw`: mọi khung `gapMs` > 12,5 ở zoom 0,1 và gần như mọi khung ở zoom 1 có `drawMs` > 8,3. Zoom 0,1 là chi phí đều ở mọi khung. Zoom 1 sát ngưỡng, có thêm khung dài; khung dài dồn nhiều ở 50 khung đầu.
     - `PresentMode` và `NA`: không sửa. GPU chỉ khoảng 2,5 ms mỗi khung, present 0,1–0,4 ms; hai bên cùng `SyncInterval` 0, không tearing; swap chain do crate `gpui` tạo (cấm đổi crate). Khung bị bỏ (`NA`) chiếm khoảng 41–46% khung lỡ ở zoom 1, dưới 7% ở zoom 0,1. Chưa chứng minh `NA` là do `draw` dài. Chỉ xét lại khi mọi `drawMs` ≤ 16,7 mà ô vẫn thua khung lỡ.
     - **Việc của rust-ui: tách `draw` theo từng phần**, bằng code tạm, không PresentMon, không React, không Docker:
       1. `measure.rs`: cạnh `--frames`, ghi thêm cho từng khung `request_layout`, `prepaint`, `paint` (lấy từ `frame.frame.phases` như bước 1) và số node, số hàng `node_renderer` dựng trong khung đó.
       2. Biến môi trường tạm `ERD_OFF` tắt đúng một phần (`screen.rs`), rỗng là chạy như thật:
          - `edges`: `canvas_graph` không thêm cạnh (nhãn cạnh mất theo).
          - `minimap`: `scene.minimap.placement = MiniMapPlacement::Hidden` (`JF/profile.rs:508`, `JF/scene/frame.rs:960`).
          - `grid`: `grid_painter` trả về ngay.
          - `node`: `node_renderer` trả một `div` trống đúng `extent * zoom`, không chữ, không hàng, không viền.
          - `chrome`: `Screen::render` bỏ `TitleBar`, toolbar, nút zoom; sidebar thay bằng `div` trống cùng bề rộng. Khung sơ đồ giữ đúng cỡ `view`.
          - `all`: cả năm phần trên, là chi phí sàn của crate.
       3. Chạy thẳng exe release: `--tables 2000 --zoom <z> --bench <kịch bản> --out <json> --positions out/smooth/20261229-222128/positions-2000-1.json --frames <json>`, mỗi tổ hợp một lần. Lượt chạy: không tắt gì, đủ sáu ô; từng giá trị `ERD_OFF` với `pan`, `zoom` ở hai mức zoom (24 lần); không tắt gì, sáu ô lần nữa để biết độ dao động. Tổng 36 lần, ước tính dưới 10 phút. Báo người dùng trước: không che cửa sổ, không dùng máy. Kết quả ở `out/split/`.
       4. Ghi vào log: bảng `draw`, `request_layout`, `prepaint`, `paint` (trung vị, p95, dài nhất; tách 50 khung đầu và 550 khung sau) của mọi lần; số node, số hàng; phần nào tắt đi thì `draw` trung vị giảm bao nhiêu ms ở mỗi ô. Lệch giữa hai lượt không tắt gì lớn hơn mức giảm của một phần → ghi phần đó "không phân biệt được".
       5. Bỏ hết code tạm: `git diff gt/src` rỗng. Build lại release, chạy test của crate.
       6. "Báo cho planner" kèm bảng. Không sửa theo phỏng đoán, không đo hai bên.
  8. **Sửa rồi đo lại**: planner viết cách sửa từ số đo, `rust-tester` viết test trước, rust-ui sửa. Vòng 1, 8a và sửa script theo 60 Hz (6c) đã xong. **8b → 8c chạy khi U10 đã xong**, trước ship (§Thứ tự chạy mục 6); không đạt mới có vòng sau.

     **Vòng 1** (đã xong, log 44; số ở log 39, 41; dữ kiện crate ở `bs-7`). Hai điểm này không bỏ gì mà React có.
       1. **Minimap không vẽ cạnh**. Chuyển `appearance` sang `canvas.rs`, thêm `appearance.minimap_show_edges = false`, mọi dòng khác giữ nguyên. Minimap của React chỉ có node (`gt/report-images/react-light-medium-zoom-0.1.png`). Node, khung nhìn, bấm và kéo trên minimap giữ nguyên.
       2. **Toolbar và thanh bên không dựng lại khi pan, zoom, kéo**. Chuyển thân `toolbar`, `sidebar`, `list_row`, `set_rows` của `Screen` thành hai view ở `chrome.rs`, theo §Dữ liệu và chữ ký của U11:
          - `Screen::render` đặt `self.toolbar.clone().cached(..)` với style rộng 100%, cao `px(toolbar_height(size))`, `flex_none`; `self.sidebar.clone().cached(..)` với style rộng `relative(SIDEBAR_WIDTH)`, cao 100%, `flex_none`. Phần tử gốc của mỗi view dùng `size_full()`, bỏ `w`, `h_full`, `flex_none` cũ.
          - Nút và hàng gọi `Screen` bằng closure thường giữ `WeakEntity<Screen>` (`screen.update(cx, ..)`), **không** dùng `cx.listener` của `Toolbar` hay `Sidebar`: `Screen::select`, `set_theme` cập nhật lại `Sidebar`, nên gọi khi `Sidebar` đang được cập nhật sẽ panic.
          - `Screen::select`, ngay sau `self.selection.set(..)`: `self.sidebar.update(cx, |_, cx| cx.notify())`. Nhờ vậy chọn trên canvas cũng đổi hàng đang chọn.
          - `Screen::set_theme`: khi đổi cỡ gọi `set_rows` của `Sidebar` thay cho của `Screen`; giữ `window.refresh()` ở cuối, dòng này làm cả hai view vẽ lại theo theme và cỡ mới.
          - `on_committed_change` của ô tìm đăng ký trong `Sidebar`.
          - `TitleBar`, nút zoom, `measure.rs` giữ nguyên.
       3. **Kiểm cache chạy thật**: bằng code tạm, đếm số lần `Toolbar::render` và `Sidebar::render` trong 600 khung của `pan` zoom 1. Mỗi view ≤ 5 lần → đạt, ghi số vào log rồi bỏ code đếm. Nhiều hơn → "Báo cho planner" kèm số, vẫn làm 8a.
       4. **Kiểm tay** trên bản release, ghi từng dòng vào log: bấm node → hàng của bảng đó sáng ở thanh bên; bấm hàng bảng, hàng FK → canvas đưa tới đúng chỗ, hàng sáng; gõ và xoá ô tìm → danh sách đổi ngay; cuộn danh sách, rê chuột lên hàng và nút → có phản hồi; đổi theme, đổi đủ ba cỡ → toolbar và thanh bên đổi ngay, không bị cắt; đổi cỡ cửa sổ → thanh bên cao và rộng theo; bấm và kéo minimap → canvas đi theo. Một dòng sai → sửa trước khi đo.
       5. Chụp `medium` sáng, zoom 1: so với `gt/report-images/light-medium.png`, chỉ minimap khác.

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

     Mỗi vòng đo từ nhẹ tới nặng, không nhảy bậc:
     - **8a. Kiểm nhanh** sau mỗi bản sửa: chạy thẳng exe như bước 7 điểm 3, nhưng `--positions` là `positions-2000-1.json` của phiên 8b gần nhất; không tắt gì, sáu ô, mỗi ô 3 lần (dưới 5 phút, ước tính). Báo người dùng trước như bước 7. Ô qua khi `drawMs` dài nhất của cả 3 lần ≤ 16,7. Log ghi trung vị, p95, dài nhất, số khung > 16,7 của từng ô, cạnh số trước khi sửa trên cùng máy.
       Bản sau vòng 1 đã qua cả sáu ô (log 44: dài nhất 5,6–12,6 ms), không đo lại 8a: 8b đo lại `drawMs` trên máy đang dùng.
       Có ô chưa qua → không đo hai bên, làm **8a-tách** trong cùng lượt: thêm lại tạm `ERD_OFF`, chạy từng giá trị ở mỗi ô chưa qua, mỗi giá trị 2 lần (tối đa 66 lần, dưới 19 phút, ước tính theo 42 lần dưới 12 phút của vòng 1), không tắt gì thì lấy số 8a. Các giá trị của vòng 2 là những phương án **đổi hình** để người dùng chọn, cộng hai mốc:
       - `node` (card trống), `minimap` (`Hidden`): mốc xem phần nào còn đắt.
       - `header-text`: không vẽ chữ tên bảng khi zoom < 0,3. Ở ô zoom 1 bỏ qua giá trị này và các tổ hợp của nó.
       - `arrows`: `target_marker` là `EdgeMarkerKind::None`.
       - `lod`: `EdgeLodPolicy::adaptive()` (`bs-7`, dòng `EdgeLodPolicy`). Ở zoom 1 bỏ qua: không đổi gì.
       - `header-text+lod`, `header-text+minimap`, `header-text+lod+minimap`.
       Chụp một ảnh zoom 0,1 cho `header-text`, `arrows`, `lod` vào `gt/out/card/options/` để đưa người dùng xem. Bỏ hết code tạm, rồi "Báo cho planner" kèm hai bảng và đường dẫn ảnh. Không tự sửa thêm, không tự chọn phương án đổi hình.
     - **Người dùng chuẩn bị trước 8b, 8c** (orchestrator nhờ, xong mới giao phép đo; agent không tự làm): tài khoản Windows đang dùng thuộc nhóm "Performance Log Users", đã đăng xuất rồi đăng nhập lại; màn hình 60 Hz cố định (Settings > System > Display > Advanced display, không chọn "Dynamic"); cắm điện; đóng S3Browser và S3Browser-dev; không dùng máy, không che cửa sổ trong lúc đo.
     - **8b. Đo hai bên, thu hẹp**: chỉ khi 8a có cả sáu ô qua.
       1. Build lại release cả hai bên từ code hiện tại, dù exe đã có: ở `gt/`, `cargo build --release --locked --features measure --target x86_64-pc-windows-msvc` (bản thường từ chối `--bench`, U19); `go tool wails3 task windows:build EXTRA_TAGS=devtools OUT_DIR=build/bin/bench`. Hai exe có giờ sửa mới hơn commit cuối của branch.
       2. Ở `gt/`: `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/measure-smooth.ps1 -Runs 1 -PresentMon <đường dẫn>`, đủ sáu ô (khoảng 9 phút). Đường dẫn: `out/tools/PresentMon-2.6.1-x64.exe`; không có thì `out/tools/PresentMon.exe`; không có cả hai → `BLOCKED`. Log ghi phiên bản PresentMon (từ dòng đầu của `--help`), CPU, GPU, độ phân giải, tần số.
       3. Đạt cả sáu ô → báo xong, sang 8c.
       4. Có ô không đạt → đo lại đúng ô đó một lần, cùng buổi, `-Runs 3 -Zooms <z> -Scenarios <s>`, vì một lần đo dễ nhiễu; chấm ô đó theo bộ 3 lần, log ghi cả hai bộ số. Đạt → tính là qua 8b.
       5. Vẫn không đạt → không sửa code, "Báo cho planner" kèm số hai bên của mọi ô, và với ô không đạt: `naPct` từng lần, bảng các khung `gapMs` > 25 trong trace (chỉ số khung, `gapMs`, `drawMs`, `presentMs`), số khung `drawMs` > 16,7.
     - **8c. Chấm cuối**: chỉ khi 8b đạt sáu ô. Cùng máy, cùng bản build với 8b. Làm 6d đủ 5 lần × sáu ô (45–65 phút, orchestrator hẹn giờ với người dùng trước), thay bảng ở `REPORT.md` §3. Chỉ số của 8c được dùng để chấm. Có ô không đạt → "Báo cho planner" với dữ liệu như 8b điểm 5, không đo lại để lấy số đẹp hơn. Đo xong chạy `go tool wails3 task tools:erd-gpui-trial` để exe cạnh app là bản thường. Orchestrator nhắc người dùng trả lại tần số màn hình cũ nếu đã đổi.
     - Lặp tới khi đạt; không giới hạn số vòng (yêu cầu người dùng). Không còn cách nào có số chứng minh → dừng, hỏi người dùng. Số của `all` ở 8a-tách vẫn > 16,7 ở một ô → chi phí sàn của crate đã vượt ngưỡng, planner báo người dùng ngay thay vì sửa từng phần.
- **Ngưỡng đạt cổng 1** (`requirement.md:39-45`): 2000 bảng, zoom 0,1 **và** 1, cả `pan`, `zoom`, `drag`: trung vị `avgMs` ≤ React và trung vị `maxMs` ≤ React, so ở độ chính xác của báo cáo (làm tròn 0,1 ms), không dung sai khác. Mốc React, trung bình / chậm nhất:

  | Zoom | pan | zoom | drag |
  |---|---|---|---|
  | 0,1 | 16,9 / 39,6 | 16,7 / 30,8 | 16,7 / 19,9 |
  | 1 | 16,7 / 21,1 | 16,7 / 19,7 | 16,7 / 20,6 |

  Một ô không đạt → cổng 1 `KHÔNG ĐẠT`, báo cáo nêu đúng ô nào, chênh bao nhiêu, do trung bình hay do chậm nhất. 1000 bảng đo để tham khảo, không chấm.
- **Cách đo lại**: ở `gt/`, `cargo build --release --locked --features measure --target x86_64-pc-windows-msvc`, rồi `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/measure.ps1` với tham số mặc định (1000 và 2000 bảng, zoom 0,1 và 1, 3 lần). Trước khi chạy, chép `out/runs.csv`, `out/median.csv` thành `out/u4-runs.csv`, `out/u4-median.csv`. Cửa sổ không bị che, máy không khoá, cùng màn hình và DPI như U4. Không đo lại React: code không đổi, dùng số ở `REPORT.md` §3.
- **Hiệu năng**: PERF-U11-01: bảng 200 cột, `medium`, zoom 1, khung cao 1000 px, `node_top` từ -5000 tới 1000 → `visible_rows` không bao giờ quá 43 hàng.
- **Hành vi cũ phải giữ**: hàng cột đúng vị trí, cạnh bám đúng hàng khi pan, zoom, kéo; zoom < `DETAIL_MIN_ZOOM` chỉ hiện header; mọi test U1–U4 pass nguyên trạng.
- **Phụ thuộc**: U4.
- **Không được làm**: tải PresentMon, chạy nó bằng `--restart_as_admin`, hay đưa exe của nó vào git; tắt tiến trình không do script mở; bỏ lần đo xấu (chỉ được loại lần có `NA` > 50% theo 6c); đổi kịch bản bench, số khung, điểm bắt đầu, schema, layout hay cỡ cửa sổ để qua cổng (trừ `--positions` dùng ở bước 6–8); giảm chi tiết hiện ở zoom ≥ 0,3 hay ẩn chữ, ngoài hai thay đổi người dùng đã chốt ở U20; ẩn chữ chỉ trong lúc đang zoom; sửa file test; đổi phiên bản crate.
- **Test**: rust-tester viết trước, bước 2 (`visible_rows`, PERF-U11-01); bước 4 (`quantize_font`) chỉ khi tới bước đó; bước 6a (`parse`, `parse_positions`, `frame_trace`, RG-U11-01). Bước 1, 3, 5, 6d, 7 không unit test được: là số đo và báo cáo. Bước 6b, 6c là script: kiểm bằng phần "Tự kiểm" ghi ở bước đó. Bước 8 vòng 1: rust-tester viết trước case U11 b8 và RG-U11-02 (điểm 1, chiều cao ở điểm 2) trong `gt/tests/erd_canvas.rs`, `gt/tests/erd_chrome.rs` (tạo); chúng không biên dịch được cho tới khi có hàm mới, đó là bước red. Phần view, cache và notify của điểm 2 không unit test được vì cần cửa sổ thật: kiểm bằng điểm 3, 4, 5; điểm 3–5, 8a–8c là số đo và ảnh. Sửa script theo 60 Hz, 8b, 8c: không cần rust-tester. Bước 8 vòng 2, chỉ khi được mở: rust-tester viết trước case U11 b8 v2 và RG-U11-03 trong `gt/tests/erd_card.rs`, `gt/tests/erd_labels.rs` (tạo cả hai); chưa biên dịch được là bước red. `sync_labels` và closure của `canvas` cần cửa sổ thật nên không unit test: kiểm bằng điểm 4, 5 của vòng 2. Phần vẽ của bước 2 kiểm bằng ảnh: bảng dài nhất ở zoom 1, đầu, giữa và cuối bảng, trước và sau khi kéo bảng → hàng phủ kín phần thấy được, cạnh đúng hàng.
- **Tiêu chí xong**: log có bảng số bước 1 và số trước/sau; test của crate pass; `REPORT.md` chấm lại cổng 1 theo ngưỡng trên; `git diff` không còn code đo tạm của bước 1, 7 và 8 (`ERD_OFF`, bộ đếm `render`; `--frames` là code giữ lại). Bảng "Mượt hơn React" (đủ sáu ô theo Quyết định 13) là kết quả của 8b, 8c sau U10: không chặn U5–U10, chặn ship.

### U12 — Nhận schema thật qua stdin và lệnh build chép exe (R1, Q19, Q22)
- **Mục tiêu**: `erd-gpui-trial.exe` vẽ được JSON metadata mà app gửi, và có một lệnh đặt exe cạnh app.
- **File (tạo)**: `gt/src/schema/metadata.rs`. **(sửa)**: `gt/src/schema/mod.rs`, `gt/src/cli.rs`, `gt/src/main.rs`, `gt/README.md`, `Taskfile.yml` ở gốc repo.
- **Bước thực hiện**:
  1. `cli.rs`: field `schema_stdin`, cờ và luật lỗi theo §Dữ liệu và chữ ký của U12; `USAGE` thêm cờ.
  2. `schema/metadata.rs`: `from_metadata` theo §Dữ liệu và chữ ký của U12.
  3. `main.rs`: có `schema_stdin` → đọc hết stdin (UTF-8) **trước** khi mở cửa sổ, gọi `from_metadata`; `Err` hay đọc lỗi → một dòng ra stderr, mã thoát 1, không mở cửa sổ. Đạt → dùng schema đó thay `generate`; `tables`, `seed` không dùng. Tiêu đề cửa sổ giữ nguyên.
  4. `Taskfile.yml`: task `tools:erd-gpui-trial`, khung như `tools:s3b-check` (`dir: tools/erd-gpui-trial`, `sources` gồm `Cargo.toml`, `Cargo.lock`, `src/**/*.rs`, `generates` là `build/bin/erd-gpui-trial.exe` ở gốc repo, precondition `cargo --version`): `cargo build --release --locked --target x86_64-pc-windows-msvc --bin erd-gpui-trial`, rồi tạo `build/bin` khi chưa có và chép exe theo mẫu `build/Taskfile.yml:191-204`; exe đang mở → báo đóng cửa sổ ERD Rust rồi chạy lại. Không task nào khác gọi task này.
  5. **Chạy thật**: `Get-Content -Raw <file.json> | build/bin/erd-gpui-trial.exe --schema-stdin public --theme dark --size medium` với JSON viết tay để trong `gt/out/` (2 bảng, 1 FK, tên bảng có chữ tiếng Việt), và với schema không có trong JSON → cửa sổ mở với Tables (0), không panic. Chuyển stdin bằng UTF-8 (`$OutputEncoding`). Ghi lệnh và kết quả vào log.
- **Hiệu năng**: PERF-U12-01: `from_metadata` với 2000 bảng, 75.000 cột → dưới 1 giây ở bản release.
- **Hành vi cũ phải giữ**: RG-U12-01; không có cờ mới thì dữ liệu giả và số đo như cũ.
- **Phụ thuộc**: U11 bước 1–5; làm cùng lượt với U11 bước 6a–6d, không chờ mục tiêu "mượt hơn React".
- **Không được làm**: kết nối DB từ bản thử; ghi JSON ra file trong code; đưa exe vào installer, bản portable hay workflow; đổi `Schema`, `Table`, `Column`, `ForeignKey`.
- **Test**: rust-tester, các dòng U12 ở §Case mới; bước 3–5 kiểm bằng chạy thật.
- **Giới hạn đã biết** (ghi vào README): bảng thuộc schema khác không vẽ (ERD React vẽ bảng ghost); FK tới bảng đó vẫn có trong danh sách. View không vẽ.
- **Tiêu chí xong**: test pass; bước 5 đạt; `build/bin/erd-gpui-trial.exe` có sau khi chạy task.

### U13 — Kéo nền để di chuyển canvas (R1)
- **Mục tiêu**: nhấn giữ chuột trái trên nền rồi kéo thì canvas di chuyển như ERD React, không hiện khung quét chọn (hoàn tất U3 bước 7).
- **File (tạo)**: `gt/src/erd/pointer.rs`. **(sửa)**: `gt/src/erd/mod.rs` (thêm `pub mod pointer;`), `gt/src/erd/screen.rs`.
- **Bước thực hiện**:
  1. `erd/pointer.rs`: `press`, `is_click`, hai hằng theo §Dữ liệu và chữ ký của U13.
  2. `screen.rs`, `build_diagram` (dòng 178–186): tạo xong canvas thì đặt `IDLE_MODE` bằng `set_tool_mode`, trước `after_first_paint`.
  3. `Screen` thêm field `pressed: Option<Point>`: chỗ nhấn trên nền, toạ độ cửa sổ, mặc định `None`. Ở `render` (dòng 631), div bọc `diagram.canvas` gắn `capture_any_mouse_down`. Chỉ xử lý chuột trái, theo đúng thứ tự: gọi `pick_detail(event.position)`; tính `press(part, event.modifiers.shift)`; gọi `set_tool_mode(press.mode)`; `pressed` là vị trí nhấn khi `background` là true, ngược lại `None`. Không chặn lan truyền sự kiện.
  4. Cùng div đó gắn `capture_any_mouse_up` (chuột trái) và `on_mouse_up_out(MouseButton::Left)`, gọi chung một hàm `release(position)`. Hàm này lấy `pressed` ra (`take`), rồi hoãn phần còn lại bằng `cx.defer_in(window, ..)` để engine nhận sự kiện thả trước: đặt lại `IDLE_MODE`; `pressed` có giá trị, `is_click` là true và `self.selection` khác `Selection::None` thì gọi `select(Selection::None, false, window, cx)`.
  5. Build bằng `go tool wails3 task tools:erd-gpui-trial`, rồi **chạy thật** với 50 bảng giả, `--theme dark`. Gửi `WM_LBUTTONDOWN`, `WM_MOUSEMOVE`, `WM_LBUTTONUP` bằng `PostMessage` tới đúng cửa sổ vừa mở (script để trong `gt/out/`), chụp ảnh trước và sau từng thao tác. Bảng kiểm: (a) kéo nền → mọi bảng dời cùng một khoảng, không có khung chọn; (b) kéo một bảng → chỉ bảng đó dời; (c) click bảng → được chọn, thanh bên sáng dòng đó; (d) click đường nối → FK được chọn; (e) đang chọn, click nền → bỏ chọn; (f) đang chọn, kéo nền → vẫn chọn; (g) kéo minimap → khung nhìn dời; (h) Shift+kéo nền → không có gì đổi; (i) kéo nền rồi thả ngoài cửa sổ, sau đó kéo một bảng → bảng dời bình thường. Log ghi kết quả từng dòng. Dòng nào không gửi được bằng `PostMessage` (Shift ở (h), thả ngoài cửa sổ ở (i)) → ghi vào "Cần xử lý" để orchestrator nhờ người dùng kiểm tay trước 8b.
  6. `gt/README.md`: thêm một dòng về thao tác chuột (kéo nền để di chuyển, kéo bảng để dời bảng, click nền để bỏ chọn).
- **Hiệu năng**: chỉ gọi `set_tool_mode`, `pick_detail` khi nhấn và thả, không gọi khi chuột di chuyển.
- **Hành vi cũ phải giữ**: RG-U13-01, RG-U13-02; lăn chuột để zoom, chuột giữa, nút phóng to, thu nhỏ, vừa khung như cũ; kịch bản bench không đổi (`bs-9` §5).
- **Phụ thuộc**: U3, U12. Làm trước U11 8b, 8c.
- **Không được làm**: thêm dependency hay feature (kể cả `test-support`); đổi mode trong lúc đang kéo; tự tính pan bằng `pan_by`; đổi `measure.rs`, `scripts/`; dùng bàn phím, chuột thật của người dùng để kiểm (chỉ `PostMessage` tới cửa sổ do mình mở); đóng tiến trình không do mình mở; sửa file test.
- **Test**: rust-tester viết trước trong `gt/tests/erd_pointer.rs` (tạo): các dòng U13 ở §Case mới, RG-U13-01, RG-U13-02; chưa biên dịch được là bước red. Case dùng engine dựng theo mẫu `jellyflow-0.21.0/src/engine/frame.rs:906-930` (`bs-9` §3); API công khai của crate không đủ để gửi sự kiện chuột → bỏ riêng các case đó, ghi API còn thiếu vào log, (a)–(d) và (h) ở bước 5 thay cho chúng. Bước 2–5 cần cửa sổ thật nên không unit test: kiểm bằng bảng ở bước 5. Bước 6 là tài liệu.
- **Tiêu chí xong**: test của crate pass; (a)–(g) ở bước 5 đạt; exe mới có ở `build/bin/`. Listener ở div bọc không chạy, hoặc `pick_detail` trả `None` khi nhấn nền lúc canvas đứng yên → dừng, "Báo cho planner" kèm log, không tự đổi sang cách khác.

### U14 — Bo góc nền header của thẻ bảng (R1)
- **Mục tiêu**: nền header không thò ra ngoài hai góc bo phía trên của thẻ bảng (`bs-10` §c).
- **File (sửa)**: `gt/src/erd/screen.rs`.
- **Bước thực hiện**:
  1. `node_renderer`, div `header` (dòng 261–269): thêm `.rounded_t(radius)`, dùng đúng biến `radius` của khung thẻ.
  2. Build bằng `go tool wails3 task tools:erd-gpui-trial`, chạy với 50 bảng giả ở zoom 2, chụp 4 ảnh vào `gt/out/`: `--theme light` và `--theme dark`, mỗi theme một bảng thường và một bảng đang chọn. Phóng to hai góc trên: không có pixel màu nền header nằm ngoài viền bo. Còn viền răng cưa màu header bên ngoài viền → đổi bán kính ở bước 1 thành `radius - scaled(style.border_width)`, không nhỏ hơn 0, đặt header cách mép trên, trái, phải đúng bằng độ dày viền đó, rồi chụp lại 4 ảnh. Vẫn còn → dừng, "Báo cho planner" kèm ảnh.
- **Hành vi cũ phải giữ**: chiều cao header, vị trí chữ, viền dưới header, cổng và cạnh như cũ.
- **Phụ thuộc**: U15 (cùng một lượt build). Làm trước U11 8b.
- **Không được làm**: đổi `radius`, `ctx.set_corner_radius`, viền khung, `table_node.rs`.
- **Test**: không unit test được, vì `node_renderer` cần cửa sổ và crate không có API đọc hình đã vẽ. Bước 1, 2 kiểm bằng 4 ảnh ở bước 2; test hiện có pass nguyên trạng.
- **Tiêu chí xong**: 4 ảnh đạt, đường dẫn ảnh ghi trong log.

### U15 — Xếp sơ đồ thành khối (R1)
- **Mục tiêu**: schema lớn hiện thành khối gần chữ nhật nằm ngang, không thành một cột dài (`bs-10` §d).
- **File (tạo)**: `gt/src/erd/arrange.rs`. **(sửa)**: `gt/src/erd/mod.rs` (thêm `pub mod arrange;`), `gt/src/erd/layout.rs`, `gt/README.md`.
- **Bước thực hiện**:
  1. `arrange.rs`: `shelf`, `wrap_layers`, hai hằng theo §Dữ liệu và chữ ký của U15.
  2. `layout.rs`, `layout_graph`: chia bảng theo `components` (đã có); nhóm theo thứ tự bảng có chỉ số nhỏ nhất, gom bảng và cạnh vào nhóm bằng một lượt duyệt. Mỗi nhóm từ 2 bảng: dựng đầu vào chỉ gồm bảng và cạnh của nhóm bằng `layout_input` (đổi tham số; id vẫn theo chỉ số trong `graph`), chạy engine, dựng `Rect` bằng `node_size`, gọi `wrap_layers(.., NODE_SEP, RANK_SEP)`, dời `bounds` của nhóm về (0, 0).
  3. Bảng rời: không chạy engine, xếp bằng `shelf(.., NODE_SEP)` thành một khối.
  4. Các khối nhóm và khối bảng rời (khi có) xếp bằng một lần `shelf(.., RANK_SEP)`; cộng góc của khối vào từng bảng, trả theo thứ tự bảng gốc, góc (0, 0).
  5. `gt/README.md`: ghi cách xếp khối, và số đo cũ của `scripts/measure.ps1` (chạy không có `--positions`) không so trực tiếp được với bản sau U15.
  6. Build, chạy thật `--tables 1000` rồi `--tables 2000` (cờ sinh dữ liệu ở §Dòng lệnh), chụp ảnh sau khi bấm Fit view: sơ đồ và minimap là khối hai chiều. Log ghi rộng, cao của `bounds` và thời gian PERF-U3-01 trước, sau.
- **Hiệu năng**: PERF-U3-01 giữ ≤ 1,1 s. PERF-U15-01: `layout_graph` với 2000 bảng chia 1000 nhóm 2 bảng ≤ 1,1 s bản release, lần nhanh nhất trong 5. Không duyệt lại toàn bộ cạnh cho từng nhóm.
- **Hành vi cũ phải giữ**: RG-U15-01, RG-U15-02.
- **Phụ thuộc**: U3. Làm trước U14 và U11 8b.
- **Không được làm**: đổi `check_layout`, `LAYOUT_ENGINE`, `NODE_SEP`, `RANK_SEP`, `MIN_ZOOM`, `positions.rs`, `scripts/`, code Go hay React; thêm dependency; sửa file test.
- **Giới hạn đã biết** (ghi vào README): ở nhóm có tầng bị bẻ, đường nối chạy sau các cột nằm giữa.
- **Test**: rust-tester viết trước `gt/tests/erd_arrange.rs` (tạo) và thêm vào `gt/tests/erd_layout.rs`: các dòng U15 ở §Case mới, RG-U15-01, RG-U15-02; case đầu tiên là 1031 bảng rời, phải fail với code hiện nay. Bước 5 là tài liệu; bước 6 kiểm bằng ảnh.
- **Tiêu chí xong**: test của crate pass; hai PERF đạt; ảnh ở bước 6 đạt. PERF không đạt → dừng, "Báo cho planner" kèm số đo từng phần.

### U16 — Icon của nút zoom và thanh bên (R1)
- **Mục tiêu**: thấy đủ ba nút Zoom in, Zoom out, Fit view và hai icon `Table2`, `Spline` ở thanh bên; nguyên nhân là bộ asset mặc định thiếu bốn file (`bs-11` U16).
- **File (tạo)**: `gt/src/assets.rs`. **(sửa)**: `gt/src/lib.rs` (thêm `pub mod assets;`), `gt/src/main.rs`.
- **Bước thực hiện**:
  1. `assets.rs`: `icon_assets!` cho bốn icon và `AppAssets` theo §Dữ liệu và chữ ký của U16, U17, U18.
  2. `main.rs` dòng 66–67: `.with_assets(gpui_kit::assets::Assets)` → `.with_assets(AppAssets)`.
  3. Build bằng `go tool wails3 task tools:erd-gpui-trial`, chạy với 50 bảng giả ở `--theme light` và `--theme dark`, mỗi theme một ảnh vào `gt/out/`: thấy ba icon nút zoom, icon bảng và icon FK ở thanh bên. Bấm từng nút bằng `PostMessage` như U13 bước 5: zoom tăng, giảm, vừa khung. Log ghi cỡ exe trước và sau.
- **Hành vi cũ phải giữ**: RG-U16-01.
- **Phụ thuộc**: U14, U15.
- **Không được làm**: dùng `AllAssets`; đổi sang icon khác; đổi `zoom_buttons`, `ActionIcon`, `chrome.rs`; thêm dependency hay feature; sửa file test.
- **Test**: rust-tester viết trước `gt/tests/assets.rs` (tạo): các dòng U16 ở §Case mới, RG-U16-01. Bước 2, 3 cần cửa sổ thật: kiểm bằng ảnh ở bước 3.
- **Tiêu chí xong**: test pass; hai ảnh và ba lần bấm đạt. `icon_assets!` hay `gpui_kit::AssetSource` không dùng được như §API component → dừng, "Báo cho planner" kèm lỗi biên dịch.

### U17 — Con trỏ bàn tay khi rê và kéo (R1)
- **Mục tiêu**: rê và kéo trên nền, trên bảng hiện bàn tay ngón trỏ (người dùng chọn, vì `gpui` trên Windows vẽ bàn tay mở và nắm thành mũi tên, `bs-11` U17 mục 2). Trên cạnh, cổng giữ như hiện tại.
- **File (sửa)**: `gt/src/erd/pointer.rs`, `gt/src/erd/screen.rs`, `gt/README.md`.
- **Bước thực hiện**:
  1. `pointer.rs`: `hand_cursor` theo §Dữ liệu và chữ ký của U16, U17, U18.
  2. `screen.rs`: `Screen` thêm field `held: Option<CanvasPart>`, mặc định `None`, là phần đang bị giữ chuột trái. `on_press` gán bằng `part` đã lấy từ `pick_detail`, rồi `cx.notify()`. `release` đặt lại `None` trong khối `defer_in`, cạnh chỗ đặt `IDLE_MODE`, rồi `cx.notify()`. Cần field này vì đổi mode làm mất khung hit test giữa lúc kéo.
  3. `canvas_host`: ngay sau `diagram.canvas.clone()` thêm một con `gpui_kit::canvas(..)`, `.absolute().size_full()`. Prepaint thêm hitbox `Normal` phủ `bounds`. Paint đọc `FlowCanvas` lúc vẽ, tính `hand_cursor(held.or(flow.hovered_part()), flow.cursor_style())`; có giá trị thì gọi `window.set_cursor_style(.., &hitbox)`, `None` thì không gọi gì. Con này không gắn listener nào.
  4. Build, chạy thật với 50 bảng giả; đọc con trỏ bằng `GetCursorInfo` trong script ở `gt/out/` hoặc, khi chuột thật không nằm trên cửa sổ, ghi dòng đó vào "Cần xử lý" để orchestrator nhờ người dùng xem. Bảng kiểm: (a) rê trên nền → bàn tay; (b) rê trên bảng → bàn tay; (c) giữ và kéo nền → bàn tay suốt lúc kéo; (d) giữ và kéo bảng → bàn tay suốt lúc kéo; (e) rê trên cạnh, cổng → như bản trước U17; (f) rê trên ba nút zoom → như bản trước U17; (g) chạy lại U13 bước 5 (a)–(e), (g): kết quả không đổi, lăn chuột vẫn zoom.
  5. `gt/README.md`: thêm một dòng: con trỏ là bàn tay ngón trỏ, khác bàn tay mở và nắm của React, kèm lý do ở Mục tiêu.
- **Hiệu năng**: mỗi khung thêm một hitbox và một lần gọi hàm thuần; không gọi `pick_detail` khi chuột di chuyển.
- **Hành vi cũ phải giữ**: RG-U17-01, RG-U13-01, RG-U13-02.
- **Phụ thuộc**: U13, U16.
- **Không được làm**: gọi Win32 trong app, vá `gpui`; dùng `set_window_cursor_style` (đè cả nút zoom); `occlude` hay hitbox chặn chuột ở lớp mới; đổi `press`, `IDLE_MODE`; di chuyển chuột thật của người dùng; sửa file test.
- **Test**: rust-tester viết trước, thêm vào `gt/tests/erd_pointer.rs`: dòng U17 ở §Case mới, RG-U17-01. Bước 2–4 cần cửa sổ thật: kiểm bằng bảng ở bước 4. Bước 5 là tài liệu.
- **Tiêu chí xong**: test pass; (a)–(g) đạt, hoặc dòng không tự kiểm được đã ghi cho người dùng. (a)–(d) còn mũi tên, hay (e)–(g) đổi so với trước → dừng, "Báo cho planner" kèm log, không tự đổi cách.

### U18 — Khung vùng đang xem trên minimap (R1)
- **Mục tiêu**: khung luôn nhìn thấy được. Kit không bỏ khung mà vẽ nó nhỏ tới 2×2 px khi sơ đồ lớn (`bs-11` U18), nên bản thử vẽ thêm một khung có cỡ tối thiểu.
- **File (sửa)**: `gt/src/erd/canvas.rs`, `gt/src/erd/screen.rs`.
- **Bước thực hiện**:
  1. `canvas.rs`: `LENS_MIN`, `LENS_INSET`, `lens_frame` theo §Dữ liệu và chữ ký của U16, U17, U18.
  2. `screen.rs`, `build_diagram`: tạo `Rc<Cell<Option<(CanvasRect, Hsla)>>>`, đưa một bản cho `grid_painter` (đổi chữ ký để nhận nó), một bản cho lớp phủ. `grid_painter`, ở lớp `BehindBackdrop`, ghi `ctx.visible_canvas` kèm màu `palette(mode).accent` trước khi vẽ lưới; `visible_canvas` là `None` thì ghi `None`.
  3. Gắn `with_minimap_overlay_painter`: đọc cell; đổi vùng đang xem bằng `ctx.canvas_rect_to_window`; gọi `lens_frame` với khung đó và `ctx.panel_rect` (đều là toạ độ cửa sổ); có giá trị thì `window.paint_quad` một khung viền 2 px màu accent, bo 2 px, nền trong suốt. Thiếu dữ liệu ở bước nào thì không vẽ.
  4. Build, chạy thật `--tables 1000` và `--tables 2000`, `--zoom 1` và `--zoom 2`, hai theme: 8 ảnh vào `gt/out/`, mỗi ảnh thấy rõ khung trên minimap. Thêm: 50 bảng ở zoom 1 → chỉ một khung của kit, trừ khi khung đó nhỏ hơn 16×10; kéo trên minimap bằng `PostMessage` → vùng xem dời và khung đi theo; đổi theme bằng nút trong app → màu khung đổi theo.
- **Hiệu năng**: mỗi khung hình tối đa một `paint_quad` thêm, không duyệt bảng, không cấp phát.
- **Hành vi cũ phải giữ**: RG-U18-01; kéo minimap (U13 bước 5 (g)).
- **Phụ thuộc**: U15, U17.
- **Không được làm**: đổi cỡ minimap, `minimap_size`, `appearance`, style khung của kit; đổi `MAX_ZOOM`; thêm dependency; sửa file test.
- **Test**: rust-tester viết trước, thêm vào `gt/tests/erd_canvas.rs`: các dòng U18 ở §Case mới, RG-U18-01. Bước 2–4 cần cửa sổ thật: kiểm bằng ảnh ở bước 4.
- **Tiêu chí xong**: test pass; 8 ảnh và ba kiểm thêm đạt. Khung không hiện, đi chậm một khung hình thấy được khi kéo, hay lẫn vào thẻ bảng → dừng, "Báo cho planner" kèm ảnh.

### U19 — Profiler chỉ ở bản đo, script đo RAM (R1, M3)
- **Mục tiêu**: bản thường không mang bộ ghi 4 MiB của profiler; có cách đo RAM lặp lại được trên bản thường.
- **File**: `gt/scripts/measure-ram.ps1`, `gt/src/erd/screen/measure_run.rs` (tạo); `gt/Cargo.toml`, `gt/src/cli.rs`, `gt/src/main.rs`, `gt/src/erd/screen.rs`, `gt/src/erd/screen/measure.rs`, `gt/scripts/README.md`, `gt/README.md` (sửa).
- **Bước thực hiện**:
  1. `Cargo.toml`: `gpui-kit = "=1.1.0"` không feature; thêm `[features]` với `measure = ["gpui-kit/profiler"]`, không đặt `default`. `Cargo.lock` không đổi phiên bản crate nào.
  2. `cli.rs`: `pub fn check_measure(args: &Args, can_measure: bool) -> Result<(), String>`: `args.bench` hay `args.ready_file` là `Some` mà `can_measure` là `false` → `Err` với câu ở §Dòng lệnh; còn lại `Ok(())`. `parse` không đổi.
  3. `main.rs`: ngay sau khi `parse` thành công, trước khi đọc stdin, sinh schema hay mở cửa sổ, gọi `check_measure(&args, cfg!(feature = "measure"))`; `Err` → in stderr, mã thoát 1.
  4. `measure.rs` giữ `Measure` và `fail`. Mọi phần còn lại (`Run`, `Motion`, hàm phụ, `impl Screen`) chuyển nguyên văn sang `measure_run.rs`, khai báo trong `screen.rs` bằng `#[cfg(feature = "measure")]`; chỗ gọi `start_measure` ở cuối `after_first_paint` gắn cùng `cfg`. Field `measure` của `Screen` chỉ được đọc ở bản đo: gắn `#[cfg_attr(not(feature = "measure"), expect(dead_code))]`. Build cả hai kiểu không có cảnh báo.
  5. `measure-ram.ps1`, tham số `-Label <tên>`, `-Zooms <danh sách>` (mặc định `0.3,1`), `-Tables` (mặc định 2000), `-Runs` (mặc định 3), `-Features` (mặc định rỗng):
     - Tự build trước: `cargo build --release --locked --target x86_64-pc-windows-msvc`, thêm `--features <Features>` khi có; nhờ vậy không đo nhầm bản. Mở exe vừa build với `--tables <Tables> --seed 1`.
     - PWS đọc từ `WorkingSetPrivate` của `Win32_PerfRawData_PerfProc_Process`, lọc `IDProcess` đúng process script mở; đơn vị MB = byte / 1048576, làm tròn 0,1.
     - Ca `fit` (không `--zoom`) và mỗi ca `zoom <z>` (`--zoom <z>`): đọc 15 s sau khi mở process.
     - Ca `pan`: mở ở fit, chờ 15 s, `PostMessage` kéo nền ở vùng không có bảng 10 lượt qua lại 300 px trong 5 s; ghi đỉnh (lấy mẫu mỗi 200 ms) và PWS 5 s sau khi thả.
     - Ca `zoom-through`: mở ở fit, chờ 15 s, `PostMessage` `WM_MOUSEWHEEL` ở giữa sơ đồ: N nấc phóng to rồi 2N nấc thu nhỏ (bị chặn ở zoom nhỏ nhất), mỗi nấc cách 100 ms; ghi đỉnh và PWS 5 s sau nấc cuối. N mặc định 20; chụp một ảnh ở nấc phóng to cuối vào `gt/out/`, ảnh phải thấy cột, chưa thấy thì tăng N và ghi N vào log. Mọi lần so trước/sau dùng cùng N.
     - Mỗi ca `Runs` lần, mỗi lần một process mới, lấy trung vị. Ghi `gt/out/ram-<Label>.csv` (từng lần) và in bảng trung vị. Khối `finally` chỉ dừng process script đã mở. Màn hình khoá hay cửa sổ không mở được → thoát mã 1 kèm lý do.
  6. Đo `-Label before -Features measure` (tương đương bản trước M3), rồi `-Label u19`. Ghi hai bảng vào log.
  7. `README.md`, `scripts/README.md`: cách build bản đo, cách chạy `measure-ram.ps1`; mọi lệnh build đứng trước `measure.ps1`, `measure-smooth.ps1` thêm `--features measure`. Script nào tự build exe để đo thì thêm feature đó ngay trong script.
- **Hành vi cũ phải giữ**: RG-U19-01; JSON và cách tính của `--bench`, `--ready-file`, `--frames` ở bản đo; `tools:erd-gpui-trial` build bản thường.
- **Phụ thuộc**: `gallery_u8.rs` đã tắt tạm.
- **Không được làm**: đổi logic đo khi chuyển file; đổi `parse`; dùng `--ready-file` trong `measure-ram.ps1`; dừng process không do script mở; sửa file test.
- **Test**: rust-tester viết trước ở `gt/tests/ram.rs` (tạo): case U19 b2, RG-U19-01. Bước 1, 3, 4: build hai kiểu và chạy thật exe thường với `--ready-file`, exe đo với `--bench pan`, ghi mã thoát và JSON vào log. Bước 5–7 là script, số đo và tài liệu: không unit test được.
- **Tiêu chí xong**: test pass; build hai kiểu không cảnh báo; hai lần chạy thật đúng; trung vị `fit` của `u19` thấp hơn `before`. Không thấp hơn, kéo hay lăn bằng `PostMessage` không có tác dụng, hoặc gallery (`src/bin/erd-gpui-gallery.rs`) không biên dịch được khi thiếu profiler → dừng, "Báo cho planner" kèm số hay lỗi.

### U20 — Bỏ tên bảng không đọc được, cột hiện muộn hơn (R1, M3)
- **Mục tiêu**: giảm RAM ở fit và bỏ đỉnh 153 MB lúc cột bắt đầu hiện (`bs-12` §1.1).
- **File (sửa)**: `gt/src/erd/table_node.rs`, `gt/src/erd/canvas.rs`, `gt/src/erd/screen.rs`, `gt/REPORT.md`; file chứa `focus_table` chỉ khi nó đang dùng số 0,3 thay cho hằng.
- **Bước thực hiện**:
  1. `canvas.rs`: thêm `MINOR_GRID_MIN_ZOOM`, `shows_minor_grid` dùng nó.
  2. `table_node.rs`: thêm `HEADER_TEXT_MIN_PX`, `shows_header_text`.
  3. `screen.rs`, `node_renderer`: `shows_header_text(font.sm * zoom)` là `false` → header không gắn `div` con chứa tên và không gọi `name.clone()`; chiều cao, nền, bo góc, viền dưới của header giữ nguyên.
  4. `DETAIL_MIN_ZOOM` = 0,4; `focus_table` dùng hằng này. Cỡ, viền của thẻ thu gọn không đổi.
  5. Đo để chốt ngưỡng: với từng giá trị 0,4, 0,5, 0,6 gán vào hằng, chạy `measure-ram.ps1 -Label u20-<giá trị> -Zooms <giá trị>,1` (script tự build). Chọn theo luật ở Quyết định 15, để hằng ở giá trị được chọn.
  6. Đo bản cuối: `-Label u20 -Zooms <ngưỡng>,1`. `REPORT.md`: thay số RAM cũ của bản thử ở 2000 bảng bằng bảng `before`, `u19`, `u20` đủ mọi ca, ghi rõ PWS và bản build thường; thêm vào danh sách điểm khác React: tên bảng ẩn khi chữ dưới 4 px, cột hiện từ ngưỡng mới. Kết luận cổng 2 tính lại theo số mới, cùng ngưỡng ở Quyết định 5.
  7. Ảnh vào `gt/out/`, hai theme: fit 2000 bảng (không chữ, còn nền và viền header), ngay dưới ngưỡng (có tên, không cột), đúng ngưỡng (có cột). Bấm một bảng ở thanh bên khi đang fit → thấy cột của bảng đó.
- **Hiệu năng**: PERF-U20-01: RAM theo Tiêu chí xong; không thêm cấp phát nào cho mỗi node.
- **Hành vi cũ phải giữ**: RG-U20-01, RG-U20-02; chọn bảng ở mọi zoom vẫn đổi viền.
- **Phụ thuộc**: U19.
- **Không được làm**: đổi `MIN_ZOOM`, `quantize_font`, lưới, minimap; làm chữ biến mất chỉ trong lúc zoom; chọn ngưỡng ngoài ba giá trị; sửa file test.
- **Test**: rust-tester viết trước ở `gt/tests/ram.rs`: case U20 b1, b2, b4, RG-U20-01, RG-U20-02; cùng lượt sửa các test cũ ghi ở "Test cũ được phép sửa". Test ngưỡng dùng tên hằng, không ghi số, để bước 5 đổi hằng mà không sửa test. Bước 3 cần cửa sổ thật: kiểm bằng ảnh ở bước 7. Bước 5, 6 là số đo.
- **Tiêu chí xong**: test pass; ảnh bước 7 đúng; log có đủ bảng đo. Trung vị của `u20` so với `before`: `fit` giảm ít nhất 8 MB; PWS ở ngưỡng mới thấp hơn ca `zoom 0.3` của `before`; đỉnh của `pan` và `zoom-through` không cao hơn `before`. Thiếu một điều → giữ code, "Báo cho planner" kèm bảng.

### U21 — Minimap vẽ gộp (R1, M3)
- **Mục tiêu**: ở sơ đồ lớn, minimap vẽ vài trăm hình thay vì một hình mỗi bảng (`bs-12`: minimap chiếm 9–10 MB), vẫn thấy đủ bảng, bảng được chọn và khung vùng xem.
- **File (sửa)**: `gt/src/erd/canvas.rs`, `gt/src/erd/screen.rs`, `gt/REPORT.md`.
- **Bước thực hiện**:
  1. Trước khi sửa, chụp ảnh gốc vào `gt/out/`: 2000 bảng ở fit và 50 bảng ở fit, mỗi cỡ hai theme, mỗi ảnh có một bảng được chọn.
  2. `canvas.rs`: `MINIMAP_MERGE_MIN`, `merge_minimap` theo §Dữ liệu và chữ ký của U21, U22.
  3. `screen.rs`, `build_diagram`: số bảng ≥ `MINIMAP_MERGE_MIN` thì tạo một buffer `Rc<RefCell<..>>` gồm danh sách (`ViewRect`, được chọn hay không) và hai màu; gắn `with_minimap_style_resolver`. Resolver đẩy `minimap_node_display_rect(node)` và `node.selected` vào buffer, trả style trong suốt cả `fill` và `border`. Buffer đang rỗng thì lấy hai màu `minimap.node`, `minimap.node_selected` từ theme của `appearance(cx.global::<AppTheme>().mode)`; buffer đã có phần tử thì không gọi `appearance`. Số bảng dưới ngưỡng: không gắn resolver, không tạo buffer.
  4. `lens_painter` nhận thêm buffer kiểu `Option`. Có buffer thì trước khi vẽ khung vùng xem: đổi từng `ViewRect` bằng `ctx.view_rect_to_window`; node không được chọn → `merge_minimap(.., ctx.panel_rect)` rồi `paint_quad` từng hình bằng màu `minimap.node`, không viền, không bo góc; node được chọn → mỗi node một `paint_quad` màu `minimap.node_selected`, vẽ sau. Cuối cùng `clear()` buffer, giữ dung lượng, ở mọi đường thoát của hàm kể cả khi thiếu vùng đang xem.
  5. Build, chạy thật 2000 bảng, ảnh vào `gt/out/`: (a) hai theme ở fit, đặt cạnh ảnh gốc; (b) bấm một bảng ở thanh bên → bảng đó đổi màu trên minimap; (c) kéo một bảng ra xa rồi giữ chuột → hình trên minimap ở vị trí mới ngay trong lúc giữ; (d) kéo và bấm trên minimap → vùng xem dời, khung đi theo; (e) đổi theme bằng nút trong app → màu đổi theo; (f) 50 bảng, hai theme → giống hệt ảnh gốc.
  6. Đo `measure-ram.ps1 -Label u21 -Zooms <ngưỡng của U20>,1`, cùng N của `zoom-through` với `u20`. `REPORT.md`: thêm cột `u21` vào bảng RAM; thêm vào danh sách điểm khác React: từ 300 bảng node trên minimap không bo góc, khe dưới 1 px khép lại.
- **Hiệu năng**: PERF-U21-01. Mỗi khung hình không cấp phát theo số bảng ngoài buffer dùng lại và các danh sách của `merge_minimap`; `appearance` gọi tối đa một lần.
- **Hành vi cũ phải giữ**: RG-U21-01; khung vùng xem của U18; kéo minimap (U13 bước 5 (g)).
- **Phụ thuộc**: U20.
- **Không được làm**: ẩn minimap; đổi `minimap_size`, `appearance`, `lens_frame`; đọc vị trí hay trạng thái chọn từ `store` (trễ khi đang kéo, `bs-14`); vá crate; xử lý `EmphasisMode` (app không bật); sửa file test.
- **Test**: rust-tester viết trước, thêm vào `gt/tests/ram.rs`: case U21 b2, PERF-U21-01, RG-U21-01. Bước 1, 3–5 cần cửa sổ thật: kiểm bằng ảnh. Bước 6 là số đo và tài liệu: không unit test được.
- **Điều kiện dừng** ("Báo cho planner" kèm ảnh hay số, không tự đổi cách):
  - lớp phủ chạy mà buffer rỗng dù sơ đồ có bảng, hoặc buffer tích node của hơn một lượt vẽ (số phần tử lớn hơn số bảng);
  - minimap trễ, nháy, hay mất hình khi kéo bảng, kéo nền, đổi theme;
  - thấy sọc hay khe hở giữa các hình gộp, hoặc hình gộp che khung vùng xem;
  - ảnh (a) sai màu, hoặc mất cả một cụm bảng so với ảnh gốc; ảnh (f) khác ảnh gốc;
  - case PERF-U21-01 vượt trần số hình khi `merge_minimap` đã đúng hợp đồng.
- **Tiêu chí xong**: test pass; (a)–(f) đạt, log ghi số hình gộp ở 2000 bảng. Trung vị PWS của `u21` so với `u20`: `fit` và `zoom 1` mỗi ca giảm ít nhất 5 MB; đỉnh của `pan` và `zoom-through` không cao hơn. Thiếu số RAM → giữ code, "Báo cho planner" kèm bảng.
- **Kết quả đã nhận** (`92-rust-ui.md`): mốc `fit` KHÔNG ĐẠT, giảm 4,9 MB (97,2 → 92,3), thiếu 0,1 MB; các mốc RAM khác đạt. Planner chấp nhận và đóng U21: giữ code, không đo lại, không tối ưu thêm. Verifier và reviewer không trả lại U21 vì mốc này; log và report vẫn ghi là không đạt.

### U22 — Chuỗi của schema dùng `SharedString` (R1, M3)
- **Mục tiêu**: bỏ phần lớn cấp phát chuỗi của schema (`bs-12`: 163 nghìn cấp phát, 6,3 MB heap ở 2000 bảng), không đổi nội dung nào.
- **File (sửa)**: `gt/src/schema/mod.rs`, `generate.rs`, `metadata.rs`, `sql.rs` (cùng thư mục); `gt/src/erd/graph.rs`, `table_node.rs`, `screen.rs`; `gt/src/erd/screen/measure_run.rs`, `chrome.rs`, `search.rs`, `positions.rs` chỉ ở dòng trình biên dịch báo lỗi kiểu; `gt/REPORT.md`.
- **Bước thực hiện**:
  1. `schema/mod.rs`: đổi kiểu các field theo §Dữ liệu và chữ ký của U21, U22; thứ tự field và `derive` giữ nguyên.
  2. `generate.rs`: kiểu dữ liệu lấy từ hằng `&'static str` → `SharedString::new_static(..)`; tên dựng bằng `format!(..).into()`. Thứ tự gọi `rng` không đổi.
  3. `metadata.rs`: đọc JSON vào `String` như cũ, `.into()` khi dựng `Schema`. Phép kiểm cột thuộc FK chạy trước khi chuyển kiểu.
  4. `sql.rs`: hàm `list` nhận `impl IntoIterator<Item = &'a SharedString>`.
  5. `graph.rs`: `Edge.label` là `Option<SharedString>`; chỗ `screen.rs` gán nhãn cho jellyflow đổi sang `String` tại đó. `table_node.rs`: `ColumnView.name` là `SharedString`; cột không có dấu thì `clone()` tên, có dấu thì `format!(..).into()`. Các chỗ trong `screen.rs` đang tạo `SharedString` từ tên thì dùng `clone()`.
  6. Đo `measure-ram.ps1 -Label u22 -Zooms <ngưỡng của U20>,1`, cùng N với `u21`. `REPORT.md`: thêm cột `u22` vào bảng RAM; cổng 2 chấm theo số `u22`, ngưỡng ở Quyết định 5.
- **Hiệu năng**: PERF-U22-01.
- **Hành vi cũ phải giữ**: RG-U22-01; hình sơ đồ, thanh bên, ô tìm.
- **Phụ thuộc**: U21.
- **Không được làm**: thêm crate hay bảng gộp chuỗi; đổi JSON vào, SQL ra, thứ tự bảng, cột; đổi chữ ký hàm ngoài các field và `list` ở trên; sửa file test.
- **Test**: rust-tester viết trước, thêm vào `gt/tests/ram.rs`: case U22 b1–b5, PERF-U22-01, RG-U22-01; cùng lượt đổi kiểu trong test cũ theo "Test cũ được phép sửa". Bước 6 là số đo và tài liệu: không unit test được.
- **Điều kiện dừng** ("Báo cho planner"): `SharedString` không lấy được qua `gpui_kit`; phải thêm dependency; phải đổi assert của test cũ; `size_of::<Column>()` lớn hơn trước.
- **Tiêu chí xong**: test pass, build hai kiểu không cảnh báo. Trung vị PWS của `u22` so với `u21`: `fit` giảm ít nhất 2 MB, các ca khác không cao hơn. Thiếu số RAM → giữ code, "Báo cho planner" kèm bảng.

### U23 — Card thu gọn vẽ bằng quad (R1, M3)
- **Mục tiêu**: ở zoom dưới ngưỡng cột, mỗi bảng là một `canvas` vẽ 3 quad và tên thay cho cây `div`, giảm RAM ở fit (`bs-13`); hình và thao tác không đổi.
- **File (sửa)**: `gt/src/erd/table_node.rs`, `gt/src/erd/screen.rs`, `gt/REPORT.md`.
- **Bước thực hiện** (`<ngưỡng>` là `DETAIL_MIN_ZOOM` chốt ở U20; "dưới ngưỡng" là `<ngưỡng>` − 0,01):
  1. Trước khi sửa code, lấy mốc của bản `u22`:
     - ảnh vào `gt/out/u23/before/`, 2000 bảng, seed 1, cửa sổ phóng to: fit và dưới ngưỡng, mỗi zoom hai theme ở `medium`; một bảng đang được chọn ở cả hai zoom; một bảng có tên đang bị cắt `…` ở dưới ngưỡng, đủ 3 cỡ. Dữ liệu sinh không có tên đủ dài thì mở bằng `--schema-stdin` với một bảng tên 120 ký tự;
     - RAM: `measure-ram.ps1 -Label u22-near -Zooms <dưới ngưỡng>`;
     - khung hình, bản `--features measure`: `--bench pan`, `zoom`, `drag` với `--zoom 0.1`, mỗi ca 3 lần, lấy trung vị `avgMs` và `p95Ms`.
  2. `table_node.rs`: `compact_card` theo §Dữ liệu và chữ ký của U23.
  3. `screen.rs`, `node_renderer`: giữ phần tính `style`, `extent` và `set_corner_radius` như cũ. `style.compact` → trả một `canvas` rộng `extent.width * zoom`, cao `extent.height * zoom`; còn lại → cây `div` như cũ. Hai nhánh cùng kiểu bằng `into_any_element()`. Trong `canvas`:
     - prepaint: `shows_header_text` là `false`, hoặc `bounds` không giao `window.content_mask().bounds` → không có chữ. Còn lại shape tên với `\n` đổi thành dấu cách, font của cửa sổ, `SEMIBOLD`, cỡ và màu như header cũ. `width` lớn hơn chỗ trống (bề rộng card trừ hai lần `rem(0.5) * zoom`) → `truncate_line` với `…` rồi shape lại;
     - paint: trong content mask bằng `bounds`, vẽ quad 0, quad 1, tên (cách trái `rem(0.5) * zoom`, căn giữa dọc trong header), quad 2. `ShapedLine::paint` trả lỗi thì bỏ qua tên của lượt đó;
     - `shows_header_text` là `false` thì không `clone()` tên.
  4. Chụp lại đúng các ảnh ở bước 1 vào `gt/out/u23/after/`, so từng cặp: chỉ chấp nhận mép chữ hay viền lệch ≤ 1 px do làm tròn. Tên dài phải có `…` và cắt cùng ký tự.
  5. Kiểm thao tác trên bản release, ở fit **và** dưới ngưỡng, bằng `PostMessage` như `measure-ram.ps1`, ghi từng dòng vào log:
     - (a) bấm một bảng → viền chọn hiện, hàng ở thanh bên sáng; bấm bảng khác → bảng trước về viền thường; bấm nền → bỏ chọn;
     - (b) kéo một bảng, chụp khi **đang giữ** chuột → card ở chỗ con trỏ, cạnh bám theo; thả → card ở lại đó;
     - (c) kéo một bảng đè lên bảng khác và lên cạnh → thứ tự chồng như bản `u22`;
     - (d) rê lên bảng → bàn tay ngón trỏ như U17;
     - (e) bấm một bảng ở thanh bên → tới đúng bảng, có cột; đổi theme, đổi đủ 3 cỡ → card đổi ngay;
     - (f) lăn chuột qua lại ngưỡng 5 lần → không nháy, không mất bảng, cỡ card không nhảy.
     Dòng nào `PostMessage` không kiểm được → ghi vào "Cần xử lý" để orchestrator nhờ người dùng thử bằng chuột thật. (a), (b), (d) luôn nằm trong danh sách đó, kể cả khi đã đạt bằng `PostMessage`.
  6. Đo `measure-ram.ps1 -Label u23 -Zooms <ngưỡng>,1`, cùng N của `zoom-through` với `u22`; `-Label u23-near -Zooms <dưới ngưỡng>`; chạy lại bench của bước 1. `REPORT.md`: thêm cột `u23` vào bảng RAM; cổng 2 chấm lại theo số `u23`, ngưỡng ở Quyết định 5.
- **Hiệu năng**: PERF-U23-01; mỗi node thu gọn một phần tử, không shape chữ cho bảng ngoài khung nhìn.
- **Hành vi cũ phải giữ**: RG-U23-01, RG-U20-01; chọn, rê, kéo bảng (RG-U13-01, U17); nhánh có cột.
- **Phụ thuộc**: U22.
- **Không được làm**: node rỗng kèm layer painter; đổi `node_style`, `MIN_ZOOM`, `DETAIL_MIN_ZOOM`, cỡ card, minimap, cây `div` của nhánh có cột; mở vòng 2 của U11; thêm dependency, vá crate; sửa file test.
- **Test**: rust-tester viết trước, thêm vào `gt/tests/ram.rs`: case U23 b2, PERF-U23-01, RG-U23-01. Bước 1, 3–5 cần cửa sổ thật: kiểm bằng ảnh và bảng (a)–(f). Bước 6 là số đo và tài liệu: không unit test được.
- **Điều kiện dừng** ("Báo cho planner" kèm ảnh hay số, không tự đổi cách):
  - chọn, rê hay kéo khác bản `u22`: mất viền chọn, card đứng yên hay trễ khi đang kéo, sai thứ tự chồng, bấm không trúng bảng;
  - tên dài mất `…`, cắt khác ký tự, hay tràn khỏi card;
  - một cặp ảnh ở bước 4 lệch hơn mức chấp nhận;
  - API ở §API component không lấy được qua `gpui_kit`, hoặc phải thêm dependency;
  - phải đổi assert của test cũ.
- **Tiêu chí xong**: test pass, build hai kiểu không cảnh báo, bước 4 và (a)–(f) đạt hoặc đã ghi cho người dùng. Trung vị PWS của `u23` **so với `u22`**, không tính phần đã giảm ở U20: `fit` giảm ít nhất 2 MB; `zoom`, đỉnh `pan`, đỉnh `zoom-through` không cao hơn; `u23-near` không cao hơn `u22-near`. Trung vị `avgMs`, `p95Ms` của từng ca bench không chậm hơn mốc quá 10%. Thiếu một số → giữ code, "Báo cho planner" kèm bảng.
- **Kết quả đã nhận** (`97-rust-ui.md`; `fit`, `zoom`, `pan` đạt):
  - Bench `drag`: p95 KHÔNG ĐẠT so với mốc ở bước 1 (26,54 so 20,37 ms). Planner chấp nhận: đo xen kẽ cùng điều kiện, `u23` nhanh hơn `u22` ở cả 5 cặp, cả `avgMs` lẫn `p95Ms`. Không đo lại, không sửa code vì số này; verifier và reviewer không trả lại U23 vì nó. Độ mượt vẫn chấm ở 8c.
  - Đỉnh `zoom-through`: KHÔNG ĐẠT, 109,8 so 104,6 MB, vượt ngưỡng cổng 2 (109,2) 0,6 MB; 5 s sau khi dừng còn 93,6 so 94,8 MB. Đã tìm nguyên nhân (Q32 = B) mà chưa ra; người dùng chấp nhận đỉnh này và giữ cách vẽ mới (Q33 = A). Verifier và reviewer không trả lại U23 vì nó.

#### Làm nốt U23 (Q32; `bs-15`)
Chỉ `rust-ui`, không có test mới: phần sửa nằm trong `CompactCard` (riêng tư, cần cửa sổ thật), kiểm bằng ảnh và số đo; test cũ của U23 pass nguyên trạng. File sửa: `gt/src/erd/screen.rs`, `gt/REPORT.md`. Exe, script tạm và bản sao crate để trong scratchpad của phiên; CSV để ở `gt/out/u23/`.

Giả thuyết **chưa chứng minh**: mỗi card giữ một `ShapedLine` (khoảng 3 KB, tính tay) trong element arena, 2000 card khoảng 6 MB. Nó không giải thích được phần RAM trả lại sau khi dừng lăn, nên bước 10 phải ghi cả chuỗi số.

  7. Build release bản hiện tại, chép exe thành `u23.exe`. `u22.exe` của lượt trước còn trong scratchpad thì dùng lại; mất → bỏ `u22` khỏi bước 10, ghi vào log, không dựng lại mã cũ.
  8. **Bản A**, `CompactCard::element`: prepaint không làm gì và trả `()`; closure paint giữ `self`, gọi `shape_name` rồi `paint` với tên vừa shape. Gọi `shape_name` **trước** `with_content_mask` của card. Thân `shape_name`, `paint`, `padding`, `compact_card`, `node_renderer` giữ nguyên. Không dùng `Box<ShapedLine>`: thêm một cấp phát mỗi card có tên, mỗi khung hình. Build, chép thành `u23a.exe`.
  9. Kiểm bản A so với `u23`:
     - chụp lại bộ ảnh của bước 4 vào `gt/out/u23/after-a/`, so với `after/`: lệch ≤ 1 px, tên dài cắt cùng ký tự;
     - (b) và (f) của bước 5: giống `u23`;
     - bench `pan` ở `--zoom 0.49`, bản `--features measure` của hai bên, 3 cặp xen kẽ: trung vị `avgMs` của A không cao hơn quá 10%.

     Một mục không đạt → trả `element` về bản `u23` bằng `Edit`, dừng, "Báo cho planner".
  10. Đo bằng **bản sao** `measure-ram.ps1` trong scratchpad; không sửa script của repo. Bản sao khác bản gốc: không build, nhận đường dẫn exe, không chụp ảnh (ảnh làm tăng RAM), và ghi chuỗi số. Nhịp lăn 100 ms, N = 20, chờ 15 s và 5 s giữ nguyên.
      - Chuỗi số: ca `zoom-through` ghi mọi mẫu PWS của sampler và mọi nấc lăn theo cùng một đồng hồ, ra `gt/out/u23/zoom-series.csv` với cột `exe,run,ms,notch,zoom,pwsMb`. Mẫu lấy trong 5 s sau khi dừng ghi `notch` = 61. `zoom` tính từ hệ số mỗi nấc trong code, có chặn hai đầu; ghi `file:line` của hệ số vào log.
      - Số lần: 5 vòng, mỗi vòng chạy lần lượt từng exe, vòng sau đổi exe chạy đầu. `zoom-through`: `u22`, `u23`, `u23a`. `fit` và `pan`: `u23`, `u23a`.
      - Log có bảng: trung vị và khoảng min–max từng ca từng exe; với `zoom-through` thêm nấc, zoom, chiều lăn (vào hay ra) lúc đỉnh của từng lần, và PWS trung vị của từng exe ở mỗi vùng zoom: dưới 0,29; 0,29–0,5; từ 0,5; tách chiều vào và chiều ra.
  11. Chấm bản A:

      | Kết quả bước 10 | Việc làm |
      |---|---|
      | **Đạt**: đỉnh `zoom-through` trung vị ≤ 109,2 MB, **và** thấp hơn `u23` ở cả 5 vòng, **và** `fit`, đỉnh `pan` không cao hơn `u23` quá 0,5 MB | Giữ A, làm bước 12 |
      | **Không đạt**: thiếu một điều kiện, kể cả khi đỉnh có giảm hay đỉnh `u23` lần này cũng ≤ 109,2 | Làm bước 13 |
  12. Khi đạt: chạy `measure-ram.ps1 -Label u23a -Zooms 0.5,1` (script của repo). Đỉnh `zoom-through` ở lần này > 109,2 → coi là không đạt, sang bước 13. `REPORT.md`: thêm cột `u23a` vào bảng RAM; dòng cổng 2 và câu "Chưa tìm nguyên nhân" sửa theo số mới. Chỉ viết nguyên nhân là "`ShapedLine` giữ trong element arena" cho phần chênh giữa `u23` và `u23a`; đỉnh còn cao hơn `u22` thì ghi rõ còn bao nhiêu MB và phần đó chưa rõ nguyên nhân. Không đo lại `u23-near`: ca `zoom-through` luôn mở ở fit nên không phụ thuộc `-Zooms`.
  13. Khi không đạt, làm **đúng một** phép thử tách nguyên nhân rồi dừng:
      - chép crate (bỏ `target/`, `out/`) sang scratchpad, trong bản chép luôn đặt `name: None` cho card thu gọn, build với `CARGO_TARGET_DIR` riêng thành `u23n.exe`. Không sửa cây chính cho phép thử này;
      - đo `zoom-through` 5 vòng xen kẽ `u23a`, `u23n`, ghi thêm vào `zoom-series.csv`;
      - đọc kết quả: `u23n` thấp hơn `u23a` ở cả 5 vòng → phần chênh đó đến từ chữ của card; ngược lại → chữ không phải nguyên nhân, còn lại là `canvas`, quad hoặc lúc đổi giữa hai nhánh;
      - code: `fit` của A thấp hơn `u23` ở cả 5 vòng và **trung vị 5 vòng** của đỉnh `pan`, `zoom-through` không cao hơn trung vị `u23` quá 0,5 MB → giữ A; còn lại → trả `element` về bản `u23` bằng `Edit`;
      - `REPORT.md`: chỉ sửa câu "Chưa tìm nguyên nhân" thành điều đã đo được; không đổi kết luận cổng 2. "Báo cho planner" kèm hai bảng và đường dẫn CSV. Không thử cách sửa thứ hai: planner sẽ hỏi người dùng chọn chấp nhận, vẽ như cũ, hay tìm tiếp theo số vừa đo.
- **Kết quả đã nhận** (`101-rust-ui.md`): bước 7–11 và 13 xong, không làm bước 12.
  - Bước 11 KHÔNG ĐẠT: đỉnh `zoom-through` của A trung vị 109,1 MB (≤ 109,2) nhưng chỉ thấp hơn `u23` ở 3 trên 5 vòng. Bước 13: bỏ chữ trên card không làm đỉnh giảm ổn định; nguyên nhân còn lại chưa tách được (`canvas`, quad, hoặc lúc đổi nhánh).
  - Giữ A trong code (`fit` thấp hơn `u23` ở cả 5 vòng). Q33 = A: chấp nhận, không tìm nguyên nhân tiếp.

  14. Đo số cuối của bản đang có trong code, **không sửa code**: `measure-ram.ps1 -Label u23a -Zooms 0.5,1` (script của repo, để nguyên N = 20 và 3 lần; không đặt `CARGO_TARGET_DIR`), ra `gt/out/ram-u23a.csv`. Không đo lại `u23-near`, bench hay ảnh. Đo đúng một lượt, không đo lại để lấy số đẹp hơn. Ghi bảng trung vị và từng lần đo vào log.
  15. `REPORT.md`, chỉ sửa ba chỗ:
      - bảng RAM ở mục 3: thêm cột `u23a` sau `u23`, thêm `out/ram-u23a.csv` và chú thích "`u23a`: bản cuối, như `u23` nhưng tên bảng dựng lúc vẽ" vào đoạn mở đầu bảng. Cột cũ giữ nguyên;
      - đoạn "Dưới ngưỡng (zoom 0,49)" ngay dưới bảng: ghi số `u23` ở đó là của bản trước bản cuối; gọi "bản dựng tên bảng lúc vẽ" là `u23a`; thêm: 11 lần đo `u23a` có đỉnh 107,7–109,4 MB, 1 lần vượt 109,2 (`out/u23/zoom-series.csv`), các mẫu cách nhau khoảng 200 ms nên đỉnh thật có thể cao hơn. Giữ câu nói chưa tách được nguyên nhân;
      - dòng cổng 2 ở mục 1, theo Quyết định 5 và số của bước 14: "2000 bảng, bản cuối (`u23a`): lúc đứng yên cao nhất <số> MB PWS (<ca>), ngưỡng 109,2 MB (50% của 218,4 MB). Người dùng chốt chấm lúc đứng yên ngày 2026-12-30, sau khi xem số đo. Đỉnh khi pan <số> MB. Đỉnh khi zoom qua ngưỡng <số> MB, sát ngưỡng; trong 11 lần đo thêm có 1 lần vượt (109,4). Cách vẽ trước U23 có đỉnh khoảng 105 MB. Mục 3." Đỉnh trung vị ở bước 14 lớn hơn 109,2 → thay "sát ngưỡng" bằng "vượt ngưỡng <chênh> MB".

      Kết quả cổng 2 là ĐẠT khi số đứng yên cao nhất ≤ 109,2.
  - **Dừng, "Báo cho planner" kèm số**, chưa sửa `REPORT.md`: số đứng yên cao nhất > 109,2, hoặc đỉnh trung vị `zoom-through` > 110,7 (cao hơn mọi lần đã đo của `u23`, tức ngoài mức người dùng đã xem khi chấp nhận).
- **Xong khi**: bước 14, 15 xong; `s3b-check verify --only ui` ĐẠT (dùng kết quả ở `101-rust-ui.md` khi code không đổi từ đó), exe trong `gt/target/` là bản code cuối; người dùng đã thử chuột (a), (b), (d) trên exe này, sau khi đo xong. Không gọi `rust-tester` bổ sung: `CompactCard` cần cửa sổ thật (Quyết định 3), phần thuần đã có test U23 b2.
- **Dừng, báo BLOCKED**: máy khoá, hoặc PWS không đọc được. Không tắt process không do mình mở.
- **Kết quả bước 14, 15** (`104-rust-ui.md`): đứng yên cao nhất 93,3 MB, cổng 2 ĐẠT; đỉnh zoom trung vị 108,5 MB, 1 trong 3 lần vượt (110,4). Câu ghi thêm lần vượt này trong `REPORT.md` được giữ. Người dùng thử chuột (a), (b), (d): cả ba đạt. **U23 và M3 XONG.**

### Quy tắc chung U5–U9 (Q11, Q14, Q15)
- Phụ thuộc: U18 và lượt test bổ sung (log 63), đều đã xong; rồi task liền trước. Không chờ 8b, 8c. Mỗi file `gc/` làm đúng hình, trạng thái, phím của file React cùng tên theo `bs-4` câu 3; nền theo `gt/COMPONENTS.md`.
- `frontend/` đã đổi sau khi điều tra: `bs-3`, `bs-4` lệch đường dẫn, số dòng hay hành vi → file React hiện tại thắng. Chữ ký và luật logic: §Dữ liệu và chữ ký của U5–U9.
- Icon chưa có trong bộ asset (`AppAssets::load` trả `Err`) → thêm tên vào `icon_assets!` ở `gt/src/assets.rs`, không nhúng cả catalog. U6–U9: trước khi vẽ, đối chiếu icon mà các file React của task import với `default-icons.txt` của crate `gpui-kit-assets` 1.2.0; tên không có ở đó và chưa có trong `icon_assets!` thì thêm ngay trong task, ghi tên vào log.
- Test của mỗi task ở file mới riêng: `gt/tests/gallery_u5.rs`, `gallery_u6.rs`, `gallery_u7.rs`, `gallery_u8.rs`, `gallery_u9.rs`; U7 bước 5 ở `gallery_tabs.rs`. Test cũ không sửa, trừ đúng một test: `u16_b1_list_merges_both_sources_sorted_without_duplicates` ở `gt/tests/assets.rs`, vì nó đếm đúng bốn icon thêm nên thêm icon là fail. `rust-tester` viết lại nó **một lần** ở lượt bổ sung của U5, theo dòng U16 b1 ở §Case mới; `rust-ui` không sửa. Từ đó U6–U9 thêm icon không phải đụng test này.
- Thiết kế: đọc file React đó trước khi viết; kết quả đúng §Hợp đồng thiết kế, kể cả phần bọc `gpui-kit` (màu, bo góc, focus của kit phải bị token ghi đè). File React khác một dòng D → theo file React, ghi vào `gt/COMPONENTS.md`.
- Nguồn case: `rust-tester` chuyển mọi case về logic trong test React của component đó (`frontend/src/test/components/**`) thành test Rust, cộng bảng "Case mới" và `style` ở 2 theme, 3 cỡ. Phần vẽ, focus, animation không unit test được: kiểm bằng gallery.
- Mỗi task thêm mục của mình vào `gt/src/gallery/<section>.rs` và dữ liệu mẫu vào `gt/gallery-data.json` (khoá = `section`): đủ biến thể và trạng thái, chữ dài bị cắt, chữ Việt, Nhật. Mục chạy đúng ở 2 theme, 3 cỡ là tiêu chí xong chung.
- Không được làm: sửa `frontend/`, số đo U4, U11; thêm tính năng React không có; để chữ hiển thị cố định trong `gc/`.

### U5 — Component nhỏ và cửa sổ mẫu (R1)
- **Mục tiêu**: nhóm nút, hiển thị, ô nhập đơn giản và khung gallery.
- **File**: `gc/buttons/{loading,close_button}.rs`, `gc/display/{empty_state,status_dot,update_progress,warning_icon,profile_card}.rs`, `gc/inputs/{check_box_input,switch_input,select_input,tags_input,search_input,segmented_control,slider_input}.rs`, `gt/src/bin/erd-gpui-gallery.rs`, `gt/src/gallery/{mod,buttons,display,inputs}.rs`, `gt/gallery-data.json` (tạo); `gc/buttons/{action_icon,button}.rs`, các `mod.rs`, `gt/src/{lib,cli,assets}.rs`, `gt/src/theme/tokens.rs`, `gt/Cargo.toml` (sửa). `assets.rs`: thêm `Cable`, `Unplug` (`ProfileCard`) vào `icon_assets!`.
- **Bước thực hiện**:
  1. `cli.rs`: `parse_gallery` theo Hợp đồng; `Cargo.toml` thêm `[[bin]] erd-gpui-gallery`, `default-run = "erd-gpui-trial"`. Thanh trên cùng của gallery có thêm công tắc giảm chuyển động (`AppTheme.reduced_motion`).
  2. `loading.rs`: `LoadingState::{start() -> bool, finish()}`; `start` trả false khi đang chạy. `ActionIcon`, `Button` dùng nó cho callback bất đồng bộ; thêm `Group`, `GroupSection`.
  3. `update_progress.rs`: `progress_view(written: u64, total: u64) -> ProgressView { percent: Option<f32>, animated: bool }`.
  4. `search_input.rs`: `submit_value(&str) -> String`; `slider_input.rs`: `snap(value, min, max, step: f64) -> f64`; `tags_input.rs`: `add_tag`, `split_tags`, `typed_tags` và cách nối vào ô nhập theo Hợp đồng U5.
  5. `theme/tokens.rs`: thêm `status_on`, `status_off`, `warning_icon`; field cũ giữ nguyên. Các file còn lại: chỉ `style` và `render`, `status_dot` và `warning_icon` theo Hợp đồng U5. `ProfileCard` ở React chỉ còn `display/ProfileCard.module.css` (dùng ở `pages/s3/navbar/ConnectionProfileItem.tsx`, `pages/sql/navbar/DbProfileItem.tsx`): hình theo `bs-4.md:30` và file CSS đó, dữ liệu qua prop.
  6. Kiểm tay ô tìm của ERD trên bản build mới (`--tables 50`): ô rỗng → không có nút xoá; gõ chữ → nút hiện; bấm nút → ô rỗng, danh sách đủ bảng, con trỏ vẫn ở ô. Sai → sửa trong lượt này. Ghi kết quả từng điểm và ảnh vào log.
- **Hành vi cũ phải giữ**: RG-U5-01, RG-U5-02, RG-U5-03; `tools:erd-gpui-trial` vẫn chép đúng `erd-gpui-trial.exe`.
- **Test**: rust-tester, bước 1–5; lượt bổ sung sau log 65 thêm các dòng U5 "bổ sung" ở §Case mới và viết lại test `u16_b1_list_merges_*`. Bước 6 và việc nối `TagsInput` vào sự kiện của ô nhập không unit test được: cần cửa sổ thật, `rust-ui` thử tay trong gallery (gõ `one,two` rồi Enter → hai tag; dán `a, b` → hai tag; Backspace ở ô trắng → bỏ tag cuối) và ghi log.
- **Tiêu chí xong**: gallery mở được ba mục `buttons`, `display`, `inputs`; bước 6 đạt.

### U6 — FieldInput đủ loại, Combobox, modal, toast (R1)
- **Mục tiêu**: nhóm nhập liệu phức tạp và lớp nổi.
- **File**: `gc/inputs/combobox/{mod,combobox,clear_button,options}.rs`, `gc/layouts/app_toaster.rs`, `gc/modals/{mod,confirm_modal,date_time_picker_modal,export_profile_modal,import_password_modal}.rs`, `gc/modals/header/{mod,modal_header}.rs`, `gt/src/gallery/{combobox,modals}.rs` (tạo); `gc/inputs/field_input.rs`, `gt/src/theme/tokens.rs` (màu và chiều cao của `modalColors`, `modalLayout`), các `mod.rs`, `gt/src/assets.rs`, `gt/gallery-data.json` (sửa).
- **Nguồn React**: `FC/modals/confirm/ConfirmModal.tsx`, `FC/modals/dateTimePicker/DateTimePickerModal.tsx`, `FC/modals/header/ModalHeader.tsx`, `FC/modals/profileFile/{ExportProfileModal,ImportPasswordModal}.tsx`. File GPUI để phẳng trong `gc/modals/`, ghi ánh xạ vào `gt/COMPONENTS.md`.
- **Bước thực hiện**:
  1. `field_input.rs`: `FieldKind` đủ 12 loại của `FC/inputs/FieldInput.tsx`; `accepts(kind, &str) -> bool`, `shows_error(kind) -> bool`, `settle_number(&str) -> String`, `parse_color`, `color_text`, `settle_color`, `link_color` và cách nối vào ô nhập theo Hợp đồng U6. Nơi gọi `FieldInput::color` duy nhất là `gt/src/gallery/combobox.rs`, sửa theo chữ ký mới. Giữ nguyên `new`, `pill`, `cleanable`, `disabled`, `error`, `on_committed_change` và nút xoá của ô tìm ERD.
  2. `combobox.rs`: `ComboItem { name, value }`, `filter(&[ComboItem], &str) -> Vec<usize>`, `dropdown_width(content: f32, trigger: f32) -> f32`.
  3. `confirm_modal.rs`: `button_variants(danger: bool) -> (ButtonVariant, ButtonVariant)` (Cancel, OK). Hai modal mật khẩu: `validate_export`, `validate_import`, kết quả trả qua callback, chữ lỗi truyền qua prop.
  4. `date_time_picker_modal.rs`: tự vẽ lưới ngày vì docs `calendar` không nêu bản địa hoá; `month_grid(year: i32, month: u32, first_weekday: u32) -> [CalendarDay; 42]`, tên tháng và thứ truyền qua prop; giờ, phút, giây có danh sách thả; nút Today. Tính ngày bằng số học thuần, không thêm crate; thời điểm hiện tại truyền qua prop `now`. Đọc và ghi chuỗi: `parse_date_time`, `format_date_time` như `frontend/src/common/utils/dateTimeValue.ts`.
  5. `app_toaster.rs`: cấu hình đúng dòng AppToaster của `bs-4`.
- **Hành vi cũ phải giữ**: RG-U6-01, RG-U6-02; ô tìm của ERD kiểm tay lại như U5 bước 6.
- **Test**: rust-tester, bước 1–4; bước 5 kiểm bằng ảnh. Việc nối ô số cần cửa sổ thật: `rust-ui` thử tay trong gallery và ghi log (gõ `-1.5` từng phím → ô có `-1.5`; gõ `a` → không vào; gõ `-` rồi rời ô → ô rỗng; `007` rồi rời ô → `7`). Ô màu cũng thử tay: gõ `#f00` → ô màu đỏ, rời ô chữ vẫn `#f00`; gõ `zz` rồi rời ô → về `#ff0000`; chọn màu trong bảng → chữ đổi theo; kéo thanh trượt → chữ đổi theo, thanh không giật; xoá hết chữ → ô màu trống; ô khoá → không gõ, không mở được bảng; ảnh ở 3 cỡ.
- **Tiêu chí xong**: gallery mở được sáu `open` của task (`combobox` tới `toast`).

### U7 — Tab kiểu Chrome (R1)
- **Mục tiêu**: dải tab kéo đổi chỗ, cuộn ngang như `FC/tabs/`.
- **File**: `gc/tabs/{mod,tab_frame,fixed_tab,sortable_tab,sortable_tab_row,tab_drag_preview,tab_scroller,tab_const}.rs`, `gt/src/gallery/tabs.rs` (tạo); `gc/mod.rs`, `gt/src/gallery/mod.rs`, `gt/src/assets.rs`, `gt/gallery-data.json` (sửa).
- **Bước thực hiện**:
  1. `sortable_tab_row.rs`: `pick_slot(active, current: usize, drag: (f32, f32), rects: &[(f32, f32)]) -> usize` đúng thuật toán `SortableTabRow.tsx:63-91`, cặp số là (mép trái, mép phải), chi tiết ở §Dữ liệu và chữ ký của U5–U9, U7; `drag_started(dx: f32) -> bool` ở 5 px; `clamp_drag(left, width, min, max: f32) -> f32`.
  2. `sortable_tab.rs`: `key_action(key: &str, ctrl: bool, shift: bool) -> Option<TabAction>` với `TabAction { Select, MoveLeft, MoveRight }`.
  3. `tab_scroller.rs`: `scroll_step(current, target, dt_ms, tau_ms: f32) -> f32`, `overflows(content, view: f32) -> bool`, `keep_foot(..)`; giảm chuyển động → tới đích ngay. Đổi cỡ vùng nhìn → đưa tab đang chọn vào khung.
  4. `tab_frame.rs`: nhận `tab_ids`, `active_tab`, `leading` (đứng trước hàng tab, không cuộn theo), nội dung dưới dải và callback chọn, thêm, đóng, chuyển; nút "+" sau hàng tab; chân cong của tab đang chọn vẽ bằng path. `fixed_tab.rs`: như `FC/tabs/FixedTab.tsx`, cùng khung với `SortableTab`, không nút đóng, không kéo, đặt ở `leading`. Escape khi đang kéo trả tab về chỗ cũ.
  5. Sửa lỗi người dùng báo ở tab cố định "Đối tượng": (a) khi tab này không chọn và tab "Bucket 1" đang chọn, chỗ chân giữa hai tab sai; (b) khi tab này đang chọn, góc dưới bên trái không liền với khung nội dung. Nguyên nhân: `fixed_tab.rs:54` luôn vẽ chân trái; `tab_frame.rs:443` coi tab đầu hàng cuộn là sát mép khung dù đứng sau tab cố định. File: `gc/tabs/{sortable_tab,fixed_tab,tab_frame}.rs`, `gt/COMPONENTS.md`.
     - Thêm `TabPlace`, `has_left_foot`, `fixed_gap` theo §Dữ liệu và chữ ký của U5–U9, U7.
     - `fixed_tab.rs:54`: `left_foot` lấy từ `has_left_foot(TabPlace::Fixed, 0.0, 0.0, 0.0)`.
     - `tab_frame.rs:443`: `left_foot` lấy từ `has_left_foot(TabPlace::Row { after_fixed }, x, pos, metrics.foot)`; `after_fixed` là `leading` có giá trị, đưa vào `Ctx` khi dựng; `pos` là `state.pos`, cùng giá trị `clip_left` đang dùng.
     - `tab_frame.rs:290`: khoảng sau `leading` là `fixed_gap(gap)` thay cho `gap`.
     - Giữ nguyên `clip_left`, `corner_is_square`, `tab_drag_preview.rs` (hình tab đang kéo đã đúng luật của React). Chân trái của tab đầu sau tab cố định hiện đủ như tab giữa; React cắt phần tràn còn khoảng 1 px (`--chrome-spill-start`): ghi điểm khác này vào `gt/COMPONENTS.md`.
     - Build release, mở `--section tabs`, chụp ở 2 theme, 3 cỡ: tab cố định đang chọn → cạnh trái đi thẳng xuống khung; tab cuộn đầu đang chọn → chân trái cong, không đè lên chữ hay viền tab cố định; cuộn 30 tab đi → tab bị mép trái cắt không có chân; hai dải không có tab cố định → như trước khi sửa. Ghi ảnh và kết quả vào log, kèm mục "Người dùng cần thử"; kết quả của người dùng không chặn U9.
- **Hiệu năng**: PERF-U7-01: kéo qua 100 tab, thứ tự chỉ đổi khi `pick_slot` trả chỗ mới.
- **Hành vi cũ phải giữ**: RG-U7-01.
- **Test**: rust-tester, bước 1–3 và phần hàm thuần của bước 5 (`gt/tests/gallery_tabs.rs`); bước 4 và phần vẽ của bước 5 kiểm bằng ảnh.
- **Tiêu chí xong**: gallery có một `FixedTab` ở đầu và 30 tab: kéo, đóng, cuộn, thêm được; `FixedTab` đứng yên khi cuộn; hai lỗi (a), (b) của bước 5 không còn trong ảnh.

### U8 — DataGrid (R1)
- **Mục tiêu**: lưới ảo hoá, chọn vùng, sửa ô như `FC/display/dataGrid/`.
- **File**: `gc/display/data_grid/{mod,data_grid,selection,edit}.rs`, `gt/src/gallery/data_grid.rs` (tạo); `gc/display/mod.rs`, `gt/src/gallery/mod.rs`, `gt/src/assets.rs`, `gt/src/theme/tokens.rs`, `gt/gallery-data.json`, `gt/COMPONENTS.md` (sửa).
- **Bước thực hiện**:
  1. `selection.rs`: `GridSelection`, `to_tsv` theo §Dữ liệu và chữ ký của U5–U9.
  2. `edit.rs`: `GridEdit`, `GridPicker`, `key_action`, `should_save` theo cùng mục đó.
  3. `data_grid.rs`: hằng số `DataGrid.tsx:16-30`; `visible_range(offset, viewport, item: f32, count, overscan: usize) -> Range<usize>`, `should_load_more(..)`, `fit_width(measured, scale: f32) -> f32`, `clip(&str, usize) -> &str` cắt theo ký tự.
  4. Vẽ, **tự vẽ bằng phần tử `gpui`** (Quyết định 9), không bọc `DataTable`; `gpui-kit` chỉ dùng cho ô nhập, thanh cuộn, menu, tooltip. Sửa dòng `DataGrid` trong `gt/COMPONENTS.md` thành tự vẽ, và dòng `MongoGrid` nếu nó nhắc `DataTable`. Đủ các điểm sau, theo `DataGrid.tsx`, `useGridSelection.ts`, `useGridEdit.ts`:
     - header, cột số thứ tự đứng yên; hàng và cột đều chỉ dựng phần đang thấy (`visible_range` cho hàng, overscan 5; cột có bề rộng khác nhau, overscan 2); `tokens.rs` thêm `row_new`, `row_edited`;
     - kéo mép cột (tối thiểu 48), double click mép tự vừa, `fit_columns`;
     - kéo chọn gần mép lưới thì tự cuộn; ô con trỏ luôn được cuộn vào khung khi đi bằng phím;
     - ô đang sửa ghim lại khi cuộn khuất, con trỏ chữ ở cuối, rời ô thì lưu; Tab qua cuối hàng sang hàng kế, tới biên lưới thì dừng;
     - thêm hàng mới → cuộn về góc trên trái, mở ô (0, 0); số hàng mới giảm → bỏ chọn;
     - menu chuột phải rộng 12,5 rem: Copy, Copy with headers, khi sửa được thêm vạch ngăn, Set NULL, Delete (thành Restore khi mọi hàng đang chọn đều là hàng đã tải và đã xoá); cuộn lưới thì đóng menu;
     - ô có `GridPicker` và `can_pick` true hiện nút: `mouse_down` không làm ô nhập mất focus; bấm → đóng ô sửa, không lưu, gọi `on_pick` với chữ đang gõ.
  5. Gallery, mục `DataGrid`: lưới chính 100.000 dòng × 12 cột sinh trong code từ vài dòng mẫu của `gallery-data.json`, có NULL, chữ dài, Việt, Nhật, sửa được, có `GridPicker` ở một cột; lưới thứ hai 200 dòng × 100 cột để thử ảo hoá cột. Không ghi 100.000 dòng vào file JSON.
  6. Kiểm tay từng điểm của bước 4 trong gallery và ghi log đạt hay không từng dòng. Chạy một lần `erd-gpui-gallery --ready-file <file tạm>` bằng bản build thường (không feature `measure`), sau khi U19 thêm kiểm tra feature ở app chính: phải tạo được file. Exe đang bị cửa sổ khác giữ → build với `CARGO_TARGET_DIR` riêng, không tắt cửa sổ không do mình mở. Điểm chưa đạt hay chưa kiểm ở log 107: người dùng kiểm, theo danh sách "Người dùng cần thử" của log đó và của log bước 7.
  7. Gallery, mục `DataGrid`: thêm một hàng ba nút giữa dòng `editable_title` và lưới chính, dùng `Button` với `ButtonVariant::Gray` như `gt/src/gallery/modals.rs:176`, chỉ tác động lưới chính. Chỉ sửa `gt/src/gallery/data_grid.rs` và `gt/gallery-data.json`; không sửa `gc/`.
     | Khoá trong `data_grid` của JSON | Chữ | Khi bấm |
     |---|---|---|
     | `add_row` | `Thêm dòng mới` | qua `change`: chèn một hàng toàn `None`, đủ số cột, vào vị trí 0 của `new_rows` |
     | `remove_new_row` | `Bỏ dòng mới` | qua `change`: bỏ hàng ở vị trí 0 của `new_rows`; không có hàng mới thì không làm gì |
     | `fit_columns` | `Tự vừa mọi cột` | gọi `DataGrid::fit_columns` |

     Build lại exe release, mở `--section data_grid` một lần: thấy đủ ba nút, không lỗi. Log có mục "Người dùng cần thử" gồm lệnh mở và năm phép thử:
     - cuộn xuống và sang phải, bấm `Thêm dòng mới` → lưới về góc trên trái, hàng mới màu xanh ở đầu, ô (0, 0) đang mở, gõ được ngay;
     - đang sửa dở một ô của hàng đã tải, bấm `Thêm dòng mới` → chữ đang gõ được lưu đúng ô cũ (nay lùi một hàng), không vào hàng mới;
     - thêm hai hàng, Escape, chọn một vùng ô, bấm `Bỏ dòng mới` → mất một hàng mới, không còn ô nào được chọn;
     - bấm `Bỏ dòng mới` khi ô của hàng mới đang mở → ô đóng, không lỗi;
     - bấm `Tự vừa mọi cột` → mọi cột vừa chữ, cột chữ dài dừng ở 600, cửa sổ không đứng lâu.
- **Hiệu năng**: PERF-U8-01: 100.000 dòng × 100 cột, khung 800 px gồm header 32 px (vùng dòng 768 px) → tối đa 35 dòng được dựng (overscan 5), chi phí không theo tổng số dòng.
- **Test**: rust-tester, bước 1–3 (39 test có sẵn trong `gallery_u8.rs`) và phần bổ sung ở §Case mới; bước 4–7 cần cửa sổ thật nên kiểm bằng gallery. Không có `RG`: toàn code mới.
- **Tiêu chí xong**: `gallery_u8` và cả crate pass, `s3b-check verify --only ui` ĐẠT; gallery cuộn 100.000 dòng, chọn, copy, sửa được; mọi điểm của bước 4 có kết quả trong log hoặc kết quả người dùng kiểm tay (chậm nhất trước U10); `open` `grid_menu` hiện menu.

### U9 — Xem document (R1)
- **Mục tiêu**: `JsonDocumentList` và bộ `mongoView` Grid/Tree/JSON.
- **File**: `gc/display/json_list/{mod,json_document_list}.rs`, `gc/display/mongo_view/{mod,mongo_value,mongo_docs,expansion,mongo_grid,mongo_tree,mongo_document_view}.rs`, `gt/src/gallery/mongo.rs` (tạo); `gc/display/mod.rs`, `gt/src/gallery/mod.rs`, `gt/src/assets.rs`, `gt/gallery-data.json` (sửa). `serde_json` đã bật `preserve_order`, không đổi `Cargo.toml`.
- **Bước thực hiện**:
  1. `mongo_value.rs`: chuyển từng hàm export của `mongoValue.ts` sang snake_case trên `serde_json::Value`, giữ thứ tự khoá và kết quả. `Date` chỉ nhận ISO 8601; khác `Date.parse` thì ghi vào `gt/COMPONENTS.md`.
  2. `expansion.rs`, `mongo_docs.rs`: như `expansion.ts`, `useMongoDocs.ts`, dữ liệu vào qua prop, sửa trả qua callback; luật ở §Dữ liệu và chữ ký của U5–U9.
  3. `mongo_tree.rs`: `tree_rows(&MongoDocs, &Expansion) -> Vec<TreeRow>`; chọn nhiều, sửa tại chỗ, form thêm field. `mongo_grid.rs`: mở cột Document/Array, dùng `GridSelection` và `key_action` của U8.
  4. `json_document_list.rs`: hàng cao động, cỡ chữ truyền qua prop. `mongo_document_view.rs`: đổi ba chế độ, mở/đóng tất cả.
  5. `gallery/mongo.rs`: một hàng hai nút phía trên bộ xem, `Button` với `ButtonVariant::Gray`, nhãn để trong `gt/gallery-data.json`: `10.000 document` (thay dữ liệu bằng 10.000 document chỉ đọc sinh trong code), `Bỏ hết document` (dữ liệu rỗng). Mỗi document có `_id`, sáu field đơn (String, Int32, Double, Boolean, Date, Null) và một Document hai field, khoảng 400 byte JSON: mở hết ra 11 dòng một document, 110.000 dòng.
  6. Đo RAM theo mục Ngân sách RAM, bảng số ghi vào log. Vượt trần → tìm phần giữ bộ nhớ trong code U9 và sửa, đo lại; vẫn vượt sau một lần sửa → dừng, "Báo cho planner" kèm bảng số của cả hai lần.
- **Hiệu năng**: PERF-U9-01: 10.000 document đang đóng → `tree_rows` trả 10.000 dòng, không duyệt field con.
- **Ngân sách RAM** (Q34), cỡ lớn nhất 10.000 document. Mỗi trần là phần **tăng thêm** so với mốc: cùng exe, cùng mục `mongo`, đã bấm `Bỏ hết document`.
  | Trạng thái | Thao tác sau khi bấm `10.000 document` | Trần tăng thêm |
  |---|---|---|
  | đóng | đổi lần lượt Grid, Tree, JSON; mỗi chế độ cuộn tới cuối rồi về đầu; lấy số lớn nhất của ba chế độ | 25 MB |
  | mở hết | Tree, mở tất cả, cuộn tới cuối rồi về đầu | 60 MB |
  | sau khi đóng lại | tiếp trạng thái trên: đóng tất cả, cuộn tới cuối rồi về đầu | 35 MB |
  - Cách đo: exe `erd-gpui-gallery` bản release thường, `--section mongo`, theme sáng, cỡ medium; Private Working Set lấy và đổi ra MB như Quyết định 15, đọc theo process id. Thao tác xong đợi 15 giây rồi đọc. Mốc và từng trạng thái đo 3 lần, mỗi lần một process mới, lấy trung vị. Chỉ tắt process do mình mở. Máy khoá, không thao tác được cửa sổ → ghi BLOCKED.
- **Test**: rust-tester, bước 1–3; bước 4, 5 kiểm bằng gallery; bước 6 kiểm bằng bảng số trong log, không unit test được.
- **Tiêu chí xong**: mục `mongo` đổi được Grid, Tree, JSON và sửa được một giá trị; ba trạng thái RAM không vượt trần.

### U10 — Ảnh cặp đôi component và báo cáo (R1)
- **Mục tiêu**: so component GPUI với React (Q15).
- **File**: `gt/scripts/gallery.ps1`, `gt/scripts/react-gallery/{index.html,main.tsx,shot.mjs}`, `gt/report-images/components/*.png` (tạo); `gt/REPORT.md`, `gt/COMPONENTS.md`, `gt/scripts/README.md` (sửa).
- **Bước thực hiện**:
  1. `main.tsx`: render component React thật với `gt/gallery-data.json`, provider như `frontend/src/main.tsx:24-38`, i18n từ `frontend/src/locales/i18n.ts` (en), phông `getFontFamily('segoe-ui', 'en')`; nhận `?section=&open=&theme=`. Mục `data_grid` có hàng ba nút như U8 bước 7, mục `mongo` có hàng hai nút như U9 bước 5, để hai ảnh cùng bố cục; nút không cần chạy.
  2. `gallery.ps1`: chép `react-gallery/` và file dữ liệu vào `frontend/gallery-tmp/`, chạy Vite dev của `frontend/` ở cổng 5199, `shot.mjs` chụp `/gallery-tmp/index.html` bằng Playwright 1280x800, `deviceScaleFactor` bằng DPI máy; khối `finally` dừng đúng process đã mở và xoá `frontend/gallery-tmp/`. `s3b-check e2e` không có việc này nên gọi Playwright trực tiếp, ghi lý do vào log. Trang không nạp được → dừng, "Báo cho planner".
  3. Chụp cỡ medium, sáng và tối, 8 `section` và 7 `open`: 30 cặp, tên `<id>-<theme>-<react|gpui>.png`. Chụp thêm GPUI cỡ small, large vào `gt/out/`, xem từng ảnh: không vỡ, không chồng chữ.
  4. `REPORT.md` thêm mục cuối "Component dùng chung": bảng component, nền, kết quả từng dòng D1–D10 (đạt, hoặc điểm khác và sửa được hay không), ảnh; bảng không chuyển. Điểm khác sửa được bằng token hay kích thước → sửa trong `gc/` rồi chụp lại. Không sửa phần năm cổng.
- **Phụ thuộc**: U9.
- **Test**: không unit test được: script và ảnh; kiểm bằng 60 file ảnh và báo cáo.
- **Tiêu chí xong**: mọi component của `bs-3` câu 1 có dòng trong `gt/COMPONENTS.md`: đã chuyển, hoặc không chuyển kèm lý do; `git status` không còn `frontend/gallery-tmp/`.

## Task backend (go-backend)
### B1 — Mở ERD Rust từ app (R1, Q19–Q24)
- **Mục tiêu**: app biết có exe cạnh nó không, và mở exe đó với schema thật qua stdin.
- **File (tạo)**: `internal/modules/db/submodule_erd_rust_mng.go`, `internal/modules/db/erd_rust_windows.go`, `internal/modules/db/erd_rust_other.go`. **(sửa)**: `internal/modules/db/module.go`, `internal/handlers/db_handler.go`, `frontend/src/locales/<7 ngôn ngữ>/messages/ipcMessage.json`, bindings (chỉ qua `s3b-check bindings`).
- **Dùng lại**: `connMng.schemaMetadata` (`submodule_conn_mng.go:627`), `models.OpenErdInput` (`models/db/erd_input.go`), cặp file theo nền tảng và cách lấy thư mục exe của `native_windows.go:40-49`, `native_other.go`.
- **Bước thực hiện**:
  1. `submodule_erd_rust_mng.go`: hằng `erdRustExe = "erd-gpui-trial.exe"`; `submoduleErdRustMng` giữ `logger`, `connMng` và hai field hàm thay được trong test: `exePath func() (string, error)` (mặc định: thư mục của `os.Executable()` ghép `erdRustExe`), `start func(exe string, args []string, stdin []byte) error` (mặc định: `startErdRust`). `hasErdRust`: `exePath` không lỗi và `os.Stat` ra file thường → true; mọi trường hợp khác → `Body` false, không message.
  2. `openErdRust(ctx, input)`: không có exe → `DBE034`, dừng. Gọi `connMng.schemaMetadata` với `ProfileId`, `Database`, `Schema` của `input.Request`; thất bại → chuyển nguyên message của nó sang output, dừng. `json.Marshal(out.Body)` làm stdin. Tham số đúng thứ tự: `--schema-stdin <Schema> --theme <dark|light> --size medium`. `Marshal` hay `start` lỗi → `logger.Error` (lỗi, `profileId`; không ghi JSON) và `DBE034`. Đạt → `Body` true. Không giữ danh sách process, không khoá: mỗi lần gọi một process.
  3. `erd_rust_windows.go`: `startErdRust` dùng `exec.Command` (không `CommandContext`), `cmd.Stdin = bytes.NewReader(stdin)`, `SysProcAttr{CreationFlags: CREATE_NO_WINDOW}` (0x08000000), `cmd.Start()`, rồi `go cmd.Wait()`; `Wait` lỗi → `logger.Warn` với mã thoát. Không dùng job object. `erd_rust_other.go`: cùng chữ ký, không có `SysProcAttr`.
  4. `module.go`: field `erdRustMng`, tạo trong `NewModule` sau `connMng`; `HasErdRust`, `OpenErdRust`; hằng `DBE034`. `db_handler.go`: hai method theo §Hợp đồng, comment tiếng Việt như các method cạnh. Thêm `DBE034` vào 7 ngôn ngữ, chạy `s3b-check bindings`.
- **Hiệu năng**: `hasErdRust` chỉ một lần `os.Stat`, không đọc file. JSON không giải mã trong Go.
- **Hành vi cũ phải giữ**: RG-B1-01.
- **Phụ thuộc**: U12 (cờ dòng lệnh).
- **Không được làm**: sửa `OpenErd`, `submoduleErdMng`, `schemaMetadata`; ghi JSON ra file; đưa password, connection string vào tham số, biến môi trường hay log; thêm dependency.
- **Test**: go-tester, các dòng B1 ở §Case mới; dùng `newTableHarness` (`submodule_conn_mng_test.go:117-144`).
- **Tiêu chí xong**: test Go pass; `HasErdRust`, `OpenErdRust` có trong bindings.

## Task frontend (react-frontend)
### F1 — Mục menu "View ERD (Rust)" (R1, Q20, Q21, Q24)
- **Mục tiêu**: mục menu ngay dưới "View ERD", chỉ hiện khi "View ERD" hiện và app thấy exe.
- **File (sửa)**: `frontend/src/pages/sql/navbar/DbProfiles.tsx`, `frontend/src/locales/<7 ngôn ngữ>/pages/sql/sqlNavbar.json`.
- **Bước thực hiện**:
  1. `DbProfiles.tsx`: state `hasErdRust` (mặc định false). Effect chạy khi `menuErd` đổi từ `null` sang có giá trị: `callIPC(HasErdRust, [])`, đặt state bằng kết quả so với `true`; lỗi → false. Bỏ kết quả về sau khi menu đã đổi. `menuErd` là `null` → không gọi.
  2. `onClickMenuViewErdRust`: cùng thân với `onClickMenuViewErd` (`:224-233`), gọi `OpenErdRust`; phần dựng tham số chung tách thành một hàm trong component để hai mục luôn gửi giống nhau. Mục menu `{menuErd && hasErdRust && …}` đặt ngay sau mục "View ERD" (`:413-417`), icon `Network` 1rem, chữ `t('contextMenu.viewErdRust')`.
  3. Thêm `contextMenu.viewErdRust` vào 7 ngôn ngữ, cùng một chữ (tên riêng, không dịch), ngay sau `viewErd`.
- **Hành vi cũ phải giữ**: RG-F1-01, RG-F1-02.
- **Phụ thuộc**: B1 (bindings).
- **Không được làm**: toast thành công; đổi "View ERD"; hiện mục mới ở dạng mờ khi thiếu exe.
- **Test**: react-tester, các dòng F1 ở §Case mới.
- **Tiêu chí xong**: test pass, coverage dòng đã đổi ≥ 95%.

## Test
### Case mới
Tester: rust-tester, trừ dòng ghi tên khác.

| Task | Hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|
| U1 b2 | `cli::parse` | `[]` → đúng mọi giá trị mặc định; đủ tham số → đúng từng field; `--emit-sql`; số bảng 0, chữ, theme lạ, cờ thiếu giá trị, zoom `nan`/`inf`, `--bench` thiếu `--out`, `--out` thiếu `--bench` → lỗi |
| U1 b3–4 | `generate` | 1000 và 2000 bảng → đúng số cột, số FK trong khoảng; cùng seed → giống hệt; khác seed → khác; mọi FK trỏ tới bảng, cột có thật; `is_pk`, `is_fk`, `target_columns` theo Hợp đồng; đủ các dạng bảng đặc biệt; PERF-U1-01 |
| U1 b5 | `to_sql` | `CREATE` trước `ALTER`; schema dựng tay có `"` trong tên bảng, cột, FK → `""`; Unicode; FK nhiều cột một constraint, đúng thứ tự cột và hai hành động; bảng không PK; schema rỗng; đường dẫn không ghi được → lỗi |
| U2 b1–2 | `palette`, `nav`, `scales`, `radii`, `font_sizes`, `mix`, `fade`, `rem`, `even_px` | đọc `design.css` trong test: mọi màu `--ds-*` sáng, tối, nav bằng field cùng tên (`frost` chỉ so ba kênh màu, alpha 1); thang chữ 3 cỡ; bo md 9,625/11/12,375 px; `mix` với `t` 0, 1, 0,2, -1, 2; `fade` 0,08; `even_px` 31,5 → 32, 33 → 34 |
| U2 b3 | `AppTheme`, `kit_theme`, `apply_kit_colors` | giá trị mặc định; `shadow` luôn false; `radius`, `font_size` theo 3 cỡ; phông `Segoe UI`; từ `ThemeColor::default()`: mọi trường đã liệt kê đúng token ở 2 theme, trường khác (`scrollbar`, `overlay`) không đổi |
| U2 b4 | `style` của mọi component, `icon_color`, `press_scale`, `title_bar::height`, `is_truncated` | từng ô của hai bảng `style`, ở 2 theme; thứ tự ưu tiên (khoá thắng hover, chọn, lỗi); cao theo 3 cỡ; `pill`; nhấn → 0,95; `reduced_motion`, khoá, đang tải → 1; thanh tiêu đề 39/45/51, phóng to 38/44/50 px; chữ rộng hơn 0,5 và 0,6 px |
| U3 b1 | `build_graph` | FK 2 cột → 2 cạnh, 1 nhãn; hai đầu lệch số cột → lấy số nhỏ; bảng đích không có → bỏ; cột không có → `None`; FK tự trỏ; bảng không quan hệ; schema rỗng |
| U3 b2–3 | `node_size`, `row_center`, `bounds`, `layout_graph`, `check_layout` | kích thước node theo số cột (0, 1, 20) và 3 cỡ; `check_layout` với khung dựng tay cho từng loại lỗi, đúng 40 và 120 px → không lỗi; `generate(1000, 1)` với `LAYOUT_ENGINE` → `check_layout` rỗng, góc (0, 0); đồ thị rỗng; vòng A→B→A không treo; PERF-U3-01 |
| U3 b5–6 | `node_style`, `column_view`, `edge_style`, `edge_ends` | zoom 0,29 và 0,3; chọn và không chọn; PK, FK, vừa PK vừa FK, không khoá, NOT NULL; nhãn chỉ ở FK được chọn; chọn bảng → cạnh giữ kiểu thường; cột `None` |
| U3 b7–8 | `clamp_zoom`, `zoom_in`, `zoom_out`, `shows_minor_grid`, `minimap_size`, `visible_nodes`, `visible_edges` | 0,05 → 0,1; 3 → 2; phóng to ở 2, thu nhỏ ở 0,1 giữ nguyên; 0,29 và 0,3; node ngoài khung bị bỏ, chạm mép được giữ; cạnh cắt ngang khung mà hai đầu ở ngoài được giữ |
| U3 b9 | `fit`, `focus_table`, `focus_foreign_key`, `Selection` | mặc định `None`; zoom 0,1 → 0,3, zoom 1 giữ nguyên; hai bảng xa nhau hiện đủ trong khung; sơ đồ nhỏ → zoom không quá 1; FK tự trỏ |
| U3 b10 | `SearchIndex`, `ListRow::selection` | hoa thường, chữ Việt có dấu, chữ Nhật, khớp tên FK, dấu cách hai đầu; không khớp → hai dòng nhóm `count` 0; rỗng → tất cả đúng thứ tự; PERF-U3-02 |
| U4 b1 | `frame_intervals`, `summarize`, `scenario_name`, `write_json` | dãy đều, một khung chậm trong 600, một phần tử, dãy chưa sắp; rỗng → lỗi; 601 thời điểm → 600 khoảng; hai JSON đúng tên và thứ tự khoá ở §Dòng lệnh; đường dẫn không ghi được → lỗi |
| U11 b2 | `visible_rows` | (`node_top`, zoom, `view_height`, `columns`, cỡ): (0, 1, 1000, 200, medium) → `0..41`; (-1000, 1, 1000, 200, medium) → `40..82`; zoom 0,5 → `0..82`, zoom 2 → `0..20`; small → `0..47`, large → `0..36` (đều `node_top` 0); 5 cột → `0..5`; 0 cột, `node_top` 2000, `node_top` -5000 → rỗng; PERF-U11-01 |
| U11 b4 (chỉ khi tới bước 4) | `quantize_font` | 12 → 12; 12,1 → 12; 12,2 → 12,25; 0,05 → 0,25; hai zoom 1,000 và 1,005 với cỡ 12 → cùng giá trị |
| U11 b6a | `cli::parse` | `--positions a.json` → `Some`; `--frames b.json` kèm `--bench pan --out c.json` → `Some`; `--frames` không có `--bench` → lỗi; mỗi cờ thiếu giá trị → lỗi; `USAGE` có cả hai cờ |
| U11 b6a | `positions::parse_positions` | 3 bảng, thứ tự JSON khác thứ tự schema → `rects` theo thứ tự schema; toạ độ âm (-100, -50) → dời về góc (0, 0), khoảng cách giữa các bảng giữ nguyên; rộng, cao lấy từ `node_size`; `center`, `view` đọc đúng; `Err` khi: JSON hỏng, thiếu một bảng, thừa một bảng, trùng tên, cao lệch 1,5 px (lệch 0,9 px → đạt), `center` không có trong schema, `view.width` 0, `x` là `1e999` |
| U11 b6a | `trace::frame_trace` + `write_json` | 3 khung dựng tay → `gapMs`, `drawMs`, `presentMs` đúng tới 1e-6, khung đầu `gapMs` 0; JSON đúng khoá, đúng thứ tự ở §Dữ liệu và chữ ký của U11 |
| U11 b8 | `canvas::appearance` | `Light`, `Dark` → `minimap_show_edges` là `false` |
| U11 b8 | `chrome::toolbar_height` | `Medium` → 53; mỗi cỡ bằng `2 * rem(size, 0.5) + even_px(rem(size, 2.25)) + 1` |
| U11 b8 v2 (chỉ khi vòng 2 được mở) | `card::header_text`, `card::row_top` | `medium`: `header_text(256, 1)` → (8, 240); `header_text(128, 0.5)` → (4, 120); rộng 10, zoom 1 → bề rộng 0. `row_top(0, 1)` → 32, `row_top(3, 1)` → 104, `row_top(3, 0.5)` → 52; ở 3 cỡ, `row_top(n) + rem(size, 1.5) * zoom / 2` bằng `row_center(Some(n), size) * zoom` (cạnh đúng hàng); so tới 1e-3 |
| U11 b8 v2 (chỉ khi vòng 2 được mở) | `card::row_cells` | `medium`, (rộng, zoom, chữ kiểu) → (`key_x`, `name_x`, `name_width`, `type_x`, `type_width`): (256, 1, 50) → (8, 38, 154, 198, 50); (256, 1, 200) → (8, 38, 108, 152, 96); (128, 0.5, 25) → (4, 19, 77, 99, 25); chữ kiểu 0 → `type_width` 0, `type_x` 248; (40, 1, 50) → `name_width` 0, `type_width` 9,6; `small`, `large` theo công thức; so tới 1e-3 |
| U11 b8 v2 (chỉ khi vòng 2 được mở) | `edge::labelled_edges` | FK 2 cột và FK 1 cột: chọn FK 2 cột → đúng 1 chỉ số, là cặp cột đầu; chọn FK kia → chỉ số của nó; hai FK cùng cặp bảng → chỉ FK được chọn; `None`, `Table(0)`, FK không có cạnh, đồ thị rỗng → rỗng |
| U12 b1 | `cli::parse` | `--schema-stdin public` → `Some("public")`; tên có dấu cách, Unicode giữ nguyên; thiếu giá trị → lỗi; kèm `--emit-sql` → lỗi; `USAGE` có cờ này |
| U12 b2 | `from_metadata` | 2 bảng 1 FK → đúng `Table`, `Column`, `ForeignKey`; `view: true` → bỏ; `pk` 0, 1, 2 → `is_pk` false, true, true; `notNull` lấy từ dữ liệu; `is_fk` theo `source_columns`; hai hành động `NoAction`; `refSchema` khác schema → `target_table` = `"other.users"`; `refSchema` rỗng → tên bảng trần; `refColumns` rỗng → `target_columns` rỗng, `build_graph` không panic; schema không có trong JSON, `schemas` rỗng → `Schema::default()`; JSON hỏng, chuỗi rỗng → `Err`; PERF-U12-01 |
| U13 b1 | `pointer::press` | đủ năm dòng của bảng ở §Dữ liệu và chữ ký của U13, mỗi dòng "bất kỳ" thử cả `shift` false và true; dòng "mọi phần khác" thử `Node`, `Port`, `Edge`, `EdgeLabel`; `IDLE_MODE` là `Hand` |
| U13 b1 | `pointer::is_click` | cùng điểm → true; lệch ngang 5 → true; 5,01 → false; (3, 4) → true; (4, 4) → false; toạ độ âm, kéo ngược chiều → như nhau |
| U13 b1 | `press` + engine không cửa sổ | `CanvasEngine::default()`, `sync` với store 2 bảng, đặt mode do `press` trả về: nền, `Hand`, nhấn rồi kéo 100 px → viewport dời theo hướng kéo, lệch không quá 5 px so với 100, vị trí bảng và lựa chọn không đổi; nền, Shift, `Custom`, kéo → viewport, bảng, lựa chọn không đổi |
| U15 b3–4 | `layout_graph`, bảng rời | 1031 bảng, 0–20 cột xen kẽ, không cạnh → rộng/cao của `bounds` từ 0,8 đến 3, `check_layout` rỗng, góc (0, 0); mọi FK tự trỏ → như không cạnh; 1 bảng → (0, 0) |
| U15 b2, b4 | `layout_graph`, nhiều nhóm | 340 nhóm 3 bảng (chuỗi) và 11 bảng rời; 500 nhóm 2 bảng → tỉ lệ 0,8 đến 3, `check_layout` rỗng, khung bao của hai nhóm bất kỳ không giao nhau, trong mỗi chuỗi x tăng theo hướng cạnh như RG-U15-01; chỉ số bảng của các nhóm xen kẽ nhau → kết quả vẫn đúng thứ tự bảng; hai lần gọi → bằng nhau; PERF-U15-01 |
| U15 b2 | `layout_graph`, bảng trung tâm | 600 bảng 4 cột cùng trỏ tới một bảng → tỉ lệ 0,8 đến 3, `check_layout` rỗng; vòng A→B→C→A → không lỗi |
| U15 b1 | `arrange::shelf` | rỗng → rỗng; một khối → (0, 0); 4 khối 100×100, `gap` 0 → 2 hàng 2 cột; khối rộng hơn mọi hàng → không treo, một mình một hàng; cao khác nhau → khối cao nhất ở (0, 0), kết quả theo thứ tự đầu vào; mọi cặp cách nhau ≥ `gap` theo một trục |
| U15 b1 | `arrange::wrap_layers` | cao đúng 2400 → không đổi; tầng 3 bảng cao 1000, khe 40 → 2 cột (2 bảng, 1 bảng), cột cách nhau 120, tâm dọc 0; một bảng cao 3000 → một cột, không treo; hai tầng → mọi cột của tầng trái nằm bên trái tầng phải, thứ tự y trong tầng giữ nguyên |
| U16 b1 | `AppAssets::load` | `icons/zoom-in.svg`, `icons/zoom-out.svg`, `icons/table-2.svg`, `icons/spline.svg` → `Ok(Some)`, bắt đầu bằng thẻ svg, không rỗng (ca đầu, fail với bộ mặc định); `path()` của mọi `FullIcon` và `IconName` dùng trong `gt/src/` (tester liệt kê bằng grep lúc viết) → `Ok(Some)`; `list("")` chứa mọi đường dẫn của bộ mặc định và cả bốn icon, đã sắp xếp, không trùng, mọi đường dẫn load được `Ok(Some)`, số icon thêm ngoài bộ mặc định ≤ 60 (chặn nhúng cả catalog); không so bằng đúng danh sách |
| U17 b1 | `pointer::hand_cursor` | `Canvas`, `Node` × `OpenHand`, `ClosedHand` → `Some(PointingHand)`; `Canvas`, `Node` × `Arrow`, `PointingHand`, `Crosshair` → `None` |
| U18 b1 | `canvas::lens_frame` | panel (0, 0, 176, 120). Lens 2×2 tâm (88, 60) → (80, 55, 16, 10); lens 2×2 sát từng góc trong bốn góc → 16×10 nằm trọn trong panel thụt 2 px, ví dụ góc trên trái (2, 2, 16, 10); lens 30×6 → rộng 30, cao 10, giữ tâm; lens 4×20 → rộng 16, cao 20; panel đặt ở (500, 300) → kết quả dời đúng bằng đó; panel 12×8 → khung 8×4 ở (2, 2); panel 4×4, panel rỗng, NaN, vô cực → `None`; so tới 1e-3 |
| B1 b1 (go-tester) | `hasErdRust` | có file cạnh exe (thư mục tạm) → true; không có → false; đường dẫn là thư mục → false; `os.Executable` lỗi → false |
| B1 b2 (go-tester) | `openErdRust` | fake `start` nhận đúng exe, tham số `--schema-stdin public --theme dark --size medium`, stdin giống từng byte JSON native trả; `Dark` false → `light`; gọi 2 lần → `start` chạy 2 lần; native lỗi → message của `schemaMetadata` giữ nguyên, `start` không chạy; profile chưa nối → như trên; không có exe → `DBE034`, native không được gọi; `start` lỗi → `DBE034`; tham số và log không chứa password của profile |
| B1 b3 (go-tester) | `startErdRust` | chạy chính exe test ở chế độ helper: helper nhận đủ 5 MB từ stdin; huỷ ctx của lời gọi → helper vẫn chạy tới hết; exe không tồn tại → lỗi |
| B1 b4 (go-tester) | `DbHandler.HasErdRust`, `OpenErdRust` | chuyển đúng input, trả nguyên output của module |
| F1 b1–2 (react-tester) | `DbProfiles` | có exe: mục "View ERD (Rust)" ngay sau "View ERD" ở schema PostgreSQL và database MySQL; không exe → không có; `HasErdRust` lỗi → không có; `HasErdRust` không được gọi khi menu không có "View ERD"; bấm → `OpenErdRust` với đúng `request`, `dark` true/false theo theme, `OpenErd` không được gọi |
| F1 b3 (react-tester) | i18n | 7 ngôn ngữ có `contextMenu.viewErdRust` = `View ERD (Rust)` |
| U5 b1–2 | `parse_gallery`, `LoadingState` | mặc định `buttons`; đủ 8 section, 7 open; section, open, theme, size lạ hay thiếu giá trị → lỗi; `start` hai lần → true, false; sau `finish` → true |
| U5 b1–2, 5 | `AppAssets::load` | `path()` của mọi icon dùng trong `gc/`, `gallery/` → `Ok(Some)` (U6–U9 lặp lại ca này cho icon mới của mình) |
| U5 b5 | `style` của component mới | 2 theme, 3 cỡ, mọi `VisualState`: màu, bo góc, cỡ đúng D1–D7 |
| U5 b3–4 | `progress_view`, `submit_value`, `snap`, `add_tag` | 50/100 → 50; total 0 → `None`, animated; `" a "` → `a`; ngoài biên → min, max; tag trắng, trùng → không thêm |
| U5 b2, b4 bổ sung | `LoadingState::default`, `split_tags`, `typed_tags`, `add_tag` | `default()` bằng `new()`; `add_tag` với `a,b` → một tag `a,b`; `split_tags`: `one,two` → hai tag; ` a , ,b,` → `a`, `b`; `a,A` → `a`; trùng với tag đang có → bỏ; không có dấu phẩy → một tag; rỗng → như cũ. `typed_tags`: chữ không có dấu phẩy, rỗng, `,`, ` ,`, `,a` → `None`; `one,` → `Some([one])`; `,a,` → `Some([a])`; `one,two` → `Some([one, two])`; chỉ tag trùng → `Some` với danh sách cũ |
| U5 b5 bổ sung | `palette`, `status_dot::style`, `warning_icon::style` | 2 theme, 3 cỡ: `status_on`, `status_off`, `warning_icon` đúng bảng Giá trị token; `error` false → `bg` `status_on`, true → `status_off`; `warning_icon` có `fg` đúng màu của theme; `height` `rem` 0,625 và `rem` 1 |
| U6 b1–2 | `accepts`, `shows_error`, `filter`, `dropdown_width` | số nhận `-1.5`, từ chối `a`; pin, color → false; rỗng → tất cả; không khớp → rỗng; 100/200 → 200 |
| U6 b1 bổ sung | `accepts`, `settle_number` | `Number` nhận `-`, `.`, `-.`, `1.`, `-1.`, `.5`, `-.5`, `007`; từ chối `+1`, `1e5`, `1,5`, `1 `, `１`, `-1.5.`. `settle_number`: rỗng, `-`, `.`, `-.` → rỗng; `-1.5` → `-1.5`; `007` → `7`; `-007` → `-7`; `1.50` → `1.5`; `.5` → `0.5`; `-.5` → `-0.5`; `1.`, `-1.` giữ nguyên; `007.` → `7.`; `0.1234567890123450` giữ nguyên |
| U6 b1 màu | `parse_color`, `color_text`, `settle_color` | `parse_color`: `#f00`, `f00`, `#FF0000`, `ff0000`, `#f00f`, `#ff0000ff` → cùng `color_text` là `#ff0000`; `#ff000080` → `#ff000080`; rỗng, `#`, `##f00`, `#ff`, `#ff000`, `zz`, `#+f+f+f`, ` #f00`, `đỏ`, `rgb(255,0,0)` → `None`. `color_text`: `#000000`, `#ffffff`, `#3b82f6` đọc rồi ghi lại không đổi. `settle_color`: `f00`, rỗng, `  ` giữ nguyên dù `picked` là gì; `zz` với `picked` đỏ → `#ff0000`, với `None` → rỗng |
| U6 b3 | `button_variants`, `validate_export`, `validate_import` | true → Gray, Red; false → Red, Green; rỗng → `Required`; 7 ký tự → `TooShort`, 8 → đạt, 8 chữ Nhật → đạt, 7 emoji → `TooShort`; hai ô khác nhau → `confirm` là `Mismatch`; ngắn và khác nhau → cả hai lỗi; `include_secret` false, ô rỗng → không lỗi |
| U6 b4 | `month_grid`, `parse_date_time`, `format_date_time` | tháng 2/2028 có ngày 29, tuần từ thứ hai, đủ 42 ô, ô ngoài tháng `in_month` false; tháng 1 và 12 sang năm khác; sửa ngày giữ dấu ngăn, phần lẻ giây, offset cũ; chữ không đọc được → `None`; mọi case của hai hàm này trong `frontend/src/test/common/utils/dateTimeValue.test.ts` |
| U7 b1 | `pick_slot`, `drag_started`, `clamp_drag` | phủ 49% → giữ, 50% → đổi; quay lại chênh < 0,2 → giữ; 4 px → false, 5 → true; vượt hai biên; PERF-U7-01 |
| U7 b2–3 | `key_action`, `scroll_step`, `overflows`, `keep_foot` | Space, Enter; Ctrl+Shift+Left/Right; phím khác → `None`; `dt` 0 → đứng yên, lớn → tới đích; `keep_foot`: `gap` 0 và `2 × inset` → `tab_left - 2 × inset - 1`; `gap` âm hoặc lớn hơn → giữ `left`; `left` vượt `content - view` → kẹp trước khi tính |
| U7 b4 | `style` của `FixedTab`, `SortableTab` | cùng chiều cao, lề, cỡ chữ; mọi case về logic của `FixedTab.test.tsx` |
| U7 b5 | `has_left_foot`, `fixed_gap` (`gallery_tabs.rs`) | lỗi (b): `Fixed` với `x` 0, `x` bằng `foot`, `x` lớn, `pos` 0 và 50 → `false`; lỗi (a): `after_fixed` true, `x` 0, `pos` 0 → `true`; `pos` 0,5 → `true`; `pos` 0,6 và `x` nhỏ hơn `foot` → `false`; `pos` 50 với `x` âm → `false`, `x` bằng `foot` → `true`; `fixed_gap`: 4 → 6, 5 → 8, 0 → 0 |
| U8 b1 | `GridSelection` | click, Shift giữ anchor, Ctrl, kéo, mũi tên ở biên, mũi tên đầu tiên → (0, 0); chọn cột, hàng; click lại hàng duy nhất → bỏ chọn; chuột phải trong và ngoài vùng; số dòng giảm dưới con trỏ → bỏ chọn; TSV có và không header, NULL, giá trị có tab, xuống dòng, dấu `"` |
| U8 b2 | `key_action`, `should_save`, `GridEdit::can_edit` | F2, Ctrl+0, Delete, gõ chữ, Ctrl+chữ → `None`, `process` → mở ô rỗng; trong ô: Enter, Escape, Tab, Shift+Tab; ô gốc NULL chưa gõ → không lưu, đã gõ rồi xoá hết → lưu rỗng; giá trị không đổi → không lưu; `can_edit`: hàng đã xoá → false, hàng mới và hàng đã tải khác → true, kể cả khi có hàng mới đứng trước. `can_pick` false → không có nút: kiểm bằng gallery |
| U8 b3 | `visible_range`, `should_load_more`, `fit_width`, `clip` | còn 10 dòng → true, đang tải → false, đã xin ở cùng `loaded` → false; 48 và 600 là biên; cắt chữ Nhật không panic; PERF-U8-01 |
| U8 b3 bổ sung | `data_grid::style` | 2 theme, 3 cỡ: đủ các field theo Hợp đồng U8 khi không có trạng thái; `selected` → chỉ `bg` đổi; `focused` → chỉ `border`, `border_width` đổi; cả hai → cộng dồn; `hovered`, `disabled`, `loading`, `error` → như không có trạng thái |
| U8 b4 token | `palette` | 2 theme: `row_new`, `row_edited` đúng bảng Giá trị token |
| U9 b1 | `mongo_value` | đủ 20 kiểu BSON; biên Int32, Int64; `parse_input` sai → `None`; `set_at`, `remove_at` giữ thứ tự khoá |
| U9 b2 | `Expansion`, `MongoDocs` | mở tất cả rồi đóng một id; `apply` ghi ô đúng, trả lỗi đầu tiên; chữ rỗng với kiểu khác String → không ghi, không lỗi (`None`); sửa về giá trị gốc → `DocChanges` mang nguyên chuỗi gốc; `_id` của hàng đã tải → không sửa được; hàng xoá → không sửa được; `add_field`: tên trắng, tên bắt đầu `$` → `Name`, trùng → `Exists`, giá trị sai → `Value`; `remove_fields` bỏ qua phần tử mảng và gốc; sửa nhiều hàng một lần → một `DocChanges` đủ các hàng; không đổi gì → rỗng |
| U9 b3 | `tree_rows` | đóng, mở lồng nhau, mảng rỗng, JSON hỏng → một dòng không mở được; hàng mới đứng trước; dòng thêm field đứng sau con của Document; không sửa được → không có dòng thêm; PERF-U9-01 |
| U19 b2 | `check_measure` | `bench` có, `ready_file` có, cả hai × `can_measure` false → `Err` đúng câu ở §Dòng lệnh; true → `Ok`; không cờ đo × cả hai → `Ok` |
| U20 b1 | `shows_minor_grid` | 0,29 → false; `MINOR_GRID_MIN_ZOOM` là 0,3 → true; giữa 0,3 và `DETAIL_MIN_ZOOM` → true trong khi `node_style` còn `compact` |
| U20 b2 | `shows_header_text` | 3,99 → false; 4,0 → true; 0 → false; `font_sizes(size).sm * 0.1` → false và `font_sizes(size).sm * DETAIL_MIN_ZOOM` → true ở cả 3 cỡ |
| U20 b4 | `DETAIL_MIN_ZOOM`, `node_style`, `focus_table` | hằng lớn hơn 0,3 và ≤ 0,6; ngay dưới hằng → `compact`, đúng hằng → không; `focus_table` từ 0,1 → đúng hằng, từ 1 → giữ 1 |
| U21 b2 | `merge_minimap` | rỗng → rỗng; một node 3×2,5 ở toạ độ lẻ; nhỏ hơn 1 px → đúng 1 ô; hai node chồng nhau; hai node kề cạnh cùng chiều cao → 1 hình; 10 node cùng cột xếp sát → 1 hình; hình chữ L → 2 hình; khe 1 px → 2 hình; gốc `panel` khác (0, 0); node vắt qua mép → cắt, nằm hẳn ngoài → bỏ; NaN, vô cực, cỡ 0 → bỏ; `panel` rỗng → rỗng. Với `generate(300, 1)` đã xếp và thu vào 176×120: tập ô phủ bằng đúng tập ô của từng node tô riêng, không hình nào chồng nhau, kết quả sắp theo `y` rồi `x` |
| PERF-U21-01 | `merge_minimap` | `generate(2000, 1)` + `layout_graph`, thu vừa 176×120, mỗi node tối thiểu 3×2,5 → tối đa 1000 hình (in số thật); bản release ≤ 1 ms, lần nhanh nhất trong 5 |
| U22 b1–b3 | `Schema`, `generate`, `from_metadata` | tên rỗng, 23 byte, 24 byte, chữ Nhật, có `"` → giữ nguyên từng byte; `generate(50, 1)` gọi hai lần bằng nhau; cột FK đọc từ JSON vẫn có `is_fk` |
| U22 b4 | `to_sql` | schema có FK nhiều cột, tên có `"` → đúng danh sách cột, thứ tự, quote |
| U22 b5 | `build_graph`, `column_view` | nhãn chỉ ở cặp cột đầu và bằng tên FK; tên cột có và không có dấu bằng đúng chuỗi cũ |
| PERF-U22-01 | `Column`, `generate` | `size_of::<Column>()` ≤ `2 * size_of::<String>() + 8`; `perf_generate.rs` giữ ngưỡng cũ |
| U23 b2 | `compact_card` | zoom 0,1 và ngay dưới `DETAIL_MIN_ZOOM` × 3 cỡ × 2 theme × chọn, không chọn, `bounds` có gốc khác (0, 0) và gốc âm: từng field của 3 quad đúng bảng ở §Dữ liệu và chữ ký của U23, đúng thứ tự; chọn → viền quad 2 dày `14 * zoom`, không chọn → `5 * zoom`; header không cao hơn card |
| PERF-U23-01 | `compact_card` | `generate(2000, 1)`, mỗi bảng một lần gọi ở zoom 0,1: đúng 6000 quad; bản release ≤ 1 ms, lần nhanh nhất trong 5 |

### Test hồi quy
| Mã | Tester | Hành vi cũ → assert |
|---|---|---|
| RG-U11-01 | rust-tester | `parse(&[])` và mọi tổ hợp cờ cũ: `positions`, `frames` là `None`, field khác như cũ |
| RG-U11-02 | rust-tester | `appearance(Light)`, `appearance(Dark)` sau khi chuyển file: `default_edge_labels` `false`, `ui_scale` `Some(1.0)`, `lock_simplified_lod_size` `true`, `theme.surface.background` là `palette(mode).page`, `theme.edges.selected` là `palette(mode).accent` |
| RG-U11-03 | rust-tester | Chỉ khi vòng 2 được mở. Với `generate(50, 1)` và mỗi lựa chọn (`None`, từng bảng, từng FK): `labelled_edges` trùng đúng tập cạnh có `edge_style(..).show_label` là `true`; `build_graph` vẫn gán `label` cho cặp cột đầu của mọi FK. Test hiện có của `node_style`, `column_view`, `visible_rows`, `quantize_font` pass nguyên trạng |
| RG-U12-01 | rust-tester | `parse(&[])`: `schema_stdin` là `None`; `--emit-sql` một mình vẫn đọc được |
| RG-U13-01 | rust-tester | Engine không cửa sổ, mode ban đầu `IDLE_MODE`, đổi sang mode của `press(Some(Node))` ngay trước khi nhấn: kéo bảng → chỉ bảng đó dời, viewport không đổi; click bảng → bảng được chọn. Với `press(Some(Edge))`: click đường nối → cạnh được chọn |
| RG-U13-02 | rust-tester | `press(Some(MiniMap), _)`: `background` false, `mode` `Hand` (minimap không bao giờ bỏ chọn); `press(Some(Canvas), _)`: `background` true (click nền còn bỏ chọn). Phần chạy thật: (e), (g) ở U13 bước 5 |
| RG-U15-01 | rust-tester | Một nhóm nhỏ giữ đúng bố cục cũ: chạy `layout_graph` hiện nay với 6 bảng nối nhau (chuỗi 4 bảng, 2 bảng rẽ nhánh từ bảng thứ hai) ở `Medium`, ghi 6 `Rect` vào test trước khi có code U15; sau U15 lệch ≤ 1 px. Test `u3_b2_*`, `u3_b3_*` pass nguyên trạng |
| RG-U15-02 | rust-tester | Đường `--positions`: test hiện có của `parse_positions` pass nguyên trạng. Phần chạy thật: `relayout` có vị trí vẫn không gọi `layout_graph` (reviewer đọc diff, `screen.rs:138-141` không đổi) |
| RG-U16-01 | rust-tester | Mọi đường dẫn trong `gpui_kit::assets::Assets.list("")`: `AppAssets.load` trả đúng từng byte như `Assets.load`. Đường dẫn rỗng → `Ok(None)`; `icons/khong-co.svg` → `Err`, như `Assets` |
| RG-U17-01 | rust-tester | `hand_cursor` với `Port`, `Edge`, `EdgeLabel`, `MiniMap` và `part` là `None`, mỗi loại × `Arrow`, `OpenHand`, `ClosedHand`, `PointingHand`, `Crosshair` → `None` (con trỏ của kit giữ nguyên). Test U13 pass nguyên trạng |
| RG-U18-01 | rust-tester | Khung đã đủ lớn thì không vẽ thêm: `lens_frame` với lens đúng 16×10, 22×13, lens bằng panel → `None`. Test hiện có của `minimap_size`, `appearance` pass nguyên trạng |
| RG-U5-01 | rust-tester | `parse` với `[]` và từng cờ cũ trả `Args` như trước; `parse` vẫn từ chối `--section`, `--open`. Phần chạy thật: `tools:erd-gpui-trial` chép đúng `erd-gpui-trial.exe`, exe mở cửa sổ ERD (`rust-ui` ghi log) |
| RG-U5-02 | rust-tester | `style`, `press_scale` của `ActionIcon`, `Button` khi không tải: test U2 hiện có pass nguyên trạng, 2 theme, 3 cỡ |
| RG-U5-03 | rust-tester | `icons/zoom-in.svg`, `zoom-out.svg`, `table-2.svg`, `spline.svg` vẫn load được sau khi thêm icon; RG-U16-01 pass nguyên trạng |
| RG-U6-01 | rust-tester | `field_input::style` ở mọi `VisualState`, 2 theme, 3 cỡ trả như trước. Phần chạy thật: nút xoá của ô tìm ERD như U5 bước 6 |
| RG-U6-02 | rust-tester | Mọi trường `Palette` và token có trước U6 giữ nguyên giá trị ở 2 theme, 3 cỡ: test U2 hiện có pass nguyên trạng |
| RG-U7-01 | rust-tester | Dải không có tab cố định: `has_left_foot(Row { after_fixed: false }, x, pos, foot)` bằng `x >= foot` với `x` âm, 0, ngay dưới `foot`, bằng `foot`, lớn hơn, ở `pos` 0 và 50; `gallery_u7.rs` pass nguyên trạng |
| RG-U19-01 | rust-tester | `parse` với từng cờ đo trả `Args` như trước (không tự từ chối); test hiện có của `cli.rs`, `bench.rs`, `trace.rs`, `positions.rs` pass nguyên trạng ở cả `cargo test` và `cargo test --features measure` |
| RG-U20-01 | rust-tester | `node_style` ở zoom 0,1 và 1, chọn và không chọn, 2 theme: màu nền, header, viền và độ dày 1,5 / 3 / 5 / 14 như cũ |
| RG-U20-02 | rust-tester | `shows_minor_grid` ở 0,1, 0,29, 0,3, 1, 2 trả false, false, true, true, true như cũ |
| RG-U21-01 | rust-tester | Test minimap hiện có trong `erd_canvas.rs`, `erd_pointer.rs` (`minimap_size`, `appearance`, `lens_frame`, `press` ở minimap) pass nguyên trạng; `MINIMAP_MERGE_MIN` là 300. Phần chạy thật: ảnh (d), (f) ở U21 bước 5 |
| RG-U22-01 | rust-tester | Trước khi có code U22, ghi vào test độ dài và một giá trị băm viết tay (FNV-1a) của `to_sql(&generate(200, 1))`; sau U22 bằng đúng số đó. Test của `schema_sql.rs`, `metadata.rs`, `erd_graph.rs`, `cli_inputs.rs`, `erd_style.rs` giữ mọi assert |
| RG-U23-01 | rust-tester | Test hiện có của `node_style`, `shows_header_text`, `node_size`, `visible_rows`, `quantize_font`, `hand_cursor` và RG-U13-01 pass nguyên trạng. Phần chạy thật: cặp ảnh ở U23 bước 4, (a)–(f) ở bước 5 |
| RG-B1-01 | go-tester | `OpenErd`, `TakeErdRequests`: test hiện có của `submoduleErdMng` và handler pass nguyên trạng |
| RG-F1-01 | react-tester | `HasErdRust` trả false → danh sách mục menu của schema, database, profile y như trước; "View ERD" vẫn gọi `OpenErd` với đúng tham số cũ |
| RG-F1-02 | react-tester | `HasErdRust` trả true → menu không có "View ERD" (profile chưa nối, database của PostgreSQL) cũng không có mục mới |

- Test cũ phải pass nguyên trạng: toàn bộ, trừ các dòng dưới.
- Test cũ được phép sửa theo plan:
  - U20: test của `node_style`, `focus_table` trong `gt/tests/` đang ghi số 0,29 / 0,3 làm ngưỡng hiện cột: thay số bằng `DETAIL_MIN_ZOOM` (và giá trị ngay dưới nó), giữ nguyên điều được assert. Test của `shows_minor_grid` không sửa.
  - U22: chỉ đổi kiểu, không đổi điều được assert. `fixtures/mod.rs`, `metadata.rs`, `schema_sql.rs`: `.to_string()` khi dựng schema → `.into()`, hàm phụ `strings`, `names` trả `Vec<SharedString>`, `String::as_str` → `|n| n.as_str()`. File test khác chỉ sửa dòng báo lỗi kiểu.
  - `gt/tests/gallery_u8.rs`: bỏ dòng tắt và thêm case (đã xong, log 106).
  - `gt/tests/gallery_u9.rs`: siết một assert theo §Thứ tự chạy mục 5a.
  - Hai dòng dưới không đổi assert nào.
  - `gt/tests/cli.rs`: hai chỗ dựng `Args` bằng literal thêm field mới với giá trị `None` (U11 thêm `positions`, `frames`; U12 thêm `schema_stdin`).
  - `frontend/src/test/pages/sql/navbar/DbProfilesErd.test.tsx`, `DbProfilesFilter.test.tsx`: factory mock của dbhandler thêm `HasErdRust`, `OpenErdRust`; `callIPC` mock trả `false` khi được gọi với `HasErdRust`.

## Checklist verifier
- [ ] `s3b-check verify --only ui` có dòng của `tools/erd-gpui-trial` và PASS (không nhận kết quả bỏ qua).
- [ ] `git diff --stat` so với staging chỉ có `tools/erd-gpui-trial/**`, `sprints/sprint-23/`, `memory/`, các file ghi ở mục File của U12, B1, F1, bindings sinh lại và test của chúng; `git status` không hiện `target/`, `out/`, `build/bin/`, exe của PresentMon.
- [ ] `go tool wails3 task tools:erd-gpui-trial` chép được exe vào `build/bin/`; lệnh ở case "chạy thật" của U12 mở đúng cửa sổ.
- [ ] Log U13 có kết quả đủ (a)–(i) của bước 5; dòng không tự kiểm được thì có kết quả người dùng kiểm tay.
- [ ] Log U14 có 4 ảnh góc header ở zoom 2; log U15 có ảnh Fit view 1000 và 2000 bảng là khối hai chiều, kèm số PERF-U3-01, PERF-U15-01.
- [ ] Log U16 có 2 ảnh đủ icon và cỡ exe trước, sau; log U17 có kết quả (a)–(g), dòng không tự kiểm được thì có kết quả người dùng xem; log U18 có 8 ảnh thấy khung minimap và ba kiểm thêm.
- [ ] `gc/` không có `use crate::erd` hay `use crate::schema`; mã màu (`rgb(`, `rgba(`, `hsla(`, `#rrggbb`) chỉ có trong `gt/src/theme/`; `gt/src/` không gọi `shadow` ngoài `shadow = false`, không gradient, không độ đậm chữ ngoài 400 và 600.
- [ ] Mọi số trong `REPORT.md` có dòng CSV hoặc JSON tương ứng ghi trong log U4 hay U11; cổng 1 chấm đúng ngưỡng của U11; không còn code đo tạm của U11 bước 1, 7 và 8 (`grep -rn ERD_OFF gt/src` rỗng).
- [ ] Chỉ khi vòng 2 được mở: log của U11 bước 8 vòng 2 có số pixel khác cho đủ các cặp ảnh ở điểm 1; điểm 2 hoặc 3 bị bỏ thì log ghi lý do kèm cặp ảnh.
- [ ] Sau 8c (kiểm trước đó, khi 8b, 8c chưa chạy → ghi `CHƯA ĐO`, branch chưa được ship): bảng "Mượt hơn React" lấy số hai bên cùng buổi, cùng máy, cùng cách đo, 5 lần, màn hình 60 Hz; `measure-smooth.ps1 -Analyze` trên bản chép của thư mục lần đo ra đúng số trong bảng, không lần nào không hợp lệ.
- [ ] Mở gallery ở 8 mục, 2 theme, 3 cỡ: không lỗi; đủ 30 cặp ảnh.
- [ ] Log U5 và U6 có kết quả ba điểm về nút xoá của ô tìm ERD.
- [ ] M3: ở `gt/`, `cargo test --locked --features measure` pass; exe bản thường với `--ready-file` thoát mã 1 đúng câu; log U19–U23 có bảng PWS `before`, `u19`, `u20`, `u21`, `u22`, `u23`, `u23a` đủ ca `fit`, `zoom`, `pan`, `zoom-through`, khớp số trong `REPORT.md`; dòng cổng 2 ở mục 1 của `REPORT.md` (tên mốc, số chấm, câu về đỉnh `pan` và `zoom-through` so với ngưỡng) lấy từ cột `u23a` của bảng RAM, chấm theo Quyết định 5, ghi rõ đỉnh zoom sát hay vượt ngưỡng và có lần vượt; log U21 có ảnh gốc, ảnh (a)–(f) và số hình gộp; log U23 có cặp ảnh trước/sau, kết quả (a)–(f), `u22-near`, `u23-near` và bench trước/sau; log "Làm nốt U23" có hai bảng của bước 10 khớp `gt/out/u23/zoom-series.csv`, cặp ảnh `after`/`after-a`.
- [ ] Trước ship: `gallery_u8.rs` không còn `#![cfg(any())]`; mọi điểm của U8 bước 4 và năm phép thử của bước 7 có kết quả trong log hoặc kết quả người dùng kiểm tay.
- [ ] Log sửa U7 bước 5 có ảnh ở 2 theme, 3 cỡ: tab cố định đang chọn, tab cuộn đầu đang chọn, dải đã cuộn, hai dải không có tab cố định.
- [ ] Log U9 có bảng RAM: mốc và ba trạng thái ở 10.000 document, 3 lần mỗi dòng; phần tăng thêm không vượt trần ở U9 §Ngân sách RAM.

## Verify Playwright
| Case | Yêu cầu | Thao tác chính → kết quả phải thấy | Cách chạy | Docker profile |
|---|---|---|---|---|
| VF-ERG-01 | R1 (Q20) | Không có `erd-gpui-trial.exe` cạnh server: chuột phải vào schema của PostgreSQL → có "View ERD", không có "View ERD (Rust)" | auto-ui | db |
| VF-ERG-02 | R1 (Q21–Q23) | Sau `tools:erd-gpui-trial`: chuột phải vào schema → "View ERD (Rust)" ngay dưới "View ERD"; bấm hai lần → hai cửa sổ có đúng bảng của schema; đóng app → hai cửa sổ còn | manual | db |
| VF-ERG-03 | R1 (Q24) | App ở theme tối, bấm mục mới → cửa sổ ERD Rust tối, cỡ medium; theme sáng → cửa sổ sáng | manual | db |

## Checklist review
- Giao diện đúng D1–D10 và giống file React cùng tên; điểm khác nào cũng có dòng trong `gt/COMPONENTS.md` hoặc `REPORT.md`.
- Bản thử không nằm trong bản cài, bản portable hay workflow; không đổi dependency của app. Máy không có `erd-gpui-trial.exe` cạnh app thì app chạy như trước, không thêm mục menu.
- B1: JSON chỉ đi qua stdin; dòng lệnh, log không có password, connection string hay nội dung schema; process con không gắn với ctx của lời gọi.
- Báo cáo không kết luận quá số đo; U5–U10 không đổi phần năm cổng.
- U11: kịch bản bench không đổi so với U4; node chỉ dựng hàng trong khung nhìn, cạnh vẫn bám đúng hàng.
- U11 bước 8: mọi chỗ đổi thứ `Toolbar`, `Sidebar` hiển thị đều notify đúng view đó hoặc `window.refresh()`; không closure nào cập nhật `Screen` khi `Sidebar` đang được cập nhật.
- U11 bước 8 vòng 2 (chỉ khi được mở): card vẽ cùng thứ tự lớp, màu, cỡ chữ với cây `div` cũ và không vẽ ra ngoài `bounds`; nhãn trong `store` luôn khớp `Selection` sau `select`, đổi theme, đổi cỡ; log có số pixel khác của từng cặp ảnh.
- U13: `pick_detail` gọi trước `set_tool_mode`; đặt lại `IDLE_MODE` chỉ sau khi engine đã nhận sự kiện thả; không đổi mode khi chuột di chuyển.
- U15: gom cạnh vào nhóm bằng một lượt duyệt; `layout_graph` cho cùng kết quả ở mọi lần gọi (không lặp theo thứ tự của `HashMap`); nhánh có `--positions` không đổi.
- U16: `AppAssets` không nuốt lỗi của `Assets`; không nhúng cả catalog icon.
- U17: lớp đặt con trỏ không có listener, không chặn chuột; `held` về `None` ở mọi đường thả chuột, kể cả thả ngoài cửa sổ; không có Win32 trong `gt/src/`.
- U18: lớp phủ chỉ vẽ khi `lens_frame` có giá trị; không giữ vùng đang xem của sơ đồ cũ sau khi dựng lại.
- U19: `measure_run.rs` là bản chuyển nguyên văn; bản thường không còn đường nào kéo feature `profiler` vào (`cargo tree -e features`). U20: số RAM trong báo cáo đo trên bản thường, ngưỡng chọn đúng luật ở Quyết định 15.
- U21: buffer được xoá ở mọi đường thoát của lớp phủ; dưới 300 bảng không có resolver; không giữ `borrow_mut` khi gọi hàm của kit. U22: không còn `.to_string()` hay `String::from` thừa trên tên của schema; `Cargo.toml`, `Cargo.lock` không đổi.
- U23: chữ và quad nằm trong content mask của card; `truncate_line` chỉ chạy khi tên rộng hơn chỗ; không shape tên của bảng ngoài khung nhìn; cây `div` của nhánh có cột không đổi; báo cáo không cộng mức giảm của `bs-13` vào số của U20. Sau "Làm nốt U23": giữ bản A thì prepaint không giữ `ShapedLine`; `REPORT.md` không ghi nguyên nhân rộng hơn điều đã đo; không còn code của phép thử `u23n`.
- Hàm `render` không tính layout, không tìm kiếm, không cấp phát theo tổng số bảng hay số dòng.
- Không được đổi: ERD hiện tại (`OpenErd`, `ERD/`), các DLL, `test-env/`, installer. App chỉ đổi đúng các file ghi ở B1, F1 và `Taskfile.yml` của U12.

## Tiêu chí xong của branch
- Bảng "Mượt hơn React" đạt đủ sáu ô theo ngưỡng ở Quyết định 13, đo ở 8c sau U10; chưa đạt thì chưa ship (Q30 = B).
- Menu "View ERD (Rust)" mở được schema thật; mọi RG pass.
- Bản thử mở được 1000 và 2000 bảng, thao tác đủ như U3; test của crate pass; `REPORT.md` chấm đủ năm cổng; giao diện đúng §Hợp đồng thiết kế ở 2 theme, 3 cỡ.
- RAM (M3): U19–U23 đạt tiêu chí của task, trừ mốc `fit` của U21 (thiếu 0,1 MB, đã chấp nhận, xem U21) và p95 `drag` của U23 (đã chấp nhận, xem U23). Đỉnh `zoom-through` của U23 đã được người dùng chấp nhận (Q33); cổng 2 chấm lúc đứng yên (Quyết định 5) theo số `u23a`.
- `gc/` có đủ component chuyển được và ảnh cặp đôi.
- Mục `chờ người dùng` và ảnh cặp đôi giao người dùng ở bước UAT.
