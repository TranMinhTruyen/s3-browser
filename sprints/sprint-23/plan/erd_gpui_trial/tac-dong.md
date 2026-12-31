# Bảng tác động — SP-23/erd_gpui_trial

- Phần chung của `plan/erd_gpui_trial.md`.

| Symbol bị chạm | Kiểu đổi | Rủi ro thiết kế | RG |
|---|---|---|---|
| `DbProfiles` (menu chuột phải) | thêm mục và effect | mục mới hiện sai chỗ, "View ERD" gửi sai tham số | RG-F1-01, RG-F1-02 |
| `Module`, `NewModule`, `DbHandler` | thêm method, submodule | không đổi method cũ | RG-B1-01 |
| `cli::Args`, `parse`, `Screen::new` của bản thử | thêm field, tham số | cờ cũ đổi nghĩa | RG-U11-01, RG-U12-01 |
| `appearance`, `Screen::{toolbar, sidebar, set_rows}` của bản thử (U11 bước 8) | chuyển file, tách thành view riêng có cache | mất thiết lập canvas; thanh bên giữ hình cũ khi chọn, tìm, đổi theme | RG-U11-02, bảng kiểm tay ở bước 8 |
| `node_renderer`, `select`, `after_first_paint` của `Screen` (U11 bước 8 vòng 2, chỉ khi vòng 2 được mở) | card vẽ bằng một `canvas`; nhãn chỉ gắn vào cạnh của FK đang chọn | chữ, chỗ cắt `…`, hàng hay vị trí nhãn lệch so với hiện nay | RG-U11-03, so ảnh ở vòng 2 |
| `Screen::{build_diagram, render}` của bản thử (U13) | canvas ở `ToolMode::Hand`, mỗi lần nhấn chọn lại mode | mất kéo bảng, click bảng, click đường nối, bỏ chọn khi click nền, minimap | RG-U13-01, RG-U13-02 |
| `node_renderer` của `Screen` (U14) | header bo hai góc trên | chỉ đổi hình ở góc | không cần RG: phần vẽ không unit test được, so ảnh ở U14 bước 2 |
| `layout_graph` của bản thử (U15) | tách nhóm, bẻ tầng cao, xếp khối | nhóm nhỏ mất bố cục trái sang phải; bảng chồng nhau; chậm hơn; đường `--positions` bị ảnh hưởng | RG-U15-01, RG-U15-02, PERF-U3-01 |
| Nguồn asset ở `main.rs:66-67` của bản thử (U16) | thay `Assets` bằng nguồn ghép | icon đang hiện bị mất | RG-U16-01 |
| `Screen::{canvas_host, on_press, release}` của bản thử (U17) | thêm lớp đặt con trỏ, nhớ phần đang giữ | con trỏ trên cạnh, cổng, nút zoom bị đổi; lớp mới chặn chuột | RG-U17-01, bảng kiểm ở U17 bước 4 |
| `build_diagram`, `grid_painter` của bản thử (U18) | thêm lớp phủ minimap, chia sẻ vùng đang xem | khung vẽ hai lần khi khung đã đủ lớn; kéo minimap sai | RG-U18-01, bảng kiểm ở U18 bước 4 |
| `Taskfile.yml` | thêm một task độc lập | không cần RG: không task nào gọi nó | – |
| `cli.rs`, `Cargo.toml` của bản thử (U5) | thêm `parse_gallery`, bin thứ hai | cờ cũ đọc sai; `cargo run` và `tools:erd-gpui-trial` lấy nhầm exe | RG-U5-01 |
| `ActionIcon`, `Button` của bản thử (U5) | thêm trạng thái đang tải, `Group` | nút toolbar, thanh bên, ô tìm đổi hình | RG-U5-02 |
| `AppAssets` (U5–U9) | thêm icon | icon đang hiện bị mất | RG-U5-03, RG-U16-01 |
| `FieldInput` (U6) | thêm 12 loại | ô tìm của ERD mất nút xoá, đổi hình, lọc khi IME đang ghép | RG-U6-01 |
| `theme/tokens.rs` (U5, U6) | thêm token chấm trạng thái, cảnh báo (U5), modal (U6) | màu, cỡ cũ bị đổi | RG-U6-02 |
| `Cargo.toml`, `start_measure`, `main.rs` của bản thử (U19) | profiler chỉ có ở bản build `--features measure` | bản thường nhận `--bench` mà im lặng; bản đo đổi cách đo | RG-U19-01 |
| `DETAIL_MIN_ZOOM`, `node_style`, `focus_table`, `node_renderer` (U20) | nâng ngưỡng, bỏ chữ header khi quá nhỏ | bấm bảng ở thanh bên tới zoom chưa thấy cột; mất nền, viền header | RG-U20-01 |
| `shows_minor_grid` (U20) | dùng hằng riêng | lưới 20 px hiện muộn theo cột, khác React | RG-U20-02 |
| `lens_painter`, `build_diagram` (U21) | từ 300 bảng: node trên minimap vẽ gộp ở lớp phủ | mất node hay màu chọn, minimap trễ khi kéo, mất khung vùng xem; dưới 300 bảng bị đổi hình | RG-U21-01 |
| `Table`, `Column`, `ForeignKey`, `Edge.label`, `ColumnView.name` (U22) | `String` → `SharedString` | tên, SQL, JSON, thứ tự bị đổi; nơi gọi ở `bs-14` | RG-U22-01 |
| `node_renderer`, nhánh `compact` (U23) | cây `div` → một `canvas` vẽ 3 quad và tên | mất viền chọn, card không theo chuột khi kéo, tên dài tràn hay mất `…`; nhánh chi tiết bị đổi | RG-U23-01 |
| `GridData.rows` (U8 bước 8) | `Rc<Vec<Vec<Option<String>>>>` → `Rc<GridRows>` | NULL lẫn với ô rỗng, lệch ô sau NULL, hàng ngắn; cuộn chậm đi. Nơi gọi ngoài `data_grid/` và `gallery/data_grid.rs` **chưa xác minh**, trình biên dịch chỉ ra (U8 bước 8d) | RG-U8-01 |
| `GalleryArgs`, `parse_gallery` (U24) | thêm field `glass` | cờ cũ đọc sai; literal ở `gallery_u5.rs` không biên dịch | RG-U24-01 |
| Khung gallery, ba nơi gọi `set_app_theme` (U24) | đi qua `set_look`, thêm dải đáy | đổi theme làm mất màu kính; tắt kính còn sót nền trong suốt; vùng nội dung thấp đi 1–2 hàng | RG-U24-02 |
| `scripts/gallery.ps1` (U24) | thêm `-Ram`, `-Glass` | phép đo theo toạ độ và màu đặc của `-TabDrag`, `-MongoRow` sai: hai chế độ đó chỉ chạy khi kính tắt | RG-U24-02 |
| `ButtonShell`, `background`, `GroupSection` (U25) | thêm nhánh kính | nút của ERD đổi hình; state thừa khi kính tắt | RG-U25-01, RG-U24-02 |
| `set_look`, `run` của `erd-gpui-gallery.rs`, `GalleryArgs`, `Use-Gallery` (U25 bước 0) | đặt giảm chuyển động của kit theo công tắc; thêm `--still`, `-Motion` | công tắc không có tác dụng khi kính `off`; số RAM, CPU, ảnh lẫn phần do spinner quay; ERD đổi theo | RG-U25-02 |
| `FieldInput` (U26, dùng chung với ERD) | thêm nhánh kính | ô tìm của ERD đổi hình | RG-U26-01, RG-U24-02 |
| `Pane`, `Press`, `Built` (U25 bước 2–4) | chuyển sang `gc/glass.rs`; `scale` → `pressed` | nút kính mất đổi màu; icon của ERD đổi cỡ khi nhấn | RG-U25-01, RG-U24-02; chuyển động: `dot-cuoi.md` B6 |
| `Badge`, `ProfileCard` (U26) | thêm nhánh kính | chữ badge kém rõ; nội dung thẻ tràn góc bo | RG-U26-01 |
| `SwitchInput`, `SegmentedControl` (U26) | `transition` → `spring` khi kính bật | kính tắt mất chuyển động cũ | RG-U26-01 |
| Khung `modals`, toast, `dropdown` (U26) | nền chuyển sắc, viền | chữ phía sau lộ qua lớp nổi | RG-U24-02 |
| `content_box`, `shape` của tab; khung `DataGrid`, `mongo_view`, `JsonDocumentList` (U27) | một `layer` cho mỗi khung; hai lưới thêm một `layer` viền trên header | RAM tăng theo số hàng; chữ hàng lộ dưới header; lớp viền chặn chuột của header | RG-U27-01 |
