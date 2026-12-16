# Plan sprint-21

- Trạng thái: SẴN SÀNG (branch 1–9 và 3b; N13 R-refactor ở branch 3); R10 (branch 3: N15, F19–F22) SẴN SÀNG (người dùng duyệt 2026-12-09, Q36–Q42 đã trả lời); R11 (branch 4: F23–F25) SẴN SÀNG (người dùng duyệt 2026-12-10; Q61=A, Q62=B, Q63=A); branch 7 `sql_editor_hints`: SẴN SÀNG (người dùng duyệt 2026-12-14, Q77=C, Q78), bắt đầu sau khi PR #72 merge (đã merge #73); branch 8 `erd_view`: SẴN SÀNG (bản viết lại, người dùng duyệt 2026-12-15, Q91)
- Cập nhật: 2026-12-14

## 0. Tóm tắt yêu cầu
- R1: Nối Go/FE cho 5 DB mạng còn lại (MySQL, MariaDB, SQL Server, MongoDB, Redis; PostgreSQL đã nối ở sprint-20): config theo provider + TLS 6 chế độ + `caFile`, `ConnectDb`, cây mọi database kiểu Navicat (Redis db số), kết quả MongoDB một cột JSON / Redis RESP3, Fetch all/Refresh/Loaded rows, đo `elapsedMs` trang 10.000 dòng với DB local.
- R2: Bật nút Commit tab Data: Rust sinh INSERT/UPDATE/DELETE theo dialect từ `ChangeSet`, một transaction, rollback khi lỗi, nạp lại sau khi xong, từ chối khi read-only.
- R3: Known issues low của sprint-19: P1, B3, B4 (R1), B2 + `closeAll` (#46), T3/T4/C2/P5 (R3), Q6/Q8 (R2), làm tròn `estimateSize` 6 list S3 cũ.
- R4: Tài liệu chế độ SQL (README, user guide + PDF, ARCHITECTURE) 7 ngôn ngữ, ảnh `shots.mjs`.
- R5: Open/Save/Save as/kéo thả file query cho 7 DB (`.sql`; `.js`, `.mongodb`; `.redis`, `.txt`), bộ lọc hộp thoại theo nhóm, tên mặc định theo provider, giữ mọi hành vi file của sprint-20.
- R6 (đổi 2026-12-15): ERD theo schema (5 DB SQL) trong **cửa sổ riêng nhiều tab**, bố cục kiểu Navicat, bằng `@xyflow/react` 13 + `elkjs` trong Web Worker; dữ liệu một lần gọi Rust; tạo khoá ngoại từ sơ đồ (4 DB, trừ SQLite).
- R7: Hint editor theo DB: dialect đúng loại, schema/bảng/view/cột kèm kiểu (một lệnh Rust dùng chung R6, cache FE), MongoDB collection + lệnh, Redis tên lệnh.
- R8 (thêm 2026-12-04, poll người dùng, ghi ở `logs/checkpoint.md`): nút Connect (PlugZap) ở thanh nút chế độ SQL (`SqlHeaderButtonGroup`, đang `notifyNoBackend`) mở modal kết nối giống S3 (`showConnectModal({mode:'connect'})`): nhập thông tin rồi kết nối ngay; thông tin nhập tay **luôn** lưu thành profile, mật khẩu chỉ lưu khi tick "Save password". Không làm: nút Import profile (FileUp), Export ở menu chuột phải (sprint-22).
- R9 (thêm 2026-12-07, người dùng, ghi ở `logs/checkpoint.md`): refactor `rust/src` để đường request còn 4 lớp `ffi` → `dispatch` → `actor::run<D: Driver>` → `impl Driver`; **không** đổi hành vi, hợp đồng JSON với Go; test Rust hiện có phải pass (chỉ sửa đường dẫn import/tên module, không đổi assert). Hướng người dùng chốt: bỏ `dispatch::call` (ffi tự `block_on`, giữ `catch_unwind`), gộp `route` + `drivers::request` vào `dispatch` (`ask`), một `run` generic thay 6 bản chép, trait `Driver` (future `Send` như `Cursor`), gộp `runtime.rs` + `registry.rs` thành `context.rs`, `spawn_actor` chung, giữ actor/mpsc/oneshot/cursor trên stack, thêm `rust/README.md`, không `dyn` ở đường nóng. Làm ở branch 3 (`mongo_redis_connect`, task N13).
- R10 (thêm 2026-12-08, người dùng, ảnh `r10-navicat-grid.png`, `r10-navicat-tree.png`; ghi ở `logs/checkpoint.md`): dữ liệu MongoDB (tab Data collection và kết quả tab SQL) có 3 chế độ xem **Grid** (mặc định) / **Tree** / **JSON**, nút chuyển ở góc dưới phải. Grid: field Document/Array có nút mở rộng thêm cột con cho cả cột (`_id.productId`, `tags.0`), bấm lại thu gọn, mở từng cấp. Tree: node theo document, thụt lề, cột kiểu bên phải. Tab Data: Grid và Tree sửa được (ô, thêm/xoá document, thêm field ở Tree, xoá field ở Grid/Tree (Q41=B), Rollback, đánh dấu thay đổi), nút mở rộng cột có ở cả tiêu đề và trong ô (Q39=C), JSON chỉ xem, Commit khoá tới branch 4; tab SQL: chỉ xem. Rust phát canonical Extended JSON. Làm ở branch 3 trước khi merge PR #67 (Q31–Q35).
- R11 (thêm 2026-12-10, người dùng, ảnh Navicat; ghi ở `logs/checkpoint.md`): ô đang sửa của cột ngày/giờ trong lưới tab Data có nút "..." ở cuối ô, mở hộp chọn ngày giờ (lịch tháng có điều hướng tháng và Today, ô giờ HH:mm:ss, OK/Cancel). Phạm vi Q59: `date`, `time`, `datetime`/`datetime2`/`datetimeoffset`/`smalldatetime`/`timestamp(tz)`/`time(tz)` của 5 DB SQL, hộp chỉ lịch hoặc chỉ giờ tuỳ kiểu, SQLite chỉ khi khai báo `DATE`/`DATETIME`/`TIMESTAMP`; Q60: ô BSON Date của MongoDB ở Grid và Tree, ghi `$date`. Làm trong branch 4, thêm vào PR #69 (Q57), dùng `@mantine/dates` (Q58).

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
- R6: chưa có mã ERD; `@xyflow/react` đã cài (13.1.0, kiểm 2026-12-15), chưa ai import; `elkjs` chưa có; không có lệnh Rust lấy cột + PK + FK cả schema; node `schema` của cây không có `data-*` cho menu ([DbTreeRow.tsx:87-88](frontend/src/pages/sql/navbar/DbTreeRow.tsx)). API `@xyflow/react` 13 và `elkjs` worker trên Vite 8/WebView2: chưa xác minh.
- R7: [SqlEditor.tsx:11,28-30,97-103](frontend/src/pages/sql/components/sqlEditor/SqlEditor.tsx) chỉ `postgresql|sqlite`; `@codemirror/lang-sql` 6.10.0 có `MSSQL`, `MySQL`, `MariaSQL`; [SqlTabDetail.tsx:23-24,60-67](frontend/src/pages/sql/components/SqlTabDetail.tsx) `toNamespace` cột luôn `[]`, tên bảng không có schema. `SQLNamespace` nhận `Completion` có `detail` (kiểu cột) và `SQLConfig.defaultSchema` (lang-sql index.d.ts:125-162, điều tra bổ sung #1 mục 7). `@codemirror/lang-javascript`, `lang-json`, `elkjs` chưa cài.
- R8 (investigation.md "Điều tra bổ sung #2 (2026-12-04): nút Connect SQL", mục 2.1–2.3, gọi tắt **IB2**): nút Connect gọi `notifyNoBackend` ([SqlHeaderButtonGroup.tsx:26](frontend/src/pages/sql/navbar/SqlHeaderButtonGroup.tsx)); `ConnectDb` chỉ nhận `DbProfileRefInput{ProfileId, Database}` ([db_profile_input.go:38-42](models/db/db_profile_input.go)) và `connect` lấy mật khẩu từ `profile.Secret` đã lưu ([submodule_conn_mng.go:140-144,190-240](internal/modules/db/submodule_conn_mng.go)) — không có đường mang mật khẩu nhập tay; `DbProfileModal` chỉ lưu, không connect, không có ô Save password, luôn gửi `secret` ([dbProfileSchema.ts:129](frontend/src/pages/sql/modals/dbProfile/dbProfileSchema.ts)); `saveDbProfile` trả `boolean`, không trả id ([dbProfileStore.ts:143-154](frontend/src/pages/sql/stores/dbProfileStore.ts)). Mẫu S3: Go probe trước, lỗi thì không lưu, thành công mới `CreateProfile` rồi giữ kết nối theo id mới, secret chỉ lưu khi `SavePassword` ([submodule_connection_mng.go:112-148](internal/modules/bucket/submodule_connection_mng.go)); S3 có thêm chế độ `manualconnect` để nhập secret chưa lưu khi kết nối profile có sẵn ([ConnectModal.tsx:74-80](frontend/src/pages/s3/modals/connect/ConnectModal.tsx)). `ConnectModal` S3 không dùng lại được cho DB (IB2 2.3).
- R10 (`investigation-5.md`, gọi tắt **IB5**; Go không chạm): Mongo rẽ nhánh sang `JsonDocumentList` ở [SqlResultPanel.tsx:46,67-76,106-126](frontend/src/pages/sql/components/sqlResult/SqlResultPanel.tsx) và [TableDataView.tsx:31,114-152,181-201](frontend/src/pages/sql/components/tableStructure/TableDataView.tsx) (Mongo ẩn nút sửa, nhưng `useTableEdits` đã chạy cho mọi provider); `DataGrid` virtualize hàng + cột, độ rộng/chọn/sửa theo **chỉ số cột** (IB5 5.1 dòng "Bẫy"); `useTableEdits` giữ giá trị chuỗi theo `(hàng, cột)`, `getChangeSet` chưa ai gọi; Rust ghi document **relaxed**: Int32/Int64 cùng là số JSON, Date ISO ([ejson.rs:120-129,198-230](rust/src/drivers/mongodb/ejson.rs)) — không phân biệt Int32/Int64, Int64 > 2^53 mất chính xác khi FE `JSON.parse`; không có component cây/chế độ xem dùng lại (IB5 5.1). Hướng ghi của `command.rs` với số có thẻ canonical: chưa xác minh (IB5 5.2).
- R11 (`investigation-6.md`, gọi tắt **IB6**; Go/Rust không chạm): kiểu cột đã về FE nhưng bị bỏ ở [dbObjectSource.ts:317-322](frontend/src/pages/sql/utils/dbObjectSource.ts) (`columns.map(c => c.name)`), tên kiểu từng driver và định dạng chuỗi ngày ở IB6 6.1; editor ô là `<input>` riêng ở 3 nơi ([DataGrid.tsx:350-364](frontend/src/components/display/dataGrid/DataGrid.tsx), [MongoGrid.tsx:375-396](frontend/src/components/display/mongoView/MongoGrid.tsx), [MongoTree.tsx:262-275](frontend/src/components/display/mongoView/MongoTree.tsx)); blur editor lưu và đóng ([useGridEdit.ts:210-213](frontend/src/components/display/dataGrid/useGridEdit.ts)) nên nút trong ô phải chặn `mousedown` như `onMouseDownToggle` ([MongoGrid.tsx:39-42](frontend/src/components/display/mongoView/MongoGrid.tsx)); Mongo Date hiện ISO UTC có ms ([mongoValue.ts:122-132](frontend/src/components/display/mongoView/mongoValue.ts)) và `parseInput(text,'Date')` đã ghi `$date` canonical (:215-218); modal nặng nạp lazy qua `lazyModals.ts`; `@mantine/dates` chưa cài (npm 9.9.0, peer `@mantine/core`/`hooks` 9.9.0 = bản đang cài, `dayjs >=1`, `react ^19.2`; đã tra npm + mantine.dev 2026-12-10).
- Hiện trạng bổ sung (điều tra bổ sung #1): `hold` ([common.rs:321-384](rust/src/drivers/common.rs)) nhả cursor khi có lệnh khác tới connection; MongoDB `authSource` cố định `admin`, `database` rỗng → `admin` ([mongodb/mod.rs:91-120](rust/src/drivers/mongodb/mod.rs)); Redis `database` phải là số ≥ 0 ([redis/mod.rs:69-104](rust/src/drivers/redis/mod.rs)); MySQL/SQL Server chưa có quote định danh, `table_info`; Mongo chưa có `ClientSession`/transaction, ghi theo `_id` khả thi bằng lệnh `insert/update/delete` (`Kind::Write`); `errorCodeMessage` map `invalidRequest`→DBE001 … `tableNotFound`→DBE007, còn lại→DBE008 ([submodule_native_mng.go:224-277](internal/modules/db/submodule_native_mng.go)).

### 1.2 Bảng tác động (symbol đang có bị sửa)
Cột "Yêu cầu" ánh xạ sang branch ở mục 5: R3 → `known_issues_low`; R1 → `mysql_mssql_connect`, `mongo_redis_connect`; R2 → `table_data_commit`; R5 → `query_file_types`; R7 → `mongo_shell_syntax`, `sql_editor_hints`; R6 → `erd_view`; R4 → `sql_mode_docs`. Symbol mới thêm ở Pha 2 (không có nơi gọi cũ): `Cmd::Commit`, `Cmd::SchemaMetadata`, `CommitTableChanges`, `GetSchemaMetadata`, `sqlHintStore`, `JsonDocumentList`; branch 8: `Cmd::CreateForeignKey`, `CreateForeignKey`, `OpenErd`, `TakeErdRequests`, `erdStore`, `ErdApp`.

| Symbol | Vị trí | Loại thay đổi | Nơi gọi (trực tiếp → gián tiếp) | Test sẵn có | Rủi ro | Yêu cầu |
|---|---|---|---|---|---|---|
| `Cmd::supported_by`, `route` | rust/src/drivers/mod.rs:76, dispatch.rs:31-63 | hành vi (bật lệnh cho 4 driver, thêm `Cmd` mới) | `request` → FFI `s3b_call` → Go `callNative` | `rust/tests/unit/dispatch.rs`, `rust/tests/dispatch_open.rs` | trung bình | R1, R2, R7 (R6) |
| actor `SchemaTree/TableInfo/TableRows/ListDatabases` (mysql, sqlserver, mongodb, redis) | actor.rs (mục 1.1) | hành vi (`unsupported` → cài thật) | `drivers::request` → Go `schemaTree`... → handler → `dbObjectSource.ts` | `rust/tests/unit/drivers/{mysql,mongodb,redis,sqlserver}/actor.rs` (đang assert `unsupported`, phải đổi theo plan) | trung bình | R1 |
| `tls::install_provider`, `tls::provider` | rust/src/drivers/tls.rs:46-57 | chỉ nội bộ (thêm `#[allow(deprecated)]`, P-01) | investigation.md bổ sung #2 mục 5 | bổ sung #2 mục 6 | thấp | R1 (branch 2, N12, RG-N12-01) |
| SQLite `table_rows` / `hold` | sqlite/actor.rs:119-126, common.rs | hành vi (tuỳ Q8) | `TableRows` → Go `openTableRows`/`fetchRows` → `useTableRows` | `rust/tests/sqlite_cursor.rs`, `rust/tests/unit/drivers/sqlite/actor.rs` | cao (đường đọc dòng) | R3 (B3) |
| `first_statement` / cắt `MAX_ERROR_SQL` | sqlite/split.rs:40-71 | chỉ nội bộ | `actor::execute` → `ExecuteSql` | `rust/tests/unit/drivers/sqlite/split.rs` | thấp | R3 (Q8) |
| `profileParams`, `validateConfig`, `prepare` | submodule_conn_mng.go:124; submodule_profile_mng.go:82,126 | hành vi (thêm provider; sqlite bỏ secret) | `connect` → `ConnectDb`; `saveDbProfile` → `Create/UpdateDbProfileById` → `DbProfileModal` | không (Go test tạm) | trung bình | R1, R3 (Q6) |
| `connect`, `dbName`, `tabConnOf`, `dbConnOf`, `listDatabases`, `openDatabase`, `closeDatabase`, `closeAll` | submodule_conn_mng.go (mục 1.1) | hành vi | `submodule_query_mng.go`, `module.go` → `ExecuteSql`, `OpenTableRows`, `FetchRows`, `OpenDatabase`, `CloseDatabase`, `DisconnectDb` | không | cao (race đã sửa ở #46/#58) | R1, R3 (B2, closeAll) |
| `ChooseSqlFiles`, `ChooseSqlSavePath`, `ChooseSqlSavePathInput`, `buildSqlFilesDropped`, `chooseFiles`, `chooseSavePath` | db_handler.go:139-147; sql_file_input.go:4; submodule_sql_file_mng.go:48-96,183-195 (đối chiếu 2026-12-10) | chữ ký + hành vi | `sqlTabStore.openFilesDialog`/`runSave`; listener `WindowFilesDropped` → `SqlWorkspace` | FE `sqlTabStore.file.test.ts`, `sqlTabStore.encoding.test.ts`, `SqlTabActionBar.file.test.tsx`, `SqlWorkspaceFiles.test.tsx` | trung bình | R5 |
| `Provider`, `PROVIDER_LABEL_KEY`, `loginDatabase` | dbProfileStore.ts:13,17,60 | chữ ký (union rộng hơn) | `DbProfileItem`, `DbProfileModal`, `dbProfileSchema`, `SqlTabDetail`, `dbTreeStore` → `DbProfiles`/`SqlWorkspace` | `stores/dbProfileStore.test.ts`, `navbar/DbProfileItem.test.tsx`, `modals/dbProfile/*.test.ts(x)`, `components/SqlTabDetail*.test.tsx` | trung bình | R1 |
| `loadTree`, `loadDbSchemas`, `openDatabase`, `openTreeProfile` (store) | dbTreeStore.ts:87,123,203,262 | hành vi | `DbProfiles` effect, menu | `stores/dbTreeStore.test.ts`, `navbar/DbProfiles*.test.tsx` | trung bình | R1, R3 (B4), R7 |
| `buildTreeNodes`, `buildDatabaseNodes`, `NodeKind`, `listTableNames` | dbObjectSource.ts:22,93,113,144 | hành vi | `dbTreeStore.rebuild` → `DbProfiles`/`DbTreeRow`; `SqlTabDetail` | `utils/dbObjectSource.test.ts`, `navbar/DbTreeRow.test.tsx` | trung bình | R1, R7 |
| `DbTreeRow`, `onContextMenuRows`, `flattenTreeData` dùng ở `DbProfiles` | DbTreeRow.tsx:36-110; DbProfiles.tsx:150-161,220-224,307-394 | hành vi/hiệu năng | `DbProfiles` | `navbar/DbTreeRow.test.tsx`, `DbProfilesTree.test.tsx`, `DbProfiles.test.tsx` | trung bình | R3 (P1), R1, R6 |
| `PROVIDER_DIALECT`, `toNamespace`, `SqlDialect`, `getLanguage` | SqlTabDetail.tsx:21,23; SqlEditor.tsx:11,28-30 | chữ ký + hành vi | `SqlTabDetail` → tab SQL; `sqlFormat.ts:7 dbTypeToDialect` | `SqlTabDetail*.test.tsx`, `SqlEditor.test.tsx`, `utils/sqlFormat.test.ts` | trung bình | R1, R7 |
| `useTableEdits`/`getChangeSet`, `TableDataView` (Commit), `useTableRows` | useTableEdits.ts:34,119; TableDataView.tsx:29,123 | hành vi | `TableStructureDetail` → `SqlTabPage` | `hooks/useTableEdits.test.ts`, `tableStructure/TableDataView.test.tsx`, `TableStructureDetail.data.test.tsx`, `hooks/useTableRows.test.tsx` | trung bình | R2 |
| `SqlResultPanel` / `DataGrid` | sqlResult/SqlResultPanel.tsx; DataGrid.tsx:98,109 | hành vi (MongoDB JSON; làm tròn estimateSize) | tab SQL, tab Data | `sqlResult/*.test.tsx`, `dataGrid/DataGrid*.test.tsx` | trung bình | R1, R3 |
| `estimateSize` các list S3 | ConnectionProfiles.tsx:217, BucketListView.tsx:237, ObjectListView.tsx:236, UploadFileList.tsx:178, HistoryModal.tsx:153 | chỉ nội bộ | các page S3 | test cùng tên trong `frontend/src/test/pages/s3/**` | thấp | R3 |
| `attach`, `removeProfile`, `openDatabase`, `closeDatabase` (Go) | internal/modules/db/submodule_conn_mng.go:246,271,602,674 | hành vi (phát `db:connection-changed`) | `ConnectDb`, `ConnectDbWithInput`, `DisconnectDb`, `DeleteDbProfile`, `OpenDatabase`, `CloseDatabase` | không (Go test tạm) | trung bình | R6 (RG-B9-01) |
| `main()`, `backgroundColour` | main.go:65,140 | hành vi (`Name: "main"`, đóng cửa sổ ERD theo) | khởi động app | không | trung bình | R6 (RG-B10-01) |
| `main.tsx`, `App`, `MainLayout`, `SqlWorkspace` | frontend/src/main.tsx; App.tsx; components/layouts/MainLayout.tsx; pages/sql/SqlWorkspace.tsx | hành vi (rẽ nhánh cửa sổ ERD, nghe event mới) | khởi động, đổi chế độ, kéo thả file | test cùng tên | trung bình | R6 (RG-F26-01..02, RG-F15-03) |
| `DbTreeRow`, `DbProfiles` (menu chuột phải) | navbar/DbTreeRow.tsx; DbProfiles.tsx | hành vi (mục "View ERD") | `SqlNavbar` | `navbar/*.test.tsx` | thấp | R6 (RG-F15-01) |
| `SqlHeaderButtonGroup` (nút Connect) | SqlHeaderButtonGroup.tsx:26 | hành vi (toast no-backend → mở modal) | IB2 2.3 dòng 1 | `SqlHeaderButtonGroup.test.tsx:40-48` (đổi theo R8), :31-38, :50-91 giữ | thấp | R8 (RG-F18-01) |
| `DbProfiles.onClickConnect` | DbProfiles.tsx:89-96 | hành vi (profile mạng `hasSecret=false` → mở modal Connect, Q16) | IB2 2.1 dòng 2 | `DbProfiles.test.tsx:155-163,372-379` (chỉ đổi chuẩn bị) | trung bình | R8 (RG-F18-02, RG-F18-03) |
| `DbProfileModal`, `dbProfileSchema` (`DbProfileForm`, thêm `toConnectDbInput`) | DbProfileModal.tsx:104,223-230,296-303; dbProfileSchema.ts:21-34,115 | hành vi (thêm chế độ connect; tạo/sửa giữ nguyên) | IB2 2.3 dòng 2–3; IB2 2.3 "File ảnh hưởng" | `DbProfileModal.test.tsx`, `dbProfileSchema.test.ts` | trung bình (branch 3 cũng sửa) | R8 (RG-F16-02, RG-F17-01..02) |
| `dbProfileStore` (thêm `connectWithInput`; `saveDbProfile`/`connectDbProfile` không đổi) | dbProfileStore.ts:143,187 | chỉ thêm | IB2 2.3 dòng 4 | `dbProfileStore.test.ts:201-259,290-405` | thấp | R8 (RG-F16-01) |
| `submoduleConnMng.connect`, `profileParams` (tách `configParams`, `attach`; hành vi theo profile id giữ nguyên) | submodule_conn_mng.go:121-148,190-240 | chỉ nội bộ | IB2 2.2 | không (Go test tạm) | trung bình (race `mains`) | R8 (RG-B7-01..02) |
| `create`, `prepare`, `validateConfig`, `seal` (gọi lại, không sửa) | submodule_profile_mng.go:96-210 | không đổi | IB2 2.2 | không (Go test tạm) | thấp | R8 (RG-B7-03) |
| `dispatch::call` (bỏ, `ffi::call` thay), `route`, `drivers::open/close/request` (chuyển vào `dispatch`, `request` → `ask`) | dispatch.rs:24-108; drivers/mod.rs:151-215 | chỉ nội bộ (vị trí); panic trong handler vẫn JSON `internal` | investigation IB3 §3.1, §3.3 dòng 1–4 | IB3 §3.2, §3.7 (`ffi_protocol.rs`, `ffi_uninit.rs`, `dispatch_open.rs`, `unit/dispatch.rs`) | cao (mọi request đi qua) | R9 (RG-N13-01, 03, 04) |
| `runtime::{init,get}`, `registry::*` (gộp vào `context.rs`, API `Registry` giữ) | runtime.rs, registry.rs | chữ ký đường dẫn (module đổi tên) | IB3 §3.3 dòng `runtime`, `registry`, `CancelSignal`, `Interrupt` | IB3 §3.7 (`unit/registry.rs`, `ffi_protocol.rs`, `dispatch_open.rs`, `unit/drivers/*`) | trung bình (race huỷ) | R9 (RG-N13-05) |
| `Cmd::supported_by` (giữ tên, thân đọc `Driver::METHODS`) | drivers/mod.rs:89-131 | chỉ nội bộ | IB3 §3.3 dòng `supported_by` | `unit/drivers/mod.rs`, `dispatch_open.rs:598-660` | trung bình | R9 (RG-N13-04) |
| 6 `<db>::actor::run` (bỏ, thay `drivers::actor::run<D>` + `impl Driver`), 6 `open` (dùng `spawn_actor`), `NoInterrupt` ×3 | IB3 §3.4, §3.5 | hành vi giữ (D1–D13 ánh xạ vào hook); D2, D7 thống nhất (mục 3) | IB3 §3.4 | IB3 §3.7 (unit actor 6 driver, test tích hợp DB) | cao (đường request, huỷ) | R9 (RG-N13-02, 05–08) |
| `ejson::value_at`, `double`, `date` (relaxed → canonical, R10/Q33) | rust/src/drivers/mongodb/ejson.rs:120-230 | hành vi (chuỗi document MongoDB đổi dạng số/ngày) | `mongodb/actor.rs` `execute`/`table_rows`/`fetch` → Go → `SqlResultPanel`/`TableDataView` (IB5 5.2) | `rust/tests/unit/drivers/mongodb/ejson.rs`, `rust/tests/mongo*.rs`, `unit/drivers/mongodb/actor.rs` (IB5 5.5) | trung bình | R10 branch 3 (N15, RG-N15-01..02) |
| `ResultGrid` (Mongo), `TableDataView` (Mongo hiện nút sửa), `JsonDocumentList` (format canonical, hiện trạng thái sửa) | SqlResultPanel.tsx:46-126; TableDataView.tsx:31,114-201; JsonDocumentList.tsx:16-110 | hành vi (Mongo mặc định Grid) | IB5 5.1 dòng 1–3 (`SqlTabDetail.tsx:293`, `TableStructureDetail.tsx:146`) | IB5 5.5 (`SqlResultPanel.test.tsx:219-`, `TableDataView.test.tsx:408-`, `JsonDocumentList.test.tsx`) | trung bình | R10 branch 3 (F22, RG-F22-01..04, RG-F19-01) |
| `useTableEdits` (thêm `setCellValues`; `setCell`/`setCells`/change set không đổi, Q42=A) | useTableEdits.ts:47-84 | chỉ thêm | dòng R2 `useTableEdits` ở trên; nơi gọi mới: `TableDataView` (`onSetDocs`) | `hooks/useTableEdits.test.ts` (case cũ giữ, chỉ thêm case) | thấp | R10 branch 3 (F22 bước 5a, RG-F22-04) |
| `sqlite::open` (bật WAL sau kiểm `schema_version`, rủi ro #20) | rust/src/drivers/sqlite/mod.rs:59-95 | hành vi (journal mode của file người dùng: `DELETE` → `WAL` khi connection không read-only) | IB4 §4.2 dòng `BUSY_TIMEOUT`, `open` | IB4 §4.2 (`sqlite_cursor.rs`, `sqlite_table_rows.rs`, `sqlite_exec.rs`, `dispatch_open.rs`, `unit/drivers/sqlite/actor.rs`) | trung bình (ghi vào file người dùng) | R2 branch 4 (N14, RG-N14-01..04) |
| `openTableRows`/`TableRows`, `useTableRows` (`RowsState`) (thêm `columnTypes`, `columns` giữ `string[]`) | dbObjectSource.ts:314-322; useTableRows.ts:6,43 | chỉ thêm field | IB6 6.5 dòng `openTableRows`, `TableRows` | `useTableRows.test.tsx`, test `dbObjectSource`, `TableDataView.test.tsx` | thấp | R11 (branch 4, RG-F23-04) |
| `GridEdit` (thêm `picker?`), `useGridEdit` (thêm `pickable`, `onClickPicker`, `keepEditorFocus`), `DataGrid` ô đang sửa | useGridEdit.ts:31,64,216; DataGrid.tsx:350-364,390-405 | hành vi (nút trong ô sửa khi có `picker`) | IB6 6.5 dòng `DataGridProps`, `useGridEdit`, `renderRow`; 6.6 dòng `SqlResultPanel` | `dataGrid/{DataGrid,DataGridEdit,useGridEdit}.test*`, `SqlResultPanel*.test.tsx`, `TableStructureDetail*.test.tsx` | trung bình | R11 (RG-F23-01..03) |
| `MongoGrid` (`cellEdit`, ô sửa), `MongoTree` (`editing`, `MongoTreeRow`) | MongoGrid.tsx:176,375-396; MongoTree.tsx:194-290,383,493-538 | hành vi (nút ở ô Date) | IB6 6.3, 6.6 dòng MongoGrid/MongoTree | `mongoView/{MongoGrid,MongoTree}.test.tsx` | trung bình | R11 (RG-F23-05, 06, 08) |
| `TableDataView` (`edit.picker`), `lazyModals` (thêm `showDateTimePickerModal`) | TableDataView.tsx:34,67-79; lazyModals.ts | chỉ thêm | IB6 6.5 dòng `GridEdit.labels` | `TableDataView.test.tsx` | thấp | R11 (RG-F23-07) |
| `mongodb::command::parse`, `HINT`, `syntax_message` (tách `line_col`) | mongodb/command.rs:67-159 (không đổi từ 512519a tới 7d4f6fd) | hành vi (rẽ nhánh mongosh N8; đường JSON đọc `Value` N20, Q47) | `actor::execute` của MongoDB (doc command.rs:3; investigation.md dòng 557) → `dispatch::ask` → FFI | `rust/tests/unit/drivers/mongodb/command.rs`, `rust/tests/mongo.rs` | trung bình | R7, Q47 (RG-N8-01..02, RG-N20-01..02) |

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
| Refactor đường request `s3b_db` (R9) | Rust | chỉ chạm `rust/src`, Go/FE không đổi (hợp đồng JSON giữ) |
| Ghi kiểu BSON vào chuỗi document (R10, Q33) | Rust | chỉ Rust thấy kiểu BSON gốc; Go chuyển nguyên chuỗi |
| Tập cột Grid, cây Tree, hiển thị/sửa theo đường dẫn (R10) | FE | dữ liệu đã nằm ở FE (trang 10.000 document), thao tác tương tác theo khung hình, không round trip |
| Nhận diện cột ngày giờ, đọc/ghi chuỗi ngày, hộp chọn (R11) | FE | kiểu cột đã có ở FE, một ô mỗi lần, Commit vẫn đi đường R2 (IB6 đầu file) |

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
| Q15 | R8: modal Connect DB có nút "Test connection" như S3 không (backend DB chưa có đường thử rồi đóng, không lưu) | A: không có, chỉ Cancel + Connect<br>B: có, Go mở thử rồi đóng, không lưu profile | A | B (2026-12-04): có Test connection, Go mở thử rồi đóng, không lưu profile |
| Q16 | R8: profile DB mạng lưu **không** mật khẩu, lần sau bấm Connect trong danh sách profile | A: mở modal Connect điền sẵn profile để nhập mật khẩu (như S3 `manualconnect`), không tạo profile mới<br>B: giữ như hiện nay: kết nối bằng mật khẩu rỗng, DB cần mật khẩu thì báo DBE016; muốn lưu mật khẩu thì sửa profile | A | A (2026-12-04): mở modal Connect điền sẵn, không tạo profile mới, tick Save password thì lưu luôn |
| Q17 | R8: ô "Save password" khi mở modal Connect | A: không tick sẵn (mật khẩu chỉ lưu khi người dùng chủ động tick)<br>B: tick sẵn (giống tạo profile hiện nay luôn lưu mật khẩu) | A | A (2026-12-04) |
| Q26 | Rủi ro #20 (SQLite `database is locked` khi tab khác giữ cursor Execute), hướng sửa (IB4 §4.3) | A: bật WAL khi mở<br>B: Execute đọc theo trang OFFSET<br>E: nhả cursor khi rảnh<br>F: giữ, báo rõ | A | A (2026-12-08): chỉ khi file chưa WAL và connection không read-only (Q5) |
| Q27 | Làm ở branch nào | branch 3 / branch 4 | 4 | 4 (2026-12-08): `SP-21/table_data_commit`, task N14 |
| Q28 | Test và đo | có / không | có | có (2026-12-08): RG "tab SQL giữ cursor + ghi connection khác", "cursor + Commit"; `sqlite_perf` trước/sau |
| Q29 | N14: không bật được WAL (file/media chỉ đọc, file đang bị tiến trình khác đọc, `-wal` không tạo được) | A: im lặng, giữ mode cũ<br>B: kết nối được nhưng toast cảnh báo<br>C: báo lỗi, không kết nối | A | A (2026-12-08): im lặng giữ như cũ |
| Q30 | N14: file trên share mạng UNC (`\\server\share\x.db`) — WAL không an toàn khi nhiều máy cùng mở | A: bỏ qua WAL với đường dẫn UNC<br>B: bật WAL cả UNC | A | A (2026-12-08): bỏ qua WAL với `\\` hoặc `//` |
| Q31 | R10 làm ở đâu | A: branch 3 trước khi merge PR #67<br>B: branch mới | A | A (2026-12-08) |
| Q32 | R10 ranh giới với Commit branch 4 (IB5 5.3) | A: branch 3 làm 3 chế độ + trạng thái sửa, Commit khoá; branch 4 lệnh commit + nối<br>B: branch 3 chỉ xem<br>C: kéo Commit Mongo sang branch 3 | A | A (2026-12-08) |
| Q33 | Nguồn kiểu BSON cho cột kiểu và sửa không đổi kiểu | A: Rust phát canonical EJSON, FE hiện gọn ở JSON<br>B: giữ relaxed, FE suy kiểu<br>C: Rust thêm trường kiểu | A | A (2026-12-08) |
| Q34 | Array trong Grid/Tree | A: cột `tags.0`, `tags.1`…; Tree "(Array) N Items"<br>B: chỉ mở ở Tree | A | A (2026-12-08) |
| Q35 | Lưới Mongo | A: component riêng, không sửa `DataGrid`<br>B: sửa `DataGrid` | A | A (2026-12-08) |
| Q36 | R10 sửa ô Document/Array (ô "(Document) N Fields") ở Grid/Tree tab Data | A: chỉ sửa ô lá; muốn sửa field con thì mở rộng cột/node<br>B: cho sửa cả ô lồng dạng JSON | A | A (2026-12-09) |
| Q37 | R10 chế độ xem đã chọn nhớ ở đâu | A: riêng từng tab Data/kết quả, về Grid mỗi lần mở tab hoặc chạy lệnh mới<br>B: chung mọi tab trong phiên app<br>C: lưu vào Settings | A | A (2026-12-09) |
| Q38 | R10 tập cột Grid khi document khác nhau | A: hợp khoá của mọi document đã tải, cột mới nối cuối khi tải thêm trang<br>B: chỉ 1.000 document đầu | A | A (2026-12-09) |
| Q39 | R10 vị trí nút mở rộng cột Document/Array ở Grid | A: trong ô tiêu đề cột, luôn thấy<br>B: trong ô (như ảnh Navicat)<br>C: cả hai | A | **C** (2026-12-09): nút ở tiêu đề cột và trong ô của hàng đang chọn/hover (như Navicat); bấm ở đâu cũng mở/thu gọn cột con cho cả cột |
| Q40 | R10 kiểu khi sửa ô | A: giữ kiểu BSON của ô; ô thiếu field/Null/document mới theo kiểu đầu tiên của cột; sai định dạng → không đổi + toast<br>B: suy kiểu từ chữ gõ | A | A (2026-12-09) |
| Q41 | R10 thêm/xoá field trong document (nút "+" của Navicat) | A: không làm (field mới tạo bằng cách gõ vào ô của cột có sẵn)<br>B: thêm nút "+" ở Tree và mục xoá field | A | **B** (2026-12-09): thêm field (tên + kiểu) và xoá field, là thay đổi chưa Commit, Rollback được (Q32) |
| Q42 | R10 thao tác hàng loạt Mongo (Set NULL/Delete/Delete field cả cột) đang O(n²): mỗi hàng một `onSetCell` (~2 s với 10.000 document, ~12 s với 25.000) — review 026 P1 | A: thêm `setCellValues(values, col)` vào `useTableEdits.ts` (một lần cập nhật nhiều hàng), `TableDataView` truyền `onSetDocs` → `MongoDocumentView` → `useMongoDocs`; nới quy định "không sửa `useTableEdits.ts`" chỉ cho hàm này<br>B: giữ nguyên, ghi rủi ro | A | A (2026-12-09) |
| Q47 | Đường nhập MongoDB `command.rs` (tab SQL, JSON runCommand) đổi số nguyên âm trơn như `-7` thành Int64 trong khi `7` thành Int32 — log `mongo_redis_connect/021-rust-tester` | sửa ở branch 4 (N7) / sửa ở branch 6 | — | **Sửa ở branch 6** `mongo_shell_syntax` (2026-12-09), không trong N7 → task N20 |
| Q49 | Branch 4: huỷ Commit SQLite khi đang chờ khoá ghi (connection khác giữ `BEGIN IMMEDIATE`) chỉ trả `cancelled` sau ~5,5 s (hết `busy_timeout`) — log `table_data_commit/006-rust-tester` | A: chấp nhận độ trễ<br>B: trả `cancelled` ngay | — | **B** (2026-12-09): chỉ Commit SQLite, Execute giữ như cũ → task N5b |
| Q50 | Branch 4: SQL Server ghi NULL vào cột varbinary/binary/image bị từ chối (Msg 257/206) — log `009-rust-tester` | A: sửa trong branch (bind NULL theo kiểu cột)<br>B: để sau | A | A (2026-12-09) → task N6b |
| Q51 | Branch 4: SQL Server `"2.0"` vào cột INT (và WHERE gốc `"1.0"`) lỗi Msg 245 | A: chấp nhận failure sạch<br>B: Rust bind/CAST theo kiểu cột như PostgreSQL | A | **B** (2026-12-09): `2.0` vào INT phải ghi được → task N6b (cách làm: §3 quyết định N6b, không dùng CAST); người dùng xác nhận cách làm (2026-12-09): không CAST, bỏ phần lẻ toàn số 0 cho SET + WHERE, NULL bằng từ khoá |
| Q52 | Branch 4 (mở rộng phạm vi, không chặn): PostgreSQL `CAST('2.0' AS integer)` cũng lỗi "invalid input syntax", nên tab Data PG sửa ô INT thành `2.0` vẫn failure. Áp chuẩn hoá số nguyên của N6b cho PG? | A: chỉ SQL Server như Q51<br>B: thêm PostgreSQL | A | **B** (2026-12-09): cùng chuẩn hoá cho cột `smallint`/`integer`/`bigint` của PG, `2.5` vẫn lỗi, kèm test Docker PG → N6b |
| Q53 | Branch 4 review 018 B1: PostgreSQL Commit `CAST($n AS varchar(5))` cắt im lặng giá trị quá dài (toast thành công, lưu `abcde`) | A: bỏ CAST, tham số text format<br>B: giữ CAST, bỏ độ dài của kiểu cắt chuỗi<br>C: giữ, ghi rủi ro | A | **B** (2026-12-10) → N16; phạm vi kiểu: §3 quyết định N16 |
| Q54 | Branch 4 review 018 B2: SQLite cột không khai báo kiểu không khớp WHERE (`5 = '5'` sai), SET đổi số thành text | A: giá trị dạng số dùng `CAST(? AS NUMERIC)`<br>B: giữ, ghi rủi ro | A | A (2026-12-10) → N17; phạm vi: §3 quyết định N17 |
| Q55 | Branch 4 review 018 T1: nhánh transaction MongoDB chưa có test tự động | A: container replica set 1 node trong `test-env/` + test tự động<br>B: chỉ kiểm tay VF-TDC-M1 | A | A (2026-12-10) → E1 (session chính) + case T1 |
| Q56 | Branch 4 review 018 mục thấp Q1 (toast lặp thông báo DB), Q2 (SQL Server không ROLLBACK khi COMMIT lỗi), Q3 (bảng không PK có cột không so sánh được) | sửa / để sau | — | (2026-12-10) sửa Q1 → B8, Q2 → N19; Q3 chỉ ghi rủi ro §7 #30 |
| Q57 | R11 làm ở đâu | A: branch mới sau #69<br>B: branch 4, thêm vào PR #69 | A | **B** (2026-12-10): branch 4, #69 verify/review lại |
| Q58 | R11 thư viện hộp chọn | `@mantine/dates` / tự dựng | `@mantine/dates` | `@mantine/dates` (2026-12-10), dùng `dayjs` có sẵn |
| Q59 | R11 kiểu cột SQL có nút | — | — | (2026-12-10) `date`, `time`, `datetime`/`datetime2`/`datetimeoffset`/`smalldatetime`/`timestamp(tz)`/`time(tz)` 5 DB; hộp chỉ lịch hoặc chỉ giờ tuỳ kiểu; SQLite chỉ `DATE`/`DATETIME`/`TIMESTAMP` |
| Q60 | R11 MongoDB | — | — | (2026-12-10) ô BSON Date ở Grid và Tree, ghi `$date` |
| Q61 | R11: hộp chỉ chọn tới giây; giá trị cũ có phần lẻ giây (`.123`, `.5`) hoặc offset (`+07`, ` +07:00`, `Z`) | A: giữ nguyên văn phần lẻ + offset của giá trị cũ, chỉ thay ngày/giờ/phút/giây<br>B: bỏ phần lẻ giây, giữ offset | A | A (2026-12-10): giữ phần lẻ giây và múi giờ cũ |
| Q62 | R11: ô có giá trị khác rỗng mà không đọc được là ngày giờ (PG `infinity`/`BC`, MySQL `0000-00-00`, SQLite số unix/chữ tự do, giờ âm hoặc > 23) | A: không hiện nút (sửa tay như cũ); ô NULL/rỗng vẫn có nút, hộp mở ở hiện tại<br>B: luôn hiện nút, hộp mở ở hiện tại, OK ghi đè | A | **B** (2026-12-10, khác đề xuất): mọi ô của cột ngày giờ có nút; giá trị không đọc được → hộp mở ở hiện tại, OK ghi đè bằng ngày giờ chuẩn theo kiểu cột (hậu tố mặc định như ô NULL) |
| Q63 | R11 MongoDB: ô Date đang hiện giờ UTC (`…Z`); hộp chọn theo | A: UTC như ô, ghi lại có `Z`<br>B: giờ máy, đổi sang UTC khi ghi | A | A (2026-12-10): UTC như ô |
| Q77 | R7 MongoDB (branch 7): ngoài hai chỗ requirement nêu (sau `db.` và sau `db.<collection>.`), có gợi ý thêm không | A: chỉ hai chỗ đó<br>B: thêm `sort`, `limit`, `skip`, `projection`, `batchSize` sau `find(...).`<br>C: như B, thêm hàm giá trị (`ObjectId`, `ISODate`, `NumberLong`...) | A | **C** (2026-12-14, khác đề xuất): collection, method, method con trỏ sau `find(...)` và hàm giá trị khi gõ giá trị |
| Q78 | Duyệt plan branch 7 `SP-21/sql_editor_hints` | — | — | Duyệt (2026-12-14); bắt đầu sau khi PR #72 merge; sửa theo Q77 không cần duyệt lại |
| Q82 | R6: nút New Foreign Key làm ở đâu | A: branch riêng sau `erd_view`<br>B: gộp vào `erd_view`<br>C: để sprint-22 | A | B (2026-12-15) |
| Q83 | R6: cách chọn hai cột | A: click lần lượt hai cột<br>B: kéo từ cột này sang cột kia<br>C: chọn trong hộp thoại | A | A (2026-12-15): cột chứa FK trước, cột được tham chiếu sau; Esc huỷ |
| Q84 | R6: chọn xong hai cột thì làm gì | A: hộp thoại xác nhận rồi chạy<br>B: chạy ngay<br>C: mở SQL trong tab query | A | A (2026-12-15): tên, ON DELETE, ON UPDATE, SQL xem trước |
| Q85 | R6: SQLite không thêm được FK vào bảng có sẵn | A: tắt nút, có tooltip<br>B: tự tạo lại bảng | A | A (2026-12-15) |
| Q86 | R6: ERD mở ở đâu | (người dùng yêu cầu trực tiếp) | — | Cửa sổ riêng như Navicat (2026-12-15), thay tab trong cửa sổ chính |
| Q87 | R6: số cửa sổ | A: một cửa sổ, nhiều tab<br>B: mỗi schema một cửa sổ | A | A (2026-12-15): mở lại thì chuyển tab cũ và đưa cửa sổ lên trước |
| Q88 | R6: phạm vi giao diện đợt này | A: cửa sổ + sơ đồ + tạo FK<br>B: thêm danh sách object bên trái<br>C: đủ bố cục như Navicat<br>D: chuyển cả ERD sang sprint-22 | A | C (2026-12-15): panel trái danh sách, panel phải thuộc tính chỉ xem |
| Q89 | R6: đóng cửa sổ chính khi ERD đang mở | A: đóng luôn ERD, thoát app<br>B: giữ ERD | A | A (2026-12-15) |
| Q90 | R6: ngắt kết nối khi ERD đang mở | A: giữ sơ đồ, khoá thao tác<br>B: đóng tab ERD | A | A (2026-12-15): bật lại khi kết nối lại |
| Q91 | Duyệt plan branch 8 `SP-21/erd_view` (viết lại 2026-12-15) | — | — | Duyệt (2026-12-15) |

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
- R6: view không vẽ (ERD chỉ thể hiện bảng và FK); tab ERD không lưu/khôi phục khi mở lại app — căn cứ: requirement R6.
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
- R7 cache hint ở store riêng `sqlHintStore` theo `profileId|database` (Redis `profileId|`), nạp qua connection cây (`dbConnOf`, không dùng connection tab để không làm mất cursor kết quả đang giữ); tab có database chưa mở trên cây thì mở qua `dbTreeStore.openDatabase` một lần cho mỗi profile + database, người dùng đóng thì không mở lại (các quyết định chi tiết: `plan/sql_editor_hints.md` mục Quyết định kỹ thuật); bỏ `tableNames`/`listTableNames` của cây — căn cứ: `hold` nhả cursor khi có lệnh khác (common.rs:381-384).
- R7 namespace SQL lồng `schema → bảng → cột` với `defaultSchema` (`main`, `public`, `dbo`, MySQL/MariaDB tên database) để vừa gõ thẳng tên bảng vừa gõ `schema.`; cột là `Completion` có `detail` = kiểu — căn cứ: lang-sql `SQLConfig.defaultSchema`, `Completion.detail`.
- R6: dữ liệu ERD dùng `GetSchemaMetadata` với `schema` (lệnh mới duy nhất là `createForeignKey` để tạo khoá ngoại); bảng ngoài schema được FK tham chiếu vẽ thành node "ghost" viền nét đứt; một edge cho mỗi cặp cột FK (`smoothstep`, mũi tên tới cột được tham chiếu); kích thước node cố định theo rem (16rem, header 2rem, hàng 1.5rem) để ELK tính trước khi vẽ, đổi cỡ giao diện thì xếp lại; `elkjs` qua `elkjs/lib/elk-api` + `elk-worker.min.js?url` (worker cổ điển, không đổi `vite.config.ts`); nút zoom/fit tự làm bằng `ActionIcon` + tooltip i18n thay `<Controls>` mặc định (nhãn tiếng Anh cố định); `@xyflow/react/style.css` import trong chunk lazy; `forceColorMode` theo `useComputedColorScheme` — căn cứ: reactflow.dev migrate-to-v13 (đã tra 2026-12-03), README kieler/elkjs (investigation bổ sung #1 mục 11).
- R6 menu: "View ERD" ở node schema (SQLite, PostgreSQL, SQL Server) và node database đã mở của MySQL/MariaDB; MongoDB/Redis không có — căn cứ: investigation 10 #19, #20.
- R6 cửa sổ (Q86, Q87, Q89): Go tạo một cửa sổ tên `erd` trỏ `/?window=erd`; `main.tsx` rẽ nhánh theo tham số này bằng import động, trang ERD không khôi phục và không ghi `tabs.json`. Mỗi cửa sổ có JS riêng nên trao đổi qua event (§4.2.7). Yêu cầu mở nằm trong hàng chờ ở Go và trang ERD tự lấy, vì trang mới tạo chưa kịp đăng ký event. Cửa sổ chính đóng thì đóng cửa sổ `erd`, Wails tự thoát khi hết cửa sổ — căn cứ: source Wails v3.1.0 (`window_manager.go`, `webview_window.go`, `application.go`; docs trả 403).
- R6 thiết lập: FE cửa sổ chính phát `setting:applied` (không phát từ Go) vì nút Apply chỉ giữ thiết lập trong phiên, Go không biết — căn cứ: `settingStore.ts` `apply`.
- R6 tạo FK (Q83, Q84): Rust dựng cả câu xem trước (`dryRun`) lẫn câu chạy nên hai câu không lệch nhau; mỗi lần một cặp cột; đường nối tạm tự vẽ vì `connectOnClick` của React Flow không vẽ đường theo chuột; nạp lại sau khi tạo giữ nguyên vị trí bảng — căn cứ: requirement "Chia Go/Rust".
- R6 mất kết nối (Q90): ngoài Refresh và New Foreign Key, double click mở TableStructure cũng tắt (tab đó cần kết nối).
- R4 làm cuối bởi `react-frontend` (như sprint-15), ảnh SQL chụp trên SQLite demo do script tạo (không cần Docker) — căn cứ: Q1, memory sprint-15.
- P-01 (N12): rustls 0.23.48 deprecate `rustls::crypto::ring::default_provider` ("no support for post-quantum algorithms"); giữ provider `ring` và gắn `#[allow(deprecated)]` cấp hàm kèm comment ở `tls.rs` (2 hàm) và câu `let` ở `tests/mssql_provider.rs:105`. Không chuyển `aws_lc_rs` (thêm dependency build C `aws-lc-sys`, phải đồng bộ feature `tokio-rustls`/`mysql_async`/`tiberius`/`mongodb`, đổi hành vi TLS: ngoài phạm vi đã duyệt); feature `ring` không có hàm dựng provider thay thế không deprecated (`Ring`, `SUPPORTED_SIG_ALGS` private) — căn cứ: investigation.md bổ sung #2 mục 2-3, rustls nội bộ cũng gọi dưới `#[allow(deprecated)]`, `rust.md` mục Lệnh (clippy `--all-targets -D warnings`).
- R8 thứ tự lưu/kết nối (IB2 Q-C2): theo đúng mẫu S3 `connectAction` (submodule_connection_mng.go:112-148): Go `validateConfig` → mở kết nối bằng thông tin nhập (mật khẩu lấy từ input, không từ DB app) → lỗi thì trả lỗi kết nối cũ (DBE016...), **không** lưu, modal giữ mở để sửa → thành công mới tạo profile (secret chỉ `seal` khi `savePassword`, không thì NULL) rồi giữ kết nối theo id mới; tạo profile lỗi thì đóng kết nối vừa mở và trả lỗi tạo profile. "Luôn lưu" hiểu là mọi lần Connect thành công đều tạo profile, không có tuỳ chọn bỏ lưu — căn cứ: yêu cầu "giống S3", tránh sinh profile rác mỗi lần gõ sai.
- R8 đường mang mật khẩu nhập tay (IB2 Q-C1, Q-C3; Q15=B, Q16=A): thêm hai method Go `ConnectDbWithInput` và `TestDbConnection` cùng nhận `ConnectDbInput{Profile DbProfileInput, SavePassword}` (§4.2.5); `Profile.Id` rỗng = thông tin mới (tạo profile sau khi mở được), có id = profile đã lưu (Q16: Go dùng config đã lưu, chỉ lấy mật khẩu nhập, tick Save password thì chỉ cập nhật cột secret); trả profile để FE có id (không đổi `saveDbProfile`/`ConnectDb`); `ConnectDb` theo profile id giữ nguyên. Logic đặt ở `submoduleProfileMng` (đã giữ `conns`), `connMng` chỉ tách `configParams`/`attach` để dùng chung.
- R8 Q16 phạm vi: chỉ Connect từ danh sách (`DbProfiles.onClickConnect`: double click, menu, nút item) mở modal khi profile mạng `hasSecret=false`; tự kết nối ở `SqlTabDetail`/`useSqlRunner` giữ nguyên `ConnectDb` — căn cứ: câu trả lời Q16 ghi "từ danh sách". Modal connect-profile khoá mọi ô trừ Password/Save password — căn cứ: Q16 "điền sẵn profile để nhập mật khẩu, không tạo profile mới".
- R8 Test connection thành công: FE toast key mới `toast.testSucceeded` (không thêm message code Go) — căn cứ: S3 không có message thành công riêng ở Go cho thao tác này, CLAUDE.md §2. Mật khẩu không lưu chỉ nằm trong `mainConn.params` (RAM), đủ cho `OpenDatabase`/tab mở lại (IB2 2.2 dòng `mainConn.params`) — căn cứ: mẫu S3, CLAUDE.md §2 (không đổi chữ ký cũ có 6 nơi dùng `DbProfileRefInput`).
- R8 modal (IB2 Q-C4, Q-C5, Q-C6): dùng lại `DbProfileModal` thêm chế độ `connect` (đã có đủ ô theo 7 provider, SQLite file, TLS, CA, tên mặc định `Connection No.<uuid>` và kiểm tên trùng V000013), không dựng modal mới; chế độ connect: tiêu đề mới, ô "Save password" (key mới `form.label.savePassword` = "Save password", chỉ hiện với provider mạng, bỏ tick sẵn theo Q17), nút Test connection + nút submit `common:button.connect`; SQLite connect bằng file, không có ô Save password. Chế độ tạo/sửa giữ nguyên (không có ô Save password) — căn cứ: yêu cầu chỉ nói nút Connect, CLAUDE.md §2.
- R8 sau khi kết nối thành công: đóng modal, toast `sqlNavbar:toast.connected` như Connect trong danh sách (DbProfiles.tsx:93); không tự mở cây (Connect trong danh sách cũng không) — căn cứ: IB2 2.1.
- R8 branch `SP-21/sql_connect_modal` đặt **3b** (ngay sau `mongo_redis_connect`, trước `table_data_commit`): cùng sửa `DbProfileModal`/`dbProfileSchema`/`dbProfileStore`/`dbProfileModal.json` với branch 2 (đã commit 5543b32) và 3, cần `Provider` 7 giá trị để ẩn/hiện Save password; branch 4–9 không chạm các file này (IB2 2.6). Giữ số 4–9 cũ để không đổi tham chiếu "(branch N)" trong plan.
- R9 Q-RF1 (`__panic`): `ffi::call` bọc `block_on(dispatch(..))` bằng `catch_unwind` riêng → panic trong handler vẫn là JSON `internal` "request handler failed" với `rc = 0`; `__panic_outer` panic trước tầng này nên tới `catch_unwind` của `s3b_ffi::call` → `rc = -1` như cũ. Hai test `ffi_protocol.rs:187-214` giữ nguyên, Go không thấy khác — căn cứ: IB3 §3.2, yêu cầu "kiểm `__panic`/`__panic_outer`", `rust.md` mục Hợp đồng FFI.
- R9 Q-RF2 (lệnh không hỗ trợ): giữ cổng **trước actor** trong `dispatch::ask` qua `Cmd::supported_by(conn_driver)` (giữ tên, chữ ký), nhưng bảng hỗ trợ không còn ghi cứng: mỗi `impl Driver` khai `const METHODS`, `supported_by` tra tên driver → `METHODS` của kiểu cài đặt (cùng kiểu `match` tên như `open`); method mặc định của trait vẫn trả `invalidRequest` "method not supported by driver" (đường gọi thẳng actor, `unit/drivers/redis/actor.rs:840-856`). Không đưa lệnh lạ qua actor vì sẽ đổi hành vi IB3 §3.5 (a)–(e) (cursor đang giữ bị bỏ, `cancelled` thay `invalidRequest`) và phải đổi assert `dispatch_open.rs:598-660` (Stub đăng ký theo tên, không có `impl Driver`) — căn cứ: ràng buộc R9 "không đổi hành vi, không đổi assert".
- R9 Q-RF3: D7 thống nhất `set_running(0)` **trước** reply ở mọi lệnh (SQLite, MongoDB, Redis trước đây reply trước ở Fetch/metadata): khác biệt chỉ trong cửa sổ Go huỷ một request đã xong, khi đó bản cũ gọi `interrupt` lên connection rỗi (SQLite: `sqlite3_interrupt` không có câu đang chạy là no-op; MongoDB/Redis `NoInterrupt`) — không quan sát được qua FFI. D2 thống nhất: kênh đóng không `Close` cũng gọi `Driver::close` (MongoDB thêm `shutdown` có `SHUTDOWN_TIMEOUT` thay vì chỉ drop); nhánh này chỉ xảy ra khi registry bị gỡ mà `Close` không gửi được, Go không nhận gì khác. Các điểm D3, D4, D5, D6, D8, D12 giữ y nguyên bằng hook `ready`, `refuse_execute`, `running.done()` + helper cũ, `RowsCursor`, `after_command` (`plan/mongo_redis_connect.md` N13 bước 7) — căn cứ: IB3 §3.5, yêu cầu "chọn hướng giữ y nguyên khi có thể".
- R9 `Running` token: `execute`/`table_rows` của mỗi driver tự gọi `running.done()` rồi kiểm huỷ bằng **đúng helper cũ** (`drop_cursor_if_cancelled`, `drop_if_cancelled`, kiểm inline MongoDB/Redis) để giữ thứ tự riêng (SQL Server `patch_count` trước khi gỡ `running`; SQLite bỏ `Held` sau khi gỡ) và giữ các hàm unit test đang gọi thẳng; `run` gọi `set_running(0)` lần nữa (idempotent) — căn cứ: IB3 §3.5 D5/D6/D9, §3.7.
- R9 Q-RF4: state của actor là kiểu cài `Driver`: SQLite tạo `sqlite::actor::Session { conn }` (branch 4 thêm `read_only: bool` vào đây, không thêm tham số `run`), PostgreSQL tạo `PgActor { session, conn_task }`, 4 driver còn lại dùng `Session` sẵn có — căn cứ: IB3 §3.5 D13, `plan/table_data_commit.md` N5.
- R9 `context.rs`: `Context { runtime: OnceLock<Runtime>, conns: Registry }` tạo lười, để `s3b_cancel` và test dùng registry trước `s3b_init` như nay, còn `s3b_call` trước init vẫn `internal` (`ffi_uninit.rs`); giữ kiểu `Registry` và mọi method để test chỉ đổi đường dẫn — căn cứ: IB3 §3.3, §3.7.
- R9 đo: đường request đổi (bỏ `spawn` mỗi `s3b_call`), không đổi đường đọc dòng; đo `sqlite_perf.rs` (+ `db-bench` PG khi có Docker) trước/sau, ngưỡng trung vị ≤ +5% — căn cứ: `rust.md` mục Hiệu năng, CLAUDE.md §4 luật 9.
- N14 (Q26=A): `journal_mode` đặt bằng `PRAGMA` trong `sqlite::open` sau kiểm `schema_version`, không qua `SqliteConnectOptions::journal_mode` (sqlx chạy pragma lúc connect: `SQLITE_BUSY` khi đổi mode làm hỏng `open`, và không có điều kiện "chưa WAL") — căn cứ: sqlx-sqlite 0.9.1 `options/mod.rs:180-184,319`, IB4 F3. Cursor tab SQL đọc theo snapshot lúc chạy (trang sau không thấy ghi mới của tab khác), tab Data (`PagedTable`) đọc lại mỗi trang nên thấy — chủ ý, là ngữ nghĩa chuẩn của WAL, không thêm xử lý — căn cứ: IB4 F4, F6, CLAUDE.md §2.
- R10 trạng thái sửa Mongo dùng lại `useTableEdits` với đúng một cột `document`: mỗi lần sửa ô/node, FE dựng lại **cả document** (canonical, `JSON.stringify` gọn) rồi ghi vào cột 0; về đúng giá trị gốc thì gửi chuỗi gốc để `useTableEdits` tự xoá thay đổi. Q42=A: mọi document đổi trong một thao tác ghi bằng **một** lần `setCellValues(values, 0)` (thêm vào `useTableEdits.ts`, cùng luật `setCells`) qua prop `onSetDocs`, tránh O(n²) khi thao tác cả cột. `getChangeSet` giữ dạng `columns == ["document"]` mà N7 (branch 4) đã chốt; không đổi `setCell`/`setCells`, `useGridEdit`, `DataGrid` — căn cứ: Q32=A, Q35=A, Q42=A, IB5 5.3 (a)(b), useTableEdits.ts:47-84, review 026 P1.
- R10 lưới Mongo (`MongoGrid`) dùng lại `useGridSelection` + `useGridEdit` + `DataGrid.module.css` (import, không sửa), tự giữ danh sách cột, độ rộng theo **id cột** (đường dẫn), xoá vùng chọn khi tập cột đổi — căn cứ: Q35=A, IB5 5.1 dòng "Bẫy", CLAUDE.md §2 (không viết lại chọn/sửa/menu).
- R10 canonical giúp FE `JSON.parse` không mất chính xác (mọi số là chuỗi trong thẻ), nên mọi so sánh/dựng lại document làm trên giá trị đã parse; không đổi số sang `Number` trừ khi kiểm định dạng — căn cứ: Q33=A, IB5 5.2.
- R10 `_id` (và field con) của document đã tải chỉ đọc ở Grid/Tree (replace theo `_id` gốc ở N7; MongoDB cấm đổi `_id`); document mới được nhập `_id`, bỏ trống thì server sinh — căn cứ: plan N7 bước 2–3, IB5 5.3.
- R10 chế độ JSON ở tab Data hiện trạng thái đang sửa (document mới trên cùng, nội dung đã sửa, số thứ tự tô màu theo trạng thái như `DataGrid`), chỉ đọc — căn cứ: ba chế độ là ba cách xem cùng một dữ liệu (R10), tránh người dùng thấy dữ liệu khác nhau khi chuyển chế độ.
- R10 tên kiểu ở Tree (`Int32`, `Int64`, `Double`, `String`, `Document`, `Array`, `Date`, `ObjectId`…) giữ nguyên tên BSON, không dịch (như tên kiểu cột SQL hiển thị nguyên chữ DB trả) — căn cứ: ảnh Navicat R10, frontend.md i18n chỉ áp cho chữ giao diện.
- R10 Fit columns vẫn ẩn với MongoDB (R10 không yêu cầu), cột kéo đổi độ rộng được như `DataGrid` — căn cứ: CLAUDE.md §2.
- R10 (Q41=B) thêm field chỉ ở **Tree** (nút "+" cuối danh sách con của node Document đang mở, như ảnh `r10-navicat-tree.png`; form tên + giá trị + kiểu); Grid **không** có thêm field: cột Grid là hợp khoá của nhiều document nên "thêm vào cột" không chỉ rõ document nào, còn Tree theo từng document như Navicat. Field thêm vào document mới/đã sửa hiện thành cột Grid vì `childrenOf` hợp cả document đang sửa — căn cứ: CLAUDE.md §2, ảnh Navicat.
- R10 (Q41=B) xoá field: Tree nút xoá trên hàng field (hiện khi hover); Grid mục menu chuột phải "Delete field" áp cho vùng ô đang chọn (`selection.getTarget()`, cùng cách mục Set NULL của `DataGrid.tsx:443`). Chỉ field có cha là Document; phần tử mảng không xoá/thêm được (CLAUDE.md §2: yêu cầu là "field"). Field `_id` (và con) của document đã tải không thêm/xoá được (quyết định `_id` ở trên).
- R10 (Q41=B) tên field mới: từ chối rỗng/toàn khoảng trắng, bắt đầu bằng `$` (bị `bsonType` đọc nhầm là thẻ canonical) và trùng khoá có sẵn trong document cha; tên có `.` được phép (đường dẫn là mảng khoá) — căn cứ: §4.1.6, F19 `bsonType`.
- R10 (Q41=B) change set **không đổi dạng**: thêm/xoá field cũng chỉ dựng lại cả document và `setCell(row, 0, json)`; N7 replace cả document nên field bị xoá mất trên server — căn cứ: quyết định trạng thái sửa ở trên, plan N7 bước 1.
- R10 (Q39=C) nút mở rộng trong ô: `ActionIcon` ở mọi ô container đang render, ẩn bằng CSS, hiện khi hover hàng hoặc hàng nằm trong vùng chọn; chung state `expanded` với nút ở tiêu đề — căn cứ: Q39=C, chỉ ô đang hiện được render (virtualize) nên chi phí theo khung hình.
- Branch 4 F8/F9: trong lúc Commit, div bọc lưới tab Data nhận `inert` (khoá chuột/bàn phím của `DataGrid` và `MongoDocumentView`), thay cho `edit={undefined}` ở F9 cũ: `edit` rỗng làm `useMongoDocs` hiện lại document gốc (dòng mới biến mất) suốt lúc chờ; sửa ô trong lúc chờ cũng bị `rollback()` xoá khi thành công, nên khoá cả lưới SQL — căn cứ: `MongoDocumentView.tsx:56` (`useMongoDocs({ rows, edit })`), React 19 hỗ trợ prop `inert`, F8 bước 3.
- Branch 4 N5: `commit::Dialect::quote_ident` gọi `quote_ident` sẵn có của 4 driver (đổi `pub(super)` → `pub(crate)` ở postgres/mysql/sqlserver `schema.rs`), không viết lại hàm quote — căn cứ: CLAUDE.md §2, `mysql/schema.rs:25`, `postgres/schema.rs:27`, `sqlserver/schema.rs:26`, `sqlite/schema.rs:45`.
- Branch 4 N7: không xử lý riêng số JSON không thẻ; FE luôn gửi số có thẻ canonical (`mongoValue.ts:195-221`). Đường `command.rs` của tab SQL đổi `-7` thành Int64, `7` thành Int32 (log `021-rust-tester`, checkpoint mở thấp) không sửa ở branch 4: thuộc lệnh gõ tay tab SQL, `command.rs` do branch `mongo_shell_syntax` sửa (Q47 → N20) — căn cứ: CLAUDE.md §2, plan N7 "Không được làm". `commit.rs` giữ `serde_json::from_str` → `Document` (FE luôn gửi số có thẻ).
- Branch 6 N20 (Q47): đường JSON của `command::parse` đọc `serde_json::Value` (thay `Document`) rồi `Bson::try_from(Value)`, vì `Deserialize` của `bson` nhận `i64` âm của `serde_json` thành Int64 còn `TryFrom<serde_json::Value>` chọn theo giá trị: vừa i32 → Int32, vừa i64 → Int64, còn lại → Double (đọc nguồn docs.rs `bson` 2.15.0 `extjson/de.rs`, bản trong `Cargo.lock`); nhận đủ 16 khoá EJSON (`$oid`…`$undefined`). Số vượt i64 nhưng vừa u64 (2^63..2^64-1) vẫn bị từ chối (giữ hành vi cũ, không thành Double âm thầm). Thứ tự khoá: `serde_json` trong `Cargo.lock` phụ thuộc `indexmap` (bật `preserve_order` qua `bson`), nên `Value::Object` giữ thứ tự, tên lệnh vẫn đứng đầu; không sửa `Cargo.toml`. Đường mongosh (N8) dùng chung bước `Bson::try_from`, nhưng mọi số do parser shell gắn thẻ (`$numberInt`/`$numberDouble`) theo luật js-bson của mongosh — căn cứ: Q47, Q10, docs.rs, `Cargo.lock`.
- Branch 4 N5b (Q49=B): huỷ ngay khi Commit SQLite chờ khoá ghi bằng cách đặt `busy_timeout` 0 trong `begin_immediate`, thử lại `BEGIN IMMEDIATE` mỗi 20 ms có kiểm cờ huỷ, hạn 5 s (= `BUSY_TIMEOUT`), rồi khôi phục 5000 bằng `sqlite3_busy_timeout` (C API, không qua câu SQL để interrupt đến muộn không làm hỏng). Không đổi đường Execute/tableRows: Q49 chỉ cho Commit, Execute chạy SQL tuỳ ý nhiều câu nên chờ khoá ở bất kỳ câu nào, muốn huỷ ngay phải thay busy handler cả connection (mở phạm vi, không đề xuất) — căn cứ: `sqlite/actor.rs:206-241`, `sqlite/mod.rs:35,97`, busy handler mặc định của SQLite không xem `sqlite3_interrupt` (log `006-rust-tester`).
- Branch 4 N6b (Q50=A, Q51): SQL Server không bọc `CAST(@Pn AS <kiểu>)` như PostgreSQL vì không đạt mục tiêu và gây mất dữ liệu: `CAST(N'2.0' AS int)` vẫn Msg 245 (PostgreSQL `CAST('2.0' AS integer)` cũng lỗi), `CAST(@Pn AS nvarchar(30))` cắt chuỗi dài im lặng thay vì lỗi "would be truncated". Thay vào đó `commit.rs` xử lý theo kiểu cột cho dialect SqlServer: NULL ghi bằng từ khoá `NULL` (không qua tham số NVARCHAR, hết Msg 257/206); cột `tinyint/smallint/int/bigint` bỏ phần lẻ toàn `0` (`2.0` → `2`, cả WHERE gốc), `2.5` vẫn để server báo lỗi (không làm tròn ngầm, đúng đắn trước) — căn cứ: CLAUDE.md §2 (thứ tự đúng đắn → đơn giản), `sqlserver/actor.rs:492-509`, `sqlserver/schema.rs:172-189`, log `009-rust-tester`.
- Branch 4 N6b (Q52=B): PostgreSQL dùng cùng `integral_text` cho cột `smallint`/`integer`/`bigint` (SET, VALUES, WHERE), giữ `CAST($n AS <ty>)` và NULL qua tham số như cũ. `is_integer(dialect, ty)` tách tập tên theo dialect, khớp nguyên chuỗi không phân biệt hoa thường (SQL Server `tinyint/smallint/int/bigint`; PG `smallint/integer/bigint`; Sqlite/MySql luôn false) thay vì gộp một tập: vẫn một hàm, nhưng tên kiểu của dialect này không khớp nhầm domain/kiểu cùng tên ở dialect kia (đúng đắn trước) — căn cứ: `postgres/schema.rs:165-166` (`format_type` trả `integer`, serial hiện `integer`, mảng `integer[]`, domain hiện tên domain), `postgres/actor.rs:430,469-471`.
- Branch 4 N16 (Q53=B): nguyên tắc "Commit không ghi khác cách server ghi một UPDATE/INSERT thường" (không mất dữ liệu im lặng do `CAST`). Chỉ 4 họ kiểu có ép tường minh khác gán ngầm (tường minh cắt/đệm im lặng, gán báo lỗi) bị bỏ độ dài: `character varying(n)` → `character varying`, `character(n)` → `bpchar`, `bit(n)` và `bit varying(n)` → `bit varying`, kể cả dạng mảng `…[]` (`format_type` chỉ ghi `[]` một lần cho mảng nhiều chiều); sau CAST không độ dài, server áp luật gán của cột (`value too long`, `bit string length … does not match`). Giữ typmod của `numeric(p,s)`, `timestamp(p)`/`timestamptz(p)`/`time(p)`/`timetz(p)`, `interval … (p)`: ép tường minh và gán ngầm cho **cùng** kết quả (làm tròn theo scale/độ chính xác của cột, tràn precision báo `numeric field overflow` cả hai cách), nên đây là định nghĩa của cột chứ không phải mất dữ liệu do Commit; cùng hành vi UPDATE ở tab SQL, MySQL DECIMAL và SQL Server decimal; lưới nạp lại sau Commit hiện giá trị đã làm tròn. Không thêm kiểm số chữ số thập phân ở Rust (ngoài yêu cầu, CLAUDE.md §2). Domain trên nền `varchar(n)` (`format_type` trả tên domain) không xử lý: rủi ro #31 — căn cứ: review 018 B1 (thử trên postgres:16), `commit.rs:213`, `postgres/schema.rs:165-166`.
- Branch 4 N17 (Q54=A): `CAST(? AS NUMERIC)` chỉ khi dialect Sqlite **và** `ColumnInfo.ty` rỗng (affinity BLOB do không khai báo kiểu; kiểu chứa `blob` đã đi nhánh nhị phân) **và** giá trị là số dạng chuẩn (số nguyên `i64` in lại đúng chuỗi, hoặc thập phân `-?(0|[1-9]\d*)\.\d+`). Cột có kiểu khai báo giữ `?` vì affinity INTEGER/REAL/NUMERIC/TEXT đã tự ép tham số text; dạng không chuẩn (`007`, `+5`, `1e3`) giữ `?` nên text như `007` không bị đổi thành số. Đánh đổi: text dạng số chuẩn (`'5'`) lưu trong cột không kiểu không khớp nữa và SET `"5"` lưu INTEGER (rủi ro #32) — căn cứ: review 018 B2 (thử bằng Python sqlite3), `commit.rs:186-216`.
- Branch 4 N18 (P1 review 018): `ensure_wal` đặt busy_timeout 0 quanh hai PRAGMA bằng `set_busy` (chuyển từ `sqlite/actor.rs` sang `sqlite/mod.rs`, một bản dùng chung với `begin_immediate`), luôn khôi phục 5000 trước khi trả; file bận lúc mở thì giữ mode cũ, lần mở sau thử lại — khớp Q29=A, không làm chậm `open` — căn cứ: `sqlite/mod.rs:67-84,97`, log `002-rust-tester` case (e).
- Branch 4 E1 (Q55=A): replica set test là service riêng `mongo-rs` (profile `db`, cổng 10037, không auth, không TLS, healthcheck tự `rs.initiate` rồi chờ PRIMARY) thay vì đổi service `mongo`: standalone vẫn cần cho nhánh không transaction (DBW001); replica set có auth bắt buộc keyFile, mà driver Rust bỏ credential khi username rỗng (`mongodb/mod.rs:116`) nên không auth đủ cho test; `direct_connection` (`mongodb/mod.rs:156`) nên member `127.0.0.1:27017` trong container không cần host thấy được. Session chính sửa `test-env/` (hạ tầng dùng chung, cần chạy Docker) — căn cứ: `test-env/README.txt` mục 2, 7; `db/db.env`.
- Branch 4 B8, N19 (Q56): DBE024–026 truyền `errorDetail` rỗng (thông báo DB đã nằm trong params `detail`), fallback DBE008 giữ `errorDetail` = thông báo DB vì câu DBE008 không có `{detail}`; SQL Server `COMMIT TRANSACTION` lỗi (không phải huỷ) thì `ROLLBACK TRANSACTION` như MySQL — căn cứ: `submodule_query_mng.go:318`, `sqlserver/actor.rs:469`, `mysql/actor.rs:349-353`.
- R11 (U1): kiểu cột lấy từ `DbColumn.type` của trang đầu `openTableRows` (đã về FE, chỉ bị bỏ), thêm field `columnTypes` cạnh `columns: string[]` thay vì đổi kiểu `columns` — không thêm round trip `loadTableInfo`, không chạm `useTableEdits`/`toCommitInput` (đúng đắn + hiệu năng + ít nơi đổi) — căn cứ: IB6 6.1, 6.5.
- R11 (U2, Q59): nhận diện kiểu theo bảng tên kiểu từng driver (IB6 6.1), so chữ thường; SQLite bỏ phần `(...)` rồi so đúng `date`/`datetime`/`timestamp` (không so chuỗi con, tránh `datetime_text` hay `TIME`). Giá trị ô đọc theo regex cố định, không dùng `Date.parse`/`dayjs` để không đổi múi giờ hay chấp nhận chuỗi lạ — căn cứ: IB6 6.1, 6.3 (`Date.parse` hiểu chuỗi không `Z` là giờ địa phương).
- R11 (U3, U4): hộp chỉ sửa ngày + giờ/phút/giây theo **giờ tường đang hiện**, không đổi múi giờ; giữ `sep` (` `/`T`) và hậu tố (phần lẻ giây + offset/`Z`) nguyên văn của giá trị cũ (Q61=A). Ô NULL/rỗng và ô không đọc được (Q62=B, nút vẫn hiện): hộp mở ở thời điểm hiện tại (UTC cho kiểu có offset và Mongo, giờ máy cho kiểu khác), ghi hậu tố mặc định `+00` (PG `timetz`/`timestamptz`, khớp cách Rust hiện `timestamptz` theo UTC), ` +00:00` (SQL Server `datetimeoffset`), `.000Z` (Mongo), còn lại không hậu tố. Năm ngoài 1000–9999 coi là không đọc được (lịch dùng `dayjs`, năm < 1000 không đáng tin) — căn cứ: IB6 6.1, 6.11 U3/U4; CLAUDE.md "không mất dữ liệu im lặng".
- R11 (U5, U6): Mongo dùng cùng util với target `MONGO_DATE_TARGET` (UTC, `T`, `.000Z`); chuỗi trả về đi `docs.apply` → `parseInput(text,'Date')` sẵn có nên ghi `$date` canonical mà không sửa `mongoValue.ts` (Q63=A). Form "thêm field" của Tree không có nút (Q60 chỉ nói ô Date; thêm vào là ngoài phạm vi, CLAUDE.md mục 2) — căn cứ: IB6 6.3.
- R11 (U7): nút "..." chỉ render trong ô đang sửa; `onMouseDown` gọi `preventDefault` + `stopPropagation` để input không blur (blur = lưu + đóng editor, IB6 6.2) và bộ chọn ô không nhận; bấm nút: lấy chữ đang gõ, đóng editor **không lưu** (như Esc), mở hộp với chữ đó; OK → ghi qua `onSetCell`/`setCell` (SQL) hoặc `docs.apply` (Mongo), Cancel → không đổi gì. Không đổi `closeEdit`/`onBlurEditor` nên blur ở mọi ô khác vẫn lưu như cũ. `DataGrid` không biết gì về ngày giờ: `GridEdit.picker` (`label`, `canPick`, `onPick`) do `TableDataView` cấp, `MongoGrid` thay `canPick`/`onPick` bằng bản Date — lưới chỉ xem (`SqlResultPanel`, `TableStructureDetail`) không truyền `edit` nên không đổi. Không thêm phím tắt mở hộp (yêu cầu không nêu) — căn cứ: IB6 6.2, 6.6; MongoGrid.tsx:39-42.
- R11 (U8): hộp là modal `createMantineModal` nạp lazy qua `lazyModals.ts` (như modal S3 nặng): `@mantine/dates`, `@mantine/dates/styles.css` và 6 locale `dayjs` chỉ vào chunk của modal; không `DatesProvider`, không sửa `main.tsx` (locale truyền prop `locale` của `DatePicker`; mantine.dev: `DatesProvider` không bắt buộc, CSS dates phải sau CSS core — chunk lazy luôn nạp sau). Key i18n đặt trong `tableStructure.json` (mọi nơi dùng hộp là lưới tab Data, đã dùng namespace này) thay vì namespace mới (đỡ 7 file `resource.ts`) — căn cứ: `lazyModals.ts`, IB6 6.4, frontend.md mục i18n.
- R11 (U9): hàng mới (ô NULL) có nút; hàng đã xoá không mở editor nên không có nút (`isDeleted`, useGridEdit.ts:81-84). Cột `timestamp` MySQL không tự cập nhật khi sửa qua hộp (giá trị chọn được ghi như sửa tay) — căn cứ: IB6 6.11 U9.
- Đo hiệu năng: trang 10.000 dòng 5 DB mạng (R1) và B3 do verifier đo bằng Docker (`test-env/db-bench.ps1`); số đo DB cài trên host là mục người dùng đo tay, gộp đợt đo đã hoãn của sprint-20 — căn cứ: mục đầu của phần này.

## 4. Hợp đồng giữa các lớp

### 4.1 Rust ↔ Go
#### 4.1.1 Driver hỗ trợ lệnh (`Cmd::supported_by` sau sprint; từ N13 bảng này là `const METHODS` của từng `impl Driver`, §4.1.5)
| Lệnh | sqlite | postgres | mysql, mariadb | sqlserver | mongodb | redis | Branch bật |
|---|---|---|---|---|---|---|---|
| `open`, `close`, `execute`, `fetch` | có | có | có | có | có | có | (đã có) |
| `listDatabases` | — | có | có | có | có | có | 2 (mysql, mariadb, sqlserver), 3 (mongodb, redis) |
| `schemaTree` | có | có | có | có | có | — | 2, 3 |
| `tableInfo` | có | có | có | có | — | — | 2 |
| `tableRows` | có | có | có | có | có | — | 2, 3 |
| `commit` | có | có | có | có | có | — | 4 |
| `schemaMetadata` | có | có | có | có | có | có | 7 |
| `createForeignKey` | — | có | có | có | — | — | 8 |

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
- Kiểu số (N8, N20 Q47): JSON runCommand: số nguyên trơn vừa i32 → Int32 (kể cả số âm, ví dụ `-7`), vừa i64 → Int64, có `.`/mũ → Double, 2^63..2^64-1 → lỗi `cannot represent`; mongosh: số có giá trị nguyên vừa i32 (không phải `-0`) → Int32, còn lại → Double (như mongosh); giá trị có thẻ EJSON hoặc hàm (`NumberLong`, `NumberInt`...) giữ đúng kiểu ở cả hai đường.
- Lỗi đọc lệnh (cả hai đường): `invalid command: <lý do> at line L column C (a command is a JSON document such as {"find": "users"} or a shell call such as db.users.find({}))`, dòng/cột tính trong toàn văn bản; lệnh đứng trước lỗi vẫn chạy.

#### 4.1.5 Đường request Rust sau R-refactor (branch 3, N13) — branch sau làm theo
- JSON request/response, 4 hàm export, mã lỗi: **không đổi**.
- Đường: `ffi::s3b_call` → `ffi::call` (`block_on` + `catch_unwind`) → `dispatch::route` (match `method`; `open`/`close`/`ask` ở `dispatch.rs`) → `ask` (cổng `Cmd::supported_by` đọc `Driver::METHODS`) → `mpsc` → `drivers::actor::run<D: Driver>` → `impl Driver` ở `drivers/<db>/actor.rs` → `oneshot`. `s3b_cancel` → `context::global().cancel`. Toàn cục: `context::{init, runtime, global}`; `registry::`/`runtime::` không còn.
- Thêm một lệnh có request (branch 4 `commit`, branch 7 `schemaMetadata`), 5 chỗ: (1) `drivers/mod.rs`: biến thể `Cmd::X(Job<P, R>)` + nhánh trong `request()`, `reject_cancelled()`, `supported_by`; (2) `drivers/actor.rs`: field `x: bool` trong `Methods` (`NONE` = `false`), method trait `fn x(&mut self, p: &P, cancel: &CancelSignal) -> impl Future<Output = DbResult<R>> + Send` mặc định `Err(unsupported())`, nhánh trong `run` theo mẫu metadata (`res = driver.x(..)` → `set_running(id, 0)` → `after_command` → reply); (3) driver hỗ trợ: ghi đè `x` và đặt `x: true` trong `METHODS` theo §4.1.1; driver chưa hỗ trợ **không** cần sửa `actor.rs` (mặc định đã trả "method not supported by driver"); (4) `dispatch.rs` `route`: `"x"` → `ask(id, conn_id, p, Cmd::X)`; (5) test: `tests/unit/drivers/mod.rs` thêm case cổng.
- Hook `finish_execute` (P1, người dùng chấp nhận 2026-12-08): trait có thêm `fn finish_execute(&mut self, res: &mut DbResult<Vec<StatementResult>>, cancel: &CancelSignal) -> impl Future<Output = ()> + Send`, mặc định không làm gì. `run` gọi khi `execute` trả cursor `None`, **trước** `set_running(id, 0)`; thứ tự Execute không cursor: `execute` → `finish_execute` (running còn bật) → `set_running(id, 0)` → reply. Lý do: `execute<'a>` trả `Held<'a>` mượn `self` tới hết hàm (NLL), không dùng lại `self` để vá kết quả trong `execute`. Chỉ SQL Server ghi đè (điền `rowsAffected`); lệnh mới của branch 4, 7 không dùng hook này.
- Thứ tự gỡ `running` (P3): mọi lệnh có request đặt `set_running(id, 0)` **trước** reply, ở cả 6 driver (SQLite/MongoDB `listDatabases`, `tableInfo`, `fetch` và Redis trước N13 reply trước; đổi có chủ ý, test race huỷ giữ nguyên). Kênh đóng không `Close` thì `run` gọi `driver.close()` ở mọi driver (P2: MongoDB nay `client.shutdown()` có timeout 3 giây thay vì chỉ drop).
- Tên cũ trong plan branch sau → tên mới (xem tiếp §4.1.6 cho dạng document MongoDB): `drivers::request` → `dispatch::ask`; "nhánh `Cmd::X` ở mọi actor" → bước (2)(3) trên; `run` nhận `read_only` → field `read_only` của `sqlite::actor::Session`; `registry::global()` → `context::global()`; RG ghi "qua `drivers::request`" → "qua `dispatch::ask`".

#### 4.1.6 Document MongoDB dạng canonical Extended JSON (branch 3, R10, Q33)
- Mọi chuỗi document Rust trả cho MongoDB (ô cột `document` của `execute`, `tableRows`, `fetch`; reply của lệnh không phải cursor) là Extended JSON v2 **canonical**, gọn một dòng, thứ tự khoá và khoá trùng theo dây. Cột (`[{"name":"document","type":"json"}]`), số dòng, phân trang, mã lỗi: không đổi. Go chuyển nguyên chuỗi.

| BSON | Trước (relaxed) | Sau (canonical) |
|---|---|---|
| Int32 `5` | `5` | `{"$numberInt":"5"}` |
| Int64 `9007199254740993` | `9007199254740993` | `{"$numberLong":"9007199254740993"}` |
| Double `1.5` / `2.0` / `1e21` | `1.5` / `2.0` / `1e21` | `{"$numberDouble":"1.5"}` / `{"$numberDouble":"2.0"}` / `{"$numberDouble":"1e21"}` (chuỗi số in bằng `ryu` như cũ) |
| Double NaN, ±Infinity | `{"$numberDouble":"NaN"}`… | không đổi |
| Date `2024-01-02T03:04:05.678Z` | `{"$date":"2024-01-02T03:04:05.678Z"}` | `{"$date":{"$numberLong":"1704164645678"}}` (mọi năm) |
| String, Boolean, Null, Document, Array, ObjectId, Decimal128, Binary, Regex, Timestamp, Code, Symbol, Undefined, MinKey, MaxKey, DBPointer | (như cũ) | không đổi |

- Mẫu một dòng: `{"_id":{"$oid":"65f0c0ffee0123456789abcd"},"qty":{"$numberInt":"5"},"price":{"$numberDouble":"1.5"},"at":{"$date":{"$numberLong":"1704164645678"}},"tags":["x"]}`.
- Chiều ghi (branch 4, §4.1.2): FE gửi document canonical đúng dạng trên (cả document, kể cả field không sửa); Rust đọc phải giữ kiểu (`$numberInt` → Int32, `$numberLong` → Int64, `$numberDouble` → Double, `$date` → Date).

#### 4.1.7 `createForeignKey` (branch 8, R6)
Request: `{"method": "createForeignKey", "params": {"connId": 3, "schema": "public", "table": "orders", "column": "user_id", "refSchema": "public", "refTable": "users", "refColumn": "id", "name": "fk_orders_user_id", "onDelete": "NO ACTION", "onUpdate": "CASCADE", "dryRun": true}}`
Response: `{"sql": "ALTER TABLE \"public\".\"orders\" ADD CONSTRAINT \"fk_orders_user_id\" FOREIGN KEY (\"user_id\") REFERENCES \"public\".\"users\" (\"id\") ON DELETE NO ACTION ON UPDATE CASCADE"}`. `dryRun` true: chỉ dựng câu, không gửi tới database.

| Driver | Giá trị `onDelete`, `onUpdate` |
|---|---|
| postgres | `NO ACTION`, `RESTRICT`, `CASCADE`, `SET NULL`, `SET DEFAULT` |
| mysql, mariadb | `NO ACTION`, `RESTRICT`, `CASCADE`, `SET NULL` |
| sqlserver | `NO ACTION`, `CASCADE`, `SET NULL`, `SET DEFAULT` |

Giá trị khác hoặc tên rỗng → `invalidRequest`. Database từ chối → `sqlError` kèm thông báo gốc (Go: DBE006, `errorDetail`). Profile read-only chỉ có ở SQLite, mà SQLite không hỗ trợ lệnh này.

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
- Branch 7 không có event mới (event của branch 8: §4.2.7).

#### 4.2.5 `ConnectDbWithInput`, `TestDbConnection` (branch 3b, R8)
```go
// models/db/db_profile_input.go; models/alias.go: ConnectDbInput = db.ConnectDbInput
// ConnectDbInput là dữ liệu của modal Connect trong chế độ SQL.
type ConnectDbInput struct {
    // Profile.Id rỗng: thông tin mới, tạo hồ sơ sau khi kết nối được. Profile.Id có: hồ sơ đã lưu, chỉ dùng Profile.Secret.
    Profile      DbProfileInput `json:"profile"`
    // SavePassword lưu Profile.Secret (chỉ provider mạng, Secret khác rỗng). TestDbConnection bỏ qua.
    SavePassword bool           `json:"savePassword"`
}

func (h *DbHandler) ConnectDbWithInput(ctx context.Context, input models.ConnectDbInput) models.Output[models.DbProfileOutput]
func (h *DbHandler) TestDbConnection(ctx context.Context, input models.ConnectDbInput) models.Output[bool]
```
- TS: `ConnectDbWithInput`, `TestDbConnection` trong `@wails/S3Browser/internal/handlers/dbhandler`; class `ConnectDbInput` trong `@wails/S3Browser/models`.
- Request mẫu: `{"profile":{"name":"Connection No.1","color":"#e7f5ff","provider":"postgres","config":{"host":"localhost","port":5432,"database":"","username":"app","sslMode":"prefer","caFile":""},"secret":"pw"},"savePassword":false}`; có id: `{"profile":{"id":"<uuid>","name":"Local","provider":"postgres","config":<config đã lưu>,"secret":"pw"},"savePassword":true}`.
- Response `ConnectDbWithInput`: `Body` = `DbProfileOutput` của hồ sơ đã tạo/đã lưu (`hasSecret` theo kết quả lưu). `TestDbConnection`: `Body=true`.

| Nhánh | `ConnectDbWithInput` | `TestDbConnection` |
|---|---|---|
| Id rỗng, config sai (`validateConfig`) | DBE010 `{name}`, không mở | như cột trái |
| Id có, không tải được hồ sơ / đọc config / giải mã | DBE012; provider không hỗ trợ DBE001 | như cột trái |
| Id có, hồ sơ đã kết nối | `Body` = hồ sơ, không mở thêm | vẫn mở thử riêng rồi đóng |
| Mở kết nối lỗi | `failCall`: DBE016 `{database,host,port}` (mạng), lỗi SQLite như `ConnectDb`, DBE015 quá hạn; không ghi DB app | như cột trái |
| Huỷ (ctx) | `Result=false` im lặng; đã mở thì đóng | như cột trái |
| Mở được, Id rỗng | tạo hồ sơ (`secret` = mật khẩu khi `savePassword`, không thì NULL) → giữ kết nối theo id mới; tạo lỗi → đóng kết nối, DBE010 | đóng kết nối, `Body=true`, không ghi DB app |
| Mở được, Id có | `savePassword` + secret khác rỗng + provider mạng → cập nhật cột secret (lỗi → đóng, DBE010); giữ kết nối | như ô trên |

- Mật khẩu dùng để mở: Id rỗng → `profile.secret`; Id có → `profile.secret` nếu khác rỗng, không thì secret đã lưu. SQLite bỏ qua secret và `savePassword`. Timeout `metaTimeout`. Không có message code, event mới.

#### 4.2.6 `CreateForeignKey`, `OpenErd`, `TakeErdRequests` (branch 8, R6)
```go
func (h *DbHandler) CreateForeignKey(ctx context.Context, input models.CreateForeignKeyInput) models.Output[models.CreateForeignKeyOutput]
func (h *DbHandler) OpenErd(input models.OpenErdInput) models.Output[bool]
func (h *DbHandler) TakeErdRequests() models.Output[[]models.ErdRequest]

// models/db/query_input.go
type CreateForeignKeyInput struct {
    ProfileId string `json:"profileId"`
    Database  string `json:"database,omitempty"`
    Schema    string `json:"schema"`
    Table     string `json:"table"`
    Column    string `json:"column"`
    RefSchema string `json:"refSchema"`
    RefTable  string `json:"refTable"`
    RefColumn string `json:"refColumn"`
    Name      string `json:"name"`
    OnDelete  string `json:"onDelete"`
    OnUpdate  string `json:"onUpdate"`
    DryRun    bool   `json:"dryRun"`
}
// models/db/schema_output.go
type CreateForeignKeyOutput struct { Sql string `json:"sql"` }
// models/db/erd_input.go
type ErdRequest struct {
    ProfileId   string `json:"profileId"`
    ProfileName string `json:"profileName"`
    Provider    string `json:"provider"`
    Database    string `json:"database"` // rỗng với SQLite
    Schema      string `json:"schema"`
}
type OpenErdInput struct { Request ErdRequest `json:"request"`; Dark bool `json:"dark"` }
```
- `CreateForeignKey` chạy trên connection cây (`dbConnOf`), timeout `queryTimeout` (kiểm dữ liệu của bảng lớn có thể lâu); lỗi như §4.2.4; chạy thật thành công → DBS002.

#### 4.2.7 Event giữa hai cửa sổ (branch 8, R6)
Event tới mọi cửa sổ; cửa sổ không liên quan thì không đăng ký. Đăng ký kiểu ở `events.go` của module `db`/`setting`.

| Event | Payload | Bên phát | Bên nhận |
|---|---|---|---|
| `db:connection-changed` | `DbConnectionChanged {profileId, database, connected}`; ngắt với `database` rỗng = cả hồ sơ | Go (B9) | ERD |
| `db:schema-changed` | `DbSchemaChanged {profileId, database}` | ERD, sau khi tạo FK | chính (xoá cache hint) |
| `db:open-table` | `DbOpenTable {profileId, database, schema, table}` | ERD | chính |
| `db:erd-requested` | không có | Go (B10) | ERD, gọi `TakeErdRequests` |
| `setting:applied` | `AppSettings` | chính | ERD |
| `setting:sync-requested` | không có | ERD, khi mở | chính, phát lại `setting:applied` |

### 4.3 Message code mới (branch 4, 8)
| Mã | Loại | Nội dung en | Params |
|---|---|---|---|
| DBE023 | Error | The profile is read-only, changes cannot be committed. | — |
| DBE024 | Error | Cannot update row [{key}]: {detail} | `key`, `detail` |
| DBE025 | Error | Cannot insert row [{key}]: {detail} | `key`, `detail` |
| DBE026 | Error | Cannot delete row [{key}]: {detail} | `key`, `detail` |
| DBW001 | Warn | {applied} change(s) before it were already saved because this MongoDB server is not a replica set and cannot roll back. The data was reloaded. | `applied` |
| DBS001 | Success | Committed {count} change(s). | `count` |
| DBS002 (8) | Success | Foreign key [{name}] was created. | `name` |
| C000018 | Confirm (`confirmModal.json`) | Commit {total} change(s)? {count} row(s) will be deleted. | `total`, `count` |

- DBE024–DBE026 có `errorDetail` rỗng (thông báo DB chỉ nằm trong `detail`); fallback DBE008 (kind lạ) có `errorDetail` = thông báo DB (vòng sửa 1, B8). Nội dung en, params không đổi; FE không đổi.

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
| R2 (4) | `pages/sql/tableStructure.json` | `edit.invalidJson` (bỏ 2026-12-08: F9 cũ sửa JSON đã thay bằng R10) | — | — |
| R10 (3) | `pages/sql/tableStructure.json` | `mongo.view.label` | View | — |
| R10 (3) | `pages/sql/tableStructure.json` | `mongo.view.grid` / `mongo.view.tree` / `mongo.view.json` | Grid / Tree / JSON | — |
| R10 (3) | `pages/sql/tableStructure.json` | `mongo.documentSummary` | (Document) {{count}} Fields | `count` |
| R10 (3) | `pages/sql/tableStructure.json` | `mongo.arraySummary` | (Array) {{count}} Items | `count` |
| R10 (3) | `pages/sql/tableStructure.json` | `mongo.expand` / `mongo.collapse` | Expand / Collapse | — |
| R10 (3) | `pages/sql/tableStructure.json` | `mongo.invalidValue` | "{{value}}" is not a valid {{type}} value. | `value`, `type` |
| R10 (3, Q41) | `pages/sql/tableStructure.json` | `mongo.addField` | Add field | — |
| R10 (3, Q41) | `pages/sql/tableStructure.json` | `mongo.deleteField` | Delete field | — |
| R10 (3, Q41) | `pages/sql/tableStructure.json` | `mongo.fieldName` | Field name | — |
| R10 (3, Q41) | `pages/sql/tableStructure.json` | `mongo.fieldValue` | Value | — |
| R10 (3, Q41) | `pages/sql/tableStructure.json` | `mongo.fieldType` | Type | — |
| R10 (3, Q41) | `pages/sql/tableStructure.json` | `mongo.cancel` | Cancel | — |
| R10 (3, Q41) | `pages/sql/tableStructure.json` | `mongo.invalidFieldName` | Field name must not be empty or start with "$". | — |
| R10 (3, Q41) | `pages/sql/tableStructure.json` | `mongo.fieldExists` | Field "{{name}}" already exists. | `name` |
| R2 (4) | `pages/sql/tableStructure.json` | `edit.commitUnsupported` (xoá) | — | — |
| R5 (5) | `pages/sql/sqlTab.json` | `fileFilter.all` / `fileFilter.sql` / `fileFilter.mongodb` / `fileFilter.redis` | All query files / SQL files / MongoDB files / Redis files | — |
| R5 (5) | `pages/sql/sqlTab.json` | `toast.skippedFiles` (sửa) | {{count}} dropped item(s) were skipped because they are not query files (.sql, .js, .mongodb, .redis, .txt). | `count` |
| R6 (8) | `pages/sql/sqlNavbar.json` | `contextMenu.viewErd` | View ERD | — |
| R6 (8) | `pages/erd/erd.json` (tạo) | `erd.title` / `erd.noTab` | ERD {{schema}} / No diagram is open. Right-click a schema in the main window and choose View ERD. | `schema` |
| R6 (8) | `pages/erd/erd.json` (tạo) | `erd.loading` / `erd.loadError` / `erd.layoutError` / `erd.empty` / `erd.disconnected` | Loading diagram… / Cannot read the schema. / Cannot arrange the diagram. / No tables in this schema. / The connection is closed. Reconnect in the main window to refresh or edit. | — |
| R6 (8) | `pages/erd/erd.json` (tạo) | `erd.refresh` / `erd.fitView` / `erd.zoomIn` / `erd.zoomOut` / `erd.toggleObjects` / `erd.toggleProperties` | Refresh / Fit view / Zoom in / Zoom out / Object list / Properties | — |
| R6 (8) | `pages/erd/erd.json` (tạo) | `erd.primaryKey` / `erd.foreignKey` / `erd.tables` / `erd.foreignKeys` / `erd.search` | PK / FK / Tables / Foreign keys / Search tables and foreign keys | — |
| R6 (8) | `pages/erd/erd.json` (tạo) | `erd.noSelection` / `erd.schema` / `erd.name` / `erd.columns` / `erd.notNull` / `erd.referencedTable` / `erd.referencedColumns` | Select a table or foreign key to see its properties. / Schema / Name / Columns / Not null / Referenced table / Referenced columns | — |
| R6 (8) | `pages/erd/erd.json` (tạo) | `erd.fk.new` / `erd.fk.sqliteUnsupported` / `erd.fk.pickSource` / `erd.fk.pickTarget` | New Foreign Key / SQLite cannot add a foreign key to an existing table. / Click the column that will hold the foreign key. Esc to cancel. / Click the column it references. Esc to cancel. | — |
| R6 (8) | `pages/erd/erd.json` (tạo) | `erd.fk.constraintName` / `erd.fk.onDelete` / `erd.fk.onUpdate` / `erd.fk.preview` / `erd.fk.create` | Constraint name / ON DELETE / ON UPDATE / SQL preview / Create | — |
| R6 (8) | `pages/erd/erd.json` (tạo) | `erd.fk.notCreated` | The database accepted the command but did not create foreign key "{{name}}". The table engine may not support foreign keys. | `name` |
| R8 (3b) | `pages/sql/modals/dbProfileModal.json` | `title.connect` | Connect to database | — |
| R8 (3b) | `pages/sql/modals/dbProfileModal.json` | `form.label.savePassword` | Save password | — |
| R8 (3b) | `pages/sql/modals/dbProfileModal.json` | `form.button.testConnection` | Test connection | — |
| R8 (3b) | `pages/sql/modals/dbProfileModal.json` | `toast.testSucceeded` | Connection test succeeded. | — |

| R11 (4) | `pages/sql/tableStructure.json` | `edit.pickDateTime` | Choose date or time | — |
| R11 (4) | `pages/sql/tableStructure.json` | `picker.date` / `picker.time` / `picker.dateTime` (tiêu đề hộp theo kiểu) | Date / Time / Date and time | — |
| R11 (4) | `pages/sql/tableStructure.json` | `picker.today` | Today | — |
| R11 (4) | `pages/sql/tableStructure.json` | `picker.hours` / `picker.minutes` / `picker.seconds` (aria-label ô giờ) | Hours / Minutes / Seconds | — |

R11 dùng lại `common:button.OK`, `common:button.cancel`, `common:button.close`.

R8 dùng lại `common:button.connect` (nút Connect) và `sqlNavbar:toast.connected` (toast sau khi kết nối).

R7 không có key mới (lỗi nạp hint không hiện chữ; danh sách lệnh Redis tiếng Anh như server trả).

### 4.5 Migration / query
Không có (bảng `db_profiles` giữ schema, provider mới chỉ là giá trị chuỗi; `config` JSON không thêm field).

## 5. Branch
Thứ tự bắt buộc (Q2=A): branch sau chỉ tách từ `origin/SP-21/release` **sau khi** người dùng đã merge PR của branch trước vào `SP-21/release`.

| # | Branch | Yêu cầu | Task | RG | File plan | Phụ thuộc / dùng code của |
|---|---|---|---|---|---|---|
| 1 | SP-21/known_issues_low | R3 | N1, B1, F1, F2 | RG-N1-01..05, RG-B1-01..05, RG-F1-01..03, RG-F2-01 | [plan/known_issues_low.md](plan/known_issues_low.md) | — (đi trước vì cùng sửa `submodule_conn_mng.go`, `dbTreeStore.ts`, `sqlite/actor.rs` với R1/R2) |
| 2 | SP-21/mysql_mssql_connect | R1 | N2, N3, N12, B2, F3, F4 | RG-N2-01..02, RG-N3-01, RG-N12-01, RG-B2-01..03, RG-F3-01..02, RG-F4-01..03 | [plan/mysql_mssql_connect.md](plan/mysql_mssql_connect.md) | merge #1 |
| 3 | SP-21/mongo_redis_connect | R1, R9, R10 | N4, N13, N15, B3, F5, F6, F7, F19, F20, F21, F22 | RG-N4-01..02, RG-N13-01..09, RG-N15-01..02, RG-B3-01, RG-F5-01, RG-F6-01..03, RG-F7-01..02, RG-F19-01, RG-F22-01..04 | [plan/mongo_redis_connect.md](plan/mongo_redis_connect.md) | merge #2 (`multiDatabase`, `PROVIDERS`, `FLAT_PROVIDERS`); R10 thêm commit vào PR #67 (Q31) |
| 3b | SP-21/sql_connect_modal | R8 | B7, F16, F17, F18 | RG-B7-01..03, RG-F16-01..02, RG-F17-01..02, RG-F18-01..03 | [plan/sql_connect_modal.md](plan/sql_connect_modal.md) | merge #3 (`Provider` 7 giá trị, `validateConfig` mongodb/redis, `DbProfileModal` sau branch 3) |
| 4 | SP-21/table_data_commit | R2, rủi ro #20 (Q26–Q28), Q49–Q52; vòng sửa 1 Q53–Q56; R11 (Q57–Q63) | N5, N5b, N6, N6b, N7, N14, B4, F8, F9; vòng sửa 1: N16, N17, N18, N19, B8, E1 (session chính); R11: F23, F24, F25 | RG-N5-01..02, RG-N5b-01..02, RG-N6-01..02, RG-N6b-01..03, RG-N7-01, RG-N14-01..04, RG-B4-01..02, RG-F8-01..02, RG-F9-01, RG-N16-01, RG-N17-01, RG-N18-01, RG-N19-01, RG-B8-01, RG-F23-01..08 | [plan/table_data_commit.md](plan/table_data_commit.md) | #67, #68 đã merge (`table_info` MySQL/SQL Server, trạng thái sửa Mongo R10 + canonical EJSON §4.1.6, `sqlite/mod.rs` sau N13); plan ~37 KB > ngân sách (rủi ro #27) |
| 5 | SP-21/query_file_types | R5 | B5, F10 | RG-B5-01..02, RG-F10-01..03 | [plan/query_file_types.md](plan/query_file_types.md) | merge #4 (`Provider` 7 giá trị) |
| 6 | SP-21/mongo_shell_syntax | R7 (Q10), Q47 | N8, N20 | RG-N8-01..02, RG-N20-01..02; VF-MSS-01..04 | [plan/mongo_shell_syntax.md](plan/mongo_shell_syntax.md) | merge #5 |
| 7 | SP-21/sql_editor_hints | R7 | N9, N10, N11, B6, F11, F12 | RG-N9-01..03, RG-N10-01, RG-N11-01, RG-B6-01, RG-F11-01..03, RG-F12-01..06; VF-SEH-01..10 | [plan/sql_editor_hints.md](plan/sql_editor_hints.md) | merge #6 (method mongosh để gợi ý) |
| 8 | SP-21/erd_view | R6 (Q82–Q90) | N21, B9, B10, F13, F26, F14, F27, F28, F15 | RG-N21-01, RG-B9-01, RG-B10-01, RG-F26-01..02, RG-F15-01..03; VF-ERD-01..11 | [plan/erd_view.md](plan/erd_view.md) | merge #7 (`schemaMetadata`, `GetSchemaMetadata`, `loadSchemaMetadata`, `invalidateHints`) |
| 9 | SP-21/sql_mode_docs | R4 | D1, D2, D3, D4 | RG-D1-01, RG-D2-01 | [plan/sql_mode_docs.md](plan/sql_mode_docs.md) | merge #8 (tài liệu mô tả UI cuối) |

Tổng: 48 task (N 15, B 7, F 22, D 4), 96 kịch bản RG. Vòng sửa 1 branch 4 (2026-12-10) thêm 6 task (N16–N19, B8, E1) và 5 RG (RG-N16-01, RG-N17-01, RG-N18-01, RG-N19-01, RG-B8-01). R11 (2026-12-10) thêm 3 task (F23–F25) và 8 RG (RG-F23-01..08) vào branch 4. Đối chiếu branch 7 (2026-12-14) thêm 4 RG (RG-N9-02, RG-F11-02, RG-F12-04..05), không thêm task. Viết lại branch 8 (2026-12-15) thêm 6 task (N21, B9, B10, F26–F28); RG của branch 8 từ 4 thành 8 (bỏ RG-F15-04, nội dung RG-F15-03 đổi).

## 6. Thứ tự thực hiện (tuần tự, xong branch này mới sang branch sau)
Với từng branch theo bảng mục 5: tách branch từ `origin/SP-21/release` (git-flow) → task N → rust-tester (Docker `S3B_REQUIRE_DB=1` khi branch có test DB mạng) → task B → `go tool wails3 generate bindings -f "-tags=wailsgen" -clean=true -ts` → go-tester (test tạm, xoá sau khi chạy) → task F (branch 9: task D) → react-tester → verifier → code-reviewer → commit, push, PR vào `SP-21/release` (git-flow) → **chờ người dùng merge PR** → branch kế tiếp. Branch không có task của một lớp thì bỏ bước của lớp đó.

## 7. Rủi ro
| # | Rủi ro | Mức độ | Cách giảm thiểu |
|---|---|---|---|
| 1 | Sprint 36 task / 9 branch, mỗi branch chờ merge (vượt ngưỡng ~10 task) | high | Người dùng đã chọn làm đủ (Q1=B); branch độc lập theo thứ tự, có thể dừng sprint sau branch bất kỳ và chuyển phần còn lại sang sprint-22 |
| 2 | B3: OFFSET làm chậm trang sau của bảng SQLite rất lớn | medium | Đo trước/sau ở branch 1 (1.000.000 dòng); vượt ngưỡng ghi trong plan nhánh 1 thì verifier báo FAIL và planner xem lại |
| 3 | `elkjs` Worker (`elk-worker.min.js?url`) trên Vite 8 + WebView2 chưa xác minh | medium | F13 bắt buộc chạy thử trong `wails3 dev` và bản build; không tải được thì dừng báo planner |
| 4 | Thứ tự `AddFilter` quyết định bộ lọc mặc định của hộp thoại Open (docs Wails 403) | low | Đặt "All query files" đầu; test tay ghi vào report |
| 5 | `Bson::try_from(serde_json::Value)` ở bản `bson` đang khoá | low | Đã xác nhận 2026-12-10: `Cargo.lock` `bson` 2.15.0, docs.rs `extjson/de.rs` có `impl TryFrom<serde_json::Value> for Bson` (N8, N20) |
| 6 | MongoDB standalone ghi một phần khi Commit lỗi giữa chừng | medium | DBW001 + nạp lại dữ liệu, bỏ thay đổi chờ; replica set dùng transaction |
| 7 | MySQL "Rows matched" đọc từ `info()` của `mysql_async` chưa xác minh | low | N6 dừng báo planner nếu crate không có |
| 8 | Kiểu nhị phân/ép kiểu PostgreSQL `CAST($n AS <type>)` với kiểu đặc biệt (enum, domain, mảng) | medium | Test Docker PG phủ enum, array, bytea, jsonb |
| 9 | 50.000 cột trong `SQLNamespace` làm popup chậm | low | Namespace dựng một lần (WeakMap), lang-sql lọc theo ngữ cảnh; test đo thời gian dựng |
| 10 | Virtualize chiều cao động `JsonDocumentList` nhảy cuộn | medium | `measureElement` + overscan; test 3 cỡ ở branch 3 |
| 11 | Ảnh tài liệu lệch UI nếu branch trước đổi nhãn sau khi viết | low | R4 làm cuối, nhãn chép từ locale của chính branch 9 |
| 12 | Dependency mới `@codemirror/lang-javascript` (Q12=A): lệch bản `@codemirror/state`/`view` sinh hai bản state (lỗi `Unrecognized extension value`) hoặc phình bundle chính | low | F12 bước 4 cài `^6.2.5`, kiểm `node_modules` chỉ một bản `@codemirror/state`/`view`; `bun.lock` không commit nên CI có thể cài bản mới hơn trong dải `^6` (như các gói `@codemirror/*` khác); verifier kiểm package nằm trong chunk lazy của `SqlWorkspace` (checklist branch 7) |
| 14 | R8 sửa lại `DbProfileModal`/`dbProfileSchema`/`dbProfileStore` ngay sau branch 3 (cùng file, test `DbProfileModal.test.tsx` ≈55 case); thêm branch thứ 10 làm sprint dài hơn | medium | Branch 3b tách sau khi #3 merge (Q2=A), chế độ tạo/sửa không đổi và có RG riêng; R8 có thể chuyển sprint-22 nếu người dùng dừng sprint sớm |
| 15 | Q16: profile mạng không cần mật khẩu (Redis/MongoDB không auth, PostgreSQL trust) lưu không secret nên mỗi lần Connect từ danh sách đều mở modal Connect | low | Modal cho Connect với mật khẩu trống (ô Password không bắt buộc); ghi vào report để người dùng xem lại sau test tay |
| 16 | Modal bị đóng sau khi Go đã tạo profile nhưng trước khi FE nhận kết quả | low | Go kiểm huỷ ngay sau `open` (đóng kết nối, không tạo); FE thấy signal huỷ thì `loadDbProfiles` để danh sách khớp DB app |
| 17 | N13: trait `Driver` dùng GAT (`Cursor<'a>`) + `impl Future + Send` trong trait, future của `run<D>` phải `Send` để `tokio::spawn`; rustc có thể báo lỗi "`Send` is not general enough"/higher-ranked lifetime (chưa xác minh biên dịch, IB3 đầu mục) | medium | rust-native dừng và báo planner kèm lỗi rustc nguyên văn; không tự chuyển sang `dyn`/`Box<dyn Future>` (vi phạm R9 mục hiệu năng) |
| 18 | N13: `block_on` trên thread của Go thay `spawn` + `block_on(JoinHandle)`: `open` dùng `tokio::spawn`/`Handle::current()` trong context của `block_on` (chưa xác minh bằng chạy, IB3 §3.1); serialize JSON kết quả lớn chạy trên thread Go thay vì worker | medium | RG-N13-01/02 phủ mọi `open`; case mới 8 thread đồng thời (`request_path.rs`); đo RG-N13-09 |
| 19 | N13 làm `plan/mongo_redis_connect.md` vượt ngân sách (~43 KB) và chạm cùng file N4 chưa commit; Redis test thật còn BLOCKED | low | Người dùng yêu cầu làm refactor trong branch này; N13 làm sau N4 trên cùng working tree; RG-N13-02 Redis chạy khi Docker restart |
| 20 | SQLite: lệnh ghi (UPDATE/INSERT/Commit) ở tab khác báo `database is locked` sau `busy_timeout` 5 giây khi một tab SQL/Data còn giữ cursor đọc trên connection khác cùng file (hành vi cũ, `rust/src/drivers/sqlite/actor.rs:57`; lộ ra ở VF-MRC-11 vòng 1) | medium | **Đã có hướng xử lý** (Q26=A, Q27, Q28): N14 ở branch 4 bật WAL khi mở connection không read-only và file chưa WAL; RG-N14-01..04, case Rust cursor + UPDATE/Commit chéo connection, VF-TDC-01, `sqlite_perf` ≤ +5%. Còn lại: hồ sơ read-only, share UNC (Q30) và lần chuyển WAL thất bại (Q29) giữ hành vi cũ; cursor giữ lâu làm `-wal` lớn dần (checkpoint không vượt reader); `-wal`/`-shm` hiện cạnh file khi đang kết nối (sao chép riêng file `.sqlite` lúc này có thể thiếu dữ liệu chưa checkpoint); file đổi journal mode vĩnh viễn. Branch 3 giữ VF-MRC-11 chạy UPDATE trước |
| 21 | R10 làm PR #67 rất lớn (thêm N15 + 4 task FE, ~6 file mới) và `plan/mongo_redis_connect.md` vượt xa ngân sách 20 KB | medium | Người dùng chọn làm trong branch 3 (Q31); F19→F22 tuần tự, mỗi task có tiêu chí riêng; reviewer đọc theo task |
| 22 | R10 hiệu năng: 10.000 document × 40 field (400.000 giá trị) phải parse một lần để tính tập cột; mở rộng cột quét lại mọi document; Tree 10.000 node gốc | medium | Parse một lần mỗi hàng (cache `WeakMap` theo mảng hàng), quét tăng dần khi tải thêm trang, hàng + cột virtualize, chỉ ô đang hiện mới tính chữ; react-tester đếm số lần `JSON.parse`; VF-MRC-05/07 chạy trên 12.000 document |
| 23 | R10: document có khoá trùng (Rust giữ theo dây) bị `JSON.parse` gộp; sửa document đó rồi Commit (branch 4) sẽ mất khoá trùng | low | Dữ liệu thật hiếm (driver chuẩn không tạo); ghi vào report; không xử lý thêm (CLAUDE.md §2) |
| 24 | Branch 4 N7: đường đọc JSON của `command.rs` có giữ kiểu canonical (`$numberInt` → Int32…) hay không chưa xác minh (IB5 5.2) | medium | N7 bước 2 bắt buộc test round-trip Int32/Int64/Double/Date; không giữ thì dừng báo planner |
| 25 | R10: collection rỗng (chưa có cột) thì Add row ở Grid không có ô để nhập (`useGridEdit` vẫn mở editor ô (0, 0) không tồn tại) | low | Q41=B: thêm field ở Tree (nút "+" của document mới) rồi field thành cột Grid; F20 bước 4 chặn `getValue`/`editTypeOf` khi cột không tồn tại; VF-MRC-21 |
| 26 | Branch 4: Commit SQL thất bại khi tab Data còn trang chưa tải (`hasMore`): lệnh `commit` tới connection đã bỏ cursor của tab (N5 bước 7), cuộn tiếp báo DBE005 | low | Thay đổi giữ nguyên để sửa và Commit lại (không cần cursor); muốn tải thêm thì Refresh (C000014, bỏ thay đổi). Không đổi `useTableRows` trong sprint này; ghi ở checklist review branch 4 |
| 27 | `plan/table_data_commit.md` ~37 KB vượt ngân sách 20 KB | low | Đã bỏ phần lặp với `plan.md` (§4.1.5, quyết định N14) và chỉ giữ bước thực hiện, hợp đồng, test; còn dài vì một branch có 7 task trên 3 lớp, 6 driver và N14. Tách branch sẽ phá Q2 (tuần tự, merge xong mới tách) mà không giảm tổng nội dung. 2026-12-09: thêm N5b, N6b (Q49–Q51), plan ~50 KB |
| 28 | N5b: chỉ bước chờ `BEGIN IMMEDIATE` huỷ được ngay; khi file không ở WAL (read-only không áp, share UNC Q30, chuyển WAL thất bại Q29) `COMMIT` còn có thể chờ reader trong busy handler 5 s và huỷ lúc đó vẫn trễ; Execute/tableRows chờ khoá vẫn trễ ~5 s khi huỷ (Q49 giữ như cũ) | low | WAL (N14) là trường hợp chính nên `COMMIT` không chờ reader; nếu người dùng cần huỷ ngay cho Execute thì mở yêu cầu riêng (thay busy handler cả connection) |
| 29 | N6b: chuẩn hoá chỉ áp cho tên kiểu SQL Server `tinyint/smallint/int/bigint` và PG `smallint/integer/bigint`; SQL Server alias type trên nền int, cột `bit` nhận `1.0` vẫn failure Msg 245; PG domain trên nền integer, mảng `integer[]` (`{2.0}`) vẫn failure "invalid input syntax" | low | Failure sạch (rollback, DB không đổi, toast DBE024); mở rộng khi có yêu cầu |
| 30 | Branch 4 (review 018 Q3, Q56): bảng không PK dùng mọi cột làm khoá, nên cột không có toán tử `=` (PG `json`/`xml`/`point`, SQL Server `text`/`ntext`/`image`/`xml`) làm mọi UPDATE/DELETE của bảng đó failure (`commit.rs:293-298`) | low | Failure sạch (rollback, DB không đổi, toast DBE024/DBE026 kèm lỗi DB); không sửa code sprint này (người dùng chọn chỉ ghi rủi ro); ghi vào report |
| 31 | Branch 4 N16 (Q53=B) phạm vi bảng ánh xạ: chỉ 4 họ kiểu `character varying(n)`/`character(n)`/`bit(n)`/`bit varying(n)` (kể cả mảng) bỏ độ dài; domain trên nền `varchar(n)` (tên domain, không typmod) cast sang domain VẪN cắt im lặng (đã xác minh postgres:16 ở review 024 B3: domain d5 trên varchar(5), CAST('abcdefgh' AS d5) lưu abcde; người dùng chấp nhận theo Q53=B, sửa hẳn thì quay lại phương án A log 018); `numeric(p,s)`/`timestamp(p)`/`interval(p)` làm tròn như UPDATE thường (quyết định §3 N16) | low | Domain chuỗi có độ dài hiếm trong bảng sửa tay; case Docker N16 phủ 4 họ kiểu + mảng + WHERE bảng không PK + numeric làm tròn; người dùng muốn từ chối giá trị bị làm tròn thì mở yêu cầu mới |
| 32 | Branch 4 N17 (Q54=A): cột SQLite không khai báo kiểu chứa text dạng số chuẩn (`'5'`, `'1.5'`) thì WHERE không khớp nữa ("expected 1 row, matched 0"), SET `"5"` lưu INTEGER; REAL hiện trên lưới bằng chuỗi khác dạng thập phân chuẩn (số rất lớn/nhỏ) không khớp | low | Failure sạch (rollback); trước N17 mọi dòng số của cột không kiểu đều không khớp nên tổng thể tốt hơn; text không chuẩn (`007`) giữ đúng; case N17 kiểm `5`, `1.5`, `007` qua chuỗi `execute` trả |
| 33 | R11: chuỗi ngày giờ MySQL/MariaDB do server trả ở dạng text, định dạng chưa xác minh (IB6 6.1); khác `YYYY-MM-DD HH:MM:SS[.f]` thì ô không đọc được → hộp mở ở hiện tại thay vì giá trị ô (Q62=B), OK sẽ ghi đè | medium | VF-TDC-15/16 kiểm hộp mở đúng tháng/giờ của giá trị trên Docker; KHÔNG ĐẠT vì định dạng thì investigator kiểm `mysql/actor.rs`, planner sửa regex F23 bước 2 |
| 38 | Q62=B: ô có giá trị đặc biệt (PG `infinity`, MySQL `0000-00-00`, SQLite số unix) bấm "..." rồi OK là ghi đè bằng ngày giờ hiện tại | low | Người dùng chủ ý chọn; Cancel/Esc không đổi; thay đổi vẫn chờ Commit và Rollback được |
| 34 | R11: server làm tròn giá trị hộp ghi (SQL Server `smalldatetime` tới phút, `datetime` .000/.003/.007; giây khác 0 vào `smalldatetime` bị làm tròn) như khi gõ tay | low | Chấp nhận (cùng hành vi sửa tay); giá trị sau Commit nạp lại hiện đúng giá trị server |
| 35 | R11 thêm 3 task FE vào PR #69 đã review 2/3 (Q57): phải chạy lại verifier + code-reviewer cả branch; `plan/table_data_commit.md` ~95 KB (rủi ro #27 nặng thêm) | medium | F23–F25 tách mục riêng, không sửa task cũ; verifier chạy lại VF-TDC-02, 10 cùng VF-TDC-12..19 |
| 36 | `@mantine/dates` 9.9.0 đòi peer đúng `@mantine/core`/`@mantine/hooks` 9.9.0: lần nâng Mantine sau phải nâng cả bốn gói cùng bản | low | F23 bước 1 kiểm version; ghi vào report |
| 37 | Modal mở bất đồng bộ (chunk lazy) sau khi editor đã đóng: nếu tab Data bị đóng trong lúc chunk tải lần đầu, OK của hộp ghi vào `setCell` của component đã unmount (không có tác dụng, không lỗi) | low | Chấp nhận; hộp phủ overlay nên Commit/Refresh/Rollback không bấm được khi hộp mở |
| 39 | Branch 6 N20: thứ tự khoá `Value::Object` dựa vào `preserve_order` của `serde_json` do `bson` bật (feature unification, `Cargo.toml` không khai báo) | low | Test N20 `{"ping": 1, "a": 2}` giữ `ping` đứng đầu; `bson` bỏ feature này khi nâng bản thì test fail, rust-native dừng báo planner (không tự sửa `Cargo.toml`) |
| 40 | Branch 6 N20: lỗi EJSON sai dạng (`{"$oid": "zz"}`) nay báo dòng/cột ở **đầu lệnh** thay vì ở giá trị lỗi, chữ lý do theo `bson` `TryFrom` | low | Chỉ đổi vị trí/chữ lý do trong thông báo lỗi; test cũ chỉ kiểm tiền tố/hậu tố; ghi vào report |
| 41 | Branch 6: dán document từ chế độ JSON (relaxed) vào lệnh mongosh: số Int64 hiện dạng số trơn thành Double (luật mongosh); dán vào JSON runCommand thì giữ Int64 | low | Đúng hành vi mongosh (Q10); doc comment `shell.rs` và tài liệu R4 nêu dùng `NumberLong("…")` hoặc JSON runCommand |
| 42 | Branch 6 VF-MSS-03: chỗ FE hiện lỗi đọc lệnh (tab Messages) chưa có trong `investigation.md`; spec tìm chữ lỗi trên toàn trang | low | Code đúng mà spec không thấy chữ → verifier ghi "agent nên sửa: planner" |
| 43 | Branch 7 N11: dạng khoá lệnh con (`config\|get`) và kiểu chứa của `doc_flags`/`flags` (Array hay Set) trong reply `COMMAND DOCS` chưa kiểm bằng chạy | low | `docs.rs` nhận cả hai dạng; test Docker redis 7.4.12 kiểm `CONFIG GET` |
| 44 | Branch 7: popup gợi ý chưa từng được kiểm bằng Playwright (selector, cách gõ để popup tự mở) | low | `e2e-writer` gõ từng phím; không mở được popup trong spec mà app thật mở được thì báo planner đổi case sang `manual` |
| 45 | Branch 7: `plan/sql_editor_hints.md` ~65 KB | low | Sprint-21 không áp giới hạn độ dài; agent chỉ đọc mục task của mình |
| 46 | Branch 7 F12 (Q77=C): editor không tự đóng ngoặc nên lúc gõ giá trị câu luôn thiếu `)`/`}`; cây của `@lezer/javascript` khi thiếu ngoặc (nhất là khi dòng sau còn lệnh khác) chưa kiểm bằng chạy (package chưa cài) | medium | Case test nhánh d, e ở F12 phủ đúng các dạng đó; dạng nào cây không cho ra `VariableName` trong `ArgList` thì `react-frontend` dừng và báo planner, không tự thêm cách dò chữ |
| 47 | Branch 7 (review 011 Q1): PostgreSQL cho phép bảng không có cột (`CREATE TABLE t()`), `schemaMetadata` không trả bảng đó nên không có trong gợi ý và ERD (branch 8) | low | Chấp nhận, không sửa; ghi vào report |
| 48 | Branch 7 (review 011 B3): file SQLite có ít nhất một virtual table thiếu module thì mọi virtual table của file (kể cả FTS5 đọc được) chỉ gợi ý tên, không có cột | low | Chấp nhận: bảng thường vẫn đủ cột và FK; ghi vào report |
| 49 | Branch 7 N10 (rust-tester 014): `schemaMetadata` SQL Server với 1.000 bảng × 50 cột mất 2,63 s và 3,14 s (mục tiêu 2 s chỉ ghi nhận). Editor vẫn gõ được và có keyword, nhưng lệnh khác trên cùng connection cây phải chờ lượt nạp xong; ERD (branch 8) hiện `erd.loading` trong lúc đó. Chưa đo cỡ lớn hơn | low | Chấp nhận, không tối ưu trong branch này: truy vấn không N+1, còn xa timeout 30 s, chưa rõ phần nào chậm. Ghi vào report; đo lại cùng đợt đo hiệu năng SQL đã hoãn |
| 50 | Branch 8: nhiều cửa sổ của Wails v3.1.0 mới kiểm bằng đọc source (docs 403), chưa chạy trên WebView2; server mode không mở cửa sổ thật nên Playwright không phủ mở/focus/đóng | medium | B10 làm trước phần FE để phát hiện sớm; VF-ERD-11 test tay |
| 51 | Branch 8 có 9 task và plan vượt ngân sách 25 KB, do gộp tạo FK (Q82) và đủ bố cục (Q88) | medium | Thứ tự task cho phép dừng sau F27: sơ đồ và cửa sổ đã dùng được, F28 tách ra PR sau nếu cần (hỏi người dùng) |
| 52 | Branch 8: `ALTER TABLE` chờ khoá hoặc kiểm bảng lớn giữ connection cây tới 5 phút, lệnh khác của database đó phải chờ | medium | Huỷ được từ hộp thoại; tab SQL dùng connection riêng nên không bị chặn |
| 53 | Branch 8: MySQL/MariaDB bỏ qua FK không báo lỗi ở engine không hỗ trợ (MyISAM) | low | Nạp lại rồi so tên, không có thì cảnh báo `erd.fk.notCreated` |
| 54 | Branch 8: cửa sổ ERD là một WebView nữa nên tốn thêm RAM | low | Chỉ tạo khi mở ERD; ghi số đo vào report |
| 13 | rustls bản sau có thể bỏ hẳn `ring::default_provider` (sau deprecated 0.23.48); TLS chưa có nhóm trao đổi khoá hậu lượng tử | low | N12 chỉ gỡ cảnh báo; khi bump rustls lớn thì mở việc chuyển `aws_lc_rs` (cần người dùng duyệt dependency) |

## 8. Tiêu chí hoàn thành sprint
- [ ] Unit test FE đạt Branches (C1) và Lines ≥ 95% cho từng file đã đổi; mọi `RG` pass; test hồi quy Go (tạm) và `cargo test` (Docker `S3B_REQUIRE_DB=1`, 0 skip) qua.
- [ ] R1: tạo profile MySQL, MariaDB, SQL Server, MongoDB, Redis (TLS 6 chế độ, CA file) → Connect → cây mọi database; chạy query, Fetch all, Refresh, Loaded rows; MongoDB hiện document JSON, Redis kết quả RESP3; số đo trang 10.000 dòng Docker có trong report.
- [ ] R2: sửa/thêm/xoá dòng 6 DB (SQL + MongoDB) → Commit → toast thành công, nạp lại; lỗi → toast kèm thông báo DB và dòng gây lỗi, không ghi một phần (trừ MongoDB standalone có DBW001); xoá → hỏi kèm số dòng; SQLite read-only không Commit.
- [ ] R3: B3, P1, B4, B2, `closeAll`, Q6, Q8, `estimateSize` 6 list đã sửa; T3/T4/C2/P5 đóng (Q3) và ghi trong report.
- [ ] R4: README, user guide + PDF, ARCHITECTURE có phần SQL đủ 7 ngôn ngữ, ảnh có ghi chú.
- [ ] R5: Open/Save as/kéo thả `.sql`, `.js`, `.mongodb`, `.redis`, `.txt`; bộ lọc và tên mặc định theo provider; hành vi file sprint-20 giữ nguyên.
- [ ] R6: "View ERD" mở cửa sổ ERD riêng nhiều tab, vẽ bảng + FK (nhiều cột, tự tham chiếu, khác schema) cho 5 DB SQL, đủ bố cục; tạo khoá ngoại ở PostgreSQL, MySQL, MariaDB, SQL Server; đóng cửa sổ chính thì thoát app; tải lazy; số đo 200 bảng có trong report.
- [ ] R8: nút Connect chế độ SQL mở modal Connect; Test connection không lưu; Connect thành công tạo profile đang kết nối, mật khẩu chỉ lưu khi tick Save password (bỏ tick sẵn); Connect từ danh sách profile mạng chưa lưu mật khẩu mở modal điền sẵn để nhập mật khẩu; Create/Edit profile như cũ.
- [ ] R10: tab Data collection và kết quả tab SQL MongoDB mặc định Grid; nút Grid/Tree/JSON góc dưới phải; Grid mở rộng/thu gọn cột Document/Array từng cấp bằng nút ở tiêu đề và trong ô (Q39=C); Tree thụt lề + cột kiểu (Int32/Int64/Double/Date phân biệt đúng); tab Data sửa ô/node, thêm/xoá document, thêm field ở Tree, xoá field ở Tree/Grid (Q41=B), Rollback, Changed rows (Commit khoá tới branch 4); tab SQL và JSON chỉ xem; đúng ở 3 cỡ.
- [ ] R11: tab Data 5 DB SQL và MongoDB (Grid, Tree): ô đang sửa của cột ngày/giờ (Q59) hoặc ô Date (Q60) có nút "..." → hộp lịch/giờ theo kiểu → OK ghi giá trị mới giữ phần lẻ/offset (Q61), Cancel không đổi → Commit ghi đúng lên server; ô không đọc được không có nút (Q62); Mongo theo UTC (Q63); đúng ở 3 cỡ.
- [ ] R7: gợi ý theo dialect + schema/bảng/cột kèm kiểu; MongoDB collection/method, method con trỏ sau `find(...)`, hàm giá trị (Q77=C; chỉ cái chạy được); Redis lệnh + cú pháp; nạp lại sau Refresh/DDL; lỗi nạp không toast.
- [ ] Q47: tab SQL MongoDB chèn `-7` bằng JSON runCommand hoặc mongosh → field kiểu Int32 (Tree cột kiểu), `3000000000` qua JSON → Int64.

## 9. Lệch `CLAUDE.md` / `docs/conventions/` cần người dùng cập nhật
- `docs/conventions/process.md` B3.5: quy trình tách branch không chờ PR trước merge; sprint-21 chờ merge từng PR (Q2=A). Người dùng quyết có ghi ngoại lệ vào `process.md` không.
- `docs/conventions/rust.md` mục hợp đồng FFI: thêm method `commit`, `schemaMetadata` và mã lỗi `readOnly`; MongoDB nhận thêm cú pháp mongosh (mô tả trong `command.rs` đổi theo).
- R9 (N13) làm lệch tài liệu sau khi merge (agent không sửa): `docs/conventions/rust.md` dòng 11 (phân lớp `ffi.rs` → `dispatch.rs` → `drivers/<db>.rs` → nên ghi `ffi.rs` → `dispatch.rs` → `drivers/actor.rs` (`run<D: Driver>`) → `drivers/<db>/actor.rs` (`impl Driver`), toàn cục ở `context.rs`) và dòng 48 (runtime: `ffi` `block_on` trên thread gọi, không `spawn` mỗi request); `docs/ARCHITECTURE.md:214-219` và 6 bản dịch (`.de .ja .ru .vi .zh-CN .zh-TW`) còn mô tả `dispatch::call`, `runtime.rs`, `registry.rs` (branch 9 `sql_mode_docs` viết phần SQL của ARCHITECTURE nên mô tả theo `rust/README.md`). `.claude/agents/rust-native.md:22`, `.codex/agents/rust-native.toml:23` chỉ nhắc `dispatch.rs` (vẫn đúng).
- R10: `docs/conventions/rust.md` mục hợp đồng FFI (nếu có mô tả dạng document MongoDB) nên ghi "canonical Extended JSON" (§4.1.6); `requirement.md` chưa có R10 (chỉ ở `logs/checkpoint.md`).
- Branch 7: `.claude/agents/e2e-writer.md` mục Quyền hạn chỉ cho ghi `verify/<slug>/` và cấm sửa `frontend/e2e/**`, trong khi plan giao agent này sửa `frontend/e2e/sql.spec.ts`. Người dùng quyết mở quyền hay giao agent khác, trước bước e2e-writer của branch 7.
- R11: `requirement.md` chưa có R11 (chỉ ở `logs/checkpoint.md` và mục 0 plan này).
- `requirement.md` R1 ghi mục tiêu hiệu năng ở "`CLAUDE.md` mục 8" (thực tế `rust.md`) và `test-env/docker-compose-db.yml` (thực tế `docker-compose.yml`) — chỉ là tham chiếu cũ trong yêu cầu, plan dùng file thực tế.

## 10. Lịch sử thay đổi
- 2026-12-03: tạo plan Pha 1 (CHỜ TRẢ LỜI Q1–Q11).
- 2026-12-03: áp trả lời Q1–Q11 (Q11 mâu thuẫn Q10 → thêm Q12); Pha 2: thêm mục 3 (quyết định mới), 4–9, 9 file `plan/<slug>.md` (N1–N11, B1–B6, F1–F15, D1–D4, 65 RG). Trạng thái chờ Q12 (chỉ F12 bước 4).
- 2026-12-03: áp trả lời Q12=A (thay Q11): MongoDB dùng `@codemirror/lang-javascript`, Redis chữ thường. Sửa: bảng câu hỏi (Q11 bỏ, Q12), mục 5 branch 7, mục 6, rủi ro #12; `plan/sql_editor_hints.md` F12 (bước 4, Phụ thuộc), dòng câu trả lời liên quan. Trạng thái SẴN SÀNG.
- 2026-12-04: P-01 (rust-native báo, log `logs/mysql_mssql_connect/001-rust-native.md`; investigation bổ sung #2): thêm N12 + RG-N12-01 vào `plan/mysql_mssql_connect.md` (task, test được phép sửa `mssql_provider.rs:105` và 2 test `unsupported`, checklist); mục 1.2, 3, 5, 7. Tự quyết hướng (a) `#[allow(deprecated)]`, không poll.
- 2026-12-04: thêm R8 (nút Connect chế độ SQL mở modal kết nối, poll người dùng; investigation "Điều tra bổ sung #2" nút Connect): mục 0, 1.1, 1.2 (4 dòng R8), Q15–Q17, mục 3 (5 quyết định R8: thứ tự lưu/kết nối, method Go mới, dùng lại `DbProfileModal`, sau kết nối, vị trí branch 3b), mục 5 (dòng 3b chờ Pha 2), rủi ro #14. Chờ Q15–Q17 rồi mới viết `plan/sql_connect_modal.md`, hợp đồng §4.2.5, §4.4 R8.
- 2026-12-04: áp Q15=B, Q16=A, Q17=A (R8): trạng thái SẴN SÀNG; mục 1.2 (dòng R8 cấp RG, thêm `DbProfiles.onClickConnect`, tách `create`/`prepare` không sửa), mục 2, mục 3 (2 method Go, phạm vi Q16, toast test), §4.2.5 mới, §4.4 nhóm R8 (4 key), mục 5 dòng 3b (B7, F16–F18, 10 RG) và tổng, rủi ro #15–#16, mục 8 tiêu chí R8; tạo `plan/sql_connect_modal.md`.
- 2026-12-07: thêm R9 (R-refactor `rust/src`, yêu cầu người dùng; investigation "Điều tra bổ sung #3"): task N13 + RG-N13-01..09 trong `plan/mongo_redis_connect.md` (case mới, test được phép sửa chỉ đường dẫn, checklist, tiêu chí); `plan.md` mục 0, 1.2 (4 dòng), 1.3, 3 (Q-RF1..Q-RF4 tự quyết, giữ hành vi), §4.1.1 (tiêu đề), §4.1.5 mới, mục 5, rủi ro #17–#19, mục 9 (rust.md:11,48, ARCHITECTURE ×7); cập nhật theo §4.1.5: `plan/table_data_commit.md` N5 bước 2, 3, 6 + RG-N5-01, `plan/sql_editor_hints.md` N9 bước 2 + RG-N9-01. Không câu hỏi mới.
- 2026-12-08: rust-native báo P1–P5 (log `logs/mongo_redis_connect/003-rust-native.md`); người dùng chấp nhận P1 (`Driver::finish_execute`) và chọn sửa tool `s3b-check` trong branch 3 (P5). Sửa §4.1.5 (hook `finish_execute`, P2, P3); `plan/mongo_redis_connect.md` N13 bước 5 (trait, e, i), bước 7 (dòng sqlserver), case mới N13, checklist verifier (FFI an toàn), checklist review (bất biến `run`, D8/D12). Thêm kịch bản verify `verify/mongo_redis_connect/` (VF-MRC-01..13, M1..M3).
- 2026-12-08: verifier vòng 1 branch 3 (log `logs/mongo_redis_connect/009-verifier.md`) V-01..V-03, lỗi spec/plan, code đúng: VF-MRC-11 chạy UPDATE trước SELECT/Fetch all (SQLite khoá ghi khi tab khác giữ cursor, hành vi cũ → rủi ro #20); `PG_SETUP` của VF-MRC-12 chỉ `count(*)` khi bảng đã có; `plan/mongo_redis_connect.md` "Test cũ được phép sửa" thêm `rust/tests/mongo.rs`, `rust/tests/dispatch_open.rs` (assert `unsupported` theo R1/Q21=1).
- 2026-12-08: người dùng quyết rủi ro #20 (IB4): Q26=A (WAL khi mở, chỉ file chưa WAL, không read-only), Q27 (branch 4), Q28 (test + đo). Thêm N14, RG-N14-01..04 vào `plan/table_data_commit.md` (task, case mới `sqlite_wal.rs`, checklist, Verify Playwright, tiêu chí); mục 1.2 (dòng `sqlite::open`), 2 (Q26–Q30), 3 (quyết định N14), 5 (branch 4, tổng), 7 (#20); tạo `verify/table_data_commit/` (VF-TDC-01). Mở Q29 (fallback), Q30 (UNC): N14 bước 1c, 2 viết theo đề xuất A.
- 2026-12-08: thêm R10 (Mongo Grid/Tree/JSON, người dùng; IB5 `investigation-5.md`; Q31–Q35 đã chốt): ghi Q29=A, Q30=A (khớp N14, không sửa task); mục 0, 1.1, 1.2 (2 dòng), 1.3, 2 (Q31–Q41), 3 (7 quyết định R10), §4.1.6 mới, §4.4 nhóm R10 (+ `edit.invalidJson` bỏ), mục 5 (branch 3, 4, tổng), rủi ro #21–#25, mục 8, 9. `plan/mongo_redis_connect.md`: N15, F19–F22, case mới, RG-N15-01..02, RG-F19-01, RG-F22-01..04, test được phép sửa, checklist, tiêu chí; `verify/mongo_redis_connect/`: VF-MRC-05/06/07 đổi theo Grid mặc định, thêm VF-MRC-14..18, seed `typed_docs`. `plan/table_data_commit.md`: F9 viết lại (Commit Mongo từ trạng thái sửa R10), N7 bước 2 đọc canonical + test round-trip, RG-F9-01, checklist. Q36–Q41 chờ người dùng, plan viết theo đề xuất A.
- 2026-12-09: người dùng duyệt plan R10 và trả lời Q36=A, Q37=A, Q38=A, Q40=A (giữ nguyên), **Q39=C** (nút mở rộng ở tiêu đề và trong ô), **Q41=B** (thêm field ở Tree, xoá field ở Tree/Grid). Sửa: mục 0 (R10), 2 (Q36–Q41), 3 (5 quyết định R10 mới: thêm field chỉ ở Tree, xoá field, tên field, change set không đổi, nút trong ô), §4.4 (8 key `mongo.*` mới), rủi ro #25 (giải bằng "+" ở Tree), mục 8. `plan/mongo_redis_connect.md`: F19 (`MongoEditError`, `canAddField`/`addField`/`canRemoveField`/`removeFields`, `childrenOf` hợp document đang sửa), F20 (nút trong ô, menu Delete field, chặn cột không tồn tại), F21 (hàng "+" và form, nút xoá field), F22 (`onEditError`, toast theo loại lỗi), case mới F19–F22, checklist, tiêu chí; `verify/mongo_redis_connect/`: VF-MRC-18 thêm kiểm không có "+", thêm VF-MRC-19..21, seed `empty_docs`. `plan/table_data_commit.md`: F9 bước 2 + case F9, N7 tiêu chí replace xoá field (change set không đổi dạng). Trạng thái R10 SẴN SÀNG.
- 2026-12-09: đồng bộ plan với code đã sửa theo review vòng 3 (log `logs/mongo_redis_connect/026-code-reviewer.md`, `027-react-frontend.md`, `030-code-reviewer.md`): ghi **Q42=A** (P1: `setCellValues` trong `useTableEdits.ts`, prop `onSetDocs`); mục 2 (Q42), 3 (quyết định trạng thái sửa Mongo), 1.2 (dòng `useTableEdits` R10). `plan/mongo_redis_connect.md`: F19 (`commitDocs` gọi `onSetDocs` một lần, cache `editedDocs` P2, không còn "không sửa `useTableEdits.ts`"), F20 (tạo `pinnedRange.ts`, bước 3a/3b B4), F21 (ghim node đang sửa B5), F22 (file `useTableEdits.ts`, bước 1, 5, 5a), case mới F19–F22 + `useTableEdits`/`pinnedRange`, RG-F22-04, checklist verifier (coverage, `git diff`), checklist review, Verify Playwright, tiêu chí. `verify/mongo_redis_connect/scenario.md`: thêm mô tả VF-MRC-22 (C2), VF-MRC-23 (B4, B5) do react-frontend đã thêm vào spec; bảng kết quả giữ nguyên (Q25).
- 2026-12-09: viết bù kịch bản verify branch 3b: tạo `verify/sql_connect_modal/` (VF-SCM-01..07 auto-ui, VF-SCM-M1..M2 manual) phủ "Tiêu chí xong của branch"; `plan/sql_connect_modal.md` thêm mục Verify Playwright (chỉ trỏ tới thư mục). Không đổi task, hợp đồng, RG.
- 2026-12-09: verifier vòng 1 branch 3b (log `logs/sql_connect_modal/005-verifier.md`): VF-SCM-04 KHÔNG ĐẠT do spec (page mới, backend còn kết nối PG từ VF-SCM-03 nên Connect vào nhánh "đã kết nối" của `connectInput`, không lưu mật khẩu; code đúng B7). Sửa `verify/sql_connect_modal/`: VF-SCM-03 Disconnect cuối case trên cùng page; VF-SCM-04 ghi chú điều kiện; `scenario.md` dòng VF-SCM-03/04. Không đổi task, hợp đồng, RG, case khác.
- 2026-12-09: verifier vòng 2 branch 3b (log `logs/sql_connect_modal/006-verifier.md`): VF-SCM-04 KHÔNG ĐẠT ở bước dọn cuối do spec (hồ sơ đang kết nối → Delete hiện 2 confirm C000003 rồi C000002; `isVisible()` ngay sau right-click không chờ menu nên bỏ qua Disconnect; code đúng). Sửa `verify/sql_connect_modal/verify.spec.mts`: thêm `menuItem`, `openMenu` (chờ mục Delete hiện rồi mới hỏi Disconnect), `disconnect`/`deleteProfile` dùng `openMenu`, `deleteProfile` chờ hết nút cây sau Disconnect; VF-SCM-04, VF-SCM-05 gọi `disconnect` trước `deleteProfile` cuối case; VF-SCM-06 mở menu Edit qua `openMenu`. `scenario.md`: mô tả bước xoá ở mục chuẩn bị. Không đổi code app, task, hợp đồng, RG.
- 2026-12-09: vòng sửa UI branch 3b (log `logs/sql_connect_modal/009-react-frontend.md`: `DbProfileModal` chỉ `Modal.Body` cuộn, header/footer cố định): thêm VF-SCM-08 vào `verify/sql_connect_modal/` (khung 1280x500, cỡ large, PostgreSQL: body cuộn, khung modal không cuộn, tiêu đề đứng yên, footer trong khung nhìn; đặt lại 1920x1080 ngay sau ảnh). `plan/sql_connect_modal.md` mục Verify Playwright: VF-SCM-01..08. Không đổi code app, task, hợp đồng, RG.
- 2026-12-09: chuẩn bị branch 4 sau #67, #68 merge (orchestrator gọi): `verify/table_data_commit/` thêm VF-TDC-02..11 (Commit SQLite, read-only 3 cỡ, PG/MySQL/MariaDB/SQL Server, MongoDB standalone) + VF-TDC-M1 (replica set, manual), helper VF-TDC-01 tổng quát theo tên hồ sơ, bảng kết quả trống; `plan/table_data_commit.md` viết gọn và đồng bộ dòng code (N5 bước 2 trỏ §4.1.5, `Session::new(conn, read_only)` ở `sqlite/mod.rs:94`, dùng lại `quote_ident` 4 driver; N7 thêm `mongodb/mod.rs`, round-trip `-7`; N14 neo `actor.rs:464-465`; B4 dùng `tabFail`; F8 neo dòng, Fetch all khoá + `inert` khi commit; F9 bước 3 bỏ `edit={undefined}`), mục mới "Thứ tự chạy" (nhóm 3 song song: Rust N6→N7 ‖ B4), case mới N7/F8/F9, checklist, Verify Playwright, tiêu chí. `plan.md`: mục 3 (3 quyết định branch 4), mục 5 dòng 4, rủi ro #26, #27. Không đổi hợp đồng §4, mã Q/task/RG.
- 2026-12-09: áp Q49=B, Q50=A, Q51=B (log `logs/table_data_commit/006-rust-tester.md`, `009-rust-tester.md`): `plan/table_data_commit.md` thêm N5b (SQLite huỷ ngay khi chờ khoá ghi, `sqlite/{actor,raw}.rs`), N6b (SQL Server NULL cột nhị phân + số nguyên dạng `2.0`, `commit.rs`), RG-N5b-01..02, RG-N6b-01..02, case mới, test được phép sửa (`mssql_commit.rs` 2 case, `sqlite_commit.rs` case huỷ khi chờ khoá), nhóm 3b trong "Thứ tự chạy" (N5b → N6b → rust-tester → N7), checklist verifier/review, tiêu chí; `verify/table_data_commit/` VF-TDC-09 qty `2.0` → `2:bob:2`. `plan.md`: bảng Q (Q49–Q51, Q52 mở rộng PG chờ, không chặn), §3 hai quyết định (N6b không dùng CAST: `CAST(N'2.0' AS int)` vẫn lỗi), §5 dòng 4, rủi ro #27, #28, #29. Hợp đồng §4 không đổi (JSON `commit`, mã lỗi, message giữ nguyên).
- 2026-12-09: áp Q51 (người dùng xác nhận cách làm: không CAST, chuẩn hoá SET + WHERE, NULL từ khoá) và Q52=B: `plan/table_data_commit.md` N6b mở rộng sang PostgreSQL (`is_integer(dialect, ty)` tách tên theo dialect, `postgres/actor.rs` chỉ doc comment), case mới unit + Docker `postgres_commit.rs` (`integral_decimal_text_into_integer_columns_is_written`), RG-N6b-01 chỉ còn Sqlite/MySql, thêm RG-N6b-03 (PG hành vi cũ), checklist verifier/review, tiêu chí; `verify/table_data_commit/` VF-TDC-06 qty `20` → `2.0` (mong đợi `2:bob:2:`). `plan.md`: bảng Q (Q51, Q52), §3 quyết định N6b PG, §5 dòng 4, rủi ro #29. Hợp đồng §4 không đổi (JSON `commit`, mã lỗi, message giữ nguyên; chỉ chữ tham số gửi server đổi trong Rust).

- 2026-12-10: verifier vòng 1 branch 4 (log `logs/table_data_commit/017-verifier.md`, VTDC-1): VF-TDC-05 KHÔNG ĐẠT do spec (`getByLabel(readOnly, exact)` khớp 0 phần tử vì label Mantine Switch gồm cả mô tả, `.check()` không timeout nên treo 240 s; code đúng). Sửa `verify/table_data_commit/verify.spec.mts` `createSqliteProfile`: `dialog.getByRole('switch', { name: <readOnly> }).check({ timeout: 10_000 })`. Không đổi code app, case khác, task, hợp đồng, RG.
- 2026-12-10: review vòng 1 branch 4 (log `logs/table_data_commit/018-code-reviewer.md`, CHƯA ĐẠT) và trả lời Q53=B (khác đề xuất reviewer), Q54=A, Q55=A, Q56 (sửa Q1, Q2; Q3 chỉ rủi ro), P1 theo reviewer: `plan/table_data_commit.md` thêm N16 (PG bỏ độ dài 4 họ kiểu cắt chuỗi trong `CAST`), N17 (SQLite cột không kiểu `CAST(? AS NUMERIC)` cho số dạng chuẩn), N18 (`ensure_wal` busy_timeout 0, `set_busy` chuyển sang `mod.rs`), N19 (SQL Server ROLLBACK khi COMMIT lỗi), B8 (`errorDetail` rỗng cho DBE024–026), E1 (session chính: service `mongo-rs` cổng 10037 trong `test-env/`), case mới N16/N17/N18/T1/B8, RG-N16-01, RG-N17-01, RG-N18-01, RG-N19-01, RG-B8-01, test được phép sửa (`sqlite_wal.rs` case (e) thêm assert, doc `mongo_commit.rs`), "Thứ tự chạy" nhóm 5 (Rust ‖ Go ‖ E1) và 6 (rust-tester), checklist, tiêu chí; ghi chú N6b/N14 "Không được làm". `plan.md`: bảng Q (Q53–Q56), §3 (5 quyết định: N16 phạm vi kiểu + numeric/timestamp/interval giữ typmod, N17 phạm vi, N18, E1, B8/N19), §4.3 ghi chú `errorDetail`, §5 dòng 4 + tổng, §7 #30–#32. JSON `commit` §4.1.2 và message en không đổi; không sinh lại bindings; kịch bản Playwright không đổi.
- 2026-12-10: thêm R11 (người dùng, Q57–Q60; `investigation-6.md`): mục 0, 1.1, 1.2 (4 dòng), 1.3, §2 Q57–Q60 (đã trả lời) + Q61–Q63 (hỏi, plan viết theo đề xuất A), §3 7 quyết định R11 (U1–U9), §4.4 nhóm R11 (9 key), §5 dòng 4 + tổng, §7 #33–#37, §8, §9. `plan/table_data_commit.md`: F23–F25, nhóm 7, case mới F23–F25, RG-F23-01..08, test cũ được phép sửa (fixture `columnTypes`), checklist verifier/review, tiêu chí. Verify: VF-TDC-12..19 (`scenario.md`, `verify.spec.mts`; helper `openNetworkTable`/`dockerSql`/`prepareSql` nhận kiểu hẹp hơn, VF-TDC-01..11 không đổi). Không task Go/Rust, không sinh bindings.
- 2026-12-10: người dùng duyệt plan R11, trả lời Q61=A, Q62=B (khác đề xuất), Q63=A. Áp Q62=B: bỏ `canPickText`, `GridPicker.canPick(row, col)` không xét giá trị ô (F23 bước 2, F24 bước 3/6, F25 bước 1/2), ô không đọc được mở hộp ở hiện tại và OK ghi đè với hậu tố mặc định; case mới F23–F25, checklist review, §2, §3 (U3/U4), §7 #33 + #38 mới; VF-TDC-12 đổi `not-a-date`/`1704164645` từ "không nút" sang "có nút, mở ở hiện tại, OK ghi đè" (Commit 3 thay đổi), giữ "không nút" cho TEXT và SQLite TIME.
- 2026-12-10: verifier vòng 3 branch 4 (log `logs/table_data_commit/028-verifier.md`, VTDC-01, VTDC-02; log planner `029-planner.md`): spec sai, code đúng. `verify.spec.mts` `choose` chọn ngày qua helper mới `dayButton` (nút trong `table`, chữ đúng số ngày, bỏ `[data-outside]`/`[data-hidden]`, kiểm `data-selected` sau khi bấm) thay cho `getByRole('button', { name: <số> })` (tên truy cập Mantine là `15 January 2024`); bỏ `mode: 'serial'` của describe VF-TDC-12/13/19 (mỗi case đã tự tạo lại dữ liệu qua `freshDatesTable`). `scenario.md` mục dữ liệu R11 cập nhật cách chọn ngày. Không đổi ý nghĩa case, task, hợp đồng, RG.
- 2026-12-10: đối chiếu branch 6 `mongo_shell_syntax` với release 7d4f6fd (orchestrator gọi trước khi code): `command.rs` không đổi từ khi viết plan (`git diff 512519a 7d4f6fd` không có file này), `actor.rs`/`ejson.rs` đổi ở N13/N15 nhưng N8 không chạm; `Bson::try_from` xác nhận (rủi ro #5). Áp Q47: §2 thêm Q47, §1.2 dòng `command::parse`, §3 sửa quyết định N7 + thêm quyết định N20, §4.1.4 kiểu số và dạng lỗi, §5 dòng 6, §7 #5 và #39–#42, §8. `plan/mongo_shell_syntax.md`: thêm "Thứ tự chạy", N8 neo dòng + luật số theo giá trị + dạng lỗi/vị trí, task N20, RG-N8-02 đổi `drivers::request` → `dispatch::ask`, RG-N20-01..02, test cũ được phép sửa, Verify Playwright. Viết `verify/mongo_shell_syntax/` (VF-MSS-01..04).
- 2026-12-10: đối chiếu branch 5 `query_file_types` với code release 39a5526 (orchestrator gọi trước khi code): Go/FE phần file query không bị branch 1–4 đổi, chỉ lệch dòng. `plan/query_file_types.md`: thêm "Thứ tự chạy" (tuần tự); B5 bước 2–6 neo dòng và đặt tên helper (`queryFileGroup`, `groupOf`, `labelOr`, `withDefaultExt`, `isQueryFile`) để go-tester gọi được; tiêu chí xong B5 theo tên đó; RG-B5-01 đổi đối tượng sang `withDefaultExt` (cũ trỏ tới "hàm tách xử lý kết quả hộp thoại" không có trong code/task; nhánh huỷ/lỗi giữ nguyên, phủ bằng review + VF-QFT-M1/M2); F10 bước 2 ghi import `useDbProfileStore`/`Provider` (không vòng import), bước 3–4 neo dòng; dùng lại `chooseFile` (submodule_profile_mng.go:452-475), `getDbProfileById` (dbProfileStore.ts:64, 141); test cũ được phép sửa neo dòng (`sqlTabStore.file.test.ts:255,354,380,505,614`, `SqlWorkspaceFiles.test.tsx:150`); mục Verify Playwright. `plan.md` §1.2 dòng R5 neo dòng. Tạo `verify/query_file_types/` (VF-QFT-01..02 auto-ui, M1..M5 manual). Không đổi hợp đồng §4.2.3, §4.4, mã task/RG, phạm vi.
- 2026-12-14: review vòng 1 branch 6 (log `logs/mongo_shell_syntax/006-code-reviewer.md`, đã sửa ở `007-rust-native.md`): `plan/mongo_shell_syntax.md` bổ sung N8 bước 1 (method thiếu `(`, B2), bước 4 (số trơn trong thẻ EJSON B4, `NumberLong` ngoài ±(2^53-1) B5), bước 5 (toán tử `$` B1, tuỳ chọn lạ B3, `getCollection` B6); N20 số đo bộ nhớ thực tế (P1, không sửa trong branch này); checklist verifier/review. Không đổi hợp đồng §4.1.4, mã task/RG, kịch bản verify.
- 2026-12-14: đối chiếu branch 7 `sql_editor_hints` với code HEAD 1842da4 (Q74=A; `investigation/bs-7.md` L1–L18, C1–C8): `plan/sql_editor_hints.md` thêm "Thứ tự chạy", "Quyết định kỹ thuật", "Verify Playwright" (VF-SEH-01..08), sửa N9–N11, B6, F11, F12, case mới, RG (thêm RG-N9-02, RG-F11-02, RG-F12-04..05), test được phép sửa, checklist. Mở Q77. `plan.md`: trạng thái, §2, §3 (R7 cache hint), §5, §7 #12, #43–#45. Không đổi hợp đồng §4.1.3, §4.1.5, §4.2.4; branch 8 `erd_view` không phải sửa.
- 2026-12-14: áp Q77=C, Q78 (duyệt branch 7): `plan/sql_editor_hints.md` Quyết định kỹ thuật, F12 bước 3 (nhánh d method con trỏ, e hàm giá trị, f), case test F12, VF-SEH-09..10, giao `e2e-writer` sửa `frontend/e2e/sql.spec.ts:60`, checklist, tiêu chí, ghi chú `package.json` (biome 2.6.11, Mantine ^9.9.1). `plan.md`: trạng thái, §2, §5, §7 #45–#46, §8, §9. Không đổi mã task/RG, hợp đồng.
- 2026-12-14: review vòng 1 branch 7 (log `logs/sql_editor_hints/011-code-reviewer.md`: P1, B1, B2, B3, C1, T1): `plan/sql_editor_hints.md` thêm "Sửa sau review vòng 1"; sửa C2, N9 bước 4 (chữ ký có `cancel`, đường lùi virtual table), N10 bước 1 (3 truy vấn không join), F11 bước 4 (nhánh lỗi `loadDbSchemas`), F12 bước 2 (mốc Redis 7.4), F12 bước 5 (ghi ref cả khi `loading`), case mới, checklist; thêm RG-N9-03, RG-F11-03, RG-F12-06. `plan.md` §5, §7 #45, #47 (Q1 không sửa), #48. Không đổi hợp đồng §4.1.3, §4.2.4, kịch bản verify.
- 2026-12-14: số đo SQL Server của N10 vượt 2 s (log `logs/sql_editor_hints/014-rust-tester.md`): giữ mức chỉ ghi nhận, không thêm task. `plan/sql_editor_hints.md` N10 (Hiệu năng), checklist verifier; `plan.md` §7 #49.
- 2026-12-15: viết lại branch 8 `SP-21/erd_view` theo yêu cầu người dùng (Q82–Q90): ERD ở cửa sổ riêng nhiều tab, bố cục Navicat, tạo khoá ngoại. `plan/erd_view.md` viết lại toàn bộ; bỏ phần tab ERD trong `sqlTabStore`, `SqlTabPage`, `SqlTabLabel`. `plan.md`: §0, §1.1, §1.2, §2, §3, §4.1.1, §4.1.7, §4.2.6, §4.2.7, §4.3, §4.4, §5, §7 #50–#54, §8. `plan/sql_mode_docs.md` sửa các chỗ nói về ERD. Người dùng duyệt cùng ngày (Q91).
