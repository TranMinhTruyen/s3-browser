# rust-tester — SP-23/erd_gpui_trial — U2 (viết trước) — vòng 1 — 2026-12-29
- Trạng thái: XONG
- Phản hồi log: `sprints/sprint-23/logs/erd_gpui_trial/06-planner.md`
- Tiếp tục từ: không có

## Cần xử lý
### Test cần lưu ý (rust-ui)
- `tests/theme_tokens.rs` đọc `frontend/src/common/theme/design.css` qua `CARGO_MANIFEST_DIR`.
- Test dùng đường dẫn module theo plan: `theme::tokens::{Palette, fade, font_sizes, mix, nav, palette, radii, scales}`, `theme::{UiMode, UiSize, AppTheme, root_px, rem, even_px, kit_theme, apply_kit_colors}`, `gc::{ComponentStyle, ControlSize, VisualState}`, `gc::buttons`, `gc::display`, `gc::inputs::field_input`, `gc::layouts::window::title_bar`. `AppTheme { mode, size, reduced_motion }` dựng trực tiếp; `VisualState` có `Default`.

### Dòng chưa có test
- `tools/erd-gpui-trial/src/main.rs`, nhánh chạy không có `--emit-sql` (in "The ERD window is not built yet (task U3)." rồi exit 1): bỏ qua, nhánh tạm, U3 thay.

### Cần hỏi người dùng
- không có

## Kết quả
- Chế độ: viết trước, task U2. Không có RG (không symbol nào của app bị sửa).
- Chạy hẹp trên crate thật: `cargo test --locked --release --no-fail-fast --test theme_tokens --test theme_kit --test component_style` → exit 101, chỉ E0432/E0433 (chưa có `theme`, `gc` trong `erd_gpui_trial`). Cả 28 test FAIL vì không biên dịch.
- Kiểm chính test: dựng bản tham chiếu tạm theo chữ ký của plan ở ngoài `src/` → 28 passed, 0 failed; `clippy --all-targets -- -D warnings` exit 0 (chỉ có 2 cảnh báo manifest dependency chưa dùng như crate thật). Bản tham chiếu không giao cho ai; thư mục build tạm đã xoá.
- Theo chế độ viết trước: không chạy `verify`, không chạy lại test U1. Hash 4 file test U1 không đổi.
- `s3b-check recheck`: đã chạy.

### Test viết trước
| Test | Mã | Cũ | Mới |
|---|---|---|---|
| `theme_tokens`: `u2_b1_palette_matches_every_ds_color_of_design_css`, `u2_b1_nav_matches_design_css`, `u2_b1_palette_fields_without_a_css_color`, `u2_b1_scales_from_step_0_to_9`, `u2_b1_radii_scale_with_ui_size`, `u2_b1_font_sizes_match_design_css` | U2 b1 | không có | FAIL |
| `theme_tokens`: `u2_b1_mix_is_share_of_first_color`, `u2_b1_mix_premultiplies_alpha_like_color_mix`, `u2_b1_fade_keeps_color_and_scales_alpha` | U2 b1 | không có | FAIL |
| `theme_tokens`: `u2_b2_rem_uses_root_px_without_rounding`, `u2_b2_even_px_rounds_to_even_pixels` | U2 b2 | không có | FAIL |
| `theme_kit`: `u2_b3_app_theme_defaults`, `u2_b3_kit_theme_follows_ui_size_and_never_has_shadow`, `u2_b3_apply_kit_colors_assigns_each_listed_field_from_tokens`, `u2_b3_apply_kit_colors_leaves_every_other_field_untouched` | U2 b3 | không có | FAIL |
| `component_style`: `u2_b4_action_icon_colors_per_variant_and_state`, `u2_b4_button_colors_per_variant_and_state`, `u2_b4_action_icon_dimensions`, `u2_b4_button_dimensions`, `u2_b4_press_scale`, `u2_b4_badge_style` | U2 b4 | không có | FAIL |
| `component_style`: `u2_b4_list_row_style_and_icon_color_by_state_priority`, `u2_b4_list_row_dimensions`, `u2_b4_field_input_colors_by_state_priority`, `u2_b4_field_input_dimensions` | U2 b4 | không có | FAIL |
| `component_style`: `u2_b4_title_bar_height_drops_window_border_when_maximized`, `u2_b4_title_bar_style_is_black_in_both_themes`, `u2_b4_is_truncated_tolerates_half_a_pixel` | U2 b4 | không có | FAIL |

### Cách hiểu plan khi viết assert
- `title_bar` padding_x "rem 0.75 làm tròn px": 11 / 12 / 14 (10.5 thành 11, 13.5 thành 14).
- `list_row`: thứ tự ưu tiên của plan chỉ có disabled, selected, hover, thường; không assert tác động của loading, error, focused.
- `field_input`: không assert loading, selected.
- `apply_kit_colors` "giữ nguyên field khác": đặt màu đánh dấu vào `scrollbar`, `scrollbar_thumb`, `overlay`, `switch`, `switch_thumb`, `table`, `table_head`, `table_row_border`, khôi phục 26 field được liệt kê rồi so cả `ThemeColor`.

### Không test được (cần cửa sổ GPUI)
- Phần vẽ của component (D5–D8, D10, lớp press lùi vào, tooltip).
- Kéo `title_bar`, thao tác `window_controls`.
- `field_input` báo thay đổi sau khi IME commit.
- `AppTheme` là Global: gọi `Theme::change` trước `Theme::update` rồi vẽ lại.
- Tiêu chí "token tập trung": verifier kiểm bằng grep.

### File đã thêm (dưới `tools/erd-gpui-trial/tests/`)
- `ui/mod.rs`, `theme_tokens.rs` (11 test), `theme_kit.rs` (4 test), `component_style.rs` (13 test).
