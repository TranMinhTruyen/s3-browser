# react-tester — SP-21/query_file_types — B6 — vòng 1 — 2026-12-10
- Trạng thái: XONG
- Phản hồi log: 003-react-frontend.md
## Cần xử lý
Lỗi cho react-frontend: không có. Cần hỏi: không có.
## Kết quả
- vitest `src/test/pages/sql` 50 file / 1513 test PASS; console sạch.
- Coverage (chạy cả thư mục sql): sqlTabStore.ts Branches 98.71%, Lines 100%; sqlFile.ts đạt ngưỡng (perFile không báo lỗi).
- F10: `fileGroupOf` (7 provider + null/undefined), `defaultFileName` 3 nhóm, `runSave` theo mongodb/redis/postgres/profile không còn/tab có file (mongodb), `openFilesDialog` gửi 4 nhãn.
- RG-F10-01 (Save tab có file không mở hộp thoại): test sẵn có PASS. RG-F10-02 (không mở trùng, tooManyTabs): sẵn có PASS. RG-F10-03 (openFiles tab `profileId: null`): sẵn có PASS.
- Test cũ sửa theo plan: sqlFile.test.ts (bỏ DEFAULT_FILE_NAME), sqlTabStore.file.test.ts (group/filterLabel, 4 nhãn), SqlWorkspaceFiles.test.tsx:150 (chữ toast mới).
## Tiến độ
- F10 test xong.
<!-- end -->
