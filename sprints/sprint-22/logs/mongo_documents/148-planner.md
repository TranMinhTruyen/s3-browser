# planner — SP-22/mongo_documents — R16/F17,F18 — vòng 1 — 2026-12-26
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/147-react-tester.md
- Tiếp tục từ: không có

## Cần xử lý
- orchestrator: giao react-frontend làm F17, F18 theo log 147. Plan không đổi hợp đồng, bước hay mã nào.

## Kết quả
- Đối chiếu theo mô tả trong log 147 với plan; không đọc code hay diff của file test.
- Đúng hệ quả của plan, đã thêm vào "Test cũ được phép sửa theo plan" của `plan/sql_cancel_app.md`:
  - `useSqlRunner.test.tsx`: tham số `requestId`, `streamCursorRows` thêm tham số (F17 b2, b6, b7); các test huỷ, chạy lại, rời tab, `detach`, `loadMore`, tắt Fetch All được thay (F17 b2, b4, b6, b8, b9).
  - `SqlTabDetail.test.tsx`: `requestId` (F17 b2, b6); test nút Huỷ được thay (F17 b4, b10).
  - `TableDataView.test.tsx`: tham số commit, unmount huỷ commit (F18 b1, b2).
  - `SqlTabDetail.toolbar.test.tsx`, `SqlTabDetail.file.test.tsx`: chỉ thêm `CancelDbRequest` vào mock binding (F17 b1). Log 147 ghi hai file này ở mục "File test sửa / tạo mới".
- Mục không đúng với plan: không có.
- `SqlResultPanel.test.tsx:109`: tester không cần đổi; giữ trong danh sách (được phép sửa, không bắt buộc).
- Không chạy test, build hay verify.
