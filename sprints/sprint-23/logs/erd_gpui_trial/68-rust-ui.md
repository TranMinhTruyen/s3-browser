# rust-ui — SP-23/erd_gpui_trial — U5 — vòng 1 — 2026-12-30

- Trạng thái: XONG
- Phản hồi log: sprints/sprint-23/logs/erd_gpui_trial/67-rust-tester.md
- Tiếp tục từ: không

## Cần xử lý

- Báo cho planner: dòng "`assets.rs` không đổi ở task này" của U5 sai. `Cable`, `Unplug` (dùng ở `ProfileCard`) không có trong bộ icon mặc định; đã thêm vào `icon_assets!` trong `src/assets.rs`.
- Cho verifier: `s3b-check` CẢNH BÁO "Test cũ không bị sửa" ở `frontend/src/test/pages/sql/navbar/DbProfilesErd.test.tsx` (2 dòng) và `DbProfilesFilter.test.tsx` (1 dòng). U5 không đụng `frontend/`; thay đổi này có từ trước trên branch.

## Thiết kế

- F1: `OnClick`, `bind_click`, `on_click_async`, `LoadingState` (thêm) — vào: cú bấm thường hoặc việc bất đồng bộ; ra: cờ đang chạy và handler; lỗi: bấm khi đang chạy thì bỏ qua. Vì sao: `Button`, `ActionIcon` dùng chung.
- F2: `Group`, `GroupSection`, `CloseButton`; `EmptyState`, `StatusDot`, `WarningIcon`, `UpdateProgress` + `progress_view`, `ProfileCard` (thêm) — mỗi cái một `style()` thuần và một `render`.
- F3: `ToggleRow` (thêm, dùng chung cho `CheckBoxInput`, `SwitchInput`); `SegmentedControl`, `SelectInput`, `SliderInput` + `snap`, `SearchInput` + `submit_value`; `TagsInput` (view có state) + `add_tag`, `split_tags`, `typed_tags`.
- F4: `parse_gallery`, `Section`, `OpenId` trong `cli.rs`; `gallery/{mod,buttons,display,inputs}.rs`, `bin/erd-gpui-gallery.rs`, `gallery-data.json` (thêm). `--open` được đọc nhưng chưa dùng ở U5.
- Vì sao: `SearchInput` tự vẽ khung vì `FieldInput` buộc có icon đầu và không có `on_clear`; `SliderInput` tự vẽ vì cần vạch mốc. Ước lượng: khoảng 2000 dòng, không thêm crate.

## Kết quả

- Task: U5 xong (gồm bước 6). Không làm U6–U10.
- Sửa: `Cargo.toml` (`default-run`, `[[bin]] erd-gpui-gallery`), `COMPONENTS.md`, `src/{lib,cli,assets}.rs`, `src/theme/tokens.rs` (`status_on`, `status_off`, `warning_icon`), `src/gc/buttons/{mod,button,action_icon}.rs`, `src/gc/display/mod.rs`, `src/gc/inputs/mod.rs`.
- Tạo: `gallery-data.json`, `src/gallery/{mod,buttons,display,inputs}.rs`, `src/bin/erd-gpui-gallery.rs`, `src/gc/buttons/{close_button,loading}.rs`, `src/gc/display/{empty_state,profile_card,status_dot,update_progress,warning_icon}.rs`, `src/gc/inputs/{check_box_input,switch_input,segmented_control,select_input,search_input,slider_input,tags_input}.rs`.
- Test viết trước: `tests/gallery_u5.rs` 43/43 PASS; cả crate 271/271 PASS.
- Đã rà lại: đọc lại toàn bộ file mới và diff `gc/`, `cli`, `lib`, `assets`, `Cargo.toml`, `tokens` của U5. Tự tìm và sửa: import thừa; `Select` nằm sát mép trên khung; ba `SelectInput` của gallery chung state nên danh sách neo sai ô; lỗi của `TagsInput` tô đỏ cả thẻ; `ProfileCard` cắt badge trước provider (khác React); ba hàm quá 50 dòng (`top_bar`, `ProfileCard::render`, `SliderInput::track`).
- `s3b-check verify --only ui --base bcf8c200`: fmt, clippy, test PASS; Kết luận tool: ĐẠT. `cargo build --release --locked` đạt, không cảnh báo.
- Bước 6, ô tìm của ERD (`--tables 50`, sáng/medium), không phải sửa:
  - Ô rỗng: không có nút xoá, `Tables (50)` (ảnh e0).
  - Gõ `users`: hiện nút xoá, `Tables (5)` (ảnh e1).
  - Bấm X: ô rỗng, danh sách đủ 50, nút xoá ẩn, con trỏ còn trong ô (ảnh f1).
  - Gõ tiếp `ord`: chữ vào ô, `Tables (5)` (ảnh f2).
- Giao diện đã xem (ảnh cửa sổ thật; ảnh nằm ở thư mục tạm, không commit): buttons sáng/medium, tối/medium, tối/large; display sáng/medium, tối/small; inputs sáng/medium, tối/medium, tối/large (phần trên). Chưa xem đủ 2 theme × 3 cỡ cho từng mục.
- Đã thử tay: thẻ tách bằng dấu phẩy, Enter, Backspace; ô tìm (Enter, xoá); chọn trong `SelectInput`; `SliderInput` bấm chuột và phím mũi tên; đổi theme trong cửa sổ; nút bất đồng bộ; tooltip chữ bị cắt.
- Chưa thử tay: dán vào `TagsInput` (desktop đang khoá, không ghi được clipboard), kéo núm slider, bấm đúp `ProfileCard`, hiệu ứng nhấn, công tắc giảm chuyển động, vòng focus của phần lớn component.
- Dòng chưa có test: các hàm `render`; `bind_click`; sự kiện của `TagsInput` và `SearchInput`; chuột và phím của `SliderInput`; `gallery/`; `bin/erd-gpui-gallery.rs`.
- Hàm đã sửa (cho `rust-tester`): `Button::render`, `ActionIcon::render` (`src/gc/buttons/`): đang tải khi `loading(true)` hoặc việc `on_click_async` chưa xong; `Button::on_click`, `ActionIcon::on_click` chỉ đổi kiểu lưu; `light`, `dark` (`src/theme/tokens.rs`): thêm ba màu.
- API thiếu trong plan (đã đối chiếu source crate): `Input::on_paste`, action `Enter`/`Backspace` của input, `component::empty::Empty`, API kéo thả của `gpui`, `h`/`text_size` của `Select`.
- Điểm khác React đã ghi vào `COMPONENTS.md` §Điểm khác React của U5.
