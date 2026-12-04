# Plan sprint-21

- Trạng thái: SẴN SÀNG
- Cập nhật: 2026-12-03

## 0. Tóm tắt yêu cầu
- R1: Nối Go/FE cho 5 DB mạng còn lại (MySQL, MariaDB, SQL Server, MongoDB, Redis; PostgreSQL đã nối ở sprint-20): config theo provider + TLS 6 chế độ + `caFile`, `ConnectDb`, cây mọi database kiểu Navicat (Redis db số), kết quả MongoDB một cột JSON / Redis RESP3, Fetch all/Refresh/Loaded rows, đo `elapsedMs` trang 10.000 dòng với DB local.
- R2: Bật nút Commit tab Data: Rust sinh INSERT/UPDATE/DELETE theo dialect từ `ChangeSet`, một transaction, rollback khi lỗi, nạp lại sau khi xong, từ chối khi read-only.
- R3: Known issues low của sprint-19: P1, B3, B4 (R1), B2 + `closeAll` (#46), T3/T4/C2/P5 (R3), Q6/Q8 (R2), làm tròn `estimateSize` 6 list S3 cũ.
- R4: Tài liệu chế độ SQL (README, user guide + PDF, ARCHITECTURE) 7 ngôn ngữ, ảnh `shots.mjs`.
- R5: Open/Save/Save as/kéo thả file query cho 7 DB (`.sql`; `.js`, `.mongodb`; `.redis`, `.txt`), bộ lọc hộp thoại theo nhóm, tên mặc định theo provider, giữ mọi hành vi file của sprint-20.
- R6: Tab ERD theo schema (5 DB SQL) bằng `@xyflow/react` 13 + `elkjs` trong Web Worker, dữ liệu một lần gọi Rust.
- R7: Hint editor theo DB: dialect đúng loại, schema/bảng/view/cột kèm kiểu (một lệnh Rust dùng chung R6, cache FE), MongoDB collection + lệnh, Redis tên lệnh.

## 1. Hiện trạng và phân tích tác động
### 1.1 Hiện trạng đã kiểm trong code
(lấy từ `investigation.md`; nhãn "chưa xác minh" giữ nguyên)

- R1:
  - FE chỉ biết 2 provider: [dbProfileStore.ts:13-19](frontend/src/pages/sql/stores/dbProfileStore.ts) `type Provider = 'sqlite' | 'postgres'`, `loginDatabase` mặc định `'postgres'` (60); [dbProfileSchema.ts:41](frontend/src/pages/sql/modals/dbProfile/dbProfileSchema.ts) `z.enum(['postgres','sqlite'])`, `toDbProfileInput` 2 nhánh (110-123); [DbProfileModal.tsx:72-76,162](frontend/src/pages/sql/modals/dbProfile/DbProfileModal.tsx). `caFile` đã có nút chọn file native ([DbProfileModal.tsx:101-104,219-238](frontend/src/pages/sql/modals/dbProfile/DbProfileModal.tsx), `ChooseAuthFile('ca')`, điều tra bổ sung #1 mục 1) — dùng chung cho mọi DB mạng, không cần task.
  - Cây: [dbTreeStore.ts:122-183](frontend/src/pages/sql/stores/dbTreeStore.ts) `loadTree` coi mọi provider khác `sqlite` là PostgreSQL; [dbObjectSource.ts:22,93-142](frontend/src/pages/sql/utils/dbObjectSource.ts) `NodeKind` không có collection/db số; [SqlTabDetail.tsx:21,54-58](frontend/src/pages/sql/components/SqlTabDetail.tsx) `PROVIDER_DIALECT` 2 provider, `loginDb` chỉ PG.
  - Go: [submodule_profile_mng.go:18-31,82-108](internal/modules/db/submodule_profile_mng.go) `validateConfig` chỉ 2 provider; [submodule_conn_mng.go:124-151](internal/modules/db/submodule_conn_mng.go) `profileParams` trả `errUnsupported` cho provider khác; 7 chỗ `== providerPostgres` (`connect` 231, `dbName` 352, `tabConnOf` 385, `dbConnOf` 441, `listDatabases` 526, `openDatabase` 551, `closeDatabase` 623); `open` bọc DBE016 cho mọi driver khác sqlite (174).
  - Rust: [drivers/mod.rs:76-85](rust/src/drivers/mod.rs) `supported_by` chỉ cho `sqlite|postgres` với `SchemaTree/TableInfo/TableRows`, `postgres` với `ListDatabases`; actor mysql/sqlserver/mongodb/redis trả `unsupported()` ([mysql/actor.rs:317-332](rust/src/drivers/mysql/actor.rs), [sqlserver/actor.rs:432-448](rust/src/drivers/sqlserver/actor.rs), [mongodb/actor.rs:297-312](rust/src/drivers/mongodb/actor.rs), [redis/actor.rs:237-252](rust/src/drivers/redis/actor.rs)); mẫu PG [postgres/schema.rs:38-260](rust/src/drivers/postgres/schema.rs) (4 truy vấn gom theo schema, không N+1). MongoDB chạy lệnh dạng JSON `runCommand` ([mongodb/command.rs:1-13](rust/src/drivers/mongodb/command.rs), đã đọc), không phải cú pháp mongosh.
  - Kết quả MongoDB/Redis đã quy đổi ở Rust ([mongodb/ejson.rs](rust/src/drivers/mongodb/ejson.rs), [redis/value.rs](rust/src/drivers/redis/value.rs)); FE hiển thị mọi ô là chuỗi trong `DataGrid`, `FieldInput` type `json` có sẵn ([FieldInput.tsx:38,88](frontend/src/components/inputs/FieldInput.tsx)).
  - Test DB thật: `test-env/docker-compose.yml` (không có `docker-compose-db.yml` như requirement ghi), cổng 10030–10036 ([db.env:11-18](test-env/db/db.env)).
- R2: Commit khoá ở [TableDataView.tsx:123-126](frontend/src/pages/sql/components/tableStructure/TableDataView.tsx); `ChangeSet`/`getChangeSet` có ở [useTableEdits.ts:17-21,119-130](frontend/src/pages/sql/hooks/useTableEdits.ts) nhưng chưa ai dùng; không có method ghi ở Rust `route` ([dispatch.rs:31-63](rust/src/dispatch.rs)). Read-only chỉ SQLite ([db_profile_input.go:7](models/db/db_profile_input.go), [protocol/mod.rs:73-75](rust/src/protocol/mod.rs)). Ô luôn là chuỗi (`Rows [][]*string`, [query_output.go:30](models/db/query_output.go)).
- R3: P1 [DbProfiles.tsx:220-224](frontend/src/pages/sql/navbar/DbProfiles.tsx) (`flattenTreeData` tạo `flat` mới mỗi lần, `DbTreeRow` memo vô hiệu); B3 [sqlite/actor.rs:119-126](rust/src/drivers/sqlite/actor.rs) + `hold` ở `drivers/common.rs` (chưa đọc); B4 [DbProfiles.tsx:199-201](frontend/src/pages/sql/navbar/DbProfiles.tsx) + [dbTreeStore.ts:203-221](frontend/src/pages/sql/stores/dbTreeStore.ts) `needsLoad` khi `status === 'error'`; B2 [submodule_conn_mng.go:390-416](internal/modules/db/submodule_conn_mng.go); `closeAll` [submodule_conn_mng.go:303-318](internal/modules/db/submodule_conn_mng.go) không đánh dấu `opening`/`dbOpening`; Q6 [submodule_profile_mng.go:126-144](internal/modules/db/submodule_profile_mng.go); Q8 [sqlite/split.rs:40-71](rust/src/drivers/sqlite/split.rs) cắt theo byte; `estimateSize` không làm tròn ở `ConnectionProfiles.tsx:217`, `BucketListView.tsx:237`, `ObjectListView.tsx:236`, `DataGrid.tsx:98,109`, `UploadFileList.tsx:178`, `HistoryModal.tsx:153`. T3/T4/C2/P5: **không còn định nghĩa trong repo** (`sprints/sprint-19/report.md:84` chỉ ghi nhãn, C2 là lỗi quy trình commit `dc5d07e`).
- R4: README/ARCHITECTURE/user guide 7 ngôn ngữ chưa có phần SQL (README.md:24 còn ghi "in development"); `shots.mjs` chưa có kịch bản chế độ SQL.
- R5: Go lọc `.sql` ở [submodule_sql_file_mng.go:53,77,90-92,187](internal/modules/db/submodule_sql_file_mng.go); `ChooseSqlFiles()` không tham số, `ChooseSqlSavePathInput{FileName}` ([sql_file_input.go:3-6](models/db/sql_file_input.go)); FE `DEFAULT_FILE_NAME = 'query.sql'` ([sqlFile.ts:14](frontend/src/pages/sql/utils/sqlFile.ts)), toast `toast.skippedFiles` ghi ".sql" ([sqlTab.json:42](frontend/src/locales/en/pages/sql/sqlTab.json)); `s3b_file.dll` không ràng buộc đuôi.
- R6: chưa có mã ERD; `@xyflow/react` 13.0.3 đã cài, chưa ai import; `elkjs` chưa có; không có lệnh Rust lấy cột + PK + FK cả schema; node `schema` của cây không có `data-*` cho menu ([DbTreeRow.tsx:87-88](frontend/src/pages/sql/navbar/DbTreeRow.tsx)). API `@xyflow/react` 13 và `elkjs` worker trên Vite 8/WebView2: chưa xác minh.
- R7: [SqlEditor.tsx:11,28-30,97-103](frontend/src/pages/sql/components/sqlEditor/SqlEditor.tsx) chỉ `postgresql|sqlite`; `@codemirror/lang-sql` 6.10.0 có `MSSQL`, `MySQL`, `MariaSQL`; [SqlTabDetail.tsx:23-24,60-67](frontend/src/pages/sql/components/SqlTabDetail.tsx) `toNamespace` cột luôn `[]`, tên bảng không có schema. `SQLNamespace` nhận `Completion` có `detail` (kiểu cột) và `SQLConfig.defaultSchema` (lang-sql index.d.ts:125-162, điều tra bổ sung #1 mục 7). `@codemirror/lang-javascript`, `lang-json`, `elkjs` chưa cài.
- Hiện trạng bổ sung (điều tra bổ sung #1): `hold` ([common.rs:321-384](rust/src/drivers/common.rs)) nhả cursor khi có lệnh khác tới connection; MongoDB `authSource` cố định `admin`, `database` rỗng → `admin` ([mongodb/mod.rs:91-120](rust/src/drivers/mongodb/mod.rs)); Redis `database` phải là số ≥ 0 ([redis/mod.rs:69-104](rust/src/drivers/redis/mod.rs)); MySQL/SQL Server chưa có quote định danh, `table_info`; Mongo chưa có `ClientSession`/transaction, ghi theo `_id` khả thi bằng lệnh `insert/update/delete` (`Kind::Write`); `errorCodeMessage` map `invalidRequest`→DBE001 … `tableNotFound`→DBE007, còn lại→DBE008 ([submodule_native_mng.go:224-277](internal/modules/db/submodule_native_mng.go)).

### 1.2 Bảng tác động (symbol đang có bị sửa)
Cột "Yêu cầu" ánh xạ sang branch ở mục 5: R3 → `known_issues_low`; R1 → `mysql_mssql_connect`, `mongo_redis_connect`; R2 → `table_data_commit`; R5 → `query_file_types`; R7 → `mongo_shell_syntax`, `sql_editor_hints`; R6 → `erd_view`; R4 → `sql_mode_docs`. Symbol mới thêm ở Pha 2 (không có nơi gọi cũ): `Cmd::Commit`, `Cmd::SchemaMetadata`, `CommitTableChanges`, `GetSchemaMetadata`, `sqlHintStore`, `JsonDocumentList`, `ErdView`.

| Symbol | Vị trí | Loại thay đổi | Nơi gọi (trực tiếp → gián tiếp) | Test sẵn có | Rủi ro | Yêu cầu |
|---|---|---|---|---|---|---|
| `Cmd::supported_by`, `route` | rust/src/drivers/mod.rs:76, dispatch.rs:31-63 | hành vi (bật lệnh cho 4 driver, thêm `Cmd` mới) | `request` → FFI `s3b_call` → Go `callNative` | `rust/tests/unit/dispatch.rs`, `rust/tests/dispatch_open.rs` | trung bình | R1, R2, R7 (R6) |
| actor `SchemaTree/TableInfo/TableRows/ListDatabases` (mysql, sqlserver, mongodb, redis) | actor.rs (mục 1.1) | hành vi (`unsupported` → cài thật) | `drivers::request` → Go `schemaTree`... → handler → `dbObjectSource.ts` | `rust/tests/unit/drivers/{mysql,mongodb,redis,sqlserver}/actor.rs` (đang assert `unsupported`, phải đổi theo plan) | trung bình | R1 |
| SQLite `table_rows` / `hold` | sqlite/actor.rs:119-126, common.rs | hành vi (tuỳ Q8) | `TableRows` → Go `openTableRows`/`fetchRows` → `useTableRows` | `rust/tests/sqlite_cursor.rs`, `rust/tests/unit/drivers/sqlite/actor.rs` | cao (đường đọc dòng) | R3 (B3) |
| `first_statement` / cắt `MAX_ERROR_SQL` | sqlite/split.rs:40-71 | chỉ nội bộ | `actor::execute` → `ExecuteSql` | `rust/tests/unit/drivers/sqlite/split.rs` | thấp | R3 (Q8) |
| `profileParams`, `validateConfig`, `prepare` | submodule_conn_mng.go:124; submodule_profile_mng.go:82,126 | hành vi (thêm provider; sqlite bỏ secret) | `connect` → `ConnectDb`; `saveDbProfile` → `Create/UpdateDbProfileById` → `DbProfileModal` | không (Go test tạm) | trung bình | R1, R3 (Q6) |
| `connect`, `dbName`, `tabConnOf`, `dbConnOf`, `listDatabases`, `openDatabase`, `closeDatabase`, `closeAll` | submodule_conn_mng.go (mục 1.1) | hành vi | `submodule_query_mng.go`, `module.go` → `ExecuteSql`, `OpenTableRows`, `FetchRows`, `OpenDatabase`, `CloseDatabase`, `DisconnectDb` | không | cao (race đã sửa ở #46/#58) | R1, R3 (B2, closeAll) |
| `ChooseSqlFiles`, `ChooseSqlSavePath`, `ChooseSqlSavePathInput`, `buildSqlFilesDropped`, `chooseFiles`, `chooseSavePath` | db_handler.go:119,124; sql_file_input.go:4; submodule_sql_file_mng.go:48-100,184 | chữ ký + hành vi | `sqlTabStore.openFilesDialog`/`runSave`; listener `WindowFilesDropped` → `SqlWorkspace` | FE `sqlTabStore.file.test.ts`, `sqlTabStore.encoding.test.ts`, `SqlTabActionBar.file.test.tsx`, `SqlWorkspaceFiles.test.tsx` | trung bình | R5 |
| `Provider`, `PROVIDER_LABEL_KEY`, `loginDatabase` | dbProfileStore.ts:13,17,60 | chữ ký (union rộng hơn) | `DbProfileItem`, `DbProfileModal`, `dbProfileSchema`, `SqlTabDetail`, `dbTreeStore` → `DbProfiles`/`SqlWorkspace` | `stores/dbProfileStore.test.ts`, `navbar/DbProfileItem.test.tsx`, `modals/dbProfile/*.test.ts(x)`, `components/SqlTabDetail*.test.tsx` | trung bình | R1 |
| `loadTree`, `loadDbSchemas`, `openDatabase`, `openTreeProfile` (store) | dbTreeStore.ts:87,123,203,262 | hành vi | `DbProfiles` effect, menu | `stores/dbTreeStore.test.ts`, `navbar/DbProfiles*.test.tsx` | trung bình | R1, R3 (B4), R7 |
| `buildTreeNodes`, `buildDatabaseNodes`, `NodeKind`, `listTableNames` | dbObjectSource.ts:22,93,113,144 | hành vi | `dbTreeStore.rebuild` → `DbProfiles`/`DbTreeRow`; `SqlTabDetail` | `utils/dbObjectSource.test.ts`, `navbar/DbTreeRow.test.tsx` | trung bình | R1, R7 |
| `DbTreeRow`, `onContextMenuRows`, `flattenTreeData` dùng ở `DbProfiles` | DbTreeRow.tsx:36-110; DbProfiles.tsx:150-161,220-224,307-394 | hành vi/hiệu năng | `DbProfiles` | `navbar/DbTreeRow.test.tsx`, `DbProfilesTree.test.tsx`, `DbProfiles.test.tsx` | trung bình | R3 (P1), R1, R6 |
| `PROVIDER_DIALECT`, `toNamespace`, `SqlDialect`, `getLanguage` | SqlTabDetail.tsx:21,23; SqlEditor.tsx:11,28-30 | chữ ký + hành vi | `SqlTabDetail` → tab SQL; `sqlFormat.ts:7 dbTypeToDialect` | `SqlTabDetail*.test.tsx`, `SqlEditor.test.tsx`, `utils/sqlFormat.test.ts` | trung bình | R1, R7 |
| `useTableEdits`/`getChangeSet`, `TableDataView` (Commit), `useTableRows` | useTableEdits.ts:34,119; TableDataView.tsx:29,123 | hành vi | `TableStructureDetail` → `SqlTabPage` | `hooks/useTableEdits.test.ts`, `tableStructure/TableDataView.test.tsx`, `TableStructureDetail.data.test.tsx`, `hooks/useTableRows.test.tsx` | trung bình | R2 |
| `SqlResultPanel` / `DataGrid` | sqlResult/SqlResultPanel.tsx; DataGrid.tsx:98,109 | hành vi (MongoDB JSON; làm tròn estimateSize) | tab SQL, tab Data | `sqlResult/*.test.tsx`, `dataGrid/DataGrid*.test.tsx` | trung bình | R1, R3 |
| `estimateSize` các list S3 | ConnectionProfiles.tsx:217, BucketListView.tsx:237, ObjectListView.tsx:236, UploadFileList.tsx:178, HistoryModal.tsx:153 | chỉ nội bộ | các page S3 | test cùng tên trong `frontend/src/test/pages/s3/**` | thấp | R3 |
| `SqlTab`, `openTableTab`, `closeProfileTables`, `serializeTabs`, `restoreTabs` | sqlTabStore.ts:21,302-343,549-601 | hành vi (tab ERD) | `DbProfiles`, `TabStrip`, `useSqlTabPersistence` | `stores/sqlTabStore*.test.ts` | trung bình | R6 |

### 1.3 Chọn Go/Rust
| Chức năng | Lớp | Lý do |
|---|---|---|
| Connect, `listDatabases`, `schemaTree`, `tableInfo`, `tableRows`, execute/fetch, quy đổi kết quả MongoDB/Redis (R1) | Rust | việc với DB người dùng, dữ liệu theo trang 10.000 dòng; `rust.md` "Cấu trúc"; đã chốt 2026-12-03 |
| Kiểm/lưu `config` profile, mã hoá secret (R1, Q6) | Go | CRUD nhẹ DB nội bộ app (`go.md` "Chọn Go hay Rust") |
| Sinh và chạy INSERT/UPDATE/DELETE từ `ChangeSet` trong transaction (R2) | Rust | ghi vào DB người dùng, quote theo dialect; đã chốt |
| B3, Q8 (Rust); B2, closeAll, Q6 (Go); P1, B4, estimateSize (FE) | lớp đang chứa lỗi | `requirement.md` ràng buộc R3 |
| Đọc/ghi/dò encoding file mọi đuôi (R5) | Rust `s3b_file.dll` (không đổi) | đã có, không ràng buộc đuôi |
| Hộp thoại Open/Save, lọc đuôi file thả vào (R5) | Go | việc nhẹ, không đọc đĩa; đã chốt |
| Metadata cả database/schema: bảng, view, cột, kiểu, PK, FK, collection, lệnh Redis (R6/R7) | Rust | truy vấn catalog DB người dùng, dữ liệu tới 50.000 cột; đã chốt |
| Xếp vị trí ERD (`elkjs` Web Worker), completion CodeMirror + cache hint (R6/R7) | FE | đã chốt 2026-12-03 |

## 2. Câu hỏi
| # | Câu hỏi | Phương án | Đề xuất | Trả lời |
|---|---|---|---|---|
| Q1 | Phạm vi sprint-21 (ước tính ~50 task cho R1–R7) | A: làm R1, R2, R3, R5, R7; hoãn R6 (ERD), R4 (tài liệu) sang sprint-22; lệnh metadata R7 trả sẵn FK cho R6<br>B: đủ R1–R7<br>C: chỉ R1, R3, R5 | A | B (2026-12-03): làm đủ R1–R7, R4 làm cuối |
| Q2 | Branch sau cần code branch trước (R2/R7 cần R1; R1 và R3 cùng sửa `submodule_conn_mng.go`, `dbTreeStore.ts`) trong khi quy trình tách branch không chờ PR merge | A: người dùng merge PR trước rồi mới tách branch sau<br>B: gộp R1, R2, R3, R7 thành một branch<br>C: R2, R7 chỉ làm cho SQLite + PostgreSQL | A | A: sau mỗi PR, orchestrator chờ người dùng merge vào `SP-21/release` rồi mới tách branch kế |
| Q3 | T3, T4, C2, P5 không còn định nghĩa | A: đóng, bỏ khỏi sprint<br>B: giữ known issue<br>C: người dùng mô tả lại | A | A: đóng, bỏ khỏi R3, ghi vào report |
| Q4 | Commit tab Data áp dụng cho DB nào | A: chỉ DB SQL; collection MongoDB chỉ xem<br>B: thêm MongoDB (theo `_id`, không rollback được trên standalone) | A | B: thêm MongoDB (replace/insert/delete theo `_id`, Rust); transaction khi replica set; Redis không Commit |
| Q5 | Read-only cho profile DB mạng | A: chỉ SQLite như hiện nay<br>B: thêm cho DB mạng, chỉ chặn Commit<br>C: thêm cho DB mạng, Rust chặn mọi câu ghi | A | A |
| Q6 | Báo kết quả Commit | A: toast lỗi/toast thành công<br>B: khung lỗi dưới lưới, thành công không báo | A | A: toast lỗi (thông báo DB + thay đổi gây lỗi), toast thành công "Đã commit N thay đổi" |
| Q7 | Xác nhận trước Commit | A: không hỏi<br>B: hỏi khi có xoá dòng<br>C: luôn hỏi | A | B: hỏi khi có xoá dòng/document, kèm số lượng |
| Q8 | Cách sửa B3 (cursor SQLite giữ khoá đọc) | A: đóng cursor mỗi trang, trang sau đọc `LIMIT/OFFSET`<br>B: giữ known issue<br>C: bật WAL cho file | A | A |
| Q9 | Hiển thị dòng JSON MongoDB | A: khung JSON thụt lề cao theo nội dung (tối đa ~15 dòng)<br>B: một dòng gọn, bấm để mở rộng | A | A: cao theo nội dung ≤ ~15 dòng, cuộn trong khung, virtualize chiều cao động |
| Q10 | Cú pháp hint MongoDB (R7 viết theo mongosh, app chạy JSON runCommand) | A: gợi ý theo JSON runCommand<br>B: thêm cú pháp mongosh ở Rust và gợi ý theo đó | A | B: Rust dịch `db.<collection>.<method>(...)` sang runCommand; gợi ý collection sau `db.`, method sau `db.<collection>.`; planner quyết phần còn lại (mục 3) |
| Q11 | Ngôn ngữ editor cho tab MongoDB/Redis | A: thêm `@codemirror/lang-json` tô màu MongoDB, Redis chữ thường<br>B: không thêm thư viện, cả hai chữ thường | A | (bỏ: thay bằng Q12) A (lang-json) mâu thuẫn Q10=B (câu mongosh không phải JSON) |
| Q12 | Tô màu cú pháp tab MongoDB khi đã nhận cả mongosh (`db.users.find({age: 1})`) lẫn JSON runCommand; Redis chữ thường ở mọi phương án | A: thêm `@codemirror/lang-javascript` (tô đúng cả mongosh và JSON)<br>B: `@codemirror/lang-json` (chỉ JSON đúng, câu mongosh tô sai/đỏ)<br>C: không thêm thư viện, MongoDB chữ thường | A | A: `@codemirror/lang-javascript` cho MongoDB; Redis chữ thường, không tô màu (thay Q11) |

## 3. Quyết định kỹ thuật

- Mục tiêu hiệu năng R1 lấy ở `docs/conventions/rust.md` mục **Driver** (`elapsedMs` trang 10.000 dòng < 40 ms, nhắm < 20 ms, bản release, DB cài trên host); `requirement.md` ghi "`CLAUDE.md` mục 8" là tham chiếu cũ — căn cứ: investigation mục 10 #4. Agent không cài được DB lên máy người dùng: verifier đo trước/sau bằng Docker (`test-env/db-bench.ps1`), số đo DB local là mục **người dùng đo tay** với lệnh plan ghi sẵn, gộp với đợt đo hiệu năng đã hoãn ở sprint-20 (MEMORY.md).
- Test DB thật dùng `test-env/docker-compose.yml` (bật bằng `sh test-env/scripts/test-env.sh up`) và `S3B_REQUIRE_DB=1`; không có `docker-compose-db.yml` — căn cứ: `rust.md` mục Lệnh, investigation mục 10 #5.
- Tên provider lưu trong `db_profiles.provider` trùng tên driver Rust: `mysql`, `mariadb`, `sqlserver`, `mongodb`, `redis` (giữ `postgres`, `sqlite`); key i18n riêng `dbType.*`/`form.dbType.*` — căn cứ: [drivers/mod.rs:100-112](rust/src/drivers/mod.rs), plan sprint-19 10.13.
- Go thay 7 phép so `== providerPostgres` bằng một hàm `multiDatabase(driver string) bool` (mọi provider trừ `sqlite`); không thêm abstraction khác — căn cứ: investigation 1.2.
- Lỗi kết nối DB mạng dùng lại DBE016 "Cannot connect to database [{database}] on {host}:{port}" (đã bọc cho mọi driver khác sqlite ở `open`, submodule_conn_mng.go:174), không thêm mã — căn cứ: CLAUDE.md §2.
- MongoDB trên cây: database → nhóm Collections, Views (không có tầng schema); Rust `schemaTree` trả một `SchemaNode` tên = database, `tables` = collection, `views` = view, `indexes`/`triggers` rỗng; FE bỏ tầng schema cho `mongodb`. Double click collection mở tab TableStructure chỉ có tab Data (document JSON) — yêu cầu R1 chỉ đòi "dữ liệu bảng", không thêm tab Structure cho MongoDB (CLAUDE.md §2).
- Redis trên cây: node db số `db0`…`db{n-1}`, không có con; Rust `listDatabases` đọc `CONFIG GET databases`, lỗi/bị chặn (server quản lý) thì trả 16 db — căn cứ: `requirement.md` R1 ("db0–db15 hoặc theo `databases` của server"). Redis không có tab TableStructure.
- Nhận biết kết quả MongoDB theo provider của tab (`mongodb`), không theo tên cột.
- B2: trong `tabConnOf` kiểm `closed` trước khi trả lỗi `open` (trả `errTabClosed`); `closeAll` đánh dấu `closed` cho mọi phần tử của `m.opening` và `m.dbOpening` như `closeTab`/`closeDatabase` — căn cứ: submodule_conn_mng.go:290-292, 642-654; memory 2026-11-22 (theo từng lần mở, không theo tabId).
- B4: cây ở trạng thái `error` không tự tải lại khi đổi tab; chỉ tải lại khi Connect hoặc menu "Làm mới" (`refreshProfile`, đã có) — căn cứ: yêu cầu "không toast mỗi lần đổi tab", [dbTreeStore.ts:203-221](frontend/src/pages/sql/stores/dbTreeStore.ts).
- P1: giữ identity object `flat` của từng node khi node và trạng thái expanded không đổi (cache theo node), để `memo` của `DbTreeRow` có hiệu lực — căn cứ: DbProfiles.tsx:220-224, DbTreeRow.tsx:36-47.
- Q6: `prepare` không lưu `secret` khi provider là `sqlite`; secret cũ đã lưu của profile SQLite không chuyển đổi (bị xoá ở lần lưu sau) — căn cứ: submodule_profile_mng.go:126-144.
- Q8: cắt `MAX_ERROR_SQL` lùi về ranh giới ký tự UTF-8 gần nhất — căn cứ: split.rs:48,71.
- `estimateSize`: `Math.round(<px> * scale)` cho đúng 6 list requirement nêu (DataGrid cả hàng và cột); `DeleteKeyList`, `VirtualItemList`, `SqlMessageList` ngoài phạm vi — căn cứ: `frontend.md` (virtualizer làm tròn), requirement R3.
- R5: Go giữ mẫu đuôi; FE truyền nhãn bộ lọc đã dịch vào input `ChooseSqlFiles`/`ChooseSqlSavePath` (Go hiện ghi cứng "SQL files"); Open luôn có 4 bộ lọc, "All query files" đứng đầu (mặc định) — căn cứ: requirement R5, investigation 10 #14-15. Thứ tự `AddFilter` quyết định bộ lọc mặc định: chưa xác minh (docs Wails 403), ghi rủi ro.
- R5: ngôn ngữ editor theo provider của connection, không theo đuôi file; tab mở từ file chưa gắn connection dùng `StandardSQL` — căn cứ: requirement R7 "Tab chưa gắn connection dùng `StandardSQL`", R5 "tab mở từ file vẫn chưa gắn connection".
- R2: Commit chạy trên connection của tab (lệnh mới kết thúc cursor đang `hold`); Rust tự đọc PK (dùng `table_info` của driver), FE gửi `ChangeSet` + `{database, schema, table}`; giá trị gửi dạng chuỗi, Rust bind tham số và ép theo kiểu khai báo của cột; `null` = SQL NULL, `""` = chuỗi rỗng; mỗi câu UPDATE/DELETE phải ảnh hưởng đúng 1 dòng, khác 1 thì lỗi và rollback (tránh sửa/xoá nhầm nhiều dòng ở bảng không PK có dòng trùng) — căn cứ: requirement R2, ràng buộc Go/Rust.
- R6/R7: một lệnh Rust `schemaMetadata {connId, schema}` (`schema` null = cả database) trả bảng/view, cột (tên, kiểu, NOT NULL, PK) và FK (nhiều cột) — R7 dùng cột/kiểu, R6 dùng thêm FK; MongoDB trả collection, Redis trả danh sách lệnh (`COMMAND DOCS`, lỗi thì FE dùng danh sách cố định) — căn cứ: requirement R7 "một lệnh dùng chung với R6".
- R7: nạp lại cache hint khi Refresh cây, đóng database, ngắt kết nối hoặc khi câu vừa chạy (không lỗi) bắt đầu bằng `CREATE|ALTER|DROP|RENAME` hoặc chứa `sp_rename` (MongoDB: khoá đầu `create|drop|renameCollection|dropDatabase`, hoặc mongosh `db.createCollection(`, `db.dropDatabase(`, `db.<c>.drop(`), nhận biết ở FE trên `StatementResult.sql`, không đổi hợp đồng Rust — căn cứ: investigation 10 #25, CLAUDE.md §2.
- R6: view không vẽ (ERD chỉ thể hiện bảng và FK); tab ERD không lưu/khôi phục như tab bảng — căn cứ: requirement R6 "planner đề xuất", sqlTabStore.ts:549-601.
- Q2: 9 branch tuần tự, branch sau tách từ `SP-21/release` **sau khi** PR branch trước đã merge, nên branch sau được dùng code branch trước (bảng mục 5 ghi rõ dùng gì) — căn cứ: Q2=A. Lệch `process.md` B3.5, ghi ở mục 9.
- Database mặc định khi ô Database để trống: PostgreSQL `postgres`, MySQL/MariaDB `information_schema`, SQL Server `master`, MongoDB `admin`, Redis `0` (Go `defaultDatabases` và FE `DEFAULT_DATABASE` cùng giá trị) — căn cứ: database luôn tồn tại và người dùng có quyền đọc; MongoDB/Redis khớp mặc định của Rust ([mongodb/mod.rs:91-96](rust/src/drivers/mongodb/mod.rs), [redis/mod.rs:95-104](rust/src/drivers/redis/mod.rs)).
- MySQL/MariaDB và MongoDB không có tầng schema trên cây (`FLAT_PROVIDERS`); SQL Server, PostgreSQL có; SQLite giữ cây cũ — căn cứ: MySQL schema = database (investigation 10 #20), quyết định cây MongoDB ở trên.
- B3 (Q8=A): SQLite tab Data đọc trang đầu bằng `execute` rồi bỏ cursor; trang sau chạy lại `... LIMIT -1 OFFSET n` và finalize ngay sau mỗi trang (không giữ read transaction giữa các trang); chấp nhận chi phí OFFSET (đo trước/sau ở branch 1) — căn cứ: Q8=A, investigation 3 B3.
- B4: `openProfile(profileId, retryOnError?)`: effect đổi tab không tải lại cây `error`; bấm mở Accordion (`toggleProfile`) thì có — căn cứ: quyết định B4 ở trên.
- R2 thứ tự câu trong một Commit: xoá → sửa → thêm (giải phóng khoá UNIQUE trước khi thêm dòng trùng khoá cũ); INSERT chỉ gửi cột khác NULL (cột bỏ trống dùng DEFAULT của DB), cả dòng NULL → `DEFAULT VALUES` (MySQL `() VALUES ()`); giá trị cột nhị phân gửi dạng `0x<hex>` như app hiển thị; PostgreSQL ép `CAST($n AS <kiểu khai báo>)` từ tham số text — căn cứ: requirement R2, hiển thị nhị phân `common::hex`.
- R2 MongoDB (Q4=B): mỗi lần Commit dò `{"hello": 1}`; có `setName` hoặc `msg == "isdbgrid"` → chạy trong `ClientSession` transaction (lỗi → abort, không document nào đổi); standalone → chạy lần lượt, dừng ở lỗi đầu, báo DBE024–DBE026 kèm cảnh báo DBW001 số thay đổi đã lưu, FE nạp lại dữ liệu và bỏ thay đổi đang chờ (tránh ghi lặp khi bấm Commit lần nữa) — căn cứ: Q4, investigation bổ sung #1 mục 10. Sửa document = thay cả document theo `_id` (không `$set`), document mới không có `_id` thì server tự sinh.
- R2 MySQL: số dòng của UPDATE lấy "Rows matched" (không phải "affected") để không báo nhầm khi giá trị không đổi; không bật `CLIENT_FOUND_ROWS` vì làm đổi `rowsAffected` của tab SQL — căn cứ: RG-N6-01.
- R2 báo lỗi: Rust trả lỗi Commit trong `result.failure` (không phải `error` FFI) để Go có `applied`/`transaction` và map theo loại thay đổi; Go dùng `ThrowError` giữ `Body` (`models/common/output.go`) để FE đọc `applied` trong `rejectAction` — căn cứ: Q6=A.
- R5: bảng nhóm đuôi (sql `*.sql`, mongodb `*.js;*.mongodb`, redis `*.redis;*.txt`) khai báo một chỗ ở Go; Save as tự thêm đuôi mặc định của nhóm (`.sql`, `.js`, `.redis`) khi tên không có đuôi — căn cứ: requirement R5.
- Q10 (mongosh): giữ JSON runCommand song song (lệnh bắt đầu bằng `{` là JSON, bắt đầu bằng `db.` là mongosh); Rust (`mongodb/shell.rs`) tự viết tokenizer + parser literal JS (khoá không nháy, nháy đơn, dấu phẩy cuối, chú thích, `ObjectId`, `ISODate`/`new Date`, `NumberLong`, `NumberInt`, `NumberDecimal`, `UUID`, regex) ra Extended JSON v2 rồi `Bson::try_from(serde_json::Value)` (docs.rs `bson::Bson`); số nguyên vừa i32 → Int32, còn lại → Double như mongosh; tập method: `find` (+ `sort/limit/skip/projection/batchSize`), `findOne`, `aggregate`, `countDocuments`, `estimatedDocumentCount`, `distinct`, `insertOne`, `insertMany`, `updateOne`, `updateMany`, `replaceOne`, `deleteOne`, `deleteMany`, `drop`, `db.getCollection`, `db.runCommand`, `db.getCollectionNames`, `db.createCollection`, `db.dropDatabase`; không hỗ trợ biến/hàm JS, `use`, `show`, `getSiblingDB` (database chọn ở combobox tab); lỗi cú pháp có dòng/cột và gợi ý cả hai cú pháp — căn cứ: Q10=B, `command.rs` hiện có, CLAUDE.md §2 (không thêm crate parser JS).
- R6/R7 dạng `schemaMetadata`: `schemas[].tables[]` có `view`, `columns[]` (`name`, `type`, `notNull`, `pk` vị trí trong PK, 0 = không), `foreignKeys[]` (`name`, `columns`, `refSchema`, `refTable`, `refColumns`); `commands` chỉ Redis (`COMMAND DOCS`, lỗi → `null`, FE dùng danh sách cố định 93 lệnh ở `utils/redisCommands.ts`); MongoDB trả collection/view không cột; `schema` null = cả database. Go chuyển nguyên JSON (raw) — căn cứ: requirement R6/R7, không N+1.
- R7 cache hint ở store riêng `sqlHintStore` theo `profileId|database` (Redis `profileId|`), nạp qua connection cây (`dbConnOf`, không dùng connection tab để không làm mất cursor kết quả đang giữ); tab có database chưa mở trên cây thì mở qua `dbTreeStore.openDatabase`; bỏ `tableNames`/`listTableNames` của cây — căn cứ: `hold` nhả cursor khi có lệnh khác (common.rs:381-384).
- R7 namespace SQL lồng `schema → bảng → cột` với `defaultSchema` (`main`, `public`, `dbo`, MySQL/MariaDB tên database) để vừa gõ thẳng tên bảng vừa gõ `schema.`; cột là `Completion` có `detail` = kiểu — căn cứ: lang-sql `SQLConfig.defaultSchema`, `Completion.detail`.
- R6: dữ liệu ERD dùng `GetSchemaMetadata` với `schema` (không thêm lệnh); bảng ngoài schema được FK tham chiếu vẽ thành node "ghost" viền nét đứt; một edge cho mỗi cặp cột FK (`smoothstep`, mũi tên tới cột được tham chiếu); kích thước node cố định theo rem (16rem, header 2rem, hàng 1.5rem) để ELK tính trước khi vẽ, đổi cỡ giao diện thì xếp lại; `elkjs` qua `elkjs/lib/elk-api` + `elk-worker.min.js?url` (worker cổ điển, không đổi `vite.config.ts`); nút zoom/fit tự làm bằng `ActionIcon` + tooltip i18n thay `<Controls>` mặc định (nhãn tiếng Anh cố định); `@xyflow/react/style.css` import trong chunk lazy; `forceColorMode` theo `useComputedColorScheme` — căn cứ: reactflow.dev migrate-to-v13 (đã tra 2026-12-03), README kieler/elkjs (investigation bổ sung #1 mục 11).
- R6 menu: "View ERD" ở node schema (SQLite, PostgreSQL, SQL Server) và node database đã mở của MySQL/MariaDB; MongoDB/Redis không có — căn cứ: investigation 10 #19, #20.
- R4 làm cuối bởi `react-frontend` (như sprint-15), ảnh SQL chụp trên SQLite demo do script tạo (không cần Docker) — căn cứ: Q1, memory sprint-15.
- Đo hiệu năng: trang 10.000 dòng 5 DB mạng (R1) và B3 do verifier đo bằng Docker (`test-env/db-bench.ps1`); số đo DB cài trên host là mục người dùng đo tay, gộp đợt đo đã hoãn của sprint-20 — căn cứ: mục đầu của phần này.

## 4. Hợp đồng giữa các lớp

### 4.1 Rust ↔ Go
#### 4.1.1 Driver hỗ trợ lệnh (`Cmd::supported_by` sau sprint)
| Lệnh | sqlite | postgres | mysql, mariadb | sqlserver | mongodb | redis | Branch bật |
|---|---|---|---|---|---|---|---|
| `open`, `close`, `execute`, `fetch` | có | có | có | có | có | có | (đã có) |
| `listDatabases` | — | có | có | có | có | có | 2 (mysql, mariadb, sqlserver), 3 (mongodb, redis) |
| `schemaTree` | có | có | có | có | có | — | 2, 3 |
| `tableInfo` | có | có | có | có | — | — | 2 |
| `tableRows` | có | có | có | có | có | — | 2, 3 |
| `commit` | có | có | có | có | có | — | 4 |
| `schemaMetadata` | có | có | có | có | có | có | 7 |

Dạng kết quả các lệnh đã có không đổi. `listDatabases` Redis: `{"databases": ["0", "1", …, "15"]}` (theo `CONFIG GET databases`, lỗi → 16). `schemaTree` MySQL/MariaDB: một `SchemaNode` tên = database; MongoDB: một `SchemaNode` tên = database, `tables` = collection, `views` = view, `indexes`/`triggers` rỗng.

Mã lỗi Rust mới: `readOnly` (Commit trên SQLite mở read-only) → Go DBE023.

#### 4.1.2 `commit` (branch 4)
Request:
```json
{"method": "commit", "params": {
  "connId": 3, "schema": "public", "table": "orders",
  "columns": ["id", "status", "note"],
  "updates": [{"original": ["1", "new", null], "changes": {"status": "paid"}}],
  "inserts": [["10", "new", "hi"], [null, null, null]],
  "deletes": [{"original": ["2", "old", null]}]
}}
```
- `original`/`inserts[i]` theo thứ tự `columns`; `null` = SQL NULL; `inserts` theo thứ tự thêm (cũ → mới). MongoDB: `columns = ["document"]`, `schema` = database, `table` = collection, giá trị là Extended JSON.
Response (`Ok`):
```json
{"applied": 4, "total": 4, "transaction": true, "failure": null}
{"applied": 0, "total": 4, "transaction": true, "failure": {"kind": "update", "key": "id=1", "message": "duplicate key value violates unique constraint \"orders_status_key\""}}
{"applied": 1, "total": 3, "transaction": false, "failure": {"kind": "insert", "key": "_id={\"$oid\":\"…\"}", "message": "E11000 duplicate key error …"}}
```
- `kind`: `update` | `insert` | `delete`; `key` ≤ 200 ký tự; `transaction=false` chỉ với MongoDB standalone.
- Lỗi FFI (`error`): `invalidRequest` (dữ liệu không khớp `columns`), `tableNotFound`, `readOnly`, `connNotFound`, `cancelled`, `sqlError` (MongoDB `commitTransaction` lỗi).

#### 4.1.3 `schemaMetadata` (branch 7, dùng lại ở branch 8)
Request: `{"method": "schemaMetadata", "params": {"connId": 3, "schema": "public"}}` (`schema` `null` = cả database; MySQL/MariaDB `null` = database hiện tại; SQLite chỉ `main`).
Response:
```json
{"schemas": [{"name": "public", "tables": [
  {"name": "orders", "view": false,
   "columns": [{"name": "id", "type": "integer", "notNull": true, "pk": 1},
               {"name": "user_id", "type": "integer", "notNull": false, "pk": 0}],
   "foreignKeys": [{"name": "orders_user_id_fkey", "columns": ["user_id"], "refSchema": "public", "refTable": "users", "refColumns": ["id"]}]},
  {"name": "order_totals", "view": true, "columns": [{"name": "total", "type": "numeric", "notNull": false, "pk": 0}], "foreignKeys": []}
]}], "commands": null}
```
Redis: `{"schemas": [], "commands": [{"name": "GET", "syntax": "GET key", "summary": "Returns the string value of a key.", "group": "string"}, {"name": "CONFIG GET", "syntax": "CONFIG GET parameter [parameter ...]", "summary": "…", "group": "server"}]}` (`commands: null` khi `COMMAND DOCS` lỗi). MongoDB: một schema tên = database, mỗi collection/view `columns: []`, `foreignKeys: []`.
Thứ tự: schema, bảng, FK theo tên; cột theo vị trí khai báo; schema không có bảng/view bị bỏ; `schema` không tồn tại → `schemas: []`.

#### 4.1.4 Cú pháp MongoDB nhận ở `execute` (branch 6)
- Văn bản gồm nhiều lệnh nối nhau (khoảng trắng, xuống dòng, `;`); lệnh bắt đầu bằng `{` là JSON runCommand như cũ; lệnh bắt đầu bằng `db.` là mongosh, được dịch sang một lệnh runCommand theo bảng ở `plan/mongo_shell_syntax.md` N8 bước 5. `StatementResult.sql` của lệnh mongosh là đoạn người dùng gõ. Dạng `StatementResult` không đổi.

### 4.2 Go ↔ Frontend
#### 4.2.1 Provider và mặc định (branch 2, 3)
| `provider` (DB app, `Provider` FE, driver Rust) | Key nhãn `dbType.*` / `form.dbType.*` | Cổng mặc định | Database mặc định (ô trống) | Username | Ô Database |
|---|---|---|---|---|---|
| `postgres` | `postgresql` | 5432 | `postgres` | bắt buộc | tên database |
| `mysql` | `mysql` | 3306 | `information_schema` | bắt buộc | tên database |
| `mariadb` | `mariadb` | 3306 | `information_schema` | bắt buộc | tên database |
| `sqlserver` | `sqlserver` | 1433 | `master` | bắt buộc | tên database |
| `mongodb` | `mongodb` | 27017 | `admin` | tuỳ chọn | tên database (đăng nhập luôn qua `admin`) |
| `redis` | `redis` | 6379 | `0` | tuỳ chọn (ACL) | số db 0..65535 |
| `sqlite` | `sqlite` | — | — | — | — |

Thứ tự trong ô loại DB: `postgres`, `mysql`, `mariadb`, `sqlserver`, `sqlite`, `mongodb`, `redis`. `DbProfileConfig` không thêm field. Không đổi handler/model profile.

#### 4.2.2 `CommitTableChanges` (branch 4)
```go
// internal/handlers/db_handler.go
func (h *DbHandler) CommitTableChanges(ctx context.Context, input models.CommitTableChangesInput) models.Output[models.CommitTableChangesOutput]

// models/db/commit_input.go
type CommitTableChangesInput struct {
    TabId     string            `json:"tabId"`
    ProfileId string            `json:"profileId"`
    Database  string            `json:"database,omitempty"`
    Schema    string            `json:"schema"`
    Table     string            `json:"table"`
    Columns   []string          `json:"columns"`
    Updates   []CommitRowUpdate `json:"updates"`
    Inserts   [][]*string       `json:"inserts"`
    Deletes   []CommitRowDelete `json:"deletes"`
}
type CommitRowUpdate struct {
    Original []*string         `json:"original"`
    Changes  map[string]*string `json:"changes"`
}
type CommitRowDelete struct {
    Original []*string `json:"original"`
}

// models/db/commit_output.go
type CommitTableChangesOutput struct {
    Applied     int  `json:"applied"`
    Total       int  `json:"total"`
    Transaction bool `json:"transaction"`
}
```
- TS: `CommitTableChanges` trong `@wails/S3Browser/internal/handlers/dbhandler`; class `CommitTableChangesInput`, `CommitRowUpdate`, `CommitRowDelete`, `CommitTableChangesOutput` trong `@wails/S3Browser/models`.
- Kết quả: thành công → `Result=true`, `Body`, message DBS001 `{count}`; failure → `Result=false`, `Body` giữ (FE đọc `applied`), message DBE024/DBE025/DBE026 `{key, detail}` (+ DBW001 `{applied}` khi `transaction=false` và `applied>0`); `readOnly` → DBE023; tab đã đóng/ctx huỷ → `Result=false` không message.

#### 4.2.3 File query (branch 5)
```go
func (h *DbHandler) ChooseSqlFiles(input models.ChooseSqlFilesInput) models.Output[[]string]   // trước: ChooseSqlFiles()
func (h *DbHandler) ChooseSqlSavePath(input models.ChooseSqlSavePathInput) models.Output[string] // chữ ký giữ

type ChooseSqlFilesInput struct {
    AllLabel   string `json:"allLabel"`
    SqlLabel   string `json:"sqlLabel"`
    MongoLabel string `json:"mongoLabel"`
    RedisLabel string `json:"redisLabel"`
}
type ChooseSqlSavePathInput struct {
    FileName    string `json:"fileName"`
    Group       string `json:"group"`       // "sql" | "mongodb" | "redis"; khác → "sql"
    FilterLabel string `json:"filterLabel"`
}
```
- Event `db:sql-files-dropped` giữ tên và payload `SqlFilesDroppedOutput{Paths, Skipped}`; `Skipped` = số mục không có đuôi `.sql`, `.js`, `.mongodb`, `.redis`, `.txt`.

#### 4.2.4 `GetSchemaMetadata` (branch 7, dùng lại ở branch 8)
```go
func (h *DbHandler) GetSchemaMetadata(ctx context.Context, input models.SchemaMetadataInput) models.Output[models.SchemaMetadataOutput]

// models/db/query_input.go
type SchemaMetadataInput struct {
    ProfileId string `json:"profileId"`
    Database  string `json:"database,omitempty"`
    Schema    string `json:"schema,omitempty"` // rỗng = cả database
}
// models/db/schema_output.go (JSON chuyển nguyên từ Rust, field để sinh binding)
type SchemaMetadataOutput struct {
    Schemas  []MetaSchema      `json:"schemas"`
    Commands []RedisCommandDoc `json:"commands"`
}
type MetaSchema struct { Name string `json:"name"`; Tables []MetaTable `json:"tables"` }
type MetaTable struct {
    Name        string           `json:"name"`
    View        bool             `json:"view"`
    Columns     []MetaColumn     `json:"columns"`
    ForeignKeys []MetaForeignKey `json:"foreignKeys"`
}
type MetaColumn struct { Name string `json:"name"`; Type string `json:"type"`; NotNull bool `json:"notNull"`; Pk int `json:"pk"` }
type MetaForeignKey struct {
    Name       string   `json:"name"`
    Columns    []string `json:"columns"`
    RefSchema  string   `json:"refSchema"`
    RefTable   string   `json:"refTable"`
    RefColumns []string `json:"refColumns"`
}
type RedisCommandDoc struct { Name string `json:"name"`; Syntax string `json:"syntax"`; Summary string `json:"summary"`; Group string `json:"group"` }
```
- Chạy trên connection cây (`dbConnOf`), timeout `metaTimeout`; lỗi: DBE014 (chưa kết nối), DBE017 (database chưa mở), DBE015 (quá hạn), mã Rust khác qua `failCall`.
- Không có event mới trong sprint.

### 4.3 Message code mới (branch 4)
| Mã | Loại | Nội dung en | Params |
|---|---|---|---|
| DBE023 | Error | The profile is read-only, changes cannot be committed. | — |
| DBE024 | Error | Cannot update row [{key}]: {detail} | `key`, `detail` |
| DBE025 | Error | Cannot insert row [{key}]: {detail} | `key`, `detail` |
| DBE026 | Error | Cannot delete row [{key}]: {detail} | `key`, `detail` |
| DBW001 | Warn | {applied} change(s) before it were already saved because this MongoDB server is not a replica set and cannot roll back. The data was reloaded. | `applied` |
| DBS001 | Success | Committed {count} change(s). | `count` |
| C000018 | Confirm (`confirmModal.json`) | Commit {total} change(s)? {count} row(s) will be deleted. | `total`, `count` |

### 4.4 Key i18n mới (en nguyên văn; 6 ngôn ngữ còn lại dịch theo `frontend.md` mục i18n)
| Nhóm (branch) | Namespace (file) | Key | en | Placeholder |
|---|---|---|---|---|
| R1-a (2) | `pages/sql/sqlNavbar.json` | `dbType.mysql` / `dbType.mariadb` / `dbType.sqlserver` | MySQL / MariaDB / SQL Server | — |
| R1-a (2) | `pages/sql/modals/dbProfileModal.json` | `form.dbType.mysql` / `form.dbType.mariadb` / `form.dbType.sqlserver` | MySQL / MariaDB / SQL Server | — |
| R1-a (2) | `pages/sql/modals/dbProfileModal.json` | `form.description.database` (sửa) | Database used to sign in; it opens on Connect. Leave empty to use {{database}}. | `database` |
| R1-b (3) | `pages/sql/sqlNavbar.json` | `dbType.mongodb` / `dbType.redis` | MongoDB / Redis | — |
| R1-b (3) | `pages/sql/modals/dbProfileModal.json` | `form.dbType.mongodb` / `form.dbType.redis` | MongoDB / Redis | — |
| R1-b (3) | `pages/sql/modals/dbProfileModal.json` | `form.label.usernameOptional` | Username (optional) | — |
| R1-b (3) | `pages/sql/modals/dbProfileModal.json` | `form.description.databaseMongo` | Database opened on Connect. Leave empty to use admin. Sign-in always uses the admin database. | — |
| R1-b (3) | `pages/sql/modals/dbProfileModal.json` | `form.description.databaseRedis` | Database number opened on Connect (0–65535). Leave empty to use 0. | — |
| R1-b (3) | `pages/sql/sqlNavbar.json` | `tree.collections` | Collections | — |
| R2 (4) | `pages/sql/tableStructure.json` | `edit.commitReadOnly` | The profile is read-only. | — |
| R2 (4) | `pages/sql/tableStructure.json` | `edit.invalidJson` | Invalid JSON | — |
| R2 (4) | `pages/sql/tableStructure.json` | `edit.commitUnsupported` (xoá) | — | — |
| R5 (5) | `pages/sql/sqlTab.json` | `fileFilter.all` / `fileFilter.sql` / `fileFilter.mongodb` / `fileFilter.redis` | All query files / SQL files / MongoDB files / Redis files | — |
| R5 (5) | `pages/sql/sqlTab.json` | `toast.skippedFiles` (sửa) | {{count}} dropped item(s) were skipped because they are not query files (.sql, .js, .mongodb, .redis, .txt). | `count` |
| R6 (8) | `pages/sql/sqlNavbar.json` | `contextMenu.viewErd` | View ERD | — |
| R6 (8) | `pages/sql/sqlTab.json` | `erd.title` | ERD {{schema}} | `schema` |
| R6 (8) | `pages/sql/sqlTab.json` | `erd.loading` / `erd.loadError` / `erd.layoutError` / `erd.empty` | Loading diagram… / Cannot read the schema. / Cannot arrange the diagram. / No tables in this schema. | — |
| R6 (8) | `pages/sql/sqlTab.json` | `erd.refresh` / `erd.fitView` / `erd.zoomIn` / `erd.zoomOut` | Refresh / Fit view / Zoom in / Zoom out | — |
| R6 (8) | `pages/sql/sqlTab.json` | `erd.primaryKey` / `erd.foreignKey` | PK / FK | — |

R7 không có key mới (lỗi nạp hint không hiện chữ; danh sách lệnh Redis tiếng Anh như server trả).

### 4.5 Migration / query
Không có (bảng `db_profiles` giữ schema, provider mới chỉ là giá trị chuỗi; `config` JSON không thêm field).

## 5. Branch
Thứ tự bắt buộc (Q2=A): branch sau chỉ tách từ `origin/SP-21/release` **sau khi** người dùng đã merge PR của branch trước vào `SP-21/release`.

| # | Branch | Yêu cầu | Task | RG | File plan | Phụ thuộc / dùng code của |
|---|---|---|---|---|---|---|
| 1 | SP-21/known_issues_low | R3 | N1, B1, F1, F2 | RG-N1-01..05, RG-B1-01..05, RG-F1-01..03, RG-F2-01 | [plan/known_issues_low.md](plan/known_issues_low.md) | — (đi trước vì cùng sửa `submodule_conn_mng.go`, `dbTreeStore.ts`, `sqlite/actor.rs` với R1/R2) |
| 2 | SP-21/mysql_mssql_connect | R1 | N2, N3, B2, F3, F4 | RG-N2-01..02, RG-N3-01, RG-B2-01..03, RG-F3-01..02, RG-F4-01..03 | [plan/mysql_mssql_connect.md](plan/mysql_mssql_connect.md) | merge #1 |
| 3 | SP-21/mongo_redis_connect | R1 | N4, B3, F5, F6, F7 | RG-N4-01..02, RG-B3-01, RG-F5-01, RG-F6-01..03, RG-F7-01..02 | [plan/mongo_redis_connect.md](plan/mongo_redis_connect.md) | merge #2 (`multiDatabase`, `PROVIDERS`, `FLAT_PROVIDERS`) |
| 4 | SP-21/table_data_commit | R2 | N5, N6, N7, B4, F8, F9 | RG-N5-01..02, RG-N6-01..02, RG-N7-01, RG-B4-01..02, RG-F8-01..02, RG-F9-01 | [plan/table_data_commit.md](plan/table_data_commit.md) | merge #3 (`table_info` MySQL/SQL Server, `JsonDocumentList`) |
| 5 | SP-21/query_file_types | R5 | B5, F10 | RG-B5-01..02, RG-F10-01..03 | [plan/query_file_types.md](plan/query_file_types.md) | merge #4 (`Provider` 7 giá trị) |
| 6 | SP-21/mongo_shell_syntax | R7 (Q10) | N8 | RG-N8-01..02 | [plan/mongo_shell_syntax.md](plan/mongo_shell_syntax.md) | merge #5 |
| 7 | SP-21/sql_editor_hints | R7 | N9, N10, N11, B6, F11, F12 | RG-N9-01, RG-N10-01, RG-N11-01, RG-B6-01, RG-F11-01, RG-F12-01..03 | [plan/sql_editor_hints.md](plan/sql_editor_hints.md) | merge #6 (method mongosh để gợi ý) |
| 8 | SP-21/erd_view | R6 | F13, F14, F15 | RG-F15-01..04 | [plan/erd_view.md](plan/erd_view.md) | merge #7 (`schemaMetadata`, `GetSchemaMetadata`, `loadSchemaMetadata`) |
| 9 | SP-21/sql_mode_docs | R4 | D1, D2, D3, D4 | RG-D1-01, RG-D2-01 | [plan/sql_mode_docs.md](plan/sql_mode_docs.md) | merge #8 (tài liệu mô tả UI cuối) |

Tổng: 36 task (N 11, B 6, F 15, D 4), 65 kịch bản RG.

## 6. Thứ tự thực hiện (tuần tự, xong branch này mới sang branch sau)
Với từng branch theo bảng mục 5: tách branch từ `origin/SP-21/release` (git-flow) → task N → rust-tester (Docker `S3B_REQUIRE_DB=1` khi branch có test DB mạng) → task B → `go tool wails3 generate bindings -f "-tags=wailsgen" -clean=true -ts` → go-tester (test tạm, xoá sau khi chạy) → task F (branch 9: task D) → react-tester → verifier → code-reviewer → commit, push, PR vào `SP-21/release` (git-flow) → **chờ người dùng merge PR** → branch kế tiếp. Branch không có task của một lớp thì bỏ bước của lớp đó.

## 7. Rủi ro
| # | Rủi ro | Mức độ | Cách giảm thiểu |
|---|---|---|---|
| 1 | Sprint 36 task / 9 branch, mỗi branch chờ merge (vượt ngưỡng ~10 task) | high | Người dùng đã chọn làm đủ (Q1=B); branch độc lập theo thứ tự, có thể dừng sprint sau branch bất kỳ và chuyển phần còn lại sang sprint-22 |
| 2 | B3: OFFSET làm chậm trang sau của bảng SQLite rất lớn | medium | Đo trước/sau ở branch 1 (1.000.000 dòng); vượt ngưỡng ghi trong plan nhánh 1 thì verifier báo FAIL và planner xem lại |
| 3 | `elkjs` Worker (`elk-worker.min.js?url`) trên Vite 8 + WebView2 chưa xác minh | medium | F13 bắt buộc chạy thử trong `wails3 dev` và bản build; không tải được thì dừng báo planner |
| 4 | Thứ tự `AddFilter` quyết định bộ lọc mặc định của hộp thoại Open (docs Wails 403) | low | Đặt "All query files" đầu; test tay ghi vào report |
| 5 | `Bson::try_from(serde_json::Value)` ở bản `bson` đang khoá | low | docs.rs xác nhận API; không có thì N8 dừng báo planner |
| 6 | MongoDB standalone ghi một phần khi Commit lỗi giữa chừng | medium | DBW001 + nạp lại dữ liệu, bỏ thay đổi chờ; replica set dùng transaction |
| 7 | MySQL "Rows matched" đọc từ `info()` của `mysql_async` chưa xác minh | low | N6 dừng báo planner nếu crate không có |
| 8 | Kiểu nhị phân/ép kiểu PostgreSQL `CAST($n AS <type>)` với kiểu đặc biệt (enum, domain, mảng) | medium | Test Docker PG phủ enum, array, bytea, jsonb |
| 9 | 50.000 cột trong `SQLNamespace` làm popup chậm | low | Namespace dựng một lần (WeakMap), lang-sql lọc theo ngữ cảnh; test đo thời gian dựng |
| 10 | Virtualize chiều cao động `JsonDocumentList` nhảy cuộn | medium | `measureElement` + overscan; test 3 cỡ ở branch 3 |
| 11 | Ảnh tài liệu lệch UI nếu branch trước đổi nhãn sau khi viết | low | R4 làm cuối, nhãn chép từ locale của chính branch 9 |
| 12 | Dependency mới `@codemirror/lang-javascript` (Q12=A): lệch bản `@codemirror/state`/`view` sinh hai bản state (lỗi `Unrecognized extension value`) hoặc phình bundle chính | low | F12 bước 4 cài bản 6 tương thích, kiểm `bun.lock` chỉ một bản `@codemirror/state`/`view`; verifier kiểm package nằm trong chunk lazy của `SqlWorkspace` (checklist branch 7) |

## 8. Tiêu chí hoàn thành sprint
- [ ] Unit test FE đạt Branches (C1) và Lines ≥ 95% cho từng file đã đổi; mọi `RG` pass; test hồi quy Go (tạm) và `cargo test` (Docker `S3B_REQUIRE_DB=1`, 0 skip) qua.
- [ ] R1: tạo profile MySQL, MariaDB, SQL Server, MongoDB, Redis (TLS 6 chế độ, CA file) → Connect → cây mọi database; chạy query, Fetch all, Refresh, Loaded rows; MongoDB hiện document JSON, Redis kết quả RESP3; số đo trang 10.000 dòng Docker có trong report.
- [ ] R2: sửa/thêm/xoá dòng 6 DB (SQL + MongoDB) → Commit → toast thành công, nạp lại; lỗi → toast kèm thông báo DB và dòng gây lỗi, không ghi một phần (trừ MongoDB standalone có DBW001); xoá → hỏi kèm số dòng; SQLite read-only không Commit.
- [ ] R3: B3, P1, B4, B2, `closeAll`, Q6, Q8, `estimateSize` 6 list đã sửa; T3/T4/C2/P5 đóng (Q3) và ghi trong report.
- [ ] R4: README, user guide + PDF, ARCHITECTURE có phần SQL đủ 7 ngôn ngữ, ảnh có ghi chú.
- [ ] R5: Open/Save as/kéo thả `.sql`, `.js`, `.mongodb`, `.redis`, `.txt`; bộ lọc và tên mặc định theo provider; hành vi file sprint-20 giữ nguyên.
- [ ] R6: "View ERD" vẽ bảng + FK (nhiều cột, tự tham chiếu, khác schema) cho 5 DB SQL; tải lazy; số đo 200 bảng có trong report.
- [ ] R7: gợi ý theo dialect + schema/bảng/cột kèm kiểu; MongoDB collection/method (mongosh chạy được); Redis lệnh + cú pháp; nạp lại sau Refresh/DDL; lỗi nạp không toast.

## 9. Lệch `CLAUDE.md` / `docs/conventions/` cần người dùng cập nhật
- `docs/conventions/process.md` B3.5: quy trình tách branch không chờ PR trước merge; sprint-21 chờ merge từng PR (Q2=A). Người dùng quyết có ghi ngoại lệ vào `process.md` không.
- `docs/conventions/rust.md` mục hợp đồng FFI: thêm method `commit`, `schemaMetadata` và mã lỗi `readOnly`; MongoDB nhận thêm cú pháp mongosh (mô tả trong `command.rs` đổi theo).
- `requirement.md` R1 ghi mục tiêu hiệu năng ở "`CLAUDE.md` mục 8" (thực tế `rust.md`) và `test-env/docker-compose-db.yml` (thực tế `docker-compose.yml`) — chỉ là tham chiếu cũ trong yêu cầu, plan dùng file thực tế.

## 10. Lịch sử thay đổi
- 2026-12-03: tạo plan Pha 1 (CHỜ TRẢ LỜI Q1–Q11).
- 2026-12-03: áp trả lời Q1–Q11 (Q11 mâu thuẫn Q10 → thêm Q12); Pha 2: thêm mục 3 (quyết định mới), 4–9, 9 file `plan/<slug>.md` (N1–N11, B1–B6, F1–F15, D1–D4, 65 RG). Trạng thái chờ Q12 (chỉ F12 bước 4).
- 2026-12-03: áp trả lời Q12=A (thay Q11): MongoDB dùng `@codemirror/lang-javascript`, Redis chữ thường. Sửa: bảng câu hỏi (Q11 bỏ, Q12), mục 5 branch 7, mục 6, rủi ro #12; `plan/sql_editor_hints.md` F12 (bước 4, Phụ thuộc), dòng câu trả lời liên quan. Trạng thái SẴN SÀNG.
