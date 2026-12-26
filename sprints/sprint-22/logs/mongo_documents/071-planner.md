# planner — SP-22/mongo_documents — F12, F13 — vòng 1 — 2026-12-24
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/070-react-frontend.md
- Tiếp tục từ: không có

## Cần xử lý
- react-tester: một lần gọi, viết test đỏ của F12 (`TabFrame.test.tsx` mới, sửa `ErdTabs.test.tsx:261-274`) và F13 (thêm case vào `SortableTab.test.tsx`).
- react-frontend: sau đó, F12 rồi F13 trong một lần gọi.
- e2e-writer: VF-MGD-14, VF-MGD-15, sửa selector ERD dựa vào hàng tab. Sau đó verifier đủ 3 lớp, review vòng 3.
- orchestrator: planner đã tự `grep`/`ls`/đọc trong thư mục source, test và `verify/` (chỉ đọc, ngoài quyền của planner). Nơi gọi `TabStrip`, dòng test trong plan F12, F13 và nhận định `verify.spec.mts:1359` cần nút + nằm trong `tablist` của S3/SQL lấy từ đó, `investigator` chưa xác nhận. Quyết định có cho xác nhận trước bước 1 hay không.
- Người dùng: `CLAUDE.md` có thay đổi chưa commit về phiên bản Wails (theo log 070), cần đồng ý.

## Kết quả
- Thêm F12 (TAB-1), F13 (TAB-2), RG-F12-01, RG-F13-01, VF-MGD-15. Test cũ được sửa: chỉ `ErdTabs.test.tsx:261-274`.
- Một DOM chung theo S3/SQL: `role="tablist"` là cả dải, chứa nút +. Với ERD, nút + chuyển vào trong `tablist`; hình và thao tác không đổi.
- Đóng tab cuối: tab trước nó thẳng cạnh phải sau khi tab bị đóng thu xong (150 ms).
- Các mục đã xong (B1, F4–F6, F8, F9, F11, hàng test F4–F11) rút gọn để giữ trần 25 KB.
- Kích thước: `plan.md` 12286 B, `plan/mongo_documents.md` khoảng 25,5 KB (trần 25600 B). Chưa chạy build hay test nào.
