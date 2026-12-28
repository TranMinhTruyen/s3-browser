# 015 e2e-writer — design_workspaces (vòng sửa 1)
Trạng thái: XONG

Đầu vào: 009-verifier.md. Biome, oxlint sạch.

## Đã sửa trong verify.spec.mts
- VF-DSW-01: đo `s3Card` (hàm `styleOf`) ngay sau khi chụp, trước khi tạo profile SQL; so thêm vạch trái hai thẻ.
- VF-DSW-02: thêm hai giai đoạn mở drawer bucket (menu "Details") và drawer object (bấm tên object), 12 ảnh, kiểm tràn ngang 12 tổ hợp.
- Độc lập: bỏ `serial`; helper `prepareS3(page, tag, openBucket)` tạo profile + bucket riêng cho 02, 03, 06; 04 và 05 tự tạo profile PostgreSQL (05 còn tự tạo Mongo).
- VF-DSW-04: thêm B1 (so nền hàng mới và ô đã sửa trước/sau khi chọn, 2 theme) và Q2 (dải kéo `[class*="handle"]` thấy được, cao >= 1px, viền không trong suốt).
- VF-DSW-04: sửa hàng bị đánh dấu xoá từ `data-row=2` sang `3`. Sau khi thêm hàng, hàng dữ liệu đã sửa nằm ở d=2; xoá nó thì `rowEdited` biến mất.

## Cần xử lý
- Selector chưa chạy thử, verifier sửa theo log nếu lệch: nút "More actions" trong thẻ bucket (`[class*="card"]`), nút đóng drawer (name = tooltip close), ô số hàng `[data-col="-1"]` để chọn hàng, dải kéo `[class*="handle"]` (có thể khớp cả class của Mantine).
- Q2 chỉ kiểm cơ học (có bề dày, có viền); "đúng ý thiết kế" cần mắt người xem ảnh VF-DSW-04-03.
- Code lệch plan: không có.
