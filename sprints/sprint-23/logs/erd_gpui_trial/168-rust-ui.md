# rust-ui — SP-23/erd_gpui_trial — U27 (còn lại: split, viền lưới, khung JSON; bước 7) — vòng 1 — 2026-12-31

- Trạng thái: XONG
- Phản hồi log: 166-planner.md, 167-rust-tester.md
- Tiếp tục từ: 165-rust-ui.md

## Cần xử lý

| Mã | Agent nhận | Chi tiết |
|---|---|---|
| verify | orchestrator | `verify: dời sang U28` (`dong-task.md`). |

## Thiết kế

- U27: `split(style: GlassStyle) -> [GlassStyle; 2]` (thêm, `[thân, viền]`, không có nhánh lỗi). `DataGrid`, `MongoGrid`: thân làm con đầu, viền ngay sau ô góc; `JsonDocumentList`: kính bật thì `layer(surface(Panel))` thay `.bg(p.chrome)`.
  Vì sao: dùng lại `layer`, `surface`, `filled`; không thêm state. Ước lượng: +35 dòng, 1 hàm mới.

## Kết quả

- Task đã làm: U27 bước 3 (`split`, viền `DataGrid`), bước 4 (viền `MongoGrid`, khung JSON), bước 7. Bước 6, 8, 9 thuộc đợt cuối.
- Test viết trước: 2/2 `u27_b3_*` pass. 10 file của `dong-task.md`: 259/259 pass (component_style 13, field_input_u6 1, gallery_glass 46, gallery_tabs 6, gallery_u6 42, gallery_u7 27, gallery_u8 50, gallery_u9 59, theme_kit 4, theme_tokens 11).
- `cargo fmt --check`: 0. `cargo clippy --locked --all-targets --target x86_64-pc-windows-msvc -- -D warnings`: 0. `cargo build --release --locked --target x86_64-pc-windows-msvc`: 0.
- Đã grep `CARGO_BIN_EXE|Command::new` trên 10 file và `tests/ui/`: không có. Không chạy app, gallery, test gọi exe, `verify`; không dùng `--skip`. Lệnh gốc `cargo` theo `dong-task.md`, đặt `CARGO_BUILD_JOBS=2` để giảm RAM khi build.
- Exe chép đè trong `tools/erd-gpui-trial/out/glass/` (không chạy): `u27.exe` 29932032, `erd-u27.exe` 36748288.
- Hash `--base bcf8c200`: rust=e69de29bb2d1 go=9aec05b056ee fe=aebc10daeb34 ui=fe9abc8713ac gotest=9c791e95fbc4 fetest=0f490360c5f6 rusttest=c6d34374629a
- RAM lúc chạy: chưa đo (đợt cuối C). Số phần tử thêm là hằng số: mỗi lưới thêm một `canvas` khi kính bật; kính tắt không thêm gì.
- Đã rà lại: diff 4/4 file sửa lượt này, không có lỗi phải sửa.
- Giao diện: chưa xem tay (đợt cuối).
- Dòng chưa có test: code vẽ ở hai lưới và JSON.
- Test cần tester xem: không có.
- API thiếu trong plan: không có.

## File đã đổi (trong `tools/erd-gpui-trial/src/`)

- `theme/glass.rs`
- `gc/display/data_grid/data_grid.rs`
- `gc/display/mongo_view/mongo_grid.rs`
- `gc/display/json_list/json_document_list.rs`

## Hàm đã sửa

- `theme/glass.rs` `split` (mới): thân bỏ `rim`, `lit`; viền chỉ giữ `rim`, `lit`.
- `data_grid.rs` `DataGrid::render`, `mongo_grid.rs` `MongoGrid::render`: kính bật thì thân dưới nội dung, viền trên header và cột số.
- `json_document_list.rs` `JsonDocumentList::render`: kính bật thì `layer` thay nền `chrome`.
