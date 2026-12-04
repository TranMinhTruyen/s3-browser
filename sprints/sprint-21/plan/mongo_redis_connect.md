# Plan SP-21/mongo_redis_connect (R1: MongoDB, Redis)

- Thứ tự: branch 3/9. Tách từ `origin/SP-21/release` sau khi PR `SP-21/mysql_mssql_connect` đã merge (Q2). Dùng `FLAT_PROVIDERS`, `DEFAULT_DATABASE`, `PROVIDERS`, `DEFAULT_PORTS`, `multiDatabase`, `defaultDatabases` của branch 2.
- Hợp đồng dùng: `plan.md` §4.1 (bảng `supported_by`, `listDatabases` Redis), §4.2.1 (provider, database mặc định), §4.4 (key i18n nhóm R1-b).
- Câu trả lời liên quan: Q9=A (khung JSON cao theo nội dung ≤ ~15 dòng, cuộn trong khung, virtualize chiều cao động), Q5=A.

## Task native (rust-native)

### N4: Database/collection MongoDB, db số Redis (R1)
- Mục tiêu: `listDatabases`, `schemaTree`, `tableRows` cho `mongodb`; `listDatabases` cho `redis`.
- File:
  - `rust/src/drivers/mongodb/schema.rs` (tạo), `rust/src/drivers/mongodb/mod.rs` (sửa: `mod schema`), `rust/src/drivers/mongodb/actor.rs` (sửa: dòng 297-312)
  - `rust/src/drivers/redis/actor.rs` (sửa: dòng 237-252; hàm đọc `databases` đặt trong file này)
  - `rust/src/drivers/mod.rs` (sửa: `supported_by` theo `plan.md` §4.1)
- Bước thực hiện:
  1. MongoDB `list_databases`: chạy `{"listDatabases": 1, "nameOnly": true, "authorizedDatabases": true}` trên database `admin`, lấy `databases[].name`, sắp theo tên.
  2. MongoDB `schema_tree`: chạy `{"listCollections": 1, "nameOnly": true}` trên database của connection (`Session.db`), đọc hết cursor (batch theo `getMore`); `type == "view"` → `views`, còn lại (`collection`, `timeseries`) → `tables`; bỏ tên bắt đầu bằng `system.`; trả đúng một `SchemaNode { name: <database của connection>, tables, views, indexes: [], triggers: [] }`, sắp theo tên.
  3. MongoDB `TableRows`: `schema` = tên database (bằng `Session.db`; khác thì chạy trên database `schema`), `table` = collection. Kiểm tồn tại bằng `listCollections` lọc `{"name": table}` → không có → `tableNotFound`. Chạy lệnh `{"find": table}` qua **đúng đường `execute` Kind::Find + `hold`** hiện có (một cột `document` kiểu `json`, Extended JSON gọn như Q25/Q33), trả `StatementResult` câu đầu.
  4. MongoDB `TableInfo`: giữ không hỗ trợ (FE không gọi cho MongoDB).
  5. Redis `ListDatabases`: chạy `CONFIG GET databases`; đọc số `n` > 0 → trả `["0", "1", …, "<n-1>"]`; lệnh lỗi (bị chặn trên server quản lý, ACL), không có giá trị hoặc không phải số dương → trả `"0".."15"` (16 db), không báo lỗi.
  6. Redis `SchemaTree`, `TableInfo`, `TableRows`: giữ không hỗ trợ.
  7. `drivers/mod.rs` `supported_by`: `TableRows | SchemaTree` thêm `mongodb::DRIVER`; `ListDatabases` thêm `mongodb::DRIVER`, `redis::DRIVER`; doc comment theo bảng `plan.md` §4.1.
- Dùng lại: `mongodb/actor.rs` đường `run_raw_command`/`run_raw_cursor_command`, `mongodb/ejson.rs`, `mongodb/command.rs` (dựng lệnh `find`); `redis/value.rs`; `common::hold`.
- Hiệu năng: `tableRows` dùng đường đọc dòng hiện có (không đổi đường nóng); `listCollections` một lệnh cho cả database.
- Hành vi cũ phải giữ: `execute`/`fetch` MongoDB (lệnh JSON runCommand) và Redis như cũ (RG-N4-01, RG-N4-02).
- Không được làm: không đổi `command.rs` (cú pháp mongosh ở branch `mongo_shell_syntax`), `ejson.rs`, `value.rs`, TLS, `open`; không thêm `mongodb+srv`.
- Phụ thuộc: không có.
- Tiêu chí xong: Docker `mongo`: `listDatabases` có database test; `schemaTree` có collection và view đã tạo, không có `system.*`; `tableRows` collection 25.000 document đọc đủ qua `fetch`, mỗi dòng một chuỗi JSON; Docker `redis`: `listDatabases` trả 16 phần tử `"0".."15"` (cấu hình mặc định).

## Task backend (go-backend)

### B3: Lưu và kết nối profile MongoDB, Redis (R1)
- Mục tiêu: lưu/kết nối/cây cho `mongodb`, `redis` như các provider mạng khác.
- File:
  - `internal/modules/db/submodule_profile_mng.go` (sửa)
  - `internal/modules/db/submodule_conn_mng.go` (sửa: chỉ `profileParams` nếu nhánh mạng đang liệt kê provider)
  - `models/db/db_profile_input.go` (sửa: comment field `Database` ghi "Redis: số db", `Username` ghi "tuỳ chọn với MongoDB/Redis")
- Bước thực hiện:
  1. Hằng `providerMongodb = "mongodb"`, `providerRedis = "redis"`; `defaultDatabases` thêm `providerMongodb: "admin"`, `providerRedis: "0"`.
  2. `validateConfig`: `case providerMongodb, providerRedis:` host bắt buộc, port 1..65535, `sslMode` như nhánh mạng, **username không bắt buộc**; Redis: `Database` khác rỗng phải là số nguyên 0..65535 (`strconv.Atoi`), sai → `errInvalidConfig` "database must be a number between 0 and 65535". Trả cùng tập field như nhánh mạng.
  3. `profileParams`: 2 provider mới đi nhánh mạng (Driver = provider, database rỗng → `defaultDatabases`, username rỗng giữ rỗng).
  4. `multiDatabase` không đổi (đã trả true cho mọi provider khác sqlite).
- Dùng lại: nhánh mạng của branch 2.
- Hiệu năng: không chạm đường nóng.
- Hành vi cũ phải giữ: 5 provider đã có lưu/kết nối như cũ (RG-B3-01).
- Không được làm: không thêm field `DbProfileConfig`, không thêm `authSource` (Rust cố định `admin`).
- Phụ thuộc: không có.
- Tiêu chí xong: test Go tạm: `validateConfig("redis", {Host, Port 6379, Database "3"})` ok, `"abc"` lỗi; `validateConfig("mongodb", {Host, Port})` ok khi không có username; `profileParams` redis database rỗng → `"0"`.
- Cần sinh lại bindings: không | sqlc: không

## Task frontend (react-frontend)

### F5: Profile MongoDB, Redis trong modal và store (R1)
- Mục tiêu: tạo/sửa profile MongoDB, Redis.
- File:
  - `frontend/src/pages/sql/stores/dbProfileStore.ts` (sửa)
  - `frontend/src/pages/sql/modals/dbProfile/dbProfileSchema.ts` (sửa)
  - `frontend/src/pages/sql/modals/dbProfile/DbProfileModal.tsx` (sửa)
  - `frontend/src/locales/<7>/pages/sql/sqlNavbar.json`, `.../modals/dbProfileModal.json` (sửa)
- Bước thực hiện:
  1. `Provider` thêm `'mongodb' | 'redis'`; `PROVIDER_LABEL_KEY` thêm `mongodb: 'mongodb'`, `redis: 'redis'`; `DEFAULT_DATABASE` thêm `mongodb: 'admin'`, `redis: '0'`.
  2. `dbProfileSchema.ts`: `PROVIDERS` = `['postgres', 'mysql', 'mariadb', 'sqlserver', 'sqlite', 'mongodb', 'redis']`; `DEFAULT_PORTS` thêm `mongodb: 27017`, `redis: 6379`; `superRefine`: username bắt buộc chỉ khi provider thuộc `postgres|mysql|mariadb|sqlserver`; provider `redis` và `database` khác rỗng mà không phải số nguyên 0..65535 → lỗi `V000003:0,65535` ở `database`.
  3. `DbProfileModal.tsx`: nhãn ô username là `form.label.usernameOptional` khi provider `mongodb|redis`, còn lại `form.label.username`; mô tả ô database: `mongodb` → `form.description.databaseMongo`, `redis` → `form.description.databaseRedis`, còn lại `form.description.database` với `{{database}}`.
  4. i18n 7 ngôn ngữ theo `plan.md` §4.4 nhóm R1-b.
- Dùng lại: form mạng, logic đổi cổng của branch 2.
- Hiệu năng: không chạm đường nóng.
- Hành vi cũ phải giữ: RG-F3-01, RG-F3-02 (branch 2) vẫn đúng (RG-F5-01).
- Không được làm: không thêm ô `authSource`, không đổi layout modal.
- Phụ thuộc: không có.
- UI 3 cỡ: chỉ đổi chữ nhãn/mô tả; mô tả dài cho xuống dòng (không `TruncatedText`).
- Tiêu chí xong: chọn Redis → cổng 6379, nhãn "Username (optional)", database "x" báo lỗi phạm vi; chọn MongoDB → cổng 27017, lưu không cần username.

### F6: Cây MongoDB/Redis, tab Data chỉ có Data cho collection (R1)
- Mục tiêu: MongoDB: database → Collections/Views (không tầng schema); Redis: db0..dbN là node lá; collection mở tab TableStructure chỉ có Data.
- File:
  - `frontend/src/pages/sql/utils/dbObjectSource.ts` (sửa)
  - `frontend/src/pages/sql/stores/dbTreeStore.ts` (sửa)
  - `frontend/src/pages/sql/navbar/DbTreeRow.tsx` (sửa)
  - `frontend/src/pages/sql/components/tableStructure/TableStructureDetail.tsx` (sửa)
  - `frontend/src/pages/sql/components/SqlTabDetail.tsx` (sửa)
  - `frontend/src/locales/<7>/pages/sql/sqlNavbar.json` (sửa: `tree.collections`)
- Bước thực hiện:
  1. `dbObjectSource.ts`: `GroupKind` thêm `'collections'`; `FLAT_PROVIDERS` thêm `'mongodb'`; `schemaNode` nhận danh sách nhóm theo provider: `mongodb` → `[['collections','table', schema.tables], ['views','view', schema.views]]`, provider khác giữ 4 nhóm cũ (collection dùng `kind: 'table'` để double click mở tab như bảng). `NodeMeta` thêm `label?: string` và `leaf?: true`. `buildDatabaseNodes` với provider `redis`: mọi database thành node `{ kind: 'database', state: 'ready', leaf: true, name, label: databaseLabel('redis', name) }` không có `children`. Export `databaseLabel(provider: Provider, name: string): string` (`redis` → `` `db${name}` ``, khác → `name`).
  2. `dbTreeStore.ts` `loadTree`: provider `redis` → sau `listDatabases` gán `databases = names` (không gộp `loginDb`), `status: 'ready'`, `rebuild`, **không** gọi `openDatabase(loginDb)` và không nạp lại database `ready`. `openDatabase`: `tree.provider === 'redis'` → trả `true` ngay, không gọi IPC.
  3. `DbTreeRow.tsx`: chữ hiển thị = `meta.kind === 'group' ? t(`tree.${meta.name}`) : (meta.label ?? meta.name)`; `data-profile-key`/`data-database` chỉ đặt khi `isDatabase && !meta.leaf` (menu mở/đóng database không hiện cho db Redis).
  4. `TableStructureDetail.tsx`: provider `mongodb` → chỉ render tab và panel `data` (không render `GRID_TABS`, `source`; không bao giờ gọi `loadTableInfo`).
  5. `SqlTabDetail.tsx`: `PROVIDER_DIALECT` thêm `mongodb: null`, `redis: null` (StandardSQL tới branch `sql_editor_hints`); `databaseOptions` dùng `name: databaseLabel(provider, value)`; `onFormat` (Ctrl+Q) không làm gì khi provider `mongodb|redis` (formatter SQL làm hỏng lệnh JSON/Redis).
  6. i18n `tree.collections` 7 ngôn ngữ.
- Dùng lại: luồng nhiều database của branch 2; `KIND_ICON`.
- Hiệu năng: không thêm lần dựng node.
- Hành vi cũ phải giữ: cây SQLite/PG/MySQL/SQL Server như branch 2 (RG-F6-01); TableStructure bảng SQL đủ 6 tab (RG-F6-02); Ctrl+Q của tab SQL như cũ (RG-F6-03).
- Không được làm: không thêm icon/kind mới; không đổi `DbProfiles.tsx` (menu tự ẩn nhờ không có `data-*`).
- Phụ thuộc: F5.
- UI 3 cỡ: hàng cây dùng `DbTreeRow`/`TruncatedText` sẵn có; không đổi kích thước.
- Tiêu chí xong: Connect MongoDB → mọi database, database đăng nhập mở; mở database → "Collections", "Views"; double click collection → tab chỉ có "Data". Connect Redis → "db0".."db15" không mở/đóng được; combobox database tab SQL hiện "db0".."db15", chọn "db3" chạy lệnh trên db 3.

### F7: Danh sách JSON MongoDB ở kết quả tab SQL và tab Data (R1, Q9)
- Mục tiêu: kết quả dạng dòng của MongoDB hiện mỗi document một khung JSON thụt lề, cao theo nội dung tới ~15 dòng rồi cuộn trong khung, list virtualize chiều cao động.
- File:
  - `frontend/src/components/display/jsonList/JsonDocumentList.tsx` (tạo)
  - `frontend/src/components/display/jsonList/JsonDocumentList.module.css` (tạo)
  - `frontend/src/pages/sql/components/sqlResult/SqlResultPanel.tsx` (sửa)
  - `frontend/src/pages/sql/components/SqlTabDetail.tsx` (sửa: truyền `provider` cho `SqlResultPanel`)
  - `frontend/src/pages/sql/components/tableStructure/TableDataView.tsx` (sửa)
- Bước thực hiện:
  1. `JsonDocumentList.tsx` (`export default memo(...)`): props `{ rows: (string | null)[][]; nullText: string; hasMore?: boolean; loading?: boolean; onEndReached?: () => void }` (branch này chỉ đọc; branch `table_data_commit` thêm `edit`). `useVirtualizer` với `estimateSize: () => Math.round(ESTIMATED_ROW_PX * scale)` (`ESTIMATED_ROW_PX = 120`), `measureElement`, `overscan: 4`, `getItemKey` = index, `useRemeasureOnScale`. Mỗi hàng (component `JsonRow` memo): gutter số thứ tự (index + 1, `Text size="xs" c="dimmed"`, độ rộng `3rem`) + `FieldInput type="json"` `readOnly`, `autosize`, `minRows={1}`, `maxRows={15}`, `value` = JSON thụt lề 2 khoảng trắng (`JSON.stringify(JSON.parse(raw), null, 2)`, parse lỗi → chuỗi gốc; ô `null` → `nullText`), format trong `useMemo` của hàng (chỉ hàng đang mount mới format). Gọi `onEndReached` khi item cuối đang hiện có index ≥ `rows.length - 20` và `hasMore && !loading`.
  2. CSS module: hàng `padding: 0.25rem 0.5rem`, gap `0.5rem`, viền dưới `1px solid var(--mantine-color-default-border)`; khung cuộn `height: 100%; overflow: auto`. Font mono của `JsonInput` giữ mặc định Mantine.
  3. `SqlResultPanel.tsx`: thêm prop `provider: Provider | null`; trong `ResultGrid` (dòng 26-100) khi `provider === 'mongodb'` render `JsonDocumentList` (cùng `rows`, `hasMore`, `loading`, `onEndReached`) thay `DataGrid`, ẩn nút Fit columns; Loaded rows, Fetch all, elapsed giữ nguyên.
  4. `TableDataView.tsx`: lấy `provider` của profile (`useDbProfileStore`, selector hẹp); `mongodb` → render `JsonDocumentList` thay `DataGrid`, ẩn các nút Add row, Delete, Commit, Rollback, Fit columns và chữ Changed rows (chỉ còn Refresh, Loaded rows, Fetch all).
- Dùng lại: `FieldInput` type `json` (`frontend/src/components/inputs/FieldInput.tsx:88`), mẫu virtualize chiều cao động `SqlMessageList.tsx:35,48`, `useUiScale`, `useRemeasureOnScale`.
- Hiệu năng: trang 10.000 document: chỉ mount hàng đang hiện + overscan 4; format JSON khi mount; không giữ bản format của hàng đã unmount.
- Hành vi cũ phải giữ: kết quả của provider khác vẫn là `DataGrid` với Fit columns (RG-F7-01); tab Data bảng SQL đủ nút như cũ (RG-F7-02).
- Không được làm: không đổi `DataGrid.tsx`, `FieldInput.tsx`; không cho sửa document ở branch này.
- Phụ thuộc: F6.
- UI 3 cỡ: kích thước bằng rem; `estimateSize` làm tròn; `measureElement` đo chiều cao thật nên khung JSON không chồng nhau ở small/large; khung JSON co theo chiều ngang container (không cuộn ngang list).
- Tiêu chí xong: chạy `{"find": "users"}` → mỗi document một khung JSON thụt lề; document dài 40 dòng → khung cao 15 dòng có thanh cuộn; cuộn tới cuối trang đầu → tải trang sau; tab Data collection hiện cùng danh sách, không có nút sửa.

## Test

### Case mới
| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|
| N4 | rust-tester | `rust/tests/mongo_schema.rs` (tạo, Docker `mongo`), `rust/tests/redis_databases.rs` (tạo, Docker `redis`) | `listDatabases` Mongo; `schemaTree` collection/view, bỏ `system.*`; `tableRows` 25.000 document, collection không tồn tại → `tableNotFound`; Redis `listDatabases` 16 db; Redis bị chặn `CONFIG` (dùng user ACL không có quyền `config`) → vẫn 16 db |
| B3 | go-tester | `submodule_profile_mng_regression_test.go` (tạm) | `validateConfig` mongodb/redis; database Redis không phải số → lỗi |
| F5 | react-tester | `dbProfileSchema.test.ts`, `DbProfileModal.test.tsx`, `dbProfileStore.test.ts` | username tuỳ chọn; database Redis; cổng mặc định; nhãn/mô tả theo provider |
| F6 | react-tester | `dbObjectSource.test.ts`, `dbTreeStore.test.ts`, `DbTreeRow.test.tsx`, `TableStructureDetail*.test.tsx`, `SqlTabDetail.test.tsx` | node Mongo (Collections/Views); node Redis lá + label `db3`; `openDatabase` redis không gọi IPC; TableStructure Mongo chỉ tab Data; Ctrl+Q không đổi tài liệu Mongo |
| F7 | react-tester | `test/components/display/jsonList/JsonDocumentList.test.tsx`, `SqlResultPanel*.test.tsx`, `TableDataView.test.tsx` | format JSON, chuỗi không phải JSON hiện nguyên, `null` → nullText; `onEndReached`; scale 0.875/1.125 `estimateSize` nguyên; Mongo dùng list, provider khác dùng DataGrid |

### Test hồi quy
| Mã | Tester | Đối tượng (qua nơi gọi) | Chuẩn bị | Thao tác (hành vi cũ) | Mong đợi cũ |
|---|---|---|---|---|---|
| RG-N4-01 | rust-tester | `dispatch` `execute` MongoDB | Docker mongo | lệnh JSON `{"find": "c"}`, `{"insert": ...}`, `{"ping": 1}` | như test sẵn có `rust/tests/mongo*.rs` |
| RG-N4-02 | rust-tester | `dispatch` `execute` Redis | Docker redis | `SET k v`, `GET k`, `HGETALL h` | như test sẵn có `rust/tests/redis*.rs` |
| RG-B3-01 | go-tester | `validateConfig` 5 provider cũ | — | input hợp lệ/thiếu username | kết quả như branch 2 |
| RG-F5-01 | react-tester | `DbProfileModal` | — | RG-F3-01, RG-F3-02 | như branch 2 |
| RG-F6-01 | react-tester | `dbTreeStore` + `DbProfiles` | mock IPC SQLite/PG/MySQL | Connect, mở rộng | node, nhãn như branch 2 |
| RG-F6-02 | react-tester | `TableStructureDetail` | profile PG | mở tab Column | gọi `loadTableInfo`, 6 tab |
| RG-F6-03 | react-tester | `SqlTabDetail` Ctrl+Q | profile PG | Ctrl+Q | format như cũ |
| RG-F7-01 | react-tester | `SqlResultPanel` | provider `postgres`, 1 statement `rows` | render | `DataGrid` + Fit columns |
| RG-F7-02 | react-tester | `TableDataView` | provider `sqlite` | render | đủ nút Refresh, Add row, Delete, Commit (khoá), Rollback, Fit columns, Changed rows |

- Test cũ phải pass nguyên trạng: `rust/tests/mongo*.rs`, `rust/tests/redis*.rs`, `rust/tests/dispatch_open.rs`; FE: `test/pages/sql/components/sqlResult/*.test.tsx` (trừ case thêm prop), `tableStructure/*.test.tsx`, `navbar/DbProfiles*.test.tsx`, `DbProfileItem.test.tsx`, `hooks/useSqlRunner.test.tsx`.
- Test cũ được phép sửa theo plan:
  - `rust/tests/unit/drivers/mongodb/actor.rs`, `rust/tests/unit/drivers/redis/actor.rs`, `rust/tests/unit/dispatch.rs`: case assert `unsupported` cho lệnh nay đã hỗ trợ (theo R1).
  - Test FE render `SqlResultPanel` không truyền `provider` → thêm `provider` (chữ ký mới, không đổi assert).

## Checklist verifier
- [ ] coverage include: `JsonDocumentList.tsx`, `SqlResultPanel.tsx`, `TableDataView.tsx`, `TableStructureDetail.tsx`, `SqlTabDetail.tsx`, `DbTreeRow.tsx`, `dbObjectSource.ts`, `dbTreeStore.ts`, `dbProfileStore.ts`, `dbProfileSchema.ts`, `DbProfileModal.tsx`.
- [ ] Docker + `S3B_REQUIRE_DB=1 cargo test` (tuần tự): 0 skip cho mongo, redis.
- [ ] Đo (so sánh, Docker): `test-env/db-bench.ps1 -Dbs mongodb,redis -Rows 10000`; DB local: người dùng đo tay (`-NoDocker`), gộp đợt đo đã hoãn.
- [ ] Key i18n mới đủ 7 ngôn ngữ.
- [ ] Binding không đổi; `go build`/`vet`/lint pass, không còn `*_test.go` tạm.

## Checklist review
- [ ] bất biến: Redis `CONFIG GET` lỗi không làm hỏng cây (16 db); Go không xử lý document; `JsonDocumentList` chỉ format hàng đang mount; mọi hàm trong component bọc `useCallback`.
- [ ] hành vi cũ phải đọc lại: RG-N4-01..02, RG-B3-01, RG-F5-01, RG-F6-01..03, RG-F7-01..02.
- [ ] rủi ro: list chiều cao động (nhảy cuộn khi `measureElement`), 10.000 `JsonInput` nếu virtualize hỏng; `listDatabases` Mongo cần quyền (`authorizedDatabases`).
- [ ] không được đổi: `command.rs`, `ejson.rs`, `redis/value.rs`, `DataGrid.tsx`, `FieldInput.tsx`, `DbProfiles.tsx`.

## Tiêu chí xong của branch
- [ ] Profile MongoDB và Redis (Docker test-env): Connect, cây, chạy lệnh, xem dữ liệu như mô tả F6/F7.
- [ ] Fetch all, Refresh, Loaded rows chạy ở tab Data collection MongoDB và kết quả tab SQL MongoDB/Redis.
