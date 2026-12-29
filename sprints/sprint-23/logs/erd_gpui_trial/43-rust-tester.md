# rust-tester — SP-23/erd_gpui_trial — U11 bước 8 vòng 1, RG-U11-02 (viết trước) — vòng 1 — 2026-12-29
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
không có

## Kết quả
Chế độ: viết trước. Mọi test mới đỏ trên code hiện tại. `cargo test` hẹp: cả hai file không biên dịch (E0432, đúng tên ở plan: `erd::canvas::appearance`, `erd::chrome`). `rustfmt --check` hai file đạt, đã chạy `s3b-check recheck`. Không chạy `verify`.

### Test viết trước
Thư mục `tools/erd-gpui-trial/tests/`.

| File / test | Mã | PASS cũ / FAIL mới |
|---|---|---|
| `erd_canvas.rs` `rg_u11_02_appearance_keeps_the_canvas_settings` | RG-U11-02 | PASS cũ (chạy qua bản tạm, xem dưới) |
| `erd_canvas.rs` `u11_b8_minimap_has_no_edges` | U11 b8 | FAIL mới (E0432; assert cũng FAIL với code cũ) |
| `erd_canvas.rs` `u11_b8_nothing_else_in_the_appearance_changes` | U11 b8 điểm 1, "mọi dòng khác giữ nguyên" | FAIL mới (E0432; assert cũng FAIL với code cũ) |
| `erd_chrome.rs` (tạo) `u11_b8_toolbar_height_is_padding_button_and_bottom_border` | U11 b8 điểm 2 | FAIL mới (E0432) |

- Cách kiểm PASS cũ: `appearance` còn private trong `screen.rs` nên tạo tạm `tests/zz_tmp_old_appearance.rs` (bản `erd_canvas.rs` kèm hàm chép nguyên từ `screen.rs`): 6 pass (gồm RG-U11-02 và 5 test U3 cũ), 2 fail là hai case `u11_b8` của appearance. File tạm đã xoá.
- `toolbar_height`: Small 47, Medium 53, Large 59.
- Assert cũ trong `erd_canvas.rs` giữ nguyên; chỉ thêm import và test ở cuối.
- Vì E0432, cả file `erd_canvas.rs` (kể cả test U3) không chạy được cho tới khi `rust-ui` chuyển `appearance`.

### Cho rust-ui
- `erd::canvas::appearance(mode: UiMode) -> CanvasAppearance` (pub); `erd::chrome::toolbar_height(size: UiSize) -> f32` (pub), `pub mod chrome` trong `erd/mod.rs`.
- Test hẹp: `cargo test --locked --release --manifest-path tools/erd-gpui-trial/Cargo.toml --test erd_canvas --test erd_chrome`.

### Không test được
- U11 b8 điểm 2 (view `Toolbar`, `Sidebar`, cache, notify, closure `WeakEntity`): cần cửa sổ thật; kiểm bằng điểm 3, 4, 5 của bước 8.
- U11 b8 điểm 3–5, 8a–8c: số đo và ảnh.
