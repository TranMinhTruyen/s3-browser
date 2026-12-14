# Điều tra bổ sung #7 — plan branch 7 `sql_editor_hints` (N9-N11, B6, F11, F12) — 2026-12-14

- Code: `SP-21/mongo_shell_syntax` HEAD 1842da4; `graphify update .` chạy, graph không đổi. Hợp đồng `plan.md` §4.1.3, §4.1.5, §4.2.4 và dòng branch 7 khớp `plan/sql_editor_hints.md`. R = `rust/`, F = `frontend/`.
- #69/#71/#72 KHÔNG sửa `SqlEditor.tsx`/`SqlTabDetail.tsx`/`dbTreeStore.ts` (chỉ `sqlFile.ts` `FileGroup` 16-24). Lệch đến từ plan viết sai/thiếu từ đầu và N13.

## 1. Chỗ SAI / LỆCH

| # | Task | Plan ghi | Code thật |
|---|---|---|---|
| L1 | N9 | File: protocol, dispatch, drivers/mod.rs, sqlite, postgres | `METHODS` của mysql (R/src/drivers/mysql/actor.rs:247-253), sqlserver (sqlserver/actor.rs:344-350), postgres (postgres/actor.rs:348-354) liệt kê đủ field, không `..Methods::NONE`: thêm field `schema_metadata` thì mysql/sqlserver không biên dịch ngay ở N9. N9 phải sửa 2 file này. sqlite 117-123, mongodb 233-239, redis 199-202 có `..NONE` |
| L2 | N9 | nhánh `run` "theo mẫu metadata" | Mẫu thật: `Cmd::Commit` actor.rs:288-293 / `ListDatabases` 282-287 (`driver.x(&job.params,&job.cancel)` → `running.done()` → `after_command()` → `reply`) |
| L3 | N9 SQLite | `schema_metadata` trong `schema.rs` | `sqlite::schema` trả `Result<_, SchemaError>`; actor map `.map_err(\|e\| e.into_db(cancel.flag()))` (sqlite/actor.rs:166-178). `read_foreign_keys` schema.rs:225 đã gom FK theo `id`; `table_info` 109 |
| L4 | N10 SQL Server | "kiểu format như `table_info` (dùng chung hàm)" | Không có hàm: CASE định dạng kiểu nằm trong chuỗi `COLUMNS_SQL` (sqlserver/schema.rs:174-189, gắn `c.object_id=@P1`, PK qua `ic.key_ordinal` 183-186). Helper: `rows` 31, `get` 43, `text` 48, `int` 53, `find_object` 150 |
| L5 | N10 MySQL | "quote/kiểu cột của `mysql/schema.rs`" | `quote_ident` 25, `query` 30, `exec` 45; kiểu là `COLUMN_TYPE` trong SQL của `table_info` (168, SQL 202); không có hàm định dạng kiểu |
| L6 | N11 Redis | "dùng lại `redis/value.rs` đọc reply RESP2/RESP3" | `value.rs` chỉ dựng ô/JSON cho lưới, không có parser map. Mẫu map-hoặc-mảng-phẳng: `database_count` redis/actor.rs:140-157. Gửi lệnh: `Session::send(&[Vec<u8>], cancel)` 86 (lỗi server → `SQL_ERROR`); mẫu gọi `databases()` 125-137 (`CANCELLED` truyền lên, lỗi khác nuốt). Mặc định RESP3 (redis/mod.rs:83), lùi RESP2 khi không có `HELLO` (mod.rs:16-17) |
| L7 | N11 Mongo | viết `listCollections`... bỏ `system.*`, view | `mongodb/schema.rs:49-96` (`schema_tree`) đã làm đúng việc (`nameOnly`, bỏ `system.`, tách view); chưa có `authorizedCollections` |
| L8 | N11 | File: actor.rs, `redis/docs.rs` | Tạo `docs.rs` cần `mod docs;` ở `redis/mod.rs` (hiện `pub mod command; pub mod value;`, test `#[path]` mod.rs:295); plan không liệt file này |
| L9 | B6 | `schemaTree` ở conn_mng.go:467-488; `withCallContext`... ở conn_mng | `dbConnOf` conn_mng.go:457-473, `dbConnFail` 476-487, `schemaTree` 490-511: `schemaTree(ctx, profileId, database string) models.Output[models.SchemaTreeOutput]`, dùng `callNative[T]` (giải mã), `connParams{ConnId}` 165-167 (`tableInfo` 514-536 nhận `models.TableInfoInput`, `tableInfoParams` 170-174). Hàm gọi ở `submodule_native_mng.go`: `callNativeRaw(ctx, m *submoduleNativeMng, method string, params any) (json.RawMessage, error)` 120; `withCallContext(ctx, appCtx, timeout)` 184; `logCallFailure(ctx, logger, msg, err, attrs...)` 207; `failCall[T](ctx, output, err, timeout, params map[string]any)` 250 (bucket/call_helper.go:21,80 là bản trùng tên của module khác) |
| L10 | B6 | `MarshalJSON` "theo mẫu `query_output_json.go`"; `WithRaw` query_output.go:45-56 | `WithRaw` đúng chỗ (`StatementResult` 40, `ExecuteSqlOutput` 52). `query_output_json.go` có build tag `//go:build !wailsgen` và kiểu `...Plain` (13-17); output mới thêm cặp `xxxPlain` + `MarshalJSON` ở file có tag này (mẫu thứ hai `sql_file_output_json.go`). Cách dùng: `submodule_query_mng.go:211-219,262,354`. `alias.go` tái xuất từng kiểu (vd 175, 225, 229): cần alias cho input + 6 output |
| L11 | F11/F12 | — | `SqlTabDetail.tsx` `toNamespace` 39-40, selector `tableNames` 78-82; `PROVIDER_DIALECT` mongodb/redis `null` 28-36 → `getLanguage` dùng `StandardSQL` (SqlEditor.tsx:30-31): tab Mongo/Redis hiện gợi ý từ khoá SQL |
| L12 | F11/F12 | Redis: `hintKey` bỏ db nhưng `ensureHints(profileId, provider, effectiveDb)` gọi Go với db | `dbConnOf` (conn_mng.go:457) tra `main.dbs[db]`; Redis chỉ có db đăng nhập (đặt conn_mng.go:246; thêm ở 618 chỉ khi Go `openDatabase` chạy) mà FE `openDatabase` trả `true` ngay cho Redis không gọi Go (dbTreeStore.ts:288). Tab Redis trên db khác → DBE017 |
| L13 | F12 | Effect: `closed` → `openDatabase`; rủi ro chỉ nói "không lặp vô hạn" | Người dùng đóng database ở cây (`closeDatabase` xoá `dbs[db]`, dbTreeStore.ts:349-356) khi tab còn dùng db đó: `dbStatus` → `closed` → effect mở lại ngay |
| L14 | F11 | `refreshProfile` → `invalidateHints` "trước khi tải" | `refreshProfile` 241-253 giữ `dbs` cũ qua `loadingTree` 202-212 nên DB nhiều database `dbs[db].status` vẫn `ready` lúc tải: effect gọi `ensureHints` ngay, trước khi cây nạp xong. SQLite/Redis: `tree.status` qua `loading` |
| L15 | F12 | `statement.sql` sau mỗi lần chạy | `statements` nằm trong `useState` cục bộ của `useSqlRunner` (useSqlRunner.ts:11-14,96-99), hook trả `{runId, statements, running,...}` (220); `StatementResult.sql` có (models/db/query_output.go:24). Không cần sửa hook |
| L16 | F12 | `@codemirror/lang-javascript` | KHÔNG có trong `frontend/package.json`, `node_modules/@codemirror/`, `bun.lock` (cũng không `@lezer/javascript`). Đã có: lang-sql 6.10.0, autocomplete 6.20.4, state 6.7.6, view 6.44.2, language 6.13.1 (package.json:17-23); `SQLNamespace`/`defaultSchema` có (lang-sql d.ts:125,162) |
| L17 | F12/verifier | "chunk lazy của `SqlWorkspace`" | Lazy theo chế độ ở `components/layouts/MainLayout.tsx:40-56` (`lazyWorkspaces`); chunk lazy là cả workspace SQL |
| L18 | Test | "Test cũ được phép sửa" (plan dòng 146) | Thiếu `src/test/pages/sql/navbar/DbProfiles.test.tsx` (`tableNames` ở 732, 809, 892, 1061, 1072) và `DbProfilesTree.test.tsx:306` (`expect(tree().trees.s1?.tableNames).toEqual([...])`). `SqlTabDetail.file.test.tsx:38-48` và `SqlTabDetail.test.tsx:42-52` mock `dbhandler` không có `GetSchemaMetadata` (module mock thiếu export → lỗi khi gọi) |

Đúng: §4.1.3 JSON; `metaTimeout = 30s` module.go:108; `GetSchemaTree` Module 257 / Handler db_handler.go:90; `listTableNames` dbObjectSource.ts:193; `loadSchemas` 201, `withDatabase` 198; SqlEditor Compartment 106-112, `tooltips` 82, `autocompletion` 85, Tab 86; `COMMAND DOCS` thiết kế; N9 SQL catalog (chưa kiểm chạy).

## 2. Rust: dạng hiện tại, nơi phải sửa

- `Cmd` (R/src/drivers/mod.rs:64-76): `Execute, Fetch, TableRows, SchemaTree(Job<(),_>), TableInfo, ListDatabases(Job<(),_>), Commit(Job<CommitParams,CommitResult>), Close`. `request` 80, `supported_by` 96 (doc dòng 94-95 đếm "5 lệnh có điều kiện" → 6), `reject_cancelled` 109, `methods_of` 126.
- `Methods` (drivers/actor.rs:37-43): `table_rows, schema_tree, table_info, list_databases, commit`; `NONE` 47-53. Trait `Driver` 79-183: `ready`, `refuse_execute`, `execute`, **`finish_execute`** (123-129; chỉ SQL Server ghi đè, lệnh mới không dùng), `table_rows`, `schema_tree`, `table_info`, `list_databases`, `commit` (169-175: `fn commit(&mut self,_p:&CommitParams,_cancel:&CancelSignal)->impl Future<Output=DbResult<CommitResult>>+Send`, mặc định `Err(unsupported())`), `after_command`, `close`. `run` 187-298.
- `route` (dispatch.rs:92-146): `open, close, execute, fetch, schemaTree, listDatabases, tableInfo, commit, tableRows` (+`__panic` debug); `ask` 52-87.
- `METHODS`: sqlite {table_rows, schema_tree, table_info, commit}; postgres/mysql/sqlserver {+list_databases, commit}; mongodb {table_rows, schema_tree, list_databases, commit}; redis {list_databases}.
- `protocol/mod.rs`: `ConnParams` 101, `TableParams` 130, `CommitParams` 165, `SchemaTreeResult` 307; chưa có `Meta*`/`CommandDoc` (grep 0).
- Nơi phải sửa cho `schemaMetadata`: `protocol/mod.rs`; `drivers/mod.rs` (enum, import, 3 hàm, doc); `drivers/actor.rs` (Methods+NONE, trait, `run`, import, doc 77-78); `dispatch.rs` (route, import); `mysql|postgres|sqlserver/actor.rs` (L1); `redis/mod.rs` (L8); `rust/README.md` (actor.rs:78 trỏ tới; chưa đọc).
- Test liệt kê method / "method not supported":
  - `R/tests/unit/drivers/mod.rs:30-100` (`ALL` 7 driver, `allowed(&Cmd)`): thêm case cổng.
  - `tests/unit/drivers/actor.rs`: `Fake::METHODS` 97-103 (`..NONE`); `default_methods_return_invalid_request` 545-565; `bare_driver_supports_no_optional_method` 570-573 (thêm field mới; hiện không kiểm `commit`).
  - `tests/dispatch_open.rs:600-625,628-640` (mongodb chặn `tableInfo`, redis chặn `schemaTree/tableInfo/tableRows`), `mongo.rs:985-995`, `redis.rs:705-722`, `request_path.rs:50-66`, unit `mongodb/actor.rs:160-169`, `redis/actor.rs:80-87,835-850`, `postgres/actor.rs:212-224`: không liệt kê `schemaMetadata`, vẫn đúng sau thay đổi.
  - Test schema sẵn có (RG-N9/10): `tests/{sqlite_schema,postgres_schema,mysql_schema,mssql_schema,mongo_schema}.rs`, unit `tests/unit/drivers/{sqlite,mysql}/schema.rs`. `*_metadata.rs`, `redis/docs.rs` chưa tồn tại (tạo mới).

## 3. MongoDB shell (R/src/drivers/mongodb/shell.rs) — chỉ đề xuất cái chạy được

- Collection `COLLECTION_METHODS` 28-43 (14): `find, findOne, aggregate, countDocuments, estimatedDocumentCount, distinct, insertOne, insertMany, updateOne, updateMany, replaceOne, deleteOne, deleteMany, drop`. Khớp F12.
- DB `DB_METHODS` 45-50 (4): `runCommand, getCollectionNames, createCollection, dropDatabase`; thêm `getCollection` (194: chỉ ngay sau `db`, đúng 1 đối số chuỗi). Khớp F12.
- Cursor sau `find(...)` `CURSOR_METHODS` 52 (5): `sort, limit, skip, projection, batchSize` (chỉ sau `find`, 228-239). F12 chưa nêu.
- Hàm literal (617-686): `ObjectId, ISODate|Date, NumberLong|Long, NumberInt|Int32, NumberDecimal|Decimal128, UUID, Double`, `new X(...)`; không có `Timestamp/BinData/MinKey`.
- Tên collection chứa `.` nối bằng `.` (178-190, 246): `db.a.b.find()` = collection `a.b`.

## 4. Frontend hiện tại

- `SqlEditor.tsx` (121 dòng): props 13-27 (`viewRef, initialDoc, dialect, schema, onFormat/onFind/onExecute/onDocChange`), `DIALECTS` 29, `getLanguage(dialect, schema)` 30-31, tạo view 54-104 (deps `[viewRef]`), reconfigure 106-112 so 2 giá trị (109).
- `SqlTabDetail.tsx` (309): `provider` 66-68, `dialect` 69, `loginDb`/`effectiveDb` 71-75, `databases` 76, `tableNames`/`schema` 78-82, `onChangeSelectDatabase` 134-142 (gọi `openDatabase`), `onFormatShortcut` 165-174 (đã bỏ qua mongodb/redis), `useSqlRunner` 103-115, `<SqlEditor>` 266-275.
- `dbTreeStore.ts` (384): `DbDatabase` 18, `DbTree` 24-31, `loadDbSchemas` 88-121 (`tableNames` 113), `loadTree` 124-199 (SQLite gán 144; Redis 159-171 không schema, không tự mở db), `loadingTree` 202-212 (gán 209), `openProfile` 221, `refreshProfile` 241, `openDatabase` 285-324 (gán 298), `closeDatabase` 326-358, `dropProfile` 361-376, `reset` 377. Cache hint: chưa có; mẫu `loads` Map + AbortController dòng 67; `createAppStore(creator, name)` ở `common/stores/createStore.ts`.
- Disconnect/remove: `DbProfiles.tsx:116,146` gọi `dropTreeProfile`; Refresh: `refreshTreeProfile` 70. Không có event disconnect riêng ở FE (chưa xác minh event Wails `db:*` khác).
- `dbObjectSource.ts`: import `GetSchemaTree, GetTableInfo` 4-5, `listTableNames` 193 (chỉ dùng trong store + test), `loadSchemas` 201, `listDatabases` 212, `loadTableInfo` 231. Chưa có binding `GetSchemaMetadata`.
- Test phủ: `SqlEditor.test.tsx` (reconfigure D31d 95-143, keymap 145+, drop 359-403, size 405+ = RG-F12-01); `SqlTabDetail.test.tsx` (`autocomplete schema` 138-220 dùng `tableNames` 140-143, 182-185, 368-370, 853: phải viết lại; `database selector` 358-536; detach/RG-F12-03 467-485, 593-640); `SqlTabDetail.file.test.tsx`, `SqlTabDetailGuards.test.tsx` (mock SqlEditor); `dbTreeStore.test.ts` (9 lần `tableNames`), `dbObjectSource.test.ts` (4). Không ảnh hưởng: `SqlTabPage*.test.tsx` (mock SqlTabDetail), `useSqlRunner.test.tsx`, `FindReplacePanel.test.tsx`, `sqlFormat.test.ts`. Helper: `src/test/_helpers/{codemirror,dbProfiles,renderWithProviders,sqlStatement}`.

## 5. E2E

- Đường đi: `switchMode(page,'sql')` → `ensureHints`/`ensureProfile` kiểu `sprints/sprint-21/verify/mongo_shell_syntax/verify.spec.mts:105-137` (`button(NAV,'tooltip.createProfile')`, combobox `form.label.dbType`, option `form.dbType.<p>`, textbox `form.label.name|host|port|usernameOptional`, `input[type=password]`, `form.button.create`, thẻ `.mantine-Card-root[data-profile-key]`, mở cây bằng `dblclick`) → `openTab` 140-150 (`button('common','tab.add')`, `[aria-haspopup="listbox"]:visible` combobox 1 = profile, 2 = database) → editor `.cm-content` `filter({visible:true}).first()` (82) → `run` 153-158 (`Control+a`, `keyboard.insertText`, `button(TAB,'tooltip.execute')`), `expectMessage` 161-169.
- Popup gợi ý: chưa spec nào kiểm. Popup gắn `document.body` (SqlEditor.tsx:82); selector mặc định CodeMirror `.cm-tooltip-autocomplete`/`li[role=option]` và việc phải gõ bằng `keyboard.type` (không `insertText`) đều **chưa xác minh trong app**.
- `frontend/e2e/fixtures.ts`: `t` 9, `callBackend` 20, `test` (console sạch) 48, `annotatedShot`, `switchMode` 79, `hideToasts` 87. Spec SQLite: `frontend/e2e/sql.spec.ts`. Mẫu gần nhất: `sprints/sprint-21/verify/mongo_shell_syntax/{scenario.md,verify.spec.mts}` (`prepareMongo()` dùng `docker exec mongosh`, BLOCKED nếu container chưa healthy). Build `bun run e2e:build` (frontend/package.json:14).
- test-env: `docker compose -f test-env/docker-compose.yml --env-file test-env/db/db.env --profile db up -d --wait <service>` (mssql profile riêng, compose:10-12); cổng host: mysql 10030, mariadb 10031, postgres 10032, mssql 10033, mongo 10034, redis 10035 (TLS 10036), mongo-rs 10037; user root/postgres/sa/root; mật khẩu chung `test-env/db/db.env` (spec dùng `E2E_DB_PASSWORD`); container `s3b-test-<service>`. Seed `demo`: `sh test-env/scripts/test-env.sh seed` (README.txt:20-21, 246-269; PG `customers, orders, ..., audit.order_status_history`; Mongo view `v_employees` seed/mongo.js:216; Redis db 1 `demo:*`; SQLite `test-env/generated/demo.sqlite`). Redis ≥ 7 cần cho `COMMAND DOCS` (image chưa kiểm).

## 6. Memory

grep `codemirror|editor|hint|autocomplete|redis|mongo|lang-|chunk|Compartment|schemaMetadata|SqlTabDetail|tableNames` ở `decisions.md`, `pitfalls.md`: không có dòng riêng cho hint/sprint-21. Gián tiếp: 2026-11-22 [sprint-19] expanded/selected ở `dbTreeStore`, Refresh ở menu chuột phải (decisions:62); 2026-11-17 [sprint-19] đổi profile của tab thì `CloseDbTab` + `detach` (decisions:59, RG-F12-03); 2026-11-21 [sprint-19] `close` treo tới khi câu xong với SQL Server/MongoDB/Redis `NoInterrupt` (pitfalls:66). Quyết định sprint-21 ở `plan.md` (Q10/Q12 dòng 111-113, 183; rủi ro #9, #12 dòng 556-557).

## 7. Điểm chưa rõ từ code

| # | Điều chưa rõ | Căn cứ | Các cách hiểu |
|---|---|---|---|
| C1 | Redis: `GetSchemaMetadata` với database ≠ db đăng nhập (L12) | conn_mng.go:457-473; dbTreeStore.ts:288 | (a) Go dùng kết nối chính cho Redis; (b) FE gửi database rỗng; (c) mở db phía Go |
| C2 | Tab dùng database vừa đóng ở cây: tự mở lại (L13) | dbTreeStore.ts:326-358 | (a) chấp nhận; (b) chỉ mở khi tab đổi db/lần đầu; (c) bỏ hint khi `closed` |
| C3 | Hint nạp trước cây sau Refresh (L14) | dbTreeStore.ts:202-253 | (a) chấp nhận; (b) chờ cây `ready` |
| C4 | MongoDB: cần `authorizedCollections`; tái dùng `schema_tree` hay viết mới (L7) | mongodb/schema.rs:49-96 | (a) tái dùng rồi map; (b) viết mới |
| C5 | SQL Server: tách CASE kiểu ra dùng chung hay lặp (L4) | sqlserver/schema.rs:174-189 | (a) tách const; (b) lặp |
| C6 | Gợi ý Mongo có gồm cursor method sau `find(...)`, hàm literal | shell.rs:52,617-686 | plan chỉ nêu db/collection method |
| C7 | Tên collection chứa `.` khi gợi ý `db.a.b.` | shell.rs:178-190,246 | (a) coi mọi đoạn là collection tới khi gặp method; (b) chỉ khớp collection đã biết |
| C8 | `rust/README.md` mục "thêm lệnh" cần cập nhật không | actor.rs:78 | chưa xác minh |
