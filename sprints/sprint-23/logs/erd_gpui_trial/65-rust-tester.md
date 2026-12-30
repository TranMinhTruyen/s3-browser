# rust-tester — SP-23/erd_gpui_trial — U5, RG-U5-01..03 — vòng 1 (viết trước) — 2026-12-30
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý

### Cần hỏi người dùng (không chặn rust-ui làm phần còn lại; test chưa assert các điểm này)
1. `StatusDot` có hai trạng thái nối / không nối, plan chỉ cho chữ ký `style(state, theme)`. Biểu diễn thế nào?
   - `state.error = true` là mất nối, màu `green` / `red` của palette (Recommended): giữ chữ ký chung, dùng token sẵn có.
   - `state.selected = true` là đang nối, màu `green` / `red` của palette.
   - Hàm riêng nhận `connected: bool`, màu đúng `green-6` / `red-6` của Mantine như React.
2. Màu `WarningIcon`: React dùng `yellow-6` (sáng) / `yellow-4` (tối), palette `warning` là `#b84a00` / `#ffa94d`. Dùng màu nào?
   - Token `warning` của palette (Recommended): theo bảng màu thiết kế.
   - Đúng vàng `yellow-6` / `yellow-4` như React.
3. `TagsInput` bản React tách tag theo dấu phẩy ("one,two" rồi Enter cho hai tag). Tách ở đâu?
   - Trong component, `add_tag` chỉ nhận một tag (Recommended): giữ đúng chữ ký plan.
   - Trong `add_tag`, mỗi phần là một tag.
   - Không tách, dấu phẩy là một phần của tag.

### Ghi chú cho rust-ui
- Tên và chữ ký test dùng: `gc::buttons::loading::LoadingState::new` (thêm `impl Default`, nếu không clippy `new_without_default` fail); `gc::display::update_progress::ProgressView { percent, animated }`; `style(state, theme)` ở 13 module `gc::buttons::close_button`, `gc::display::{empty_state,status_dot,update_progress,warning_icon,profile_card}`, `gc::inputs::{check_box_input,switch_input,select_input,tags_input,search_input,segmented_control,slider_input}`.
- Quy ước `VisualState` test giả định: `selected` = đã tích / bật / đoạn đang chọn; `error` = `EmptyState` loại lỗi.
- `percent` làm tròn xuống như React (999/1000 = 99) và không tràn với `u64` lớn. `add_tag` coi trùng không phân biệt hoa thường như Mantine. `snap` tính bước từ `min`.
- Nếu cần thêm icon vào `ExtraIcons` thì test cũ `u16_b1_list_merges_both_sources_sorted_without_duplicates` (`tests/assets.rs`) sẽ fail vì nó đếm đúng 4 icon. Không sửa test đó; ghi "Báo cho planner" hoặc giao tester. Icon React dùng cho U5 (`triangle-alert`, `check`, `chevron-down`, `search`, `close`) đã có trong bundle mặc định.

## Kết quả

### Test viết trước
`tools/erd-gpui-trial/tests/gallery_u5.rs`, 37 test. Lần chạy đỏ: `cargo test --locked --release --manifest-path tools/erd-gpui-trial/Cargo.toml --test gallery_u5` exit 101, đúng 10 lỗi biên dịch, đều là tên plan sẽ thêm (9 `E0432`, 1 `CARGO_BIN_EXE_erd-gpui-gallery` chưa có).

| Test | Mã | PASS cũ / FAIL mới |
|---|---|---|
| `rg_u5_01_erd_parse_still_rejects_the_gallery_flags` | RG-U5-01 | PASS cũ |
| `u5_b1_gallery_*`, `u5_b1_open_*` (7 test `parse_gallery`) | U5 b1 | FAIL mới |
| `u5_b1_gallery_exe_prints_usage_and_exits_2_on_bad_arguments` | U5 b1 | FAIL mới |
| `u5_b1_cargo_run_still_starts_the_erd_exe`, `u5_b1_gallery_data_covers_*` | U5 b1 | FAIL mới |
| `u5_b2_loading_state_*` (3) | U5 b2 | FAIL mới |
| `u5_b3_*` (3, `progress_view`) | U5 b3 | FAIL mới |
| `u5_b4_*` (6, `submit_value`, `snap`, `add_tag`) | U5 b4 | FAIL mới |
| `u5_b5_every_icon_named_in_gc_and_gallery_loads` | U5 b1–2 | FAIL mới |
| `u5_b5_*` style (13) | U5 b5 | FAIL mới |

Đã thử biên dịch file test với stub trên bản sao crate trong scratchpad (đã xoá): `cargo check` qua, clippy không báo gì ở file test. Assert chưa chạy được cho tới khi có code.

### RG
| Mã RG | Test | Kết quả |
|---|---|---|
| RG-U5-01 | `gallery_u5.rs` `rg_u5_01_*`, `tests/cli.rs` | PASS |
| RG-U5-02 | `tests/component_style.rs` `u2_b4_*` | PASS |
| RG-U5-03 | `tests/assets.rs` `u16_b1_*`, `rg_u16_01_*` | PASS |

RG chạy trước khi thêm test mới: `gallery_u5` 1, `cli` 32, `component_style` 13, `assets` 6, tất cả PASS.

### Không test được (cần cửa sổ)
- Phần vẽ, focus, animation, press scale, tooltip và cắt chữ, vạch trái và badge của `ProfileCard`.
- Nối `LoadingState` vào callback async của `ActionIcon` / `Button`; `Group`, `GroupSection` (plan không cho chữ ký).
- Cửa sổ gallery: thanh trên, công tắc giảm chuyển động, đổi mục / theme / cỡ, `--ready-file`, kích thước 1280x800.
- Bước 6 (ô tìm ERD): kiểm tay.

### File
- Thêm `tools/erd-gpui-trial/tests/gallery_u5.rs`. Không sửa code production, không sửa test cũ. Đã chạy `s3b-check recheck`.
- Không chạy `verify` (chế độ viết trước).
