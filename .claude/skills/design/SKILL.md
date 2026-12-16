---
version: alpha
name: Apple-design-analysis
description: Giao diện ưu tiên ảnh chụp, biến trang tiếp thị thành phòng trưng bày bảo tàng. Các tile sản phẩm tràn viền xen kẽ nền sáng và nền tối, đi cùng tiêu đề SF Pro Display có letter-spacing âm và một màu tương tác duy nhất là Action Blue (#0066cc). Phần khung UI lùi lại để sản phẩm tự lên tiếng — không gradient trang trí, không bóng trên khung UI, chỉ một drop-shadow đặc trưng dưới ảnh sản phẩm đặt trên bề mặt.

colors:
  primary: "#0066cc"
  primary-focus: "#0071e3"
  primary-on-dark: "#2997ff"
  ink: "#1d1d1f"
  body: "#1d1d1f"
  body-on-dark: "#ffffff"
  body-muted: "#cccccc"
  ink-muted-80: "#333333"
  ink-muted-48: "#7a7a7a"
  divider-soft: "#f0f0f0"
  hairline: "#e0e0e0"
  canvas: "#ffffff"
  canvas-parchment: "#f5f5f7"
  surface-pearl: "#fafafc"
  surface-tile-1: "#272729"
  surface-tile-2: "#2a2a2c"
  surface-tile-3: "#252527"
  surface-black: "#000000"
  surface-chip-translucent: "#d2d2d7"
  on-primary: "#ffffff"
  on-dark: "#ffffff"

typography:
  hero-display:
    fontFamily: "SF Pro Display, system-ui, -apple-system, sans-serif"
    fontSize: 56px
    fontWeight: 600
    lineHeight: 1.07
    letterSpacing: -0.28px
  display-lg:
    fontFamily: "SF Pro Display, system-ui, -apple-system, sans-serif"
    fontSize: 40px
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: 0
  display-md:
    fontFamily: "SF Pro Text, system-ui, -apple-system, sans-serif"
    fontSize: 34px
    fontWeight: 600
    lineHeight: 1.47
    letterSpacing: -0.374px
  lead:
    fontFamily: "SF Pro Display, system-ui, -apple-system, sans-serif"
    fontSize: 28px
    fontWeight: 400
    lineHeight: 1.14
    letterSpacing: 0.196px
  lead-airy:
    fontFamily: "SF Pro Text, system-ui, -apple-system, sans-serif"
    fontSize: 24px
    fontWeight: 300
    lineHeight: 1.5
    letterSpacing: 0
  tagline:
    fontFamily: "SF Pro Display, system-ui, -apple-system, sans-serif"
    fontSize: 21px
    fontWeight: 600
    lineHeight: 1.19
    letterSpacing: 0.231px
  body-strong:
    fontFamily: "SF Pro Text, system-ui, -apple-system, sans-serif"
    fontSize: 17px
    fontWeight: 600
    lineHeight: 1.24
    letterSpacing: -0.374px
  body:
    fontFamily: "SF Pro Text, system-ui, -apple-system, sans-serif"
    fontSize: 17px
    fontWeight: 400
    lineHeight: 1.47
    letterSpacing: -0.374px
  dense-link:
    fontFamily: "SF Pro Text, system-ui, -apple-system, sans-serif"
    fontSize: 17px
    fontWeight: 400
    lineHeight: 2.41
    letterSpacing: 0
  caption:
    fontFamily: "SF Pro Text, system-ui, -apple-system, sans-serif"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.43
    letterSpacing: -0.224px
  caption-strong:
    fontFamily: "SF Pro Text, system-ui, -apple-system, sans-serif"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 1.29
    letterSpacing: -0.224px
  button-large:
    fontFamily: "SF Pro Text, system-ui, -apple-system, sans-serif"
    fontSize: 18px
    fontWeight: 300
    lineHeight: 1.0
    letterSpacing: 0
  button-utility:
    fontFamily: "SF Pro Text, system-ui, -apple-system, sans-serif"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.29
    letterSpacing: -0.224px
  fine-print:
    fontFamily: "SF Pro Text, system-ui, -apple-system, sans-serif"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 1.0
    letterSpacing: -0.12px
  micro-legal:
    fontFamily: "SF Pro Text, system-ui, -apple-system, sans-serif"
    fontSize: 10px
    fontWeight: 400
    lineHeight: 1.3
    letterSpacing: -0.08px
  nav-link:
    fontFamily: "SF Pro Text, system-ui, -apple-system, sans-serif"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 1.0
    letterSpacing: -0.12px

rounded:
  none: 0px
  xs: 5px
  sm: 8px
  md: 11px
  lg: 18px
  pill: 9999px
  full: 9999px

spacing:
  xxs: 4px
  xs: 8px
  sm: 12px
  md: 17px
  lg: 24px
  xl: 32px
  xxl: 48px
  section: 80px

components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.body}"
    rounded: "{rounded.pill}"
    padding: 11px 22px
  button-primary-focus:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.pill}"
  button-primary-active:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.pill}"
  button-secondary-pill:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.primary}"
    typography: "{typography.body}"
    rounded: "{rounded.pill}"
    padding: 11px 22px
  button-dark-utility:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-dark}"
    typography: "{typography.button-utility}"
    rounded: "{rounded.sm}"
    padding: 8px 15px
  button-pearl-capsule:
    backgroundColor: "{colors.surface-pearl}"
    textColor: "{colors.ink-muted-80}"
    typography: "{typography.caption}"
    rounded: "{rounded.md}"
    padding: 8px 14px
  button-store-hero:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.button-large}"
    rounded: "{rounded.pill}"
    padding: 14px 28px
  button-icon-circular:
    backgroundColor: "{colors.surface-chip-translucent}"
    textColor: "{colors.ink}"
    rounded: "{rounded.full}"
    size: 44px
  text-link:
    backgroundColor: transparent
    textColor: "{colors.primary}"
    typography: "{typography.body}"
  text-link-on-dark:
    backgroundColor: transparent
    textColor: "{colors.primary-on-dark}"
    typography: "{typography.body}"
  global-nav:
    backgroundColor: "{colors.surface-black}"
    textColor: "{colors.on-dark}"
    typography: "{typography.nav-link}"
    height: 44px
  sub-nav-frosted:
    backgroundColor: "{colors.canvas-parchment}"
    textColor: "{colors.ink}"
    typography: "{typography.tagline}"
    height: 52px
  product-tile-light:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.display-lg}"
    rounded: "{rounded.none}"
    padding: 80px
  product-tile-parchment:
    backgroundColor: "{colors.canvas-parchment}"
    textColor: "{colors.ink}"
    typography: "{typography.display-lg}"
    rounded: "{rounded.none}"
    padding: 80px
  product-tile-dark:
    backgroundColor: "{colors.surface-tile-1}"
    textColor: "{colors.on-dark}"
    typography: "{typography.display-lg}"
    rounded: "{rounded.none}"
    padding: 80px
  product-tile-dark-2:
    backgroundColor: "{colors.surface-tile-2}"
    textColor: "{colors.on-dark}"
    rounded: "{rounded.none}"
  product-tile-dark-3:
    backgroundColor: "{colors.surface-tile-3}"
    textColor: "{colors.on-dark}"
    rounded: "{rounded.none}"
  store-utility-card:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.lg}"
    padding: 24px
  configurator-option-chip:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.caption}"
    rounded: "{rounded.pill}"
    padding: 12px 16px
  configurator-option-chip-selected:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
  search-input:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.pill}"
    padding: 12px 20px
    height: 44px
  floating-sticky-bar:
    backgroundColor: "{colors.canvas-parchment}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    height: 64px
    padding: 12px 32px
  environment-quote-card:
    backgroundColor: "{colors.surface-tile-1}"
    textColor: "{colors.on-dark}"
    typography: "{typography.display-lg}"
    rounded: "{rounded.none}"
    padding: 80px
  footer:
    backgroundColor: "{colors.canvas-parchment}"
    textColor: "{colors.ink-muted-80}"
    typography: "{typography.fine-print}"
    padding: 64px
---

## Tổng quan

Giao diện web của Apple là mẫu mực về **ảnh sản phẩm được tôn lên bằng UI gần như vô hình**. Mỗi trang là một chồng "tile" sản phẩm tràn hết chiều ngang, xen kẽ nền sáng và nền tối. Tile nào cũng căn giữa quanh một tiêu đề hero, một dòng tagline, hai nút CTA pill nhỏ màu xanh và một ảnh render sản phẩm cực kỳ sắc nét. Không có gì cạnh tranh với sản phẩm. Chữ tự tin nhưng kín đáo. Màu nền chỉ là trắng tinh, trắng ngà (parchment) hoặc tile gần đen. Phần tử tương tác chỉ dùng một màu xanh dịu duy nhất.

Mật độ thấp khác thường, kể cả so với chuẩn SaaS hiện nay. Mỗi tile chiếm khoảng một viewport và không có chi tiết trang trí: không viền, không gradient, không khung trang trí, không bóng trên tiêu đề. Cảm giác nổi khối chỉ xuất hiện khi ảnh sản phẩm đặt trên một bề mặt (một bóng mềm duy nhất `rgba(0, 0, 0, 0.22) 3px 5px 30px` để tạo sức nặng thị giác). Kết quả là một catalog giống phòng trưng bày bảo tàng: bức tường biến mất, chỉ còn hiện vật.

Các trang store và shop giữ cùng bộ khung nhưng đổi chế độ. Trang cấu hình sản phẩm (iPhone 17 Pro, lưới phụ kiện) dùng lưới sít các card tiện ích màu trắng, bo góc `{rounded.lg}` (18px), viền mảnh, đi kèm một dải sub-nav mỏng luôn hiện. Trang môi trường tối hơn và mang chất tạp chí hơn. Trên cả năm trang, hệ chữ, nhịp khoảng cách và màu nhấn xanh duy nhất đều nhất quán: một ngôn ngữ thiết kế được thể hiện ở các cường độ khác nhau.

**Đặc điểm chính:**
- Trình bày ưu tiên ảnh; UI lùi lại để sản phẩm tự lên tiếng.
- Các section tile tràn viền xen kẽ: trắng/parchment ↔ gần đen; chính sự đổi màu là đường phân cách section.
- Một màu nhấn xanh duy nhất (`{colors.primary}` — #0066cc) dùng cho mọi phần tử tương tác. Không có màu thương hiệu thứ hai.
- Hai kiểu nút: CTA pill nhỏ màu xanh (`{rounded.pill}`) và nút tiện ích chữ nhật gọn (`{rounded.sm}`).
- SF Pro Display + SF Pro Text, với letter-spacing âm ở cỡ display để tạo cảm giác tiêu đề "Apple tight" đặc trưng.
- Độ nổi rất nhẹ, chỉ dùng khi ảnh sản phẩm cần không gian thở: đúng một drop-shadow trong toàn hệ thống.
- Nav hai hàng sít nhau: `{component.global-nav}` mảnh + `{component.sub-nav-frosted}` riêng của từng sản phẩm, có CTA chính luôn nằm bên phải.
- Nhịp section lặp lại trên nhiều trang: hero sáng → tile sản phẩm tối → tile tiện ích sáng → tile tối → footer parchment, một nhịp đoán trước được.

## Màu sắc

> **Các trang đã phân tích:** trang chủ, môi trường, store, trang mua iPhone 17 Pro, trang danh mục phụ kiện. Hệ màu giống hệt nhau trên cả năm trang; chỉ tỉ lệ các chế độ bề mặt là khác.

### Thương hiệu & màu nhấn
- **Action Blue** (`{colors.primary}` — #0066cc): Màu tương tác duy nhất ở cấp thương hiệu. Dùng cho mọi liên kết chữ, mọi CTA pill xanh ("Learn more", "Buy") và gốc của vòng focus. Đây là tín hiệu "bấm vào tôi" kín đáo nhưng có ở khắp nơi của Apple. Trạng thái nhấn trông hơi đậm hơn nhờ hiệu ứng thu nhỏ khi active, không phải nhờ đổi mã hex.
- **Focus Blue** (`{colors.primary-focus}` — #0071e3): Sáng hơn Action Blue một chút, chỉ dành cho vòng focus bàn phím trên nút (`outline: 2px solid`).
- **Sky Link Blue** (`{colors.primary-on-dark}` — #2997ff): Xanh sáng hơn, dùng trên bề mặt tối cho liên kết trong đoạn văn và chú thích nội dòng, nơi Action Blue sẽ chìm vào nền tile.

### Bề mặt
- **Pure White** (`{colors.canvas}` — #ffffff): Nền chủ đạo. Dùng cho nội dung, card tiện ích, tile store, lưới cấu hình.
- **Parchment** (`{colors.canvas-parchment}` — #f5f5f7): Màu trắng ngà đặc trưng của Apple. Dùng cho các tile sáng xen kẽ, vùng footer và nền trang mặc định ở các section tiện ích của store. Chỉ khác màu trắng vừa đủ để tạo nhịp.
- **Pearl Button** (`{colors.surface-pearl}` — #fafafc): Gần trắng, dùng làm nền cho nút phụ kiểu "ghost". Sáng hơn nền parchment để nút vẫn nhận ra là nút trên `{colors.canvas-parchment}`.
- **Near-Black Tile 1** (`{colors.surface-tile-1}` — #272729): Bề mặt tile tối chính trong lưới sản phẩm ở trang chủ.
- **Near-Black Tile 2** (`{colors.surface-tile-2}` — #2a2a2c): Sáng hơn một nấc rất nhỏ, dùng khi một tile tối nằm ngay trên hoặc dưới Tile 1 để tách nhau thật nhẹ.
- **Near-Black Tile 3** (`{colors.surface-tile-3}` — #252527): Tối hơn một nấc rất nhỏ, dùng ở đáy chồng tile và trong khung video/trình phát nhúng.
- **Pure Black** (`{colors.surface-black}` — #000000): Dành cho khoảng đen thật sự: nền trình phát video, lớp phủ ảnh tràn viền, nền thanh global nav.
- **Translucent Chip Gray** (`{colors.surface-chip-translucent}` — #d2d2d7): Mã hex gốc của chip xám trong mờ, phủ trên ảnh cho các nút điều khiển tròn. Khi chạy thật dùng alpha khoảng 64%, tức `rgba(210, 210, 215, 0.64)`.

### Chữ
- **Near-Black Ink** (`{colors.ink}` — #1d1d1f): Giọng của mọi tiêu đề, mọi đoạn văn và nền của nút tiện ích tối. Chọn màu này thay vì đen tuyệt đối để trang giống ảnh chụp hơn là bản in.
- **Body** (`{colors.body}` — #1d1d1f): Cùng mã hex với ink. Apple dùng một tông gần đen cho mọi chữ trên bề mặt sáng.
- **Body On Dark** (`{colors.body-on-dark}` — #ffffff): Mọi chữ trên tile tối và trên thanh global nav.
- **Body Muted** (`{colors.body-muted}` — #cccccc): Chữ phụ trên tile tối, nơi trắng tinh sẽ quá gắt.
- **Ink Muted 80** (`{colors.ink-muted-80}` — #333333): Chữ trên bề mặt trắng của Pearl Button, dịu hơn đen tuyệt đối một chút.
- **Ink Muted 48** (`{colors.ink-muted-48}` — #7a7a7a): Chữ nút bị vô hiệu hoá và chữ pháp lý cỡ nhỏ.

### Đường mảnh & viền
- **Divider Soft** (`{colors.divider-soft}` — #f0f0f0): Tông "viền" của nút phụ, đóng vai trò như bóng dạng vòng hơn là một đường kẻ rõ. Khi chạy thật thường dùng `rgba(0, 0, 0, 0.04)`.
- **Hairline** (`{colors.hairline}` — #e0e0e0): Viền mảnh 1px trên card tiện ích của store và chip cấu hình.

### Gradient thương hiệu
**Không có gradient trang trí.** Chiều sâu không khí trong ảnh sản phẩm (cụm camera iPhone 17 Pro, dây Apple Watch, phản chiếu trên AirPods) nằm sẵn trong ảnh, không phải lớp phủ gradient CSS. Hero của trang môi trường dùng không khí của ảnh chụp (cảnh núi lúc bình minh) nhưng không định nghĩa token gradient nào. Apple là trang thương hiệu cao cấp hiếm hoi hoàn toàn không có design token dựa trên gradient.

## Kiểu chữ

### Họ phông
- **Display**: `SF Pro Display, system-ui, -apple-system, sans-serif` — phông display độc quyền của Apple, tối ưu cho cỡ ≥ 19px. Tạo nên giọng của mọi tiêu đề.
- **Body / UI**: `SF Pro Text, system-ui, -apple-system, sans-serif` — biến thể tối ưu cho văn bản, dùng cho đoạn văn, chú thích, nút và liên kết dưới 20px.
- **Tính năng OpenType**: bật `font-variant-numeric: numerator` cho liên kết dạng số (bảng giá, bảng thông số). Cỡ display dựa vào tracking sít thay vì ligature theo ngữ cảnh.

### Phân cấp

| Token | Cỡ | Độ đậm | Chiều cao dòng | Letter-spacing | Dùng cho |
|---|---|---|---|---|---|
| `{typography.hero-display}` | 56px | 600 | 1.07 | -0.28px | Tiêu đề hero; tracking "Apple tight" đặc trưng |
| `{typography.display-lg}` | 40px | 600 | 1.10 | 0 | Tiêu đề trên đầu mọi tile sản phẩm |
| `{typography.display-md}` | 34px | 600 | 1.47 | -0.374px | Tiêu đề section (SF Pro Text ở tỉ lệ display) |
| `{typography.lead}` | 28px | 400 | 1.14 | 0.196px | Chữ phụ của tile sản phẩm |
| `{typography.lead-airy}` | 24px | 300 | 1.5 | 0 | Đoạn dẫn ở trang môi trường (độ đậm 300 hiếm gặp) |
| `{typography.tagline}` | 21px | 600 | 1.19 | 0.231px | Tagline phụ của tile; tên danh mục ở sub-nav |
| `{typography.body-strong}` | 17px | 600 | 1.24 | -0.374px | Nhấn mạnh trong dòng |
| `{typography.body}` | 17px | 400 | 1.47 | -0.374px | Đoạn văn mặc định |
| `{typography.dense-link}` | 17px | 400 | 2.41 | 0 | Danh sách liên kết ở footer / tiện ích store (giãn dòng rộng) |
| `{typography.caption}` | 14px | 400 | 1.43 | -0.224px | Chú thích phụ, chữ trên nút |
| `{typography.caption-strong}` | 14px | 600 | 1.29 | -0.224px | Chú thích nhấn mạnh |
| `{typography.button-large}` | 18px | 300 | 1.0 | 0 | CTA hero của store (độ đậm 300 hiếm gặp) |
| `{typography.button-utility}` | 14px | 400 | 1.29 | -0.224px | Nhãn nút tiện ích/nav |
| `{typography.fine-print}` | 12px | 400 | 1.0 | -0.12px | Chữ nhỏ, nội dung footer |
| `{typography.micro-legal}` | 10px | 400 | 1.3 | -0.08px | Tuyên bố pháp lý cỡ rất nhỏ |
| `{typography.nav-link}` | 12px | 400 | 1.0 | -0.12px | Mục menu của global nav |

### Nguyên tắc

- **Letter-spacing âm ở cỡ display.** Mọi tiêu đề từ 17px trở lên đều siết tracking nhẹ (`-0.12 → -0.374px`). Đây là thứ tạo nên nhịp tiêu đề "Apple tight" nổi tiếng. Không bao giờ dùng ở 12px trở xuống.
- **Đoạn văn cỡ 17px, không phải 16px.** Apple phá lệ của SaaS và đặt đoạn văn ở 17px. Một pixel thêm đó cho trang nhịp "đọc, không phải lướt" không lẫn vào đâu được.
- **Độ đậm 300 có thật nhưng hiếm.** Được dùng có chủ đích ở vài chỗ chữ lớn (`{typography.button-large}` 18px/300 và `{typography.lead-airy}` 24px/300). Đây không phải sơ suất mà là tín hiệu không khí nhẹ nhàng, dành cho những lúc nội dung cần cảm giác thoáng.
- **Tiêu đề dùng độ đậm 600, không phải 700.** Tiêu đề của Apple nằm ở độ đậm 600. Độ đậm 700 được dùng dè sẻn cho `{typography.tagline}` (21px) khi cần khẳng định hơn một chút.
- **Chiều cao dòng tuỳ ngữ cảnh.** Cỡ display dùng 1.07–1.19 (sít). Đoạn văn dùng 1.47. Các chồng liên kết tiện ích ở footer/store dùng mức giãn bất thường 2.41 (`{typography.dense-link}`). Con số 2.41 không phải lỗi: nhờ nó mà các cột liên kết dày đặc ở footer có chỗ thở.
- **Cố ý không có độ đậm 500.** Thang độ đậm là 300 / 400 / 600 / 700. Chỗ cần đậm vừa luôn dùng 600.

### Ghi chú về phông thay thế
SF Pro là phông hệ thống độc quyền của Apple. Khi làm ngoài hệ sinh thái Apple:

- Đặt `system-ui, -apple-system, BlinkMacSystemFont` ở đầu danh sách phông; trên macOS/iOS/Safari nó trỏ tới SF Pro thật.
- Trên nền tảng không phải Apple, **Inter** (Google Fonts, variable) là lựa chọn mã nguồn mở gần nhất. Inter độ đậm 600 với `font-feature-settings: "ss03"` gần giống chữ "a" tròn của SF Pro.
- Giảm `letter-spacing` thêm `-0.01em` ở cỡ display để tái tạo cảm giác Apple tight; tracking mặc định của Inter hơi rộng hơn SF Pro.
- Với đoạn văn, giảm chiều cao dòng đi `0.03` (từ 1.47 → 1.44) khi thay bằng Inter, vì x-height cao hơn của Inter cần ít giãn dòng hơn.

## Bố cục

### Hệ khoảng cách
- **Đơn vị cơ sở:** 8px. Các giá trị nhỏ hơn (2, 4, 5, 6, 7) dùng để tinh chỉnh chữ; bố cục khung bám theo 8/12/16/20/24.
- **Token:** `{spacing.xxs}` 4px · `{spacing.xs}` 8px · `{spacing.sm}` 12px · `{spacing.md}` 17px · `{spacing.lg}` 24px · `{spacing.xl}` 32px · `{spacing.xxl}` 48px · `{spacing.section}` 80px.
- **Padding dọc của section:** `{spacing.section}` (80px) bên trong tile sản phẩm; các tile xếp sát nhau, khoảng cách 0 (sự đổi màu tạo điểm ngắt).
- **Padding của card:** `{spacing.lg}` (24px) bên trong card của lưới tiện ích.
- **Padding của nút:** 8–11px theo chiều dọc, 15–22px theo chiều ngang.
- **Hằng số nhịp chung:** hệ số chiều cao dòng của đoạn văn 17px (dòng khoảng 25px) và cỡ tagline 21px xuất hiện ở mọi trang đã phân tích.

### Lưới & khung chứa
- **Chiều rộng nội dung tối đa:** ~980px ở section nhiều chữ (môi trường), ~1440px ở lưới sản phẩm (store, phụ kiện), tràn viền với tile sản phẩm (trang chủ).
- **Kiểu cột:** lưới card tiện ích 3 đến 5 cột ở store/phụ kiện; tile 2 cột cạnh nhau ở vài section trang chủ; chồng một cột căn giữa ở hero của tile sản phẩm.
- **Khoảng cách giữa cột:** 20–24px giữa các card trong lưới tiện ích.

### Triết lý khoảng trắng
Khoảng trắng của Apple là bệ trưng bày sản phẩm. Mỗi tile bắt đầu bằng ít nhất 64px khoảng trống phía trên tiêu đề và 48–64px phía dưới. Ảnh render sản phẩm không bao giờ bị chen chúc; nội dung gần nhất cách ảnh sản phẩm ít nhất 40px. Footer là vùng duy nhất phá lệ: ở đó Apple cố ý xếp dày để nhìn một lượt thấy toàn bộ kiến trúc thông tin.

## Độ nổi & chiều sâu

| Mức | Cách xử lý | Dùng cho |
|---|---|---|
| Phẳng | Không bóng, không viền | Tile tràn viền, global nav, footer, section nội dung |
| Viền mảnh mềm | Viền 1px `rgba(0, 0, 0, 0.08)` | Card tiện ích, đường tách kính mờ của sub-nav |
| Làm mờ nền | `backdrop-filter: blur(N)` trên Parchment 80% | Sub-nav và thanh sticky nổi ở trang mua iPhone |
| Bóng sản phẩm | `rgba(0, 0, 0, 0.22) 3px 5px 30px 0` | Ảnh render sản phẩm đặt trên bề mặt ("bóng" thật duy nhất trong hệ thống) |

**Triết lý về bóng.** Apple dùng **đúng một** drop-shadow và chỉ áp cho ảnh sản phẩm: không bao giờ cho card, nút hay chữ. Độ nổi trong UI đến từ (a) đổi màu bề mặt (tile sáng ↔ tile tối) và (b) làm mờ nền trên các thanh sticky. Cái bóng duy nhất là để cho sản phẩm có sức nặng, không phải để phân cấp UI.

### Chiều sâu trang trí
- **Ảnh có không khí** ở trang môi trường (ảnh phong cảnh) tạo cảm xúc; không dùng gradient CSS.
- **Xen kẽ tile tràn viền** tạo nhịp mà không cần viền hay bóng: chính sự đổi màu là đường phân cách.
- **Làm mờ bằng backdrop-filter** trên `{component.sub-nav-frosted}` và `{component.floating-sticky-bar}` tạo hiệu ứng "nổi trên nội dung" có chức năng, không phải để trang trí.

## Hình khối

### Thang bo góc

| Token | Giá trị | Dùng cho |
|---|---|---|
| `{rounded.none}` | 0px | Tile sản phẩm tràn viền (không bo góc) |
| `{rounded.xs}` | 5px | Liên kết nội dòng khi tạo kiểu như chip nhẹ (hiếm) |
| `{rounded.sm}` | 8px | Nút tiện ích tối (Sign In, Bag), ảnh trong card |
| `{rounded.md}` | 11px | Nút con nhộng trắng Pearl Button |
| `{rounded.lg}` | 18px | Card tiện ích của store, card lưới phụ kiện |
| `{rounded.pill}` | 9999px | CTA pill xanh chính, nút mua ở sub-nav, chip tuỳ chọn cấu hình, ô tìm kiếm: hình pill đặc trưng của Apple |
| `{rounded.full}` | 9999px / 50% | Chip điều khiển tròn nổi trên ảnh |

### Hình học của ảnh
- **Ảnh hero**: tràn viền, 21:9 hoặc cao hơn ở trang chủ; 16:9 ở trang môi trường và shop. Ảnh render sản phẩm chân thực như ảnh chụp, thường chụp trên bề mặt có màu và bề mặt đó trở thành nền tile.
- **Ảnh render sản phẩm**: PNG/WebP nền trong suốt; đặt trên tile bề mặt và nhận bóng của hệ thống.
- **Lưới phụ kiện**: ảnh cắt vuông 1:1, bo góc `{rounded.lg}` (18px), nền trung tính sáng, sản phẩm ở giữa với padding trong 20–40px.
- **Không bo góc ảnh trong tile hero**: ảnh là hình chữ nhật tràn viền. Bo góc (`{rounded.sm}`, `{rounded.lg}`) chỉ xuất hiện ở ảnh trong card.
- Lazy-load bằng `srcset` và `sizes` đáp ứng ở mọi breakpoint; WebP tối ưu qua CDN.

## Component

### Điều hướng trên cùng

**`global-nav`** — Thanh nav đen siêu mỏng, luôn ghim ở đầu mọi trang. Nền `{colors.surface-black}`, cao 44px, chữ `{colors.on-dark}` theo `{typography.nav-link}` (12px / 400 / tracking -0.12px). Các liên kết kín đáo, cách nhau ~20px, trải từ mép này sang mép kia. Cụm bên phải gồm icon Search và Bag, luôn hiện. Trên mobile, thu thành hamburger ở ~834px và logo Apple vào giữa.

**`sub-nav-frosted`** — Nav riêng của từng trang, dính ngay dưới global nav. Nền `{colors.canvas-parchment}` độ mờ 80% cùng backdrop-filter blur, tạo hiệu ứng kính mờ. Cao 52px. Bên trái: tên danh mục sản phẩm ("iPhone", "Store", "Accessories") theo `{typography.tagline}` (21px / 600). Bên phải: các liên kết nav theo `{typography.button-utility}` (14px), kết thúc bằng một `{component.button-primary}` ("Buy") luôn hiện hoặc một liên kết tiện ích.

### Nút

**`button-primary`** — Hành động đặc trưng của Apple. Nền `{colors.primary}` (Action Blue #0066cc), chữ `{colors.on-primary}` theo `{typography.body}` (SF Pro Text 17px / 400), bo góc `{rounded.pill}` (pill hoàn toàn, hình con nhộng), padding 11px × 22px. Chính độ bo pill hoàn toàn LÀ tín hiệu hành động của thương hiệu.
- Trạng thái active: `{component.button-primary-active}` — `transform: scale(0.95)` (vi tương tác dùng chung toàn hệ thống).
- Trạng thái focus: `{component.button-primary-focus}` — outline 2px solid `{colors.primary-focus}`.

**`button-secondary-pill`** — CTA thứ hai khi hai pill xanh đi cùng nhau ("Learn more" / "Buy"). Nền trong suốt, chữ `{colors.primary}`, viền 1px solid `{colors.primary}`, bo góc `{rounded.pill}`, padding 11px × 22px. Nhìn như "ghost pill".

**`button-dark-utility`** — Các hành động ở global nav (Sign In, Bag, chọn ngôn ngữ). Nền `{colors.ink}` (#1d1d1f), chữ `{colors.on-dark}` theo `{typography.button-utility}` (14px / 400 / tracking -0.224px), bo góc `{rounded.sm}` (8px), padding 8px × 15px. Trạng thái active thu nhỏ bằng `transform: scale(0.95)`.

**`button-pearl-capsule`** — Nút phụ trong card sản phẩm. Nền `{colors.surface-pearl}` (#fafafc), chữ `{colors.ink-muted-80}` theo `{typography.caption}` (14px), viền 3px solid `{colors.divider-soft}` (đóng vai trò vòng mềm hơn là đường kẻ thấy rõ), bo góc `{rounded.md}` (11px), padding 8px × 14px.

**`button-store-hero`** — CTA chính cỡ lớn hơn, dùng ở hero của store. Cùng Action Blue + chữ trắng như `{component.button-primary}`, nhưng dùng `{typography.button-large}` (18px / 300, chú ý độ đậm 300 hiếm gặp) và padding rộng hơn một chút (14px × 28px). Dùng dè sẻn ở trang đích của store.

**`button-icon-circular`** — Nổi trên ảnh. 44 × 44px, nền `{colors.surface-chip-translucent}` alpha ~64%, icon màu `{colors.ink}`, bo góc `{rounded.full}`. Dùng cho điều khiển carousel, nút đóng và điều khiển trong ảnh (ảnh thu nhỏ sản phẩm ở trang mua iPhone).

**`text-link`** — Liên kết trong đoạn văn, màu `{colors.primary}` (Action Blue). Có hoặc không gạch chân tuỳ ngữ cảnh.

**`text-link-on-dark`** — Liên kết trong đoạn văn trên tile tối, màu `{colors.primary-on-dark}` (Sky Link Blue #2997ff), vì Action Blue sẽ chìm trên `{colors.surface-tile-1}`.

### Card & khung chứa

**`product-tile-light`** — Tile sáng tràn viền. Nền `{colors.canvas}` (trắng), chữ `{colors.ink}`, bo góc `{rounded.none}` (0, tile chạm mép), padding dọc `{spacing.section}` (80px). Chồng căn giữa: tên sản phẩm theo `{typography.display-lg}` (40px / 600) → tagline một dòng theo `{typography.lead}` (28px / 400) → hai CTA `{component.button-primary}` ("Learn more" / "Buy") → ảnh render sản phẩm đặt trên bề mặt với bóng của hệ thống.

**`product-tile-parchment`** — Giống `{component.product-tile-light}` nhưng trên nền `{colors.canvas-parchment}` (#f5f5f7). Dùng để tách hai tile trắng liên tiếp.

**`product-tile-dark`** — Tile tối tràn viền. Nền `{colors.surface-tile-1}` (#272729), chữ `{colors.on-dark}`, bo góc `{rounded.none}`, padding dọc `{spacing.section}` (80px). Cùng chồng nội dung như tile sáng nhưng dùng `{component.text-link-on-dark}` cho liên kết trong đoạn văn và `{component.button-primary}` (Action Blue vẫn dùng tốt trên bề mặt tối). Là dải tối xen kẽ trong lưới sản phẩm ở trang chủ.

**`product-tile-dark-2`** — Biến thể trên `{colors.surface-tile-2}` (#2a2a2c). Dùng khi một tile tối nằm ngay trên hoặc dưới `{component.product-tile-dark}`, để tách nhau thật nhẹ bằng một nấc độ sáng rất nhỏ.

**`product-tile-dark-3`** — Biến thể trên `{colors.surface-tile-3}` (#252527). Dùng ở đáy chồng tile và trong khung video/trình phát nhúng.

**`store-utility-card`** — Dùng trong lưới store và lưới phụ kiện. Nền `{colors.canvas}` (trắng), viền 1px solid `{colors.hairline}`, bo góc `{rounded.lg}` (18px), padding `{spacing.lg}` (24px). Phía trên: ảnh sản phẩm (cắt 1:1, bo góc ảnh bên trong `{rounded.sm}` (8px)). Phía dưới: tên sản phẩm theo `{typography.body-strong}` (17px / 600), giá theo `{typography.body}` (17px / 400) và một `{component.text-link}` ("Buy" hoặc "Learn more"). Mặc định không có bóng; chính ảnh render sản phẩm mang bóng sản phẩm của hệ thống.

**`configurator-option-chip`** — Ô bấm hình pill dùng ở trang mua iPhone 17 Pro. Nền `{colors.canvas}`, chữ `{colors.ink}` theo `{typography.caption}`, bo góc `{rounded.pill}`, padding 12px × 16px. Chứa ảnh thu nhỏ sản phẩm + nhãn + chênh lệch giá. Xếp thành lưới 4–5 tuỳ chọn mỗi hàng.

**`configurator-option-chip-selected`** — Trạng thái được chọn. Viền đổi thành 2px solid `{colors.primary-focus}`. Giữ nguyên hình dạng và nội dung.

**`environment-quote-card`** — Hero trên nền ảnh, chỉ có ở trang môi trường. Nền là ảnh tối (cảnh núi lúc bình minh) với `{colors.surface-tile-1}` làm màu dự phòng, tiêu đề chữ trắng căn giữa theo `{typography.display-lg}` (40px), logo hình "Apple 2030" nhỏ màu xanh lá phía trên tiêu đề, một `{component.button-primary}` phía dưới. Padding `{spacing.section}` (80px).

**`floating-sticky-bar`** — Nổi ở đáy viewport trên trang mua iPhone 17 Pro khi cuộn. Nền `{colors.canvas-parchment}` độ mờ 80% cùng `backdrop-filter: blur(N)`, cao 64px, padding 12px × 32px. Bên trái: tổng giá cập nhật liên tục theo `{typography.body}`. Bên phải: `{component.button-primary}` ("Add to Bag").

### Ô nhập & form

**`search-input`** — Ô tìm kiếm ở trang phụ kiện. Nền `{colors.canvas}`, chữ `{colors.ink}` theo `{typography.body}` (17px), viền 1px solid `rgba(0, 0, 0, 0.08)`, bo góc `{rounded.pill}` (pill hoàn toàn: ô tìm kiếm cũng hình pill, khớp với kiểu CTA), padding 12px × 20px, cao 44px. Icon đầu ô: kính lúp 14px, tông mờ.

Các trang đã phân tích không có trạng thái lỗi và kiểm tra hợp lệ.

### Footer

**`footer`** — Nền `{colors.canvas-parchment}` (#f5f5f7), chữ `{colors.ink-muted-80}`. Các cột liên kết theo `{typography.dense-link}` (17px / 400 / chiều cao dòng 2.41; chính độ giãn rộng này giúp các cột dày đặc dễ lướt mắt). Tiêu đề cột theo `{typography.caption-strong}` (14px / 600). Hàng pháp lý ở dưới cùng theo `{typography.fine-print}` (12px / 400) với chữ `{colors.ink-muted-48}`. Padding dọc 64px.

## Nên và không nên

### Nên
- Dùng `{colors.primary}` (Action Blue #0066cc) cho mọi phần tử tương tác (liên kết, CTA pill, tín hiệu focus) và không dùng cho gì khác. Màu nhấn duy nhất là điều không thương lượng.
- Đặt tiêu đề theo `{typography.hero-display}` hoặc `{typography.display-lg}` với letter-spacing âm (`-0.28 → -0.374px`) để có nhịp "Apple tight" đặc trưng.
- Đặt đoạn văn theo `{typography.body}` (17px / 400 / 1.47 / -0.374px), không phải 16px. Một pixel thêm đó định hình nhịp đọc của thương hiệu.
- Xen kẽ `{component.product-tile-light}` (hoặc parchment) và `{component.product-tile-dark}` để tạo nhịp section tràn viền. Sự đổi màu LÀ đường phân cách.
- Dành `{rounded.pill}` cho CTA xanh chính và các phần tử cần được hiểu là "hành động" (chip cấu hình, ô tìm kiếm, CTA trên thanh sticky).
- Chỉ áp bóng sản phẩm duy nhất (`rgba(0, 0, 0, 0.22) 3px 5px 30px`) cho ảnh render sản phẩm đặt trên bề mặt, không bao giờ cho card, nút hay chữ.
- Dùng `transform: scale(0.95)` làm trạng thái active/nhấn của mọi nút: đây là vi tương tác dùng chung toàn hệ thống.
- Giữ global nav ở `{colors.surface-black}` (đen thật): đây là chỗ duy nhất có đen tuyệt đối trên phần lớn các trang.

### Không nên
- Không thêm màu nhấn thứ hai; mọi tín hiệu "bấm vào tôi" đều là `{colors.primary}` (Action Blue).
- Không thêm bóng cho card, nút hay chữ; bóng chỉ dành cho ảnh sản phẩm.
- Không dùng gradient làm nền trang trí; không khí đến từ ảnh chụp.
- Không đặt đoạn văn ở độ đậm 500. Thang của Apple là 300 / 400 / 600 / 700, cố ý không có 500. Đoạn văn luôn 400; nhấn mạnh trong dòng là 600; display là 600.
- Không bo góc tile tràn viền; tile là hình chữ nhật chạm mép, sự đổi màu là đường phân cách.
- Không siết chiều cao dòng của đoạn văn dưới 1.47; độ giãn kiểu tạp chí là một phần của thương hiệu.
- Không trộn các kiểu bo góc: dùng `{rounded.sm}` cho phần tử tiện ích gọn, `{rounded.lg}` cho card tiện ích, `{rounded.pill}` cho pill, và không dùng gì ở giữa (trừ trường hợp hiếm là Pearl Button với `{rounded.md}`).
- Không dùng `{colors.primary-on-dark}` (Sky Link Blue) trên bề mặt sáng; đó là biến thể chỉ dành cho tile tối. Bề mặt sáng dùng Action Blue.

## Hành vi đáp ứng (responsive)

### Breakpoint

| Tên | Chiều rộng | Thay đổi chính |
|---|---|---|
| Điện thoại nhỏ | ≤ 419px | Tile một cột; sub-nav chỉ còn tên danh mục + CTA chính; chữ hero giảm còn 28px |
| Điện thoại | 420–640px | Chồng một cột; ảnh render sản phẩm thu còn 80% chiều rộng tile; h1 của hero giảm còn 34px |
| Điện thoại lớn | 641–735px | Tile chuyển sang padding hẹp hơn (dọc 48px thay vì 80px); chữ nhỏ xuống dòng |
| Máy tính bảng dọc | 736–833px | Global nav thu thành hamburger; sub-nav ẩn chip danh mục, giữ CTA chính |
| Máy tính bảng ngang | 834–1023px | Global nav mở đầy đủ trở lại; lưới tiện ích 3 cột thành 2 cột |
| Desktop nhỏ | 1024–1068px | Tile sản phẩm rộng 2/3 kèm lề hai bên; h1 của hero giữ 40px |
| Desktop | 1069–1440px | Bố cục đầy đủ; lưới store 4–5 cột; nội dung tối đa 1440px |
| Desktop rộng | ≥ 1441px | Nội dung khoá ở 1440px, phần rộng thêm dồn vào lề |

Các breakpoint cấu trúc mà agent cần quan tâm: 1440px (khoá nội dung), 1068px (desktop nhỏ), 833px (chuyển máy tính bảng ngang), 734px (máy tính bảng dọc), 640px (điện thoại), 480px (điện thoại nhỏ).

### Vùng chạm
- Tối thiểu 44 × 44px. `{component.button-primary}` đạt khoảng 44 × 100px (độ bo pill hoàn toàn khiến vùng bấm nhìn rộng rãi hơn so với nhãn).
- `{component.button-icon-circular}` đúng 44 × 44px.
- Liên kết tiện ích ở global nav nhỏ hơn (~32 × 80px): cố ý dùng vùng bấm hẹp hơn vì là thao tác chính xác trên desktop, còn ở ≤ 833px thì hamburger trên mobile thay thế chúng.

### Cách thu gọn
- **Global nav**: hàng liên kết ngang đầy đủ trên desktop → thu thành logo Apple + hamburger + icon giỏ hàng từ 834px trở xuống.
- **Sub-nav**: tên danh mục + liên kết + CTA chính → chỉ còn tên danh mục + CTA chính trên mobile; các liên kết chuyển vào khay hamburger.
- **Tile sản phẩm**: từ 2 cột thành 1 cột ở 834px; padding dọc giảm từ 80px → 48px ở điện thoại nhỏ.
- **Lưới tiện ích** (store, phụ kiện): 5 cột → 4 cột (1440px) → 3 cột (1068px) → 2 cột (834px) → 1 cột (640px).
- **Chữ hero**: `{typography.hero-display}` (56px) → `{typography.display-lg}` (40px) ở 1068px → 34px ở 640px → 28px ở 419px.

### Hành vi của ảnh
- Mọi ảnh sản phẩm dùng `srcset` đáp ứng với khung cắt khớp từng breakpoint.
- Ảnh hero có thể đổi art direction trên mobile (ví dụ ảnh phong cảnh ở trang môi trường được cắt sang tỉ lệ cao hơn, đóng khung chủ thể khác đi).
- Ảnh render sản phẩm giữ tỉ lệ 1:1 hoặc 4:3 ở mọi breakpoint; chỉ đổi kích thước.
- Mặc định lazy-load; hero ở màn hình đầu tiên được tải ngay.

## Hướng dẫn lặp & chỉnh sửa

1. Mỗi lần chỉ tập trung vào MỘT component. Tham chiếu thẳng khoá YAML của nó (`{component.product-tile-dark}`, `{component.search-input}`).
2. Biến thể của component đã có (`-active`, `-focus`, `-2`, `-3`) là các mục riêng trong `components:`.
3. Dùng `{token.refs}` ở mọi nơi, không bao giờ viết hex trực tiếp.
4. Không bao giờ mô tả hover. Chỉ ghi trạng thái Default và Active/Pressed.
5. Tiêu đề display luôn là SF Pro Display 600 với letter-spacing âm. Đoạn văn luôn là SF Pro Text 400 cỡ 17px. Ranh giới này không được phá.
6. Drop-shadow duy nhất (`rgba(0, 0, 0, 0.22) 3px 5px 30px`) chỉ dành cho ảnh sản phẩm.
7. Khi phân vân cách nhấn mạnh: đổi bề mặt (tile sáng → tile tối) trước khi thêm chi tiết UI.

## Những chỗ chưa có thông tin

- Trạng thái kiểm tra hợp lệ và lỗi của form không xuất hiện ở các trang đã phân tích; tài liệu chỉ mô tả ô tìm kiếm ở trạng thái trung tính.
- Khung video/trình phát nhúng ở trang chủ dùng `{colors.surface-black}`; các nút điều khiển bên trong trình phát không được mô tả (chúng là widget của nền tảng, không phải token thiết kế web).
- Một số ảnh trong component là động (hero sản phẩm xoay vòng) và nội dung chữ khác nhau theo trang; đặc tả component chỉ nêu cấu trúc, không nêu nội dung xoay vòng.
- Bản dark mode của card tiện ích ở store và phụ kiện không xuất hiện ở các trang đã phân tích; hệ thống được mô tả là biến thể ban ngày/thiên sáng mà Apple phát hành mặc định.
- Ảnh tạo không khí (cảnh núi ở trang môi trường) là tài nguyên nội dung, không phải design token; `{component.environment-quote-card}` chỉ mô tả bề mặt cấu trúc.
- Bán kính blur chính xác của backdrop-filter trên `{component.sub-nav-frosted}` và `{component.floating-sticky-bar}` phụ thuộc nền tảng; CSS thực tế thường dùng `saturate(180%) blur(20px)` làm mức cơ sở nhưng giá trị này chưa được chuẩn hoá thành token.
