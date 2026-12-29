# Plan SP-23/db_objects (R10, R11)

- Câu trả lời liên quan: sprint-22 Q3, Q8–Q11 = A; sprint-23 Q7 = A.
- Viết tắt: `sql/` = `frontend/src/pages/sql/`.

## Thứ tự chạy
1. Song song: N1 (chỉ `rust/**`) ‖ F1 (chỉ cây và `sqlNavbar.json`).
2. Tuần tự: B1 → sinh bindings → F2 → F3.
3. Sửa low (N1 b5; F2 b4; F3 b2, b7, b8): N1 ‖ F, tester trước.

## Hiện trạng và bảng tác động
| Symbol bị sửa | Vị trí | Loại thay đổi | Rủi ro | RG | Nơi gọi / test (`investigation.md`) |
|---|---|---|---|---|---|
| `Methods`, enum lệnh, dispatch | `rust/src/{protocol/mod,dispatch}.rs` | thêm 2 lệnh | sai bảng hỗ trợ Redis | RG-N1-01 | §9 |
| `Cmd`, `supported_by`, trait actor, `run` | `rust/src/drivers/{mod,actor}.rs` | thêm nhánh | lệnh cũ đổi hành vi huỷ | RG-N1-01 | §9 |
| module/submodule db, `DbHandler` | file của B1 | thêm method | thấp | RG-B1-01 | §3 |
| `dbTreeStore` | `sql/stores/dbTreeStore.ts` | thêm `filters`, `setFilter` | dọn sai phạm vi | RG-F1-02 | §2 |
| `DbProfiles` (`ListRow`, `rows`, hoạt ảnh) | `sql/navbar/DbProfiles.tsx` | thêm 2 loại hàng | hoạt ảnh, chọn hàng, menu | RG-F1-01 | §2 |
| `TabStrip`, `TabFrame`, `TabScroller`, `chromeTab.module.css` | `frontend/src/components/tabs/` | prop tuỳ chọn; đổi selector khung cuộn | S3, ERD đổi giao diện | RG-F2-01 | §3 |
| `sqlTabStore` | `sql/stores/sqlTabStore.ts` | nhận id cố định | ghi `objects` vào `tabs.json` | RG-F2-02 | §3 |

File bị ảnh hưởng không sửa: `investigation.md` §2.4 → RG-F1-01; §3.4: `S3TabPage`, `ErdTabs` → RG-F2-01, tab SQL và lưu tab → RG-F2-02, `erdStore`, `ErdPropertyPanel` không cần RG.

## Quyết định kỹ thuật
3. Objects là tab cố định ngoài `tabList`. Không nơi nào tự chuyển sang Objects.
4. Phạm vi theo node đang chọn: node database → cả database; node schema hoặc bên trong → schema đó; DB phẳng và SQLite → cả database.
5. `COUNT(*)` chỉ khi người dùng bấm, trên kết nối riêng tabId `objects`.

## Hợp đồng giữa các lớp
### Rust ↔ Go
| method | request | response |
|---|---|---|
| `tableStats` | `{"connId":1,"schema":"public"}`; `schema` null = mọi schema người dùng | `{"tables":[{"schema":"public","name":"orders","rows":120345,"bytes":18874368,"comment":"Đơn hàng"},{"schema":"public","name":"tmp","rows":null,"bytes":8192,"comment":null}]}` |
| `countRows` | `{"connId":7,"schema":"public","table":"orders"}` | `{"count":120398}` |

Lỗi dùng mã sẵn có: bảng không tồn tại → `tableNotFound` → DBE007; lỗi SQL → DBE006; chưa kết nối → DBE014; database chưa mở → DBE017. Redis không hỗ trợ cả hai.

Nguồn `tableStats`:
| DB | rows | bytes | comment |
|---|---|---|---|
| PostgreSQL (`pg_class` relkind `r`,`p`,`f` + `pg_namespace`) | `reltuples`, < 0 → null | `pg_total_relation_size(oid)`; bảng `p`: tổng qua `pg_partition_tree` | `obj_description(oid,'pg_class')` |
| MySQL/MariaDB (`information_schema.TABLES`, `TABLE_SCHEMA = DATABASE()`, `BASE TABLE`) | `TABLE_ROWS` | `DATA_LENGTH + INDEX_LENGTH` | `TABLE_COMMENT`, rỗng → null |
| SQL Server (`sys.objects` type `U` + `sys.schemas`) | tổng `sys.partitions.rows`, `index_id IN (0,1)` | tổng `sys.allocation_units.total_pages` × 8192, ở subquery riêng với tổng dòng | `sys.extended_properties` `MS_Description`, `minor_id = 0` |
| SQLite (`sqlite_master`; schema null → `main`) | số đầu của `sqlite_stat1.stat`; không có → null | null | null |
| MongoDB (`collStats` từng collection, tối đa 8 cùng lúc) | `count` | `size` | null |

MongoDB: `collStats` lỗi ở một collection → chỉ hàng đó `rows`, `bytes` null.

### Go ↔ Frontend (binding, model, event)
File `models/db/table_stats.go`, alias trong `models/alias.go`:
```go
type TableStatsInput struct {
	ProfileId string `json:"profileId"`
	Database  string `json:"database,omitempty"`
	Schema    string `json:"schema,omitempty"` // rỗng: mọi schema
}
type TableStat struct {
	Schema  string  `json:"schema"`
	Name    string  `json:"name"`
	Rows    *int64  `json:"rows"`
	Bytes   *int64  `json:"bytes"`
	Comment *string `json:"comment"`
}
type TableStatsOutput struct {
	Tables []TableStat `json:"tables"`
}
type CountTableRowsInput struct {
	ProfileId string `json:"profileId"`
	TabId     string `json:"tabId"`
	Database  string `json:"database,omitempty"`
	Schema    string `json:"schema"`
	Table     string `json:"table"`
}
```
Handler:
- `func (h *DbHandler) ListTableStats(ctx context.Context, input models.TableStatsInput) models.Output[models.TableStatsOutput]`
- `func (h *DbHandler) CountTableRows(ctx context.Context, input models.CountTableRowsInput) models.Output[int64]`

TS: `import { ListTableStats, CountTableRows, CloseDbTab } from '@wails/S3Browser/internal/handlers/dbhandler'`.
### Key i18n mới
| Namespace | Key | en | Placeholder |
|---|---|---|---|
| sqlNavbar | `tree.filterPlaceholder` | Filter by name | |
| sqlNavbar | `tree.filterClear` | Clear filter | |
| sqlNavbar | `tree.noMatch` | No matching names | |
| sqlTab | `objects.title` | Objects | |
| sqlTab | `objects.search` | Search tables | |
| sqlTab | `objects.refresh` | Refresh | |
| sqlTab | `objects.schema` | Schema | |
| sqlTab | `objects.name` | Name | |
| sqlTab | `objects.rows` | Rows (estimated) | |
| sqlTab | `objects.size` | Size | |
| sqlTab | `objects.comment` | Comment | |
| sqlTab | `objects.count` | Count the exact number of rows | |
| sqlTab | `objects.counting` | Counting. Click to cancel | |
| sqlTab | `objects.exact` | Exact count | |
| sqlTab | `objects.noSelection` | Select a database or schema in the tree. | |
| sqlTab | `objects.notOpen` | Open the database to see its tables. | |
| sqlTab | `objects.unsupported` | Redis has no tables. | |
| sqlTab | `objects.empty` | No tables | |
| sqlTab | `objects.noMatch` | No matching tables | |
| sqlTab | `objects.loadError` | Could not load the tables. | |
| sqlTab | `objects.total` | Tables: {{shown}} / {{total}} | shown, total |

## Task native (rust-native)
### N1 — Lệnh `tableStats` và `countRows` (R11)
- **File (sửa)**: `rust/src/{protocol/mod,dispatch}.rs`, `rust/src/drivers/{mod,actor,sqlite/schema}.rs`, `rust/src/drivers/{postgres,mysql,sqlserver,sqlite,mongodb}/actor.rs`, `rust/README.md` (bảng lệnh).
- **Bước thực hiện**:
  1. `protocol/mod.rs`, `dispatch.rs`, `drivers/{mod,actor}.rs`: thêm hai method; `Methods` thêm `table_stats`, `count_rows`; Redis `false` cho cả hai.
  2. `table_stats` ở 5 driver theo bảng nguồn trên; `schema` truyền bằng bind; loại schema và bảng hệ thống như `schema_tree`; sắp theo schema rồi tên.
  3. `count_rows` ở 5 driver: bảng không có → `tableNotFound`; `SELECT COUNT(*)` (SQL Server `COUNT_BIG(*)`) với tên qua `quote_ident`; MongoDB aggregate `[{"$count":"n"}]`, kết quả rỗng → 0.
  4. Cả hai lệnh huỷ qua `CancelSignal`, xử lý cursor đang mở như `schema_metadata`.
  5. `sqlite/actor.rs` → `run_when_unlocked(conn, sql, undo: Option<&'static str>, cancel)`: `begin_immediate` truyền `Some("ROLLBACK")`, `wait_unlocked` truyền `None`. `undo` thay điều kiện `sql.starts_with("BEGIN")`. Không xét autocommit.
- **Hiệu năng**: PERF-N1-01: 10.000 bảng PostgreSQL ≤ 2 s; số truy vấn không phụ thuộc số bảng (trừ MongoDB).
- **Hành vi cũ phải giữ**: RG-N1-01.
- **Không được làm**: chạy `COUNT(*)` trong `tableStats`; chạy `ANALYZE`.
- **Test**: bảng dưới (rust-tester, bước 1–5).
- **Tiêu chí xong**: mọi case N1 pass với `S3B_REQUIRE_DB=1`.

## Task backend (go-backend)
### B1 — `ListTableStats`, `CountTableRows` (R11)
- **File**: `models/db/table_stats.go`, `models/db/table_stats_json.go` (tạo; file sau có build tag `!wailsgen`); `models/alias.go`, `internal/modules/db/{module,submodule_conn_mng,submodule_query_mng}.go`, `internal/handlers/db_handler.go` (sửa).
- **Bước thực hiện**:
  1. Struct và alias theo hợp đồng; `TableStatsOutput` chuyển nguyên JSON native qua `WithRaw`.
  2. `submodule_conn_mng.go` → `listTableStats`: cấu trúc như `schemaMetadata`: `dbConnOf`, lỗi qua `dbConnFail` (DBE014/DBE017), `metaTimeout`, `callNativeRaw`, lỗi khác qua `failCall` với `name` = database. `Schema` rỗng → gửi `schema: null`.
  3. `submodule_query_mng.go` → `countTableRows`: cấu trúc như `openTableRows`: `withCallContext` với `queryTimeout`, `tabConnOf(ctx, ProfileId, Database, TabId)`, lỗi lấy kết nối qua `tabFail`, lỗi lệnh qua `failCall` với `name` = table.
  4. Ctx bị huỷ, hoặc tab bị đóng khi đang mở kết nối → `Result=false`, không message. Kết nối bị đóng khi đang đếm (native `cancelled`, ctx còn sống) → DBE004 theo `failCall`.
  5. `module.go`, `db_handler.go`: hàm chuyển tiếp.
- **Hành vi cũ phải giữ**: RG-B1-01.
- **Không được làm**: thêm registry huỷ; đếm trên kết nối chính.
- **Test**: go-tester, bước 1–5.
- **Tiêu chí xong**: hai handler có trong bindings. Cần sinh lại bindings: có | sqlc: không.

## Task frontend (react-frontend)
### F1 — Ô lọc trong nhóm Tables/Collections (R10)
- **File**: `sql/stores/dbTreeStore.ts`, `sql/navbar/DbProfiles.tsx` (sửa); `sql/utils/treeFilter.ts`, `sql/navbar/DbTreeFilterRow.tsx` (tạo); 7 `sqlNavbar.json` (sửa).
- **Bước thực hiện**:
  1. `dbTreeStore.ts`: state `filters: Record<string, string>` theo giá trị node nhóm; action `setFilter(groupValue, text)`, chữ rỗng xoá khoá. `closeDatabase` (khi backend chấp nhận) và `dropProfile` xoá mục thuộc phạm vi như cách xoá `expanded`; `reset` xoá hết. `toggleNode`, `refreshProfile` không đụng tới.
  2. `treeFilter.ts` → `applyTreeFilters(nodes, filters)`: hàm thuần nhận `FlattenedTreeNodeData[]`, trả mảng `{type:'node', flat}` | `{type:'filter' | 'noMatch', group, level}` (`group` = giá trị node nhóm, `level` = `level` của node con). Sau node nhóm `tables`/`collections` đang mở và có con: chèn `filter`; giữ con có tên chứa chữ lọc theo `toLocaleLowerCase()`; không con nào khớp → `noMatch`. `flat` giữ nguyên tham chiếu gốc.
  3. `DbProfiles.tsx`: `ListRow` thêm `filter` (key `filter:<groupValue>`) và `noMatch` (key `nomatch:<groupValue>`), cao như hàng node; `rows` gọi `applyTreeFilters` với `useDeferredValue(filters)`; ô nhập hiện giá trị tức thời từ store.
  4. `DbProfiles.tsx`: lần đổi `rows` chỉ do chữ lọc thì không chạy hoạt ảnh, vẫn cập nhật khoá trước.
  5. `DbTreeFilterRow.tsx` (memo): `FieldInput` placeholder và `aria-label` `tree.filterPlaceholder`, nút xoá `tree.filterClear` chỉ hiện khi có chữ, thụt lề bằng node con; chặn lan truyền `keydown`, `click`, `dblclick`, `contextmenu`. Escape khi có chữ thì xoá chữ.
- **Hiệu năng**: PERF-F1-01: `applyTreeFilters` với 10.000 bảng ≤ 50 ms mỗi phím; hàng ngoài khung nhìn không render.
- **3 cỡ UI**: hàng lọc không tràn, không đè hàng dưới.
- **Hành vi cũ phải giữ**: RG-F1-01, RG-F1-02.
- **Không được làm**: lọc nhóm khác; đổi `DbTreeRow`; lưu chữ lọc ra đĩa.
- **Test**: react-tester, bước 1–5.
- **Tiêu chí xong**: mọi case F1 pass.

### F2 — Tab cố định Objects (R11)
- **File**: `frontend/src/components/tabs/{TabFrame.tsx,TabStrip.tsx,TabScroller.tsx,chromeTab.module.css}`, `sql/stores/sqlTabStore.ts`, `sql/utils/sqlFile.ts`, `sql/SqlTabPage.tsx` (sửa); `frontend/src/components/tabs/FixedTab.tsx`, `sql/components/objects/ObjectsView.tsx` (tạo); 7 `sqlTab.json` (sửa).
- **Bước thực hiện**:
  1. `TabFrame`: prop tuỳ chọn `leading?: ReactNode`, render trong `Tabs.List` trước `SortableTabRow`. Khung cuộn của `TabScroller` mang class `viewport`; CSS chọn nó bằng `.strip > .viewport`.
  2. `FixedTab.tsx`: `Tabs.Tab` cùng class, chiều cao, chân cong với `SortableTab` ở 3 cỡ UI; không nút đóng, không `useSortable`.
  3. `TabStrip`: prop tuỳ chọn `fixedTab?: { id: string; label: ReactNode; render: (active: boolean) => ReactNode }`; `visited` chấp nhận thêm `fixedTab.id`; `Tabs.Panel` của nó đứng trước các panel khác. `closable` vẫn tính theo `tabIds`.
  4. `OBJECTS_TAB_ID = 'objects'` khai ở `sql/utils/sqlFile.ts`; `sqlTabStore.ts` xuất lại; `setActiveTab` nhận id này; đóng tab khác khi đang ở Objects thì vẫn ở Objects; `countSqlTabs`, `canClose`, `moveTab` không tính nó; `serializeTabs` khi đang ở Objects ghi `activeTab` là tab SQL đầu tiên.
  5. Mọi nơi đọc `tabList[activeTab]` chịu được `undefined`: `DbProfiles.tsx` không đổi node chọn khi ở Objects.
  6. `SqlTabPage.tsx`: truyền `fixedTab` có tham chiếu ổn định, icon `Table2` và `objects.title`.
- **Hành vi cũ phải giữ**: RG-F2-01, RG-F2-02.
- **Test**: react-tester, bước 1–6.
- **Tiêu chí xong**: mọi case F2 pass.

### F3 — Màn hình Objects (R11)
- **File**: `sql/utils/dbObjectSource.ts`, `sql/components/objects/ObjectsView.tsx` (sửa); `sql/components/objects/{ObjectsTable.tsx,ObjectRow.tsx,sortTables.ts,Objects.module.css}`, `sql/hooks/useTableStats.ts` (tạo).
- **Dùng lại**: `TruncatedText`, `EmptyState`, `useRemeasureOnScale`.
- **Bước thực hiện**:
  1. `dbObjectSource.ts` → `scopeOfNode(value, trees)` trả `{ profileId, provider, database, schema, ready } | null` theo quyết định 4; `database`, `schema`: `string | null`, `schema` null = cả database (gồm DB phẳng, SQLite), `database` null với SQLite. `ready` = cây `ready` và, với DB nhiều database, `dbs[database].status === 'ready'`. Cây không còn → null.
  2. `dbObjectSource.ts` → `listTableStats(scope, signal)`, `countTableRows(scope, table: TableStat, signal)`; giá trị null thì bỏ trường khỏi request; hàm sau gửi `tabId: OBJECTS_TAB_ID`, `schema: table.schema`, `table: table.name`. Import hằng từ `sqlFile`; file này không import giá trị nào từ `sql/stores/**`.
  3. `useTableStats(scope, active)`: tải khi đang hiện và phạm vi đổi; huỷ lượt cũ bằng `AbortController`, kiểm `aborted` trước khi ghi state; quay lại cùng phạm vi không tải lại; phạm vi null hoặc chưa `ready` → xoá dữ liệu ngay. Khi phạm vi về null/chưa `ready` hoặc đổi database: `abort` lượt đếm trước, rồi gọi `CloseDbTab` cho `objects` nếu đã từng đếm.
  4. Đếm: nút icon `Sigma` ở ô số dòng, `aria-label` `objects.count`, số nằm ngoài nút; bấm → Loader, `aria-label` `objects.counting`, bấm lại → huỷ; bắt đầu đếm bảng khác thì huỷ bảng đang đếm; kết quả giữ tới Refresh, có tooltip `objects.exact`. Lỗi → ô về giá trị trước, message do `callIPC` hiện.
  5. `ObjectsView.tsx`: thanh trên gồm tên phạm vi (SQLite: tên hồ sơ), ô tìm (`FieldInput`, placeholder và `aria-label` `objects.search`; không phân biệt hoa thường), Refresh, `objects.total`. Cột: tên; schema (chỉ PostgreSQL/SQL Server khi phạm vi là cả database); số dòng; dung lượng (ẩn với SQLite); comment (ẩn với SQLite, MongoDB).
  6. Sắp xếp khi bấm tiêu đề: tăng → giảm → thứ tự gốc. Ô tiêu đề `role="columnheader"` (hàng tiêu đề `role="row"`) mang `aria-sort` `ascending`/`descending`/`none`, bên trong là nút có chữ là nhãn cột, icon `aria-hidden`. Null luôn cuối; tên so bằng `localeCompare` numeric. Số dòng đã đếm chính xác thay cho ước lượng khi sắp.
  7. Danh sách ảo; `ObjectRow` memo. Số dòng `toLocaleString`; null hiện `—`. Double click hoặc Enter → `openTableTab(profileId, database, schema, name)`, `schema` của hàng; mũi tên lên/xuống đổi hàng chọn. `ObjectsTable.tsx`: `onClick` trên `div[role="grid"]` gọi `scrollRef.current?.focus({ preventScroll: true })`, trừ khi target nằm trong `button`; giữ lệnh focus trong `onKeyDown`.
  8. Trạng thái: chưa chọn `noSelection`; chưa mở `notOpen`; Redis `unsupported` (không gọi backend); đang tải Loader; rỗng `empty`; không khớp `noMatch`; lỗi `loadError`, nút Refresh trên thanh vẫn bấm được. Vào `noSelection`, `notOpen`, `unsupported` → chữ tìm và kiểu sắp về mặc định. `ObjectsView` kiểm `!scope` một lần, rồi gọi `unavailable(scope: ObjectScope)`.
  9. Grid: tên `minmax(10rem,2fr)`, schema `minmax(6rem,1fr)`, số dòng và dung lượng `7rem`, comment `minmax(8rem,3fr)`; hẹp thì cuộn ngang, tiêu đề cuộn cùng.
- **Hiệu năng**: PERF-F3-01: sắp và tìm 10.000 bảng ≤ 50 ms; chuyển sang Objects cùng phạm vi: 0 lời gọi backend.
- **3 cỡ UI**: chiều cao hàng ảo đo lại khi đổi cỡ.
- **Không được làm**: thêm prop cho `EmptyState`; đổi chữ ký export cũ của `dbObjectSource.ts`.
- **Test**: react-tester, bước 1–9.
- **Tiêu chí xong**: mọi case F3 pass.

## Test
### Case mới
| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|
| N1 b1 | rust-tester | `Methods`, dispatch | 5 DB → true/true; Redis → false/false và gọi lệnh bị từ chối |
| N1 b2 | rust-tester | `table_stats` PostgreSQL, SQL Server | 2 schema, `schema` null → cả hai, đúng thứ tự; `public` → chỉ public; chưa ANALYZE → `rows` null; bảng phân vùng → bytes bằng tổng các phần; comment Unicode; tên schema chứa `'` → rỗng, không lỗi; PERF-N1-01 (PostgreSQL) |
| N1 b2 | rust-tester | `table_stats` MySQL, SQLite, MongoDB | MySQL comment rỗng → null, không có view; SQLite trước/sau `ANALYZE` → null / đúng số; MongoDB → count, size đúng |
| N1 b3 | rust-tester | `count_rows` 5 DB | 0 dòng → 0; 1.234 dòng → 1234; tên có khoảng trắng và dấu nháy → đúng; bảng không có → `tableNotFound` |
| N1 b4 | rust-tester | huỷ | huỷ khi đang đếm → lỗi huỷ, lệnh kế tiếp cùng kết nối chạy được; lặp lại trong transaction và khi quá hạn chờ |
| N1 b5 | rust-tester | SQLite (hồi quy) | `BEGIN`, `INSERT` 1 dòng → `countRows` tính cả dòng đó; `commit` 1 thay đổi → lỗi; sau đó `ROLLBACK` chạy được, dòng mất. Nhánh chạy `undo`: không test được |
| B1 b1–2 | go-tester | `ListTableStats` | SQLite 2 bảng → 2 phần tử, `rows` null; chưa kết nối → DBE014; database chưa mở → DBE017 |
| B1 b3–5 | go-tester | `CountTableRows` | SQLite 3 dòng → 3; bảng không có → DBE007 với `name`; ctx huỷ → `Result=false`, không message; native `cancelled` khi ctx còn sống → DBE004 |
| F1 b1 | react-tester | `dbTreeStore` | chữ rỗng → mất khoá; `closeDatabase`, `dropProfile` chỉ xoá mục đúng phạm vi; `toggleNode`, `refreshProfile` giữ chữ |
| F1 b2 | react-tester | `applyTreeFilters` | `ORD` khớp `orders`; không khớp → `filter` + `noMatch`; nhóm rỗng, nhóm Views → không `filter`; hai database độc lập; PERF-F1-01 |
| F1 b3–4 | react-tester | `DbProfiles` | gõ → số hàng giảm, không hàng nào có hoạt ảnh; thu gọn rồi mở → chữ còn |
| F1 b5 | react-tester | `DbTreeFilterRow` | phím trong ô không chọn node; chuột phải không mở menu cây; nút xoá và Escape → rỗng |
| F2 b1–3 | react-tester | `TabStrip`, `FixedTab` | có `fixedTab` → đứng đầu, không nút đóng; panel chỉ mount sau lần mở đầu; `closable` đúng khi còn một tab thường |
| F2 b4 | react-tester | `sqlTabStore` | ở Objects đóng tab SQL → vẫn Objects; `serializeTabs` không chứa `objects`; 100 tab SQL vẫn vào được Objects |
| F2 b5–6 | react-tester | `SqlTabPage`, `DbProfiles` | bấm Objects → panel hiện, node chọn trên cây không đổi, chữ trong tab SQL còn |
| F3 b1 | react-tester | `scopeOfNode` | node database, schema, bảng PostgreSQL; node MySQL → `schema` null; SQLite → `database`, `schema` null; chưa mở → `ready:false`; cây đã bỏ → null |
| F3 b2–3 | react-tester | `useTableStats` | đổi phạm vi khi đang tải → chỉ kết quả mới được ghi; ẩn rồi hiện → 1 lời gọi; ngắt kết nối → dữ liệu rỗng, `CloseDbTab` với `objects` |
| F3 b4 | react-tester | đếm | bấm → Loader → số đúng; bấm lại → huỷ, ô về `—`; đếm B khi A đang chạy → A huỷ; Refresh → bỏ số đã đếm |
| F3 b5–7 | react-tester | `ObjectsView`, `ObjectRow` | cột theo từng DB; 3 lần bấm tiêu đề → tăng, giảm, gốc; null cuối ở cả hai chiều; double click, Enter → `openTableTab` đúng tham số; PERF-F3-01 |
| F3 b7 | react-tester | `ObjectsTable` | click hàng → grid có focus ngay; cuộn tới khi hàng bị gỡ → grid còn focus, Enter mở đúng bảng; click nút đếm → focus ở nút |
| F3 b8–9 | react-tester | `ObjectsView` | mỗi trạng thái hiện đúng key; Redis không gọi `ListTableStats` |

### Test hồi quy
| Mã | Tester | Đối tượng (qua nơi gọi) | Chuẩn bị | Thao tác (hành vi cũ) | Mong đợi cũ |
|---|---|---|---|---|---|
| RG-N1-01 | rust-tester | dispatch, `Methods` | 5 DB, Redis | gọi lệnh cây, metadata, `tableRows` | kết quả như trước; Redis từ chối đúng các lệnh cũ |
| RG-B1-01 | go-tester | `GetTableInfo`, `GetSchemaMetadata` | SQLite 2 bảng | gọi hai handler | kết quả và mã lỗi như trước |
| RG-F1-01 | react-tester | `DbProfiles` | 50 bảng, không chữ lọc | mở/đóng node, chọn, double click, chuột phải | hành vi như trước, hoạt ảnh mở/đóng còn |
| RG-F1-02 | react-tester | `dbTreeStore` | 2 profile đã mở | mở, đóng, refresh, drop | `expanded`, `selected`, `dbs` như trước |
| RG-F2-01 | react-tester | `TabStrip` của S3, `TabFrame` của ERD | 3 tab, không `fixedTab` | kéo, đóng, cuộn, phím tắt | thứ tự, tab hoạt động như trước |
| RG-F2-02 | react-tester | `sqlTabStore`, `tabs.json` | 2 tab SQL, 1 tab bảng | đóng, mở lại, đóng profile, lưu rồi khôi phục | như trước |

- Test cũ phải pass nguyên trạng: `DbProfilesTree`, `DbProfilesErd`, `DbTreeRow*`, `SqlNavbar`, `sqlTabStore*`, `useSqlTabPersistence`, `TabStrip`, `TabFrame.*`, `SqlWorkspace*`, `rust/tests/unit/drivers/actor.rs`.
- Test cũ chỉ được thêm dòng (B1): `submodule_conn_mng_test.go`, `submodule_query_mng_test.go`, `db_handler_test.go`. Đạt khi `git diff --numstat 03088558` báo 0 dòng xoá.
- Test cũ được phép sửa theo plan: test đếm tab của `SqlTabPage`: thêm 1 tab Objects (R11); `DbProfiles.test.tsx`: case đếm hàng khi nhóm Tables mở, thêm 1 hàng lọc (R10); `rust/tests/unit/drivers/mod.rs`: `Methods` thêm 2 field (R11); `frontend/src/test/_helpers/renderWithProviders.tsx`, `renderWithProviders.test.tsx`: theme `Tooltip` `hideDetached: false` (jsdom không có layout), thêm 1 case, không đổi assert cũ.

## Checklist verifier
- [ ] `cargo test` với Docker profile `db`, `mssql`, `S3B_REQUIRE_DB=1`; số đo PERF-N1-01 trong log; `go test ./internal/modules/db/...`.
- [ ] Coverage include: `sql/stores/{dbTreeStore,sqlTabStore}.ts`, `sql/utils/{treeFilter,dbObjectSource}.ts`, `sql/navbar/{DbProfiles,DbTreeFilterRow}.tsx`, `sql/components/objects/*.{ts,tsx}`, `sql/hooks/useTableStats.ts`, `sql/SqlTabPage.tsx`, `frontend/src/components/tabs/{TabFrame,TabStrip,TabScroller,FixedTab}.tsx`.

## Verify Playwright
| Case | Yêu cầu | Thao tác chính → kết quả phải thấy | Cách chạy | Docker profile |
|---|---|---|---|---|
| VF-DBO-01 | R10 | PostgreSQL: gõ chữ hoa → chỉ còn bảng khớp; cuộn đi rồi về → chữ còn; xoá → đủ bảng; chuỗi lạ → "No matching names" | auto-ui | db |
| VF-DBO-02 | R10 | SQLite 10.000 bảng: gõ 5 ký tự liền → ô nhập không mất ký tự, danh sách đúng | auto-ui | không |
| VF-DBO-03 | R11 | PostgreSQL 2 schema: chọn database → có cột Schema; chọn `public` → chỉ bảng của nó; SQL Server `dbo` → có bảng | auto-ui | db, mssql |
| VF-DBO-04 | R11 | MySQL: thấy comment, số dòng, dung lượng; sắp theo dung lượng; tìm; double click → mở tab cấu trúc bảng | auto-ui | db |
| VF-DBO-05 | R11 | SQLite chưa ANALYZE: số dòng `—` → bấm đếm → số đúng | auto-ui | không |
| VF-DBO-06 | R11 | Tab SQL chạy `pg_sleep(5)` → sang Objects → quay lại: chữ còn, query xong; ngắt kết nối → Objects hết dữ liệu | auto-ui | db |
| VF-DBO-07 | R11 | MongoDB: danh sách collection có số dòng, dung lượng; Redis: "Redis has no tables." | auto-ui | db |

## Checklist review
- Kết quả đến muộn không ghi sang phạm vi khác.
- Tên bảng/schema vào SQL chỉ qua bind hoặc `quote_ident`.
- Không được đổi: mở bảng từ cây, kết nối theo tab, menu chuột phải, giao diện tab S3 và ERD.

## Tiêu chí xong của branch
- Mọi case mới, RG, VF-DBO-01..07 đạt; `s3b-check verify` ĐẠT.
