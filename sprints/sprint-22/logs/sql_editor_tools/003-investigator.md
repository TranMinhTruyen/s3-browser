# 003 investigator — sql_editor_tools (chế độ bổ sung #9) — 2026-12-22

- Trạng thái: XONG. Không sửa code, không chạy test.
- Chi tiết: `sprints/sprint-22/investigation/bs-9.md`.

## Báo cho planner
1. Xác nhận lý do của react-tester: `frontend/src/test/pages/sql/utils/editorCompletions.test.ts:228-231` mâu thuẫn F2 bước 2; dòng 114 của plan sai. Cần đưa file này vào danh sách test được phép sửa (hoặc bỏ F2 bước 2 — planner/người dùng quyết).
2. Mới: `frontend/e2e/sql.spec.ts:89-119` (2 case) sẽ FAIL sau F1 vì chạy truy vấn mà không kết nối. Plan chưa liệt kê; cần giao người sửa (thêm bước kết nối, xem dòng 75/124 của spec).
3. `SqlTabDetail.test.tsx`: các đổi của tester đúng F1; nên nới câu ở dòng 115 của plan thành "case dựa vào Run/ô database khi chưa kết nối".
4. Ngoài 1 và 2, không thấy test cũ nào khác sẽ FAIL (bảng ở bs-9 mục 3; kết luận từ đọc code, chưa chạy).
