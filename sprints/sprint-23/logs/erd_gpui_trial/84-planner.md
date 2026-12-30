# 84 — planner — erd_gpui_trial
- Trạng thái: CẦN ĐIỀU TRA (U19, U20 giao được ngay)
- Phản hồi: yêu cầu M3 giảm RAM màn ERD GPUI, `investigation/bs-12.md`

## Cần xử lý
| Mã | Agent nhận | Chi tiết |
|---|---|---|
| U19, U20 test | rust-tester | Tạm tắt `gt/tests/gallery_u8.rs` bằng `#![cfg(any())]`; viết `gt/tests/ram.rs` theo case U19 b2, U20 b1, b2, b4, RG-U19-01, RG-U20-01, RG-U20-02; sửa test cũ theo §Test cũ được phép sửa |
| U19 | rust-ui | Sau lượt trên. Đo `before` trước khi sửa code |
| U20 | rust-ui | Sau U19 |
| Minimap vẽ gộp | investigator | Câu 1–3 ở §Chưa xác minh |
| Gộp chuỗi schema | investigator | Câu 4 ở §Chưa xác minh |

## Quyết định
- RAM đo bằng Private Working Set trên bản thường, 2000 bảng, cửa sổ phóng to. Bản đo có profiler nên số của nó cao hơn bản người dùng chạy.
- Không gọi `EmptyWorkingSet` và không vá gpui: cách đầu chỉ làm đẹp số, cách sau thêm phụ thuộc chưa duyệt.
- Chữ header bỏ khi cỡ chữ trên màn hình dưới 4 px.
- Ngưỡng hiện cột: số nhỏ nhất trong 0,4 / 0,5 / 0,6 có RAM tại ngưỡng không quá RAM ở fit + 10 MB; không số nào đạt thì 0,6.
- Lưới 20 px giữ ngưỡng 0,3 bằng hằng riêng, để nâng ngưỡng cột không đổi lưới.
- Chưa lập task cho gộp chuỗi, minimap vì thiếu dữ kiện code. Không lập task cho node bằng quad (chờ `bs-13`).

## Chưa xác minh
1. Minimap của thư viện vẽ một quad cho mỗi node, chưa thấy chỗ thay hay bỏ. Lọc được `scene.nodes` mà vẫn giữ tỉ lệ, kéo, bấm không?
2. gpui có bỏ quad trong suốt hoàn toàn trước khi đưa vào Scene không?
3. Khi `MiniMapPlacement::Hidden`, `FlowCanvas` có API công khai nào cho khung node, phép chiếu và dời khung nhìn?
4. Mọi nơi tạo hay đọc tên, kiểu của `Column`, `Table`, `ForeignKey` (gồm `schema/metadata.rs`, `schema/sql.rs`, `main.rs`, `cli.rs`, `erd/selection.rs`, `erd/search.rs`) và test dựng `Column` bằng `String`.
5. `src/bin/erd-gpui-gallery.rs` có dùng nhật ký của profiler không. U19 có điều kiện dừng cho ca này.
6. RAM sau khi phóng qua ngưỡng rồi thu về chưa được đo; U19 đo bằng ca `zoom-through`.

## File đã sửa
- `plan.md` (Q31, bảng Branch, rủi ro 2), `plan/erd_gpui_trial.md`, `plan/history.md`
