# e2e-writer — SP-21/sql_editor_hints — VF-SEH-01..10 — vòng 1 — 2026-12-14
- Trạng thái: XONG
- Phản hồi log: không có (viết mới)
## Cần xử lý
- Code lệch plan: không phát hiện (chưa chạy app, chỉ đối chiếu selector).
- Báo cho planner:
  - Plan chưa nói cách chấp nhận gợi ý bằng bàn phím cho case 04/09/10 (Enter chỉ xuống dòng, Tab chấp nhận mục đang chọn); spec bấm chuột vào dòng gợi ý thay vì Tab để chọn đúng mục.
  - "Không toast" ở VF-SEH-05/06 hiểu là không có toast lỗi (`[data-sonner-toast][data-type="error"]`); close database có thể có toast thông tin.
- Cần hỏi người dùng: không có.
## Kết quả
- File: `sprints/sprint-21/verify/sql_editor_hints/scenario.md`, `verify.spec.mts` (biome, oxlint: sạch; biome chỉ in thông báo lệch schema 2.6.6/2.6.11 của `biome.json`, không phải lỗi).
- Case: auto-ui 10, manual 0. Docker profile: `db` (postgres, mysql, mongo, redis), `mssql` (VF-SEH-03); VF-SEH-02 không cần Docker.
- Giả định chưa kiểm trên app (verifier xem khi chạy): kiểu cột MySQL (`int`, `decimal`) khớp regex không phân biệt hoa thường; ô chọn database của tab Redis liệt kê `db0..db15` (như VF-MRC-09); sau Refresh profile database `e2e_seh` vẫn mở để editor nạp lại hint; VF-SEH-02 không kiểm dòng kết quả của câu DDL mà chờ popup.
- Hồ sơ `VF SEH *` không có case dọn nên còn lại trong dữ liệu app server mode giữa các lần chạy (tạo lại nếu thiếu).
## Tiến độ
- 2026-12-14: đọc plan, selector từ `SqlEditor.tsx`, `SqlTabDetail.tsx`, `DbProfiles.tsx`, `DbTreeRow.tsx`; viết scenario và spec; biome, oxlint sạch.
<!-- end -->
