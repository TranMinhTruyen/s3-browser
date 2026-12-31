# Plan SP-23/erd_gpui_trial (R1)

- Câu trả lời liên quan: Q1 = A, Q2 = B, Q3 = A, Q4 = A, Q5 = A, Q11–Q15, Q16 = B (một branch, đủ mọi task U), Q17–Q20, Q21–Q25 = A, Q27 = A, Q35 (thay Q30): review và ship trước, đo 8b/8c sau, Q34 = B, Q29 (thay Q26, Q28): chỉ cần mượt ở 60 Hz, vẫn so với React, đo ở màn hình 60 Hz. Q36–Q41 (M4): kết quả ở `plan.md`.
- Thư viện UI: GPUI Kit (không dùng egui). Crate: `tools/erd-gpui-trial/`, ngoài `rust/`, nên task của crate là `U` của `rust-ui`; test do `rust-tester` viết ở `tools/erd-gpui-trial/tests/`. Menu trong app: B1 (`go-backend`), F1 (`react-frontend`).
- Hợp đồng dùng chung cần đọc thêm: không có. Viết tắt: `gt/` = `tools/erd-gpui-trial/`, `gc/` = `gt/src/gc/`, `ERD/` = `frontend/src/pages/erd/`, `FC/` = `frontend/src/components/`, `bs-N` = `investigation/bs-N.md`.

## Thứ tự chạy
1. XONG. Phần đo: U1 → U2 → U3 → U4. Mỗi task: `rust-tester` viết test trước (fail), `rust-ui` làm cho pass.
2. **Cổng dừng** (Q13): U4 chấm cổng 1 và 5 `KHÔNG ĐẠT`, đã hỏi người dùng. Cổng 5 không chặn nữa (Q17, Quyết định 7); cổng 1 phải sửa trước (Q18).
3. **U11**: bước 1–7, bước 8 vòng 1 và sửa script theo 60 Hz đã xong. 8b, 8c là việc nợ sau ship (mục 6); trước khi người dùng mở lại phép đo, không agent nào đo hai bên hay sửa code vì độ mượt. Giữ `MIN_ZOOM` 10%.
4. Menu và lỗi người dùng báo: U12–U18, B1, F1 đã xong (log 29–33, 53–62), người dùng đã kiểm tay.
5. Phần component, **làm ngay**, không chờ mục tiêu "mượt hơn React": U5 → U6 → U7 → U8 → U9 → U10, tuần tự, không task nào chạy song song (chung `gt/src/gc/mod.rs`, `gallery/`, `COMPONENTS.md`, `assets.rs`). U5–U9: `rust-tester` viết test rồi `rust-ui` code; test của task sau chỉ viết khi code của task trước đã xong, vì test chưa biên dịch được làm hỏng lượt `cargo test`. U10 chỉ `rust-ui`. Kết quả phần này không đổi kết luận năm cổng.
   a–c. XONG: test U7 bước 5 và siết `u9_b2_apply_empty_text_is_only_a_value_for_string` (log 112); U7 bước 5 (log 114); U9 (log 115), U10 (log 118, 119).
   d. XONG: U7 bước 6 (log 132), U9 bước 7, 8 (log 127, 132, 137), U8 bước 8 a–g (log 139–143). **Còn lại, làm trước verifier ở mục 6**: người dùng xem lại mục `data_grid`, dòng thêm trường của U9 bước 8 và kéo tab (U7 bước 6h).
   **Giảm RAM (M3)**: U19–U23 đã xong.
   **Kiểu kính trong gallery (M4)**, làm trước verifier ở mục 6: U24 đã có code → U25 làm lại theo Solis → U26 → U27, tuần tự; `rust-tester` sửa test của U25 và U26 trong một lượt trước U25, rồi `rust-ui` code từng task, **không mở app**, đóng theo [kinh.md](erd_gpui_trial/kinh.md) §Đóng task → U28 (`rust-ui`): một đợt mở app cho mọi thử tay, ảnh, RAM, CPU của U24–U27 theo [dot-cuoi.md](erd_gpui_trial/dot-cuoi.md). Luật vượt ngưỡng và U27 bước 9 áp ở đợt đó. Xong U28: người dùng xem gallery với `--glass sample`.
6. **Ship trước, đo sau** (Q35): mọi task đã xong, trừ 8b và 8c của U11 bước 8 → ghi nợ vào `REPORT.md` → verifier → reviewer → ship. Chưa đo 8b, 8c **không phải thiếu sót**: không trả lại branch, không để PR draft vì nó.
   - **Việc nợ**: 8b (khoảng 9 phút), 8c (45–65 phút), và mục tiêu "Mượt hơn React" (Quyết định 13, chấm ở 60 Hz theo Q29) **chưa đạt**: lần đo duy nhất, ở 120 Hz và trước khi sửa vòng 1, không đạt 6/6 ô; bản hiện tại chưa đo.
   - **Ghi nợ** (`rust-ui`, chỉ sửa chữ, làm trước verifier): `gt/REPORT.md`, ngay dưới tiêu đề "Mượt hơn React (U11, bước 6d)", thêm đúng đoạn sau, giữ nguyên phần còn lại của mục: "**Còn nợ, chưa đạt.** Mọi số của mục này đo ở 120 Hz, trước khi sửa vòng 1 của U11 bước 8. Bản hiện tại chưa được đo so với React. Còn phải làm: đo thu hẹp (8b) và chấm cuối (8c) ở màn hình 60 Hz, ngưỡng một nhịp 16,7 ms. Người dùng chốt ngày 2026-12-31: ship trước, bổ sung số đo sau."
   - Orchestrator nêu đủ việc nợ này trong báo cáo sprint (`report.md`) và mô tả PR; không ghi là đạt hay đã xong.
   - Khi người dùng mở lại phép đo: 8b → 8c của U11 bước 8, theo phần "Người dùng chuẩn bị" ghi ở bước đó, trên code đã ship. Không đạt → "Báo cho planner": planner mở vòng 2 khi đúng điều kiện của nó, hoặc tìm nguyên nhân khác; sửa xong đo lại từ 8a.

Branch tách từ `staging`, không phụ thuộc branch nào của sprint.

## Hiện trạng và bảng tác động
- Bản thử là process riêng (`investigation/R1.md` §1.3, §1.4). App chỉ bị chạm bởi menu (`bs-5`):

Bảng symbol bị chạm, rủi ro và `RG`: [tac-dong.md](erd_gpui_trial/tac-dong.md).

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

13. **Mục tiêu "mượt hơn React"** (yêu cầu 2026-12-29), chấm riêng, không thay ngưỡng cổng 1. Đo sau ship (Q35, §Thứ tự chạy mục 6), không chặn U5–U10, review hay ship; tới khi có số 8c thì mục tiêu này là chưa đạt:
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
16. **Kiểu kính (M4)**: một global `GlassMode` chỉ gallery đặt, component hỏi `glass::active(cx)`; không thêm trường vào `AppTheme`, nên ERD luôn đi đường cũ. Mỗi khung vẽ kính bằng một `canvas`, không theo hàng, ô, node. Số, cách vẽ, ngân sách: [kinh.md](erd_gpui_trial/kinh.md).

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
| `erd-gpui-gallery [--section <id>] [--open <id>] [--theme ..] [--size ..] [--glass off\|sample] [--still] [--ready-file <file>]` | cửa sổ mẫu 1280x800; mặc định `buttons`, kính `off`; trong cửa sổ đổi được mục, theme, cỡ, kính |

JSON bench: `{"tables":2000,"columns":75000,"scenario":"pan","zoom":0.1,"frames":600,"avgMs":16.7,"p95Ms":17.0,"maxMs":17.1,"visibleTables":449}`. JSON ready: `{"tables":2000,"columns":75000,"startToReadyMs":0,"layoutMs":0}`; của gallery: `{"section":"buttons"}`. Tham số sai → cách dùng ra stderr, mã thoát 2.

`section`: `buttons`, `display`, `inputs`, `combobox`, `modals`, `tabs`, `data_grid`, `mongo`. `open`: `combobox`, `confirm`, `date_time`, `export_profile`, `import_password`, `toast`, `grid_menu`, `mongo_add`, `mongo_edit` (hai id cuối: U9 bước 7).

## Task
Mọi task đã có code, trừ U26–U28. `rust-ui` làm U, `go-backend` làm B1, `react-frontend` làm F1. Tester `rust-tester`, trừ B1 `go-tester`, F1 `react-tester`; U10, U14, U28 không có test.

| Mã | Tên | File | Phụ thuộc | Trạng thái |
|---|---|---|---|---|
| U1 | Crate và bộ sinh schema (R1) | [U1.md](erd_gpui_trial/U1.md) | không | XONG |
| U2 | Theme và component ERD cần (R1) | [U2.md](erd_gpui_trial/U2.md) | U1 | XONG |
| U3 | Sơ đồ ERD (R1) | [U3.md](erd_gpui_trial/U3.md), [hop-dong](erd_gpui_trial/U3-hop-dong.md) | U2 | XONG |
| U4 | Đo và báo cáo (R1) | [U4.md](erd_gpui_trial/U4.md) | U3 | XONG |
| U11 | Tìm và sửa nguyên nhân zoom chậm (R1, Q18) | [U11.md](erd_gpui_trial/U11.md), [hop-dong](erd_gpui_trial/U11-hop-dong.md), [do](erd_gpui_trial/U11-do.md), [buoc8](erd_gpui_trial/U11-buoc8.md), [vong2](erd_gpui_trial/U11-vong2.md) | U4 | XONG vòng 1; nợ 8b, 8c; vòng 2 chưa mở |
| U12 | Nhận schema thật qua stdin và lệnh build chép exe (R1, Q19, Q22) | [U12.md](erd_gpui_trial/U12.md) | U11 bước 1–5 | XONG |
| U13 | Kéo nền để di chuyển canvas (R1) | [U13.md](erd_gpui_trial/U13.md) | U3, U12 | XONG |
| U14 | Bo góc nền header của thẻ bảng (R1) | [U14.md](erd_gpui_trial/U14.md) | U15 | XONG |
| U15 | Xếp sơ đồ thành khối (R1) | [U15.md](erd_gpui_trial/U15.md) | U3 | XONG |
| U16 | Icon của nút zoom và thanh bên (R1) | [U16.md](erd_gpui_trial/U16.md) | U14, U15 | XONG |
| U17 | Con trỏ bàn tay khi rê và kéo (R1) | [U17.md](erd_gpui_trial/U17.md) | U13, U16 | XONG |
| U18 | Khung vùng đang xem trên minimap (R1) | [U18.md](erd_gpui_trial/U18.md) | U15, U17 | XONG |
| U5 | Component nhỏ và cửa sổ mẫu (R1) | [U5.md](erd_gpui_trial/U5.md) | U18 | XONG |
| U6 | FieldInput đủ loại, Combobox, modal, toast (R1) | [U6.md](erd_gpui_trial/U6.md) | U5 | XONG |
| U7 | Tab kiểu Chrome (R1) | [U7.md](erd_gpui_trial/U7.md), [buoc6](erd_gpui_trial/U7-buoc6.md) | U6 | XONG; người dùng thử 6h |
| U8 | DataGrid (R1) | [U8.md](erd_gpui_trial/U8.md), [hop-dong](erd_gpui_trial/U8-hop-dong.md), [buoc8](erd_gpui_trial/U8-buoc8.md) | U7 | XONG; người dùng xem lại bước 7, 8f |
| U9 | Xem document (R1) | [U9.md](erd_gpui_trial/U9.md), [hop-dong](erd_gpui_trial/U9-hop-dong.md), [buoc7-8](erd_gpui_trial/U9-buoc7-8.md) | U8 | XONG; người dùng xem lại bước 8 |
| U10 | Ảnh cặp đôi component và báo cáo (R1) | [U10.md](erd_gpui_trial/U10.md) | U9 | XONG |
| U19 | Profiler chỉ ở bản đo, script đo RAM (R1, M3) | [U19.md](erd_gpui_trial/U19.md) | U18 | XONG |
| U20 | Bỏ tên bảng không đọc được, cột hiện muộn hơn (R1, M3) | [U20.md](erd_gpui_trial/U20.md) | U19 | XONG |
| U21 | Minimap vẽ gộp (R1, M3) | [U21.md](erd_gpui_trial/U21.md) | U20 | XONG |
| U22 | Chuỗi của schema dùng `SharedString` (R1, M3) | [U22.md](erd_gpui_trial/U22.md) | U21 | XONG |
| U23 | Card thu gọn vẽ bằng quad (R1, M3) | [U23.md](erd_gpui_trial/U23.md) | U22 | XONG |
| U24 | Mốc RAM, phép thử và công tắc kính (R1, M4) | [U24.md](erd_gpui_trial/U24.md) | U23 | code XONG; kiểm ở U28 |
| U25 | Nút kính có chuyển động (R1, M4) | [U25.md](erd_gpui_trial/U25.md) | U24 | làm lại theo Solis |
| U26 | Hiển thị, nhập liệu và lớp nổi kiểu kính (R1, M4) | [U26.md](erd_gpui_trial/U26.md) | U25 | chưa làm |
| U27 | Tab, DataGrid và Mongo kiểu kính (R1, M4) | [U27.md](erd_gpui_trial/U27.md) | U26 | còn b3, b4 |
| U28 | Đo cuối, ảnh và báo cáo của kính (R1, M4) | [U28.md](erd_gpui_trial/U28.md), [dot-cuoi](erd_gpui_trial/dot-cuoi.md) | U27 | chưa làm |
| B1 | Mở ERD Rust từ app (R1, Q19–Q24) | [B1.md](erd_gpui_trial/B1.md) | U12 | XONG |
| F1 | Mục menu "View ERD (Rust)" (R1, Q20, Q21, Q24) | [F1.md](erd_gpui_trial/F1.md) | B1 | XONG |

## Tra mục ở đâu
Plan, log, checklist gọi mục bằng tên. Mục không có trong file này nằm ở:

| Mục | File |
|---|---|
| §Dữ liệu và chữ ký của U1, U2, U3, U4, U11, U12, U13, U15, U23 | file của task đó (hoặc `<mã>-hop-dong.md`) |
| §Dữ liệu và chữ ký của U16, U17, U18 | [U16.md](erd_gpui_trial/U16.md) |
| §Dữ liệu và chữ ký của U21, U22 | [U21.md](erd_gpui_trial/U21.md) |
| §Dữ liệu và chữ ký của U5–U9 | mở đầu ở [thiet-ke.md](erd_gpui_trial/thiet-ke.md), chữ ký ở file của từng task |
| §Khung component, §Hợp đồng thiết kế (D1–D10), §Quy tắc chung U5–U9 | [thiet-ke.md](erd_gpui_trial/thiet-ke.md) |
| §API component | [api-gpui-kit.md](erd_gpui_trial/api-gpui-kit.md), [api-so-do.md](erd_gpui_trial/api-so-do.md) |
| M4: §Chữ ký chung, §Số, §Cách vẽ, §Quy tắc, §So ảnh ERD, §Ngân sách RAM | [kinh.md](erd_gpui_trial/kinh.md) |
| §Case mới | cuối file của từng task |
| U11 bước 6, 7 | [U11-do.md](erd_gpui_trial/U11-do.md) |
| U11 bước 8: 8a, 8b, 8c | [U11-buoc8.md](erd_gpui_trial/U11-buoc8.md); vòng 2 ở [U11-vong2.md](erd_gpui_trial/U11-vong2.md) |
| §Bài đo người dùng làm sau | [bai-do.md](erd_gpui_trial/bai-do.md) |

## Test hồi quy
Bảng `RG`, test cũ phải pass nguyên trạng, test được phép sửa: [hoi-quy.md](erd_gpui_trial/hoi-quy.md).

## Checklist verifier
[checklist.md](erd_gpui_trial/checklist.md) §Checklist verifier.

## Verify Playwright
| Case | Yêu cầu | Thao tác chính → kết quả phải thấy | Cách chạy | Docker profile |
|---|---|---|---|---|
| VF-ERG-01 | R1 (Q20) | Không có `erd-gpui-trial.exe` cạnh server: chuột phải vào schema của PostgreSQL → có "View ERD", không có "View ERD (Rust)" | auto-ui | db |
| VF-ERG-02 | R1 (Q21–Q23) | Sau `tools:erd-gpui-trial`: chuột phải vào schema → "View ERD (Rust)" ngay dưới "View ERD"; bấm hai lần → hai cửa sổ có đúng bảng của schema; đóng app → hai cửa sổ còn | manual | db |
| VF-ERG-03 | R1 (Q24) | App ở theme tối, bấm mục mới → cửa sổ ERD Rust tối, cỡ medium; theme sáng → cửa sổ sáng | manual | db |

## Checklist review
[checklist.md](erd_gpui_trial/checklist.md) §Checklist review.

## Tiêu chí xong của branch
- `REPORT.md` ghi nợ 8b, 8c theo §Thứ tự chạy mục 6 (Q35). Bảng "Mượt hơn React" đạt đủ sáu ô theo ngưỡng ở Quyết định 13 là tiêu chí **còn nợ**, chấm ở 8c sau ship, không chặn review hay ship.
- Menu "View ERD (Rust)" mở được schema thật; mọi RG pass.
- Bản thử mở được 1000 và 2000 bảng, thao tác đủ như U3; test của crate pass; `REPORT.md` chấm đủ năm cổng; giao diện đúng §Hợp đồng thiết kế ở 2 theme, 3 cỡ.
- RAM (M3): U19–U23 đạt tiêu chí của task, trừ mốc `fit` của U21 (thiếu 0,1 MB, đã chấp nhận, xem U21) và p95 `drag` của U23 (đã chấp nhận, xem U23). Đỉnh `zoom-through` của U23 đã được người dùng chấp nhận (Q33); cổng 2 chấm lúc đứng yên (Quyết định 5) theo số `u23a`.
- `gc/` có đủ component chuyển được và ảnh cặp đôi.
- Kính (M4): U24–U28 đạt tiêu chí của task; kính tắt thì gallery và ERD như trước; mọi số RAM trong ngưỡng ở `kinh.md` hoặc được người dùng chấp nhận.
- Mục `chờ người dùng` và ảnh cặp đôi giao người dùng ở bước UAT.
