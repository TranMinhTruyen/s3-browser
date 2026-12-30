# rust-ui — SP-23/erd_gpui_trial — U22 — vòng 1 — 2026-12-30

- Trạng thái: XONG
- Phản hồi log: 94-rust-tester.md (test viết trước), 93-planner.md (dòng cổng 2).
- Tiếp tục từ: 92-rust-ui.md (mốc RAM `u21`).

## Cần xử lý

không có

## Thiết kế

- U22: đổi kiểu field theo plan sang `gpui_kit::SharedString`; không thêm hàm, không đổi chữ ký ngoài các field và `sql::list`.
  Vì sao: hằng dùng `new_static`; `metadata.rs` chuyển tên bảng một lần rồi `clone()` cho các FK; nhãn đổi sang `String` đúng chỗ gán cho jellyflow. Ước lượng: +20 dòng, 0 hàm mới.

## Kết quả

- File sửa: `tools/erd-gpui-trial/src/schema/{mod,generate,metadata,sql}.rs`, `src/erd/{graph,table_node,screen}.rs`, `src/erd/screen/measure_run.rs`, `REPORT.md` (cột `u22`, dòng cổng 2). Không thêm crate, lượt này không sửa `Cargo.toml`, `Cargo.lock`.
- `s3b-check verify --only ui`: fmt, clippy, test PASS; kết luận ĐẠT. Cảnh báo "Test cũ không bị sửa" là thay đổi của tester (U22 và các task trước).
- Build: `cargo check --all-targets --features measure` và `cargo build --release --features measure` không cảnh báo; bản thường build trong script đo.
- RAM (`out/ram-u22.csv`, 2000 bảng, trung vị 3 lần, MB):

| Ca | `u21` | `u22` | Chênh | Yêu cầu | Kết quả |
|---|---|---|---|---|---|
| fit | 92,3 | 89,3 | -3,0 | giảm ≥ 2 | ĐẠT |
| zoom 0,5 | 92,3 | 88,9 | -3,4 | không cao hơn | ĐẠT |
| zoom 1 | 76,3 | 73,2 | -3,1 | không cao hơn | ĐẠT |
| pan (đỉnh) | 92,8 (103,8) | 90,1 (100,1) | -2,7 (-3,7) | không cao hơn | ĐẠT |
| zoom-through (đỉnh) | 97,9 (107,5) | 94,8 (104,6) | -3,1 (-2,9) | không cao hơn | ĐẠT |

- Cổng 2: ĐẠT (89,3 MB; hai đỉnh 100,1 và 104,6; ngưỡng 109,2).
- Đã rà lại: 9/9 file đã sửa trong lượt; không có lỗi phải sửa.
- Giao diện: đã xem cỡ Medium, theme sáng qua ảnh cửa sổ thật (`out/ram-u22-pan.png`, `out/ram-u22-zoom-through.png`): tên bảng, cột, kiểu, dấu `*`, thanh bên hiển thị đúng. Theme tối, Small, Large và ô tìm chưa xem tay.
- Dòng chưa có test: gán nhãn `String` cho jellyflow (`screen.rs`), `center` của trace (`measure_run.rs`).
- Hàm đã sửa: `generate`/`table`/`add_foreign_key` (`generate.rs`), `from_metadata` (`metadata.rs`), `list` (`sql.rs`): chỉ đổi kiểu, nội dung giữ nguyên. `column_view` (`table_node.rs`): cột không NOT NULL `clone()` tên thay vì `format!`. `build_diagram` phần dựng cạnh (`screen.rs`): đổi nhãn sang `String`.
- Log đã đọc: 92-rust-ui.md, 93-planner.md, 94-rust-tester.md.
