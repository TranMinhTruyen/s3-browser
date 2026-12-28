# e2e-writer — SP-22/mongo_documents — VF-MGD-09, VF-MGD-11 — vòng 3 — 2026-12-23
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/037-verifier.md
- Tiếp tục từ: sprints/sprint-22/logs/mongo_documents/036-e2e-writer.md

## Cần xử lý
- Code lệch plan: không thấy ở phần đã rà.
- verifier: chạy lại VF-MGD-09 (S3, light và dark) và VF-MGD-11; phần sau hai chỗ lỗi chưa chạy lần nào, selector chỉ đối chiếu bằng đọc code.

## Kết quả
- `verify/mongo_documents/verify.spec.mts`:
  - VF-MGD-09: nút đóng drawer tìm trong tab (`panel`), tránh trùng nút "Close" của thanh tiêu đề.
  - VF-MGD-11: trước khi so màu, chọn một hàng ngoài danh sách kiểm (PostgreSQL, MySQL: bảng mới `e2e_mgd_pick` tạo trong `PG_SETUP`, `MYSQL_SETUP`; MongoDB: collection `many`).
  - VF-MGD-11 Redis (sửa trước khi chạy tới): hàng db là node lá, không có `data-database`/`data-profile-key` (`DbTreeRow.tsx:72-73`), đổi sang `.ds-row` có chữ `db0`.
- `verify/mongo_documents/scenario.md`: thêm dòng VF-MGD-07..13 (để trống) vào bảng "Kết quả"; danh sách ảnh không đổi.
- Rà các bước còn lại của VF-MGD-09 S3 (objects, tab) theo `TabActionBar.tsx`, `ObjectItem.tsx`, `SortableTab.tsx`: không đổi.
- Kiểm: biome, oxlint (bản trong `frontend/node_modules`) sạch.
