# planner — SP-22/mongo_documents — F14 (RF-090-01) — vòng 5 — 2026-12-24
- Trạng thái: SẴN SÀNG
- Phản hồi log: 090-react-frontend.md
- Tiếp tục từ: 088-planner.md

## Cần xử lý
- react-tester (RF-090-01): sửa `frontend/src/test/components/tabs/TabFrame.test.tsx:291,316-317` đúng theo `plan/mongo_documents.md` §Test cũ được phép sửa, bảng "Còn phải sửa".
- react-tester (RF-090-02): sửa lỗi oxlint ở `frontend/src/test/components/tabs/SortableTabRow.test.tsx:34`. PERF-F15-01 vẫn phải đếm đúng số lần ảnh kéo render.
- react-frontend: không giao lại; code F14, F15 giữ nguyên.

## Kết quả
- RF-090-01: chọn phương án 1 của log 090. Nguyên nhân: plan thiếu; F14 bước 2 cho `TabDragPreview.tsx` dùng `STRIP_STYLE` nhưng không ghi test F12 bị ảnh hưởng.
- Vì sao: test F12 canh việc khung thanh tab bị dựng ở nơi thứ hai. Ảnh kéo chỉ lấy chung hai biến `--chrome-join`, `--chrome-spill-start`, không dựng khung. `SortableTabRow`, `chrome.strip`, `chrome.root` vẫn chỉ được dùng ở `TabFrame.tsx`.
- Bỏ phương án 2 (chép giá trị hai nơi, dễ lệch) và 3 (thêm hằng và mở thêm file chỉ để né test).
- Hành vi người dùng thấy, phạm vi, phụ thuộc: không đổi, nên không hỏi người dùng.
- Chưa kiểm: chưa chạy test nào.
- File đã sửa: `plan/mongo_documents.md` (F12, Thứ tự chạy, Test cũ được phép sửa), `plan/history.md`. `plan.md` không đổi.
