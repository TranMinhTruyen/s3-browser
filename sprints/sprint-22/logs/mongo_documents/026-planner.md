# planner — SP-22/mongo_documents — Q1 của 025-react-tester (F7) — 2026-12-22
- Trạng thái: SẴN SÀNG
- Phản hồi log: `sprints/sprint-22/logs/mongo_documents/025-react-tester.md`

## Cần xử lý
### react-tester (trước khi giao react-frontend F7)
Sửa kỳ vọng của 4 assert, chỉ thêm prop mới, giữ so khớp nguyên object:
- `pages/s3/navbar/ConnectionProfiles.test.tsx:589`, `pages/sql/navbar/DbProfiles.test.tsx:544`: thêm `danger: true`.
- `pages/sql/stores/sqlTabStore.file.test.ts:553-557`, `:572-576`: thêm `secondaryColor: 'green'`.

Cả 4 phải đỏ trên code hiện tại. Sau đó react-frontend làm F7, không đổi gì trong task.

## Kết quả
- Nguyên nhân: plan thiếu. F7 bước 3, 5 đổi tham số lời gọi nhưng danh sách "Test cũ được phép sửa" không có 4 assert này.
- Chọn phương án (1), tự quyết: prop mới là hệ quả trực tiếp của Q20 và bảng màu; hành vi người dùng thấy, phạm vi, hành vi cũ không đổi. Phương án (2) buộc modal tự suy màu từ mã xác nhận hoặc nhãn, và chỉ để giữ assert cũ.
- Mã bị ảnh hưởng: F7 (danh sách test được sửa). Hợp đồng, RG, case VF không đổi.
- Đã cắt ba đoạn giải thích (Thứ tự chạy nhóm 2, F5 bước 3, F9 Mục tiêu) để giữ trần 25 KB; không bỏ bước nào.
