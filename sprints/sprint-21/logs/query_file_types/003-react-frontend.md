# react-frontend — SP-21/query_file_types — B5 — vòng 1 — 2026-12-10
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
Báo cho planner: không có. Test cũ cần react-tester sửa: xem Kết quả.
## Kết quả
### File sửa
frontend/src/pages/sql/utils/sqlFile.ts, frontend/src/pages/sql/stores/sqlTabStore.ts, frontend/src/pages/sql/SqlWorkspace.tsx (comment), frontend/src/locales/{en,vi,ja,zh-CN,zh-TW,ru,de}/pages/sql/sqlTab.json.
### Hàm đã sửa
sqlFile.ts: mới `FileGroup`, `fileGroupOf`, `defaultFileName`; bỏ `DEFAULT_FILE_NAME`. sqlTabStore.ts: `runSave` (gửi group/filterLabel/fileName), `openFilesDialog` (gửi 4 nhãn).
### Test cũ cần cập nhật theo plan
- test/pages/sql/utils/sqlFile.test.ts: import `DEFAULT_FILE_NAME` (tsc FAIL duy nhất) -> `defaultFileName('sql')`.
- sqlTabStore.file.test.ts (chooseSave thêm group/filterLabel, chooseFiles nhận 4 nhãn), SqlWorkspaceFiles.test.tsx:150 (chữ toast mới).
### s3b-check verify --only fe --skip-tests
i18n, oxlint, biome, knip, console PASS; tsc FAIL chỉ do sqlFile.test.ts ở trên.
### Cỡ giao diện
Không thêm UI; chưa xem tay.
## Tiến độ
- F10 xong.
<!-- end -->
