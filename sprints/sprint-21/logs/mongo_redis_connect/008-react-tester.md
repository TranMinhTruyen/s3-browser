# react-tester — SP-21/mongo_redis_connect — F5, F6, F7 — vòng 1 — 2026-12-08
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-21/logs/mongo_redis_connect/007-react-frontend.md
## Cần xử lý
- Lỗi cho react-frontend: không có.
- Cần refactor để test được: không có.
- Cần hỏi người dùng: không có.
- Ghi chú: `PROVIDERS` trong `dbProfileSchema` cho `DEFAULT_PORTS` kiểu `Exclude<Provider,'sqlite'>` đã gồm mongodb/redis nên tsc đạt.
## Kết quả
- Chế độ: Sprint (F5, F6, F7). vitest PASS (197 file, 4322 test). Console SẠCH.
- s3b-check verify --only fe (11 file include): ĐẠT (i18n, file đổi có test, tsc, oxlint, biome, knip, vitest, console, coverage đều PASS).

### Coverage (v8, từng file)
| File | Branches (C1) | Lines | Đạt >= 95% |
|---|---|---|---|
| components/display/jsonList/JsonDocumentList.tsx | 100 | 100 | có |
| pages/sql/components/sqlResult/SqlResultPanel.tsx | 97.77 | 100 | có |
| pages/sql/components/tableStructure/TableDataView.tsx | 100 | 100 | có |
| pages/sql/components/tableStructure/TableStructureDetail.tsx | 100 | 100 | có |
| pages/sql/components/SqlTabDetail.tsx | 99.07 | 100 | có |
| pages/sql/navbar/DbTreeRow.tsx | 100 | 100 | có |
| pages/sql/utils/dbObjectSource.ts | 98.85 | 100 | có |
| pages/sql/stores/dbTreeStore.ts | 98.9 | 100 | có |
| pages/sql/stores/dbProfileStore.ts | 100 | 100 | có |
| pages/sql/modals/dbProfile/dbProfileSchema.ts | 100 | 100 | có |
| pages/sql/modals/dbProfile/DbProfileModal.tsx | 100 | 100 | có |

### Kịch bản hồi quy của plan
| Mã RG | File test / tên test | Kết quả |
|---|---|---|
| RG-F5-01 | DbProfileModal.test.tsx: toàn bộ case PG/MySQL/MariaDB/SQL Server/SQLite cũ (cổng, mô tả database, username bắt buộc có dấu *, "keeps the username required...") | PASS |
| RG-F6-01 | dbTreeStore.test.ts (PostgreSQL tree, MySQL/MariaDB/SQL Server trees, SQLite openProfile), dbObjectSource.test.ts (buildTreeNodes 4 nhóm, buildDatabaseNodes), DbTreeRow.test.tsx | PASS |
| RG-F6-02 | TableStructureDetail.test.tsx: các case tab Column/Index/Constraint/FK/Source gọi loadTableInfo + "keeps the six tabs of a SQL table" | PASS |
| RG-F6-03 | SqlTabDetail.test.tsx: "format (Ctrl+Q)" cũ + "still formats with Ctrl+Q for a PostgreSQL profile" | PASS |
| RG-F7-01 | SqlResultPanel.test.tsx: "keeps the grid with Fit columns for postgres / no provider" + toàn bộ case cũ không đổi | PASS |
| RG-F7-02 | TableDataView.test.tsx: "keeps the grid and every edit control for sqlite/postgres" (Refresh, Add row, Delete, Commit khoá, Rollback, Fit columns, Changed rows) | PASS |

### File test sửa / tạo (frontend/src/test/)
- Tạo: components/display/jsonList/JsonDocumentList.test.tsx (16 test).
- Cập nhật 3 test cũ theo plan: pages/sql/stores/dbProfileStore.test.ts "maps the provider to its i18n key"; pages/sql/modals/dbProfile/dbProfileSchema.test.ts "lists the providers in display order", "gives each network provider its default port". Assert test cũ khác không đổi.
- Thêm case: dbProfileSchema.test.ts, DbProfileModal.test.tsx, dbObjectSource.test.ts, dbTreeStore.test.ts, DbTreeRow.test.tsx, TableStructureDetail.test.tsx, TableDataView.test.tsx, SqlResultPanel.test.tsx (cả Fetch all), SqlTabDetail.test.tsx.
- Test hiện có SqlResultPanel không truyền `provider` nên không cần sửa.

### Không test được
- Không có. Lưu ý: JsonDocumentList test dùng virtualizer giả (jsdom không có layout) nên chiều cao thật, cuộn 15 dòng, 3 cỡ UI chưa kiểm bằng unit test (thuộc verify Playwright/QA).
## Tiến độ
- Xong: cập nhật 3 test cũ theo plan (dbProfileStore, dbProfileSchema); JsonDocumentList.test.tsx (16 test, 100%); SqlResultPanel.test.tsx (+ Mongo, Fetch all, 26 test, 100%); TableDataView.test.tsx (+ profile provider, 100%).
- Xong: TableStructureDetail.test.tsx (+ Mongo), dbObjectSource.test.ts (+ databaseLabel, Redis lá, Mongo nhóm), dbTreeStore.test.ts (+ Mongo, Redis), dbProfileSchema.test.ts (+ username tuỳ chọn, database Redis, cổng), DbProfileModal.test.tsx (+ nhãn/mô tả/cổng/lưu), SqlTabDetail.test.tsx (+ Mongo/Redis), DbTreeRow.test.tsx (+ leaf Redis). Còn: chạy format, s3b-check verify.
<!-- end -->
