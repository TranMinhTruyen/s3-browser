# react-frontend — SP-20/sql_file_io — F10-F15 — vòng 1 — 2026-12-02
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
Báo cho planner: không có vướng mắc. Test cũ cần cập nhật: `frontend/src/test/pages/sql/components/SqlTabActionBar.test.tsx` (thiếu 6 prop mới, tsc lỗi TS2322); test đóng tab nháp có nội dung (D26/Rủi ro 56).
## Kết quả
- File: locales 7 ngôn ngữ (sqlTab, confirmModal, ipcMessage); tạo SqlFileChoiceModal.tsx, utils/sqlFile.ts, SqlTabLabel.module.css, MainLayout.module.css; sửa sqlTabStore.ts, SqlTabActionBar.tsx, SqlTabDetail.tsx, SqlTabLabel.tsx, MainLayout.tsx, SqlWorkspace.tsx, e2e/server.mjs.
- biome, oxlint sạch; tsc chỉ lỗi ở test cũ nêu trên; vite build OK; knip sạch ở file đã đổi (SqlFileChoice bỏ export vì knip). Cỡ giao diện: chưa xem tay.
## Tiến độ
- F10 xong: sqlTab.json, confirmModal.json, ipcMessage.json x7 ngôn ngữ (chỉ thêm key).
- F12 xong: SqlFileChoiceModal.tsx tạo.
- F11 xong: utils/sqlFile.ts tạo, sqlTabStore.ts sửa; tsc PASS.
- F13, F14, F15 xong; biome/oxlint/tsc/vite build đã chạy.
<!-- end -->
