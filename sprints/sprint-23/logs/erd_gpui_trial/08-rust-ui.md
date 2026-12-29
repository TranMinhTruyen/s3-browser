# rust-ui — SP-23/erd_gpui_trial — U2 — 2026-12-29

- Trạng thái: XONG
- Phản hồi log: `07-rust-tester.md`

## Cần xử lý

### Dòng chưa có test

- Phần vẽ của component: lớp nền co khi nhấn, ring focus, tooltip, spinner, icon co.
- `TitleBar`, `WindowControls`: kéo cửa sổ, nút thu nhỏ/phóng to/đóng.
- `set_app_theme`, `on_committed_change` (IME).

### Lưu ý (cho U3 trở đi)

- Ring focus của `ListRow` nằm ngoài hàng, có thể bị cắt trong vùng cuộn.
- Phần tử bấm được thêm vào title bar phải `.occlude()` vì nằm trong vùng kéo.
- `TitleBar` hiện chỉ có nút cửa sổ, chưa có chỗ nhận con (logo, tên app).
- `set_app_theme`, `on_committed_change` và các component chưa có nơi gọi.

## Kết quả

- `s3b-check verify --only ui` (sau lần sửa code cuối): test cũ không bị sửa, fmt, clippy, test đều PASS; ĐẠT. Test 61/61 (33 của U1, 28 mới của U2).
- `cargo check`: còn 2 cảnh báo manifest phụ thuộc chưa dùng (`jellyflow-gpui-kit`, `jellyflow-layout`), dự kiến.
- Giao diện: chưa xem tay (chưa có cửa sổ tới U3).
- Đã rà lại 17 file; lỗi tự tìm và đã sửa: 4 hàm quá 50 dòng, `flex_none` ở khung nút chung chặn nhãn `Button` cắt chữ, lặp logic bấm, import thừa.
- Không thêm crate, không sửa test.

## Thiết kế

- `theme::{tokens, mod}`: hàm thuần trả token; `set_app_theme(AppTheme, &mut App)` là một lối đổi theme, đúng thứ tự (set global, `Theme::change`, `Theme::update`, vẽ lại).
- `gc/mod.rs`: ba struct chung; `focus_ring`, `clickable`, `ClickHandler` dùng chung cho nút và hàng danh sách.
- `gc/buttons/mod.rs`: `colors`, `ButtonShell {id, state, on_click}.build(style_of, ..)` dựng khung, lớp nền và ring cho `ActionIcon`, `Button`. Không generic.
- `TruncatedText`: khung hình chỉ ghi bề rộng và font; đo chữ khi tooltip mở.
- `field_input`: `FieldInput` vẽ khung; `on_committed_change` chỉ báo khi `!is_composing()`.
- `TitleBar`, `WindowControls`: nhãn do bên gọi đưa (`WindowLabels`); nút `occlude` vì nằm trong vùng kéo.
- Khác thiết kế ban đầu: `clickable`, `ClickHandler` chuyển sang `gc/mod.rs` để dùng chung và giữ hàm ≤ 50 dòng. Ước lượng 800 dòng, thực tế khoảng 1530 (gc + theme).

## File

Trong `tools/erd-gpui-trial/src/`:

- Tạo: `theme/{mod,tokens}.rs`, `gc/mod.rs`, `gc/buttons/{mod,action_icon,button}.rs`, `gc/display/{mod,badge,list_row,truncated_text}.rs`, `gc/inputs/{mod,field_input}.rs`, `gc/layouts/mod.rs`, `gc/layouts/window/{mod,title_bar,window_controls}.rs`.
- Sửa: `lib.rs` (thêm `gc`, `theme`).

## Hàm đã sửa

- `theme/tokens.rs`: `palette`, `nav`, `scales`, `radii`, `font_sizes`, `mix`, `fade`.
- `theme/mod.rs`: `root_px`, `rem`, `even_px`, `kit_theme`, `apply_kit_colors`, `set_app_theme`.
- `gc/buttons`: `press_scale`, `action_icon::style`, `button::style`, `ActionIcon`, `Button`.
- `gc/display`: `badge::style`, `list_row::{style, icon_color}`, `is_truncated`, `Badge`, `ListRow`, `TruncatedText`.
- `gc/inputs/field_input.rs`: `style`, `on_committed_change`, `FieldInput`.
- `gc/layouts/window`: `title_bar::{height, style}`, `TitleBar`, `WindowControls`.
