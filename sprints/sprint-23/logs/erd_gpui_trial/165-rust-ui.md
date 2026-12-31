# rust-ui — SP-23/erd_gpui_trial — U27 (bước 1–5, 7) — vòng 1 — 2026-12-31

- Trạng thái: XONG, trừ khung kính của chế độ JSON (xem "Báo cho planner")
- Phản hồi log: 164-rust-tester.md
- Tiếp tục từ: không có

## Cần xử lý

| Mã | Agent nhận | Chi tiết |
|---|---|---|
| U27 b4 (JSON) | planner | Xem "Báo cho planner". Lưới và Tree đã xong. |
| verify | orchestrator | `verify: dời sang U28`. |

## Thiết kế

- U27 tab: `tab_box` giữ chữ ký; thêm `selected_box(id, left_foot, theme, floating)` cho tab đang kéo (không sửa `fixed_tab.rs`), tách `base_box` dùng chung. Màu kính đọc trong closure vẽ của `shape`. `content_box(theme, radius, glassy, content)`: kính thì viền trong suốt + `layer` phủ ra ngoài 1 px, giữ bố cục.
- U27 lưới, Mongo: `layer(surface(Panel))` làm con đầu của khung `DataGrid`, `MongoGrid`, `MongoTree`, thay `.bg(surface)`; `Frame.chrome` chứa nền dải header và cột số, tính một lần ở `render`. Không thêm state.
  Vì sao: dùng lại `layer`, `surface`, `over`; `framed` không nhận `Corners` nên `content_box` tự đặt. Ước lượng: +90 dòng.

## Kết quả

- Task đã làm: U27 bước 1, 2, 3, 4 (Lưới, Tree), 5 (đã có từ U24), 7. Bước 6, 8, 9 thuộc đợt cuối. Không làm: khung kính của chế độ JSON.
- Test viết trước: không có test mới. 10 file của `dong-task.md`: 257/257 pass, 0 fail (component_style 13, field_input_u6 1, gallery_glass 44, gallery_tabs 6, gallery_u6 42, gallery_u7 27, gallery_u8 50, gallery_u9 59, theme_kit 4, theme_tokens 11).
- `cargo fmt --check`: 0. `cargo clippy --locked --all-targets -- -D warnings`: 0. `cargo build --release --locked --target x86_64-pc-windows-msvc`: 0.
- Đã grep `CARGO_BIN_EXE|Command::new` trên 10 file và `tests/ui/`: không có. Không chạy app, gallery, test gọi exe, `verify`; không dùng `--skip`. Lệnh gốc `cargo` theo `dong-task.md`.
- Exe mốc trong `tools/erd-gpui-trial/out/glass/` (chép, không chạy): `u27.exe` 29921792, `erd-u27.exe` 36747776.
- Hash `--base bcf8c200`: rust=e69de29bb2d1 go=9aec05b056ee fe=aebc10daeb34 ui=496d6344cc29 gotest=9c791e95fbc4 fetest=0f490360c5f6 rusttest=04e300da8204
- Đã rà lại: diff 6/6 file đã sửa, không có lỗi phải sửa.
- Giao diện: chưa xem tay (đợt cuối).
- Dòng chưa có test: toàn bộ code vẽ (U27 b1–b4).
- Test cần tester xem: không có.
- API thiếu trong plan: không có.

## File đã đổi (trong `tools/erd-gpui-trial/src/gc/`)

- `tabs/tab_frame.rs`, `tabs/sortable_tab.rs`, `tabs/tab_drag_preview.rs`
- `display/data_grid/data_grid.rs`
- `display/mongo_view/mongo_grid.rs`, `display/mongo_view/mongo_tree.rs`
- Mục gallery, `look.rs`, `mod.rs`: không sửa. Không thêm crate.

## Hàm đã sửa

- `sortable_tab.rs`: `tab_box` (tab chọn gọi `selected_box`), `selected_box`, `base_box` (mới), `shape` (kính: tô `surface(Panel).top`; đang kéo: `over(top, surface)`).
- `tab_drag_preview.rs`: `tab_drag_preview` dùng `selected_box(.., floating = true)`.
- `tab_frame.rs`: `content_box` (kính: `layer` không `lit`, góc trên trái vuông theo `square`).
- `data_grid.rs`: `DataGrid::render`, `frame`, `header`, `index_column`, `corner`.
- `mongo_grid.rs` `MongoGrid::render`, `mongo_tree.rs` `MongoTree::render`: `layer` thay nền khi kính bật.

## Báo cho planner

1. U27 b4, chế độ JSON: `gc/display/json_list/json_document_list.rs` (`render`) tô nền đục `p.chrome` phủ kín khung, nên `layer` đặt ở `mongo_view` sẽ bị che hết; file này không nằm trong "File (sửa)" của U27. Chưa thêm lớp kính cho JSON. Cần chốt một trong hai: (a) cho sửa file đó để khi kính bật thì thay nền `chrome` bằng `layer(surface(Panel))` (đề xuất); (b) JSON giữ nguyên, ghi là điểm khác.
2. Để chấm ở đợt cuối B10: header và cột số thứ tự đục (theo bước 3) che viền sáng cạnh trên và cạnh trái của khung `DataGrid`; khung lưới, cây giữ góc vuông như trước vì chưa từng có bo góc.
