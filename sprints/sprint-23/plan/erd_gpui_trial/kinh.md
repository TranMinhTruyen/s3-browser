# Kiểu kính trong gallery (M4) — SP-23/erd_gpui_trial

- Phần chung của U24–U28, đọc cùng file task. Dữ kiện: `bs-16`. Trả lời: Q36–Q41 ở `plan.md`. Thư viện: GPUI Kit 1.1.0, không thêm dependency.
- Học thiết kế của `canraenn9/solis` (Rust + Slint, GPL-3.0, commit `f5b8281`), **không chép code**. Số do plan này chốt; không mở repo đó.
- Đặc trưng: mặt kính mỏng; viền trắng 1 px sáng nhất ở góc trên trái và dưới phải, tắt dần dọc cạnh; nút có màu là khối phẳng, **không viền**. Không bóng, không vầng sáng khi bấm, nút không nổi, không co.

## Phạm vi
- Chỉ cửa sổ `erd-gpui-gallery`, đủ 8 mục, theme sáng và tối. Mặc định tắt.
- ERD (`main.rs`, `erd/`), app, `AppTheme`, `kit_theme`, `apply_kit_colors`, `set_app_theme`, mọi hàm `style()` và `theme/tokens.rs`: không đổi. Bo góc giữ D2.
- D5 (không bóng, không chuyển sắc) và D7 (co tức thời) chỉ được lệch khi kính bật. Kính tắt thì D1–D10 đúng như trước.

## Chữ ký chung
```rust
// cli.rs, cạnh UiMode; theme/mod.rs re-export như UiMode
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub enum GlassMode { #[default] Off, Sample }           // cờ --glass off|sample
// GalleryArgs thêm: pub glass: GlassMode

// theme/glass.rs: số, màu và hàm thuần
impl Global for GlassMode {}
pub fn active(cx: &App) -> Option<GlassMode>;           // try_global; Off hoặc chưa đặt → None
pub enum Surface { Control, Panel, Floating }
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct GlassStyle { pub top: Hsla, pub bottom: Hsla, pub rim: Hsla, pub lit: Hsla, pub ring: Hsla, pub glow: Hsla }
pub fn surface(kind: Surface, mode: UiMode) -> GlassStyle;
pub fn filled(color: Hsla) -> GlassStyle;     // phẳng: top = bottom = color, bốn số còn lại trong suốt
pub fn thin(style: GlassStyle) -> GlassStyle;  // khung nhỏ: alpha rim × 0.7, alpha lit × 0.55; ring, glow trong suốt
pub fn plain(style: GlassStyle) -> GlassStyle; // lit, ring, glow trong suốt; giữ top, bottom, rim
pub fn tint_steps(base: GlassStyle, tint: Hsla) -> [GlassStyle; 3]; // thường; top, bottom phủ tint một lần bằng over; phủ hai lần
pub fn edge_steps(base: GlassStyle) -> [GlassStyle; 3];             // thường; alpha rim × 1.5; alpha rim × 2 (tối đa 1)
pub fn at(steps: &[GlassStyle; 3], t: f32) -> GlassStyle; // t kẹp 0–2, đổi sang Rgba rồi nội suy thẳng 4 kênh giữa hai bước kề; t = 0, 1, 2 → trả đúng phần tử, không đổi kiểu màu
pub fn tint_target(hovered: bool, pressed: bool, enabled: bool) -> f32; // 0 thường hoặc khoá, 1 rê, 2 nhấn (thắng rê)
pub fn popover(mode: UiMode) -> Hsla;                   // đục, cho menu và danh sách của kit
pub fn over(top: Hsla, under: Hsla) -> Hsla;            // trộn alpha, under đục
pub fn contrast(a: Hsla, b: Hsla) -> f32;               // tỉ lệ WCAG, hai màu đục
// Spot, Backdrop, backdrop(mode): giữ như code U24
pub const TINT: Duration;             // 140 ms: đổi màu khi rê, nhấn
pub const SPRING_RESPONSE: Duration;  // 220 ms
pub const SPRING_DAMPING: f32;        // 0.6: icon của ActionIcon, công tắc trượt
pub const SLIDE_DAMPING: f32;         // 1.0: đoạn chọn của SegmentedControl
pub fn glide(damping: f32, reduced: bool) -> Spring; // Spring::new(SPRING_RESPONSE).with_damping(damping).with_travel(!reduced)
pub fn press_target(pressed: bool, enabled: bool, reduced: bool) -> f32; // cỡ icon: 0.9 hoặc 1

// gc/glass.rs: phần vẽ
pub fn layer(style: GlassStyle, radius: Corners<Pixels>) -> impl IntoElement; // một canvas absolute phủ kín cha
// pub(in crate::gc), xem §Trạng thái chuyển động
struct Press { hovered: bool, mouse: bool, key: bool }
struct Pane { steps: [GlassStyle; 3], press: Entity<Press>, enabled: bool }
impl Pane { fn style(&self, id, focused, window, cx) -> GlassStyle; fn pressed(&self, cx) -> bool; fn watch(&self, element) -> Stateful<Div>; }
```
## Số
| Tên | Sáng | Tối |
|---|---|---|
| `Control` top / bottom | `#0b0d14` α 0,05 / 0,09 | trắng α 0,10 / 0,06 |
| `Panel` top / bottom | trắng α 0,78 / 0,66 | `#272729` α 0,70 / 0,60 |
| `Floating` top / bottom, **đục** | `#ffffff` / `#f1f3f8` | `#343438` / `#29292d` |
| `rim` (viền 1 px cả vòng) | `Control` trắng α 0,35; `Panel` trắng α 0,50; `Floating` đen α 0,12 | `Control` trắng α 0,14; `Panel`, `Floating` trắng α 0,20 |
| `lit` (góc trên trái) | `Control` trắng α 0,39; `Panel` trắng α 0,71; `Floating` trong suốt | `Control` trắng α 0,32; `Panel`, `Floating` trắng α 0,59 |
| `ring` (vòng trong) | `Panel` trắng α 0,22; còn lại trong suốt | `Panel`, `Floating` trắng α 0,09; `Control` trong suốt |
| `glow` (ánh màu ở đáy) | `Panel`, `Floating` `#599cde` α 0,06; `Control` trong suốt | `Panel`, `Floating` `#599cde` α 0,04; `Control` trong suốt |
| `popover` | `#f8f9fc` | `#2e2e32` |

- "Trong suốt" là `transparent_black()`. `Floating` sáng không có `lit`, `ring`: trắng trên nền trắng không thấy.
- **Chữ phải đọc được** (test ràng buộc): `ink` trên `Control`, `Panel`, `Floating`, `popover` ≥ 4,5:1 và `muted` trên `Panel`, `Floating` ≥ 4,5:1 (đáy tính cả `glow`), với nền là mọi màu của nền mẫu. Chữ `danger` ≥ 3:1, chỉ đặt trên `Panel` (nút `QuietDanger`, ô nhập). Các số trên đã tính là qua, test so đúng từng số: `rust-ui` **không tự chỉnh**; test trượt dù code đúng số → dừng, "Báo cho planner".

## Cách vẽ
`layer` là **một** `canvas(..).absolute().inset_0()`, con đầu tiên của phần tử cha `relative()`. Trong `paint`, theo thứ tự:
1. `paint_quad` nền: `linear_gradient(180., top, bottom)`, viền 1 px `rim`, bo `radius`. `top == bottom` → tô thẳng màu đó.
2. `glow`: quad ở đáy, rộng bằng khung, cao `min(38% chiều cao, 70 px)`, hai góc dưới bo như khung, chuyển sắc từ `glow` alpha 0 xuống `glow`. Chiều cao này < 2 lần bán kính lớn nhất → không vẽ.
3. `ring`: hai quad chỉ có viền 1 px, thụt vào 1 px (màu `ring`) và 2 px (alpha `ring` × 0,4), bán kính trừ đúng số thụt, không dưới 0.
4. `lit`, với `b = min(max(bán kính lớn nhất, 6 px), cạnh ngắn / 2)`:
   - Góc: vẽ lại quad khung chỉ có viền 1 px, trong `with_content_mask` là ô vuông `b` ở góc trên trái (màu `lit`), rồi góc dưới phải (alpha `lit` × 0,8).
   - Cạnh dài, mỗi cạnh hai quad cao 1 px nối nhau ở 55% đoạn giữa hai góc `b`: cạnh trên từ trái sang phải `lit` → `rim` × 0,6 → alpha 0; cạnh dưới từ phải sang trái `lit` × 0,8 → `rim` × 0,4 → alpha 0.
   - Cạnh bên, mỗi cạnh một quad rộng 1 px: trái từ trên xuống `lit` → alpha 0; phải từ dưới lên `lit` × 0,8 → alpha 0.

Bước 2, 3, 4 chỉ chạy khi alpha của màu đó > 0; đoạn dài ≤ 0 thì bỏ. "× số" là nhân alpha. Không vẽ gì ra ngoài `bounds`. Không dùng `paint_path`, bóng, ảnh, texture hay cửa sổ con.

### Trạng thái chuyển động
`Press` (`use_keyed_state`) giữ rê, nhấn chuột, nhấn phím. `Pane::style` = `at(&steps, t)`, `t` là một `transition` tới `tint_target(..)` trong `TINT`. Phần tử có trạng thái thêm 2 entity (`Press`, `t`); riêng `ActionIcon` thêm lò xo của icon là 3. Chỉ tạo khi `active(cx)` là `Some`. Không tự gọi `request_animation_frame`: `transition`, `spring` của kit tự xin khung khi đang chạy, đứng yên thì không. "Giảm chuyển động" → đổi màu tức thời (kit tự làm theo `set_reduce_motion_preference`).

### Nguồn chuyển động
Đã có code (U25 bước 0). Gallery chỉ theo công tắc "Giảm chuyển động" (mặc định tắt), không theo "Animation effects" của Windows; `set_look` là nơi duy nhất nối công tắc với kit. ERD vẫn theo Windows.
- Cờ `--still`: mở với chuyển động của kit đứng yên, chỉ để đo và chụp; `gallery.ps1` tự truyền. Thử tay ở đợt cuối mở **không** `--still`.

## Quy tắc cho mọi component
- `match glass::active(cx)`: `None` → đúng cây phần tử cũ, không thêm phần tử, state, closure hay cấp phát. `Some` → thay `.bg/.border` của khung bằng `layer`.
- Mỗi khung nhiều nhất một `layer`; hai lưới có hai (U27 bước 3, 4). **Không** gắn `layer` vào ô, hàng, dòng, node, option, chip hay badge: badge chỉ đổi nền theo `glass::badge` (U26); hàng, option đang chọn giữ màu cũ, vốn đã phẳng như Solis.
- Khoá: không chuyển động, giữ màu khoá cũ. Focus bằng phím: vẫn là `focus_ring`.
- Lớp nổi dùng `Floating` đục, vì gpui không làm mờ được nội dung trong cửa sổ; riêng nền toast theo `glass::toast` (U26), cũng đục. Menu chuột phải và danh sách Select của kit chỉ nhận màu `popover`: không có viền sáng, ghi là điểm khác.
- Mã màu và số chỉ ở `theme/glass.rs`.
## Đóng task
U25–U27 **không mở app** (test gọi exe cũng tính), **không chạy `s3b-check verify --only ui`**; chỉ chạy lệnh ở [dong-task.md](dong-task.md), đọc trước khi chạy test. Phần còn lại dời sang [dot-cuoi.md](dot-cuoi.md).

## So ảnh ERD
Mốc: `gt/out/glass/erd-before/` (U24 bước 1). Chụp lại đúng cách đó, so từng điểm ảnh, từng kênh màu với ảnh mốc cùng theme (render có nhiễu, log 148).
- **Đạt**: mọi kênh lệch ≤ 1 mức (thang 0–255) **và** ≤ 100 điểm khác mỗi ảnh.
- Có điểm lệch > 1 mức → không đạt.
- Lệch ≤ 1 mức nhưng > 100 điểm → chụp lại một lần; vẫn > 100 → không đạt.
- Log ghi số điểm khác và mức lệch lớn nhất của từng ảnh. Kích thước ảnh khác mốc → không đạt.

## Ngân sách RAM
Private Working Set theo Quyết định 15, bản release thường, đọc 15 giây sau khi cửa sổ sẵn sàng, sáng, medium, 1280x800, 3 lần mỗi ca, mỗi lần một process mới, lấy trung vị. Đo bằng `gallery.ps1 -Ram` (U24). Chỉ dừng process do script mở; máy khoá → `BLOCKED`.

Chỉ đo ở đợt cuối (`dot-cuoi.md` C), mọi số chấm ngưỡng đo với `--still`. Hai bản `before`, `u24` không có cờ đó, nên chỉ đo khi "Animation effects" của Windows đang tắt; đang bật → dùng số ở log 145 (`before`), 148 (`u24`), ghi rõ trong bảng.

| So sánh | Ngưỡng | Vượt thì |
|---|---|---|
| kính tắt − mốc `before`, từng mục | ≤ 1,0 MB | đo lại 5 lần cả hai bản; vẫn vượt → tìm phần cấp phát, sửa một lần; vẫn vượt → dừng, hỏi |
| kính bật − kính tắt, từng mục | ≤ 5,0 MB | `data_grid`, `mongo`: §Bỏ kính; mục khác: dừng, hỏi |
| `data_grid` đứng yên | ≤ 70 MB | kính bật: §Bỏ kính; kính tắt: dừng, hỏi |
| trần mongo của Q34 (25/60/35 MB) và các trần của U8 bước 8, kính bật | như cũ | §Bỏ kính |
| CPU khi đứng yên 10 giây, kính bật | không cao hơn kính tắt quá 0,5 điểm % của một nhân | sửa; vẫn vượt → dừng, hỏi |

"Dừng, hỏi": theo `dot-cuoi.md` §Xử lý, ghi "Cần hỏi người dùng" kèm bảng số mọi mục đã đo và phần nào của kính gây tăng (đo khi bỏ riêng phần đó). Không tự bỏ hiệu ứng, không nới ngưỡng, trừ mục dưới.

### Bỏ kính ở `data_grid`, `mongo`
Người dùng đã chốt (2026-12-31): kính làm mục `data_grid` hoặc `mongo` vượt một ngưỡng RAM ở bảng trên thì mục đó giữ đường vẽ cũ khi bật kính, **không hỏi lại**.
- Vẫn làm kính trước; quyết riêng từng mục bằng số của đợt cuối, theo U27 bước 9.
- Vượt CPU, hay vượt khi kính tắt: vẫn theo bảng trên.
- Log và `REPORT.md` có số trước và sau khi bỏ.
