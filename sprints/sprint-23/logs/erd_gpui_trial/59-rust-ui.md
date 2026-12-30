# rust-ui — SP-23/erd_gpui_trial — U15, U14 — vòng 1 — 2026-12-30
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-23/logs/erd_gpui_trial/57-rust-tester.md, sprints/sprint-23/investigation/bs-10.md
- Tiếp tục từ: không có

## Cần xử lý
Không có.

## Kết quả
- U15 (bố cục thành khối): xong. U14 (bo góc header): xong. Không làm U16–U18 (theo yêu cầu). Không thêm crate.

### Thiết kế
- U15: hai hàm thuần `shelf`, `wrap_layers` trong `erd/arrange.rs` (đúng chữ ký plan); `layout.rs` thêm `Group { tables, links }`, `groups` (dùng lại `components`, duyệt cạnh một lượt), `layout_group`, `layout_loose`; `layout_input` nhận một nhóm. Không đổi chữ ký `layout_graph`.
- U14: một dòng `.rounded_t(radius)`, dùng lại `radius` của thẻ.

### File (trong `tools/erd-gpui-trial/`)
- Tạo: `src/erd/arrange.rs`.
- Sửa: `src/erd/layout.rs`, `src/erd/mod.rs`, `src/erd/screen.rs`, `README.md` (mục "Cách xếp bảng", nêu giới hạn đã biết).

### Kiểm tra
- Test viết trước: 33/33 PASS (`erd_arrange` 13, `erd_layout` 20, gồm RG-U15-01, PERF-U15-01).
- `s3b-check verify --only ui --base bcf8c200`: ĐẠT (fmt, clippy, test, i18n PASS). "Test cũ không bị sửa": CẢNH BÁO ở `DbProfilesErd.test.tsx`, `DbProfilesFilter.test.tsx` (frontend, từ commit trước của branch, không thuộc task này).
- Lần verify đầu (không `--base`) fmt FAIL ở `layout.rs`, đã `cargo fmt`.
- Đã rà lại (4b): 5/5 file của hai task; không tìm thấy lỗi.

### Số đo U15 (release, `generate(n, 1)`, Medium, nhanh nhất trong 5; "trước" là bản chép lại logic một Dagre cũ)
| Bảng | `bounds` trước | `bounds` sau | `layout_graph` trước | sau |
|---|---|---|---|---|
| 1000 | 2888 x 740924 | 25824 x 19688 | 6,13 ms | 6,19 ms |
| 2000 | 4016 x 1700732 | 37856 x 29960 | 12,30 ms | 11,51 ms |

PERF-U3-01 (≤ 1,1 s) và PERF-U15-01 (≤ 1,1 s): PASS.

### Chạy thật
- Đã build `build/bin/erd-gpui-trial.exe` (`go tool wails3 task tools:erd-gpui-trial`, 2026-12-30 10:28; trước đó không có exe nào đang chạy).
- Ảnh trong `tools/erd-gpui-trial/out/` (cỡ Medium):
  - U15: `u15-1000-fit.png`, `u15-2000-fit.png`: sơ đồ và minimap là khối hai chiều.
  - U14, zoom 2, 50 bảng: `u15-u14-light-normal.png`, `u15-u14-light-selected.png`, `u15-u14-dark-normal.png`, `u15-u14-dark-selected.png`; phóng to hai góc trên của cả bốn ở `u15-u14-corners.png`: không có điểm màu nền header ngoài viền bo, không cần phương án dự phòng ở bước 2.
- Chưa xem cỡ Small và Large.
- Người dùng kiểm tay cần biết: schema 1000 bảng trở lên sau Fit view vẫn chưa thấy trọn sơ đồ do `MIN_ZOOM` 0.1 (plan cấm đổi).
- Ngoài phạm vi (U16): trên canvas chỉ thấy nút Fit view, không thấy nút zoom in/out.

### Dòng chưa có test
- `src/erd/screen.rs`: `.rounded_t(radius)` (kiểm bằng ảnh).

### Hàm đã sửa (cho rust-tester)
- `layout_graph` (`src/erd/layout.rs`): xếp riêng từng nhóm, bẻ tầng cao, gom bảng rời thành một khối, xếp các khối thành hàng.
- `layout_input` (`src/erd/layout.rs`): nhận một nhóm thay vì cả đồ thị.
- Mới trong `layout.rs`: `groups`, `layout_group`, `layout_loose`, `node_id`.
- Mới trong `arrange.rs`: `shelf`, `wrap_layers`, `columns`.
- `Screen::node_renderer` (`src/erd/screen.rs`): header bo hai góc trên.
