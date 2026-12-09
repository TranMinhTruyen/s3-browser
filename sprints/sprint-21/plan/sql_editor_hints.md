# Plan SP-21/sql_editor_hints (R7)

- Thứ tự: branch 7/9. Tách từ `origin/SP-21/release` sau khi PR `SP-21/mongo_shell_syntax` đã merge (Q2). Dùng schema MySQL/SQL Server (branch 2), cây MongoDB/Redis (branch 3), cú pháp mongosh (branch 6).
- Hợp đồng dùng: `plan.md` §4.1.3 (`schemaMetadata`, dùng chung với branch `erd_view`), §4.2.4 (`GetSchemaMetadata`). Không có message code/key i18n mới.
- Câu trả lời liên quan: Q10=B (gợi ý theo mongosh), Q12=A (`@codemirror/lang-javascript` cho MongoDB, Redis chữ thường không tô màu; thay Q11).

## Task native (rust-native)

### N9: Lệnh `schemaMetadata`: hợp đồng, SQLite, PostgreSQL (R7, dùng lại ở R6)
- Mục tiêu: một lần gọi trả schema, bảng/view, cột (tên, kiểu, NOT NULL, PK) và FK (nhiều cột) của cả database hoặc một schema.
- File: `rust/src/protocol/mod.rs`, `rust/src/dispatch.rs`, `rust/src/drivers/mod.rs` (sửa); `rust/src/drivers/sqlite/{actor,schema}.rs`, `rust/src/drivers/postgres/{actor,schema}.rs` (sửa)
- Bước thực hiện:
  1. `protocol/mod.rs`: `SchemaMetadataParams { conn_id, schema: Option<String> }`; `SchemaMetadataResult { schemas: Vec<MetaSchema>, commands: Option<Vec<CommandDoc>> }`, `MetaSchema { name, tables: Vec<MetaTable> }`, `MetaTable { name, view: bool, columns: Vec<MetaColumn>, foreign_keys: Vec<MetaForeignKey> }`, `MetaColumn { name, ty /*json "type"*/, not_null, pk: i64 }`, `MetaForeignKey { name, columns, ref_schema, ref_table, ref_columns }`, `CommandDoc { name, syntax, summary, group }` — JSON camelCase đúng `plan.md` §4.1.3.
  2. (theo `plan.md` §4.1.5, kiến trúc sau N13) `drivers/mod.rs`: `Cmd::SchemaMetadata(Job<SchemaMetadataParams, SchemaMetadataResult>)`, thêm vào `request()`/`reject_cancelled()`/`supported_by` (`→ m.schema_metadata`). `drivers/actor.rs`: `Methods.schema_metadata: bool`, method trait `schema_metadata(&mut self, p: &SchemaMetadataParams, cancel) -> impl Future<Output = DbResult<SchemaMetadataResult>> + Send` mặc định `Err(unsupported())`, nhánh `run` theo mẫu metadata. `schema_metadata: true` trong `METHODS` của cả 7 driver (sqlite, postgres ở task này; mysql/mariadb, sqlserver, mongodb, redis đặt `true` cùng lúc ghi đè ở N10, N11 — trước đó cổng chặn với "method not supported by driver"). `dispatch.rs` `route`: `"schemaMetadata"` → `ask(id, conn_id, p, Cmd::SchemaMetadata)`.
  3. Thứ tự trong kết quả: schema theo tên, bảng/view theo tên, cột theo vị trí khai báo, FK theo tên; `schemas` chỉ gồm schema có ít nhất một bảng/view; `schema` chỉ định mà không tồn tại → `schemas: []` (không lỗi). `commands` = `null` với mọi driver trừ Redis.
  4. SQLite (`schema.rs` hàm `schema_metadata`): chỉ schema `main` (`schema` khác `main` → rỗng). 2 truy vấn: cột `SELECT m.name, m.type, p.name, p.type, p."notnull", p.pk FROM sqlite_schema m JOIN pragma_table_info(m.name) p WHERE m.type IN ('table','view') AND m.name NOT LIKE 'sqlite_%' ORDER BY m.name, p.cid`; FK `SELECT m.name, f.id, f.seq, f."table", f."from", f."to" FROM sqlite_schema m JOIN pragma_foreign_key_list(m.name) f WHERE m.type = 'table' ORDER BY m.name, f.id, f.seq` — gom theo `id`, `name` = `fk_<bảng>_<id>`, `refSchema` = `main`; `to` NULL (FK trỏ PK ngầm) → lấy cột PK của bảng đích từ kết quả truy vấn cột.
  5. PostgreSQL (`schema.rs` `schema_metadata`): 3 truy vấn catalog (không theo bảng): cột của `relkind IN ('r','p','v','m','f')` kèm `format_type(atttypid, atttypmod)`, `attnotnull`, vị trí trong PK (`pg_index.indisprimary`, `array_position(indkey, attnum)`); FK `pg_constraint contype='f'` với `unnest(conkey, confkey) WITH ORDINALITY`; schema loại `pg_catalog`, `information_schema`, `pg_toast%`, `pg_temp_%`. Lọc `schema` bằng tham số `$1::text IS NULL OR nspname = $1`. View và materialized view → `view: true`.
- Dùng lại: truy vấn catalog của `sqlite::schema::table_info`, `postgres::schema::{schema_tree, table_info}` (cùng điều kiện loại schema hệ thống).
- Hiệu năng: 1.000 bảng × 50 cột = 50.000 dòng catalog trong ≤ 3 truy vấn; không N+1. Đo bằng test Docker PG: 1.000 bảng × 50 cột, ghi `elapsed` vào log (mục tiêu < 2 s, chỉ ghi nhận).
- Hành vi cũ phải giữ: `schemaTree`, `tableInfo` SQLite/PG không đổi (RG-N9-01).
- Không được làm: không đổi `schemaTree`/`tableInfo`; không cache ở Rust.
- Phụ thuộc: không có.
- Tiêu chí xong: SQLite file có `users(id PK)`, `orders(id PK, user_id FK→users)`, view `v` → `schemas[0].tables` = `orders`, `users`, `v(view:true)`; FK `orders.user_id → main.users.id`; PG 2 schema, FK sang schema khác có `refSchema` đúng; FK 2 cột giữ thứ tự cặp cột.

### N10: `schemaMetadata` cho MySQL/MariaDB và SQL Server (R7)
- Mục tiêu: như N9 cho `mysql`, `mariadb`, `sqlserver`.
- File: `rust/src/drivers/mysql/{actor,schema}.rs`, `rust/src/drivers/sqlserver/{actor,schema}.rs` (sửa; `schema.rs` có từ branch 2)
- Bước thực hiện:
  1. MySQL/MariaDB: `schema` null → `DATABASE()`; 2 truy vấn `information_schema`: cột (`COLUMNS` join `TABLES` lấy `TABLE_TYPE = 'VIEW'`; kiểu = `COLUMN_TYPE`; `IS_NULLABLE = 'NO'`; vị trí PK từ `KEY_COLUMN_USAGE` với `CONSTRAINT_NAME = 'PRIMARY'`, `ORDINAL_POSITION`); FK từ `KEY_COLUMN_USAGE` có `REFERENCED_TABLE_NAME IS NOT NULL` theo `CONSTRAINT_NAME, ORDINAL_POSITION` (`refSchema` = `REFERENCED_TABLE_SCHEMA`). Kết quả một `MetaSchema` tên = database.
  2. SQL Server: schema loại `sys`, `INFORMATION_SCHEMA`, `guest` và schema của role cố định (`schema_id >= 16384`); 2 truy vấn: cột từ `sys.objects (type IN ('U','V'))` + `sys.columns` + `sys.types`, kiểu format giống `table_info` của branch 2 (dùng chung hàm), PK qua `sys.indexes is_primary_key` + `sys.index_columns.key_ordinal`; FK `sys.foreign_keys` + `sys.foreign_key_columns` theo `constraint_column_id`. Lọc `schema` bằng tham số `@P1 IS NULL OR s.name = @P1`.
- Dùng lại: quote/kiểu cột của `mysql/schema.rs`, `sqlserver/schema.rs` (branch 2).
- Hiệu năng: như N9.
- Hành vi cũ phải giữ: `schemaTree`, `tableInfo` MySQL/SQL Server như branch 2 (RG-N10-01).
- Không được làm: không đổi `schema_tree`/`table_info` đang có.
- Phụ thuộc: N9.
- Tiêu chí xong: Docker mysql, mariadb, mssql: kịch bản N9 (FK nhiều cột, FK tự tham chiếu, view).

### N11: `schemaMetadata` cho MongoDB và Redis (R7)
- Mục tiêu: MongoDB trả collection/view; Redis trả danh sách lệnh của server.
- File: `rust/src/drivers/mongodb/actor.rs` (sửa), `rust/src/drivers/redis/actor.rs` (sửa), `rust/src/drivers/redis/docs.rs` (tạo: dựng cú pháp từ `COMMAND DOCS`; thuần)
- Bước thực hiện:
  1. MongoDB: `listCollections` (`nameOnly: true`, `authorizedCollections: true`) trên database của connection; bỏ `system.*`; `type == "view"` → `view: true`; `columns`, `foreignKeys` rỗng; một `MetaSchema` tên = database. `schema` bị bỏ qua.
  2. Redis: chạy `COMMAND DOCS` (không tham số). Lỗi (server < 7, lệnh bị chặn) → `Ok({ schemas: [], commands: None })`. Thành công: mỗi lệnh → `CommandDoc { name: TÊN_HOA, syntax, summary, group }`; mỗi `subcommands` → mục riêng tên `CHA CON` (ví dụ `CONFIG GET`). Bỏ lệnh có cờ `doc_flags` chứa `deprecated` hoặc `syscmd`. Sắp theo `name`.
  3. `docs.rs` `render_syntax(name, arguments) -> String`: mỗi đối số: có `token` → viết token trước; `type` `oneof` → `a | b` trong ngoặc; `block` → nối các đối số con; `pure-token` → chỉ token; còn lại → `name`; cờ `optional` → bọc `[...]`; cờ `multiple` → thêm ` [<phần đó> ...]`; `multiple_token` → lặp cả token. Ví dụ `SET key value [NX | XX] [GET] [EX seconds | PX milliseconds | EXAT unix-time-seconds | PXAT unix-time-milliseconds | KEEPTTL]`.
- Dùng lại: `redis/value.rs` để đọc reply RESP2/RESP3 (map hoặc mảng cặp).
- Hiệu năng: `COMMAND DOCS` ~ vài trăm lệnh, một lần mỗi profile (FE cache).
- Hành vi cũ phải giữ: `execute` Redis/MongoDB như cũ (RG-N11-01).
- Không được làm: không SCAN key; không gọi `COMMAND DOCS` ở lệnh khác.
- Phụ thuộc: N9.
- Tiêu chí xong: Docker redis: `commands` có `GET` (syntax `GET key`), `CONFIG GET`; unit `render_syntax` cho `SET`, `ZADD`, đối số lồng; Redis giả trả lỗi → `commands: null`; Docker mongo: collection + view, không có `system.views`.

## Task backend (go-backend)

### B6: Handler `GetSchemaMetadata` (R7)
- Mục tiêu: chuyển tiếp `schemaMetadata` trên connection cây của database, timeout metadata.
- File: `models/db/schema_output.go` (sửa: output + `MarshalJSON` theo mẫu `query_output_json.go`), `models/db/query_input.go` (sửa: thêm `SchemaMetadataInput`), `models/alias.go` (sửa), `internal/modules/db/submodule_conn_mng.go` (sửa: `schemaMetadata`), `internal/modules/db/module.go` (sửa), `internal/handlers/db_handler.go` (sửa)
- Bước thực hiện:
  1. Model đúng `plan.md` §4.2.4: `SchemaMetadataInput{ProfileId, Database, Schema}`; `SchemaMetadataOutput{Schemas []MetaSchema; Commands []RedisCommandDoc}` + `MetaSchema`, `MetaTable`, `MetaColumn`, `MetaForeignKey`, `RedisCommandDoc`; `SchemaMetadataOutput` chuyển nguyên JSON của Rust theo mẫu `WithRaw` của `ExecuteSqlOutput` (models/db/query_output.go:45-56) và `MarshalJSON` tương ứng trong `models/db/query_output_json.go` (cùng cách: có `raw` thì ghi nguyên `raw`, không thì marshal các field).
  2. `schemaMetadata(ctx, input)`: theo đúng khung `schemaTree` (submodule_conn_mng.go:467-488): `dbConnOf(ProfileId, Database)` → `dbConnFail` khi lỗi; `withCallContext(..., metaTimeout)`; `callNativeRaw(ctx, m.native, "schemaMetadata", schemaMetadataParams{ConnId, Schema *string /*nil khi rỗng*/})`; lỗi → `logCallFailure("read schema metadata failed", "profileId", ...)` + `failCall(ctx, output, err, metaTimeout, map[string]any{"name": db})`.
  3. `module.go`/`db_handler.go`: `GetSchemaMetadata(ctx context.Context, input models.SchemaMetadataInput) models.Output[models.SchemaMetadataOutput]` có doc comment.
- Dùng lại: `dbConnOf`, `dbConnFail`, `withCallContext`, `callNativeRaw`, `failCall`, `metaTimeout`.
- Hiệu năng: không giải mã JSON ở Go (tới ~3 MB với 50.000 cột).
- Hành vi cũ phải giữ: `GetSchemaTree`, `GetTableInfo` như cũ (RG-B6-01).
- Không được làm: không đổi `dbConnOf`; không cache ở Go.
- Phụ thuộc: N9 (chạy thật).
- Tiêu chí xong: test Go tạm với native giả: Body JSON bằng đúng bytes native; chưa kết nối → DBE014; database chưa mở → DBE017; quá hạn → DBE015.
- Cần sinh lại bindings: có | sqlc: không

## Task frontend (react-frontend)

### F11: Cache hint theo profile + database (R7)
- Mục tiêu: nạp metadata một lần cho mỗi profile + database, nạp lại khi Refresh cây/đóng database/ngắt kết nối/chạy câu đổi schema; lỗi không toast.
- File:
  - `frontend/src/pages/sql/stores/sqlHintStore.ts` (tạo)
  - `frontend/src/pages/sql/utils/dbObjectSource.ts` (sửa: `loadSchemaMetadata`; bỏ `listTableNames`)
  - `frontend/src/pages/sql/utils/hintMetadata.ts` (tạo: `hintKey`, `isSchemaChange`, `toSqlHints`)
  - `frontend/src/pages/sql/stores/dbTreeStore.ts` (sửa)
- Bước thực hiện:
  1. `dbObjectSource.ts`: `loadSchemaMetadata(profileId: string, database: string | null, schema: string | null, signal: AbortSignal, showMessage: boolean): Promise<SchemaMetadataOutput | null>` gọi `GetSchemaMetadata` với `{ profileId, ...withDatabase(database), ...(schema === null ? {} : { schema }) }`. Xoá `listTableNames`.
  2. `hintMetadata.ts`:
     - `hintKey(profileId, provider, database)`: `redis` → `` `${profileId}|` `` (danh sách lệnh không theo db); khác → `` `${profileId}|${database ?? ''}` ``.
     - `isSchemaChange(provider, sql)`: bỏ chú thích đầu câu (`--…`, `/*…*/`); SQL: bắt đầu bằng `create|alter|drop|rename` (không phân biệt hoa thường) hoặc chứa `sp_rename` (SQL Server); `mongodb`: `{"create"|"drop"|"renameCollection"|"dropDatabase"` ở khoá đầu, hoặc `db.createCollection(`, `db.dropDatabase(`, `db.<…>.drop(`; `redis` → `false`.
     - `toSqlHints(meta, provider): { namespace: SQLNamespace; defaultSchema: string | undefined }`: namespace lồng `schema → bảng → cột`; bảng `{ self: { label, type: view ? 'type' : 'class' }, children: cột }`; cột `{ label: name, type: 'property', detail: type }`. `defaultSchema`: `sqlite` → `main`, `postgres` → `public`, `sqlserver` → `dbo`, `mysql`/`mariadb` → tên schema đầu tiên, khác → `undefined`. Kết quả nhớ theo object `meta` bằng `WeakMap` (dựng một lần cho mỗi lần nạp).
  3. `sqlHintStore.ts` (`createAppStore`, `SCOPE = 'sqlHint'`): state `hints: Partial<Record<string, { status: 'loading' | 'ready' | 'error'; meta: SchemaMetadataOutput | null }>>` (đầu: `{}`); `loads: Map<string, AbortController>` ngoài store. Action:
     - `ensureHints(profileId, provider, database)`: đã có entry (mọi status) → return. Đặt `loading` → `loadSchemaMetadata(..., schema null, signal, false)` → `signal.aborted` → return (không set) → `null` → `error`, có dữ liệu → `ready`.
     - `invalidateHints(profileId, database?)`: abort + xoá entry của profile (có `database` → chỉ key đó).
     - `reset()`.
  4. `dbTreeStore.ts`: bỏ `tableNames` khỏi `DbTree`, `DbDatabase` và mọi chỗ gán; `refreshProfile` → `useSqlHintStore.getState().invalidateHints(profileId)` trước khi tải; `closeDatabase` thành công → `invalidateHints(profileId, database)`; `dropProfile` → `invalidateHints(profileId)`.
- Dùng lại: `callIPC` (`showMessage: false`), `withDatabase`, mẫu `loads` + `AbortController` của `dbTreeStore`.
- Hiệu năng: một lần gọi mỗi profile+database; `toSqlHints` dựng 50.000 `Completion` một lần (WeakMap), không dựng lại khi re-render.
- Hành vi cũ phải giữ: cây, `openDatabase`, `closeDatabase`, `refreshProfile` như cũ (RG-F11-01).
- Không được làm: không gọi `GetTableInfo` để lấy cột; không toast khi nạp lỗi.
- Phụ thuộc: B6 (bindings).
- Tiêu chí xong: test: `ensureHints` hai lần → một IPC; IPC trả null → `error`, không toast, gọi lại `ensureHints` không gọi IPC; `refreshProfile` → entry bị xoá; abort giữa chừng không set state.

### F12: Gợi ý trong editor theo loại DB (R7)
- Mục tiêu: SQL gợi ý schema/bảng/view/cột kèm kiểu theo dialect; MongoDB gợi ý collection sau `db.` và method sau `db.<collection>.`; Redis gợi ý tên lệnh + cú pháp.
- File:
  - `frontend/src/pages/sql/components/sqlEditor/SqlEditor.tsx` (sửa)
  - `frontend/src/pages/sql/components/SqlTabDetail.tsx` (sửa)
  - `frontend/src/pages/sql/utils/editorCompletions.ts` (tạo: `mongoCompletionSource`, `redisCompletionSource`)
  - `frontend/src/pages/sql/utils/redisCommands.ts` (tạo: danh sách cố định)
  - `frontend/package.json`, `frontend/bun.lock` (sửa — theo Q12 = A: `@codemirror/lang-javascript`)
- Bước thực hiện:
  1. `SqlEditor.tsx`: `export type EditorMode = 'sql' | 'mongodb' | 'redis'`; props thêm `mode?: EditorMode` (mặc định `'sql'`), `defaultSchema?: string`, `completionSource?: CompletionSource` (dùng cho `mongodb`/`redis`). `getLanguage(mode, dialect, schema, defaultSchema, completionSource)`: `sql` → `sql({ dialect, schema, defaultSchema })` (như cũ + `defaultSchema`); `redis` → `EditorState.languageData.of(() => [{ autocomplete: completionSource }])` (chữ thường); `mongodb` → bước 4. Effect reconfigure so cả 5 giá trị (thay cho 2 hiện tại).
  2. `redisCommands.ts`: `export type RedisCommand = { name: string; syntax: string; summary: string; group: string }`; `REDIS_COMMANDS` cố định, sắp theo tên, gồm đúng các lệnh: DEL, EXISTS, EXPIRE, EXPIREAT, KEYS, PERSIST, PEXPIRE, PTTL, RENAME, SCAN, TTL, TYPE, UNLINK, COPY; APPEND, DECR, DECRBY, GET, GETDEL, GETEX, GETRANGE, INCR, INCRBY, INCRBYFLOAT, MGET, MSET, MSETNX, SET, SETEX, SETNX, SETRANGE, STRLEN; HDEL, HEXISTS, HGET, HGETALL, HINCRBY, HKEYS, HLEN, HMGET, HSET, HSETNX, HVALS, HSCAN; LINDEX, LINSERT, LLEN, LMOVE, LPOP, LPUSH, LRANGE, LREM, LSET, LTRIM, RPOP, RPUSH; SADD, SCARD, SDIFF, SINTER, SISMEMBER, SMEMBERS, SMOVE, SPOP, SRANDMEMBER, SREM, SSCAN, SUNION; ZADD, ZCARD, ZCOUNT, ZINCRBY, ZRANGE, ZRANK, ZREM, ZREVRANK, ZSCORE, ZSCAN; XADD, XDEL, XLEN, XRANGE, XREVRANGE; DBSIZE, ECHO, FLUSHDB, INFO, PING, TIME, PUBLISH, CONFIG GET, CLIENT LIST, MEMORY USAGE. `syntax` và `summary` chép nguyên văn mục Syntax / dòng mô tả đầu của trang `https://redis.io/docs/latest/commands/<tên-lệnh>/` (tiếng Anh, không qua i18n — cùng dạng chữ server trả về ở N11); `group` theo nhóm của trang đó.
  3. `editorCompletions.ts`:
     - `mongoCompletionSource(collections: string[]): CompletionSource`: lấy `matchBefore(/db\.[\w$.]*$/)`; phần sau `db.` không có `.` → gợi ý collection (`type: 'class'`) + method của db (`getCollection`, `runCommand`, `getCollectionNames`, `createCollection`, `dropDatabase`; `type: 'function'`), `from` = ngay sau `db.`; phần trước dấu `.` cuối trùng một collection đã biết (hoặc là `getCollection("…")`) → gợi ý 14 method collection của bảng dịch branch 6 (`type: 'method'`, `detail` = danh sách tham số, ví dụ `(filter, projection)`), `from` = sau dấu `.` cuối; ngoài hai trường hợp đó → `null`.
     - `redisCompletionSource(commands: RedisCommand[]): CompletionSource`: chỉ khi con trỏ ở token đầu của dòng (`matchBefore(/^\s*[A-Za-z][A-Za-z ]*$/)` trên dòng hiện tại, tối đa 2 từ) → `label` = tên lệnh, `detail` = `syntax`, `info` = `summary`, `section` = `group`; không gợi ý key.
  4. `mongodb` (Q12=A): thêm dependency `@codemirror/lang-javascript` bằng `bun add` trong `frontend/` (bản 6 mới nhất tương thích `@codemirror/state`/`view` đang cài; sau khi cài `bun.lock` chỉ có một bản `@codemirror/state` và một bản `@codemirror/view`); import `javascript`, `javascriptLanguage` chỉ trong `SqlEditor.tsx` (nằm trong chunk lazy của `SqlWorkspace`); `getLanguage('mongodb')` → `[javascript(), javascriptLanguage.data.of({ autocomplete: completionSource })]` (tô màu JS cho cả câu mongosh lẫn JSON runCommand; không bật `jsx`/`typescript`). Redis giữ bước 1: không tô màu, không thêm thư viện.
  5. `SqlTabDetail.tsx`: `mode` theo provider (`mongodb` → `mongodb`, `redis` → `redis`, khác → `sql`). Bỏ `toNamespace` và selector `tableNames`. Selector `dbStatus`: `sqlite`/`redis` → `tree?.status`; provider nhiều database khác → `tree?.dbs[effectiveDb]?.status ?? (tree?.status === 'ready' ? 'closed' : undefined)`. Effect (deps: `isConnected`, `selectedProfileId`, `provider`, `effectiveDb`, `dbStatus`, `hintStatus`): không kết nối → không làm gì; `dbStatus === 'closed'` → `openDatabase(profileId, effectiveDb)`; `dbStatus === 'ready'` và chưa có entry → `ensureHints(profileId, provider, effectiveDb)`. Selector entry `hints[hintKey(...)]` → `meta` khi `ready`. `sql` → `{ namespace, defaultSchema } = toSqlHints(meta, provider)` (`meta` null → `schema` undefined, chỉ keyword như cũ); `mongodb` → `useMemo(mongoCompletionSource(tên collection của meta))`; `redis` → `useMemo(redisCompletionSource(meta?.commands ?? REDIS_COMMANDS))`.
  6. Sau mỗi lần chạy xong (đổi `runId` và `running` về `false`): câu nào trong `statements` không lỗi và `isSchemaChange(provider, statement.sql)` → `invalidateHints(profileId, effectiveDb)` (một lần cho cả lượt chạy); effect ở bước 5 nạp lại.
- Dùng lại: `Compartment` reconfigure sẵn có (SqlEditor.tsx:106-112); `@codemirror/lang-sql` `SQLConfig.defaultSchema`; `Completion.detail` (investigation bổ sung #1 mục 7); `useDbTreeStore.openDatabase`.
- Hiệu năng: namespace dựng một lần mỗi lần nạp (identity ổn định → không reconfigure khi gõ); completion source chỉ lọc mảng sẵn có; nạp metadata bất đồng bộ, editor dùng được ngay với keyword. Kiểm: database 1.000 bảng × 50 cột (SQLite file tạo bằng script test), gõ liên tục không thấy khựng; ghi thời gian dựng namespace bằng `performance.now()` trong test (mục tiêu < 100 ms, chỉ ghi nhận).
- Hành vi cũ phải giữ: Ctrl+Q/F/E, Tab chấp nhận gợi ý, popup gắn `document.body`, thả file không chèn nội dung, đo lại khi đổi cỡ (RG-F12-01); tab chưa gắn connection dùng `StandardSQL` chỉ keyword (RG-F12-02); đổi profile của tab `detach` runner trước `setTabProfile` (RG-F12-03).
- Không được làm: không tạo lại `EditorView` khi đổi ngôn ngữ; không gợi ý key Redis; không đổi `FindReplacePanel`, `sqlFormat.ts`.
- Phụ thuộc: F11.
- UI 3 cỡ: popup gợi ý dùng theme CodeMirror sẵn có (`sqlEditorTheme`, đơn vị rem); không thêm phần tử kích thước cố định.
- Tiêu chí xong: PG: gõ `public.` → bảng; `select * from orders o where o.` → cột của `orders` kèm kiểu; SQL Server gõ `dbo.`; MongoDB gõ `db.` → collection, `db.users.` → 14 method của bảng dịch (`find`, `findOne`, `insertOne`, `deleteMany`…); Redis gõ `HS` → `HSET` kèm cú pháp; chạy `CREATE TABLE t2 (...)` → gõ `t2` có gợi ý; ngắt mạng khi nạp → chỉ keyword, không toast.

## Test

### Case mới
| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|
| N9 | rust-tester | `rust/tests/unit/drivers/sqlite/schema.rs`, `rust/tests/sqlite_metadata.rs`, `rust/tests/postgres_metadata.rs` (Docker) | bảng/view/cột/PK nhiều cột/FK nhiều cột/FK tự tham chiếu/FK khác schema/`to` NULL (SQLite); `schema` lọc; schema không tồn tại → rỗng; schema không có bảng bị bỏ; 1.000×50 ghi thời gian |
| N10 | rust-tester | `rust/tests/mysql_metadata.rs`, `rust/tests/mssql_metadata.rs` (Docker) | như N9 cho 3 driver; MySQL `schema` null = database hiện tại |
| N11 | rust-tester | `rust/tests/unit/drivers/redis/docs.rs`, `rust/tests/redis_metadata.rs`, `rust/tests/mongo_metadata.rs` (Docker) | `render_syntax` (token, oneof, block, optional, multiple, multiple_token, pure-token); subcommand; lỗi `COMMAND DOCS` → `null`; Mongo collection/view/bỏ `system.*` |
| B6 | go-tester | `submodule_conn_mng_regression_test.go` (tạm) | raw passthrough; DBE014/DBE017/DBE015; `Schema` rỗng → `null` gửi Rust |
| F11 | react-tester | `test/pages/sql/stores/sqlHintStore.test.ts`, `utils/hintMetadata.test.ts`, `stores/dbTreeStore.test.ts` | `hintKey` redis; `isSchemaChange` (chú thích, hoa thường, sp_rename, 2 cú pháp Mongo, redis false); `toSqlHints` defaultSchema từng provider, detail kiểu, view type, WeakMap trả cùng object; store ensure/invalidate/abort |
| F12 | react-tester | `sqlEditor/SqlEditor.test.tsx`, `utils/editorCompletions.test.ts`, `components/SqlTabDetail.test.tsx` | reconfigure khi đổi mode/defaultSchema/source, không tạo view mới; completion Mongo 3 trường hợp; Redis token đầu/2 từ/không gợi ý giữa dòng; SqlTabDetail mở database `closed`, gọi `ensureHints` khi `ready`, invalidate sau DDL, không gọi khi chưa kết nối |

### Test hồi quy
| Mã | Tester | Đối tượng (qua nơi gọi) | Chuẩn bị | Thao tác (hành vi cũ) | Mong đợi cũ |
|---|---|---|---|---|---|
| RG-N9-01 | rust-tester | `schemaTree`, `tableInfo` SQLite/PG qua `dispatch::ask` | file SQLite mẫu; Docker PG | gọi | kết quả như trước (test sẵn có `sqlite_schema.rs`, `postgres_schema.rs`) |
| RG-N10-01 | rust-tester | `schemaTree`, `tableInfo` MySQL/SQL Server | Docker | gọi | như test của branch 2 |
| RG-N11-01 | rust-tester | `execute` Redis `GET k`, Mongo `{"ping":1}` | Docker | chạy | kết quả như cũ |
| RG-B6-01 | go-tester | `schemaTree`, `tableInfo` | native giả | gọi | output như cũ |
| RG-F11-01 | react-tester | `dbTreeStore` `openDatabase`/`closeDatabase`/`refreshProfile` | IPC mock như test hiện có | thao tác | node cây, `dbs` đúng như cũ (không còn `tableNames`) |
| RG-F12-01 | react-tester | `SqlEditor` | render | Ctrl+Q/F/E, Tab khi popup mở, thả file | handler gọi đúng; không chèn nội dung file |
| RG-F12-02 | react-tester | `SqlTabDetail` tab không profile | — | render | `dialect` null, `schema` undefined, không gọi `GetSchemaMetadata` |
| RG-F12-03 | react-tester | `SqlTabDetail` đổi profile | runner đang chạy | chọn profile khác | `detach` trước `setTabProfile` |

- Test cũ phải pass nguyên trạng: `test/pages/sql/components/FindReplacePanel.test.tsx`, `utils/sqlFormat.test.ts`, `hooks/useSqlRunner.test.tsx`, `rust/tests/sqlite_schema.rs`, `rust/tests/postgres_schema.rs`.
- Test cũ được phép sửa theo plan: `test/pages/sql/stores/dbTreeStore.test.ts`, `utils/dbObjectSource.test.ts`: assert `tableNames`/`listTableNames` → bỏ (R7: hint lấy từ `schemaMetadata`); `components/SqlTabDetail*.test.tsx`: mock `tableNames` của cây làm `schema` → mock `sqlHintStore` (R7); `sqlEditor/SqlEditor.test.tsx`: thêm prop mới, không đổi assert cũ.

## Checklist verifier
- [ ] coverage include: `SqlEditor.tsx`, `SqlTabDetail.tsx`, `editorCompletions.ts`, `redisCommands.ts`, `hintMetadata.ts`, `sqlHintStore.ts`, `dbObjectSource.ts`, `dbTreeStore.ts`.
- [ ] Docker `S3B_REQUIRE_DB=1 cargo test` metadata 7 driver, 0 skip.
- [ ] bindings: `GetSchemaMetadata`, model `SchemaMetadataOutput` + 5 kiểu con; `tsc --noEmit`.
- [ ] `knip` không báo export thừa (`listTableNames` đã xoá cả test).
- [ ] bundle: `@codemirror/lang-javascript` (Q12 = A) nằm trong chunk lazy của `SqlWorkspace`, không vào bundle chính (`vite build` xem tên chunk).

## Checklist review
- [ ] bất biến: `signal.aborted` sau mọi `await` trong `sqlHintStore`; lỗi nạp hint không toast; namespace identity ổn định; không N+1 ở Rust; Go không giải mã JSON metadata.
- [ ] hành vi cũ phải đọc lại: RG-N9-01, RG-N10-01, RG-N11-01, RG-B6-01, RG-F11-01, RG-F12-01..03.
- [ ] rủi ro: `openDatabase` từ SqlTabDetail khi cây chưa mở (trả false, không lặp vô hạn: effect chỉ chạy lại khi `dbStatus` đổi); 50.000 cột làm popup chậm (lang-sql lọc theo ngữ cảnh bảng).
- [ ] không được đổi: `schemaTree`/`tableInfo` Rust, `FindReplacePanel.tsx`, `sqlFormat.ts`, `command.rs` (Mongo).

## Tiêu chí xong của branch
- [ ] 5 DB SQL: dialect đúng; gợi ý schema, bảng/view, cột kèm kiểu; alias `t.` gợi ý cột.
- [ ] MongoDB: `db.` → collection; `db.<c>.` → method. Redis: tên lệnh + cú pháp (server hoặc danh sách cố định), không gợi ý key.
- [ ] Refresh cây / câu DDL → gợi ý cập nhật; lỗi nạp không toast lặp, keyword vẫn còn.
