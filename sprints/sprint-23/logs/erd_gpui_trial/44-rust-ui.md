# rust-ui — SP-23/erd_gpui_trial — U11 bước 8 vòng 1 — 2026-12-29

- Trạng thái: DỪNG: code vòng 1 xong, test PASS, nhưng 8a chỉ qua 2/6 ô; đã đo 8a-tách, chờ planner. Không làm 8b, 8c.
- Phản hồi log: 43-rust-tester.md
- Tiếp tục từ: không có

## Cần xử lý
### Báo cho planner
- U11 bước 8, 8a: ô 0.1 pan, 0.1 zoom, 0.1 drag, 1 zoom còn max draw > 8,3 ms sau vòng 1 (số ở hai bảng dưới). Plan yêu cầu không sửa tiếp.
- 8a-tách (mỗi giá trị một lần, nên số dao động quanh ngưỡng chưa chắc): chỉ `labels+node` và `labels+minimap+node` đưa cả bốn ô về max <= 8,3. `edges` và `labels+minimap` qua 3/4, `node` qua 2/4, `minimap` qua 1/4, `labels` qua 0/4.
- Phương án thấy được:
  - Giảm chi phí cả nhãn cạnh và nội dung node (tổ hợp nhỏ nhất qua cả bốn ô): phải giữ giao diện khớp React, nên mức cắt được chưa rõ và chưa thử.
  - Tối ưu phần vẽ cạnh (`edges` qua ba ô zoom 0,1): 1 zoom vẫn 9,5; cần tìm chỗ tốn trong `jellyflow-gpui-kit`, có thể phải vá crate.
  - Đổi tiêu chí (ví dụ p95 thay max): p95 8a của 0.1 zoom, 0.1 drag, 1 zoom đã <= 8,3; 0.1 pan là 8,6–9,0. Cần người dùng đồng ý.
- Đã sửa cho task: đúng hai việc của vòng 1 (xem "Kết quả"). Code tạm của 8a-tách đã bỏ.

### Dòng chưa có test
- `chrome::Toolbar`, `chrome::Sidebar` (render, closure click, set_rows) và phần dựng view cached trong `screen.rs`: cần cửa sổ, đã kiểm tay.

## Thiết kế
- U11b8-1: `canvas::appearance(mode) -> CanvasAppearance`, chuyển từ `screen.rs`, thêm `minimap_show_edges = false`. Vào: theme; ra: appearance; không có lỗi. Vì sao: hàm thuần để test, dùng cờ có sẵn của crate. Ước lượng +22 dòng chuyển chỗ.
- U11b8-2: `chrome::{toolbar_height, Toolbar, Sidebar}`. `Screen` giữ hai entity cached, notify `Sidebar` khi `select`, gọi `set_rows` khi đổi cỡ; closure click dùng `WeakEntity`, không dùng `cx.listener`. `Sidebar::new` 5 tham số (vượt 4) vì `window`, `cx` là tham số của framework. Chủ yếu chuyển code, khoảng +60 dòng ròng cho khung view.

## Cách đo
- Release, không tắt gì (8a), `--tables 2000`, vị trí `out/smooth/20261229-222128/positions-2000-1.json`, 601 khung/lần, view 1221,33x1090,67 (138 bảng trong khung ở zoom 0,1; 5 ở zoom 1), ngưỡng max draw 8,3 ms.
- 8a: 6 ô x 3 lần; dữ liệu `out/u11b8/8a/`. 8a-tách: 4 ô chưa qua x 7 giá trị `ERD_OFF` x 1 lần = 28 lần; dữ liệu `out/u11b8/8a-off/`.

## Kết quả
### File đã đổi
- `tools/erd-gpui-trial/src/erd/chrome.rs` (mới), `canvas.rs`, `mod.rs`, `screen.rs`. Không thêm crate.

### Test viết trước
- `cargo test --locked --release --test erd_canvas --test erd_chrome`: 9/9 PASS (erd_canvas 8/8, erd_chrome 1/1).

### 8a: draw trung vị/p95/max (số khung > 8,3)
| Ô | Lần 1 | Lần 2 | Lần 3 | Đạt | Log 41 "không tắt gì" (a; b) |
|---|---|---|---|---|---|
| 0.1 pan | 6.9/8.6/11.8 (50) | 7.0/8.9/12.1 (59) | 6.9/9.0/12.2 (57) | Không | 10.3/12.4/16.4 (601); 10.3/12.6/17.1 (601) |
| 0.1 zoom | 6.1/8.3/11.3 (30) | 6.2/8.3/12.0 (29) | 5.9/8.1/11.7 (27) | Không | 9.5/12.2/18.2 (483); 9.3/12.5/17.4 (474) |
| 0.1 drag | 6.4/8.2/10.6 (27) | 6.4/8.1/10.7 (25) | 6.6/8.0/12.6 (23) | Không | 9.7/12.3/15.0 (601); 10.1/12.0/14.5 (601) |
| 1 pan | 3.9/5.1/6.7 (0) | 3.8/4.7/6.2 (0) | 3.8/4.8/7.6 (0) | Có | 7.5/8.7/13.0 (62); 7.5/9.2/11.9 (77) |
| 1 zoom | 3.9/5.8/9.1 (1) | 3.9/6.1/9.1 (3) | 4.0/6.0/9.6 (3) | Không | 7.4/10.4/14.7 (193); 7.4/10.3/16.0 (185) |
| 1 drag | 3.4/4.2/5.5 (0) | 3.5/4.2/5.6 (0) | 3.5/4.4/5.3 (0) | Có | 6.7/8.4/11.2 (34); 6.4/8.1/11.0 (24) |

### 8a-tách: draw trung vị/p95/max (số khung > 8,3)
| `ERD_OFF` | 0.1 pan | 0.1 zoom | 0.1 drag | 1 zoom |
|---|---|---|---|---|
| labels | 6.7/8.3/10.9 (31) | 5.9/7.8/11.7 (19) | 6.4/7.7/10.1 (13) | 4.3/6.7/9.8 (4) |
| minimap | 5.1/7.0/9.8 (4) | 4.2/6.3/9.7 (4) | 5.2/6.5/11.2 (3) | 2.3/4.8/7.4 (0) |
| edges | 4.6/6.0/8.1 (0) | 4.1/5.6/7.8 (0) | 4.3/5.4/7.0 (0) | 3.5/5.6/9.5 (1) |
| node | 4.9/6.3/9.8 (1) | 4.3/6.3/8.5 (2) | 4.8/6.1/8.0 (0) | 2.4/3.2/4.7 (0) |
| labels+node | 4.6/5.8/7.7 (0) | 4.0/5.1/6.8 (0) | 4.6/5.8/7.8 (0) | 2.2/3.4/4.6 (0) |
| labels+minimap | 4.7/6.7/9.0 (7) | 4.1/5.9/7.9 (0) | 5.1/6.4/7.7 (0) | 2.4/4.7/6.6 (0) |
| labels+minimap+node | 3.0/4.0/5.8 (0) | 2.6/3.7/5.5 (0) | 3.3/4.1/5.2 (0) | 0.5/1.2/1.8 (0) |

### Kiểm cache (ý 3 vòng 1)
- Bộ đếm tạm, pan zoom 1, 600 khung: `Toolbar` render 0 lần, `Sidebar` render 0 lần (ngưỡng <= 5): PASS. Đã bỏ bộ đếm.

### Kiểm tay (ý 4, release sạch, `--tables 200`, zoom 1, cửa sổ 2904x1752)
- Bấm node `users_70`: node có viền accent, hàng trong sidebar được chọn: PASS.
- Bấm hàng FK `fk_70`: canvas tới cạnh, cạnh và hàng được chọn; bấm hàng bảng `users_10`: canvas tới bảng, hàng và node được chọn: PASS.
- Gõ tìm kiếm: danh sách đổi ngay; bấm X: danh sách đầy đủ trở lại: PASS.
- Cuộn danh sách, hover hàng và nút toolbar có phản hồi: PASS.
- Đổi theme và ba cỡ Small/Medium/Large: toolbar, sidebar đổi ngay, không bị cắt: PASS.
- Đổi kích thước cửa sổ (1800x1100 rồi trả lại): sidebar theo kích thước mới: PASS.
- Bấm và kéo minimap: canvas đi theo: PASS.

### Giao diện (ý 5)
- Đã xem cửa sổ thật qua ảnh chụp: tối ở cả ba cỡ, sáng cỡ Medium. So với `report-images/light-medium.png`: canvas, sidebar, toolbar khớp; chỉ minimap có thể khác (không vẽ cạnh).

## Kiểm tra
- Rà code (4b): 4/4 file đã đổi đã đọc lại; không tìm thấy lỗi mới. Hàm `render` mới không tính layout, tìm kiếm hay cấp phát theo số bảng; `set_rows` chỉ chạy khi đổi từ khoá hoặc đổi cỡ.
- Code tạm: `screen.rs` khôi phục đúng bản trước khi đo (khớp sha1), `grep -rn ERD_OFF src` rỗng, build lại release PASS.
- `s3b-check verify --only ui --base bcf8c200`: ĐẠT (fmt, clippy, test). CẢNH BÁO "Test cũ không bị sửa" ở hai file test frontend trong commit WIP, không do task này.
