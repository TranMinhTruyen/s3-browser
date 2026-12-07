# Plan SP-21/mysql_mssql_connect (R1: MySQL, MariaDB, SQL Server)

- Thứ tự: branch 2/9. Tách từ `origin/SP-21/release` **sau khi** PR `SP-21/known_issues_low` đã được người dùng merge (Q2).
- Hợp đồng dùng: `plan.md` §4.1 (lệnh Rust có sẵn, bảng `supported_by`), §4.2.1 (provider, database mặc định), §4.4 (key i18n nhóm R1-a).
- Câu trả lời liên quan: Q1 (làm đủ), Q2 (merge xong mới tách), Q5=A (read-only chỉ SQLite).

## Task native (rust-native)

### N2: Metadata và dòng bảng cho MySQL/MariaDB (R1)
- Mục tiêu: `listDatabases`, `schemaTree`, `tableInfo`, `tableRows` chạy được với driver `mysql` và `mariadb`.
- File:
  - `rust/src/drivers/mysql/schema.rs` (tạo)
  - `rust/src/drivers/mysql/mod.rs` (sửa: khai báo `mod schema`)
  - `rust/src/drivers/mysql/actor.rs` (sửa: dòng 317-332)
  - `rust/src/drivers/mod.rs` (sửa: `supported_by` dòng 88-96, doc của `Cmd::ListDatabases`)
- Bước thực hiện:
  1. `schema.rs` (mở đầu `//!` tiếng Việt, mẫu `postgres/schema.rs`): `pub(super) fn quote_ident(name: &str) -> String` bọc backtick, nhân đôi backtick bên trong.
  2. `list_databases(conn) -> DbResult<ListDatabasesResult>`: `SHOW DATABASES`, sắp theo tên (so sánh chuỗi), trả mọi database server cho phép thấy.
  3. `schema_tree(conn) -> DbResult<SchemaTreeResult>`: đúng **một** `SchemaNode` tên = `DATABASE()` của connection; 3 truy vấn gom, không truy vấn theo bảng: `information_schema.TABLES` (`TABLE_TYPE='BASE TABLE'` → `tables`, `'VIEW'`/`'SYSTEM VIEW'` → `views`), `information_schema.STATISTICS` (`DISTINCT INDEX_NAME, TABLE_NAME` → `indexes`), `information_schema.TRIGGERS` (`TRIGGER_NAME, EVENT_OBJECT_TABLE` → `triggers`); tất cả lọc `TABLE_SCHEMA = DATABASE()` (TRIGGERS: `TRIGGER_SCHEMA`), sắp theo tên. `DATABASE()` NULL → `SchemaNode` rỗng tên `""`.
  4. `table_info(conn, schema, table) -> DbResult<TableInfoResult>`: bảng/view không tồn tại → `tableNotFound`. `columns` từ `COLUMNS` (`cid = ORDINAL_POSITION-1`, `ty = COLUMN_TYPE`, `not_null = IS_NULLABLE='NO'`, `default_value = COLUMN_DEFAULT`, `pk` = vị trí trong `KEY_COLUMN_USAGE` của `CONSTRAINT_NAME='PRIMARY'`, 0 nếu không); `indexes` từ `STATISTICS` gom theo `INDEX_NAME` theo `SEQ_IN_INDEX` (`origin`: `PRIMARY`→`pk`, `NON_UNIQUE=0`→`u`, khác→`c`; `partial=false`); `constraints` từ `TABLE_CONSTRAINTS` (`PRIMARY KEY`, `UNIQUE`, `CHECK` kèm `CHECK_CONSTRAINTS.CHECK_CLAUSE` nối theo `CONSTRAINT_SCHEMA`+`CONSTRAINT_NAME`); `foreign_keys` từ `KEY_COLUMN_USAGE` (`REFERENCED_TABLE_NAME IS NOT NULL`, theo `ORDINAL_POSITION`) + `REFERENTIAL_CONSTRAINTS` (`UPDATE_RULE`, `DELETE_RULE`), `id` đánh số 0.. theo thứ tự tên constraint, `ref_table` = `schema.table` khi `REFERENCED_TABLE_SCHEMA <> schema`, không thì tên trần (như PG `postgres/schema.rs:233`); `ddl` = cột thứ 2 của `SHOW CREATE TABLE` (bảng) hoặc `SHOW CREATE VIEW` (view).
  5. `actor.rs` dòng 317-332: `ListDatabases`, `SchemaTree`, `TableInfo` gọi các hàm trên, lỗi qua cùng cách map lỗi của `execute` (`sqlError`/`cancelled`); `TableRows`: kiểm tồn tại như bước 4 (→ `tableNotFound`), rồi chạy `SELECT * FROM <quote(schema)>.<quote(table)>` qua **đúng đường `execute` + `hold`** mà actor dùng cho câu SELECT người dùng (cursor, trang, `cursorId`), trả `StatementResult` câu đầu (lỗi của câu thành lỗi request, như `sqlite/actor.rs:427-437`).
  6. `drivers/mod.rs` `supported_by`: `TableRows | SchemaTree | TableInfo` thêm `mysql::DRIVER | mysql::MARIADB`; `ListDatabases` thêm `mysql::DRIVER | mysql::MARIADB`. Cập nhật doc comment.
- Dùng lại: đường đọc dòng/cursor sẵn có của `mysql/actor.rs` và `mysql/value.rs`; `common::hold`, `rows_statement`; mẫu cấu trúc `postgres/schema.rs:38-260`.
- Hiệu năng: cây và `tableInfo` là truy vấn catalog gom (không N+1); `tableRows` dùng đường đọc dòng hiện có, không đổi đường nóng.
- Hành vi cũ phải giữ: `execute`/`fetch` MySQL/MariaDB như cũ (RG-N2-01); driver khác `supported_by` không đổi (RG-N2-02).
- Không được làm: không đổi `mysql/value.rs`, đường đọc dòng, TLS, `open`; không đổi driver khác.
- Phụ thuộc: không có.
- Tiêu chí xong: với Docker `mysql` và `mariadb` (`S3B_REQUIRE_DB=1`): `listDatabases` có database test; `schemaTree` trả bảng/view/index/trigger đã tạo; `tableInfo` của bảng có PK 2 cột + FK sang schema khác trả `pk` 1/2, `ref_table` dạng `db.table`; `tableRows` 25.000 dòng đọc đủ qua `fetch`.

### N3: Metadata và dòng bảng cho SQL Server (R1)
- Mục tiêu: 4 lệnh trên chạy với driver `sqlserver`.
- File:
  - `rust/src/drivers/sqlserver/schema.rs` (tạo)
  - `rust/src/drivers/sqlserver/mod.rs` (sửa: `mod schema`)
  - `rust/src/drivers/sqlserver/actor.rs` (sửa: dòng 432-448)
  - `rust/src/drivers/mod.rs` (sửa: `supported_by` thêm `sqlserver::DRIVER` cho 4 lệnh)
- Bước thực hiện:
  1. `quote_ident`: bọc `[` `]`, nhân đôi `]`.
  2. `list_databases`: `SELECT name FROM sys.databases WHERE HAS_DBACCESS(name) = 1 ORDER BY name`.
  3. `schema_tree`: một `SchemaNode` cho mỗi schema có ít nhất một bảng/view, cộng `dbo` (luôn có); bỏ `sys`, `INFORMATION_SCHEMA`; 4 truy vấn gom: `sys.tables`, `sys.views`, `sys.indexes` (bỏ `name IS NULL`, bỏ `is_hypothetical=1`, chỉ của bảng/view người dùng), `sys.triggers` (`parent_class=1`), nối `sys.schemas`; sắp theo tên.
  4. `table_info`: `columns` từ `sys.columns` + `TYPE_NAME`/độ dài (`ty` dạng `nvarchar(50)`, `decimal(10,2)`, `varbinary(max)`), `not_null = is_nullable=0`, default từ `sys.default_constraints.definition`, `pk` theo `sys.index_columns.key_ordinal` của index `is_primary_key=1`; `indexes` từ `sys.indexes`/`sys.index_columns` (`origin`: `is_primary_key`→`pk`, `is_unique`→`u`, khác→`c`; `partial = has_filter`); `constraints`: PRIMARY KEY, UNIQUE (`sys.key_constraints`), CHECK (`sys.check_constraints.definition`); `foreign_keys` từ `sys.foreign_keys` + `sys.foreign_key_columns` (theo `constraint_column_id`), `on_update/on_delete` từ `update_referential_action_desc`/`delete_referential_action_desc`, `ref_table` = `schema.table` khi khác schema; `ddl`: view → `OBJECT_DEFINITION(OBJECT_ID(...))`, bảng → `None`.
  5. `actor.rs`: 3 lệnh metadata như N2 bước 5; `TableRows` chạy `SELECT * FROM [s].[t]` qua đường `execute` + `hold` sẵn có (giữ nguyên logic "connection was reset" chỉ khi phiên bẩn: câu `SELECT` này không làm phiên bẩn).
- Dùng lại: đường đọc dòng `sqlserver/actor.rs`, `sqlserver/value.rs`; `common::hold`.
- Hiệu năng: như N2.
- Hành vi cũ phải giữ: `execute`/`fetch`/huỷ SQL Server như cũ, kể cả nối lại phiên sạch im lặng (RG-N3-01).
- Không được làm: không đổi logic `in_tx`/`cancel_safe`/`@@TRANCOUNT`, TLS, `open`.
- Phụ thuộc: N2 (cùng sửa `supported_by`).
- Tiêu chí xong: Docker `mssql`: `listDatabases` có `master` và database test; `schemaTree` có `dbo` + schema test; `tableInfo` bảng có FK nhiều cột trả đúng thứ tự cột; `tableRows` đọc đủ 25.000 dòng.

### N12: Gỡ cảnh báo deprecated của `ring::default_provider` (N-tls, P-01)
- Mục tiêu: `cargo clippy --all-targets -- -D warnings` (và `s3b-check verify --only rust`) xanh lại sau khi bump `rustls` 0.23.48 (c739dfb) đánh dấu `rustls::crypto::ring::default_provider` deprecated; giữ nguyên provider `ring` (quyết định `plan.md` §3 "P-01").
- File: `rust/src/drivers/tls.rs` (sửa: dòng 44-57).
- Bước thực hiện:
  1. `tls.rs` → `install_provider()` (dòng 46): thêm `#[allow(deprecated)]` ngay trên `pub fn install_provider()`, kèm một dòng comment tiếng Việt phía trên thuộc tính: rustls 0.23.48 deprecate `ring::default_provider` vì không có thuật toán hậu lượng tử; dự án chủ ý giữ `ring` (không kéo `aws-lc-rs` build C), rustls nội bộ cũng gọi hàm này dưới `#[allow(deprecated)]`. Thân hàm, chữ ký, doc comment `///` giữ nguyên.
  2. `tls.rs` → `provider()` (dòng 52): thêm `#[allow(deprecated)]` trên `fn provider()` với comment một dòng trỏ về lý do ở `install_provider`. Không gắn thuộc tính lên closure trong `get_or_init` (thuộc tính trên biểu thức chưa ổn định), không gắn ở cấp module/crate.
  3. Chạy `cargo clippy --target x86_64-pc-windows-msvc --lib -- -D warnings`: không còn cảnh báo `deprecated` ở `tls.rs`. Cảnh báo còn lại ở `rust/tests/mssql_provider.rs:105` là việc của rust-tester (mục Test, "Test cũ được phép sửa theo plan"), không sửa file test.
- Hành vi cũ phải giữ: provider mặc định của process vẫn là `ring`, cài một lần, gọi lặp không panic; `client_config` 6 mode như cũ (RG-N12-01).
- Không được làm: không đổi feature/phiên bản trong `rust/Cargo.toml`, `Cargo.lock`; không chuyển sang `aws_lc_rs` hay thêm crate `rustls-post-quantum`; không dùng `#![allow(deprecated)]` cấp file/crate; không đổi `-A deprecated` trong lệnh/tool; không sửa dòng khác của `tls.rs`.
- Tiêu chí xong: `cargo clippy --lib -- -D warnings` sạch với `tls.rs`; `grep -n "allow(deprecated)" rust/src/drivers/tls.rs` ra đúng 2 dòng, mỗi dòng có comment lý do ngay trên.

## Task backend (go-backend)

### B2: Lưu và kết nối profile MySQL, MariaDB, SQL Server (R1)
- Mục tiêu: `CreateDbProfile`/`UpdateDbProfileById`/`ConnectDb`/`ListDatabases`/`OpenDatabase`/`CloseDatabase` chạy với 3 provider mới theo cùng cách PostgreSQL.
- File:
  - `internal/modules/db/submodule_profile_mng.go` (sửa)
  - `internal/modules/db/submodule_conn_mng.go` (sửa)
  - `internal/modules/db/module.go` (sửa: comment `ConnectDb`, `ListDatabases`, `OpenDatabase` bỏ chữ "postgres")
  - `models/db/db_profile_input.go` (sửa: comment field "// mạng: postgres, mysql, mariadb, sqlserver", không đổi field)
- Bước thực hiện:
  1. Hằng: `providerMysql = "mysql"`, `providerMariadb = "mariadb"`, `providerSqlserver = "sqlserver"` (cạnh `providerPostgres`).
  2. `defaultDatabases = map[string]string{providerPostgres: "postgres", providerMysql: "information_schema", providerMariadb: "information_schema", providerSqlserver: "master"}` thay cho `defaultPgDatabase` (xoá hằng cũ khi không còn dùng).
  3. `validateConfig`: `case providerPostgres, providerMysql, providerMariadb, providerSqlserver:` dùng chung nhánh hiện có của postgres (host, username bắt buộc; port 1..65535; `sslMode` rỗng → `prefer`, ngoài 6 chế độ → lỗi); trả cùng tập field.
  4. `profileParams`: nhánh mạng cho 4 provider trên: `Driver: profile.Provider`, database rỗng → `defaultDatabases[provider]`, TLS và giải mã secret như cũ.
  5. Thêm `func multiDatabase(driver string) bool { return driver != providerSqlite }` (doc: provider có nhiều database trên server). Thay 7 phép so `== providerPostgres`/`!= providerPostgres` ở `connect` (231), `dbName` (352), `tabConnOf` (385), `dbConnOf` (441), `listDatabases` (526), `openDatabase` (551), `closeDatabase` (623) bằng `multiDatabase(...)` với cùng chiều logic.
  6. `open` (174): giữ nguyên (đã bọc DBE016 cho mọi driver khác sqlite).
- Dùng lại: nhánh postgres hiện có; `sslModes`, `defaultSslMode`.
- Hiệu năng: không chạm đường nóng.
- Hành vi cũ phải giữ: profile postgres lưu/kết nối/database mặc định `postgres` như cũ (RG-B2-01); SQLite không có database, `dbConnOf` trả main (RG-B2-02); lỗi kết nối → DBE016 (RG-B2-03).
- Không được làm: không thêm field `DbProfileConfig`; không mở Mongo/Redis (branch sau); không đổi `closeAll`/`tabConnOf` ngoài phép so provider.
- Phụ thuộc: không có (N2/N3 cần cho chạy thật, không cần cho build).
- Tiêu chí xong: test Go tạm: `validateConfig("mysql", {Host, Username, Port 3306})` → config sạch, `sslMode prefer`; thiếu username → lỗi; `profileParams` mysql database rỗng → `information_schema`, sqlserver → `master`; `dbName`/`dbConnOf` với main mysql trả theo tên database.
- Cần sinh lại bindings: không (không đổi chữ ký/model) | sqlc: không

## Task frontend (react-frontend)

### F3: Profile MySQL, MariaDB, SQL Server trong modal và store (R1)
- Mục tiêu: người dùng tạo/sửa profile 3 loại DB mới với cổng mặc định đúng.
- File:
  - `frontend/src/pages/sql/stores/dbProfileStore.ts` (sửa)
  - `frontend/src/pages/sql/modals/dbProfile/dbProfileSchema.ts` (sửa)
  - `frontend/src/pages/sql/modals/dbProfile/DbProfileModal.tsx` (sửa)
  - `frontend/src/locales/<7>/pages/sql/sqlNavbar.json`, `frontend/src/locales/<7>/pages/sql/modals/dbProfileModal.json` (sửa)
- Bước thực hiện:
  1. `dbProfileStore.ts`: `export type Provider = 'sqlite' | 'postgres' | 'mysql' | 'mariadb' | 'sqlserver'`; `PROVIDER_LABEL_KEY: Record<Provider, 'sqlite' | 'postgresql' | 'mysql' | 'mariadb' | 'sqlserver'>` (provider mới ánh xạ trùng tên); thêm `export const DEFAULT_DATABASE: Record<Provider, string>` = `{ sqlite: '', postgres: 'postgres', mysql: 'information_schema', mariadb: 'information_schema', sqlserver: 'master' }` (khớp `plan.md` §4.2.1); `loginDatabase = (profile) => profile.config.database || DEFAULT_DATABASE[profile.provider]`; thêm `export const isMultiDatabase = (provider: Provider) => provider !== 'sqlite'`.
  2. `dbProfileSchema.ts`: thêm hằng `export const PROVIDERS = ['postgres', 'mysql', 'mariadb', 'sqlserver', 'sqlite'] as const satisfies readonly Provider[]` (thứ tự hiển thị), `provider: z.enum(PROVIDERS)`; `DEFAULT_PORTS: Record<Exclude<Provider,'sqlite'>, number> = { postgres: 5432, mysql: 3306, mariadb: 3306, sqlserver: 1433 }`; `toFormValues`: `port: config.port || DEFAULT_PORTS[...]` theo provider; `toDbProfileInput`: nhánh `values.provider === 'sqlite'` giữ nguyên, mọi provider khác đi nhánh mạng hiện có. Bỏ hằng `DEFAULT_PG_PORT`.
  3. `DbProfileModal.tsx`: `providerOptions` (dòng 72-76) dựng từ `PROVIDERS` theo đúng thứ tự, nhãn `form.dbType.<PROVIDER_LABEL_KEY>`; nhánh form dòng 162 đổi thành `provider === 'sqlite' ? <form SQLite> : <form mạng>`; khi đổi provider: nếu `port` đang rỗng hoặc bằng `DEFAULT_PORTS` của provider cũ thì đặt `DEFAULT_PORTS` của provider mới, không thì giữ cổng người dùng gõ. Mô tả ô Database dùng `t('form.description.database', { database: DEFAULT_DATABASE[provider] })`. Khoá ô loại DB khi đang kết nối giữ như cũ (dòng 131).
  4. i18n 7 ngôn ngữ (bản en theo `plan.md` §4.4 nhóm R1-a): thêm `dbType.mysql/mariadb/sqlserver` (`sqlNavbar.json`), `form.dbType.mysql/mariadb/sqlserver` (`dbProfileModal.json`); đổi `form.description.database` thành câu có `{{database}}`. 6 ngôn ngữ còn lại dịch theo `frontend.md` mục i18n (tên sản phẩm giữ nguyên).
- Dùng lại: form mạng, `SSL_MODES`, `CA_FILE_MODES`, nút chọn CA `onClickChooseCaFile` (DbProfileModal.tsx:101-104, 219-238).
- Hiệu năng: không chạm đường nóng.
- Hành vi cũ phải giữ: profile PG/SQLite tạo/sửa/lưu y như cũ, mặc định form là PostgreSQL 5432 (RG-F3-01); giữ mật khẩu khi để trống (RG-F3-02).
- Không được làm: không thêm field form mới; không đổi layout modal (footer, `Paper withBorder`); không thêm MongoDB/Redis (branch 3).
- Phụ thuộc: không có.
- UI 3 cỡ: Select loại DB dùng wrapper input sẵn có, nhãn ngắn; kiểm small/medium/large không tràn ngang (modal `size` không đổi).
- Tiêu chí xong: tạo profile MySQL: chọn MySQL → port 3306; gõ port 13306 rồi đổi sang MariaDB → giữ 13306; mô tả database hiện "information_schema" cho MySQL, "master" cho SQL Server; lưu gửi `provider: 'mysql'`.

### F4: Cây, tab SQL và định dạng cho MySQL/MariaDB/SQL Server (R1, phần dialect của R7)
- Mục tiêu: cây hiện mọi database kiểu Navicat (MySQL/MariaDB không có tầng schema, SQL Server có schema); tab SQL có combobox database, dialect editor và formatter đúng loại DB.
- File:
  - `frontend/src/pages/sql/utils/dbObjectSource.ts` (sửa)
  - `frontend/src/pages/sql/stores/dbTreeStore.ts` (sửa)
  - `frontend/src/pages/sql/components/SqlTabDetail.tsx` (sửa)
  - `frontend/src/pages/sql/components/sqlEditor/SqlEditor.tsx` (sửa)
  - `frontend/src/pages/sql/utils/sqlFormat.ts` (sửa)
- Bước thực hiện:
  1. `dbObjectSource.ts`: export `FLAT_PROVIDERS: ReadonlySet<Provider> = new Set(['mysql', 'mariadb'])` (provider không có tầng schema). `buildTreeNodes(profileId, database, schemas, flat = false)`: `flat === true` và `database !== null` → node database có `children` = các node nhóm của `schemas[0]` (giữ `value` của nhóm/lá theo path `[database, schemas[0].name, group, item]` như hiện tại; không có node schema). Đổi chữ ký `buildDatabaseNodes(profileId, databases, dbs, provider: Provider)`; bên trong truyền `FLAT_PROVIDERS.has(provider)` xuống `buildTreeNodes`. Cache `readyNodes` giữ khoá theo entry (provider của profile không đổi khi đang kết nối).
  2. `dbTreeStore.ts`: `DbTree` thêm `provider: Provider` (đặt ở `loadingTree` từ profile); `rebuild` gọi `buildDatabaseNodes(profileId, tree.databases, tree.dbs, tree.provider)`; nhánh `provider === 'sqlite'` của `loadTree` giữ nguyên, mọi provider khác đi nhánh "nhiều database" hiện có (comment đổi "PostgreSQL" thành "DB nhiều database").
  3. `SqlTabDetail.tsx`: `PROVIDER_DIALECT: Record<Provider, SqlDialect> = { sqlite: 'sqlite', postgres: 'postgresql', mysql: 'mysql', mariadb: 'mariadb', sqlserver: 'mssql' }`; `loginDb` dùng `isMultiDatabase(profile.provider) ? loginDatabase(profile) : null` (thay so sánh `=== 'postgres'`).
  4. `SqlEditor.tsx`: `SqlDialect = 'postgresql' | 'sqlite' | 'mysql' | 'mariadb' | 'mssql' | null`; `DIALECTS` thêm `mysql: MySQL`, `mariadb: MariaSQL`, `mssql: MSSQL` (import từ `@codemirror/lang-sql`).
  5. `sqlFormat.ts` `dbTypeToDialect`: thêm ánh xạ `mysql`→ ngôn ngữ MySQL, `mariadb`→ MariaDB, `mssql`→ Transact-SQL của thư viện format đang dùng (dùng đúng tên ngôn ngữ mà kiểu tham số của thư viện đó khai báo); kiểu trả về mở rộng tương ứng.
- Dùng lại: luồng PG `loadTree`/`openDatabase`/`closeDatabase`, `buildDatabaseNodes`, `readyNodes`.
- Hiệu năng: không thêm lần dựng node; cache `readyNodes` giữ nguyên.
- Hành vi cũ phải giữ: cây SQLite (schema `main` cấp trên) và PG (database → schema → nhóm) y như cũ (RG-F4-01); tab SQLite không có combobox database (RG-F4-02); format SQL PG/SQLite/StandardSQL như cũ (RG-F4-03).
- Không được làm: không đổi `DbTreeRow.tsx`, `DbProfiles.tsx`; không thêm gợi ý cột (branch `sql_editor_hints`).
- Phụ thuộc: F3.
- UI 3 cỡ: không thêm phần tử mới; hàng cây dùng `DbTreeRow` sẵn có.
- Tiêu chí xong: Connect profile MySQL → cây liệt kê mọi database, database đăng nhập mở sẵn, mở database thấy nhóm Tables/Views/Indexes/Triggers ngay dưới database; SQL Server → database → schema → nhóm; tab SQL chọn database khác chạy trên database đó; Ctrl+Q format theo MySQL/T-SQL.

## Test

### Case mới
| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|
| N2 | rust-tester | `rust/tests/mysql_schema.rs` (tạo, Docker `mysql` + `mariadb`, `S3B_REQUIRE_DB=1`); unit `rust/tests/unit/drivers/mysql/schema.rs` cho `quote_ident` | `listDatabases`; `schemaTree` (bảng, view, index, trigger); `tableInfo` PK 2 cột, UNIQUE, CHECK, FK nhiều cột + FK sang database khác, `ddl`; bảng không tồn tại → `tableNotFound`; `tableRows` 25.000 dòng; tên có backtick |
| N3 | rust-tester | `rust/tests/mssql_schema.rs` (tạo, Docker `mssql`); unit `quote_ident` | như N2 cho SQL Server; schema khác `dbo`; tên có `]`; view có `ddl`, bảng `ddl` null |
| B2 | go-tester | `submodule_profile_mng_regression_test.go`, `submodule_conn_mng_regression_test.go` (tạm) | `validateConfig` 3 provider; `profileParams` database mặc định; `multiDatabase`; `listDatabases`/`openDatabase` không trả DBE001 cho mysql |
| F3 | react-tester | `test/pages/sql/stores/dbProfileStore.test.ts`, `test/pages/sql/modals/dbProfile/dbProfileSchema.test.ts`, `DbProfileModal.test.tsx` | `loginDatabase` 5 provider; đổi provider giữ/đặt cổng; mô tả database theo provider; `toDbProfileInput` mysql |
| F4 | react-tester | `test/pages/sql/utils/dbObjectSource.test.ts`, `stores/dbTreeStore.test.ts`, `components/SqlTabDetail.test.tsx`, `sqlEditor/SqlEditor.test.tsx`, `utils/sqlFormat.test.ts` | `buildTreeNodes` flat; cây mysql/sqlserver; `PROVIDER_DIALECT`; dialect `mssql` cấu hình `MSSQL`; format mysql |

### Test hồi quy
| Mã | Tester | Đối tượng (qua nơi gọi) | Chuẩn bị | Thao tác (hành vi cũ) | Mong đợi cũ |
|---|---|---|---|---|---|
| RG-N2-01 | rust-tester | `dispatch` `execute`/`fetch` MySQL | Docker mysql, bảng 25.000 dòng | `execute "SELECT *"` + `fetch` | như test sẵn có `rust/tests/mysql*.rs` (pass nguyên trạng) |
| RG-N2-02 | rust-tester | `drivers::request` → `supported_by` | connection redis/mongodb | `schemaTree` | vẫn `invalidRequest` "method not supported by driver" (đổi ở branch 3) |
| RG-N3-01 | rust-tester | `dispatch` `execute` SQL Server | Docker mssql | các test sẵn có `rust/tests/mssql*.rs` | pass nguyên trạng |
| RG-N12-01 | rust-tester | `tls::install_provider` qua `s3b_init` (`ffi.rs:27`), `sqlserver::open`; `provider()` qua `client_config` | không cần Docker cho `ffi_tls.rs`, `tests/unit/drivers/tls.rs`; Docker mssql cho `mssql_provider.rs` | test sẵn có: `install_provider_twice_does_not_panic`, `init_installs_the_default_crypto_provider`, `init_and_install_provider_can_be_repeated`, `concurrent_init_is_safe`, test `client_config` 6 mode, `mssql_provider.rs` (investigation.md bổ sung #2 mục 6) | pass nguyên trạng; provider mặc định sau `open` có `kx_groups` bằng của `ring` |
| RG-B2-01 | go-tester | `prepare`/`profileParams` qua `connect` | profile postgres database rỗng | `connect` | `open` nhận `database: "postgres"`, `main.dbs["postgres"]` |
| RG-B2-02 | go-tester | `dbConnOf` qua `schemaTree` | main sqlite | `schemaTree(profileId, "")` | dùng `main.connId` |
| RG-B2-03 | go-tester | `open` → `failCall` | native trả `openFailed` cho mysql | `connect` | DBE016 với `database/host/port` |
| RG-F3-01 | react-tester | `DbProfileModal` tạo mới | — | mở modal tạo | loại DB mặc định PostgreSQL, cổng 5432 |
| RG-F3-02 | react-tester | `DbProfileModal` sửa PG | profile PG `hasSecret` | lưu với mật khẩu trống | `secret: ''` gửi đi, mô tả "keepPassword" hiện |
| RG-F4-01 | react-tester | `dbTreeStore.loadTree` → `DbProfiles` | mock IPC SQLite/PG như test hiện có | Connect, mở rộng | node và giá trị node như cũ |
| RG-F4-02 | react-tester | `SqlTabDetail` | profile sqlite | render | không có combobox database |
| RG-F4-03 | react-tester | `formatEditorSql` | dialect `postgresql`/`sqlite`/null | Ctrl+Q | kết quả như test sẵn có |

- Test cũ phải pass nguyên trạng: `rust/tests/mysql*.rs`, `rust/tests/mssql*.rs`, `rust/tests/postgres_schema.rs`, `rust/tests/sqlite_schema.rs`, `rust/tests/dispatch_open.rs`; FE: `test/pages/sql/navbar/DbProfileItem.test.tsx`, `DbProfiles*.test.tsx`, `DbTreeRow.test.tsx`, `test/pages/sql/hooks/useSqlRunner.test.tsx`, `hooks/useTableRows.test.tsx`, `components/tableStructure/TableStructureDetail*.test.tsx`, `stores/sqlTabStore*.test.ts`.
- Test cũ được phép sửa theo plan:
  - `rust/tests/unit/drivers/mysql/actor.rs`, `rust/tests/unit/drivers/sqlserver/actor.rs`: case assert `unsupported` cho `SchemaTree/TableInfo/TableRows/ListDatabases` → đổi theo R1.
  - `rust/tests/unit/dispatch.rs`: case assert `supported_by` của mysql/mariadb/sqlserver → đổi theo R1.
  - `rust/tests/unit/drivers/mysql/actor.rs:336-341` (`broken_and_unsupported_errors_have_stable_codes`), `rust/tests/unit/drivers/sqlserver/actor.rs:135`: bỏ phần gọi `unsupported()` (N2/N3 đã xoá hàm vì 4 lệnh nay được hỗ trợ); phần `broken()` của MySQL giữ nguyên assert.
  - `rust/tests/mssql_provider.rs:105` (N12, P-01): chỉ thêm `#[allow(deprecated)]` kèm comment một dòng trên câu `let ring = rustls::crypto::ring::default_provider();` (thuộc tính đặt trên câu `let`, không đặt cấp file); không đổi assert so `kx_groups`. Lý do: clippy chạy `--all-targets` (`rust.md` mục Lệnh) nên test cũng phải sạch.
  - `frontend/src/test/pages/sql/modals/dbProfile/*.test.ts(x)`: case assert chữ `form.description.database` cũ ("Leave empty to use postgres.") → chữ mới có `{{database}}`.

## Checklist verifier
- [ ] coverage include: `dbProfileStore.ts`, `dbProfileSchema.ts`, `DbProfileModal.tsx`, `dbObjectSource.ts`, `dbTreeStore.ts`, `SqlTabDetail.tsx`, `SqlEditor.tsx`, `sqlFormat.ts` (đường dẫn đầy đủ dưới `frontend/src/pages/sql/`).
- [ ] Docker: `sh test-env/scripts/test-env.sh up`; `S3B_REQUIRE_DB=1 cargo test` (chạy tuần tự như memory 2026-11-22) — 0 skip cho mysql, mariadb, mssql.
- [ ] Đo `elapsedMs` (so sánh, Docker): `test-env/db-bench.ps1 -Dbs mysql,mariadb,sqlserver -Rows 10000`, ghi kết quả; số đo DB local là mục người dùng đo tay (gộp đợt đo đã hoãn ở sprint-20) với lệnh `test-env/db-bench.ps1 -NoDocker -Dbs mysql,mariadb,sqlserver -Rows 10000`.
- [ ] Key i18n mới đủ 7 ngôn ngữ, đúng placeholder `{{database}}`.
- [ ] Binding không đổi.
- [ ] N12: `s3b-check verify --only rust` không còn lỗi clippy `deprecated` (cả `--all-targets`); `rust/Cargo.toml`, `rust/Cargo.lock` không đổi trong branch; RG-N12-01 (`ffi_tls.rs`, `tests/unit/drivers/tls.rs` không Docker; `mssql_provider.rs` Docker) pass.
- [ ] `go build`, `go vet`, golangci-lint pass; không còn `*_test.go` tạm.

## Checklist review
- [ ] bất biến: Go không chạy SQL/không xử lý dòng; Rust catalog query gom, không truy vấn theo bảng; tên định danh luôn qua `quote_ident`; không log secret.
- [ ] N12: `#[allow(deprecated)]` chỉ ở cấp hàm `install_provider`/`provider` và câu `let` trong `mssql_provider.rs`, mỗi chỗ có comment lý do; không có `allow` cấp file/crate; provider vẫn `ring`.
- [ ] hành vi cũ phải đọc lại: RG-N2-01, RG-N3-01, RG-N12-01, RG-B2-01..03, RG-F3-01..02, RG-F4-01..03.
- [ ] rủi ro: thay 7 phép so provider (race #46/#58 không đổi thứ tự lock); SQL Server phiên bẩn khi chạy `TableRows`.
- [ ] không được đổi: `submodule_query_mng.go`, `common.rs`, `DbTreeRow.tsx`, `DbProfiles.tsx`, `sqlTabStore.ts`.

## Tiêu chí xong của branch
- [ ] Tạo profile MySQL, MariaDB, SQL Server (Docker test-env), Connect → cây mọi database, database đăng nhập mở, database khác xám, double click mở, menu Đóng database chạy.
- [ ] Double click bảng → tab TableStructure: Data (Fetch all, Refresh, Loaded rows), Column/Index/Constraint/FK/Source đúng.
- [ ] Tab SQL chạy câu trên database đã chọn; editor tô màu theo MySQL/MariaDB/T-SQL; Ctrl+Q format đúng dialect.
