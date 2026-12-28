# planner — SP-22/mongo_documents — F14, F15 — vòng 4 — 2026-12-24
- Trạng thái: SẴN SÀNG
- Phản hồi log: 087-react-tester.md
- Tiếp tục từ: 086-planner.md

## Cần xử lý
- react-tester: sửa đúng các dòng ở `plan/mongo_documents.md` §Test cũ được phép sửa, bảng "Còn phải sửa" (`S3TabPage.test.tsx`, `SqlTabPage.test.tsx`, `TabStrip.test.tsx`); thêm vào `SortableTabRow.test.tsx` case kéo id không có trong `getTabIds()` → `onChangeTab` 0 lần.
- react-frontend: sau đó làm F14 rồi F15 trong một lần gọi. Bước đã đổi: F14 bước 3 và 5, F15 bước 1.

## Kết quả
- RT-087-01: đồng ý cả 7 dòng, đều là hệ quả trực tiếp của Q35, Q37–Q39.
- Thêm một dòng tester chưa nêu: `S3TabPage.test.tsx:224`, vì F14 bước 5 bọc `DragOverlay` trong `[data-tab-drag-picture]`.
- Sửa plan để các test cũ còn lại không phải sửa:
  - F14 bước 3: chỉ chọn tab có trong `getTabIds()`. `S3TabPage.test.tsx:327,344,357` và `SqlTabPage.test.tsx:262,273` bắt đầu kéo bằng id lạ; chọn id đó thì `TabStrip.tsx:48` render lặp vô hạn. Tab đang đóng mà còn trên màn hình cũng được chặn theo (suy từ code).
  - F14 bước 5: `onDragCancel` đọc tab đang kéo từ `draggingIdRef`, vì test cũ gọi `onDragCancel()` không tham số.
- RT-087-02: tỉ lệ phủ bằng nhau → nhận chỗ khác `current`; đã ghi vào F15 bước 1.
- RT-087-03: PERF-F15-01 ghi lại là 19 tab kia và ảnh kéo render thêm 0 lần. Tab đang kéo (ẩn) do dnd-kit render lại; test của tester đã đúng, không sửa.
- Hành vi người dùng thấy, phạm vi, phụ thuộc: không đổi, nên không hỏi người dùng.
- Chưa kiểm: chưa chạy test nào; kết luận test cũ còn xanh là từ đọc code. Test khác đỏ → "Báo cho planner".
- File đã sửa: `plan/mongo_documents.md` (25569 byte, trần 25600), `plan/history.md`. `plan.md` không đổi.
