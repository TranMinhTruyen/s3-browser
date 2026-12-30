# rust-ui — SP-23/erd_gpui_trial — U7 (tab kiểu Chrome, R1) — 2026-12-30

- Trạng thái: XONG (code, verify, xem hình tĩnh); còn thử tay tương tác
- Phản hồi log: `77-rust-tester.md`, `78-planner.md`

## Thiết kế

- U7: `TabFrame::new(id, tabs, active, labels)` + hàm thuần `pick_slot`, `drag_started`, `clamp_drag`, `shifted`, `autoscroll_speed`, `key_action`, `scroll_step`, `overflows`, `keep_foot`.
- Trạng thái giữa các khung hình nằm trong `TabState` (`tab_state.rs`): cuộn, kéo, focus, chuyển động. Tính thanh tab nằm trong `Strip` (`tab_scroller.rs`).
- Vì sao: GPUI Kit không có tab kiểu Chrome nên tự xử lý con trỏ và độ cuộn; tab rộng cố định, chỉ đo bề rộng còn trống.
- Ngoài danh sách file của plan: `tab_state.rs` (tách khỏi `tab_frame.rs`), `TabLabels.drag` (tooltip `tab.drag` của React).
- Cỡ thực tế: 1559 dòng file mới (gồm 164 dòng gallery), `tab_frame.rs` 610 dòng.

## Kết quả

- File mới: `src/gc/tabs/{mod,tab_const,sortable_tab,fixed_tab,tab_drag_preview,tab_scroller,sortable_tab_row,tab_state,tab_frame}.rs`, `src/gallery/tabs.rs`.
- File sửa: `src/gc/mod.rs`, `src/gallery/mod.rs`, `gallery-data.json` (khoá `tabs`), `COMPONENTS.md` (§Điểm khác React của U7). `cargo fmt` chạy cả crate. Không thêm crate, không sửa test.
- `s3b-check verify --only ui --base bcf8c200`: ĐẠT (fmt, clippy, test, i18n). `cargo test --locked --release`: 342/342 PASS (`gallery_u7.rs` 27/27). `cargo build --release --bin erd-gpui-gallery`: đạt, không cảnh báo.
- Verify và build chạy với `CARGO_TARGET_DIR=tools/erd-gpui-trial/target/u7`: `erd-gpui-gallery.exe` ở `target/release` đang chạy (không do lượt này mở) nên lần đầu lỗi "Access is denied"; không dừng tiến trình đó.
- Cảnh báo "Test cũ không bị sửa" (`DbProfilesErd.test.tsx`, `DbProfilesFilter.test.tsx`): có sẵn, không do lượt này.
- API thiếu trong plan (đối chiếu source crate, không WebFetch): `Window::on_mouse_event`, `set_window_cursor_style`, `ScrollDelta::pixel_delta`, `PathBuilder`, `paint_path`, `request_animation_frame`, `on_next_frame`, `on_scroll`/`ScrollEvent`, `on_key_down` theo đường focus.
- Rà lại (4b): đọc lại 14/14 file của U7. Đã sửa: hàm quá 50 dòng, hàm quá 4 tham số, logic chân trái của tab, `FixedTab` thiếu chân trái, thiếu tooltip kéo tab.

## Xem tay

- Ảnh cửa sổ thật `--section tabs`: light/small, light/medium, dark/large. Tab đang chọn nối liền khung nội dung, chữ dài bị cắt có "...", mũi tên và nút thêm đúng chỗ: không thấy lỗi.
- Chưa thử bằng tay: kéo đổi thứ tự, tự cuộn khi kéo, lăn chuột, mũi tên, đóng, thêm, phím, giảm chuyển động. Chưa xem dark/small, dark/medium, light/large.

## Cần xử lý

| Mã | Agent nhận | Chi tiết |
| --- | --- | --- |
| M1 | verifier / người dùng | Thử tay tương tác tab trong gallery (mục "Xem tay"). |
