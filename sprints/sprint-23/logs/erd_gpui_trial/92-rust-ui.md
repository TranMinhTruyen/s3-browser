# rust-ui — SP-23/erd_gpui_trial — U21 — vòng 1 — 2026-12-30

- Trạng thái: XONG phần code; một mốc RAM không đạt (xem "Báo cho planner").
- Phản hồi log: 91-rust-tester.md (test viết trước `tests/ram.rs`).
- Tiếp tục từ: 90-rust-ui.md (mốc RAM `u20`).

## Cần xử lý

**Báo cho planner:** tiêu chí "PWS trung vị `fit` giảm ít nhất 5 MB so `u20`" không đạt: 97,2 còn 92,3, giảm 4,9 MB (3 lần: 92,3 / 92,5 / 92,0). Các mốc khác đạt. Giữ nguyên code theo plan, không đo lại để chọn số.

| Ca (MB) | `u20` | `u21` | Chênh | Yêu cầu | Kết quả |
|---|---|---|---|---|---|
| fit | 97,2 | 92,3 | -4,9 | giảm ≥ 5 | KHÔNG ĐẠT |
| zoom 0,5 | 102,9 | 92,3 | -10,6 | (không yêu cầu) | |
| zoom 1 | 86,5 | 76,3 | -10,2 | giảm ≥ 5 | ĐẠT |
| pan, đỉnh | 109,8 | 103,8 | -6,0 | không cao hơn | ĐẠT |
| zoom-through (N=20), đỉnh | 115,6 | 107,5 | -8,1 | không cao hơn | ĐẠT |

Ghi thêm (ngoài U21): dòng cổng 2 ở đầu `REPORT.md` còn ghi số "sau U20" và nói đỉnh pan, zoom qua ngưỡng vượt 109,2 MB. Ở `u21` mọi số đã đo (cả hai đỉnh) đều dưới 109,2 MB. Plan chỉ yêu cầu thêm cột và điểm khác nên chưa sửa dòng này.

## Thiết kế

- `canvas::MINIMAP_MERGE_MIN = 300`, `merge_minimap(rects, panel) -> Vec<Rect>` (thêm): tô lưới ô 1 px rồi `join_runs` (tách để mỗi hàm ≤ 50 dòng); đầu vào hỏng thì trả rỗng hoặc bỏ qua, theo plan.
- `screen.rs`: `MinimapNodes` (buffer dùng lại: `all`, `plain`, hai màu), `collect_minimap_nodes` (resolver), `paint_minimap_nodes` (lấy buffer ra khỏi `RefCell` bằng `take` để không giữ borrow khi gọi kit, `clear` giữ dung lượng), `window_bounds` (dùng cho khung lens và hình gộp); `lens_painter` nhận `Option`. `plain` nằm trong buffer để mỗi khung không cấp phát theo số bảng.

## Kết quả

- File sửa: `tools/erd-gpui-trial/src/erd/canvas.rs`, `tools/erd-gpui-trial/src/erd/screen.rs`, `tools/erd-gpui-trial/REPORT.md` (cột `u21`, một dòng điểm khác). Không thêm crate.
- Test viết trước: `ram`, `erd_canvas`, `erd_pointer` 62/62 PASS. `PERF-U21-01` (layout của test): 2000 bảng còn 419 hình.
- `s3b-check verify --only ui`: fmt, clippy, test PASS; kết luận ĐẠT. Cảnh báo "Test cũ không bị sửa" là thay đổi test của các task trước, lượt này không sửa test.
- Cửa sổ thật, 2000 bảng: 357 hình gộp (1 bảng đang chọn) hoặc 358; buffer mỗi lượt đúng 2000, không dồn.
- Ảnh trong `tools/erd-gpui-trial/out/` (`u21-*.png`, `-map.png` là minimap phóng 3 lần):
  - (a) `u21-cmp-2000-{light,dark}.png`: cùng cụm, cùng màu, bảng chọn đúng chỗ, khung nhìn còn thấy.
  - (b) `u21-b-2000-light`: bảng chọn từ sidebar đổi màu. (c) `u21-c-held`: minimap theo vị trí mới khi đang giữ chuột. (d) `u21-d-click`, `u21-d-drag`: khung nhìn đi theo. (e) `u21-e-dark`: đổi màu theo theme.
  - (f) 50 bảng, sáng và tối: 0 pixel khác ở vùng minimap.
  - Khung U18: `u21-lens-z1`.
- Để reviewer biết: ở nửa dưới minimap 2000 bảng, khe giữa các hàng node hiện thành đường trắng rõ hơn ảnh gốc (ảnh gốc là khe lốm đốm), do làm tròn theo ô 1 px. Không thấy sọc trong khối liền, nên không xem là điều kiện dừng.
- RAM: `tools/erd-gpui-trial/out/ram-u21.csv`.
- Đã rà lại: 3/3 file; không có lỗi phải sửa. `eprintln!` tạm để đếm hình đã gỡ.
- Giao diện: đã xem cỡ Medium, sáng và tối, trong cửa sổ thật; Small và Large chưa xem tay.
- Dòng chưa có test: `collect_minimap_nodes`, `paint_minimap_nodes`, phần nối ngưỡng trong `build_diagram` (đã kiểm bằng cửa sổ thật).
- Hàm đã sửa: `merge_minimap`, `join_runs` (`canvas.rs`, mới); `build_diagram` (gắn resolver từ 300 bảng), `collect_minimap_nodes`, `paint_minimap_nodes`, `lens_painter` (vẽ node gộp trước khung), `window_bounds` (`screen.rs`).
