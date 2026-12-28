# Plan SP-22/data_filter_sort (R12)

> **Đã chuyển sang sprint-23 (2026-12-17). Không làm trong sprint-22.** Kiểm lại với code lúc đó trước khi dùng: vị trí, symbol, kiểu giao diện, số file trong hợp đồng. Bổ sung tài liệu, rà soát tràn chữ và quy tắc nút bật chế độ (`variant="filled"` khi bật) cho khung Filter & Sort.

- Câu trả lời liên quan: Q3=A, Q12=C (Builder và ô gõ, có nút chuyển)
- Hợp đồng dùng chung cần đọc thêm: `plan.md` mục 4 (kiểu nút thanh công cụ)

## Thứ tự chạy
- Tuần tự toàn bộ: N1 → N2 → rust-tester → B1 → sinh bindings → go-tester → F1 → F2 → react-tester

## Hiện trạng và bảng tác động
Căn cứ: `investigation/R10-R12.md` mục R12; `investigation/bs-4.md` mục 6. Thanh công cụ tab Data đã là nút icon; parser mongosh đã trả `Bson`/`Document` (`shell.rs`).

| Symbol bị sửa | Vị trí | Loại thay đổi | Rủi ro | RG | Nơi gọi / test |
|---|---|---|---|---|---|
| `TableRowsParams` | `rust/src/protocol/mod.rs:139-146` | thêm field tuỳ chọn | low | RG-N2-01 | R10-R12.md |
| `table_rows` × 5 driver, `table_sql` + `PagedTable` (SQLite) | `sqlite/actor.rs:573-600`, `postgres/actor.rs:524-558`, `mysql/actor.rs:440-483`, `sqlserver/actor.rs:561-600`, `mongodb/actor.rs:311-340` | dựng câu lệnh | high | RG-N2-01, RG-N2-02 | R10-R12.md |
| `is_binary`, `is_integer`, `integral_text`, `is_canonical_number`, `decode_hex` | `rust/src/drivers/commit.rs:88-169` | chỉ đổi `pub(super)` | low | RG-N1-01 | R10-R12.md |
| `OpenTableRowsInput`, `tableRowsParams`, `openTableRows` | `models/db/query_input.go:29-36`, `internal/modules/db/submodule_query_mng.go:32-38,238-264` | thêm field | low | RG-B1-01 | R10-R12.md |
| `openTableRows` (FE), `useTableRows` | `pages/sql/utils/dbObjectSource.ts:338`, `pages/sql/hooks/useTableRows.ts` | hành vi tải | high | RG-F1-01 | bs-4 mục 6 |
| `TableDataView` | `pages/sql/components/tableStructure/TableDataView.tsx` | thêm nút, khung, trạng thái | medium | RG-F2-01 | R10-R12.md |

## Quyết định kỹ thuật
- `execute` không nhận tham số bind (bs-4 mục 6) và tab Data dùng chung đường đọc trang với nó, nên giá trị của Builder được ghi thành literal theo từng DB bằng một hàm duy nhất, có test tấn công cho từng dialect. Tên cột phải có thật trong bảng rồi mới `quote_ident`.
- Điều kiện gõ tay (text) là biểu thức của chính người dùng trên DB của họ, nhưng phải luôn là **một** câu `SELECT`: tách token bằng `sqlparser` theo dialect và từ chối `;`, chú thích, nháy chưa đóng, ngoặc không cân bằng hoặc đóng quá tay. `WHERE` đặt trong ngoặc ở dòng riêng. `ORDER BY` phải phân tích trọn vẹn thành danh sách biểu thức sắp xếp, vì T-SQL cho nối câu thứ hai không cần `;`.
- Hai chế độ giữ nội dung riêng, không chuyển đổi qua lại; Apply dùng chế độ đang hiện.
- "Rỗng" trong Builder nghĩa là `NULL`. Giá trị để trống với toán tử so sánh là chuỗi rỗng `''`.
- MongoDB chỉ có ô gõ document (R12); không có Builder và nút chuyển. Redis không có tab Data.
- Câu mới chạy trên cùng connection nên cursor của dữ liệu đang hiện mất ngay khi Apply. Nếu Apply lỗi hoặc bị huỷ, các hàng đã tải vẫn giữ, nhưng không tải thêm được tới khi Refresh; UI nói rõ điều này.
- SQLite đọc trang sau bằng `LIMIT … OFFSET`, nên khi có sắp xếp phải thêm khoá phụ để thứ tự không đổi giữa các trang.

## Hợp đồng giữa các lớp
### Rust ↔ Go
`tableRows` thêm `filter` (tuỳ chọn; thiếu thì như cũ):
```json
{"connId":1,"schema":"public","table":"orders","pageSize":10000,"maxPageBytes":16777216,
 "filter":{"mode":"builder",
           "conditions":[{"column":"age","op":"gt","value":"30"},{"column":"note","op":"isNull"}],
           "sorts":[{"column":"name","desc":true}]}}
```
```json
{"filter":{"mode":"text","where":"age > 30 AND name LIKE 'A%'","orderBy":"name DESC"}}
```
- `op`: `eq`, `ne`, `gt`, `ge`, `lt`, `le`, `contains`, `isNull`, `isNotNull`.
- MongoDB chỉ nhận `"mode":"text"`: `where` là document filter, `orderBy` là document sort; `builder` → `invalidRequest`.
- Response không đổi. Lỗi điều kiện: `sqlError` với câu bắt đầu `invalid WHERE: `, `invalid ORDER BY: `, `invalid filter: `, `invalid sort: ` hoặc `unknown column <tên>` → Go DBE006 kèm chi tiết. Lỗi do DB trả về đi đường `sqlError` sẵn có.

### Go ↔ Frontend (binding, model, event)
`models/db/query_input.go`, re-export ở `models/alias.go`:
```go
type TableFilterCondition struct {
	Column string `json:"column"`
	Op     string `json:"op"`
	Value  string `json:"value,omitempty"`
}
type TableSort struct {
	Column string `json:"column"`
	Desc   bool   `json:"desc,omitempty"`
}
type TableFilter struct {
	Mode       string                 `json:"mode"` // builder | text
	Conditions []TableFilterCondition `json:"conditions,omitempty"`
	Sorts      []TableSort            `json:"sorts,omitempty"`
	Where      string                 `json:"where,omitempty"`
	OrderBy    string                 `json:"orderBy,omitempty"`
}
```
`OpenTableRowsInput` thêm ``Filter *TableFilter `json:"filter,omitempty"` ``; `tableRowsParams` thêm cùng field.

### Key i18n mới
Namespace `tableStructure`:
| Key | en | Placeholder |
|---|---|---|
| `filter.toggle` | Filter & Sort | |
| `filter.toggleActive` | Filter & Sort (a filter is applied) | |
| `filter.modeLabel` | Input mode | |
| `filter.modeBuilder` | Builder | |
| `filter.modeText` | Text | |
| `filter.filterTitle` | Filter | |
| `filter.sortTitle` | Sort | |
| `filter.addCondition` | Add condition | |
| `filter.addSort` | Add sort column | |
| `filter.remove` | Remove | |
| `filter.column` | Column | |
| `filter.operator` | Operator | |
| `filter.value` | Value | |
| `filter.op.contains` | contains | |
| `filter.op.isNull` | is empty (NULL) | |
| `filter.op.isNotNull` | is not empty | |
| `filter.asc` | Ascending | |
| `filter.desc` | Descending | |
| `filter.wherePlaceholder` | age > 30 AND name LIKE 'A%' | |
| `filter.orderByPlaceholder` | name DESC, id | |
| `filter.mongoFilterPlaceholder` | { age: { $gt: 30 } } | |
| `filter.mongoSortPlaceholder` | { name: 1 } | |
| `filter.apply` | Apply | |
| `filter.cancel` | Cancel | |
| `filter.clear` | Clear | |
| `filter.noMatch` | No rows match the filter. | |
| `filter.cursorLost` | The remaining rows can no longer be loaded. Refresh to read them. | |

Toán tử `=`, `≠`, `>`, `≥`, `<`, `≤` hiện bằng ký hiệu, không dịch.

## Task native (rust-native)
### N1: Dựng mệnh đề lọc, sắp xếp cho DB SQL (R12)
- Mục tiêu: một module sinh phần đuôi câu lệnh an toàn cho 4 dialect.
- File: `rust/src/drivers/table_filter.rs` (tạo), `rust/src/drivers/mod.rs`, `rust/src/drivers/commit.rs`, `rust/src/protocol/mod.rs` (sửa)
- Bước thực hiện:
  1. `protocol`: `TableFilter`, `FilterCondition`, `SortColumn` theo JSON trên; `TableRowsParams` thêm `#[serde(default)] pub filter: Option<TableFilter>`.
  2. `commit.rs`: các hàm nêu ở bảng tác động thành `pub(super)`, không sửa thân.
  3. `table_filter.rs`:
     ```rust
     /// Phần đuôi của `SELECT * FROM <table>`: rỗng, hoặc bắt đầu bằng " WHERE"/" ORDER BY".
     pub(super) fn suffix(dialect: Dialect, quote: fn(&str) -> String, filter: &TableFilter, columns: &[ColumnInfo]) -> DbResult<String>;
     pub(super) fn needs_columns(filter: &TableFilter) -> bool; // builder có điều kiện hoặc sắp xếp
     ```
  4. Builder: các điều kiện nối `AND`. Cột không có trong `columns` → `unknown column`. `eq/ne/gt/ge/lt/le` → `<cột> <toán tử> <literal>`; `isNull/isNotNull` → `IS NULL`/`IS NOT NULL`.
  5. Literal (giá trị có ký tự NUL → lỗi `invalid WHERE: value contains a NUL character`):

     | Dialect | Chữ, ngày, số | Cột nhị phân (nhập hex) |
     |---|---|---|
     | PostgreSQL | `E'…'`, gấp đôi `\` và `'` | `'\x…'` |
     | MySQL, MariaDB | `_utf8mb4 x'<hex của UTF-8>'` | `x'…'` |
     | SQL Server | `N'…'`, gấp đôi `'` | `0x…` |
     | SQLite | `'…'`, gấp đôi `'`; cột không khai kiểu mà giá trị là số chuẩn → `CAST('…' AS NUMERIC)` | `x'…'` |

     Cột số ở MySQL: giá trị là số chuẩn (`is_canonical_number`) thì ghi số trần, vì so sánh số với chuỗi ép qua Double và mất chính xác. Giá trị không phải số trên cột số để DB tự báo lỗi hoặc tự ép. Hex sai → `invalid WHERE: <cột> expects hexadecimal data`.
  6. `contains`: thoát `!`, `%`, `_` (SQL Server thêm `[`) bằng `!`, rồi `LIKE '%…%' ESCAPE '!'`. Vế trái: PostgreSQL `CAST(c AS text) ILIKE`; MySQL `CAST(c AS CHAR) LIKE`; SQL Server `CAST(c AS nvarchar(max)) LIKE`; SQLite `c LIKE`. Cột nhị phân → `invalid WHERE: contains is not supported for binary column <tên>`.
  7. Text: cắt khoảng trắng; rỗng thì không có mệnh đề. `WHERE`: token hoá bằng `Tokenizer` của `sqlparser` (`with_unescape(false)`) theo dialect; lỗi token hoá, token `;`, token chú thích, ngoặc âm hoặc không cân bằng → `invalid WHERE: <lý do>`. Ghép ` WHERE (\n<where>\n)`.
  8. `ORDER BY`: cùng kiểm token, rồi `Parser::parse_comma_separated(Parser::parse_order_by_expr)` và phải tới `EOF`; còn token → `invalid ORDER BY: unexpected <token>`. Ghép ` ORDER BY <orderBy>` bằng chữ gốc của người dùng.
  9. Câu hoàn chỉnh đi qua `split_sql` sẵn có phải cho đúng một câu; nếu không → `invalid WHERE: only one expression is allowed`.
- Dùng lại: `Dialect`, hàm kiểm kiểu ở `commit.rs`, `quote_ident` từng driver.
- Tiêu chí xong: mọi case tấn công ở "Case mới" bị từ chối hoặc trở thành dữ liệu, không chạy câu thứ hai.

### N2: Nối vào năm driver (R12)
- Mục tiêu: `tableRows` áp dụng `filter`.
- File (sửa): `rust/src/drivers/{sqlite,postgres,mysql,sqlserver,mongodb}/actor.rs`, `rust/src/drivers/mongodb/shell.rs`, `rust/README.md`
- Bước thực hiện:
  1. Bốn driver SQL: sau khi kiểm bảng tồn tại, `needs_columns` thì gọi `schema::table_info` lấy cột; nối `suffix(…)` vào câu `SELECT`. Không có filter thì đường đi và câu lệnh y như cũ.
  2. SQLite: `PagedTable.base_sql` chứa cả phần lọc, sắp xếp. Có sắp xếp thì nối thêm khoá phụ: các cột khoá chính; không có thì `rowid` nếu là bảng có rowid; view thì không thêm.
  3. MongoDB: `shell.rs` thêm `pub fn parse_document(text: &str) -> Result<Document, ShellError>`: bỏ khoảng trắng và chú thích, phải bắt đầu bằng `{`, đọc một object, sau nó chỉ còn khoảng trắng hoặc chú thích; sai thì lỗi kèm vị trí. `actor::table_rows` dựng lệnh `find` dạng `Document` với `filter`, `sort` khi ô không rỗng. `execute` hiện nhận chữ: tách phần chạy một `Command` đã dựng thành hàm nhận `Command`, `table_rows` gọi thẳng hàm đó, không đổi document thành chữ rồi đọc lại.
  4. Lỗi Mongo: `invalid filter: <lý do> at line L column C`, tương tự `invalid sort:`.
  5. Huỷ giữa lúc lọc đi qua `CancelSignal` như cũ.
- Hành vi cũ phải giữ: RG-N2-01, RG-N2-02.
- Hiệu năng: không có filter thì không thêm truy vấn; có filter thì tối đa một lượt `table_info`.
- Phụ thuộc: N1.
- Tiêu chí xong: lọc, sắp xếp đúng trên cả 6 DB; đọc hết mọi trang đủ dòng, không trùng.

## Task backend (go-backend)
### B1: Chuyển `filter` xuống native (R12)
- Mục tiêu: `OpenTableRows` nhận điều kiện.
- File (sửa): `models/db/query_input.go`, `models/alias.go`, `internal/modules/db/submodule_query_mng.go`
- Bước thực hiện:
  1. Thêm struct, alias, field theo hợp đồng; `tableRowsParams{…}` dùng tên field thay cho literal theo vị trí.
  2. Truyền con trỏ `Filter` nguyên vẹn; không kiểm nội dung ở Go (Rust là nơi duy nhất kiểm).
  3. Log lỗi không ghi nội dung điều kiện (có thể chứa dữ liệu người dùng).
- Tiêu chí xong: không gửi `filter` thì JSON xuống Rust giống hệt trước.
- Cần sinh lại bindings: có | sqlc: không

## Task frontend (react-frontend)
### F1: Trạng thái lọc trong `useTableRows` (R12)
- Mục tiêu: mọi lượt đọc dùng cùng điều kiện; lỗi không làm mất dữ liệu đang hiện.
- File (sửa): `frontend/src/pages/sql/utils/dbObjectSource.ts`, `frontend/src/pages/sql/hooks/useTableRows.ts`
- Bước thực hiện:
  1. `openTableRows(tabId, ref, signal, filter?: TableFilter)`.
  2. Hook trả thêm: `applied: TableFilter | null`, `applying: boolean`, `cursorLost: boolean`, `apply(filter: TableFilter | null): Promise<boolean>`, `cancelApply()`.
  3. `apply`: huỷ `fetchRef` và lượt apply trước; `applying = true`; gọi `openTableRows` với filter mới. Thành công: thay `columns`, `columnTypes`, `rows`, `hasMore`, cursor, `applied`; `fetchAll = false`; trả `true`. Lỗi hoặc huỷ: giữ `rows`, `columns`, `applied`; nếu trước đó còn cursor thì cursor về `null`, `hasMore = false`, `cursorLost = true`; trả `false`. Kiểm `controller.signal.aborted` trước mọi `setState`.
  4. `refresh`, tải trang đầu, tải lại sau Commit dùng `applied` mới nhất qua ref; `refresh` đặt `cursorLost = false`.
  5. Đổi bảng (khoá đổi) hoặc unmount: huỷ apply, `applied = null`.
- Hành vi cũ phải giữ: RG-F1-01.
- Tiêu chí xong: lọc sai → toast lỗi, hàng cũ còn nguyên; Refresh, tải thêm, "Fetch all data", sau Commit đều giữ điều kiện.

### F2: Khung Filter & Sort (R12)
- Mục tiêu: nhập, áp dụng, xoá điều kiện.
- File: `frontend/src/pages/sql/components/tableStructure/DataFilterPanel.tsx` (tạo), `DataFilterPanel.module.css` (tạo), `frontend/src/pages/sql/components/tableStructure/TableDataView.tsx` (sửa), `frontend/src/locales/<7 ngôn ngữ>/pages/sql/tableStructure.json` (sửa)
- Bước thực hiện:
  1. `TableDataView`: nút `ActionIcon` icon `ListFilter` sau nút Refresh; `variant="filled"` khi khung mở. Khi `applied` khác `null`: `Indicator` chấm màu nhấn và tooltip `filter.toggleActive`, cả khi khung đóng.
  2. Khung nằm giữa thanh công cụ và lưới, nền `--ds-chrome`, viền dưới `--ds-hairline`, cao tối đa 14rem rồi cuộn dọc bên trong. Khung vẫn mount khi đóng (`display: none`) để giữ nội dung.
  3. DB SQL: `SegmentedControl` Builder/Text ở góc phải khung. Builder: mỗi điều kiện một hàng gồm `Combobox` cột (từ `columns`), `SelectInput` toán tử, `FieldInput` giá trị (khoá với hai toán tử rỗng), nút bỏ `ds-quiet`; mỗi cột sắp xếp một hàng gồm `Combobox` cột, `SegmentedControl` tăng/giảm, nút bỏ. Nút thêm ở cuối mỗi nhóm. Hàng chưa chọn cột bị bỏ qua khi Apply.
  4. Text: hai `Textarea` một dòng tự giãn tới 4 dòng, nhãn `WHERE` và `ORDER BY` (từ khoá SQL, không dịch), font đơn cách. MongoDB: hai ô này là Filter và Sort, không có nút chuyển.
  5. Hàng nút cuối khung bên phải: Clear (`ds-pill outline`), Apply (`ds-pill filled`). Đang chạy thì Apply thành Cancel gọi `cancelApply`. Enter trong ô một dòng của Builder, Ctrl+Enter trong ô gõ = Apply.
  6. Apply và Clear: `dirty` thì hỏi `C000014`; từ chối thì dừng. Chỉ `rollback()` và bỏ chọn **sau khi** `apply` trả `true`. Điều kiện rỗng hoàn toàn → `apply(null)`. Clear xoá nội dung của cả hai chế độ và gọi `apply(null)` khi đang có `applied`.
  7. Lưới nhận lớp mờ `inert` khi `applying`, giống lúc Commit; không thay cả màn bằng Loader.
  8. 0 dòng khi có `applied`: lưới SQL vẫn hiện tiêu đề cột, phía dưới là `EmptyState` `filter.noMatch`; MongoDB chỉ hiện `EmptyState`.
  9. `cursorLost`: `WarningIcon` cạnh số dòng đã tải với tooltip `filter.cursorLost`; checkbox "Fetch all data" khoá.
- Dùng lại: `Combobox`, `SelectInput`, `FieldInput`, `SegmentedControl`, `EmptyState`, `WarningIcon`, `ConfirmModal`.
- Hiệu năng: state của khung nằm trong `DataFilterPanel` (`memo`), gõ không render lại lưới.
- Hành vi cũ phải giữ: RG-F2-01.
- Không được làm: sắp xếp khi bấm tiêu đề cột; lưu điều kiện vào tab.
- 3 cỡ giao diện: hàng Builder dùng grid `minmax(8rem,14rem) minmax(7rem,10rem) minmax(8rem,1fr) 2.125rem`; vùng hẹp hơn 30rem thì ô giá trị xuống dòng dưới.
- Tiêu chí xong: đủ các thao tác ở bảng Verify.

## Test
### Case mới
| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|
| N1 | rust-tester | `suffix` builder × 4 dialect | mỗi `op`; giá trị `'`, `''`, `\'`, `\\`, `"; DROP TABLE t; --`, `%_[!`, emoji, NUL, 1 MB; tên cột chứa dấu quote; cột lạ; cột nhị phân |
| N1 | rust-tester | `suffix` text × 4 dialect | `1=1; DROP TABLE t`, `1=1) OR (1=1`, `1=1 --`, `/* x`, `'abc`, `((1=1)`, `a = ';'` (hợp lệ), rỗng; ORDER BY `a DESC, b`, `a; SELECT 1`, `a SELECT 1`, `a) --`, `1 OFFSET 5 ROWS` |
| N2 | rust-tester | `tableRows` 4 DB SQL, SQLite | kết quả so với câu viết tay; 3 trang có sắp xếp trùng giá trị → đủ dòng, không trùng; view; bảng `WITHOUT ROWID` |
| N2 | rust-tester | `parse_document`, Mongo | `{}`, `{a: ObjectId("…")}`, `{d: {$gte: ISODate("…")}}`, rỗng, `{a:1} x`, `[1]`, `db.t.find()` → đúng hoặc lỗi kèm vị trí; `builder` → `invalidRequest` |
| N2 | rust-tester | huỷ | lọc chậm rồi `cancel` → `cancelled`, connection dùng tiếp được |
| B1 | go-tester | `module.OpenTableRows` | SQLite: có filter; điều kiện sai → DBE006 kèm chi tiết; ctx huỷ → im lặng |
| F1 | react-tester | `useTableRows` | apply thành công, lỗi, huỷ, apply chồng, đổi bảng khi đang apply, refresh giữ điều kiện |
| F2 | react-tester | `DataFilterPanel`, `TableDataView` | thêm/bỏ hàng, chuyển chế độ giữ nội dung, Enter, Clear, dirty rồi từ chối/đồng ý, 0 dòng, `cursorLost`, chỉ báo khi khung đóng |

### Test hồi quy
| Mã | Tester | Đối tượng (qua nơi gọi) | Chuẩn bị | Thao tác (hành vi cũ) | Mong đợi cũ |
|---|---|---|---|---|---|
| RG-N1-01 | rust-tester | `commit::plan` | `rust/tests/*_commit.rs` | chạy | đạt nguyên trạng |
| RG-N2-01 | rust-tester | `tableRows` không `filter` | 5 DB | mở, đọc hết, huỷ, bảng không tồn tại | như cũ, `tableNotFound` |
| RG-N2-02 | rust-tester | `execute` MongoDB | `rust/tests/mongo*.rs` | chạy | như cũ |
| RG-B1-01 | go-tester | `module.OpenTableRows`, `FetchRows` | SQLite 25.000 dòng | mở, tải thêm | như cũ; JSON không có `filter` |
| RG-F1-01 | react-tester | `useTableRows` | test sẵn có | tải thêm, fetch all, refresh, lỗi | như cũ |
| RG-F2-01 | react-tester | `TableDataView` | dirty, read-only, Mongo | Commit, Rollback, Refresh | như cũ |

- Test cũ phải pass nguyên trạng: `rust/tests/**`, `useTableRows.test.tsx`, `dbObjectSource.test.ts`, `TableDataView.test.tsx`, `useTableEdits.test.ts`.
- Test cũ được phép sửa theo plan: case đếm chính xác tham số gọi của `openTableRows` (thêm tham số thứ tư).

## Checklist verifier
- [ ] `cargo test` với Docker `db`, `mssql`, `S3B_REQUIRE_DB=1`; package Go `internal/modules/db`.
- [ ] binding `TableFilter`, `TableFilterCondition`, `TableSort`.
- [ ] Đo mở bảng PostgreSQL 10.000 dòng không filter trước/sau: `elapsedMs` không tăng quá 5%.
- [ ] coverage include: `useTableRows.ts`, `dbObjectSource.ts`, `DataFilterPanel.tsx`, `TableDataView.tsx`.

## Verify Playwright
| Case | Yêu cầu | Thao tác chính → kết quả phải thấy | Cách chạy | Docker profile |
|---|---|---|---|---|
| VF-DFS-01 | R12 | PostgreSQL: Builder hai điều kiện, sắp giảm hai cột, Apply → đúng hàng trên toàn bảng (bảng lớn hơn một trang) | auto-ui | `db` |
| VF-DFS-02 | R12 | Chuyển sang Text, gõ WHERE và ORDER BY → đúng; chuyển lại Builder → nội dung cũ còn | auto-ui | `db` |
| VF-DFS-03 | R12 | Gõ `1=1; DROP TABLE t` và `age >` → toast lỗi rõ, hàng và chữ đã nhập còn nguyên, bảng còn | auto-ui | `db` |
| VF-DFS-04 | R12 | MongoDB: filter `{ _id: ObjectId("…") }`, sort `{ name: -1 }` → đúng document | auto-ui | `db` |
| VF-DFS-05 | R12 | Lọc không khớp → vẫn thấy tên cột và dòng báo rỗng; đóng khung → nút vẫn có chấm; Clear → đủ dữ liệu | auto-ui | `db` |
| VF-DFS-06 | R12 | Đang lọc: sửa một ô, Commit → đúng hàng trong DB, điều kiện còn; sửa rồi Apply → hỏi xác nhận | auto-ui | `db` |
| VF-DFS-07 | R12 | `pg_sleep(30) IS NOT NULL`, Apply rồi Cancel → dừng ngay, hàng cũ còn | auto-ui | `db` |
| VF-DFS-08 | R12 | MySQL, MariaDB, SQL Server, SQLite: một điều kiện `contains` và một sắp xếp → đúng | auto-ui | `db`, `mssql` |

## Checklist review
- [ ] bất biến: mọi literal đi qua một hàm; không `format!` giá trị người dùng ở nơi khác; tên cột luôn kiểm rồi quote.
- [ ] không đường nào chạy được câu thứ hai; `ORDER BY` phải hết token.
- [ ] mọi `setState` sau `await` kiểm `aborted`; thay đổi chưa Commit chỉ mất khi Apply thành công.
- [ ] không được đổi: luồng Commit, `execute` của tab SQL, hành vi click tiêu đề cột.

## Tiêu chí xong của branch
- [ ] Lọc và sắp xếp chạy ở DB trên toàn bảng cho 6 loại DB, bằng Builder và bằng ô gõ (Mongo bằng document).
- [ ] Điều kiện sai, huỷ, 0 dòng, thay đổi chưa Commit đều xử lý đúng như bảng Verify.
