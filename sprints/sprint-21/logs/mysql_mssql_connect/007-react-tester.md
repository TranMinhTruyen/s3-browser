# react-tester — SP-21/mysql_mssql_connect — F3, F4 — vòng 1 — 2026-12-04
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-21/logs/mysql_mssql_connect/006-react-frontend.md
## Cần xử lý
- Không có lỗi cho react-frontend.
- Cần hỏi (cho planner/người dùng), poll: đổi loại DB MySQL -> SQLite -> SQL Server giữ cổng 3306 (không về 1433) vì `DbProfileModal` không có cổng mặc định cho SQLite để so. (1) Chấp nhận (Recommended, hiếm gặp), (2) nhớ cổng mặc định của provider mạng gần nhất để so. Test hiện assert hành vi (1).
- Lệch plan đã ghi ở 006 (Select thay SegmentedControl) được test theo Select.
## Kết quả
- vitest: PASS (sql: 49 file, 1320 test; verify toàn bộ 4225 test), console sạch.
- Coverage (vitest, 8 file F3/F4): Lines 100% mọi file; Branches >= 98.68% (SqlTabDetail 99.02, dbTreeStore 98.76, dbObjectSource 98.68, 5 file còn lại 100). Đạt >= 95%.
- RG: RG-F3-01 (create test "shows the create title... PostgreSQL fields", port 5432, loại DB PostgreSQL) PASS; RG-F3-02 (edit PG lưu `secret: ''` + hint keepPassword) PASS; RG-F4-01 (dbTreeStore/DbProfiles test cũ cho SQLite/PG, chỉ thêm field `provider`) PASS; RG-F4-02 (SqlTabDetail "is not shown ... SQLite profile") PASS; RG-F4-03 (sqlFormat postgresql/sqlite/null) PASS.
- Test cũ sửa: `dbObjectSource.test.ts` (tham số thứ 4 `provider`), `SqlTabDetail.test.tsx`, `DbProfiles.test.tsx`, `dbTreeStore.test.ts` (thêm `provider` vào DbTree), `dbProfileStore.test.ts` (PROVIDER_LABEL_KEY 5 provider), `DbProfileModal.test.tsx` (radio -> Select, regex `/^Database(?! type)/`, chữ mô tả mới), `sqlFormat.test.ts` (mock `sql-formatter` thêm mysql/mariadb/transactsql). Không đổi ý nghĩa assert cũ.
- Test mới: dbProfileStore (loginDatabase 5 provider, isMultiDatabase), dbProfileSchema (PROVIDERS, DEFAULT_PORTS, validate/toFormValues/toDbProfileInput mysql...), DbProfileModal (mô tả DB theo provider, cổng mặc định/giữ cổng, lưu mysql, sửa sqlserver), dbObjectSource (flat, buildDatabaseNodes theo provider), dbTreeStore (mysql/mariadb flat, sqlserver có schema, mặc định information_schema/master, refresh), SqlTabDetail (dialect mysql/mariadb/mssql, combobox database), SqlEditor (QuotedIdentifier theo dialect), sqlFormat (dialect mới, format backtick/[]).
- s3b-check verify --only fe: tsc, oxlint, biome, knip, vitest, console, coverage PASS.
## Tiến độ
- Sửa 4 test cũ lỗi tsc; thêm case F3, F4; coverage và verify xong.
<!-- end -->
