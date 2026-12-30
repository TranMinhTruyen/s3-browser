# 88 — planner — erd_gpui_trial
- Trạng thái: SẴN SÀNG
- Phản hồi: hai việc còn lại của M3 (log 84), dữ kiện ở `investigation/bs-14.md`

## Cần xử lý
| Mã | Agent nhận | Chi tiết |
|---|---|---|
| U21 test | rust-tester | Sau khi code U20 xong: thêm vào `gt/tests/ram.rs` case U21 b2, PERF-U21-01, RG-U21-01 |
| U21 | rust-ui | Sau lượt trên. Chụp ảnh gốc trước khi sửa code |
| U22 test | rust-tester | Sau khi code U21 xong: ghi số của RG-U22-01 bằng code cũ trước, rồi thêm case U22 và đổi kiểu trong test cũ theo §Test cũ được phép sửa |
| U22 | rust-ui | Sau lượt trên |

## Quyết định
- Minimap: giữ đường vẽ của kit, cho node trong suốt (gpui bỏ quad trong suốt), rồi vẽ hình gộp ở lớp phủ. Khung và trạng thái chọn lấy từ chính lượt vẽ của kit qua `with_minimap_style_resolver`, không đọc `store`. Nhờ vậy tránh hai điểm chưa xác minh của `bs-14`: `store` trễ khi đang kéo, lớp phủ không biết node nào được chọn. Không cần ẩn minimap hay vá crate.
- Chỉ gộp từ 300 bảng: sơ đồ nhỏ giữ đúng hình bo góc hiện nay, và không tốn RAM ở cỡ đó.
- Chuỗi: `SharedString` cùng 24 byte với `String`, chuỗi ≤ 23 byte không cấp phát, nên không cần bảng gộp chuỗi hay crate mới.
- Tiêu chí RAM (Private Working Set, trung vị 3 lần): U21 giảm ≥ 5 MB ở `fit` và `zoom 1` so với `u20`; U22 giảm ≥ 2 MB ở `fit` so với `u21`. Không đạt thì giữ code và báo planner.
- U19, U20 không đổi. Node bằng quad chưa có task (chờ `bs-13`). U8 vẫn dừng.

## Chưa xác minh
1. Resolver chạy đủ mọi node trước lớp phủ trong cùng lượt vẽ, kể cả khi kéo: đọc từ source, chưa chạy. U21 có điều kiện dừng.
2. Số hình gộp ở 2000 bảng: chưa đo; trần 1000 trong PERF-U21-01 là số planner đặt (một nửa số bảng).
3. Mức giảm RAM của U21 (6–9 MB) và U22 (3–5 MB) là ước lượng từ `bs-12`, chưa đo.

## File đã sửa
- `plan.md` (§5, rủi ro 2, rút gọn rủi ro 3), `plan/erd_gpui_trial.md`, `plan/history.md`
