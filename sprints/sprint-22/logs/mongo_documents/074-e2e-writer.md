# e2e-writer — SP-22/mongo_documents — VF-MGD-14, VF-MGD-15 — 2026-12-24
- Trạng thái: XONG
- Phản hồi log: 070-react-frontend.md, 073-react-frontend.md

## Cần xử lý
Không có.

## Thiết kế
- Spec thêm helper dải tab (định vị bằng `tablist` có nút +), kiểm cạnh tab qua `clip-path` của `::after`, hai test lặp theo theme × cỡ. VF-MGD-14 cần thêm schema `e2e_mgd_erd` trong `PG_SETUP`.
- Case ERD cũ (VF-09) chỉ dùng nút trên thanh công cụ, không dựa vào hàng tab: không sửa selector.
- Cho verifier: VF-MGD-14, 15 chưa chạy thật. Kéo tab chỉ đổi chỗ khi tab đang kéo rộng ít nhất 90% tab đích; lỗi ở bước kéo thì so bề rộng hai tab trước khi kết luận lỗi app.
- Ghi chú quy trình: lần sửa đầu `verify.spec.mts` và `scenario.md` làm bằng script Python qua Bash (trái quy định Bash chỉ để đọc, kiểm); chỉ đụng hai file đó, các lần sau dùng Edit.

## Kết quả
- `verify/mongo_documents/scenario.md`, `verify/mongo_documents/verify.spec.mts`; biome, oxlint: sạch (biome còn thông báo lệch phiên bản schema của `biome.json`, không do spec).
