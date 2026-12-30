# rust-ui — SP-23/erd_gpui_trial — U13 (RG-U13-01, RG-U13-02) — vòng 1 — 2026-12-30
- Trạng thái: XONG
- Phản hồi log: logs/erd_gpui_trial/51-planner.md, logs/erd_gpui_trial/52-rust-tester.md
- Tiếp tục từ: không có

## Cần xử lý
- Người dùng kiểm tay (h), không gửi được Shift bằng `PostMessage`: chạy `build/bin/erd-gpui-trial.exe --tables 50`, giữ Shift rồi kéo trên nền trống. Đạt khi sơ đồ không dời, không có khung chọn, lựa chọn không đổi.
- Người dùng kiểm tay thêm (i) bằng chuột thật (mới giả lập bằng toạ độ ngoài cửa sổ): kéo nền, thả chuột ngoài cửa sổ, rồi kéo một bảng. Đạt khi chỉ bảng đó dời.
- Ngoài phạm vi, chưa xác minh nguyên nhân: ảnh `PrintWindow` chỉ thấy nút "Fit view" ở góc dưới trái, không thấy icon "Zoom in" và "Zoom out". `zoom_buttons` không bị U13 sửa. Cần người dùng nhìn cửa sổ thật.

## Kết quả

### Thiết kế
- U13: `erd/pointer.rs` (mới): `press(Option<CanvasPart>, shift) -> Press`, `is_click(Point, Point) -> bool`, hằng `IDLE_MODE`, `CLICK_SLOP`; hàm thuần, không lỗi.
- `erd/screen.rs`: field `pressed`; `canvas_host` dựng div bọc canvas kèm listener pha capture; `on_press`, `release`, `window_point`. Đặt `IDLE_MODE` khi tạo canvas.
- Vì sao: dùng `pick_detail`, `set_tool_mode` có sẵn của `FlowCanvas`; tách `canvas_host` để `render` không dài thêm.

### File
- Tạo `tools/erd-gpui-trial/src/erd/pointer.rs`; sửa `src/erd/mod.rs`, `src/erd/screen.rs`, `README.md` (một dòng về thao tác chuột). Không thêm crate hay feature.
- API thiếu trong plan: không tra ngoài; đối chiếu source crate trong cargo registry.

### Kiểm tra
- `s3b-check verify --only ui`: ĐẠT (test cũ không bị sửa, fmt, clippy, test đều PASS).
- `tests/erd_pointer.rs`: 10/10 PASS.
- `go tool wails3 task tools:erd-gpui-trial`: build được.
- Rà lại 4/4 file đã sửa/tạo; lỗi tự tìm thấy: không có.

### Chạy thật (bước 5): 50 bảng, theme tối, cỡ Medium, gửi `PostMessage`
| Dòng | Kết quả |
|---|---|
| (a) kéo nền | Đạt: mọi bảng dời cùng khoảng, giữa lúc kéo không có khung chọn |
| (b) kéo một bảng | Đạt: chỉ bảng đó dời |
| (c) click bảng | Đạt: được chọn, thanh bên sáng dòng đó |
| (d) click đường nối | Đạt: FK được chọn trên canvas |
| (e) đang chọn, click nền | Đạt: bỏ chọn |
| (f) đang chọn, kéo nền | Đạt: vẫn chọn |
| (g) kéo minimap | Đạt: khung nhìn dời |
| (h) Shift+kéo nền | Chưa kiểm, xem "Cần xử lý" (logic có test `u13_b1`) |
| (i) thả ngoài cửa sổ rồi kéo bảng | Đạt với toạ độ thả ngoài vùng client; chuột thật xem "Cần xử lý" |

- Nút "Fit view" vẫn chạy. Chưa thử lăn chuột, chuột giữa.
- Đã đóng tiến trình do mình mở. Ảnh và script gửi sự kiện nằm ở `tools/erd-gpui-trial/out/` (không commit).

### Dòng chưa có test
- `canvas_host`, `on_press`, `release`, `window_point` trong `screen.rs` (cần cửa sổ).

### Hàm đã sửa (cho rust-tester)
- `press`, `is_click` (`erd/pointer.rs`, mới): chọn mode theo vật thể dưới chuột; phân biệt click với kéo.
- `Screen::build_diagram` (`erd/screen.rs`): canvas khởi đầu ở mode `Hand`.
- `Screen::render` (`erd/screen.rs`): canvas đặt trong `canvas_host`.
- `Screen::canvas_host`, `on_press`, `release`, `window_point` (mới): đổi mode theo cú nhấn, trả về `Hand` sau khi thả, click nền thì bỏ chọn.
