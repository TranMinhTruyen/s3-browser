# rust-ui — SP-23/erd_gpui_trial — U25, U26 — vòng 1 — 2026-12-31

- Trạng thái: XONG
- Phản hồi log: 162-rust-tester.md
- Tiếp tục từ: không có

## Cần xử lý

- Không có lỗi hay "Báo cho planner". Phần vẽ và chuyển động chưa xem tay, chấm ở U28.

## Thiết kế

- U25: `theme/glass.rs` chỉ số và hàm thuần (surface, filled, thin, plain, tint_steps, edge_steps, at, tint_target, glide, badge, toast, input); `gc/glass.rs` `layer` một canvas, tách paint_body/glow/ring/lit, chứa `Press`/`Pane` dùng chung; buttons thêm `glass_steps`, `ButtonShell` dùng `Pane`, `Built.pressed`; `ActionIcon` tính lò xo icon trong render rồi truyền scale vào `content`.
- U26: `gc/glass.rs` thêm `framed` (khung viền 1 px) và `floating` (Dialog, Notification); `inputs/mod.rs` `glassy`, `input_frame`, `accent_glass` dùng chung; kính tắt và điều khiển khoá giữ cách vẽ cũ; `profile_card::face` (Pane + edge_steps), `SwitchInput::progress`, `SegmentedControl::indicator` (lò xo khi kính bật), `Combobox::search_row`; modal và toast gọi `floating`.
- Lệch: `profile_card` khi kính bật dùng lề 1 px thay viền, để `overflow_hidden` không cắt lớp kính.

## Kết quả

- Task đã làm: U25 (bước 1–5, 7), U26 (bước 1a–6, 8). Không có task bỏ dở.
- Test viết trước: 257/257 pass, 0 fail (10 file: component_style 13, field_input_u6 1, gallery_glass 44, gallery_tabs 6, gallery_u6 42, gallery_u7 27, gallery_u8 50, gallery_u9 59, theme_kit 4, theme_tokens 11). Chạy sau lần sửa cuối.
- `cargo fmt --check`: 0. `cargo clippy --locked --all-targets -- -D warnings`: 0. `cargo build --release --locked`: 0.
- verify: dời sang U28. Không chạy `s3b-check verify`, test gọi exe, app, gallery; không dùng `--skip`. Lệnh gốc `cargo` dùng theo `dong-task.md`.
- Hash `--base bcf8c200`: rust=e69de29bb2d1 go=9aec05b056ee fe=aebc10daeb34 ui=db89122ecaf7 gotest=9c791e95fbc4 fetest=0f490360c5f6 rusttest=04e300da8204
- Exe mốc trong `tools/erd-gpui-trial/out/glass/` (chép, không chạy):
  - `u25.exe` 29877248, `erd-u25.exe` 36727296 (ghi đè bản kiểu Smooth).
  - `u26.exe` 29918720, `erd-u26.exe` 36723200.
- Đã rà lại: diff và code mới của hai task, không còn lỗi phải sửa. Lỗi tự tìm thấy khi rà U26 và đã sửa: hàm `render` của `ProfileCard` và `dropdown` của `Combobox` vượt giới hạn độ dài (tách `face`, `search_row`). Còn `SegmentedControl::segment` 67 dòng và `Combobox::trigger` 60 dòng: dài từ trước, không tăng quá giới hạn.
- File sửa (trong `tools/erd-gpui-trial/src/`):
  - U25: `theme/glass.rs`, `gc/glass.rs`, `gc/buttons/mod.rs`, `gc/buttons/action_icon.rs`.
  - U26: `gc/glass.rs`, `gc/display/{badge,empty_state,profile_card}.rs`, `gc/inputs/{mod,field_input,select_input,search_input,tags_input,check_box_input,switch_input,slider_input,segmented_control}.rs`, `gc/inputs/combobox/combobox.rs`, `gc/modals/{mod,confirm_modal,date_time_picker_modal,export_profile_modal,import_password_modal}.rs`, `gc/layouts/app_toaster.rs`.
  - Mục gallery: không phải sửa (không khung mẫu nào tự tô nền). Không thêm crate.
- Giao diện: chưa xem tay.
- Dòng chưa có test: toàn bộ code render và vẽ (kiểm ở U28).
- Test cần tester xem: không có.
- API thiếu trong plan: `Empty` của gpui-component 1.2.0 nhận `Styled` và `ParentElement` (đối chiếu source crate).

## Hàm đã sửa

- `theme/glass.rs`: `surface`, `filled`, `thin`, `plain`, `tint_steps`, `edge_steps`, `at`, `tint_target`, `glide`, `badge`, `toast`, `input`: số và công thức kính kiểu Solis theo plan.
- `gc/glass.rs`: `layer` (một canvas; trả phần tử `Styled`), `framed`, `floating`, `Pane::{new,style,pressed,watch}`.
- `gc/buttons/mod.rs`: `glass_steps`, `ButtonShell` vẽ qua `Pane`. `gc/buttons/action_icon.rs`: icon co bằng lò xo khi nhấn.
- `gc/inputs/mod.rs`: `glassy`, `input_frame`, `accent_glass` (mới).
- `gc/inputs/field_input.rs`: `frame` nhận thêm `cx`, nền và viền qua `input_frame`; `select_input`, `search_input`, `tags_input`, `combobox::trigger` tương tự.
- `gc/inputs/combobox/combobox.rs`: `search_row` (mới), `dropdown` nền kính khi bật.
- `gc/inputs/check_box_input.rs` `render`, `switch_input.rs` `render`/`progress`, `slider_input.rs` `rail`, `segmented_control.rs` `render`/`indicator`: kính khi bật và không khoá; công tắc, đoạn chọn đi bằng lò xo.
- `gc/display/badge.rs` `render`: nền phẳng đục khi kính bật. `empty_state.rs` `render`: lớp kính. `profile_card.rs` `face` (mới): viền sáng khi rê, nhấn.
- `gc/modals/mod.rs` `frame` (nhận thêm `cx`), `gc/layouts/app_toaster.rs` `show_toast`: lớp nổi đục kiểu kính khi bật.
