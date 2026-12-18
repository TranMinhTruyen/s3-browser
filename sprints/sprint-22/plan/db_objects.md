# Plan SP-22/db_objects (R10, R11)

> **Đã chuyển sang sprint-23 (2026-12-17). Không làm trong sprint-22.** Kiểm lại với code lúc đó trước khi dùng: vị trí, symbol, kiểu giao diện, số file trong hợp đồng. Bổ sung tài liệu, rà soát tràn chữ cho Objects và ô lọc cây; `EmptyState` của sprint-22 không có prop `action`, cần thêm cho nút Refresh.

- Câu trả lời liên quan: Q3=A, Q8=A, Q9=A, Q10=A, Q11=A
- Hợp đồng dùng chung cần đọc thêm: `plan.md` mục 4 (kiểu nút thanh công cụ)

## Thứ tự chạy
- Nhóm 1 (song song): N1 (rust-native → rust-tester) ‖ F1 (react-frontend → react-tester) — không đụng nhau: N1 chỉ ở `rust/**`; F1 chỉ ở cây bên trái và `sqlNavbar.json`, không cần lệnh mới.
- Nhóm 2 (tuần tự): B1 → sinh bindings → go-tester → F2 → F3 → react-tester.

## Hiện trạng và bảng tác động
Căn cứ: `investigation/R10-R12.md` mục R10+R11; `investigation/bs-3.md` mục 5. Đường dẫn FE rút gọn tính từ `frontend/src/`.

| Symbol bị sửa | Vị trí | Loại thay đổi | Rủi ro | RG | Nơi gọi / test |
|---|---|---|---|---|---|
| `DbProfiles` (`rows`, `getRowHeight`, `enterDelays`) | `pages/sql/navbar/DbProfiles.tsx` | thêm loại hàng | high | RG-F1-01 | R10-R12.md |
| `dbTreeStore` | `pages/sql/stores/dbTreeStore.ts` | thêm state | medium | RG-F1-02 | R10-R12.md |
| `Methods`, `Cmd`, `route`, 6 driver | `rust/src/drivers/**`, `rust/src/dispatch.rs` | thêm lệnh | medium | RG-N1-01 | bs-3 mục 5 |
| module `db`, `db_handler.go` | `internal/modules/db/`, `internal/handlers/` | thêm method | low | RG-B1-01 | bs-3 mục 5 |
| `TabStrip` | `components/tabs/TabStrip.tsx` | thêm prop tuỳ chọn | high | RG-F2-01 | bs-3 mục 5 |
| `SqlTabPage`, `sqlTabStore` | `pages/sql/` | tab cố định | high | RG-F2-02 | R10-R12.md |

## Quyết định kỹ thuật
- R10 chỉ lọc nhóm Tables và Collections (đúng yêu cầu). Chữ lọc giữ khi đóng/mở nhóm và Refresh; xoá khi đóng database, ngắt kết nối, xoá profile.
- Lọc sau khi làm phẳng, không đổi `tree.nodes`, nên cache `flattenTreeCached` vẫn dùng được.
- Một lệnh `tableStats` trả thống kê mọi bảng, chạy trên kết nối của cây (`dbConnOf`) như `tableInfo`. `countRows` chạy lâu nên dùng kết nối riêng `tabConnOf` với id `objects`, không chặn cây.
- `tableStats` chỉ trả bảng, không trả view.
- Tab Objects không nằm trong `tabList`: không đóng, không kéo, không lưu vào `tabs.json`, không tính vào giới hạn 100 tab. Mở lại app thì tab được chọn theo quy tắc hiện có của `serializeTabs`.
- Phạm vi của Objects theo node đang chọn: node database → cả database; node schema hoặc node bất kỳ bên trong → schema đó (DB không có tầng schema → cả database).

## Hợp đồng giữa các lớp
### Rust ↔ Go
`tableStats` (`schema` là `null`: mọi schema người dùng của database):
```json
{"connId":1,"schema":"public"}
```
```json
{"tables":[{"schema":"public","name":"orders","rows":120345,"bytes":18874368,"comment":"Đơn hàng"},
           {"schema":"public","name":"tmp","rows":null,"bytes":8192,"comment":null}]}
```
`countRows`:
```json
{"connId":7,"schema":"public","table":"orders"}
```
→ `{"count":120398}`. Bảng không có → `tableNotFound`. Redis từ chối cả hai bằng lỗi mà các lệnh Redis không hỗ trợ đang trả.

| DB | Nguồn của `tableStats` |
|---|---|
| PostgreSQL | `pg_class` `relkind IN ('r','p','f')` nối `pg_namespace`: `reltuples` (< 0 → null), `pg_total_relation_size(oid)`, `obj_description(oid,'pg_class')`. Bảng phân vùng (`p`): `bytes` là tổng các phân vùng qua `pg_partition_tree` |
| MySQL, MariaDB | `information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'`: `TABLE_ROWS`, `DATA_LENGTH + INDEX_LENGTH`, `TABLE_COMMENT` (rỗng → null) |
| SQL Server | `sys.objects` type `U` + `sys.schemas`; tổng `sys.partitions.rows` với `index_id IN (0,1)`; tổng `sys.allocation_units.total_pages` × 8192; `sys.extended_properties` `MS_Description`, `minor_id = 0`. Hai tổng tính ở hai subquery riêng để không nhân đôi dòng |
| SQLite | `schema` null → `main`; bảng từ `sqlite_master`; số dòng là số đầu của `sqlite_stat1.stat` khi bảng đó tồn tại, không thì null; `bytes`, `comment` luôn null |
| MongoDB | từng collection `collStats` (`count`, `size`), tối đa 8 lệnh cùng lúc; lỗi ở một collection → null cho collection đó; `comment` null |

### Go ↔ Frontend (binding, model, event)
```go
// models/db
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
type TableStatsOutput struct { // chuyển nguyên JSON native như SchemaMetadataOutput
	Tables []TableStat `json:"tables"`
}
type CountTableRowsInput struct {
	ProfileId string `json:"profileId"`
	TabId     string `json:"tabId"`
	Database  string `json:"database,omitempty"`
	Schema    string `json:"schema"`
	Table     string `json:"table"`
}
func (h *DbHandler) ListTableStats(ctx context.Context, input models.TableStatsInput) models.Output[models.TableStatsOutput]
func (h *DbHandler) CountTableRows(ctx context.Context, input models.CountTableRowsInput) models.Output[int64]
```

### Key i18n mới
| Namespace | Key | en | Placeholder |
|---|---|---|---|
| `sqlNavbar` | `tree.filterPlaceholder` | Filter by name | |
| `sqlNavbar` | `tree.filterClear` | Clear filter | |
| `sqlNavbar` | `tree.noMatch` | No matching names | |
| `sqlTab` | `objects.title` | Objects | |
| `sqlTab` | `objects.search` | Search tables | |
| `sqlTab` | `objects.refresh` | Refresh | |
| `sqlTab` | `objects.schema` | Schema | |
| `sqlTab` | `objects.name` | Name | |
| `sqlTab` | `objects.rows` | Rows (estimated) | |
| `sqlTab` | `objects.size` | Size | |
| `sqlTab` | `objects.comment` | Comment | |
| `sqlTab` | `objects.count` | Count the exact number of rows | |
| `sqlTab` | `objects.counting` | Counting. Click to cancel | |
| `sqlTab` | `objects.exact` | Exact count | |
| `sqlTab` | `objects.noSelection` | Select a database or schema in the tree. | |
| `sqlTab` | `objects.notOpen` | Open the database to see its tables. | |
| `sqlTab` | `objects.unsupported` | Redis has no tables. | |
| `sqlTab` | `objects.empty` | No tables | |
| `sqlTab` | `objects.noMatch` | No matching tables | |
| `sqlTab` | `objects.loadError` | Could not load the tables. | |
| `sqlTab` | `objects.total` | Tables: {{shown}} / {{total}} | `shown`, `total` |

## Task native (rust-native)
### N1: Lệnh `tableStats` và `countRows` (R11)
- Mục tiêu: thống kê mọi bảng bằng một lượt và đếm chính xác một bảng.
- File (sửa): `rust/src/protocol/mod.rs`, `rust/src/dispatch.rs`, `rust/src/drivers/mod.rs`, `rust/src/drivers/actor.rs`, actor và phần schema của 6 driver trong `rust/src/drivers/`, `rust/README.md`
- Bước thực hiện:
  1. Theo mục "Thêm một lệnh mới có request" của `rust/README.md` cho hai method; `Methods` thêm `table_stats`, `count_rows` (Redis `false`).
  2. Mỗi driver thêm hàm `table_stats` theo bảng nguồn ở trên, sắp theo schema rồi tên. Giá trị schema truyền bằng tham số bind. Schema và bảng hệ thống bị loại đúng như `schema_tree` của driver.
  3. `count_rows`: kiểm bảng tồn tại như `table_rows`; SQL: `SELECT COUNT(*)` (SQL Server `COUNT_BIG(*)`) trên tên đã `quote_ident`; MongoDB: `aggregate` `[{"$count":"n"}]` (kết quả rỗng → 0).
  4. Cả hai huỷ được qua `CancelSignal` và xử lý cursor đang mở như `schema_metadata`.
- Hiệu năng: 10.000 bảng trên PostgreSQL ≤ 2 giây ở máy dev; đo và ghi log.
- Hành vi cũ phải giữ: RG-N1-01.
- Tiêu chí xong: 5 driver trả đúng số, không bao giờ trả số âm; số lượt truy vấn không phụ thuộc số bảng (trừ MongoDB).

## Task backend (go-backend)
### B1: Handler `ListTableStats`, `CountTableRows` (R11)
- Mục tiêu: chuyển hai lệnh cho FE.
- File: `models/db/table_stats.go`, `models/db/table_stats_json.go` (tag `!wailsgen`) (tạo); `models/alias.go`, `internal/modules/db/module.go`, `internal/modules/db/submodule_conn_mng.go`, `internal/modules/db/submodule_query_mng.go`, `internal/handlers/db_handler.go` (sửa)
- Bước thực hiện:
  1. `listTableStats`: cùng cấu trúc `schemaMetadata` (`dbConnOf`, `dbConnFail`, `metaTimeout`, `callNativeRaw`, `WithRaw`), `failCall` với `name` là tên database.
  2. `countTableRows`: cùng cấu trúc `openTableRows` (`tabConnOf` với `input.TabId`, `queryTimeout`), `failCall` với `name` là tên bảng.
  3. Ctx huỷ → `Result=false` im lặng (`failCall` đã xử lý).
- Tiêu chí xong: gọi được từ FE; profile chưa kết nối → DBE014.
- Cần sinh lại bindings: có | sqlc: không

## Task frontend (react-frontend)
### F1: Ô lọc trên cây (R10)
- Mục tiêu: lọc bảng theo tên ngay dưới nhóm.
- File: `frontend/src/pages/sql/stores/dbTreeStore.ts`, `frontend/src/pages/sql/navbar/DbProfiles.tsx` (sửa), `frontend/src/pages/sql/navbar/DbTreeFilterRow.tsx`, `frontend/src/pages/sql/utils/treeFilter.ts` (tạo), `frontend/src/locales/<7 ngôn ngữ>/pages/sql/sqlNavbar.json` (sửa)
- Bước thực hiện:
  1. `dbTreeStore`: state `filters: Record<string, string>` theo giá trị node nhóm; action `setFilter(groupValue, text)` (rỗng thì xoá khoá). `closeDatabase`, `dropProfile`, `reset` xoá mục thuộc phạm vi của chúng như đang làm với `expanded`.
  2. `treeFilter.ts`: hàm thuần nhận danh sách node đã làm phẳng và `filters`. Sau node nhóm `tables`/`collections` đang mở và có con thì chèn mục `filter`; có chữ lọc thì bỏ node con có `name` không chứa chữ lọc (so `toLocaleLowerCase()`), không còn con nào thì chèn mục `noMatch`. Nhóm không có con thì không có ô lọc.
  3. `ListRow` trong `DbProfiles` thêm hàng `filter` (key `filter:<groupValue>`) và hàng `noMatch` (key `nomatch:<groupValue>`), cao bằng `NODE_HEIGHT`.
  4. `enterDelays`: khi lần render chỉ do chữ lọc đổi thì không hàng nào chạy hoạt ảnh.
  5. `DbTreeFilterRow`: `memo`, đọc và ghi store theo `groupValue` nên cuộn ra ngoài rồi quay lại vẫn còn chữ; `SearchInput size="xs"`, thụt lề bằng node con, nút xoá `tree.filterClear`. Chặn lan truyền `keydown`, `click`, `dblclick`, `contextmenu`.
  6. `DbProfiles` dùng `useDeferredValue(filters)` khi dựng danh sách; ô nhập dùng giá trị tức thời.
- Hiệu năng: 10.000 bảng: tính lại ≤ 50 ms mỗi phím; chỉ lọc lại nhóm có chữ đổi.
- Hành vi cũ phải giữ: RG-F1-01, RG-F1-02.
- 3 cỡ giao diện: chiều cao `NODE_HEIGHT × scale`; ô nhập không cao hơn hàng ở cả 3 cỡ.
- Tiêu chí xong: đủ tiêu chí R10, gồm hai database lọc khác nhau cùng lúc.

### F2: Tab cố định trong dải tab (R11, Q9)
- Mục tiêu: mục Objects đứng đầu dải tab SQL.
- File: `frontend/src/components/tabs/TabStrip.tsx` (sửa), `frontend/src/components/tabs/FixedTab.tsx` (tạo), `frontend/src/pages/sql/SqlTabPage.tsx`, `frontend/src/pages/sql/stores/sqlTabStore.ts` (sửa)
- Bước thực hiện:
  1. `TabStrip` thêm prop tuỳ chọn `fixedTab?: { id: string; label: ReactNode; render: (active: boolean) => ReactNode }`. Không truyền (S3) thì DOM và hành vi như cũ.
  2. `FixedTab`: `Tabs.Tab` cùng class và chiều cao với `SortableTab`, đặt trước `SortableContext`; không nút đóng, không `useSortable`.
  3. `visited` chấp nhận thêm `fixedTab.id`; `Tabs.Panel` của nó render trước các tab khác. `multiple` chỉ đếm `tabIds`.
  4. `sqlTabStore`: xuất `OBJECTS_TAB_ID = 'objects'`; `setActiveTab(OBJECTS_TAB_ID)` hợp lệ; đóng tab khác khi đang ở Objects thì vẫn ở Objects. `serializeTabs` không ghi `objects`.
  5. `SqlTabPage` truyền `fixedTab` với icon `Table2` và chữ `objects.title`. Không nơi nào tự chuyển sang Objects.
- Hành vi cũ phải giữ: RG-F2-01, RG-F2-02.
- Tiêu chí xong: kéo tab không vượt lên trước Objects; truy vấn ở tab khác vẫn chạy khi xem Objects.

### F3: Màn hình Objects (R11)
- Mục tiêu: danh sách bảng kèm số dòng, dung lượng, comment.
- File: `frontend/src/pages/sql/components/objects/ObjectsView.tsx`, `ObjectRow.tsx`, `Objects.module.css` cùng thư mục, `frontend/src/pages/sql/hooks/useTableStats.ts` (tạo); `frontend/src/pages/sql/utils/dbObjectSource.ts`, `frontend/src/locales/<7 ngôn ngữ>/pages/sql/sqlTab.json` (sửa)
- Bước thực hiện:
  1. `dbObjectSource.ts`: `scopeOfNode(value, trees)` trả `{ profileId, provider, database, schema, ready } | null` theo mục Quyết định; `listTableStats(scope, signal)` và `countTableRows(scope, table, signal)` gọi `callIPC`.
  2. `useTableStats(scope, active)`: tải khi Objects đang hiện và phạm vi đổi; `AbortController` huỷ lượt cũ, kiểm `aborted` trước `setState`; quay lại Objects với cùng phạm vi thì không tải lại. Phạm vi `null` hoặc `ready=false` → xoá dữ liệu ngay.
  3. `ObjectsView`: thanh công cụ gồm tên phạm vi (`TruncatedText`), `SearchInput`, nút Refresh, `objects.total`. Cột: tên, schema (chỉ PostgreSQL, SQL Server khi phạm vi là cả database), số dòng, dung lượng (ẩn với SQLite), comment (ẩn với SQLite, MongoDB).
  4. Bấm tiêu đề cột: tăng → giảm → thứ tự gốc, có mũi tên và `aria-sort`; `null` luôn ở cuối; số sắp theo giá trị, tên theo `localeCompare` với `numeric: true`.
  5. Số dòng: `toLocaleString`; `null` → nút chữ `—` (nhãn `objects.count`). Bấm → đếm bảng đó, hiện `Loader`, bấm lại thì huỷ; xong hiện số kèm tooltip `objects.exact`. Mỗi lúc đếm một bảng; bấm bảng khác thì huỷ lượt trước. Kết quả giữ tới Refresh.
  6. Dung lượng dùng `formatFileSize`.
  7. Danh sách ảo hàng 32, `useRemeasureOnScale`. Double click hoặc Enter → `openTableTab` với bảng đó. Mũi tên lên/xuống chuyển hàng chọn.
  8. Trạng thái: đang tải, rỗng, không khớp, lỗi (`EmptyState kind="error"` + nút Refresh), chưa chọn, database chưa mở, Redis.
- Dùng lại: `EmptyState`, `SearchInput`, `TruncatedText`, `formatFileSize`, `openTableTab`.
- Hiệu năng: 10.000 bảng: sắp xếp và tìm ≤ 50 ms, hàng `memo`.
- 3 cỡ giao diện: grid CSS, tên `minmax(10rem,2fr)`, số dòng và dung lượng `7rem`, comment `minmax(8rem,3fr)`; hẹp hơn thì cuộn ngang trong lưới.
- Tiêu chí xong: đủ tiêu chí R11.

## Test
### Case mới
| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|
| N1 | rust-tester | `tableStats` mỗi DB | có/không comment, có/không thống kê, 2 schema, lọc một schema, database rỗng, tên có ký tự quote, bảng phân vùng PG, bảng SQL Server nhiều index; không có số âm |
| N1 | rust-tester | `countRows` mỗi DB | 0 dòng, 1.000 dòng, bảng không có → `tableNotFound`, huỷ → `cancelled` |
| B1 | go-tester | hai method module | SQLite file tạm; chưa kết nối → DBE014; ctx huỷ → im lặng; JSON chuyển nguyên |
| F1 | react-tester | `treeFilter`, `DbProfiles`, store | khớp hoa/thường, không khớp, hai nhóm độc lập, đóng/mở nhóm giữ chữ, ngắt kết nối xoá, gõ không chạy hoạt ảnh, phím không lan ra ngoài |
| F2 | react-tester | `TabStrip` với `fixedTab` | không nút đóng, không kéo được, đóng tab khác khi đang ở Objects |
| F3 | react-tester | `scopeOfNode`, `useTableStats`, `ObjectsView` | mỗi loại node × provider; đổi phạm vi khi đang tải; sắp xếp có null; đếm, huỷ đếm; double click; ngắt kết nối |

### Test hồi quy
| Mã | Tester | Đối tượng (qua nơi gọi) | Chuẩn bị | Thao tác (hành vi cũ) | Mong đợi cũ |
|---|---|---|---|---|---|
| RG-N1-01 | rust-tester | test dispatch, schema, metadata sẵn có | Docker DB | chạy | đạt; Redis từ chối lệnh không hỗ trợ |
| RG-B1-01 | go-tester | `module.GetTableInfo`, `GetSchemaMetadata` | SQLite | gọi | như cũ |
| RG-F1-01 | react-tester | `DbProfiles` | cây có 50 bảng | mở, đóng, chọn, double click, chuột phải | như cũ; hoạt ảnh mở nhóm còn |
| RG-F1-02 | react-tester | `dbTreeStore` | test sẵn có | mở, làm mới, đóng database | như cũ |
| RG-F2-01 | react-tester | `TabStrip` không `fixedTab` | 3 tab S3 | kéo, đóng, cuộn, phím | như cũ |
| RG-F2-02 | react-tester | `sqlTabStore` | tab SQL và tab bảng | đóng, mở lại app, `closeProfileTables` | `tabs.json` không có `objects`; tab được chọn như cũ |

- Test cũ phải pass nguyên trạng: test của `components/tabs`, `pages/sql/stores`, `pages/sql/navbar`, `pages/s3` (trừ dòng dưới).
- Test cũ được phép sửa theo plan: test đếm số tab hiển thị của `SqlTabPage` (thêm Objects); test đếm hàng của cây trong `DbProfiles` (thêm hàng lọc); test Rust liệt kê đủ field của `Methods`.

## Checklist verifier
- [ ] `cargo test` với Docker `db`, `mssql`, `S3B_REQUIRE_DB=1`; package Go `internal/modules/db`.
- [ ] binding `ListTableStats`, `CountTableRows`.
- [ ] Số đo `tableStats` với 10.000 bảng và thời gian lọc có trong log.
- [ ] coverage include: mọi file FE ở F1–F3.

## Verify Playwright
| Case | Yêu cầu | Thao tác chính → kết quả phải thấy | Cách chạy | Docker profile |
|---|---|---|---|---|
| VF-DBO-01 | R10 | PostgreSQL: mở Tables, gõ chữ hoa → chỉ còn bảng khớp; cuộn xa rồi quay lại → chữ còn; nút xoá → đủ bảng; chuỗi lạ → dòng báo | auto-ui | `db` |
| VF-DBO-02 | R10 | SQLite 10.000 bảng (file tạo sẵn): gõ 5 ký tự liên tục → không mất ký tự, cây cuộn được | auto-ui | không cần |
| VF-DBO-03 | R11 | Chọn database PostgreSQL có 2 schema → có cột schema; chọn `public` → chỉ bảng của nó; SQL Server tương ứng với `dbo` | auto-ui | `db`, `mssql` |
| VF-DBO-04 | R11 | MySQL: comment, số dòng, dung lượng hiện đúng; sắp xếp từng cột; tìm theo tên; double click mở tab bảng | auto-ui | `db` |
| VF-DBO-05 | R11 | SQLite chưa `ANALYZE`: số dòng `—`, bấm → số chính xác | auto-ui | không cần |
| VF-DBO-06 | R11 | Tab SQL đang chạy `pg_sleep(5)` có chữ chưa lưu → sang Objects rồi quay lại: truy vấn xong, chữ còn; ngắt kết nối → Objects hết dữ liệu | auto-ui | `db` |
| VF-DBO-07 | R11 | MongoDB: collection có số document và dung lượng, không có cột comment; Redis → dòng thông báo | auto-ui | `db` |

## Checklist review
- [ ] bất biến: không `COUNT(*)` nào chạy khi người dùng chưa bấm; kết quả đến muộn không ghi vào phạm vi khác.
- [ ] tab cố định không lọt vào `tabList`, `tabs.json`, giới hạn 100 tab.
- [ ] không được đổi: cách mở bảng từ cây, kết nối theo tab, menu chuột phải của cây.

## Tiêu chí xong của branch
- [ ] Lọc nhanh trên cây và màn hình Objects chạy với 10.000 bảng, đúng trên mọi DB có bảng hoặc collection.
