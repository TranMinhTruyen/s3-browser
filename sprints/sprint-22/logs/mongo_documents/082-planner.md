# planner — SP-22/mongo_documents — UI-14, UI-15 — vòng 1 — 2026-12-24
- Trạng thái: CẦN ĐIỀU TRA (kèm poll Q35, Q36)
- Phản hồi log: không có (yêu cầu mới của người dùng)
- Tiếp tục từ: không có

## Cần xử lý
- orchestrator: hỏi người dùng Q35, Q36 và giao đo Đ1–Đ4 (hai việc độc lập, chạy song song được), rồi gọi lại planner kèm câu trả lời và báo cáo đo.
- Chưa sửa `plan.md`, `plan/mongo_documents.md`, `plan/history.md`: chưa có task F14, F15 để giao.

## Cần điều tra bổ sung
Chỉ đo, không sửa mã app (tiền lệ: log 049). Bản build production, Chromium; 5 lần đo sau 1 lần chạy nháp; script không commit. Đo cả S3, SQL (có nội dung trong editor và lưới kết quả), ERD (có sơ đồ), ở 3 và 20 tab. WebView2 không đo được thì ghi rõ.
- Đ1 (UI-15): số frame > 50 ms, > 16,7 ms và frame dài nhất, tách bốn đoạn: bắt đầu kéo, đang di chuyển, lúc tab bên cạnh nhường chỗ, lúc thả. Mỗi đoạn ghi phần script / style và layout / paint.
- Đ2 (UI-15): số lần render của `SortableTab`, `TabDragPreview`, `renderLabel`, `TabStrip`, nội dung `Tabs.Panel` cho mỗi `pointermove` và khi thả, với phiên bản dnd-kit đang cài.
- Đ3 (UI-15): đo lại Đ1 khi tắt từng thứ bằng CSS chèn lúc chạy: khối `@supports (animation-timeline: view())`, `clip-path` của khung cuộn, `:has()`, `transition` của tab. Khi thả: đo riêng phần các `Tabs.Panel` bị chuyển chỗ trong DOM (`TabStrip.tsx` vẽ panel theo thứ tự tab).
- Đ4 (UI-14): thử hai cách, ghi cách nào giữ đúng chân cong, đường nối đáy và mép dải khi cuộn:
  - (a) giữ `DragOverlay`, cho ảnh kéo hình của tab đang chọn; portal ở `body` nên thiếu các biến `--chrome-*` và không được dải cắt mép.
  - (b) bỏ `DragOverlay`, dịch chính tab thật trong dải; kiểm giới hạn trong dải, tự cuộn khi kéo tới mép, thứ tự chồng, `view-timeline` khi tab có `transform`.

## Cần hỏi người dùng
### Poll 1
1. Q35 — header: `Kéo tab`
   - Câu hỏi: Ở thanh tab S3, SQL và ERD, khi bạn kéo một tab chưa được chọn thì tab đó nên thế nào? (Hiện nay kéo không đổi tab đang chọn.)
   - Chọn luôn như Chrome (Recommended): vừa bắt đầu kéo thì tab được chọn và nội dung chuyển theo; tab kéo luôn liền mép dưới với đúng nội dung của nó. Tab chưa mở lần nào sẽ tải nội dung lúc đó.
   - Giữ tab đang chọn: nội dung không đổi; tab kéo vẫn vẽ liền mép dưới, nên trong lúc kéo có hai tab cùng trông như đang chọn.
   - Chỉ tab chọn liền mép: tab chưa chọn khi kéo giữ dạng xám như bình thường, chỉ trượt ngang; tab đang chọn khi kéo mới liền mép dưới.
2. Q36 — header: `Nhường chỗ`
   - Câu hỏi: Khi kéo tab ở thanh tab S3, SQL và ERD, tab bên cạnh nên nhường chỗ lúc nào? (Hiện nay phải phủ 90% tab bên cạnh, chốt từ sprint-09, nên phản hồi đến muộn.)
   - Khi phủ một nửa (Recommended): tab bên cạnh nhường sớm hơn, gần với Chrome.
   - Giữ 90%: như hiện nay, phải kéo gần hết bề ngang tab bên cạnh.

## Kết quả
- UI-14, nguyên nhân (đọc mã): `TabDragPreview.tsx` cố ý vẽ ảnh kéo thành miếng rời bo bốn góc, có viền, không có phần nối đáy và chân cong; vị trí dọc không lệch.
- UI-15, nguyên nhân: CHƯA XÁC ĐỊNH, chưa ai đo. Nghi vấn từ mã, chưa kiểm:
  - các tab render lại nhiều lần khi con trỏ di chuyển;
  - khi thả, `moveTab` làm `TabStrip` render lại và chuyển chỗ DOM của các panel;
  - chi phí vẽ của hiệu ứng CSS theo cuộn ở `chromeTab.module.css`;
  - ngưỡng `SWAP_COVER_RATIO = 0.9` gây cảm giác trễ, không phải tốn máy.
- Kéo không đổi tab đang chọn: `ErdApp.tabDrag.test.tsx:104-120` đang khoá hành vi này. Q35 chọn "Chọn luôn như Chrome" thì test đó phải vào "Test cũ được phép sửa".
- Q36 chọn "Khi phủ một nửa" thì `SortableTabRow.test.tsx:203-221` và `ErdApp.tabDrag.test.tsx:225-243` phải vào danh sách đó.
- UI-14 theo cách nào cũng đổi `TabDragPreview.test.tsx:34-43` (khoá hình miếng rời); cách (b) đổi thêm `SortableTab.test.tsx:109-120`, `ErdApp.tabDrag.test.tsx:190-212` và phần đếm bản sao nhãn ở `SortableTabRow.test.tsx`.
- UI-13 (log 081) đang làm, có thể sửa `chromeTab.module.css`: F14 phải chạy sau UI-13, và Đ3, Đ4 nên đo trên mã sau UI-13.
- Mã dự kiến khi lập plan: F14, F15, RG-F14-01, RG-F15-01, PERF-F15-01, VF-MGD-16, VF-MGD-17.
