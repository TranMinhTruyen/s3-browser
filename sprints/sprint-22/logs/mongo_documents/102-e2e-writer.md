# e2e-writer — SP-22/mongo_documents — sửa spec VF-MGD-16 (E1), VF-MGD-09 (E2) — vòng 2 — 2026-12-24
- Trạng thái: XONG
- Phản hồi log: logs/mongo_documents/094-verifier.md
- Tiếp tục từ: không có

## Cần xử lý
không có

## Kết quả
Chỉ sửa `verify/mongo_documents/verify.spec.mts`, không đổi nội dung kiểm của case nào. biome, oxlint sạch (biome chỉ báo thông tin `$schema` của `biome.json` lệch phiên bản CLI). Chưa chạy Playwright.

- E1: `tabById` escape id bằng `JSON.stringify` (id tab ERD theo schema chứa dấu nháy kép). Mọi nơi dựng selector từ id tab đều đi qua hàm này.
- E2: `openPgTable` gọi `expandTo(db, 'public')` trước khi dùng `schema`.
- E2, cùng nguyên nhân (theo đọc code, chưa thấy lỗi khi chạy): hai chỗ khác gọi `openDb` trên database đăng nhập `s3b` cũng được mở lại cây trước khi dùng, gồm PG (`expandTo(pg, 'public')`) và MySQL (`expandTo(my, ...'tree.tables')`). Mongo không cần: `e2e_mgd` không phải database đăng nhập.

Lưu ý cho verifier:
- ERD lượt 2, 3 của VF-MGD-16 chưa từng chạy tới: lỗi mới ở đó (nếu có) chưa được loại trừ.
- VF-MGD-09 phải đạt khi chạy cả bộ.
