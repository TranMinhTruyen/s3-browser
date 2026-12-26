# planner — SP-22/mongo_documents — B1, F11 — vòng 1 — 2026-12-24
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/064-react-tester.md, 065-react-tester.md, 066-react-frontend.md
- Tiếp tục từ: không có

## Cần xử lý
- go-backend (068): B1. react-tester (069): test đỏ F11, gồm hai file mới `SortableTabRow.test.tsx`, `tabConst.test.ts`. Hai việc này chạy song song.
- react-frontend: code F11, chỉ sau khi B1 xong (B1 sinh lại bindings).
- e2e-writer: VF-MGD-14. Sau đó verifier đủ 3 lớp, review vòng 3 trên phần đổi sau log 041.
- Người dùng: `CLAUDE.md` §3 còn ghi Wails `v3.1.0`; đổi thành `v3.2.0` cần đồng ý.

## Kết quả
- Thêm B1 (giữ dependency đã nâng), F11 (3 điểm UI-12), RG-B1-01, RG-F11-01, VF-MGD-14. Test cũ được sửa: chỉ `ErdApp.test.tsx:237-245`.
- Nền tab chọn: thanh công cụ ERD cũng chuyển sang nền body (trắng ở bản sáng) để tab vẫn liền khối.
- Tooltip khi kéo: lớp chắn ở `SortableTabRow`, nên có hiệu lực cả ở tab S3/SQL.
- Release notes Wails v3.2.0 đọc ở GitHub qua bản tóm tắt của công cụ (trang changelog của v3.wails.io trả 403). Các mục cần đối chiếu với code nằm ở B1 bước 3; chưa ai kiểm trên code.
- F7, F8, F10 (đã xong) rút gọn còn kết quả đã chốt để giữ trần 25 KB.
- Kích thước: `plan.md` 12284 B, `plan/mongo_documents.md` 24933 B. Chưa chạy build hay test nào.
