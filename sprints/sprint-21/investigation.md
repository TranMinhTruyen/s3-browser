# Điều tra sprint-21

- Cập nhật: 2026-12-03
- Commit gốc: 512519a (staging, tag `v1.1.0-beta.20`). Working tree: `sprints/sprint-21/requirement.md` (M), `sprints/sprint-21/logs/` (??).
- Phạm vi: R1–R7 (R4 chỉ ghi dữ kiện tài liệu). Không có code thay đổi chưa commit ngoài hai đường dẫn trên.

## 0. Độ mới của graph
- `graphify-out/graph.json` build 2026-12-03 09:49; commit mới nhất 2026-12-03 13:40 (squash merge sprint-20 #63). `git log --since` chỉ ra đúng một commit đó (nội dung sprint-20); graph đã có node của sprint-20 (`dbObjectSource.ts`, `DbTreeRow.tsx`, `SqlTabDetail.file.test.tsx`, `ListDatabases`), nên coi là khớp code trừ phần bên dưới.
- `find -newer graph.json` liệt kê rất nhiều file Go/FE: do mtime lúc checkout, không phản ánh sửa nội dung (`git status` sạch ngoài sprint-21). Không dùng được làm danh sách "file đổi sau graph"; mọi `file:dòng` dưới đây đã đọc trực tiếp bằng Read/Grep.
- `graphify query "PostgreSQL connect ConnectDb listDatabases schemaTree Rust db module"` chỉ trả node FE/Go ở mức file, không trả nơi gọi chi tiết; `graphify affected` chưa chạy cho symbol FE vì bậc gọi lấy bằng Grep (xem mục 11). Mọi nơi gọi gián tiếp dưới đây lấy bằng Grep.
- Định nghĩa của T3, T4, C2, P5 (R3 sprint-19) **không còn trong repo**: `sprints/sprint-19/logs/` không được commit (`git ls-tree` ở `11ea726`, `5167456` không có), `report.md`/`plan.md` chỉ ghi nhãn. Xem mục 10 (#1).

## 1. R1: Nối Go/FE cho 6 DB mạng

### 1.1 Luồng hiện tại (PostgreSQL đã nối thật ở sprint-20 R4, SQLite thật, 5 DB còn lại chưa nối)

**FE**
- Modal profile: [DbProfileModal.tsx:67-81](frontend/src/pages/sql/modals/dbProfile/DbProfileModal.tsx) `providerOptions` chỉ `postgres`, `sqlite` (dòng 72-76); nhánh form `provider === 'postgres' ? ... : sqlite` ở dòng 162; khóa ô khi đang kết nối ở dòng 131. Schema/form: [dbProfileSchema.ts:41](frontend/src/pages/sql/modals/dbProfile/dbProfileSchema.ts) `provider: z.enum(['postgres','sqlite'])`, kiểm host/username/port ở 58-71, `getDefaultDbProfileForm` mặc định `provider:'postgres'`, port 5432 (73-88), `toFormValues` (91-107), `toDbProfileInput` (110-123, chỉ 2 nhánh, `caFile` chỉ gửi khi `verify-ca|verify-full`: `CA_FILE_MODES` dòng 9). `SSL_MODES` 6 giá trị dòng 7 (khớp Q34).
- Store profile: [dbProfileStore.ts:13-19](frontend/src/pages/sql/stores/dbProfileStore.ts) `type Provider = 'sqlite' | 'postgres'`, `PROVIDER_LABEL_KEY` ánh xạ sang key i18n `sqlite|postgresql`; `loginDatabase` mặc định `'postgres'` (dòng 60); `connectDbProfile` gọi `ConnectDb` ([dbProfileStore.ts:2](frontend/src/pages/sql/stores/dbProfileStore.ts) import).
- Cây: [dbTreeStore.ts:122-183](frontend/src/pages/sql/stores/dbTreeStore.ts) `loadTree`: `provider === 'sqlite'` (dòng 129) → `loadSchemas(profileId, null)`; mọi provider khác coi là PostgreSQL → `listDatabases` → `tree.databases`, tự `openDatabase(loginDb)` lần đầu (dòng 157-182); `loadDbSchemas` (86-120) gọi `loadSchemas` rồi `CloseDatabase` khi lỗi. `openDatabase`/`closeDatabase` từ dòng ~262 (đọc đến 316), `dbs[database]` trạng thái `loading|ready`.
- Dựng node: [dbObjectSource.ts:93-142](frontend/src/pages/sql/utils/dbObjectSource.ts) `buildTreeNodes`/`buildDatabaseNodes` (node database `state: closed|loading|ready`, cache `readyNodes` WeakMap 110-142); gọi IPC: `loadSchemas` 151-159, `listDatabases` 162-168, `loadTableInfo` 181-182, `openTableRows` 267-272, `fetchTableRows` 275-280, `streamCursorRows` 188-250 (stream `db-fetch-rows`). `NodeKind` gồm `database|schema|group|table|view|index|trigger` (dòng 22).
- Hàng cây: [DbTreeRow.tsx:48-110](frontend/src/pages/sql/navbar/DbTreeRow.tsx): icon xám khi database chưa `ready` (60), double click mở database `closed` (70-76), `data-profile-key`/`data-database` chỉ đặt cho node `database` (87-88). Menu chuột phải dùng một `Menu.ContextMenu` chung: [DbProfiles.tsx:150-161, 307-394](frontend/src/pages/sql/navbar/DbProfiles.tsx) (mục `contextMenu.openDatabase/closeDatabase/connect/disconnect/refresh/edit/delete`).
- Tab SQL: [SqlTabActionBar.tsx](frontend/src/pages/sql/components/SqlTabActionBar.tsx) combobox profile + combobox database (hiện khi `databaseOptions` khác null). [SqlTabDetail.tsx:21,54-58,65-71](frontend/src/pages/sql/components/SqlTabDetail.tsx): `PROVIDER_DIALECT: Record<Provider, SqlDialect> = {sqlite:'sqlite', postgres:'postgresql'}`; `loginDb` chỉ khác null khi `profile?.provider === 'postgres'` (57-58) nên combobox database chỉ có với PG.
- Kết quả: [SqlResultPanel.tsx](frontend/src/pages/sql/components/sqlResult/SqlResultPanel.tsx) + `DataGrid` (`components/display/dataGrid/DataGrid.tsx`); `FieldInput` type `json` đã có ([FieldInput.tsx:38,88](frontend/src/components/inputs/FieldInput.tsx)) nhưng chưa ai dùng cho kết quả DB; hiện `DataGrid` hiển thị ô là chuỗi. Runner: [useSqlRunner.ts:124-221](frontend/src/pages/sql/hooks/useSqlRunner.ts) `loadMore` (`FetchRows all:false`), `fetchAllRows` (`streamCursorRows`).
- Tab Data của bảng: [TableDataView.tsx](frontend/src/pages/sql/components/tableStructure/TableDataView.tsx) + [useTableRows.ts](frontend/src/pages/sql/hooks/useTableRows.ts) (Fetch all, Loaded rows, Refresh sprint-19 follow-up).

**Go**
- Handler [db_handler.go:20-149](internal/handlers/db_handler.go): `ConnectDb`, `DisconnectDb`, `ListDatabases`, `OpenDatabase`, `CloseDatabase`, `GetSchemaTree`, `GetTableInfo`, `ExecuteSql`, `OpenTableRows`, `FetchRows`, `CloseDbTab`, các hàm file (R5). Module: [module.go:121-269](internal/modules/db/module.go).
- Provider hằng: [submodule_profile_mng.go:18-21](internal/modules/db/submodule_profile_mng.go) chỉ `providerSqlite`, `providerPostgres`. `validateConfig` (82-108): chỉ 2 provider, còn lại `errInvalidConfig` "unsupported provider" (107); `sslModes` map 6 chế độ (29-31), `defaultSslMode = "prefer"` (26). `prepare` (126-144): `seal(input.Secret)` chạy cho mọi provider (xem Q6 ở 3).
- Config model: [db_profile_input.go:5-15](models/db/db_profile_input.go) `DbProfileConfig{FilePath,ReadOnly,Host,Port,Database,Username,SslMode,CaFile}` (chú thích "// postgres"); `DbProfileInput`, `DbProfileRefInput{ProfileId, Database}`.
- Mở kết nối: [submodule_conn_mng.go:95-151](internal/modules/db/submodule_conn_mng.go) `openParams`, `tlsParams`, `profileParams` (2 nhánh sqlite/postgres, `errUnsupported` cho phần còn lại ở 150). `connect` (193-243): chỉ `p.Driver == providerPostgres` mới đặt `main.dbs` (231-233). `dbName` (351-359), `tabConnOf` (366-430, clone `params.Database = db` chỉ cho postgres ở 385-387), `dbConnOf` (434-450), `schemaTree` (467-488), `tableInfo` (491-513), `listDatabases` (516-540, từ chối khi không phải postgres ở 526-528), `openDatabase` (544-612, 551-553 từ chối non-postgres), `closeDatabase` (616-658, 623 chỉ postgres). `open` (171-178): chỉ bọc `openError` (DBE016) khi `Driver != providerSqlite` (174).
- Native: [native_windows.go:15-58](internal/modules/db/native_windows.go), [submodule_native_mng.go:119-178](internal/modules/db/submodule_native_mng.go) `callNativeRaw`, `callNative[T]`; `failCall` map mã Rust → DBE0xx (247-277).
- Truy vấn: [submodule_query_mng.go](internal/modules/db/submodule_query_mng.go) `executeParams`, `fetchParams`, `tableRowsParams` (14-38), `streamFetchAll` (53-140, `HandleStream("db-fetch-rows")` ở 52).
- Model kết quả [query_output.go:6-40](models/db/query_output.go) `DbColumn{Name,Type}`, `StatementResult` (Rows `[][]*string`); `SchemaNode` ↔ [schema_output.go:10-21](models/db/schema_output.go) `DbSchema{Name,Tables,Views,Indexes,Triggers}`.

**Rust** (`rust/src`, một crate `s3b_db` + hai crate phụ `rust/crates/s3b_ffi`, `rust/crates/s3b_file`)
- [dispatch.rs:27-72](rust/src/dispatch.rs) `route`: `open`, `close`, `execute`, `fetch`, `schemaTree`, `listDatabases`, `tableInfo`, `tableRows` (dòng 31-63). Thêm method mới = thêm nhánh ở đây + biến thể `Cmd`.
- [drivers/mod.rs:52-63](rust/src/drivers/mod.rs) enum `Cmd`; **`supported_by` (76-85)**: `TableRows|SchemaTree|TableInfo` chỉ `sqlite | postgres`; `ListDatabases` chỉ `postgres`. `open` chọn driver theo `p.driver` (`sqlite`, `postgres`, `mysql|mariadb`, `sqlserver`, `mongodb`, `redis`) ở 100-112. `request()` (130-166) gửi `Job` tới actor và từ chối trước khi tới actor nếu `!supported_by`.
- Actor của 4 driver mạng trả `unsupported()` cho các lệnh trên: [mysql/actor.rs:317-332](rust/src/drivers/mysql/actor.rs), [sqlserver/actor.rs:432-448](rust/src/drivers/sqlserver/actor.rs), [mongodb/actor.rs:297-312](rust/src/drivers/mongodb/actor.rs), [redis/actor.rs:237-252](rust/src/drivers/redis/actor.rs). Mẫu cài thật: [postgres/actor.rs:421-447](rust/src/drivers/postgres/actor.rs) → [postgres/schema.rs:38-111, 150-260](rust/src/drivers/postgres/schema.rs) (`list_databases` 38-49: `pg_database` bỏ template; `schema_tree`: 4 truy vấn gom theo schema; `table_info`: truy vấn catalog theo OID). SQLite: [sqlite/schema.rs:50, 113](rust/src/drivers/sqlite/schema.rs), [sqlite/actor.rs:119-150, 404-440](rust/src/drivers/sqlite/actor.rs) (`table_rows` = `SELECT * FROM schema.table` dùng chung `execute`, kiểm tồn tại trước).
- Kiểu kết quả: [protocol/mod.rs:225-310](rust/src/protocol/mod.rs) `NamedOn`, `SchemaNode{name,tables,views,indexes,triggers}`, `ListDatabasesResult{databases}`, `SchemaTreeResult`, `ColumnInfo{cid,name,ty,not_null,default_value,pk}`, `IndexInfo`, `ConstraintInfo`, `ForeignKeyInfo{id,columns,ref_table,ref_columns,on_update,on_delete}`, `TableInfoResult`. `OpenParams` (67-96): `driver`, `path`, `read_only` (chỉ SQLite), `host`, `port`, `database` ("Redis: số DB"), `username`, `password`, `tls{mode,ca_file}`. Cổng mặc định: mysql 3306 ([mysql/mod.rs:53](rust/src/drivers/mysql/mod.rs)), sqlserver 1433, mongodb 27017, redis 6379, postgres 5432.
- Đường dẫn Rust cho kết quả MongoDB/Redis đã có (Q25 một cột `document`, Q26 RESP3): [mongodb/ejson.rs](rust/src/drivers/mongodb/ejson.rs), [redis/value.rs](rust/src/drivers/redis/value.rs). Không có lệnh Rust nào liệt kê database/collection (Mongo) hay `databases` (Redis); [mongodb/command.rs:12,32](rust/src/drivers/mongodb/command.rs) chỉ nhắc `listDatabases` như một lệnh `runCommand` bất kỳ.

### 1.2 File cần sửa / tạo
| File | Sửa/Tạo | Lý do | Dòng liên quan |
|---|---|---|---|
| `rust/src/drivers/mod.rs` | Sửa | `supported_by` hiện loại 5 driver; thêm lệnh nếu cần (`schemaRelations`/hint, R2/R6/R7 dùng chung) | 52-63, 76-85 |
| `rust/src/drivers/mysql/{actor,mod}.rs` + file schema mới (đề xuất theo mẫu `postgres/schema.rs`) | Sửa/Tạo | `schemaTree`, `tableInfo`, `tableRows`, `listDatabases` đang `unsupported` (MySQL và MariaDB dùng chung driver) | actor.rs 317-332 |
| `rust/src/drivers/sqlserver/{actor,mod}.rs` + schema | Sửa/Tạo | như trên | actor.rs 432-448 |
| `rust/src/drivers/mongodb/{actor,mod}.rs` + schema | Sửa/Tạo | liệt kê database, collection; quy đổi sang `SchemaNode` | actor.rs 297-312 |
| `rust/src/drivers/redis/{actor,mod}.rs` + schema | Sửa/Tạo | db số (`databases` của server); không có bảng | actor.rs 237-252 |
| `rust/src/protocol/mod.rs` | Sửa | thêm kiểu nếu cần (Mongo/Redis, `OpenParams.database` của Redis đã có) | 67-96, 225-310 |
| `rust/tests/*.rs`, `rust/tests/unit/drivers/<db>/*.rs` | Sửa/Tạo | test DB thật `S3B_REQUIRE_DB=1`; file hiện có `mysql.rs`, `mssql.rs`, `mongo.rs`, `redis.rs`, `postgres_schema.rs` (mẫu), `sqlite_schema.rs` | — |
| `internal/modules/db/submodule_profile_mng.go` | Sửa | thêm provider, `validateConfig`, port mặc định, `sslModes` dùng chung 6 DB | 18-31, 82-108 |
| `internal/modules/db/submodule_conn_mng.go` | Sửa | `profileParams` thêm provider; mọi chỗ `== providerPostgres` thành "DB có nhiều database" (`connect` 231, `dbName` 352, `tabConnOf` 385, `dbConnOf` 441, `listDatabases` 526, `openDatabase` 551, `closeDatabase` 623); `open` DBE016 | các dòng trong 1.1 |
| `internal/modules/db/module.go` | Sửa | mã lỗi mới nếu cần (DBE023 là mã trống kế tiếp); comment `ConnectDb/ListDatabases` ghi "postgres" | 20-83, 177-200 |
| `models/db/db_profile_input.go` | Sửa | `DbProfileConfig` chú thích "postgres", cần trường theo provider (vd. Redis `databases`, MongoDB auth db nếu cần) | 5-15 |
| `frontend/bindings/**` | Sinh lại (skill `wails3-bindings`) | khi đổi model/handler; bị chặn ghi tay | — |
| `frontend/src/pages/sql/stores/dbProfileStore.ts` | Sửa | `Provider`, `PROVIDER_LABEL_KEY`, `loginDatabase` | 13-19, 60 |
| `frontend/src/pages/sql/modals/dbProfile/DbProfileModal.tsx`, `dbProfileSchema.ts` | Sửa | chọn 7 provider, port mặc định theo DB, form theo provider, chọn `caFile` bằng hộp thoại native (plan 10.13; hiện `caFile` chỉ là ô text — chưa xác minh có nút chọn file, xem `form` quanh dòng 162-250) | modal 67-81, 131, 162; schema 41, 58-123 |
| `frontend/src/pages/sql/stores/dbTreeStore.ts` | Sửa | `loadTree` rẽ nhánh theo `provider === 'sqlite'` (129); Redis db số; MongoDB | 122-183, 262-330 |
| `frontend/src/pages/sql/utils/dbObjectSource.ts` | Sửa | `NodeKind`/dựng node cho collection (MongoDB), db số (Redis) | 22-30, 93-142 |
| `frontend/src/pages/sql/navbar/DbTreeRow.tsx`, `DbProfiles.tsx`, `DbProfileItem.tsx` | Sửa | icon/menu theo loại; nhãn provider | DbProfileItem.tsx:39, 121 |
| `frontend/src/pages/sql/components/SqlTabDetail.tsx`, `SqlTabActionBar.tsx` | Sửa | `PROVIDER_DIALECT`, `loginDb` chỉ postgres, combobox database | SqlTabDetail 21, 54-58 |
| `frontend/src/pages/sql/components/sqlResult/SqlResultPanel.tsx`, `DataGrid.tsx` | Sửa/Tạo | hiển thị MongoDB một cột JSON (`FieldInput` json, virtualize, đo động chiều cao dòng) | plan 10.13 |
| `frontend/src/locales/<7>/pages/sql/{sqlNavbar,sqlTab}.json`, `modals/dbProfileModal.json`, `messages/ipcMessage.json` | Sửa | `dbType.*`, `form.dbType.*`, DBE mới | sqlNavbar.json:32-35; dbProfileModal.json:43-46 |
| `test-env/docker-compose.yml`, `test-env/db/db.env` | Không sửa (dùng) | **không có `docker-compose-db.yml`** như `requirement.md` ghi; là `docker-compose.yml` gộp. Cổng 10030–10036 | db.env:11-18 |

### 1.3 Symbol đang có bị chạm
| Symbol | Vị trí | Chữ ký hiện tại | Nơi gọi trực tiếp | Nơi gọi gián tiếp (tới handler/page) | Test sẵn có |
|---|---|---|---|---|---|
| `Cmd::supported_by` | rust/src/drivers/mod.rs:76 | `fn supported_by(&self, driver: Option<&str>) -> bool` | `request` (mod.rs:150) | `dispatch::route` → FFI `s3b_call` → Go `callNative` | `rust/tests/unit/dispatch.rs`, `rust/tests/dispatch_open.rs`; nhiều test driver (`rust/tests/unit/drivers/*/actor.rs`) |
| actor `Cmd::SchemaTree/TableInfo/TableRows/ListDatabases` (mysql, sqlserver, mongodb, redis) | actor.rs như 1.1 | trả `Err(unsupported())` | `drivers::request` | Go `schemaTree`/`tableInfo`/`listDatabases`/`openTableRows` → handler `GetSchemaTree`... → `dbObjectSource.ts` → `dbTreeStore`/`TableStructureDetail` | `rust/tests/unit/drivers/{mysql,mongodb,redis,sqlserver}/actor.rs` (assert `unsupported`; chưa kiểm tên case, cần đổi khi bật) |
| `profileParams` | submodule_conn_mng.go:124 | `func (m *submoduleConnMng) profileParams(profile sqlc.DbProfile) (openParams, error)` | `connect` (212) | handler `ConnectDb` → FE `connectDbProfile` | không có (Go test tạm) |
| `validateConfig` | submodule_profile_mng.go:82 | `func validateConfig(provider string, cfg models.DbProfileConfig) (models.DbProfileConfig, error)` | `prepare` (130) | handler `CreateDbProfile`/`UpdateDbProfileById` → `saveDbProfile` → `DbProfileModal` | không có |
| `connect`, `mainConn`, `dbName`, `tabConnOf`, `dbConnOf`, `listDatabases`, `openDatabase`, `closeDatabase` | submodule_conn_mng.go (dòng ở 1.1) | ví dụ `func (m *submoduleConnMng) tabConnOf(ctx context.Context, profileId, database, tabId string) (uint64, error)` | `submodule_query_mng.go` (execute/openTableRows/fetchRows), `module.go` | handler `ExecuteSql`, `OpenTableRows`, `FetchRows`, `OpenDatabase`... | không có |
| `Provider` type, `PROVIDER_LABEL_KEY`, `loginDatabase` | dbProfileStore.ts:13,17,60 | `export type Provider = 'sqlite' \| 'postgres'`; `export const loginDatabase = (profile: DbProfile) => profile.config.database \|\| 'postgres'` | `DbProfileItem.tsx:12,121`, `DbProfileModal.tsx:30,74-75`, `dbProfileSchema.ts:4`, `SqlTabDetail.tsx:13,21,58`, `dbTreeStore.ts` (`loginDatabase`) | `DbProfiles` / `SqlWorkspace` / `SqlTabPage` | `stores/dbProfileStore.test.ts`, `navbar/DbProfileItem.test.tsx`, `modals/dbProfile/*.test.ts(x)`, `components/SqlTabDetail*.test.tsx` |
| `loadTree` / `loadDbSchemas` / `openDatabase` (store) | dbTreeStore.ts:87,123,262 | nội bộ trong `createAppStore` | `openProfile` 203, `refreshProfile` 223 | `DbProfiles` effect (DbProfiles.tsx:199-201), menu | `stores/dbTreeStore.test.ts`, `navbar/DbProfiles*.test.tsx` |
| `buildTreeNodes`, `buildDatabaseNodes`, `NodeMeta`, `NodeKind` | dbObjectSource.ts:93,113,32,22 | `export const buildDatabaseNodes = (profileId: string, databases: string[], dbs: OpenDatabases): TreeNodeData[]` | `dbTreeStore.rebuild` (79) | `DbProfiles`/`DbTreeRow` | `utils/dbObjectSource.test.ts`, `navbar/DbTreeRow.test.tsx` |
| `PROVIDER_DIALECT`, `SqlDialect` | SqlTabDetail.tsx:21, SqlEditor.tsx:11 | `const PROVIDER_DIALECT: Record<Provider, SqlDialect>`; `export type SqlDialect = 'postgresql' \| 'sqlite' \| null` | `SqlTabDetail`, `sqlFormat.ts:7 dbTypeToDialect` | tab SQL | `components/SqlTabDetail.test.tsx`, `components/sqlEditor/SqlEditor.test.tsx`, `utils/sqlFormat.test.ts` |
| `DbProfileConfig` (Go) | models/db/db_profile_input.go:5 | struct, JSON `omitempty` | profile_mng, conn_mng | binding `DbProfileOutput.config` → FE `DbProfile.config` | — |

### 1.4 File bị ảnh hưởng (không sửa)
| File | Do symbol | Trực tiếp / gián tiếp | Điều có thể hỏng | Test sẵn có |
|---|---|---|---|---|
| `internal/modules/db/submodule_query_mng.go` | `tabConnOf`, `dbConnOf`, `dbName` | trực tiếp (gọi) | `execute`/`openTableRows` dùng `database` cho non-postgres khi DB mới có "database" | không (Go test tạm) |
| `frontend/src/pages/sql/hooks/useSqlRunner.ts`, `useTableRows.ts` | `OpenTableRows`/`ExecuteSql` input `database` | gián tiếp 2 bậc | tab chạy trên database sai khi `effectiveDb` đổi quy tắc | `hooks/useSqlRunner.test.tsx`, `hooks/useTableRows.test.tsx` |
| `frontend/src/pages/sql/components/tableStructure/TableStructureDetail.tsx` | `provider` trong `tableKey` (dòng ~53), `loadTableInfo` | trực tiếp | Mongo/Redis không có bảng nên tab này không mở được | `tableStructure/TableStructureDetail*.test.tsx` |
| `frontend/src/pages/sql/stores/sqlTabStore.ts` | `setTabProfile`, `openTableTab` (`database`) | trực tiếp | database mặc định của tab theo `databaseOfNode` | `stores/sqlTabStore*.test.ts` |
| `frontend/src/pages/sql/navbar/DbProfileItem.tsx` | `PROVIDER_LABEL_KEY`, `isConnected` | trực tiếp (39, 121) | nhãn loại DB mới thiếu key i18n → hiện key thô | `navbar/DbProfileItem.test.tsx` |
| `frontend/e2e/**` | `ConnectDb` mọi provider | gián tiếp | e2e SQL chỉ SQLite (chưa xác minh nội dung, cách kiểm: `grep -rn provider frontend/e2e`) | e2e (cục bộ, không CI) |

### 1.5 Dùng lại được
- Mẫu "mọi database kiểu Navicat" của PG: `buildDatabaseNodes` + `dbTreeStore.openDatabase/closeDatabase` + Go `openDatabase/closeDatabase` (đã gỡ race ở #58) — [dbObjectSource.ts:113-142](frontend/src/pages/sql/utils/dbObjectSource.ts), [submodule_conn_mng.go:544-658](internal/modules/db/submodule_conn_mng.go).
- TLS 6 chế độ cho mọi DB mạng đã có ở Rust: [protocol/mod.rs:34-62](rust/src/protocol/mod.rs), [drivers/tls.rs](rust/src/drivers/tls.rs); FE `SSL_MODES` [dbProfileSchema.ts:7](frontend/src/pages/sql/modals/dbProfile/dbProfileSchema.ts), Go `sslModes` [submodule_profile_mng.go:29](internal/modules/db/submodule_profile_mng.go).
- Chọn file bằng hộp thoại native: `ChooseDbFile` ([submodule_profile_mng.go:256-278](internal/modules/db/submodule_profile_mng.go)); mẫu cho `caFile` theo plan 10.13: `internal/modules/bucket/submodule_auth_files.go` (chưa đọc, cách kiểm: `grep -n "AddFilter\|OpenFile" internal/modules/bucket/submodule_auth_files.go`); S3 đã có `CaFileField` ở `ConnectModal` (`connectSchema.ts:300`).
- Lớp native Go: `callNative`/`callNativeRaw`/`failCall` ([submodule_native_mng.go](internal/modules/db/submodule_native_mng.go)); `withCallContext`, `logCallFailure`, `isCallCanceled` (dùng ở conn_mng).
- `FieldInput` type `json` ([FieldInput.tsx:88](frontend/src/components/inputs/FieldInput.tsx)); `@tanstack/react-virtual` ^3.14.29 (package.json:33).
- Message code: DBE001–DBE022 đã có; **DBE023 là mã kế tiếp trống**. i18n `ipcMessage.json` nhóm `db` (en: DBE022 ở dòng 118).
- Test DB thật: `test-env/docker-compose.yml` (mysql:8.4.13…), `rust/tests/{mysql,mssql,mongo,redis}*.rs` + `*_common/mod.rs`, `skip_or_fail`.

### 1.6 Message code, key i18n, event, query liên quan
- Mã lỗi Rust → DBE: `failCall` ở [submodule_native_mng.go:224-277](internal/modules/db/submodule_native_mng.go) (không đọc chi tiết bảng map). DBE016 "Cannot connect to database [{database}] on {host}:{port}" đã dùng cho PG; DBE002 "Cannot open database file {path}" chỉ SQLite; plan 10.13 muốn câu mới thay DBE002 cho DB mạng (chưa có).
- Key i18n cần thêm 7 ngôn ngữ: `dbType.*` (`sqlNavbar.json:32-35`), `form.dbType.*` (`dbProfileModal.json:43-46`), nhãn cây cho nhóm collection/db số (`tree.*`, hiện `tree.tables/views/indexes/triggers`, `tree.loading/loadError/empty` dùng ở `DbTreeRow.tsx:90-109`).
- Query bảng `db_profiles` (sqlc): `SelectDbProfileById`, `Insert/UpdateDbProfileById`, … không đổi schema nếu chỉ thêm field JSON `config`.

### 1.7 Dữ kiện hiệu năng
- Mục tiêu `elapsedMs` trang 10.000 dòng < 40 ms, nhắm < 20 ms với DB local ở [docs/conventions/rust.md:36](docs/conventions/rust.md) (đo bản release, không debugger). `requirement.md` R1 ghi "`CLAUDE.md` mục 8" nhưng mục 8 của `CLAUDE.md` là graphify (xem mục 10 #4).
- Số đo trước đó: Docker 47–74 ms (sàn mạng ~24 ms) — `plan.md` sprint-19 mục 11.5; công cụ đo `rust/examples/db_bench/main.rs` + `test-env/db-bench.ps1`; số đo nền sprint-20 ở `sprints/sprint-20/measurements.md` (chưa đọc).
- Trang: `pageSize = 10000`, `maxPageBytes = 16 MiB`, `unlimited = 1<<62` cho Fetch all ([module.go:93-103](internal/modules/db/module.go)); `queryTimeout = 5m`, `metaTimeout = 30s`.
- Cây PG: 4 truy vấn gom theo schema, không truy vấn theo bảng ([postgres/schema.rs:52](rust/src/drivers/postgres/schema.rs)); cây DB mạng cần giữ cách này (tránh N+1) cho DB có hàng nghìn bảng.
- MongoDB một cột JSON ⇒ 10.000 `JsonInput` nếu render hết: plan 10.13 bắt buộc virtualize, đo động `measureElement` hoặc cố định + mở rộng khi chọn.

### 1.8 Bẫy trong memory
- 2026-11-17 [sprint-19] Bảng `db_profiles` lưu mọi provider; FE dùng `sqlite`/`postgres` nhưng key i18n `form.dbType.*`; sửa profile để trống mật khẩu giữ secret cũ nếu cùng provider, đổi provider thì bỏ (Q13, Q14).
- 2026-11-17 [sprint-19] Profile đang kết nối: khoá ô loại DB/filePath/readOnly "ngắt kết nối để sửa" (B2=B); đổi profile của tab thì `CloseDbTab` + `detach` runner.
- 2026-11-17 [sprint-19] `s3b_cancel` huỷ nhầm request mới → registry giữ `running` dưới lock.
- 2026-11-21 [sprint-19] `close` treo với SQL Server/MongoDB/Redis (driver `NoInterrupt`) → `Registry::remove_conn(interrupt_first)` phải bật `CancelSignal` mọi request của connection.
- 2026-11-21 [sprint-19] SQL Server: `in_tx`/`cancel_safe` quét batch dễ sai → đọc `@@TRANCOUNT` cùng round trip `@@ROWCOUNT`; chỉ báo "connection was reset" khi phiên bẩn; TLS `disable` dùng `EncryptionLevel::Off + trust_cert()`.
- 2026-11-21 [sprint-19] `S3B_REQUIRE_DB=1` biến skip thành fail; verifier ghi số SKIP và coi là chưa xác minh. 2026-11-22 [test] test viết khi không có Docker mang giả định sai → chạy `S3B_REQUIRE_DB=1 cargo test` ngay sau khi merge. 2026-11-22 [test] unit test MySQL `shutdown` dựa `Aborted_clients` toàn server, chạy `cargo test` tuần tự.
- 2026-11-22 [sprint-19] Race `CloseDbTab` với `tabConnOf` → `pendingOpen` đánh dấu từng lần mở; không gắn cờ theo tabId.
- 2026-11-17 [sprint-19] `cargo` không có trong PATH của agent: `export PATH="$HOME/.cargo/bin:$PATH"`; task build DLL `common:build:dll`; `copy:dll` lỗi khi app dev đang giữ DLL. 2026-11-22 [rust] `#[path]` của `mod tests;` tính từ thư mục chứa file nguồn.
- 2026-11-23 [frontend] mock phải tôn trọng mọi tham số mới của `fetchTableRows` (mock PG đã bỏ ở sprint-20; chưa xác minh còn mock nào — `grep -rn "getMockRows" frontend/src`).
- 2026-12-02 [sprint-20] R6 (tách `s3b_db.dll` theo driver) bỏ: mỗi DLL một runtime/heap/kho chứng chỉ, `connId` trùng giữa DLL; mọi lệnh mới vào cùng `s3b_db.dll`.
- 2026-12-02 [ci] `quality.yml` chạy Ubuntu với `GOOS=windows` làm `go tool` build `.exe` (đã sửa ea2736d) — chỉ liên quan khi thêm job.

## 2. R2: Commit dữ liệu bảng ở tab Data

### 2.1 Luồng hiện tại
- Nút Commit khoá, tooltip `edit.commitUnsupported`: [TableDataView.tsx:123-126](frontend/src/pages/sql/components/tableStructure/TableDataView.tsx); i18n `tableStructure.json` (en) `edit.commit` (dòng 51), `edit.commitUnsupported` (53).
- Thay đổi chờ: [useTableEdits.ts:12-14, 119-130](frontend/src/pages/sql/hooks/useTableEdits.ts): `Edits{edited: Map<rowIndex, Map<colIndex, value>>, newRows, deleted}`; `ChangeSet = { updates: {rowIndex, original: Row, changes: Record<string,string|null>}[]; inserts: Row[]; deletes: {rowIndex, original: Row}[] }` (dòng 17-21) với `Row = (string | null)[]`; `getChangeSet` (119-130) dựng theo tên cột; **trả về từ hook nhưng `TableDataView` chưa dùng** (destructure ở TableDataView.tsx:32-36 không có `getChangeSet`). `rollback` = `setEdits(NO_EDITS)` (112). `changedCount` (115-118).
- Dirty/đóng tab: `setTableDirty` ([dirtyTables.ts](frontend/src/pages/sql/utils/dirtyTables.ts)) ← `TableDataView.tsx:41-45`; `closeTab` hỏi `C000012` ([sqlTabStore.ts:277-284](frontend/src/pages/sql/stores/sqlTabStore.ts)); refresh hỏi `C000014`.
- Dữ liệu tải qua kết nối của tab: `useTableRows` → `OpenTableRows` → Go `queryMng.openTableRows` → `tabConnOf` → Rust `tableRows` (tạo cursor `hold`). [common.rs `hold`] giữ cursor tới khi hết dòng hoặc có lệnh khác tới connection ([drivers/mod.rs:3-12] mô tả; sqlite/actor.rs:61-126).
- Không có method Rust/Go/binding nào để ghi dữ liệu bảng: `route` ([dispatch.rs:31-63](rust/src/dispatch.rs)) không có `commit`/`applyChanges`.
- Read-only: chỉ SQLite có `ReadOnly` ([db_profile_input.go:7](models/db/db_profile_input.go), `openParams.ReadOnly`, `OpenParams.read_only` "chỉ SQLite" [protocol/mod.rs:73-75](rust/src/protocol/mod.rs)); profile mạng không có cờ read-only.
- Giá trị ô luôn là chuỗi (`rows: (string|null)[][]`, [query_output.go:30](models/db/query_output.go) `Rows [][]*string`), kiểu cột có ở `columns[].type` (`DbColumn.Type`) và `TableInfoOutput.columns[].type/notNull/pk`. `ChangeSet` không mang tên bảng/schema/database/kiểu cột; những thứ đó nằm ở props `TableDataView` ({tabId, profileId, database, schema, table}).

### 2.2 File cần sửa / tạo
| File | Sửa/Tạo | Lý do | Dòng liên quan |
|---|---|---|---|
| `rust/src/protocol/mod.rs` | Sửa | params/kết quả `commit` (ChangeSet), mã lỗi nếu cần | 98-150, 14-25 |
| `rust/src/dispatch.rs`, `rust/src/drivers/mod.rs` | Sửa | method + `Cmd` mới, `supported_by` | 31-63; 52-85 |
| Rust driver từng DB (`sqlite/`, `postgres/`, `mysql/`, `sqlserver/`; `mongodb/`, `redis/` nếu có) | Sửa/Tạo | sinh INSERT/UPDATE/DELETE theo dialect (quote tên: SQLite/PG `"x"`, MySQL backtick, MSSQL `[x]` — hàm quote hiện có ở [postgres/schema.rs:27-29], [sqlite/schema.rs] `quote_ident`), tìm PK qua `tableInfo`, transaction, rollback | — |
| `internal/modules/db/submodule_query_mng.go` hoặc file mới | Sửa/Tạo | method forward `commitRows` dùng `tabConnOf` + `queryTimeout`; read-only | submodule_query_mng.go:162-230 |
| `internal/modules/db/module.go`, `internal/handlers/db_handler.go`, `models/db/query_input.go` | Sửa | method `CommitTableChanges`, input model (ChangeSet) | module.go:121-269; db_handler.go:96-110; query_input.go |
| `frontend/bindings/**` | Sinh lại | — | — |
| `frontend/src/pages/sql/components/tableStructure/TableDataView.tsx` | Sửa | bỏ khoá Commit, gọi IPC, nạp lại dữ liệu, `Changed rows` về 0 | 32-36, 123-126 |
| `frontend/src/pages/sql/hooks/useTableEdits.ts`, `useTableRows.ts` | Sửa | dùng `getChangeSet`; reload sau commit | useTableEdits 119-130 |
| `frontend/src/locales/<7>/pages/sql/tableStructure.json`, `messages/ipcMessage.json` | Sửa | bỏ/đổi `edit.commitUnsupported`; DBE mới (lỗi commit, read-only) | tableStructure.json:51-53 |

### 2.3 Symbol đang có bị chạm
| Symbol | Vị trí | Chữ ký hiện tại | Nơi gọi trực tiếp | Nơi gọi gián tiếp | Test sẵn có |
|---|---|---|---|---|---|
| `ChangeSet` (type), `getChangeSet` | useTableEdits.ts:17, 119 | `export type ChangeSet = {...}`; `const getChangeSet = useCallback((): ChangeSet => ...)` | không có nơi gọi (chỉ trả từ hook) | — | `hooks/useTableEdits.test.ts` |
| `useTableEdits` | useTableEdits.ts:34 | `export function useTableEdits(rows: Row[], columns: string[], resetKey: string)` | `TableDataView.tsx:32` | `TableStructureDetail.tsx` → `SqlTabPage` | `hooks/useTableEdits.test.ts`, `components/tableStructure/TableDataView.test.tsx`, `TableStructureDetail.data.test.tsx` |
| `TableDataView` (nút Commit) | TableDataView.tsx:29, 123 | `function TableDataView({ tabId, profileId, database, schema, table }: TableDataViewProps)` | `TableStructureDetail.tsx` | tab TableStructure | `components/tableStructure/TableDataView.test.tsx`, `TableStructureDetail.data.test.tsx` |
| `useTableRows` (`refresh`, `resetKey`) | useTableRows.ts | (đọc đến dòng 164, chưa chép chữ ký) | `TableDataView.tsx:30` | — | `hooks/useTableRows.test.tsx` |
| `dirtyTables` | utils/dirtyTables.ts | 9 dòng | `TableDataView.tsx:41`, `sqlTabStore.ts:277` | — | `utils/dirtyTables.test.ts`, `stores/sqlTabStore.dirty.test.ts` |
| `Cmd::supported_by`, `dispatch::route` | như mục 1 | — | — | — | như mục 1 |

### 2.4 File bị ảnh hưởng (không sửa)
| File | Do symbol | Trực tiếp / gián tiếp | Điều có thể hỏng | Test sẵn có |
|---|---|---|---|---|
| `frontend/src/components/display/dataGrid/useGridEdit.ts`, `DataGrid.tsx` | `GridEdit.newRows/edited/deleted` | trực tiếp (hook đọc `isAllDeletedLoaded`) | chỉ số dòng sau reload (rowIndex theo `rows` đã tải) | `components/display/dataGrid/DataGrid*.test.tsx` |
| `sqlTabStore.closeTab` / `refresh` (C000012/13/14) | `dirty` | gián tiếp | xác nhận khi đóng sau commit (dirty về 0) | `stores/sqlTabStore.dirty.test.ts` |
| Cursor tab Data (Rust `hold`) | lệnh ghi cùng connection tab | trực tiếp | lệnh tới connection sẽ kết thúc cursor đang giữ; SQLite journal `delete` giữ read transaction (B3, mục 3) → ghi có thể chờ `busy_timeout` 5 s | `rust/tests/sqlite_cursor.rs` |

### 2.5 Dùng lại được
- Quote định danh: `quote_ident` (SQLite) [sqlite/schema.rs], PG [postgres/schema.rs:27-29]; MySQL/MSSQL: chưa xác minh hàm sẵn có (cách kiểm: `grep -rn "fn quote" rust/src/drivers`).
- `table_info` của từng driver cho PK (`ColumnInfo.pk`, `ConstraintInfo.kind`) — SQLite/PG có sẵn; MySQL/MSSQL ở R1.
- `CancelSignal`, `request()` đăng ký huỷ ([drivers/mod.rs:130-166]); `split_sql` ([drivers/split_sql.rs]) không cần cho commit.
- Xác nhận đóng/ngắt/xoá profile khi dirty: `C000012`, `C000013`, `C000014` (confirmModal.json); mã confirm kế tiếp trống `C000018` (cuối là `C000017`).

### 2.6 Message code, key i18n, event, query liên quan
- Có: `edit.commit`, `edit.commitUnsupported` (tableStructure.json en:51,53). Chưa có thông báo commit thành công/lỗi/read-only. DBE006 "Lỗi SQL" hiện hiển thị cùng kết quả (không toast) — commit lỗi cần quyết định cách báo (mục 10).
- Mã trống kế tiếp: DBE023 (nếu chưa dùng ở R1), `C000018`.

### 2.7 Dữ kiện hiệu năng
- Bảng lớn: `rows` có thể > 100.000 hàng đã tải (comment [useTableEdits.ts:26]); `ChangeSet.updates[].original` mang cả hàng gốc nên payload tỉ lệ với số hàng đổi (không phải số hàng tải). Không có giới hạn kích thước hay chia lô hiện tại.

### 2.8 Bẫy trong memory
- 2026-11-23 [sql] Refresh tab Data còn thay đổi chưa commit thì hỏi `C000014` rồi bỏ thay đổi; `refresh()` không đổi `resetKey` (bỏ thay đổi bằng `rollback()`).
- 2026-11-22 [sprint-19] Mantine 9 `Tabs` mặc định `keepMountedMode: 'activity'`; `display-none` cho `TableStructureDetail`.
- 2026-11-23 [frontend] mock phải tôn trọng mọi tham số mới.
- B3 (mục 3) liên quan trực tiếp.

## 3. R3: Known issues mức low từ sprint-19

Nhãn T3, T4, C2, P5 không có định nghĩa trong repo (mục 10 #1). Các mục còn lại đã tìm được vị trí code:

| Mã | Mô tả (theo `report.md`/`plan.md` sprint-19) | Vị trí code thật | Test sẵn có |
|---|---|---|---|
| P1 | re-render `DbTreeRow` mỗi lần toggle | [DbProfiles.tsx:220-224](frontend/src/pages/sql/navbar/DbProfiles.tsx): `flattenTreeData(tree.nodes, expanded)` tạo object `flat` mới cho mọi node mỗi khi `expanded`/`trees` đổi; `DbTreeRow` là `memo` nhưng nhận prop `flat` ([DbTreeRow.tsx:36-47, 110](frontend/src/pages/sql/navbar/DbTreeRow.tsx)) nên không bao giờ bỏ qua render. Hàng cache `readyNodes` (dbObjectSource.ts:110) chỉ cache node, không cache `flat` | `navbar/DbTreeRow.test.tsx`, `navbar/DbProfilesTree.test.tsx`, `navbar/DbProfiles.test.tsx` |
| B3 | cursor tab Data giữ read transaction SQLite (journal `delete`): ghi từ tab khác chờ `busy_timeout` 5 s | [sqlite/actor.rs:119-126](rust/src/drivers/sqlite/actor.rs) `TableRows` → `table_rows` → `hold`; `hold` ở `rust/src/drivers/common.rs` (giữ cursor tới khi hết dòng hoặc có lệnh khác); `busy_timeout` 5 s ở [sqlite/mod.rs] (chưa đọc dòng) | `rust/tests/sqlite_cursor.rs`, `rust/tests/unit/drivers/sqlite/actor.rs` |
| B4 | cây `error` gọi lại `GetSchemaTree` + toast mỗi lần đổi tab cùng profile | [DbProfiles.tsx:199-201](frontend/src/pages/sql/navbar/DbProfiles.tsx) effect `[activeTab, activeProfileId, activeConnected, openTreeProfile]` gọi `openTreeProfile`; [dbTreeStore.ts:203-221](frontend/src/pages/sql/stores/dbTreeStore.ts) `needsLoad = !current \|\| current.status === 'error'` ⇒ tải lại cây lỗi mỗi lần; toast do `callIPC` (`showMessage`) | `stores/dbTreeStore.test.ts`, `navbar/DbProfiles*.test.tsx` |
| B2 (#46) | tab đóng mà `open` cũng lỗi thì trả lỗi gốc | [submodule_conn_mng.go:390-399](internal/modules/db/submodule_conn_mng.go): đọc `closed := p.closed` (391) nhưng `if err != nil { return 0, err }` (396-399) chạy trước nhánh `if closed { return 0, errTabClosed }` (413-416) | không có (Go test tạm) |
| `closeAll` không đánh dấu lần mở đang chạy (#46) | [submodule_conn_mng.go:303-318](internal/modules/db/submodule_conn_mng.go): chỉ gom `mains`/`tabs` và reset hai map, không đặt `closed` cho `m.opening` (60) và `m.dbOpening` (62); `closeTab` (290-292) và `closeDatabase` (642-654) có đánh dấu | không có |
| #46: "hai lần mở song song cùng tab không có `closeTab` thì lần sau đóng connection lần trước" | [submodule_conn_mng.go:405-428](internal/modules/db/submodule_conn_mng.go) nhánh `hadOld` đóng `old.connId` | không có |
| Q6 (R2) | profile sqlite vẫn lưu `secret` nếu input gửi kèm | [submodule_profile_mng.go:126-144](internal/modules/db/submodule_profile_mng.go) `prepare`: nhánh giữ secret cũ khi `input.Secret==""` và cùng provider (139-141), nhánh còn lại `seal(input.Secret)` (142) không kiểm provider sqlite; `validateConfig` sqlite (84-88) chỉ làm sạch `config`, không động tới secret | không có (Go) |
| Q8 (R2) | `split.rs` cắt 500 byte có thể rơi giữa ký tự UTF-8 | [rust/src/drivers/sqlite/split.rs:40-71](rust/src/drivers/sqlite/split.rs): `MAX_ERROR_SQL = 500`; `&rest[..=i]` (48) và `&rest[..i.min(MAX_ERROR_SQL).min(rest.len())]` (71) cắt theo byte; nơi gọi là `first_statement` (dùng ở `actor::execute` để hiện câu lỗi) | `rust/tests/unit/drivers/sqlite/split.rs` |
| `estimateSize` làm tròn | xem bảng dưới | — | — |

`estimateSize` các list cần làm tròn (mẫu: [DbProfiles.tsx:240](frontend/src/pages/sql/navbar/DbProfiles.tsx) `Math.round(getRowHeight(...) * scale)`; cỡ giao diện 14/16/18 px ⇒ scale 0.875/1/1.125, [useUiScale.ts:8](frontend/src/common/hooks/useUiScale.ts)):
| List | Vị trí | Hằng | Px lẻ? | Test |
|---|---|---|---|---|
| `ConnectionProfiles` | [ConnectionProfiles.tsx:217](frontend/src/pages/s3/navbar/ConnectionProfiles.tsx) `estimateSize: () => CARD_HEIGHT * scale` | `CARD_HEIGHT = 68` ([ConnectionProfileItem.tsx:11](frontend/src/pages/s3/navbar/ConnectionProfileItem.tsx)) | 59,5 / 76,5 | `test/pages/s3/navbar/ConnectionProfiles.test.tsx` |
| `BucketListView` | [BucketListView.tsx:237](frontend/src/pages/s3/bucket/BucketListView.tsx) | `LIST_ROW_HEIGHT = 88` ([commonConst.ts:5](frontend/src/common/cnst/commonConst.ts)) | 77 / 99 (nguyên) | `test/pages/s3/bucket/BucketListView.test.tsx` |
| `ObjectListView` | [ObjectListView.tsx:236](frontend/src/pages/s3/object/ObjectListView.tsx) | `LIST_ROW_HEIGHT = 88` | nguyên | `test/pages/s3/object/ObjectListView.test.tsx` |
| `DataGrid` | [DataGrid.tsx:98 (hàng), 109 (cột)](frontend/src/components/display/dataGrid/DataGrid.tsx) | `ROW_HEIGHT = 32` (dòng 11), `COLUMN_WIDTH = 160` (12), cột dùng `widths[i] * scale` | 28 / 36 (nguyên); độ rộng cột tuỳ `widths` | `test/components/display/dataGrid/DataGrid*.test.tsx` |
| `UploadFileList` | [UploadFileList.tsx:178](frontend/src/pages/s3/modals/upload/UploadFileList.tsx) | `ROW_HEIGHT = 36` (dòng 30) | 31,5 / 40,5 | `test/pages/s3/modals/upload/UploadFileList.test.tsx` |
| `HistoryModal` | [HistoryModal.tsx:153](frontend/src/pages/s3/modals/history/HistoryModal.tsx) | `HISTORY_ROW_ESTIMATE = 100` (dòng 20) | 87,5 / 112,5 | `test/pages/s3/modals/history/HistoryModal.test.tsx` |
| (ngoài danh sách R3) `DeleteKeyList` | [DeleteKeyList.tsx:50](frontend/src/pages/s3/modals/delete/DeleteKeyList.tsx) `ROW_ESTIMATE_HEIGHT * scale` | 56 | 49 / 63 (nguyên) | `test/pages/s3/modals/delete/DeleteKeyList.test.tsx` |
| (ngoài danh sách) `VirtualItemList` | [VirtualItemList.tsx:25,32](frontend/src/pages/s3/transfer/VirtualItemList.tsx) `itemHeight * scale`, `gap * scale` | `itemHeight` do `TransferPanel` truyền (`ITEM_HEIGHT`) | chưa xác minh | `test/pages/s3/transfer/uploader/UploaderWindow.test.tsx` |
| (ngoài danh sách) `SqlMessageList` | [SqlMessageList.tsx:35](frontend/src/pages/sql/components/sqlResult/SqlMessageList.tsx) | `ESTIMATED_ROW_HEIGHT = 56` (dòng 12) | 49 / 63 (nguyên) | `test/pages/sql/components/sqlResult/SqlMessageList.test.tsx` |
Chỉ `ConnectionProfiles` (68), `UploadFileList` (36→31,5/40,5) và `HistoryModal` (100→87,5/112,5) sinh px lẻ rõ ràng; các list còn lại chưa tới px lẻ ở scale này nhưng không làm tròn.

### 3.x Bẫy trong memory
- 2026-11-22 [sprint-19] Virtualizer `estimateSize = px * useUiScale()` ra px lẻ ở small/large — làm tròn `Math.round`; các list S3 cũ chưa làm tròn.
- 2026-11-22 [sprint-19] Race `CloseDbTab`/`tabConnOf`: theo dõi từng lần mở (`pendingOpen`); không gắn cờ theo tabId (làm hỏng lần mở mới sau `closeTab`).
- 2026-11-21 [sprint-19] SQL Server/Mongo/Redis `NoInterrupt`: liên quan khi sửa `closeAll`.
- 2026-11-09 [test] Test Go package cần `-tags portable` và không dùng `-race` (không cgo) — "Go `-race` của #46" chưa xác minh được trên máy này.
- 2026-11-16 [sprint-18] Cỡ giao diện = font-size `<html>` 14/16/18px, kích thước viết bằng rem.

## 4. R4: Tài liệu chế độ SQL (chỉ dữ kiện)
- Tài liệu hiện có: `README{,.vi,.ja,.zh-CN,.zh-TW,.ru,.de}.md` (README.md:24 vẫn ghi "Other databases (PostgreSQL, MySQL, ...) are in development"), `docs/ARCHITECTURE*.md` ×7 (mục 2.11 chế độ SQL, dòng 10-11, 25), `docs/user-guide/<7 mã>/user-guide.md` + `S3Browser-user-guide.<mã>.pdf` + `images/`, `docs/scripts/{shots.mjs (976 dòng), annotations.json (458 dòng), build-pdf.mjs, architecture-xlsx.mjs, evidence-xlsx.mjs, mem-ui.mjs}`, `docs/S3Browser-architecture.vi.xlsx`.
- `shots.mjs` thoát nếu thiếu khoá trong `annotations.json` (memory 2026-11-08); nhãn UI lấy nguyên văn locale app (memory 2026-11-06). `ChooseImportFile` và hộp thoại native không chụp được ở server mode, `shots.mjs` giả bằng `page.route` theo method id đọc từ bindings (pitfalls 2026-11-09). Chưa đọc `shots.mjs` chi tiết (cách kiểm: `grep -n "sql" docs/scripts/shots.mjs`; lần Grep `sql|Sql` ra 0 dòng cho `shots.mjs` ⇒ **chưa có kịch bản chụp chế độ SQL**).
- Phụ thuộc: chụp ảnh SQL cần UI/tính năng R1–R3, R5–R7 xong.

## 5. R5: Nhập/xuất file query và kéo thả cho mọi DB

### 5.1 Luồng hiện tại (sprint-20 R5 đã hoàn thành cho `.sql`)
- FE kéo thả: [MainLayout.tsx:118-121](frontend/src/components/layouts/MainLayout.tsx) chỉ ở `mode === 'SQL'` đặt `data-file-drop-target=''` + `data-drop-kind='sql'` trên `AppShell`. Go: [main.go:139-154](main.go) listener `WindowFilesDropped` gọi cả `BucketHandler.FilesDropped` và `DbHandler.SqlFilesDropped` ([db_handler.go:143-149](internal/handlers/db_handler.go)) → [submodule_sql_file_mng.go:210-219](internal/modules/db/submodule_sql_file_mng.go) `handleFilesDropped` → `dropOutput` (197-208: `data-drop-kind == "sql"` ở 200) → `buildSqlFilesDropped` (183-195) lọc `strings.EqualFold(filepath.Ext(p), ".sql")` (187), phần còn lại cộng `Skipped`; phát `db:sql-files-dropped` ([events.go:12](internal/modules/db/events.go)) payload `SqlFilesDroppedOutput{Paths, Skipped}` ([sql_file_output.go:44-47](models/db/sql_file_output.go)).
- FE nhận: [SqlWorkspace.tsx:44-52](frontend/src/pages/sql/SqlWorkspace.tsx) `Events.On('db:sql-files-dropped', ...)`; toast `toast.skippedFiles` ("... not .sql files", en `sqlTab.json:42`); `openFiles(paths)`.
- Mở: Go [submodule_sql_file_mng.go:48-70](internal/modules/db/submodule_sql_file_mng.go) `chooseFiles` — một bộ lọc `AddFilter("SQL files", "*.sql")` (53), không tham số. FE [sqlTabStore.ts:415-425](frontend/src/pages/sql/stores/sqlTabStore.ts) `openFilesDialog` gọi `ChooseSqlFiles` (không đầu vào) → `openFiles` (426-470).
- Lưu: Go `chooseSavePath` (72-100): `SetFilename(input.FileName)`, một bộ lọc `*.sql` (77), tự thêm `.sql` nếu không có đuôi (90-92); [sql_file_input.go:3-6](models/db/sql_file_input.go) `ChooseSqlSavePathInput{FileName}` (chưa có provider/đuôi). FE [sqlTabStore.ts:187-192](frontend/src/pages/sql/stores/sqlTabStore.ts) `runSave` gọi `ChooseSqlSavePath` với `fileName: tab.file ? fileNameOf(path) : DEFAULT_FILE_NAME`; `DEFAULT_FILE_NAME = 'query.sql'` ([sqlFile.ts:14](frontend/src/pages/sql/utils/sqlFile.ts)).
- Đọc/ghi/kiểm file: `s3b_file.dll` (`rust/crates/s3b_file/src/{dispatch,file_io,text,protocol}.rs`); grep `sql|ext` trong `file_io.rs`, `dispatch.rs` **không có ràng buộc đuôi** ⇒ Rust không kiểm đuôi. Go: [native_windows.go:17](internal/modules/db/native_windows.go) `fileDllName`; `readFile/saveFile/statFiles` ([submodule_sql_file_mng.go:103-148]); lỗi → DBE018–DBE022.
- Tab: `SqlTab.file?: SqlTabFile{path, encoding, bom, eol, stamp, dirty}` ([sqlFile.ts:2-11](frontend/src/pages/sql/utils/sqlFile.ts)); tab mở từ file **không gắn profile** (`newTab()` `profileId:null`, [sqlTabStore.ts:75]); `findFileTab` chống mở trùng (sqlTabStore.ts:137-148); `rememberEncoding`, `MAX_FILE_ENCODINGS=200`, `MAX_SQL_TABS=100`; `isTabUnsaved`.
- Editor/dialect hiện theo provider của connection (`PROVIDER_DIALECT`), không theo đuôi file (SqlTabDetail.tsx:21,54).
- Persistence file tab: [models/setting/tab_output.go:15-22,32-38](models/setting/tab_output.go) `SqlTabFile`, `SqlTabItem.File`; `SqlFileEncodings`; [submodule_tab_mng.go:16-75].
- Chuỗi: `sqlTab.json` (`toast.skippedFiles` dòng 42, `toast.tooManyTabs`, `toast.malformed`, `toast.filesMissing`), `fileChoice.*`.

### 5.2 File cần sửa / tạo
| File | Sửa/Tạo | Lý do | Dòng liên quan |
|---|---|---|---|
| `internal/modules/db/submodule_sql_file_mng.go` | Sửa | bộ lọc Open (mặc định "Tất cả file query" + 3 nhóm), bộ lọc Save theo nhóm, tự thêm đuôi mặc định theo nhóm, danh sách đuôi cho drop | 53, 77, 90-92, 187 |
| `internal/modules/db/module.go`, `internal/handlers/db_handler.go` | Sửa | `ChooseSqlFiles` hiện không tham số; `ChooseSqlSavePath` cần nhóm/provider | module.go:133-141; db_handler.go:118-126 |
| `models/db/sql_file_input.go`, `models/db/sql_file_output.go` | Sửa | `ChooseSqlSavePathInput` thêm nhóm/provider; comment `.sql`; `Skipped` đếm "không phải .sql" | sql_file_input.go:3-6; sql_file_output.go:43-47 |
| `internal/modules/db/events.go` | Không (comment) | event tên `db:sql-files-dropped` | events.go:11-12 |
| `frontend/src/pages/sql/stores/sqlTabStore.ts` | Sửa | `runSave` truyền nhóm/provider; tên mặc định `query.js`/`query.redis`/`query.sql`; `openFilesDialog` | 187-192, 415-425 |
| `frontend/src/pages/sql/utils/sqlFile.ts` | Sửa | `DEFAULT_FILE_NAME` cố định `query.sql` | 14 |
| `frontend/src/pages/sql/SqlWorkspace.tsx` | Sửa | toast skipped | 44-52 |
| `frontend/src/locales/<7>/pages/sql/sqlTab.json` (+ tên bộ lọc) | Sửa | `toast.skippedFiles` ghi ".sql"; thêm chuỗi mới nếu tên bộ lọc do FE đặt | sqlTab.json:42 |
| `frontend/bindings/**` | Sinh lại | đổi chữ ký handler | — |
| `rust/crates/s3b_file/**` | Không sửa (kiểm: không ràng buộc đuôi) | đọc/ghi mọi đuôi | — |

### 5.3 Symbol đang có bị chạm
| Symbol | Vị trí | Chữ ký hiện tại | Nơi gọi trực tiếp | Nơi gọi gián tiếp | Test sẵn có |
|---|---|---|---|---|---|
| `ChooseSqlFiles` (handler) | db_handler.go:119 | `func (h *DbHandler) ChooseSqlFiles() models.Output[[]string]` | FE `sqlTabStore.openFilesDialog` (sqlTabStore.ts:419), `SqlTabActionBar` (nút Open) | tab SQL | `stores/sqlTabStore.file.test.ts`, `components/SqlTabActionBar.file.test.tsx` |
| `ChooseSqlSavePath` | db_handler.go:124 | `func (h *DbHandler) ChooseSqlSavePath(input models.ChooseSqlSavePathInput) models.Output[string]` | `sqlTabStore.runSave` (189) | `saveTab`, `saveWithEncoding`, `confirmClose` | `stores/sqlTabStore.file.test.ts`, `sqlTabStore.encoding.test.ts` |
| `ChooseSqlSavePathInput` | models/db/sql_file_input.go:4 | `type ChooseSqlSavePathInput struct { FileName string }` | handler/module | binding | — |
| `buildSqlFilesDropped` | submodule_sql_file_mng.go:184 | `func buildSqlFilesDropped(dropped []string) models.SqlFilesDroppedOutput` | `dropOutput` | listener `WindowFilesDropped` | không có (Go test tạm) |
| `DEFAULT_FILE_NAME` | sqlFile.ts:14 | `export const DEFAULT_FILE_NAME = 'query.sql'` | sqlTabStore.ts:19,190 | — | `utils/sqlFile.test.ts`, `stores/sqlTabStore.file.test.ts` |
| `SqlFilesDroppedOutput` | models/db/sql_file_output.go:44 | `Paths []string; Skipped int` | Go drop | `SqlWorkspace.tsx:47` | `SqlWorkspaceFiles.test.tsx` |

### 5.4 File bị ảnh hưởng (không sửa)
| File | Do symbol | Bậc | Điều có thể hỏng | Test |
|---|---|---|---|---|
| `frontend/src/components/layouts/MainLayout.tsx` | `data-drop-kind="sql"` | trực tiếp (không đổi) | vùng thả chỉ ở chế độ SQL; S3 giữ nguyên upload | `test/components/layouts/MainLayout*.test.tsx` (chưa xác minh tên) |
| `internal/modules/bucket/submodule_uploader_drop.go` | cùng listener | gián tiếp | bucket bỏ qua vùng `sql` (không `data-tab-id`) | không có |
| `frontend/src/pages/sql/components/SqlTabActionBar.tsx` | nút Open/Save/Save as | trực tiếp | gọi `openFilesDialog`/`saveTab` | `SqlTabActionBar.file.test.tsx` |
| `frontend/src/pages/sql/components/SqlTabDetail.tsx` | `saveTab`, `reopenTab` | trực tiếp | Ctrl+O/S nếu có | `SqlTabDetail.file.test.tsx` |
| `models/setting`, `internal/modules/setting/submodule_tab_mng.go` | `SqlTabFile` | gián tiếp | nếu thêm field mới cho tab file | (Go tạm) |

### 5.5 Dùng lại được
- `sortPaths`, `fileFail`, `callNativeRaw` ([submodule_sql_file_mng.go:151-180,170](internal/modules/db/submodule_sql_file_mng.go)); `findFileTab`, `normalizePath`, `fileNameOf` ([sqlFile.ts:55-58]); `utils.IsDialogCancelled` ([submodule_sql_file_mng.go:60,82]); `SqlFileChoiceModal` 3 nút.
- Wails `FileFilter`: dùng `dialog.AddFilter(name, "*.a;*.b")` (đã dùng cho SQLite ở submodule_profile_mng.go:260-270; mẫu nhiều đuôi `*.db;*.sqlite`); thứ tự `AddFilter` quyết định bộ lọc mặc định (chưa xác minh docs Wails v3 — docs 403, memory 2026-11-05).

### 5.6 Message code, key i18n, event, query
- Event: `db:sql-files-dropped` (đăng ký `application.RegisterEvent` ở events.go:17). Key: `sqlTab.json` `toast.skippedFiles` (ghi cứng ".sql"), tên bộ lọc hiện ghi cứng tiếng Anh "SQL files" ở Go (không qua i18n). DBE018–DBE022 dùng cho lỗi file. Mã trống: DBE023.

### 5.7 Dữ kiện hiệu năng
- Giới hạn 10 MB (DBE020); `statFiles` gộp một lời gọi; `MAX_SQL_TABS = 100`. Không đường nóng mới.

### 5.8 Bẫy trong memory
- 2026-11-09 [wails] Huỷ dialog chọn file hiện toast lỗi trên Windows — dùng `utils.IsDialogCancelled`. Hộp thoại lưu native/`AddFilter`/`AttachToWindow` của `SaveFile()` chưa test tay (MEMORY.md).
- 2026-11-05 [wails] Docs Wails v3 trả 403 cho agent: ghi "chưa xác minh" khi dùng API mới.
- Sprint-20: tab dirty chỉ theo `file.dirty`; `FindReplacePanel` chặn `['e','q']` (investigation sprint-20 mục 1.1(e)).

## 6. R6: ERD cho các DB SQL

### 6.1 Luồng hiện tại
- Chưa có mã ERD. `@xyflow/react` ^13.0.3 có trong [package.json:35](frontend/package.json) và `node_modules/@xyflow/react` 13.0.3 (+ `@xyflow/system`) nhưng **không file nào trong `frontend/src` import** (Grep `@xyflow|xyflow|elkjs` ra rỗng); `elkjs` **không có** trong `package.json` và `node_modules` (`ls node_modules | grep elk` rỗng). `new Worker` không có trong `src`.
- Điểm vào menu: cây dùng một `Menu.ContextMenu` chung ([DbProfiles.tsx:307-394]); `onContextMenuRows` (150-156) đọc `row.dataset.profileKey`/`database` — **`DbTreeRow` chỉ gắn `data-profile-key`/`data-database` cho node `kind==='database'`** ([DbTreeRow.tsx:87-88]); node `schema` không gắn gì nên chuột phải schema hiện chưa nhận ra. SQLite chỉ có schema `main`, không có node database.
- Tab mới: kiểu tab TableStructure = `SqlTab.table?: {schema, name}` ([sqlTabStore.ts:21-31]); `TabDetail` chọn component theo `!!tab.table` ([SqlTabPage.tsx:9-14]); nhãn [SqlTabLabel.tsx:30-37]; mở/chuyển tab đã có `openTableTab` ([sqlTabStore.ts:302-325], so khớp profile/database/schema/name); tab bảng **không** được lưu/khôi phục (`serializeTabs` 549-565 lọc `!tab.table`; `restoreTabs` 566-601 lọc `!tab.table`). `canClose` không cho đóng tab cuối. Kết nối của tab: `closeTab` → `CloseDbTab`; `closeProfileTables` (đóng tab bảng khi ngắt/đóng database) lọc `tabList[key].table` (sqlTabStore.ts:336-343) nên tab ERD mới cần được xét ở đây.
- Lazy loading: `React.lazy(() => import('@/pages/sql/SqlWorkspace'))` ở [MainLayout.tsx:31-48]; modal lazy `components/modals/lazyModals.ts`. Vite config [vite.config.ts] chưa có cấu hình `worker`/`build.rollupOptions`; `define: { global: 'window' }`.
- Dữ liệu: `tableInfo` theo từng bảng (Go [submodule_conn_mng.go:491-513], Rust PG [postgres/schema.rs:150-260] có `foreign_keys` với `ref_table` dạng `schema.table` khi khác schema ([postgres/schema.rs:233]); SQLite `ref_table` là tên trần [sqlite/schema.rs:242-251]). `schemaTree` không có cột (chỉ tên bảng/view/index/trigger). **Không có lệnh Rust lấy cột + PK + FK của cả schema một lần.**
- Kiểu cột cho node: `ColumnInfo{name, ty, not_null, pk}`; FK `ForeignKeyInfo{id, columns, ref_table, ref_columns,...}` (FK nhiều cột chung `id`).
- Theme: tuỳ chỉnh qua CSS module + biến Mantine (`var(--mantine-color-*)`); `docs/theme.css` là của docs. Style `@xyflow/react/dist/style.css` chưa import ở đâu.

### 6.2 File cần sửa / tạo
| File | Sửa/Tạo | Lý do | Dòng liên quan |
|---|---|---|---|
| `rust/src/protocol/mod.rs`, `dispatch.rs`, `drivers/mod.rs` + từng driver SQL (`sqlite`, `postgres`, `mysql`, `sqlserver`) | Sửa/Tạo | lệnh `schemaRelations {connId, schema}` (cột, PK, FK, nhiều cột) một lần | dispatch.rs:31-63; mod.rs:52-85 |
| `internal/modules/db/submodule_conn_mng.go` (hoặc file mới), `module.go`, `db_handler.go`, `models/db/schema_output.go` | Sửa/Tạo | method forward, timeout `metaTimeout`, model `SchemaRelationsOutput` | conn_mng 467-488 (mẫu `schemaTree`); schema_output.go |
| `frontend/bindings/**` | Sinh lại | — | — |
| `frontend/package.json`, `bun.lock` | Sửa | thêm `elkjs` | package.json:17-48 |
| `frontend/vite.config.ts` | Sửa (có thể) | Web Worker / chia chunk lazy | vite.config.ts |
| `frontend/src/pages/sql/stores/sqlTabStore.ts` | Sửa | kiểu tab ERD (`erd?`), `openErdTab`, `closeProfileTables`, `serializeTabs`, `restoreTabs` | 21-31, 302-343, 549-601 |
| `frontend/src/pages/sql/SqlTabPage.tsx`, `components/SqlTabLabel.tsx` | Sửa | render/nhãn tab ERD (lazy) | SqlTabPage.tsx:9-14; SqlTabLabel.tsx:30-37 |
| `frontend/src/pages/sql/components/erd/*` (thư mục mới, theo quy ước `docs/conventions/frontend.md` — chưa đọc file này) | Tạo | màn ERD, node bảng, layout elkjs + worker | — |
| `frontend/src/pages/sql/navbar/DbTreeRow.tsx`, `DbProfiles.tsx` | Sửa | gắn `data-*` cho node schema/database, mục menu "Xem ERD" | DbTreeRow 87-88; DbProfiles 150-161, 372-394 |
| `frontend/src/pages/sql/utils/dbObjectSource.ts` | Sửa | hàm gọi `GetSchemaRelations` | cạnh `loadTableInfo` 181 |
| `frontend/src/locales/<7>/pages/sql/*.json` (+ namespace mới nếu có), `messages/ipcMessage.json` | Sửa/Tạo | chuỗi menu/ERD | — |

### 6.3 Symbol đang có bị chạm
| Symbol | Vị trí | Chữ ký hiện tại | Nơi gọi trực tiếp | Nơi gọi gián tiếp | Test sẵn có |
|---|---|---|---|---|---|
| `SqlTab` type, `openTableTab`, `closeProfileTables`, `serializeTabs`, `restoreTabs`, `closeTab` | sqlTabStore.ts:21, 63, 65, 72-73 | `openTableTab: (profileId: string, database: string \| null, schema: string, name: string) => void` | `DbProfiles.tsx` (onOpenTable) | `DbTreeRow` double click | `stores/sqlTabStore.tables.test.ts`, `sqlTabStore.test.ts`, `sqlTabStore.dirty.test.ts` |
| `TabDetail` (SqlTabPage) | SqlTabPage.tsx:9 | `const TabDetail = memo(function TabDetail({ tabId }: { tabId: string })` | `SqlTabPage` | — | `SqlTabPage*.test.tsx` |
| `SqlTabLabel` | SqlTabLabel.tsx:17 | `function SqlTabLabel({ tabId }: { tabId: string })` | `SqlTabPage` | `TabStrip` | `components/SqlTabLabel*.test.tsx` |
| `DbTreeRow` (`data-database`) | DbTreeRow.tsx:70-110 | memo component | `DbProfiles.tsx` | — | `navbar/DbTreeRow.test.tsx` |
| `onContextMenuRows`, `menuDb`, `Menu` | DbProfiles.tsx:150-161, 307-394 | callbacks | — | — | `navbar/DbProfiles.test.tsx`, `DbProfilesTree.test.tsx` |
| `Cmd`, `route`, `OpenTableRows`... | như mục 1 | — | — | — | — |

### 6.4 File bị ảnh hưởng (không sửa)
| File | Do symbol | Bậc | Điều có thể hỏng | Test |
|---|---|---|---|---|
| `frontend/src/components/tabs/TabStrip.tsx`, `SortableTab.tsx` | `useSqlTabStore` interface `TabStoreState` | gián tiếp | tab mới thuộc cùng list; `closable` khi ≥ 2 tab | `test/components/tabs/*` (chưa xác minh) |
| `frontend/src/pages/sql/hooks/useSqlTabPersistence.ts`, `utils/sqlTabPersistence.ts` | `serializeTabs` | gián tiếp | tab ERD không lưu hoặc lưu — quyết định | `hooks/useSqlTabPersistence.test.ts` |
| `internal/modules/setting/submodule_tab_mng.go`, `models/setting/tab_output.go` | `SqlTabItem` | gián tiếp | nếu lưu tab ERD cần field mới/validate (`validateTabState` 40-75: tab bảng phải có tên) | (Go tạm) |
| Build/CI: `quality.yml` job frontend, `knip` (`frontend/knip.json`) | dependency mới `elkjs`, import lazy | trực tiếp | knip báo export/dep dùng một lần; bundle size | — |

### 6.5 Dùng lại được
- `@xyflow/react` 13.0.3 + `@xyflow/system` đã cài; `@tanstack/react-virtual` cho list cột nếu cần; `TruncatedText` ([components/display/TruncatedText]), `StatusDot`; lazy import mẫu `MainLayout.tsx:31-48`.
- Lấy dữ liệu: `loadTableInfo` ([dbObjectSource.ts:181]) chỉ cho bảng đơn; `tableInfoRows.ts` (`toForeignKeyRows`) quy đổi FK sang hàng hiển thị.
- Không có: wrapper `elkjs`/Worker (đã tìm `grep -rn "Worker\|elk" frontend/src` rỗng).

### 6.6 Message code, key i18n, event, query
- Mã Rust/DBE: dùng lại `failCall` cho `metaTimeout`. Key mới: nhãn menu "Xem ERD", tiêu đề tab ERD, trạng thái rỗng/lỗi, nút Refresh/fit/minimap tooltip. DBE023 trống.

### 6.7 Dữ kiện hiệu năng
- Schema 200 bảng: `schemaTree` PG dùng 4 truy vấn không theo bảng ([postgres/schema.rs:52]); `tableInfo` theo bảng sẽ N+1 (requirement cấm). Chưa có số đo ERD.
- `onlyRenderVisibleElements` là prop của ReactFlow (chưa xác minh bản 13 bằng docs; cách kiểm: `grep -n "onlyRenderVisibleElements" frontend/node_modules/@xyflow/react/dist/esm/index.d.ts` hoặc `dist/esm/**/*.d.ts`).
- Bản 13 so với 12 (câu hỏi đã biết): chưa kiểm. `node_modules/@xyflow/react/package.json` có `"peerDependencies": react >=18`; cách kiểm API: đọc `dist/esm/**/*.d.ts` hoặc https://reactflow.dev (Docs có thể 403).
- Vite 8 (package.json:71) + `elkjs`: `elkjs/lib/elk-worker.min.js` cách dùng với `new Worker(new URL(..., import.meta.url), {type:'module'})` chưa xác minh trên WebView2.

### 6.8 Bẫy trong memory
- 2026-11-22 [sprint-19] Mantine 9 `Tabs` `keepMountedMode: 'display-none'` (TabStrip, TableStructureDetail, SqlResultPanel): tab ERD ẩn có thể bị huỷ effect nếu dùng `activity`; React Flow cần kích thước container khác 0 khi mount (chưa xác minh).
- 2026-11-22 [sprint-19] SqlTabPage không dùng `Activity` vì gỡ effect và mất `EditorView` (SqlTabPage.tsx:17 comment).
- 2026-11-16 [sprint-18] Cỡ giao diện 14/16/18px, kích thước rem; node ERD cần đo theo `useUiScale`/rem.
- 2026-11-22 [sprint-19] `closeProfileTables` tạo tab SQL mới nếu đóng hết tab SQL.

## 7. R7: Hint khi gõ query theo từng loại DB

### 7.1 Luồng hiện tại
- [SqlEditor.tsx:11,28-30,60-61](frontend/src/pages/sql/components/sqlEditor/SqlEditor.tsx): `SqlDialect = 'postgresql' | 'sqlite' | null`; `DIALECTS = { postgresql: PostgreSQL, sqlite: SQLite }`; `getLanguage = sql({ dialect: dialect ? DIALECTS[dialect] : StandardSQL, schema })` (dòng 28-30); view tạo một lần, `Compartment` `languageRef.reconfigure` khi đổi `dialect/schema` (dòng 97-103). `schema?: SQLNamespace` doc "tên bảng và cột"; `autocompletion({ activateOnTyping: true })` (dòng 90).
- [SqlTabDetail.tsx:18-24](frontend/src/pages/sql/components/SqlTabDetail.tsx): `PROVIDER_DIALECT`; `toNamespace(names)` = `Object.fromEntries(names.map(name => [name, []]))` — cột luôn `[]` (23-24); nguồn tên: `useDbTreeStore` `tree.tableNames` (SQLite) hoặc `tree.dbs[effectiveDb].tableNames` (PG) (SqlTabDetail.tsx:60-66); `schema = useMemo(() => toNamespace(tableNames), [tableNames])` (67); tên chỉ gồm bảng+view không có schema prefix (`listTableNames` [dbObjectSource.ts:144-146] dùng `Set` gộp mọi schema, bỏ schema).
- `@codemirror/lang-sql` 6.10.0 ([node_modules/@codemirror/lang-sql/package.json]) export: `Cassandra, MSSQL, MariaSQL, MySQL, PLSQL, PostgreSQL, SQLDialect, SQLite, StandardSQL, keywordCompletionSource, schemaCompletionSource, sql` (`dist/index.js` export dòng cuối) — **có `MSSQL`, `MySQL`, `MariaSQL`**; `SQLNamespace` hỗ trợ lồng schema/bảng/cột và `{label, type, detail?}` (kiểu do lib; chưa đọc `.d.ts` để xác nhận trường `detail` cho kiểu cột).
- Editor key: `Ctrl-q/f/e` (`Prec.highest`); `Tab` chấp nhận gợi ý. Format SQL: [sqlFormat.ts:7] `dbTypeToDialect(dbType: SqlDialect): 'sql' | 'postgresql' | 'sqlite'` (dùng thư viện format; DB khác sẽ cần map).
- Lệnh Rust đọc cột của cả database: **không có**. Cây PG chỉ có tên (`schemaTree`); `tableInfo` theo bảng. MongoDB: tên collection chưa có lệnh (xem 1.1). Redis: danh sách lệnh chưa có (server có `COMMAND`/`COMMAND DOCS`, chưa xác minh trong driver: `grep -n "COMMAND" rust/src/drivers/redis/*.rs`).
- Ngôn ngữ editor cho MongoDB/Redis: hiện mọi provider ngoài sqlite/postgres rơi về `StandardSQL`; SqlEditor chỉ có ngôn ngữ SQL (không có JS/Redis); `@codemirror/lang-javascript` không có trong package.json (grep `codemirror` ở dòng 17-23: autocomplete, commands, lang-sql, language, search, state, view).

### 7.2 File cần sửa / tạo
| File | Sửa/Tạo | Lý do | Dòng liên quan |
|---|---|---|---|
| `frontend/src/pages/sql/components/sqlEditor/SqlEditor.tsx` | Sửa | thêm dialect (`mysql`, `mariadb`, `mssql`), completion nguồn riêng cho MongoDB/Redis, `schemaCompletionSource` có kiểu cột | 11, 28-30, 97-103 |
| `frontend/src/pages/sql/components/SqlTabDetail.tsx` | Sửa | `PROVIDER_DIALECT`, `toNamespace` (cột, schema), nguồn hint theo database của tab, trạng thái nạp/lỗi | 21-24, 54-67 |
| `frontend/src/pages/sql/utils/sqlFormat.ts` | Sửa (có thể) | `dbTypeToDialect` cho dialect mới | 7 |
| `frontend/src/pages/sql/stores/dbTreeStore.ts` hoặc store/hook mới (`hooks/`/`stores/`) | Sửa/Tạo | cache hint theo profile+database; nạp lại khi Refresh cây/DDL | dbTreeStore.ts:18-57, 223-240 |
| `frontend/src/pages/sql/hooks/useSqlRunner.ts` | Sửa (có thể) | phát hiện câu DDL sau khi chạy để invalidate cache | useSqlRunner.ts (hàm `run`) |
| Rust: lệnh mới dùng chung với R6 (`schemaRelations`/"schema metadata") trong `dispatch.rs`, `protocol/mod.rs`, `drivers/mod.rs`, mỗi driver | Sửa/Tạo | tên schema/bảng/view/cột/kiểu của cả database; Mongo collection; Redis lệnh (nếu từ server) | — |
| `internal/modules/db/*`, `models/db/*`, `db_handler.go`, bindings | Sửa/Tạo | forward | như R6 |
| `frontend/package.json` | Sửa (có thể) | `@codemirror/lang-javascript` nếu chọn JS cho MongoDB (chưa quyết) | package.json:17-23 |
| `frontend/src/locales/<7>/...` | Sửa | chuỗi mới nếu có | — |

### 7.3 Symbol đang có bị chạm
| Symbol | Vị trí | Chữ ký hiện tại | Nơi gọi trực tiếp | Nơi gọi gián tiếp | Test sẵn có |
|---|---|---|---|---|---|
| `SqlDialect` | SqlEditor.tsx:11 | `export type SqlDialect = 'postgresql' \| 'sqlite' \| null` | `SqlTabDetail.tsx:12`, `sqlFormat.ts:7` | tab SQL | `components/sqlEditor/SqlEditor.test.tsx`, `utils/sqlFormat.test.ts` |
| `getLanguage`, `DIALECTS` | SqlEditor.tsx:28-30 | `const getLanguage = (dialect: SqlDialect, schema?: SQLNamespace) => sql({...})` | `SqlEditor` | — | `SqlEditor.test.tsx` |
| `SqlEditor` props `dialect`, `schema` | SqlEditor.tsx:13-27 | `schema?: SQLNamespace` | `SqlTabDetail.tsx` (`<SqlEditor ...>`) | — | `SqlEditor.test.tsx`, `SqlTabDetail.test.tsx` |
| `toNamespace`, `PROVIDER_DIALECT` | SqlTabDetail.tsx:21,23 | `const toNamespace = (names: string[] \| undefined): SQLNamespace \| undefined` | `SqlTabDetail` | — | `components/SqlTabDetail*.test.tsx` |
| `listTableNames` | dbObjectSource.ts:144 | `export const listTableNames = (schemas: DbSchema[]): string[]` | `dbTreeStore.ts:112,142` | `SqlTabDetail` | `utils/dbObjectSource.test.ts`, `stores/dbTreeStore.test.ts` |
| `DbTree.tableNames`, `DbDatabase.tableNames` | dbTreeStore.ts:18,27 | field state | `SqlTabDetail.tsx:62-66` | — | `stores/dbTreeStore.test.ts` |

### 7.4 File bị ảnh hưởng (không sửa)
| File | Do symbol | Bậc | Điều có thể hỏng | Test |
|---|---|---|---|---|
| `frontend/src/pages/sql/components/FindReplacePanel.tsx`, `utils/findReplace.ts` | editor view | gián tiếp | không đổi view, chỉ dùng `EditorView` | `components/FindReplacePanel.test.tsx` |
| `frontend/src/pages/sql/utils/sqlFormat.ts` | `SqlDialect` | trực tiếp | map dialect mới | `utils/sqlFormat.test.ts` |
| `frontend/src/test/pages/sql/**` mock `dbTreeStore` | `tableNames` | — | test cũ giả `tableNames` | các test `SqlTabDetail*.test.tsx` |

### 7.5 Dùng lại được
- `schemaCompletionSource`, `keywordCompletionSource` có sẵn trong lang-sql; `MSSQL/MySQL/MariaSQL` có trong bản đang cài; `Compartment` reconfigure đã làm sẵn ở SqlEditor; hook trạng thái nạp/hủy `callIPC` + `AbortController` mẫu ở dbTreeStore (`loads` Map); `invalidateLoads` ([ipcUtils.ts:38]).
- Cây: dữ liệu `schemas` đã nằm ở `dbs[database].schemas` (tên bảng, view, index, trigger) — không có cột.
- Không có: nguồn tên cột, kiểu cột, danh sách lệnh Redis, tên collection (đã tìm `grep -rn "SQLNamespace" frontend/src`).

### 7.6 Message code, key i18n
- Không có message mới bắt buộc (lỗi nạp không toast lặp, yêu cầu). Nếu thêm: key `sqlTab.*` 7 ngôn ngữ.

### 7.7 Dữ kiện hiệu năng
- Yêu cầu 1.000 bảng × 50 cột = 50.000 cột; `SQLNamespace` dựng một lần theo database và tính lại theo tab khi reconfigure (SqlTabDetail `useMemo`); `reconfigure` toàn bộ language khi `schema` đổi identity (SqlEditor.tsx:97-103). Cây hiện chỉ giữ `tableNames: string[]`.
- `autocompletion({ activateOnTyping: true })` mặc định; không có `maxRenderedOptions` tuỳ chỉnh (chưa xác minh giá trị mặc định).

### 7.8 Bẫy trong memory
- 2026-11-17 [sprint-19] đổi profile của tab thì `detach()` runner trước `setTabProfile` (SqlTabDetail onChangeSelectProfile 118-127).
- 2026-11-16 [sprint-18] Popup tooltip CodeMirror gắn `document.body` vì khung tab `overflow:hidden` (SqlEditor `tooltips({ parent: document.body })`).
- 2026-11-02 [frontend] Lần gọi IPC đã huỷ settle muộn ghi đè state mới → kiểm `signal.aborted` sau `await callIPC`.

## 8. Tổng hợp file của sprint
| File | Sửa / Tạo / Bị ảnh hưởng | Yêu cầu | Test sẵn có |
|---|---|---|---|
| rust/src/drivers/mod.rs, dispatch.rs, protocol/mod.rs | Sửa | R1, R2, R6, R7 | rust/tests/unit/dispatch.rs, protocol/mod.rs, dispatch_open.rs |
| rust/src/drivers/{mysql,sqlserver,mongodb,redis}/(actor,mod, schema mới) | Sửa/Tạo | R1, R2, R6, R7 | rust/tests/unit/drivers/<db>/*.rs, rust/tests/{mysql,mssql,mongo,redis}*.rs |
| rust/src/drivers/{sqlite,postgres}/(actor,schema) | Sửa | R2, R6, R7, R3(Q8, B3) | rust/tests/unit/drivers/sqlite/*.rs, postgres/*.rs, sqlite_*.rs, postgres_schema.rs |
| rust/src/drivers/sqlite/split.rs | Sửa | R3 (Q8) | rust/tests/unit/drivers/sqlite/split.rs |
| internal/modules/db/{submodule_profile_mng,submodule_conn_mng,module}.go | Sửa | R1, R3 (Q6, B2, closeAll), R2, R6, R7 | không (Go test tạm) |
| internal/modules/db/submodule_query_mng.go | Sửa/Bị ảnh hưởng | R2, R1 | không |
| internal/modules/db/submodule_sql_file_mng.go, models/db/sql_file_{input,output}.go, internal/handlers/db_handler.go | Sửa | R5, R1/R2/R6/R7 (handler mới) | không |
| models/db/{db_profile_input,query_input,schema_output}.go | Sửa | R1, R2, R6, R7 | không |
| frontend/bindings/** | Sinh lại | R1, R2, R5, R6, R7 | — |
| frontend/src/pages/sql/stores/{dbProfileStore,dbTreeStore,sqlTabStore}.ts | Sửa | R1, R3, R5, R6, R7 | stores/*.test.ts |
| frontend/src/pages/sql/modals/dbProfile/{DbProfileModal.tsx,dbProfileSchema.ts} | Sửa | R1 | modals/dbProfile/*.test.ts(x) |
| frontend/src/pages/sql/navbar/{DbProfiles,DbProfileItem,DbTreeRow}.tsx | Sửa | R1, R3 (P1, B4), R6 | navbar/*.test.tsx |
| frontend/src/pages/sql/utils/{dbObjectSource,sqlFile,sqlFormat}.ts | Sửa | R1, R5, R6, R7 | utils/*.test.ts |
| frontend/src/pages/sql/components/{SqlTabDetail,SqlTabActionBar,SqlTabLabel}.tsx, SqlTabPage.tsx, sqlEditor/SqlEditor.tsx | Sửa | R1, R5, R6, R7 | components/*.test.tsx, SqlTabPage*.test.tsx |
| frontend/src/pages/sql/components/sqlResult/SqlResultPanel.tsx, components/display/dataGrid/DataGrid.tsx | Sửa | R1 (JSON), R3 (estimateSize DataGrid) | sqlResult/*.test.tsx, dataGrid/*.test.tsx |
| frontend/src/pages/sql/components/tableStructure/TableDataView.tsx, hooks/{useTableEdits,useTableRows}.ts | Sửa | R2 | tableStructure/*.test.tsx, hooks/*.test.ts |
| frontend/src/pages/sql/components/erd/** (mới) | Tạo | R6 | — |
| frontend/src/pages/s3/{navbar/ConnectionProfiles,bucket/BucketListView,object/ObjectListView,modals/upload/UploadFileList,modals/history/HistoryModal}.tsx | Sửa | R3 | các test cùng tên trong test/pages/s3/** |
| frontend/src/pages/sql/SqlWorkspace.tsx | Sửa | R5 | SqlWorkspace*.test.tsx |
| frontend/package.json, bun.lock, vite.config.ts | Sửa | R6 (elkjs), R7 (có thể) | — |
| frontend/src/locales/<7>/{pages/sql/*.json, modals/dbProfileModal.json, messages/ipcMessage.json, components/modals/confirmModal.json} | Sửa | R1, R2, R5, R6, R7 | — |
| docs/**, README*.md | Sửa | R4 | — |
| test-env/docker-compose.yml, test-env/db/db.env | Bị ảnh hưởng (dùng) | R1 | — |
| rust/crates/s3b_file/** | Bị ảnh hưởng (không sửa, không ràng buộc đuôi) | R5 | rust/crates/s3b_file/tests |

## 9. Ma trận chồng lấn giữa yêu cầu
| File / symbol | Yêu cầu |
|---|---|
| `rust/src/drivers/mod.rs` (`Cmd`, `supported_by`), `dispatch.rs` (`route`), `protocol/mod.rs` | R1, R2, R6, R7 |
| Lệnh Rust metadata cả schema/database (cột, PK, FK, kiểu) | R6 + R7 (yêu cầu dùng chung dạng); phụ thuộc R1 cho MySQL/MariaDB/SQL Server |
| `submodule_conn_mng.go` (`tabConnOf`, `closeAll`, `connect`, `dbName`...) | R1 + R3 (B2, closeAll) |
| `submodule_profile_mng.go` (`prepare`, `validateConfig`) | R1 + R3 (Q6) |
| `rust/src/drivers/sqlite/{actor,split}.rs` | R2 + R3 (B3, Q8) |
| `useTableEdits.ts`, `TableDataView.tsx` | R2 (đơn); `useTableRows` chung với R1 (Refresh/Fetch all với DB mạng) |
| `dbTreeStore.ts`, `dbObjectSource.ts`, `DbProfiles.tsx`, `DbTreeRow.tsx` | R1 + R3 (P1, B4) + R6 (menu ERD, data-attribute schema) + R7 (cache hint, Refresh cây) |
| `sqlTabStore.ts` (`SqlTab`, `serializeTabs`, `restoreTabs`, `closeProfileTables`, `runSave`, `openFilesDialog`) | R5 + R6 (tab ERD) |
| `SqlTabDetail.tsx`, `SqlEditor.tsx` | R1 (`PROVIDER_DIALECT`, `loginDb`) + R7 |
| `SqlTabActionBar.tsx`, `SqlWorkspace.tsx`, `sqlFile.ts` | R5 (một yêu cầu; R1 chạm ActionBar cho combobox database) |
| `internal/handlers/db_handler.go`, `module.go`, bindings | R1, R2, R5, R6, R7 |
| `frontend/src/locales/**/sqlNavbar.json, sqlTab.json, ipcMessage.json` | R1, R2, R5, R6, R7 |
| `DataGrid.tsx` | R1 (JSON/virtualize) + R3 (`estimateSize`) |
| `docs/**`, `README*` | R4 phụ thuộc R1–R3, R5–R7 |

## 10. Điểm chưa rõ từ code
| # | Yêu cầu | Điều chưa rõ | Căn cứ (file:dòng) | Các cách hiểu |
|---|---|---|---|---|
| 1 | R3 | T3, T4, C2, P5 (R3 sprint-19) không có định nghĩa trong repo | `sprints/sprint-19/report.md:84`, `plan.md:766`; logs sprint-19 không commit; P5 ở sprint-07/10 là một mã khác (i18n lazy) | (a) người dùng/orchestrator cung cấp nội dung từ log cũ; (b) giữ "known issue" như `report.md` đã ghi (C2 là lỗi quy trình commit `dc5d07e`, không phải bug code); (c) bỏ T3/T4/C2/P5 khỏi sprint |
| 2 | R3 | B3 (SQLite cursor tab Data giữ read transaction) sửa ở lớp nào | `sqlite/actor.rs:119-126`, `common.rs hold`; ràng buộc "sửa tại lớp chứa lỗi, không chuyển lớp" (`requirement.md:100`) | (a) Rust: giải phóng cursor/transaction sớm (đọc hết trang rồi bỏ cursor) (b) Rust: bật WAL (đổi hành vi file người dùng) (c) giữ known issue |
| 3 | R3 | "closeAll không đánh dấu lần mở đang chạy" còn có `m.dbOpening` và mains/tabs đã reset: lần mở tới sau `closeAll` có thể vẫn ghi vào `mains`/`tabs` | `submodule_conn_mng.go:303-318,405-411,588-597` | đánh dấu `closed` cho cả `opening` và `dbOpening` như `closeTab`/`closeDatabase` (thiết kế do planner) |
| 4 | R1 | `requirement.md` ghi mục tiêu hiệu năng ở "`CLAUDE.md` mục 8" nhưng mục 8 của `CLAUDE.md` là graphify; mục tiêu thực nằm ở `docs/conventions/rust.md:36` | `CLAUDE.md` mục 8; `docs/conventions/rust.md:36` | coi `rust.md` là nguồn (< 40 ms, nhắm < 20 ms) |
| 5 | R1 | `requirement.md` ghi `test-env/docker-compose-db.yml`; thực tế chỉ có `test-env/docker-compose.yml` (6 DB trong cùng file) và `test-env/db/db.env` | `ls test-env`; `docker-compose.yml:5,194` | dùng file thực tế |
| 6 | R1 | Tên provider cho DB mới trong `config`/DB app (`mysql`, `mariadb`, `sqlserver`, `mongodb`, `redis`) khớp tên driver Rust; PG hiện là `postgres` còn key i18n `postgresql` | `drivers/mod.rs:104-111`; plan 10.13 dòng 712 | dùng đúng tên driver Rust cho `provider`; key i18n riêng |
| 7 | R1 | Cây MongoDB/Redis: ánh xạ collection / db số vào `SchemaNode` (tables/views/…) hay kiểu node mới; MongoDB có cần "schema" cấp giữa không | `protocol/mod.rs:236-243`; `NodeKind` dbObjectSource.ts:22; `Cmd::supported_by` | (a) collection = `tables` trong một schema giả, db số Redis chỉ là node database không con (b) kiểu node mới |
| 8 | R1 | Redis: "db0–db15 hoặc theo `databases` của server": chưa có lệnh Rust đọc cấu hình, `OpenParams.database` của Redis là số DB | `protocol/mod.rs:79-81`; `redis/mod.rs:59-77` | Rust `CONFIG GET databases` (có thể bị chặn trên server quản lý) hoặc mặc định 16 |
| 9 | R1/R2 | Cờ read-only cho profile DB mạng không tồn tại; `OpenParams.read_only` "chỉ SQLite" | `db_profile_input.go:7`; `protocol/mod.rs:73-75`; `requirement.md:28` | (a) thêm `readOnly` cho mọi provider ở config + Rust (b) Commit chỉ cho profile SQLite read-only |
| 10 | R2 | R2 có áp dụng cho MongoDB/Redis không (`requirement.md` ghi "tuỳ plan"); ChangeSet là mảng chuỗi theo cột | `useTableEdits.ts:17-21`; kết quả Mongo một cột JSON | (a) chỉ DB SQL (b) Mongo (sửa document JSON) (c) cả Redis — mỗi lựa chọn đổi UI Data |
| 11 | R2 | Cách báo lỗi commit: DBE006 hiện cùng kết quả, không toast; Commit không có vùng kết quả | `module.go:35-36` (DBE006); `query_output.go:13-20` | toast qua mã DBE mới, hoặc panel lỗi trong tab Data |
| 12 | R2 | Giá trị ô là chuỗi: sinh `UPDATE ... SET col = '<chuỗi>'` hay ép kiểu theo `columns[].type`; NULL vs chuỗi rỗng | `query_output.go:30`; `useTableEdits.ts:11` | Rust bind tham số theo kiểu cột (tableInfo) hoặc literal chuỗi để server ép |
| 13 | R2 | Commit chạy trên kết nối tab nào (cursor của tab đang `hold`, B3) hay kết nối riêng | `sqlite/actor.rs`, `common.rs hold`; `submodule_conn_mng.go:366` | connection tab hiện có (kết thúc cursor) vs mở connection riêng cho commit |
| 14 | R5 | `ChooseSqlFiles` không có tham số: nhóm bộ lọc theo provider chưa xác định ở Go khi mở (tab chưa gắn connection) | `submodule_sql_file_mng.go:48-56`; `requirement.md:55` | luôn 4 bộ lọc (Tất cả/SQL/MongoDB/Redis), mặc định "Tất cả" |
| 15 | R5 | Tên bộ lọc hộp thoại ("Tất cả file query"...): Go hiện ghi cứng tiếng Anh (`"SQL files"`), requirement yêu cầu chuỗi mới đủ 7 ngôn ngữ | `submodule_sql_file_mng.go:53,77`; `requirement.md:61` | FE truyền nhãn đã dịch vào input handler vs thêm message/locale phía Go |
| 16 | R5 | Syntax highlight/ngôn ngữ editor theo đuôi file hay theo provider của connection | `SqlTabDetail.tsx:54`; `requirement.md:112` | (theo provider như hiện nay vì tab không gắn connection → `StandardSQL`) |
| 17 | R5 | `Skipped` và toast "không phải .sql" cần chuỗi theo danh sách đuôi mới | `sql_file_output.go:46`; `sqlTab.json:42` | đổi câu thành "không phải file query" |
| 18 | R6 | Tab ERD có lưu/khôi phục qua `tabs.json` không (tab bảng hiện không lưu) | `sqlTabStore.ts:549-601`; `submodule_tab_mng.go:40-75` | không lưu (như tab bảng) vs lưu cần `SqlTabItem` field mới |
| 19 | R6 | SQLite: chuột phải "schema/database" — SQLite chỉ có schema `main` (một số node cây không có node database); node `schema` chưa có `data-*` cho menu | `DbTreeRow.tsx:87-88`; `dbObjectSource.ts:93-106` | menu ở node schema (mọi DB) và node database (PG/MySQL/MSSQL) |
| 20 | R6 | MySQL/MariaDB "schema" = database; SQL Server schema trong database; ERD theo schema hay theo database | `requirement.md:64,68` | tham số `schema` rỗng = cả database (MySQL) / tên schema (PG, MSSQL) |
| 21 | R6/R7 | Dạng dữ liệu chung của lệnh metadata (cột + FK + kiểu + view/collection + Redis lệnh) và tên lệnh Rust | `requirement.md:68,84` | một lệnh `schemaMetadata` cho R7 + `schemaRelations` cho R6 (hai lệnh hay một) |
| 22 | R6 | `@xyflow/react` 13: `onlyRenderVisibleElements`, theme CSS, API Node/Edge custom chưa kiểm so với bản 12; `elkjs` Worker trên Vite 8/WebView2 chưa xác minh; Wails docs 403 | `node_modules/@xyflow/react/package.json`; `vite.config.ts`; memory 2026-11-05 [wails] | cần spike nhỏ hoặc đọc `.d.ts`/docs reactflow.dev |
| 23 | R7 | Ngôn ngữ editor cho MongoDB (JS-like) và Redis: lib `@codemirror/lang-javascript` không có; completion source riêng trên `StandardSQL`/ngôn ngữ thuần | `package.json:17-23` | (a) không thêm dependency, completion thuần + highlight SQL (b) thêm `lang-javascript` |
| 24 | R7 | Gợi ý cột kiểu dữ liệu trong `SQLNamespace` (`detail`/`info`) có hỗ trợ ở lang-sql 6.10 không (chưa đọc `.d.ts`) | `node_modules/@codemirror/lang-sql/dist/index.d.ts` (chưa đọc) | đọc `.d.ts` hoặc dùng `schemaCompletionSource` + `tables`/`defaultSchema` |
| 25 | R7 | "Chạy câu DDL thì nạp lại cache": nhận biết DDL ở FE hay Rust (`execute` hiện không trả loại câu lệnh) | `useSqlRunner.ts` `run`; `query_output.go:22-36` (`Kind` chỉ `rows|affected`) | FE regex trên SQL, hoặc Rust trả cờ `schemaChanged` |

## 11. Lệnh đã chạy
- `graphify query "PostgreSQL connect ConnectDb listDatabases schemaTree Rust db module"` → node chính: `ConnectDb` (internal/modules/db/module.go:195 trong graph, dòng thực 195-200 vẫn đúng), `ListDatabases`/`SchemaTree` (rust/src/drivers/mod.rs:63,66 trong graph; thực tế dòng 52-63 nay), `dbObjectSource.ts`, `dbTreeStore.ts`, `dbProfileStore.ts`, `SqlTabDetail.tsx`, `DbProfiles.tsx`. Không dùng được cho nơi gọi chi tiết.
- Không chạy `graphify affected`/`path`: symbol bị chạm chủ yếu là FE/Go vừa đổi ở sprint-20 và nơi gọi lấy bằng Grep (mục 0).
- `git log -12`, `git status --porcelain`, `git show --stat dc5d07e`, `git ls-tree` (kiểm logs sprint-19), `git log --since` → cơ sở mục 0.
- `grep -n` / `Read` trực tiếp: `rust/src/{dispatch,drivers/mod,protocol/mod}.rs`, `rust/src/drivers/{mysql,sqlserver,mongodb,redis,postgres,sqlite}/actor.rs`, `postgres/schema.rs`, `sqlite/{schema,split}.rs`, `internal/modules/db/*.go`, `internal/handlers/db_handler.go`, `models/db/*.go`, `models/setting/tab_output.go`, `frontend/src/pages/sql/**`, `frontend/src/pages/s3/**` (estimateSize), `frontend/src/components/display/dataGrid/DataGrid.tsx`, `frontend/src/components/layouts/MainLayout.tsx`, `frontend/src/locales/en/**`, `frontend/package.json`, `vite.config.ts`, `node_modules/@codemirror/lang-sql`, `node_modules/@xyflow/react`.
- `grep -rn "@xyflow\|elkjs\|new Worker"` trên `frontend/src` (vì graph không phản ánh) → rỗng; `ls node_modules | grep elk` → rỗng.
- `grep -rIn "\b(T3|T4|C2|P5)\b" --include=*.md` → không tìm thấy định nghĩa của sprint-19.
- `grep -n "pub const DRIVER\|DEFAULT_PORT" rust/src/drivers/*/mod.rs` → tên driver và cổng mặc định.
- `grep -n "\"C0000\|DBE0" ...locales/en` → mã trống kế tiếp: `C000018`, `DBE023`.
- Chưa đọc: `docs/conventions/{frontend,go,testing}.md` (thư mục đặt file mới theo quy ước), `sprints/sprint-20/measurements.md`, `frontend/e2e/**`, `internal/modules/bucket/submodule_auth_files.go`, `rust/src/drivers/common.rs` (`hold`), `useTableRows.ts` chữ ký, `SqlResultPanel.tsx` chi tiết.

## Điều tra bổ sung #1 (2026-12-03)

Graph build 09:49, commit mới nhất 13:40: cũ; `graphify query` chỉ định hướng, mọi mục dưới đã kiểm bằng Grep/Read. Chưa kiểm thật (không build/test): hành vi runtime của Rust, tương thích WebView2.

1. **caFile PG đã có nút chọn file native.** [DbProfileModal.tsx:101-104](frontend/src/pages/sql/modals/dbProfile/DbProfileModal.tsx) `onClickChooseCaFile` gọi `callIPC(ChooseAuthFile, ['ca'])` rồi `form.setFieldValue('caFile', path)` (rỗng = huỷ); ô ở :219-238 có `rightSection` `ActionIcon` + `FolderOpen`, tooltip `form.tooltip.chooseFile`, chỉ hiện khi `CA_FILE_MODES.includes(sslMode)`. Mẫu hộp thoại: [submodule_auth_files.go:32-60](internal/modules/bucket/submodule_auth_files.go) `chooseAuthFile(kind)`: `app.Dialog.OpenFile()`, filter theo kind (cert/ca `*.pem;*.crt;*.cer`, key `*.pem;*.key`) + "All files", `AttachToWindow(Current())`, `PromptForSingleSelection`, `utils.IsDialogCancelled` → body rỗng, lỗi → `S3E029`. Test: `frontend/src/test/pages/sql/modals/dbProfile/DbProfileModal.test.tsx`.
2. **Mongo/Redis kết nối.** [mongodb/mod.rs:91-96](rust/src/drivers/mongodb/mod.rs) `database` rỗng → `ADMIN_DB` ("admin") thành `Session.db` (database mặc định của lệnh, `$db` ghi đè theo lệnh ở command.rs:118-123). [mod.rs:115-120](rust/src/drivers/mongodb/mod.rs) `Credential` chỉ đặt khi `username` không rỗng; **`authSource` cố định `admin`** (`.source(ADMIN_DB)`), không lấy từ `database`, không có tham số riêng. Redis [redis/mod.rs:69-77](rust/src/drivers/redis/mod.rs): `database` phải là số nguyên ≥ 0 (`database_number` :95-104, trống = 0, sai → `INVALID_REQUEST`); `username` (ACL) lấy từ `p.username` lọc rỗng, `password` tương tự, giao thức RESP3 (`HELLO 3`, lùi RESP2 nếu server < 6).
3. **`hold`.** [common.rs:321-325](rust/src/drivers/common.rs) `pub async fn hold<C: Cursor>(conn_id: u64, mut cursor: C, rx: &mut mpsc::Receiver<Cmd>) -> Option<Cmd>`. Phục vụ `Fetch` đúng `cursor_id`; nhả (gọi `abandon`) khi: kênh đóng (:329-332), trang `done` (:355-358), fetch lỗi/huỷ (:361-366), tín hiệu huỷ bật khi `!done` (:345-349), lệnh khác tới (`other`, trả lại lệnh, :381-384). `Close` → `drop` không `abandon` (:376-379). `Fetch` sai id → `cursor_not_found`. sqlite [actor.rs:112-126](rust/src/drivers/sqlite/actor.rs): sau `Execute`/`TableRows`, nếu có `held` thì `pending = hold(id, held, &mut rx).await`, vòng lặp chính xử lý `pending` trước.
4. **MySQL/MariaDB, SQL Server: chưa có quote định danh, chưa có `table_info`/PK/schema_tree.** `grep "fn quote\|fn ident"` chỉ ra [postgres/schema.rs:27](rust/src/drivers/postgres/schema.rs) `quote_ident` (`pub(super)`, nhân đôi `"`) và [sqlite/schema.rs:45](rust/src/drivers/sqlite/schema.rs). MySQL [actor.rs:317-331](rust/src/drivers/mysql/actor.rs) và SQL Server [actor.rs:432-446](rust/src/drivers/sqlserver/actor.rs): `TableRows`, `SchemaTree`, `TableInfo`, `ListDatabases` đều trả `unsupported()` (mysql actor.rs:242, sqlserver actor.rs:338). Dùng lại được làm mẫu: postgres `table_info` [schema.rs:154](rust/src/drivers/postgres/schema.rs) (PK qua `x.indisprimary`, :185) và sqlite `table_info` [schema.rs:109](rust/src/drivers/sqlite/schema.rs) (PRIMARY KEY :155); `mysql/value.rs`, `sqlserver/value.rs`, `common.rs` (`Cursor`, `hold`, `PageBuilder`) dùng chung cho đọc dòng. MySQL cần quote bằng backtick, SQL Server bằng `[ ]` (nhân đôi `]`): không có sẵn.
5. **`failCall`/mã lỗi.** [submodule_native_mng.go:224-231](internal/modules/db/submodule_native_mng.go) `errorCodeMessage`: `invalidRequest`→DBE001, `openFailed`→DBE002, `notADatabase`→DBE003, `connNotFound`→DBE004, `cursorNotFound`→DBE005, `sqlError`→DBE006, `tableNotFound`→DBE007, còn lại (gồm `internal`, `unsupported`...)→DBE008. [failCall :242-277](internal/modules/db/submodule_native_mng.go) thứ tự: `loadError`→DBE009; ctx Canceled→im lặng; ctx DeadlineExceeded→DBE015 (`timeout`); `openError`→DBE016 (params); native `cancelled`→`closedMessage()` (DBE004); `nativeError`→`errorCodeMessage`(params); khác→DBE008. Mã khai báo [module.go:19-82](internal/modules/db/module.go): DBE001..DBE022 (DBE023 trống). Hằng code Rust: submodule_native_mng.go:19-27 (+ file codes `fileNotFound/accessDenied/fileTooLarge` ở submodule_sql_file_mng.go:19-21).
6. **FE.** [useTableRows.ts:15](frontend/src/pages/sql/hooks/useTableRows.ts) `useTableRows(tabId: string, profileId: string, database: string | null, schema: string, table: string)`; trả `{ ...state, loadingMore, fetchAll, loadMore, setFetchAllRows, refresh, resetKey: key }` (:163), key = `tabId|profileId|database|schema|table`. [SqlResultPanel.tsx](frontend/src/pages/sql/components/sqlResult/SqlResultPanel.tsx) (204 dòng): `ResultGrid` (:26) có toolbar (Fit columns, Loaded rows, Fetch all, elapsed) + `<DataGrid ref=...>` ở :97-100 (div `flex:1`); `SqlResultPanel` (:133) lọc `results` kiểu `rows` không lỗi → `Tabs` mỗi statement + tab `MESSAGES_TAB` ([:166-201](frontend/src/pages/sql/components/sqlResult/SqlResultPanel.tsx)). Chỗ gắn danh sách JSON Mongo: thay `DataGrid` trong `ResultGrid` hoặc nhánh theo driver trong `Tabs.Panel` (:186-195). Virtualize chiều cao động đã có: [SqlMessageList.tsx:35,48](frontend/src/pages/sql/components/sqlResult/SqlMessageList.tsx) `useVirtualizer` với `estimateSize` + `ref={virtualizer.measureElement}`; `DataGrid.tsx:98,109` dùng cho hàng/cột cố định. `@tanstack/react-virtual ^3.14.29`.
7. **CodeMirror.** [lang-sql 6.10.0 index.d.ts:125-130](frontend/node_modules/@codemirror/lang-sql/dist/index.d.ts) `SQLNamespace = {[name]: SQLNamespace} | {self: Completion; children: SQLNamespace} | readonly (Completion|string)[]`; `SQLConfig.schema`, `tables`, `schemas`, `defaultTable`, `defaultSchema` (:134-162). `Completion` (autocomplete d.ts) có `label`, `detail?: string` (hiện sau label), `info?: string | fn`, nên **mảng cột có thể là `Completion` với `detail` = kiểu cột**. **`@codemirror/lang-javascript`, `@codemirror/lang-json`, `elkjs` không có** trong `frontend/node_modules` (node_modules/@codemirror chỉ: autocomplete, commands, lang-sql, language, search, state, streamparser, view); `package.json` chỉ khai báo `lang-sql ^6.10.0`; `bun.lock` không chứa lang-javascript/json/elkjs. `@xyflow/react ^13.0.3` đã khai báo ở package.json (và cài 13.0.3, `@xyflow/system`) nhưng `frontend/src` chưa import.
8. **Mongo hiện tại.** Kết quả `execute`: một cột `document` kiểu `"json"` ([actor.rs:76-81](rust/src/drivers/mongodb/actor.rs)), mỗi document một dòng chuỗi Extended JSON (`ejson.rs` `document_to_string`). Lệnh nhận (command.rs:1-14, `build` :118-137): mỗi document JSON, khoá đầu là tên lệnh (runCommand), nhiều lệnh cách nhau khoảng trắng/xuống dòng/`;`, `$db` chọn database; `Kind`: `find`→Find, `aggregate|listCollections|listIndexes`→Cursor, `insert|update|delete`→Write (kết quả `n` qua `written` actor.rs:527), còn lại→Plain (một dòng document trả lời). Không nhận cú pháp shell (`db.coll.find()`). Parse: `serde_json` + `mongodb::bson` (`Document`, `RawDocumentBuf`; Cargo.toml:24 `mongodb 3.10.1` features `compat-3-0-0`, `rustls-tls`; Cargo.toml:34 `serde_json`); Extended JSON đọc ra BSON trong command.rs, ghi bằng ejson.rs tự viết. **Chưa có** `ClientSession`/transaction: actor chỉ gọi `run_raw_command`/`run_raw_cursor_command` (actor.rs ~434-488); không có `grep` nào ra `transaction`/`replica`/`topology`/`hello` trong `rust/src/drivers/mongodb/*.rs` ngoài chú thích mod.rs:10 (không dò node khác). `TableRows`/`SchemaTree`/`TableInfo`/`ListDatabases` của Mongo trả `unsupported()` (actor.rs:297-311), Redis cũng vậy (actor.rs:237-246). **Redis `COMMAND DOCS`**: `BLOCKED` chỉ có SUBSCRIBE/PSUBSCRIBE/SSUBSCRIBE/MONITOR/SYNC/PSYNC ([command.rs:20-27](rust/src/drivers/redis/command.rs)); không có lọc `COMMAND`, nên gọi được qua `execute` như lệnh thường (kết quả RESP3 map/array do `value.rs` đổi); chưa xác minh chạy thật.
9. **i18n/bench.** `sqlTab.json` `toast.skippedFiles` en ([frontend/src/locales/en/pages/sql/sqlTab.json:42](frontend/src/locales/en/pages/sql/sqlTab.json)): `"{{count}} dropped item(s) were skipped because they are not .sql files."` (đủ 7 ngôn ngữ cùng dòng 42). `test-env/db-bench.ps1` [param :32-38](test-env/db-bench.ps1): `[string[]]$Dbs = @()`, `[int[]]$Rows = @()`, `[int]$Runs = 15`, `[int]$Warmup = 3`, `[switch]$NoDocker`; map service `postgres|mysql|mariadb|sqlserver→mssql|mongodb→mongo|redis` (:47). Mặc định dựng Docker (cần `test-env/certs/db/server.crt`, :55); `-NoDocker` dùng DB đã chạy sẵn (DB không tới được thì SKIP). Cũng có `test-env/mem-bench.ps1`, `mem-bench-all.ps1`.
10. **Mongo sửa/thêm/xoá theo `_id`.** Khả thi với đường hiện có, không cần API crate mới: `{"update":"c","updates":[{"q":{"_id":...},"u":{...},"multi":false}]}` (replace nếu `u` không có toán tử), `{"insert":"c","documents":[...]}`, `{"delete":"c","deletes":[{"q":{"_id":...},"limit":1}]}` đều thuộc `Kind::Write` và trả `n` ([actor.rs:476-488](rust/src/drivers/mongodb/actor.rs)); `_id` kiểu `ObjectId`/`$oid` được parser đổi sang BSON. Thiếu: Go/FE chưa có đường gọi theo `_id`, và lỗi ghi từng phần (`writeErrors` trong reply) cần xem `written` (actor.rs:527) có báo hay không (chưa đọc dòng này kỹ). **Topology**: driver không có API riêng; chỉ lấy được bằng lệnh `{"hello":1}` (Plain → một dòng document, có `setName`, `isWritablePrimary`, `msg:"isdbgrid"` cho mongos) qua `execute`; kết nối chỉ vào một host (mod.rs:10) nên không tự biết cả replica set. Transaction cần `ClientSession` (chưa có) và replica set.
11. **Tài liệu reactflow/elkjs** (tra https://reactflow.dev/learn/troubleshooting/migrate-to-v13, https://reactflow.dev/api-reference/react-flow, https://github.com/kieler/elkjs). v12→v13 (đổi so với 12): cần React ≥ 18 và Zustand 5, bỏ UMD; `onNodesChange`/`onEdgesChange` nhận `NodeChangeset`/`EdgeChangeset` (dùng `changes.applyTo(nodes)`, `applyNodeChanges`/`applyEdgeChanges` không còn export); đổi tên kiểu change (`NodeDimensionChange`→`DimensionChange`...); `useStore` thay bằng `useNodesStore/useEdgesStore/useViewportStore/useOptionsStore/useConnectionStore/useSelectionStore` (không nhận hàm so sánh, dùng `useShallow`/`useEqualSelector`), `useStoreApi`→`useReactFlowStoreApi` (store tách `store.nodesStore.getState()`...); bỏ prop `colorMode` (tự nhận `data-theme` hoặc class dark/light, ép bằng `forceColorMode`), style trong CSS layer, theme mới; `nodeClickDistance` bỏ, `paneClickDistance`→`paneDragThreshold`; `fitViewOptions.padding` không đơn vị là pixel; `onConnectEnd` dùng toạ độ flow, `useHandleConnections` bỏ, kiểu `Handle`→`HandleBounds`; cha node không cần đứng trước (`changeParent`). `onlyRenderVisibleElements: boolean` có trong `<ReactFlow />` ("chỉ render node/edge trong viewport", mặc định tắt). elkjs: README kieler/elkjs nêu `elk-api.js` (chỉ API) + `elk-worker.js`; dùng `new ELK({ workerUrl: './node_modules/elkjs/lib/elk-worker.min.js' })`, hoặc `import ELK from 'elkjs/lib/elk-api'` + `workerUrl`, hoặc `elk.bundled.js` (không worker, chạy luồng chính). Trang tài liệu không nói gì về Vite 8 hay WebView2: **chưa xác minh** `new Worker(new URL('elkjs/lib/elk-worker.min.js', import.meta.url), { type: 'module' })` trên Vite 8 và WebView2 (cách kiểm: dựng thử, chạy `wails3 dev`, xem Worker tải được trong bản build). Còn phải cài thêm `elkjs` (chưa có).

### Cập nhật mục 10/11 (bổ sung #1)
- Điều "chưa đọc" ở mục 11 nay đã đọc: `submodule_auth_files.go`, `common.rs` `hold`, `useTableRows.ts` chữ ký, `SqlResultPanel.tsx`. Vẫn chưa đọc: `docs/conventions/*.md`, `sprints/sprint-20/measurements.md`, `frontend/e2e/**`.
