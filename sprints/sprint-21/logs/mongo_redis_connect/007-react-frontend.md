# react-frontend — SP-21/mongo_redis_connect — F5, F6, F7 — vòng 1 — 2026-12-08
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
không có (không có vướng mắc với planner)
## Kết quả
- File sửa (trong `frontend/src/`): `pages/sql/stores/dbProfileStore.ts`, `pages/sql/modals/dbProfile/dbProfileSchema.ts`, `pages/sql/modals/dbProfile/DbProfileModal.tsx`, `pages/sql/utils/dbObjectSource.ts`, `pages/sql/stores/dbTreeStore.ts`, `pages/sql/navbar/DbTreeRow.tsx`, `pages/sql/components/tableStructure/TableStructureDetail.tsx`, `pages/sql/components/tableStructure/TableDataView.tsx`, `pages/sql/components/SqlTabDetail.tsx`, `pages/sql/components/sqlResult/SqlResultPanel.tsx`; locale 7 ngôn ngữ `pages/sql/sqlNavbar.json` (`dbType.mongodb/redis`, `tree.collections`) và `pages/sql/modals/dbProfileModal.json` (`form.label.usernameOptional`, `form.description.databaseMongo/databaseRedis`, `form.dbType.mongodb/redis`).
- File tạo: `components/display/jsonList/JsonDocumentList.tsx`, `JsonDocumentList.module.css`.
- Nhánh logic mới cho react-tester:
  - `dbProfileSchema`: username chỉ bắt buộc với postgres/mysql/mariadb/sqlserver; Redis `database` khác rỗng phải `^\d+$` và <= 65535, sai -> `V000003:0,65535` ở `database`; `PROVIDERS` 7 phần tử, `DEFAULT_PORTS` thêm mongodb 27017, redis 6379; `toFormValues` cổng mặc định mongodb/redis.
  - `DbProfileModal`: nhãn username `usernameOptional` (không dấu *) cho mongodb/redis; mô tả database theo provider.
  - `dbObjectSource`: `databaseLabel`; `buildTreeNodes(..., flat, provider)` mongodb -> nhóm `collections` + `views`, flat; `buildDatabaseNodes` redis -> node lá `{leaf, label: dbN, state: ready}` không con.
  - `dbTreeStore.loadTree` redis: gán `databases = names`, status ready/error, không `openDatabase`; `openDatabase` redis trả true không gọi IPC.
  - `DbTreeRow`: `meta.label ?? meta.name`; node lá không có `data-profile-key`/`data-database`.
  - `TableStructureDetail`: mongodb chỉ tab+panel `data`, không panel source/grid, không `loadTableInfo`.
  - `SqlTabDetail`: `PROVIDER_DIALECT` mongodb/redis `null`; option database dùng `databaseLabel`; Ctrl+Q không làm gì với mongodb/redis; truyền `provider` cho `SqlResultPanel`.
  - `SqlResultPanel`: prop `provider?` (tuỳ chọn để test cũ không đổi); mongodb -> `JsonDocumentList`, ẩn Fit columns.
  - `TableDataView`: mongodb -> `JsonDocumentList`, ẩn Add/Delete/Commit/Rollback/Fit columns/Changed rows.
  - `JsonDocumentList`: virtualize động, format JSON 2 khoảng trắng (parse lỗi -> chuỗi gốc, ô null -> `nullText`), `onEndReached` một lần mỗi `rows.length` khi hàng cuối >= rows.length-20 và `hasMore && !loading`.
- Test cũ cần cập nhật theo plan (react-tester): `dbProfileStore.test.ts` "maps the provider to its i18n key" (thêm mongodb/redis); `dbProfileSchema.test.ts` "lists the providers in display order" (7 provider, thêm mongodb, redis) và "gives each network provider its default port" (thêm mongodb 27017, redis 6379). Chạy `vitest src/test/pages/sql src/test/components`: chỉ 3 case này fail, còn lại pass.
- s3b-check verify --only fe --skip-tests: i18n PASS, console PASS, tsc PASS, oxlint PASS, biome PASS, knip PASS; FAIL duy nhất "File FE đổi có test" (thiếu test `JsonDocumentList`, việc của react-tester).
- Cỡ giao diện: chưa xem tay; code dùng rem, `estimateSize` làm tròn nhân `useUiScale` + `useRemeasureOnScale`, `measureElement` đo chiều cao thật.
- `graphify update .` đã chạy.
## Tiến độ
- F5 xong: store, schema, modal, i18n 7 ngôn ngữ.
- F6 xong: dbObjectSource, dbTreeStore, DbTreeRow, TableStructureDetail, SqlTabDetail.
- F7 xong: JsonDocumentList (+css), SqlResultPanel, TableDataView; biome check --write; verify fe PASS trừ test thiếu.
<!-- end -->
