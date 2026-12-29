# Plan SP-23/erd_gpui_trial (R1)

- Câu trả lời liên quan: Q1 = A, Q2 = B, Q3 = A, Q4 = A, Q5 = A, Q11–Q15, Q16 = B (một branch, đủ mọi task U; file này được phép vượt trần 25 KB), Q17–Q20, Q21–Q25 = A, Q26 = B, Q27 = A, Q28 = A (đo ở 120 Hz).
- Thư viện UI: GPUI Kit (không dùng egui). Crate: `tools/erd-gpui-trial/`, ngoài `rust/`, nên task của crate là `U` của `rust-ui`; test do `rust-tester` viết ở `tools/erd-gpui-trial/tests/`. Menu trong app: B1 (`go-backend`), F1 (`react-frontend`).
- Hợp đồng dùng chung cần đọc thêm: không có. Viết tắt: `gt/` = `tools/erd-gpui-trial/`, `gc/` = `gt/src/components/`, `ERD/` = `frontend/src/pages/erd/`, `FC/` = `frontend/src/components/`, `bs-N` = `investigation/bs-N.md`.

## Thứ tự chạy
1. Phần đo: U1 → U2 → U3 → U4. Mỗi task: `rust-tester` viết test trước (fail), `rust-ui` làm cho pass.
2. **Cổng dừng** (Q13): U4 chấm cổng 1 và 5 `KHÔNG ĐẠT`, đã hỏi người dùng. Cổng 5 không chặn nữa (Q17, Quyết định 7); cổng 1 phải sửa trước (Q18).
3. **U11** (mã mới, chạy trước U5): tìm nguyên nhân, sửa, đo lại, chấm lại cổng 1. Orchestrator đọc bảng năm cổng trong `gt/REPORT.md` sau U11:
   - Cổng 1 đạt hay không sau bước 5 đều làm tiếp U11 bước 6–8, không hỏi lại người dùng (mục tiêu "mượt hơn React", Quyết định 13): 6a (`rust-tester` rồi `rust-ui`) → 6b, 6c, 6d (`rust-ui`) cùng lượt với U12 → mục 4 → 7, 8 khi còn ô chưa đạt. Chưa viết test hay code U5–U10 khi mục tiêu này chưa đạt.
   - Cổng khác thành `KHÔNG ĐẠT` → dừng, hỏi người dùng kèm số đo trước và sau.
4. Menu (đã code xong, log 29, 31, 33; U11 6c "Sửa script lần hai" và bước 7 xong, log 39, 41; U11 bước 8 vòng 1 xong, log 44; việc kế là vòng 2: `rust-tester` viết case b8 v2 và RG-U11-03, rồi `rust-ui`), làm ngay, không chờ mục tiêu "mượt hơn React" (người dùng chốt 2026-12-29): U12 (cùng lượt `rust-ui` với U11 bước 6a–6d) → B1 → F1, mỗi task test trước, xong rồi mới tới vòng đo–sửa U11 bước 7, 8. Bước 6b–6d bị `BLOCKED` hay còn ô chưa đạt không chặn B1, F1. Không chạy cùng lúc với phép đo.
5. Phần component: U5 → U6 → U7 → U8 → U9 → U10, cùng cách TDD. Test của U5–U9 chỉ viết sau khi U11 đạt mục tiêu "mượt hơn React". Kết quả phần này không đổi kết luận năm cổng.

Branch tách từ `staging`, không phụ thuộc branch nào của sprint.

## Hiện trạng và bảng tác động
- Bản thử là process riêng (`investigation/R1.md` §1.3, §1.4). App chỉ bị chạm bởi menu (`bs-5`):

| Symbol bị chạm | Kiểu đổi | Rủi ro thiết kế | RG |
|---|---|---|---|
| `DbProfiles` (menu chuột phải) | thêm mục và effect | mục mới hiện sai chỗ, "View ERD" gửi sai tham số | RG-F1-01, RG-F1-02 |
| `Module`, `NewModule`, `DbHandler` | thêm method, submodule | không đổi method cũ | RG-B1-01 |
| `cli::Args`, `parse`, `Screen::new` của bản thử | thêm field, tham số | cờ cũ đổi nghĩa | RG-U11-01, RG-U12-01 |
| `appearance`, `Screen::{toolbar, sidebar, set_rows}` của bản thử (U11 bước 8) | chuyển file, tách thành view riêng có cache | mất thiết lập canvas; thanh bên giữ hình cũ khi chọn, tìm, đổi theme | RG-U11-02, bảng kiểm tay ở bước 8 |
| `node_renderer`, `select`, `after_first_paint` của `Screen` (U11 bước 8 vòng 2) | card vẽ bằng một `canvas`; nhãn chỉ gắn vào cạnh của FK đang chọn | chữ, chỗ cắt `…`, hàng hay vị trí nhãn lệch so với hiện nay | RG-U11-03, so ảnh ở vòng 2 |
| `Taskfile.yml` | thêm một task độc lập | không cần RG: không task nào gọi nó | – |

- Hình phải giống: ERD ở "Đặc tả ERD hiện tại" của `investigation/R1.md`; component ở `bs-4` câu 3 (kích thước, trạng thái, phím) và câu 4; danh sách ở `bs-3` câu 1, 2. API crate, đo RAM, cách ly dữ liệu ở `bs-1` §1–3.
- Chưa xác minh: RAM của ERD hiện tại (U4 đo). §API component đã được U1 bước 6 kiểm trên source crate; `file:line` ở `gt/COMPONENTS.md`.

## Quyết định kỹ thuật
1. Crate `gt/` có `[workspace]` rỗng riêng, `Cargo.lock` được commit, `.gitignore` chứa `/target/` và `/out/` (Q1).
2. Ghim `gpui-kit = "=1.1.0"`, `jellyflow-gpui-kit = "=0.21.0"`, `jellyflow-layout = "=0.21.0"`. Cargo lấy `gpui` 0.3.0 và `gpui-component`, `gpui-base`, `gpui-component-macros`, `gpui-kit-assets` 1.2.0 (`bs-1.md:13`): giữ bộ này bằng `Cargo.lock`, vì đã build đạt và tài liệu ở §API component là của 1.2.0.
3. Đủ TDD (Q2). Logic nằm ở hàm thuần không phụ thuộc cửa sổ, có unit test. Hàm `render` chỉ dựng phần tử từ dữ liệu đã tính; chứng minh bằng ảnh và số đo, log ghi hàm nào không có unit test và lý do.
4. Layout dùng `jellyflow-layout`, thuật toán `shoal`; không đạt U3 bước 3 thì `dagre`. Không phải ELK nên vị trí bảng khác ERD hiện tại: báo cáo liệt kê, người dùng xem ảnh rồi quyết.
5. Cổng 2 (Q3): RAM bản thử ≤ 50% phần tăng thêm khi mở ERD hiện tại, cùng 2000 bảng.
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

13. **Mục tiêu "mượt hơn React"** (yêu cầu 2026-12-29), chấm riêng, không thay ngưỡng cổng 1:
    - Đo và chấm ở màn hình **120 Hz** (Q28): một nhịp là `1000 / 120` ≈ 8,33 ms.
    - Không so chính bằng trung bình: một khung không ngắn hơn được một nhịp, React đã gần mức đó (8,4 ms ở lần thử). Trung bình chỉ là điều kiện sàn (bản thử ≤ React, làm tròn 0,1 ms).
    - Chỉ số chính là **khung lỡ nhịp**: khoảng cách hai khung dài hơn 12,5 ms (1,5 nhịp) tính là lỡ `round(khoảng / nhịp) - 1` khung (16,7 ms → 1; 25,0 → 2; 33,3 → 3). Chỉ số phụ: khung chậm nhất. Thời gian `draw` không so với React (React không có số tương đương), chỉ chấm theo mức 120 Hz và dùng để tìm nguyên nhân.
    - Sáu ô so: 2000 bảng, zoom 0,1 và 1, `pan`, `zoom`, `drag`.
    - Số React đã có không dùng được cho mục tiêu này: chỉ lưu trung bình, p95, chậm nhất nên không đếm được khung lỡ; mốc lấy ở callback, còn bản thử lấy lúc hiển thị xong. Phải đo lại cả hai bên.
    - Đo bằng PresentMon cho cả hai (Q25): khoảng cách hai lần khung lên màn hình, cùng một luật lọc.
    - Vị trí bảng lấy từ React (Q27). Cùng vị trí chưa đủ (`bs-6` P3), nên bản thử còn dùng đúng cỡ khung sơ đồ và đúng bảng ở giữa của React; số bảng trong khung nhìn phải khớp thì lần đo mới hợp lệ.
    - **Ngưỡng đạt** (Q26), mỗi ô trong sáu ô phải đủ cả ba: (a) tổng khung lỡ nhịp của bản thử nhỏ hơn React; React là 0 thì bản thử cũng phải là 0; (b) trung bình của bản thử ≤ React; (c) `drawMs` dài nhất của bản thử ≤ 8,3 ms (Q26: vẽ xong trong một nhịp 120 Hz, cùng nhịp với (a)).
14. **Menu "View ERD (Rust)"** (Q19–Q24):
    - Go lấy metadata bằng hàm sẵn có rồi chuyển nguyên JSON qua stdin: không file tạm, không thông tin đăng nhập ra khỏi app. Metadata đã có đủ bảng, cột, khoá.
    - Exe tìm ở thư mục của exe app. `build/bin` là nơi của cả bản dev lẫn bản build, nên lệnh `tools:erd-gpui-trial` chép vào đó. Exe không vào bản cài.
    - Mỗi lần bấm một process, không gắn với ctx hay vòng đời app. Chỉ truyền sáng/tối; cỡ luôn `medium`.
    - Lỗi mở là `Error` `DBE034`. Lỗi đọc metadata giữ message sẵn có.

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

// schema/mod.rs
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
    disabled_bg, input_bg, input_border: Hsla,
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
pub const DETAIL_MIN_ZOOM: f32 = 0.3;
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
pub fn shows_minor_grid(zoom: f32) -> bool;      // zoom >= 0.3
pub fn minimap_size(size: UiSize) -> Extent;     // làm tròn 176, 120 × root_px/16: 154x105, 176x120, 198x135
pub fn visible_nodes(nodes: &[Rect], view: Rect) -> Vec<usize>;
pub fn visible_edges(ends: &[EdgeEnds], view: Rect) -> Vec<usize>;
```
- `build_graph`: cạnh theo thứ tự FK rồi thứ tự cặp cột; số cặp là số nhỏ hơn giữa `source_columns` và `target_columns`. Bảng nguồn hoặc đích không có trong schema → bỏ FK đó. Không thấy cột → `None`. FK tự trỏ vẫn có cạnh.
- `node_size`: rộng 16 rem, cao 2 + 1,5 × số cột rem. `row_center`: `Some(i)` → 2 + 1,5 × (i + 0,5) rem; `None` → 1,25 rem (như React). Cả hai **không** `even_px` (D4).
- `layout_graph`: kết quả cùng thứ tự với `column_counts`, `width`, `height` đúng `node_size`, góc trên trái của `bounds` ở (0, 0) sai số 1 px. Đồ thị rỗng → `Ok(vec![])`. Không bắt buộc hai lần chạy ra cùng vị trí.
- `check_layout`: xét mỗi cặp node một lần, mỗi cặp nhiều nhất một lỗi, sai số 1 px, theo thứ tự `a`, `b`. (1) Hai khung giao nhau hơn 1 px ở cả hai trục → `Overlap`. (2) Hai node nối được với nhau qua các cạnh (không tính FK tự trỏ): cùng tầng, tức `x` lệch ≤ 1 px → khoảng cách dọc < 40 là `RowGap`; khác tầng → khoảng cách ngang < 120 là `LayerGap`. (3) Hai node không nối được với nhau: chỉ xét `Overlap`. `gap` là khoảng cách đo được, âm khi hai khoảng phủ nhau.
- `fit`: zoom = nhỏ hơn giữa `viewport.width * (1 - 2 * margin) / target.width` và tỉ lệ cùng cách của chiều cao, chặn trên bởi `max_zoom`, rồi `clamp_zoom`; tâm là tâm `target`. Fit toàn sơ đồ dùng `margin` 0,05, `max_zoom` 1.
- `focus_table`: tâm node, zoom = `max(zoom, 0.3)`. `focus_foreign_key`: `fit` khung bao hai bảng, `margin` 1/22 (lề mặc định 0,1 của React Flow, chưa xác minh trên source; U4 bước 6 so ảnh), `max_zoom` = `max(zoom, 1)`.
- `search`: `query.trim().to_lowercase()` nằm trong tên đã `to_lowercase()` của bảng hoặc FK. Luôn trả đủ hai dòng nhóm, `count` là số dòng khớp của nhóm: `TableGroup`, các bảng, `ForeignKeyGroup`, các FK, theo thứ tự trong schema. Rỗng hay toàn dấu cách → tất cả.
- `node_style`: `compact` = `zoom < 0.3`. Nền `surface`, nền header `mix(accent, surface, 0.2)`, viền dưới header `line`; viền `muted`, khi chọn `focus`; dày 1,5, chọn 3, thu gọn 5, thu gọn và chọn 14.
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

Bước 8, vòng 2:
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
| `table::{DataTable, TableState, TableDelegate, Column}` (`data-table`) | U8 | ví dụ 4. Delegate còn có `load_more`, `has_more`, `fit_column(col, window, cx) -> Option<Pixels>`, `context_menu`, `visible_rows_changed`; `TableState` có `.col_resizable(b)`, `.col_movable(b)`; `DataTable::new(&state).with_size(px).header_row_height(px)`; `Column::new(key, name).width(..).fixed_left()`. Không có chọn ô rời bằng Ctrl và sửa ô: dùng `GridSelection`, `GridEdit` |
| `menu::{ContextMenuExt, PopupMenuItem}` (`menu`) | U8, U9 | `.id("x").context_menu(\|menu, window, cx\| menu.item(PopupMenuItem::new("Copy").on_click(..)).separator())`; import từ `gpui_kit::component::menu` |

```rust
// 3
let input = cx.new(|cx| InputState::new(window, cx).placeholder(text));
let sub = cx.subscribe_in(&input, window, |view, state, event, window, cx| {
    if let InputEvent::Change = event { view.set_query(state.read(cx).value(), cx); }
});
Input::new(&input).prefix(Icon::new(IconName::Search)).appearance(false)
```
```rust
// 4
fn columns_count(&self, cx: &App) -> usize;
fn rows_count(&self, cx: &App) -> usize;
fn column(&self, col_ix: usize, cx: &App) -> Column;
fn render_td(&mut self, row: usize, col: usize, window: &mut Window, cx: &mut Context<TableState<Self>>) -> impl IntoElement;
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
  1. Tạo crate theo Quyết định 1–2, feature `profiler` của `gpui-kit` bật sẵn. `jellyflow-layout` bật feature `dagre`. Dependency trực tiếp thêm: chỉ `serde`, `serde_json` (feature `preserve_order`), và `gpui = "=0.3.0"` khi `gpui_kit` không xuất lại `gpui`.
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
  5. `table_node.rs`: header trộn màu nhấn 20%, hàng cột có nhãn PK/FK, tên, kiểu, `*` khi NOT NULL, chữ dài cắt bằng dấu ba chấm; viền 1,5 px, khi chọn 3 px. Zoom < 0,3: chỉ hiện header, viền 5 px, khi chọn 14 px.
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
- **File (sửa)**: `gt/src/erd/table_node.rs`, `gt/src/erd/screen.rs`, `gt/REPORT.md`, `gt/report-images/*.png` (chỉ ảnh thay đổi). `gt/src/erd/screen/measure.rs` sửa tạm ở bước 1 rồi trả về như cũ, sửa thật ở bước 6a. Bước 6 thêm: `gt/src/{cli.rs,main.rs}`, `gt/src/erd/mod.rs`, `gt/scripts/{measure-react.mjs,measure-react.ps1,README.md}`. **File (tạo)**: `gt/src/erd/{positions.rs,trace.rs}`, `gt/scripts/measure-smooth.ps1`. Bước 8 sửa `gt/src/erd/{canvas.rs,mod.rs,screen.rs}`, tạo `gt/src/erd/chrome.rs`; vòng 2 sửa `gt/src/erd/{edge.rs,mod.rs,screen.rs}`, tạo `gt/src/erd/card.rs`.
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
     - Tự kiểm: CSV viết tay trong `gt/out/` có khoảng 8,3; 16,7; 25,0; `NA`; 8,3 ms (sau dòng đầu bị bỏ) → đúng 3 khung lỡ, chậm nhất 25,0. Lần thử zoom 1 `pan` đã xong (log 35: mỗi bên 599 dòng), không chạy lại.
     - **Sửa script theo 120 Hz (Q28), làm trước 6d.** Tên cột đã sửa ở log 35, giữ nguyên. Trong `measure-smooth.ps1`:
       1. Cạnh các biến đầu file thêm `$frameMs = 1000.0 / 120`, comment: nhịp màn hình 120 Hz.
       2. `Measure-Run`: thay `$ms -gt 25` bằng `$ms -gt 1.5 * $frameMs`, `$ms / 16.67` bằng `$ms / $frameMs`. Không còn số 25 hay 16.67 trong file.
       3. Ngay trước `Assert-Idle` ở phần chạy chính (sau nhánh `-Analyze`, nên `-Analyze` không kiểm): đọc `CurrentRefreshRate` khác rỗng của `Get-CimInstance Win32_VideoController`. Có giá trị ngoài 119–121 → `Stop-Blocked` kèm tần số đọc được. Không có giá trị nào → `Write-Warning` rồi chạy tiếp, agent tự xem tần số và ghi vào log.
       4. Luật lọc, `Assert-Comparable`, ngưỡng `drawMaxMs -gt 8.3`, so khung lỡ, so trung bình trong `Show-Summary` giữ nguyên.
     - `gt/scripts/README.md` §So độ mượt: dòng "Khung lỡ" thành khoảng cách `MsBetweenDisplayChange` > 12,5 ms tính `round(khoảng / 8,33) - 1`; thêm: màn hình phải ở 120 Hz (khác → `BLOCKED`), đã chạy với PresentMon 2.6.1, mốc thời gian lấy ở cột `CPUStartQPCTimeInMs`; dòng `BLOCKED` thêm lý do màn hình không ở 120 Hz.
     - Kiểm bản sửa: tự kiểm CSV ở trên, rồi `-Analyze gt/out/smooth/20261229-212309` → bản thử 43 khung lỡ, React 3 (luật cũ ra 1 và 1). Khác số này → dừng, "Báo cho planner".
     - **Sửa script lần hai (lần đo bị che, giữ màn hình sáng), làm cùng lượt với bước 7.** Trong `measure-smooth.ps1`:
       1. `Get-Intervals` trả thêm tỉ lệ `NA`: số dòng `NA` chia tổng số dòng, tính trên mọi dòng của swap chain được chọn trong khoảng đo, trước khi lọc `NA`. `Measure-Run` thêm hai trường `naPct` (phần trăm, làm tròn 0,1) và `valid` (`naPct` ≤ 50). `runs.csv` và bảng in ra có hai cột này. Lần có toàn `NA` (không còn khoảng nào) → `valid` sai, `missed`, `avgMs`, `maxMs` để trống, không `throw`.
       2. **Luật**: `naPct` > 50 → lần đo không hợp lệ, cùng ngưỡng cho hai bên. `naPct` ≤ 50 thì luôn tính, kể cả khi bản thử cao hơn React: đó là khung bị bỏ thật. Khoảng cách, khung lỡ, trung bình tính như cũ.
       3. `Show-Summary`: ô có lần không hợp lệ ở một bên → in tên từng lần đó (`side`, `zoom`, `scenario`, `run`, `naPct`), `verdict` của ô là `KHÔNG CHẤM: có lần không hợp lệ`. Các ô khác chấm bình thường.
       4. Vòng đo chính: xong một cặp (với `-TrialOnly`: một lần bản thử), một bên không hợp lệ → chuyển mọi file của cặp vào thư mục con `invalid/` của lần đo, đo lại cả cặp đúng một lần với cùng tên. Vẫn không hợp lệ → `Stop-App` nếu script đã mở app, rồi `Stop-Blocked` với lý do: cửa sổ đo bị che hay màn hình tắt. `Show-Summary` không đọc `invalid/`.
       5. Giữ màn hình sáng: `Add-Type` khai `SetThreadExecutionState` của `kernel32.dll` (`uint` → `uint`). Ngay trước vòng đo gọi với `0x80000003` (`ES_CONTINUOUS`, `ES_SYSTEM_REQUIRED`, `ES_DISPLAY_REQUIRED`); trả về 0 → `Write-Warning` rồi chạy tiếp. Bọc vòng đo trong `try/finally`, `finally` gọi với `0x80000000`. Không đổi cài đặt nguồn điện. Hàm này không chặn trình bảo vệ màn hình hay khoá máy do người dùng; luật 2 bắt các trường hợp đó.
       6. `scripts/README.md` §So độ mượt: thêm luật 2, thư mục `invalid/`, việc giữ màn hình sáng, và lý do `BLOCKED` mới.
     - Kiểm bản sửa lần hai, không chiếm máy: `-Analyze` ba thư mục trong `gt/out/smooth/`. `20261229-213615`: đúng 6 lần không hợp lệ, đều là React zoom 1, lần 1 và 5, đủ `pan`, `zoom`, `drag`; ba ô zoom 0,1 ra như bảng ở `REPORT.md` §3. `20261229-222128`: không lần nào không hợp lệ, số như `REPORT.md` §3. `20261229-212309`: 43 và 3. Khác → dừng, "Báo cho planner". Điểm 4 và 5 được kiểm ở lần đo hai bên đầu tiên sau đó, không mở phiên đo riêng.

     **6d. Đo và chấm**:
     - Cùng buổi, máy, màn hình 120 Hz (không đổi tần số), DPI, cắm điện, cửa sổ phóng to không bị che, bản release mới nhất của hai bên. 5 lần mỗi ô × sáu ô, khoảng 45 phút không ai dùng máy. Không tính lần thử `20261229-212309` vào kết quả.
     - Log ghi tần số màn hình, `PresentMode` và số dòng `NA` của mỗi bên ở từng ô.
     - Khung lỡ nhịp: tổng 5 lần. Trung bình, chậm nhất: trung vị 5 lần. `drawMs` dài nhất: lớn nhất của cả 5 lần. Chỉ loại lần có `NA` > 50% (6c, sửa script lần hai, luật 2), script tự đo lại cặp đó. Không bỏ lần nào khác; một lần khác hẳn → ghi rõ, đo lại đủ 5 lần của cả hai bên ở ô đó và giữ cả hai bộ số.
     - Kết quả lượt đầu (log 37): 6/6 ô `KHÔNG ĐẠT`. Bảng ở `REPORT.md` §3 giữ nguyên hiệu lực (zoom 0,1 từ `20261229-213615`, zoom 1 từ `20261229-222128`); không đo lại trước khi có bản sửa của bước 8.
     - Bảng "Mượt hơn React" ở `REPORT.md` §3: sáu ô, hai bên, khung lỡ, chậm nhất, trung bình, `drawMs` dài nhất của bản thử, số bảng trong khung nhìn; chấm theo ngưỡng ở Quyết định 13. Số cổng 1 của bước 5 giữ nguyên, không đo lại ở 120 Hz; ghi rõ hai bảng khác cách đo và khác tần số (cổng 1: 60 Hz; bảng này: 120 Hz) nên không so số với nhau.
  7. **Tìm nguyên nhân khung chậm còn lại**. Phần xem từng khung đã xong từ dữ liệu 6d (planner tính trên CSV và trace, log 38), không đo lại, không chạy 1000 bảng. `drawMs` mỗi khung, gộp 5 lần:

     | Ô | Trung vị | p95 | Dài nhất |
     |---|---|---|---|
     | 0,1 pan / zoom / drag | 10,3 / 9,4 / 10,0 | 12,6 / 12,3 / 11,8 | 20,4 / 18,5 / 15,9 |
     | 1 pan / zoom / drag | 7,4 / 7,7 / 6,7 | 9,3 / 10,8 / 8,7 | 14,1 / 16,1 / 13,0 |

     - Nguyên nhân chính là CPU trong `draw`: mọi khung `gapMs` > 12,5 ở zoom 0,1 và gần như mọi khung ở zoom 1 có `drawMs` > 8,3. Zoom 0,1 là chi phí đều ở mọi khung. Zoom 1 sát ngưỡng, có thêm khung dài; khung dài dồn nhiều ở 50 khung đầu.
     - `PresentMode` và `NA`: không sửa. GPU chỉ khoảng 2,5 ms mỗi khung, present 0,1–0,4 ms; hai bên cùng `SyncInterval` 0, không tearing; swap chain do crate `gpui` tạo (cấm đổi crate). Khung bị bỏ (`NA`) chiếm khoảng 41–46% khung lỡ ở zoom 1, dưới 7% ở zoom 0,1. Chưa chứng minh `NA` là do `draw` dài. Chỉ xét lại khi mọi `drawMs` ≤ 8,3 mà ô vẫn thua khung lỡ.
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
  8. **Sửa rồi đo lại**: planner viết cách sửa từ số đo, `rust-tester` viết test trước, rust-ui sửa.

     **Vòng 1** (số ở log 39, 41; dữ kiện crate ở `bs-7`). Hai điểm này không bỏ gì mà React có. Zoom 0,1 được dự đoán chưa qua 8a sau vòng này: tắt hẳn minimap và chrome vẫn còn 12 khung > 8,3 ms.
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

     **Vòng 2** (số ở log 44; dữ kiện crate ở `bs-8`). Còn bốn ô chưa qua: zoom 0,1 đủ ba kịch bản và zoom 1 `zoom`. Bỏ hẳn nhãn và nội dung card mới đưa cả bốn ô về ≤ 8,3 (dài nhất 7,8), nên vòng này làm rẻ đúng hai phần đó, **không đổi hình**. Vẫn chưa đủ thì 8a-tách cho số để hỏi người dùng.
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
     - **8a. Kiểm nhanh** sau mỗi bản sửa: chạy thẳng exe như bước 7 điểm 3, không tắt gì, sáu ô, mỗi ô 3 lần (dưới 5 phút, ước tính). Báo người dùng trước như bước 7. Ô qua khi `drawMs` dài nhất của cả 3 lần ≤ 8,3. Log ghi trung vị, p95, dài nhất, số khung > 8,3 của từng ô, cạnh số của vòng trước (vòng 2 so với log 44).
       Có ô chưa qua → không đo hai bên, làm **8a-tách** trong cùng lượt: thêm lại tạm `ERD_OFF`, chạy từng giá trị ở mỗi ô chưa qua, mỗi giá trị 2 lần (tối đa 66 lần, dưới 19 phút, ước tính theo 42 lần dưới 12 phút của vòng 1), không tắt gì thì lấy số 8a. Các giá trị của vòng 2 là những phương án **đổi hình** để người dùng chọn, cộng hai mốc:
       - `node` (card trống), `minimap` (`Hidden`): mốc xem phần nào còn đắt.
       - `header-text`: không vẽ chữ tên bảng khi zoom < 0,3. Ở ô zoom 1 bỏ qua giá trị này và các tổ hợp của nó.
       - `arrows`: `target_marker` là `EdgeMarkerKind::None`.
       - `lod`: `EdgeLodPolicy::adaptive()` (`bs-7`, dòng `EdgeLodPolicy`). Ở zoom 1 bỏ qua: không đổi gì.
       - `header-text+lod`, `header-text+minimap`, `header-text+lod+minimap`.
       Chụp một ảnh zoom 0,1 cho `header-text`, `arrows`, `lod` vào `gt/out/card/options/` để đưa người dùng xem. Bỏ hết code tạm, rồi "Báo cho planner" kèm hai bảng và đường dẫn ảnh. Không tự sửa thêm, không tự chọn phương án đổi hình.
     - **8b. Đo hai bên, thu hẹp**: chỉ khi 8a có cả sáu ô qua. `measure-smooth.ps1 -Runs 1`, đủ sáu ô (khoảng 9 phút). Ô nào không đạt theo Quyết định 13 → "Báo cho planner"; planner chỉ rõ `-Zooms`, `-Scenarios` cho lần đo sau.
     - **8c. Chấm cuối**: chỉ khi 8b đạt sáu ô. Làm 6d đủ 5 lần × sáu ô trên bản cuối (45–65 phút, hẹn giờ với người dùng trước), thay bảng ở `REPORT.md` §3. Chỉ số của 8c được dùng để chấm.
     - Lặp tới khi đạt; không giới hạn số vòng (yêu cầu người dùng). Không còn cách nào có số chứng minh → dừng, hỏi người dùng. Số của `all` ở bước 7 vẫn > 8,3 ở một ô → chi phí sàn của crate đã vượt ngưỡng, planner báo người dùng ngay thay vì sửa từng phần.
- **Ngưỡng đạt cổng 1** (`requirement.md:39-45`): 2000 bảng, zoom 0,1 **và** 1, cả `pan`, `zoom`, `drag`: trung vị `avgMs` ≤ React và trung vị `maxMs` ≤ React, so ở độ chính xác của báo cáo (làm tròn 0,1 ms), không dung sai khác. Mốc React, trung bình / chậm nhất:

  | Zoom | pan | zoom | drag |
  |---|---|---|---|
  | 0,1 | 16,9 / 39,6 | 16,7 / 30,8 | 16,7 / 19,9 |
  | 1 | 16,7 / 21,1 | 16,7 / 19,7 | 16,7 / 20,6 |

  Một ô không đạt → cổng 1 `KHÔNG ĐẠT`, báo cáo nêu đúng ô nào, chênh bao nhiêu, do trung bình hay do chậm nhất. 1000 bảng đo để tham khảo, không chấm.
- **Cách đo lại**: ở `gt/`, `cargo build --release --locked --target x86_64-pc-windows-msvc`, rồi `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/measure.ps1` với tham số mặc định (1000 và 2000 bảng, zoom 0,1 và 1, 3 lần). Trước khi chạy, chép `out/runs.csv`, `out/median.csv` thành `out/u4-runs.csv`, `out/u4-median.csv`. Cửa sổ không bị che, máy không khoá, cùng màn hình và DPI như U4. Không đo lại React: code không đổi, dùng số ở `REPORT.md` §3.
- **Hiệu năng**: PERF-U11-01: bảng 200 cột, `medium`, zoom 1, khung cao 1000 px, `node_top` từ -5000 tới 1000 → `visible_rows` không bao giờ quá 43 hàng.
- **Hành vi cũ phải giữ**: hàng cột đúng vị trí, cạnh bám đúng hàng khi pan, zoom, kéo; zoom < 0,3 chỉ hiện header; mọi test U1–U4 pass nguyên trạng.
- **Phụ thuộc**: U4.
- **Không được làm**: tải PresentMon, chạy nó bằng `--restart_as_admin`, hay đưa exe của nó vào git; tắt tiến trình không do script mở; bỏ lần đo xấu (chỉ được loại lần có `NA` > 50% theo 6c); đổi kịch bản bench, số khung, điểm bắt đầu, schema, layout hay cỡ cửa sổ để qua cổng (trừ `--positions` dùng ở bước 6–8); giảm chi tiết hiện ở zoom ≥ 0,3; ẩn chữ khi đang zoom; sửa file test; đổi phiên bản crate.
- **Test**: rust-tester viết trước, bước 2 (`visible_rows`, PERF-U11-01); bước 4 (`quantize_font`) chỉ khi tới bước đó; bước 6a (`parse`, `parse_positions`, `frame_trace`, RG-U11-01). Bước 1, 3, 5, 6d, 7 không unit test được: là số đo và báo cáo. Bước 6b, 6c là script: kiểm bằng phần "Tự kiểm" ghi ở bước đó. Bước 8 vòng 1: rust-tester viết trước case U11 b8 và RG-U11-02 (điểm 1, chiều cao ở điểm 2) trong `gt/tests/erd_canvas.rs`, `gt/tests/erd_chrome.rs` (tạo); chúng không biên dịch được cho tới khi có hàm mới, đó là bước red. Phần view, cache và notify của điểm 2 không unit test được vì cần cửa sổ thật: kiểm bằng điểm 3, 4, 5; điểm 3–5, 8a–8c là số đo và ảnh. Bước 8 vòng 2: rust-tester viết trước case U11 b8 v2 và RG-U11-03 trong `gt/tests/erd_card.rs`, `gt/tests/erd_labels.rs` (tạo cả hai); chưa biên dịch được là bước red. `sync_labels` và closure của `canvas` cần cửa sổ thật nên không unit test: kiểm bằng điểm 4, 5 của vòng 2. Phần vẽ của bước 2 kiểm bằng ảnh: bảng dài nhất ở zoom 1, đầu, giữa và cuối bảng, trước và sau khi kéo bảng → hàng phủ kín phần thấy được, cạnh đúng hàng.
- **Tiêu chí xong**: log có bảng số bước 1 và số trước/sau; test của crate pass; `REPORT.md` chấm lại cổng 1 theo ngưỡng trên; `git diff` không còn code đo tạm của bước 1, 7 và 8 (`ERD_OFF`, bộ đếm `render`; `--frames` là code giữ lại). Cả U11 chỉ xong khi bảng "Mượt hơn React" đạt đủ sáu ô theo ngưỡng ở Quyết định 13.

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

### Quy tắc chung U5–U9 (Q11, Q14, Q15)
- Phụ thuộc: U11 xong cả bước 6–8, F1 xong, rồi task liền trước. Mỗi file `gc/` làm đúng hình, trạng thái, phím của file React cùng tên theo `bs-4` câu 3; nền theo `gt/COMPONENTS.md`.
- Thiết kế: đọc file React đó trước khi viết; kết quả đúng §Hợp đồng thiết kế, kể cả phần bọc `gpui-kit` (màu, bo góc, focus của kit phải bị token ghi đè). File React khác một dòng D → theo file React, ghi vào `gt/COMPONENTS.md`.
- Nguồn case: `rust-tester` chuyển mọi case về logic trong test React của component đó (`frontend/src/test/components/**`) thành test Rust, cộng bảng "Case mới" và `style` ở 2 theme, 3 cỡ. Phần vẽ, focus, animation không unit test được: kiểm bằng gallery.
- Mỗi task thêm mục của mình vào `gt/src/gallery/<section>.rs` và dữ liệu mẫu vào `gt/gallery-data.json` (khoá = `section`): đủ biến thể và trạng thái, chữ dài bị cắt, chữ Việt, Nhật. Mục chạy đúng ở 2 theme, 3 cỡ là tiêu chí xong chung.
- Không được làm: sửa `frontend/`, số đo U4, U11; thêm tính năng React không có; để chữ hiển thị cố định trong `gc/`.

### U5 — Component nhỏ và cửa sổ mẫu (R1)
- **Mục tiêu**: nhóm nút, hiển thị, ô nhập đơn giản và khung gallery.
- **File**: `gc/buttons/{loading,close_button}.rs`, `gc/display/{empty_state,status_dot,update_progress,warning_icon,profile_card}.rs`, `gc/inputs/{check_box_input,switch_input,select_input,tags_input,search_input,segmented_control,slider_input}.rs`, `gt/src/bin/erd-gpui-gallery.rs`, `gt/src/gallery/{mod,buttons,display,inputs}.rs`, `gt/gallery-data.json` (tạo); `gc/buttons/{action_icon,button}.rs`, các `mod.rs`, `gt/src/{lib,cli}.rs`, `gt/Cargo.toml` (sửa).
- **Bước thực hiện**:
  1. `cli.rs`: `parse_gallery` theo Hợp đồng; `Cargo.toml` thêm `[[bin]] erd-gpui-gallery`, `default-run = "erd-gpui-trial"`. Thanh trên cùng của gallery có thêm công tắc giảm chuyển động (`AppTheme.reduced_motion`).
  2. `loading.rs`: `LoadingState::{start() -> bool, finish()}`; `start` trả false khi đang chạy. `ActionIcon`, `Button` dùng nó cho callback bất đồng bộ; thêm `Group`, `GroupSection`.
  3. `update_progress.rs`: `progress_view(written: u64, total: u64) -> ProgressView { percent: Option<f32>, animated: bool }`.
  4. `search_input.rs`: `submit_value(&str) -> String`; `slider_input.rs`: `snap(value, min, max, step: f64) -> f64`; `tags_input.rs`: `add_tag(&[String], &str) -> Vec<String>`.
  5. Các file còn lại: chỉ `style` và `render`.
- **Test**: rust-tester, bước 1–5.
- **Tiêu chí xong**: gallery mở được ba mục `buttons`, `display`, `inputs`.

### U6 — FieldInput đủ loại, Combobox, modal, toast (R1)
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

### U7 — Tab kiểu Chrome (R1)
- **Mục tiêu**: dải tab kéo đổi chỗ, cuộn ngang như `FC/tabs/`.
- **File**: `gc/tabs/{mod,tab_frame,sortable_tab,sortable_tab_row,tab_drag_preview,tab_scroller,tab_const}.rs`, `gt/src/gallery/tabs.rs` (tạo); `gc/mod.rs`, `gt/gallery-data.json` (sửa).
- **Bước thực hiện**:
  1. `sortable_tab_row.rs`: `pick_slot(active, current: usize, drag: (f32, f32), rects: &[(f32, f32)]) -> usize` đúng thuật toán `SortableTabRow.tsx:63-91`; `drag_started(dx: f32) -> bool` ở 5 px; `clamp_drag(left, width, min, max: f32) -> f32`.
  2. `sortable_tab.rs`: `key_action(key: &str, ctrl: bool, shift: bool) -> Option<TabAction>` với `TabAction { Select, MoveLeft, MoveRight }`.
  3. `tab_scroller.rs`: `scroll_step(current, target, dt_ms, tau_ms: f32) -> f32`, `overflows(content, view: f32) -> bool`; giảm chuyển động → tới đích ngay.
  4. `tab_frame.rs`: nhận `tab_ids`, `active_tab` và callback chọn, thêm, đóng, chuyển; chân cong của tab đang chọn vẽ bằng path.
- **Hiệu năng**: PERF-U7-01: kéo qua 100 tab, thứ tự chỉ đổi khi `pick_slot` trả chỗ mới.
- **Test**: rust-tester, bước 1–3; bước 4 kiểm bằng ảnh.
- **Tiêu chí xong**: gallery có 30 tab: kéo, đóng, cuộn, thêm được.

### U8 — DataGrid (R1)
- **Mục tiêu**: lưới ảo hoá, chọn vùng, sửa ô như `FC/display/dataGrid/`.
- **File**: `gc/display/data_grid/{mod,data_grid,selection,edit}.rs`, `gt/src/gallery/data_grid.rs` (tạo); `gc/display/mod.rs`, `gt/gallery-data.json` (sửa).
- **Bước thực hiện**:
  1. `selection.rs`: `GridSelection` với `click(cell, shift, ctrl)`, `drag_to(cell)`, `key(arrow, shift)`, `cells()`, `to_tsv(columns, rows, with_headers) -> String`; dùng model này kể cả khi nền là `data-table`.
  2. `edit.rs`: `GridEdit` cùng trường với `useGridEdit.ts:39-55`; `key_action(key, ctrl, editing) -> Option<EditAction>` theo dòng "Phím lưới" của `bs-4`.
  3. `data_grid.rs`: hằng số `DataGrid.tsx:16-30`; `visible_range(offset, viewport, item: f32, count, overscan: usize) -> Range<usize>`, `should_load_more(last_visible, count, has_more, loading, requested_at)`, `fit_width(measured, scale: f32) -> f32`, `clip(&str, usize) -> &str` cắt theo ký tự.
  4. Vẽ: header và cột số thứ tự đứng yên, kéo cột, double click tự vừa, ô đang sửa giữ nguyên khi cuộn khuất, menu chuột phải.
- **Hiệu năng**: PERF-U8-01: 100.000 dòng × 100 cột, khung 800 px → tối đa 35 dòng được dựng (overscan 5), chi phí không theo tổng số dòng.
- **Test**: rust-tester, bước 1–3; bước 4 kiểm bằng gallery.
- **Tiêu chí xong**: gallery cuộn 100.000 dòng sinh sẵn, chọn, copy, sửa được; `open` `grid_menu` hiện menu.

### U9 — Xem document (R1)
- **Mục tiêu**: `JsonDocumentList` và bộ `mongoView` Grid/Tree/JSON.
- **File**: `gc/display/json_list/{mod,json_document_list}.rs`, `gc/display/mongo_view/{mod,mongo_value,mongo_docs,expansion,mongo_grid,mongo_tree,mongo_document_view}.rs`, `gt/src/gallery/mongo.rs` (tạo); `gc/display/mod.rs`, `gt/gallery-data.json` (sửa).
- **Bước thực hiện**:
  1. `mongo_value.rs`: chuyển từng hàm export của `mongoValue.ts` sang snake_case trên `serde_json::Value`, giữ thứ tự khoá và kết quả. `Date` chỉ nhận ISO 8601; khác `Date.parse` thì ghi vào `gt/COMPONENTS.md`.
  2. `expansion.rs`, `mongo_docs.rs`: như `expansion.ts`, `useMongoDocs.ts`, dữ liệu vào qua prop, sửa trả qua callback.
  3. `mongo_tree.rs`: `tree_rows(&[Value], &Expansion) -> Vec<TreeRow>`; chọn nhiều, sửa tại chỗ, form thêm field. `mongo_grid.rs`: mở cột Document/Array, dùng `GridSelection` và `key_action` của U8.
  4. `json_document_list.rs`: hàng cao động, cỡ chữ truyền qua prop. `mongo_document_view.rs`: đổi ba chế độ, mở/đóng tất cả.
- **Hiệu năng**: PERF-U9-01: 10.000 document đang đóng → `tree_rows` trả 10.000 dòng, không duyệt field con.
- **Test**: rust-tester, bước 1–3; bước 4 kiểm bằng gallery.
- **Tiêu chí xong**: mục `mongo` đổi được Grid, Tree, JSON và sửa được một giá trị.

### U10 — Ảnh cặp đôi component và báo cáo (R1)
- **Mục tiêu**: so component GPUI với React (Q15).
- **File**: `gt/scripts/gallery.ps1`, `gt/scripts/react-gallery/{index.html,main.tsx,shot.mjs}`, `gt/report-images/components/*.png` (tạo); `gt/REPORT.md`, `gt/COMPONENTS.md`, `gt/scripts/README.md` (sửa).
- **Bước thực hiện**:
  1. `main.tsx`: render component React thật với `gt/gallery-data.json`, provider như `frontend/src/main.tsx:24-38`, i18n từ `frontend/src/locales/i18n.ts` (en), phông `getFontFamily('segoe-ui', 'en')`; nhận `?section=&open=&theme=`.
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
| U11 b8 v2 | `card::header_text`, `card::row_top` | `medium`: `header_text(256, 1)` → (8, 240); `header_text(128, 0.5)` → (4, 120); rộng 10, zoom 1 → bề rộng 0. `row_top(0, 1)` → 32, `row_top(3, 1)` → 104, `row_top(3, 0.5)` → 52; ở 3 cỡ, `row_top(n) + rem(size, 1.5) * zoom / 2` bằng `row_center(Some(n), size) * zoom` (cạnh đúng hàng); so tới 1e-3 |
| U11 b8 v2 | `card::row_cells` | `medium`, (rộng, zoom, chữ kiểu) → (`key_x`, `name_x`, `name_width`, `type_x`, `type_width`): (256, 1, 50) → (8, 38, 154, 198, 50); (256, 1, 200) → (8, 38, 108, 152, 96); (128, 0.5, 25) → (4, 19, 77, 99, 25); chữ kiểu 0 → `type_width` 0, `type_x` 248; (40, 1, 50) → `name_width` 0, `type_width` 9,6; `small`, `large` theo công thức; so tới 1e-3 |
| U11 b8 v2 | `edge::labelled_edges` | FK 2 cột và FK 1 cột: chọn FK 2 cột → đúng 1 chỉ số, là cặp cột đầu; chọn FK kia → chỉ số của nó; hai FK cùng cặp bảng → chỉ FK được chọn; `None`, `Table(0)`, FK không có cạnh, đồ thị rỗng → rỗng |
| U12 b1 | `cli::parse` | `--schema-stdin public` → `Some("public")`; tên có dấu cách, Unicode giữ nguyên; thiếu giá trị → lỗi; kèm `--emit-sql` → lỗi; `USAGE` có cờ này |
| U12 b2 | `from_metadata` | 2 bảng 1 FK → đúng `Table`, `Column`, `ForeignKey`; `view: true` → bỏ; `pk` 0, 1, 2 → `is_pk` false, true, true; `notNull` lấy từ dữ liệu; `is_fk` theo `source_columns`; hai hành động `NoAction`; `refSchema` khác schema → `target_table` = `"other.users"`; `refSchema` rỗng → tên bảng trần; `refColumns` rỗng → `target_columns` rỗng, `build_graph` không panic; schema không có trong JSON, `schemas` rỗng → `Schema::default()`; JSON hỏng, chuỗi rỗng → `Err`; PERF-U12-01 |
| B1 b1 (go-tester) | `hasErdRust` | có file cạnh exe (thư mục tạm) → true; không có → false; đường dẫn là thư mục → false; `os.Executable` lỗi → false |
| B1 b2 (go-tester) | `openErdRust` | fake `start` nhận đúng exe, tham số `--schema-stdin public --theme dark --size medium`, stdin giống từng byte JSON native trả; `Dark` false → `light`; gọi 2 lần → `start` chạy 2 lần; native lỗi → message của `schemaMetadata` giữ nguyên, `start` không chạy; profile chưa nối → như trên; không có exe → `DBE034`, native không được gọi; `start` lỗi → `DBE034`; tham số và log không chứa password của profile |
| B1 b3 (go-tester) | `startErdRust` | chạy chính exe test ở chế độ helper: helper nhận đủ 5 MB từ stdin; huỷ ctx của lời gọi → helper vẫn chạy tới hết; exe không tồn tại → lỗi |
| B1 b4 (go-tester) | `DbHandler.HasErdRust`, `OpenErdRust` | chuyển đúng input, trả nguyên output của module |
| F1 b1–2 (react-tester) | `DbProfiles` | có exe: mục "View ERD (Rust)" ngay sau "View ERD" ở schema PostgreSQL và database MySQL; không exe → không có; `HasErdRust` lỗi → không có; `HasErdRust` không được gọi khi menu không có "View ERD"; bấm → `OpenErdRust` với đúng `request`, `dark` true/false theo theme, `OpenErd` không được gọi |
| F1 b3 (react-tester) | i18n | 7 ngôn ngữ có `contextMenu.viewErdRust` = `View ERD (Rust)` |
| U5 b1–2 | `parse_gallery`, `LoadingState` | mặc định `buttons`; section, open lạ → lỗi; `start` hai lần → true, false; sau `finish` → true |
| U5 b3–4 | `progress_view`, `submit_value`, `snap`, `add_tag` | 50/100 → 50; total 0 → `None`, animated; `" a "` → `a`; ngoài biên → min, max; tag trắng, trùng → không thêm |
| U6 b1–2 | `accepts`, `shows_error`, `filter`, `dropdown_width` | số nhận `-1.5`, từ chối `a`; pin, color → false; rỗng → tất cả; không khớp → rỗng; 100/200 → 200 |
| U6 b3–4 | `button_variants`, `validate`, `month_grid` | true → Gray, Red; false → Red, Green; 7 ký tự → lỗi, 8 → đạt; tháng 2/2028 có ngày 29, tuần từ thứ hai |
| U7 b1 | `pick_slot`, `drag_started`, `clamp_drag` | phủ 49% → giữ, 50% → đổi; quay lại chênh < 0,2 → giữ; 4 px → false, 5 → true; vượt hai biên; PERF-U7-01 |
| U7 b2–3 | `key_action`, `scroll_step`, `overflows` | Space, Enter; Ctrl+Shift+Left/Right; phím khác → `None`; `dt` 0 → đứng yên, lớn → tới đích |
| U8 b1 | `GridSelection` | click, Shift, Ctrl, kéo, mũi tên ở biên; TSV có và không header, NULL, tab trong giá trị |
| U8 b2–3 | `key_action`, `visible_range`, `should_load_more`, `fit_width`, `clip` | F2, Ctrl+0, Delete, gõ chữ, Enter, Escape, Tab; còn 10 dòng → true, đang tải → false; 48 và 600 là biên; cắt chữ Nhật không panic; PERF-U8-01 |
| U9 b1 | `mongo_value` | đủ 20 kiểu BSON; biên Int32, Int64; `parse_input` sai → `None`; `set_at`, `remove_at` giữ thứ tự khoá |
| U9 b2–3 | `mongo_docs`, `tree_rows` | sửa, thêm, xoá field → callback nhận JSON mới; đóng, mở lồng nhau, mảng rỗng, JSON hỏng; PERF-U9-01 |

### Test hồi quy
| Mã | Tester | Hành vi cũ → assert |
|---|---|---|
| RG-U11-01 | rust-tester | `parse(&[])` và mọi tổ hợp cờ cũ: `positions`, `frames` là `None`, field khác như cũ |
| RG-U11-02 | rust-tester | `appearance(Light)`, `appearance(Dark)` sau khi chuyển file: `default_edge_labels` `false`, `ui_scale` `Some(1.0)`, `lock_simplified_lod_size` `true`, `theme.surface.background` là `palette(mode).page`, `theme.edges.selected` là `palette(mode).accent` |
| RG-U11-03 | rust-tester | Với `generate(50, 1)` và mỗi lựa chọn (`None`, từng bảng, từng FK): `labelled_edges` trùng đúng tập cạnh có `edge_style(..).show_label` là `true`; `build_graph` vẫn gán `label` cho cặp cột đầu của mọi FK. Test hiện có của `node_style`, `column_view`, `visible_rows`, `quantize_font` pass nguyên trạng |
| RG-U12-01 | rust-tester | `parse(&[])`: `schema_stdin` là `None`; `--emit-sql` một mình vẫn đọc được |
| RG-B1-01 | go-tester | `OpenErd`, `TakeErdRequests`: test hiện có của `submoduleErdMng` và handler pass nguyên trạng |
| RG-F1-01 | react-tester | `HasErdRust` trả false → danh sách mục menu của schema, database, profile y như trước; "View ERD" vẫn gọi `OpenErd` với đúng tham số cũ |
| RG-F1-02 | react-tester | `HasErdRust` trả true → menu không có "View ERD" (profile chưa nối, database của PostgreSQL) cũng không có mục mới |

- Test cũ phải pass nguyên trạng: toàn bộ, trừ hai dòng dưới.
- Test cũ được phép sửa theo plan (không đổi assert nào):
  - `gt/tests/cli.rs`: hai chỗ dựng `Args` bằng literal thêm field mới với giá trị `None` (U11 thêm `positions`, `frames`; U12 thêm `schema_stdin`).
  - `frontend/src/test/pages/sql/navbar/DbProfilesErd.test.tsx`, `DbProfilesFilter.test.tsx`: factory mock của dbhandler thêm `HasErdRust`, `OpenErdRust`; `callIPC` mock trả `false` khi được gọi với `HasErdRust`.

## Checklist verifier
- [ ] `s3b-check verify --only ui` có dòng của `tools/erd-gpui-trial` và PASS (không nhận kết quả bỏ qua).
- [ ] `git diff --stat` so với staging chỉ có `tools/erd-gpui-trial/**`, `sprints/sprint-23/`, `memory/`, các file ghi ở mục File của U12, B1, F1, bindings sinh lại và test của chúng; `git status` không hiện `target/`, `out/`, `build/bin/`, exe của PresentMon.
- [ ] `go tool wails3 task tools:erd-gpui-trial` chép được exe vào `build/bin/`; lệnh ở case "chạy thật" của U12 mở đúng cửa sổ.
- [ ] `gc/` không có `use crate::erd` hay `use crate::schema`; mã màu (`rgb(`, `rgba(`, `hsla(`, `#rrggbb`) chỉ có trong `gt/src/theme/`; `gt/src/` không gọi `shadow` ngoài `shadow = false`, không gradient, không độ đậm chữ ngoài 400 và 600.
- [ ] Mọi số trong `REPORT.md` có dòng CSV hoặc JSON tương ứng ghi trong log U4 hay U11; cổng 1 chấm đúng ngưỡng của U11; không còn code đo tạm của U11 bước 1, 7 và 8 (`grep -rn ERD_OFF gt/src` rỗng).
- [ ] Log của U11 bước 8 vòng 2 có số pixel khác cho đủ các cặp ảnh ở điểm 1; điểm 2 hoặc 3 bị bỏ thì log ghi lý do kèm cặp ảnh.
- [ ] Bảng "Mượt hơn React" lấy số hai bên cùng buổi, cùng cách đo, 5 lần, màn hình 120 Hz; `measure-smooth.ps1 -Analyze gt/out/smooth/<thư mục của lần đo>` ra đúng số trong bảng, không lần nào không hợp lệ.
- [ ] Mở gallery ở 8 mục, 2 theme, 3 cỡ: không lỗi; đủ 30 cặp ảnh (chỉ khi đã qua cổng dừng).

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
- U11 bước 8 vòng 2: card vẽ cùng thứ tự lớp, màu, cỡ chữ với cây `div` cũ và không vẽ ra ngoài `bounds`; nhãn trong `store` luôn khớp `Selection` sau `select`, đổi theme, đổi cỡ; log có số pixel khác của từng cặp ảnh.
- Hàm `render` không tính layout, không tìm kiếm, không cấp phát theo tổng số bảng hay số dòng.
- Không được đổi: ERD hiện tại (`OpenErd`, `ERD/`), các DLL, `test-env/`, installer. App chỉ đổi đúng các file ghi ở B1, F1 và `Taskfile.yml` của U12.

## Tiêu chí xong của branch
- Bảng "Mượt hơn React" đạt đủ sáu ô theo ngưỡng ở Quyết định 13; menu "View ERD (Rust)" mở được schema thật; mọi RG pass.
- Bản thử mở được 1000 và 2000 bảng, thao tác đủ như U3; test của crate pass; `REPORT.md` chấm đủ năm cổng; giao diện đúng §Hợp đồng thiết kế ở 2 theme, 3 cỡ.
- Qua cổng dừng: `gc/` có đủ component chuyển được và ảnh cặp đôi. Người dùng dừng ở cổng: branch xong sau U11, U5–U10 ghi `(bỏ: người dùng dừng ở cổng)`.
- Mục `chờ người dùng` và ảnh cặp đôi giao người dùng ở bước UAT.
