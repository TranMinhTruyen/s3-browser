# rust-ui — SP-23/erd_gpui_trial — U16, U17, U18 — vòng 1 — 2026-12-30

- Trạng thái: XONG (U17 bước 4 (a)–(f) chờ người dùng xem tay)
- Phản hồi log: `61-rust-tester.md`, `investigation/bs-11.md`
- Tiếp tục từ: không có

## Cần xử lý

- orchestrator: nhờ người dùng mở `build/bin/erd-gpui-trial.exe` và rê chuột thật (U17 bước 4; không tự kiểm được vì không được di chuyển chuột của người dùng):
  - (a) rê trên nền, (b) giữ và kéo nền, (c) rê trên bảng, (d) giữ và kéo bảng: đều phải là bàn tay ngón trỏ, không nháy về mũi tên khi đang kéo.
  - (e) rê trên đường FK và cổng, (f) rê trên ba nút zoom: con trỏ như trước khi sửa.
  - Thêm: kéo rồi thả chuột ngoài cửa sổ, quay lại thì con trỏ đúng theo chỗ đang rê.

## Kết quả

### Thiết kế

- U16: `AppAssets: AssetSource` (`src/assets.rs`, mới). `load` thử bốn icon của `icon_assets!` trước, không có thì chuyển cho `Assets` và giữ nguyên lỗi; `list` gộp, sắp xếp, bỏ trùng. Dùng macro của kit, không thêm dependency. Khoảng +30 dòng.
- U17: `hand_cursor(part, kit) -> Option<CursorStyle>` (thuần) trong `pointer.rs`; `Screen.held`; `canvas_host` thêm một `canvas` chỉ đặt con trỏ, không có listener. Khoảng +35 dòng.
- U18: `lens_frame(lens, panel) -> Option<Rect>` (thuần) trong `canvas.rs`; `grid_painter` ghi vùng đang xem vào `Rc<Cell<..>>`, `lens_painter` đọc và vẽ một `quad`. Khoảng +70 dòng.
- Khác plan: lớp con trỏ thêm `top_0().left_0()` cạnh `.absolute().size_full()` để phủ đúng canvas, không nằm ở vị trí tĩnh.

### File (`tools/erd-gpui-trial/`)

- Mới: `src/assets.rs`.
- Sửa: `src/lib.rs`, `src/main.rs`, `src/erd/pointer.rs`, `src/erd/canvas.rs`, `src/erd/screen.rs`, `README.md` (mục "Con trỏ").
- Không thêm crate. API thiếu trong plan: không tra web; chỉ đối chiếu `CanvasPart` và painter của minimap trong source ở cargo registry.

### Kiểm tra

- `s3b-check verify --only ui --base bcf8c200`: ĐẠT (fmt, clippy, test, i18n PASS).
- Test: 228/228 PASS, 0 ignored (`assets` 6, `erd_canvas` 19, `erd_pointer` 15).
- Cảnh báo "Test cũ không bị sửa": `DbProfilesErd.test.tsx`, `DbProfilesFilter.test.tsx` thuộc việc F1 trước; `tests/erd_canvas.rs` do tester sửa (log 61).
- `go tool wails3 task tools:erd-gpui-trial`: build được. Cỡ exe trước 35.098.624 byte, sau 35.133.440 byte (+34.816). Trước khi build không có process `erd-gpui-trial.exe` nào.

### Chạy thật (cửa sổ thật, `PostMessage` + `PrintWindow`, cỡ Medium; ảnh ở `tools/erd-gpui-trial/out/`, không commit)

| Mục | Kết quả | Ảnh |
|---|---|---|
| U16: ba icon nút zoom, icon bảng, sáng và tối | đủ | `u18-50-light`, `u18-50-dark` |
| U16: icon FK (tìm `fk`) | đủ | `u18-fk` |
| U16: bấm zoom vào, ra, vừa khung | đúng cả ba, có tooltip | `u18-z-in`, `u18-z-out`, `u18-z-fit` |
| U17 (a)–(f) | chưa kiểm, xem "Cần xử lý" | |
| U17 (g): kéo nền dời mọi bảng; kéo bảng chỉ dời bảng đó; click bảng chọn; click đường chọn FK; click nền bỏ chọn; lăn chuột zoom; kéo minimap dời view | đạt | `u18-a`, `u18-b`, `u18-c2`, `u18-d`, `u18-e`, `u18-e2`, `u18-w`, `u18-g` |
| U18: 1000 và 2000 bảng, zoom 1 và 2, sáng và tối | 8/8 thấy khung, không lẫn với thẻ bảng | `u18-{1000,2000}-z{1,2}-{light,dark}` |
| U18: 50 bảng zoom 1 | chỉ khung của kit (đã lớn hơn 16x10) | `u18-50-z1` |
| U18: kéo trên minimap | view dời, khung theo; không thấy chậm khung (ảnh sau lần kéo cuối trùng ảnh sau khi thả) | `u18-m0` … `u18-m3` |
| U18: đổi theme bằng nút trong app | màu khung đổi theo | `u18-m4` |

Chưa xem cỡ Small và Large.

### Rà lại (4b)

- Đọc lại 7/7 file đã đổi ở vòng này; không thấy lỗi.
- Đối chiếu checklist: `AppAssets` không nuốt lỗi, chỉ nhúng bốn icon; lớp con trỏ không có listener, không chặn chuột; `held` về `None` ở cả hai đường thả chuột; không có Win32 trong `src/`; lớp phủ minimap chỉ vẽ khi `lens_frame` có giá trị; mỗi lần dựng sơ đồ tạo `seen` mới.

### Dòng chưa có test

Lớp con trỏ trong `canvas_host`, `held`, `lens_painter`, `window_rect`, `grid_painter`, dòng `with_assets` ở `main.rs` (cần cửa sổ).

### Hàm đã sửa (cho rust-tester)

- Mới: `hand_cursor` (`pointer.rs`), `lens_frame` (`canvas.rs`), `AppAssets::load`/`list` (`assets.rs`), `lens_painter`, `window_rect` (`screen.rs`).
- Đổi: `Screen::build_diagram` (gắn painter minimap), `canvas_host` (lớp đặt con trỏ), `on_press` và `release` (ghi và xoá `held`), `grid_painter` (ghi vùng đang xem).
