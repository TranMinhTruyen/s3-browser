# react-frontend — SP-21/mysql_mssql_connect — F3, F4 — vòng 1 — 2026-12-04
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-21/logs/mysql_mssql_connect/004-go-backend.md
## Cần xử lý
không có
## Kết quả
- F3, F4 xong. File sửa: `frontend/src/pages/sql/stores/dbProfileStore.ts`, `modals/dbProfile/dbProfileSchema.ts`, `modals/dbProfile/DbProfileModal.tsx`, `utils/dbObjectSource.ts`, `stores/dbTreeStore.ts`, `components/SqlTabDetail.tsx`, `components/sqlEditor/SqlEditor.tsx`, `utils/sqlFormat.ts`; locales 7 ngôn ngữ `pages/sql/sqlNavbar.json`, `pages/sql/modals/dbProfileModal.json`. Không tạo file mới.
- Function/action đã sửa: `loginDatabase`, `isMultiDatabase` (mới), `DEFAULT_DATABASE` (mới), `DEFAULT_PORTS`/`PROVIDERS` (mới), `createDbProfileSchema`, `toFormValues`, `getDefaultDbProfileForm`, `DbProfileModal` (watch provider đổi cổng, SelectInput loại DB), `buildTreeNodes(flat)`, `buildDatabaseNodes(provider)`, `loadingTree`/`rebuild`/`loadTree` (DbTree.provider), `PROVIDER_DIALECT`, `loginDb`, `DIALECTS`, `dbTypeToDialect`, `formatEditorSql`.
- Lệch plan: (1) loại DB đổi từ `SegmentedControl` sang `SelectInput` (5 lựa chọn tràn ngang ở cỡ small; plan mục UI 3 cỡ nói "Select"). (2) `FLAT_PROVIDERS` không export vì knip báo thừa export; test phủ qua `buildTreeNodes(..., true)`/`buildDatabaseNodes`.
- Test cũ cần cập nhật theo plan (react-tester, đang lỗi tsc): `test/pages/sql/utils/dbObjectSource.test.ts` (buildDatabaseNodes thêm tham số `provider` thứ 4), `test/pages/sql/components/SqlTabDetail.test.tsx`, `test/pages/sql/navbar/DbProfiles.test.tsx` (DbTree thêm field `provider`), `DbProfileModal.test.tsx` (ô loại DB giờ là Select, không còn SegmentedControl).
- s3b-check verify --only fe --skip-tests: i18n PASS, oxlint PASS, biome PASS, knip PASS, tsc FAIL chỉ ở file `src/test/**` (do đổi chữ ký ở trên), không lỗi ở code production.
- Cỡ giao diện: chưa xem tay.
## Tiến độ
- F3 xong, F4 xong; biome check --write, verify fe đã chạy.
<!-- end -->
