# Plan SP-23/data_filter_sort (R12)

- Câu trả lời liên quan: sprint-22 Q3 = A, Q12 = C (Builder và ô gõ, có nút chuyển); sprint-23 Q7 = A (branch riêng), Q8 = B (Builder chọn AND hoặc OR).
- Hợp đồng dùng chung cần đọc thêm: không có. Viết tắt: `sql/` = `frontend/src/pages/sql/`.

## Thứ tự chạy
Tuần tự: N1 → N2 → B1 → sinh bindings → F1 → F2. Mỗi task: tester viết test trước (fail), agent code làm cho pass.

## Hiện trạng và bảng tác động
Căn cứ: `investigation.md` phần R12 và §9.

| Symbol bị sửa | Vị trí | Loại thay đổi | Rủi ro | RG | Nơi gọi / test |
|---|---|---|---|---|---|
| `TableRowsParams` | `rust/src/protocol/mod.rs:141-147` | thêm field tuỳ chọn | thấp | RG-N2-01 | ~23 file test Rust dùng `tableRows` |
| `table_rows` × 5 driver | `rust/src/drivers/actor.rs:138`, `rust/src/dispatch.rs:147-152`; `sqlite/actor.rs:196-203,694-741`, `postgres/actor.rs:540,682-717`, `mysql/actor.rs:389,557-585`, `sqlserver/actor.rs:450,629-655`, `mongodb/actor.rs:272,327-357` | dựng câu lệnh | cao | RG-N2-01, RG-N2-02 | investigation, phần R12 |
| `Param`, `is_integer`, `is_canonical_number`, `pg_cast_type`, `decode_hex` | `rust/src/drivers/commit.rs:25-31,98,125,150,169` | chỉ đổi thành `pub(super)` | thấp | RG-N1-01 | `commit::plan` |
| `OpenTableRowsInput`, `tableRowsParams`, `openTableRows` | `models/db/query_input.go:32-39`, `internal/modules/db/submodule_query_mng.go:33-39,290-315` | thêm field | thấp | RG-B1-01 | investigation, phần R12 |
| `openTableRows` (FE), `useTableRows` | `sql/utils/dbObjectSource.ts:343-354`, `sql/hooks/useTableRows.ts:22-171` | hành vi tải | cao | RG-F1-01 | investigation, phần R12 |
| `TableDataView` | `sql/components/tableStructure/TableDataView.tsx:34-280` | thêm nút, khung, trạng thái | vừa | RG-F2-01 | investigation, phần R12 |

File bị ảnh hưởng không sửa: `useTableEdits`, `dataGrid`, `mongoView` phủ bởi RG-F2-01; `TableStructureDetail` (:143, đổi tab con) phủ bởi case F2 "đổi tab con".

## Quyết định kỹ thuật
1. `execute` không nhận tham số bind và tab Data dùng chung đường đọc trang với nó, nên giá trị Builder được ghi thành literal theo từng DB bằng **một** hàm, có test tấn công cho từng dialect. Tên cột phải có thật trong bảng rồi mới `quote_ident`.
2. Điều kiện gõ tay phải luôn cho ra **một** câu `SELECT`: tách token bằng `sqlparser` theo dialect, từ chối `;`, chú thích, nháy chưa đóng, ngoặc lệch. `ORDER BY` phải phân tích trọn vẹn, vì T-SQL nối được câu thứ hai không cần `;`.
3. Builder nối mọi điều kiện bằng một phép duy nhất: AND (mặc định) hoặc OR; không có nhóm lồng nhau. Mỗi điều kiện và cả nhóm đều trong ngoặc.
4. Hai chế độ giữ nội dung riêng, không chuyển đổi qua lại; Apply dùng chế độ đang hiện.
5. "Rỗng" trong Builder là `NULL`; giá trị để trống với toán tử so sánh là chuỗi rỗng.
6. MongoDB chỉ có ô gõ document, không có Builder. Redis không có tab Data.
7. Apply làm mất cursor đang mở (cùng kết nối). Apply lỗi hoặc bị huỷ: hàng đã tải vẫn giữ nhưng không tải thêm được tới khi Refresh; UI nói rõ.
8. SQLite đọc trang sau bằng `LIMIT/OFFSET`, nên khi có sắp xếp phải thêm khoá phụ để thứ tự ổn định giữa các trang.

## Hợp đồng giữa các lớp
### Rust ↔ Go
`tableRows` thêm `filter` (thiếu hoặc null thì như cũ):
```json
{"connId":1,"schema":"public","table":"orders","pageSize":10000,"maxPageBytes":16777216,
 "filter":{"mode":"builder","join":"or",
           "conditions":[{"column":"age","op":"gt","value":"30"},{"column":"note","op":"isNull"}],
           "sorts":[{"column":"name","desc":true}]}}
```
```json
{"filter":{"mode":"text","where":"age > 30 AND name LIKE 'A%'","orderBy":"name DESC"}}
```
- `join`: `and` | `or`; thiếu → `and`; giá trị khác → `invalidRequest`.
- `op`: `eq`, `ne`, `gt`, `ge`, `lt`, `le`, `contains`, `isNull`, `isNotNull`.
- MongoDB chỉ nhận `"mode":"text"`: `where` là document filter, `orderBy` là document sort; `builder` → `invalidRequest`.
- Response không đổi. Lỗi điều kiện: `sqlError` với câu bắt đầu `invalid WHERE: `, `invalid ORDER BY: `, `invalid filter: `, `invalid sort: ` hoặc `unknown column <tên>` → DBE006 kèm chi tiết. Lỗi do DB trả về đi đường `sqlError` sẵn có. Không có message code mới.

### Go ↔ Frontend (binding, model, event)
`models/db/query_input.go`, alias ở `models/alias.go`:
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
	Mode       string                 `json:"mode"`           // builder | text
	Join       string                 `json:"join,omitempty"` // and | or; rỗng: and
	Conditions []TableFilterCondition `json:"conditions,omitempty"`
	Sorts      []TableSort            `json:"sorts,omitempty"`
	Where      string                 `json:"where,omitempty"`
	OrderBy    string                 `json:"orderBy,omitempty"`
}
```
`OpenTableRowsInput` thêm ``Filter *TableFilter `json:"filter,omitempty"` ``; `tableRowsParams` thêm cùng field. Handler `OpenTableRows` giữ tên và chữ ký, FE gọi từ `@wails/S3Browser/internal/handlers/dbhandler`; type TS `TableFilter` nhập từ cùng module model với `OpenTableRowsInput`. Không có event mới.

### Key i18n mới
Namespace `tableStructure`:
| Key | en | Placeholder |
|---|---|---|
| `filter.toggle` | Filter & Sort | |
| `filter.toggleActive` | Filter & Sort (a filter is applied) | |
| `filter.modeLabel` | Input mode | |
| `filter.modeBuilder` | Builder | |
| `filter.modeText` | Text | |
| `filter.joinLabel` | Combine conditions with | |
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

Ký hiệu `=`, `≠`, `>`, `≥`, `<`, `≤` và chữ `AND`, `OR`, `WHERE`, `ORDER BY` không dịch.

## Task native (rust-native)
### N1 — Dựng mệnh đề lọc, sắp xếp cho DB SQL (R12)
- **Mục tiêu**: một module sinh phần đuôi câu lệnh an toàn cho 4 dialect.
- **File**: `rust/src/drivers/table_filter.rs` (tạo); `rust/src/drivers/mod.rs`, `rust/src/drivers/commit.rs`, `rust/src/protocol/mod.rs` (sửa).
- **Dùng lại**: `Dialect`, các hàm kiểm kiểu ở `commit.rs`, `quote_ident` từng driver, `split_sql`.
- **Bước thực hiện**:
  1. `protocol/mod.rs`: `TableFilter`, `FilterJoin` (`and` mặc định, `or`), `FilterCondition`, `SortColumn` theo JSON trên; `TableRowsParams` thêm `#[serde(default)] pub filter: Option<TableFilter>`.
  2. `commit.rs`: các hàm ở bảng tác động thành `pub(super)`, không sửa thân.
  3. `table_filter.rs`:
     ```rust
     /// Phần đuôi của `SELECT * FROM <table>`: rỗng, hoặc bắt đầu bằng " WHERE"/" ORDER BY".
     pub(super) fn suffix(dialect: Dialect, quote: fn(&str) -> String, filter: &TableFilter, columns: &[ColumnInfo]) -> DbResult<String>;
     pub(super) fn needs_columns(filter: &TableFilter) -> bool; // builder có điều kiện hoặc sắp xếp
     ```
  4. Builder: mỗi điều kiện trong ngoặc, nối bằng ` AND ` hoặc ` OR ` theo `join`, cả nhóm trong ngoặc: ` WHERE ((a) OR (b))`. Cột không có trong `columns` → `unknown column <tên>`. So sánh → `<cột> <toán tử> <literal>`; `isNull`/`isNotNull` → `IS NULL`/`IS NOT NULL`. Sắp xếp → `<cột> ASC|DESC` nối dấu phẩy.
  5. Literal (giá trị có ký tự NUL → `invalid WHERE: value contains a NUL character`):

     | Dialect | Chữ, ngày, số | Cột nhị phân (nhập hex) |
     |---|---|---|
     | PostgreSQL | `E'…'`, gấp đôi `\` và `'` | `'\x…'` |
     | MySQL, MariaDB | `_utf8mb4 x'<hex của UTF-8>'` | `x'…'` |
     | SQL Server | `N'…'`, gấp đôi `'` | `0x…` |
     | SQLite | `'…'`, gấp đôi `'`; cột không khai kiểu mà giá trị là số chuẩn → `CAST('…' AS NUMERIC)` | `x'…'` |

     Cột số ở MySQL: giá trị là số chuẩn (`is_canonical_number`) thì ghi số trần, vì so số với chuỗi đi qua Double và mất chính xác. Giá trị không phải số trên cột số: để DB tự xử lý. Hex sai → `invalid WHERE: <cột> expects hexadecimal data`.
  6. `contains`: thoát `!`, `%`, `_` (SQL Server thêm `[`) bằng `!`, rồi `LIKE '%…%' ESCAPE '!'`. Vế trái: PostgreSQL `CAST(c AS text) ILIKE`; MySQL `CAST(c AS CHAR) LIKE`; SQL Server `CAST(c AS nvarchar(max)) LIKE`; SQLite `c LIKE`. Cột nhị phân → `invalid WHERE: contains is not supported for binary column <tên>`.
  7. Text `WHERE`: cắt khoảng trắng, rỗng thì không có mệnh đề. Token hoá bằng `Tokenizer` của `sqlparser` (`with_unescape(false)`); lỗi token, token `;`, chú thích, ngoặc âm hoặc lệch → `invalid WHERE: <lý do>`. Ghép ` WHERE (\n<where>\n)`.
  8. Text `ORDER BY`: cùng kiểm token, rồi `Parser::parse_comma_separated(Parser::parse_order_by_expr)` phải tới `EOF`; còn token → `invalid ORDER BY: unexpected <token>`. Ghép bằng chữ gốc của người dùng.
  9. Câu hoàn chỉnh qua `split_sql` phải cho đúng một câu; không → `invalid WHERE: only one expression is allowed`.
- **Hành vi cũ phải giữ**: RG-N1-01.
- **Không được làm**: thêm crate; nhóm điều kiện lồng nhau.
- **Test**: rust-tester, bước 1–9 (bảng dưới).
- **Tiêu chí xong**: `suffix`, `needs_columns`; mọi case tấn công bị từ chối hoặc thành dữ liệu.

### N2 — Nối vào năm driver (R12)
- **Mục tiêu**: `tableRows` áp dụng `filter`.
- **File (sửa)**: `rust/src/dispatch.rs`, `rust/src/drivers/actor.rs`, `rust/src/drivers/{sqlite,postgres,mysql,sqlserver,mongodb}/actor.rs`, `rust/src/drivers/mongodb/shell.rs`, `rust/README.md`.
- **Bước thực hiện**:
  1. `dispatch.rs`, trait `table_rows`: chuyển `filter` xuống driver.
  2. Bốn driver SQL: sau khi kiểm bảng tồn tại, `needs_columns` thì lấy cột bằng `schema::table_info`; nối `suffix` vào câu `SELECT`. Không có filter thì câu lệnh y như cũ.
  3. SQLite: câu gốc dùng để đọc trang chứa cả phần lọc và sắp xếp. Có sắp xếp thì nối khoá phụ: các cột khoá chính; không có khoá chính thì `rowid` với bảng có rowid; view thì không thêm.
  4. MongoDB: `shell.rs` thêm `pub fn parse_document(text: &str) -> Res<Document>`, dựng trên `parse_one` (:92): bỏ khoảng trắng và chú thích, phải bắt đầu bằng `{`, sau document chỉ còn khoảng trắng hoặc chú thích. `table_rows` dựng lệnh `find` dạng `Document` với `filter`, `sort` khi ô không rỗng và chạy thẳng, không đổi document thành chữ rồi đọc lại.
  5. Lỗi MongoDB: `invalid filter: <lý do> at line L column C`; ô sort dùng tiền tố `invalid sort: `. `builder` → `invalidRequest`.
  6. Huỷ khi đang lọc đi qua `CancelSignal` như cũ.
- **Hiệu năng**: PERF-N2-01: không filter → không thêm truy vấn, `elapsedMs` mở bảng 10.000 dòng tăng ≤ 5%; có filter → tối đa một lượt `table_info`.
- **Phụ thuộc**: N1. **Hành vi cũ phải giữ**: RG-N2-01, RG-N2-02.
- **Không được làm**: đổi `execute`.
- **Test**: rust-tester, bước 1–6.
- **Tiêu chí xong**: lọc, sắp xếp đúng trên 6 DB; đọc hết mọi trang đủ dòng, không trùng.

## Task backend (go-backend)
### B1 — Chuyển `filter` xuống native (R12)
- **File (sửa)**: `models/db/query_input.go`, `models/alias.go`, `internal/modules/db/submodule_query_mng.go`.
- **Bước thực hiện**:
  1. Struct, alias, field theo hợp đồng; `tableRowsParams{}` khởi tạo bằng tên field.
  2. `openTableRows` truyền con trỏ `Filter` nguyên vẹn, không kiểm nội dung (Rust là nơi duy nhất kiểm); lỗi điều kiện → DBE006 kèm chi tiết như lỗi SQL hiện có.
  3. Log lỗi không ghi nội dung điều kiện.
- **Phụ thuộc**: N2. **Hành vi cũ phải giữ**: RG-B1-01.
- **Test**: go-tester, bước 1–3.
- **Tiêu chí xong**: không gửi `filter` thì JSON xuống Rust giống hệt trước. Cần sinh lại bindings: có | sqlc: không.

## Task frontend (react-frontend)
### F1 — Trạng thái lọc trong `useTableRows` (R12)
- **File (sửa)**: `sql/utils/dbObjectSource.ts`, `sql/hooks/useTableRows.ts`.
- **Bước thực hiện**:
  1. `openTableRows(tabId, ref, signal, filter?: TableFilter)`.
  2. Hook trả thêm `applied: TableFilter | null`, `applying: boolean`, `cursorLost: boolean`, `apply(filter: TableFilter | null): Promise<boolean>`, `cancelApply()`.
  3. `apply`: huỷ lượt Fetch all và lượt apply trước, `applying = true`, gọi `openTableRows` với filter mới. Thành công → thay cột, kiểu cột, hàng, `hasMore`, cursor, `applied`; tắt Fetch all; trả `true`. Lỗi hoặc huỷ → giữ hàng, cột, `applied`; nếu trước đó còn cursor thì cursor null, `hasMore = false`, `cursorLost = true`; trả `false`. Kiểm `aborted` trước mọi lần ghi state.
  4. `refresh`, tải trang đầu, tải lại sau Commit dùng `applied` mới nhất qua ref; `refresh` đặt `cursorLost = false`.
  5. Đổi bảng hoặc unmount: huỷ apply, `applied = null`.
- **Phụ thuộc**: B1. **Hành vi cũ phải giữ**: RG-F1-01.
- **Không được làm**: để trang Fetch all về muộn nối vào kết quả lọc mới.
- **Test**: react-tester, bước 1–5.
- **Tiêu chí xong**: mọi case F1 pass.

### F2 — Khung Filter & Sort (R12)
- **File**: `sql/components/tableStructure/DataFilterPanel.tsx`, `sql/components/tableStructure/DataFilterPanel.module.css` (tạo); `sql/components/tableStructure/TableDataView.tsx`, `frontend/src/locales/{de,en,ja,ru,vi,zh-CN,zh-TW}/pages/sql/tableStructure.json` (sửa).
- **Dùng lại**: `Combobox`, `SelectInput`, `FieldInput`, `SegmentedControl` trong `components/inputs/`; `EmptyState`, `WarningIcon`, `ConfirmModal`.
- **Bước thực hiện**:
  1. `TableDataView`: `ActionIcon` icon `ListFilter` sau nút Refresh, `variant="filled"` khi khung mở. `applied` khác null: `Indicator` chấm màu nhấn và tooltip `filter.toggleActive`, cả khi khung đóng.
  2. Khung nằm giữa thanh công cụ và lưới, nền `--ds-chrome`, viền dưới `--ds-hairline`, cao tối đa 14rem rồi cuộn dọc bên trong. Đóng khung vẫn mount (`display: none`) để giữ nội dung.
  3. DB SQL: `SegmentedControl` Builder/Text ở góc phải khung. Mỗi điều kiện một hàng: `Combobox` cột, `SelectInput` toán tử, `FieldInput` giá trị (khoá với `isNull`, `isNotNull`), nút bỏ. Mỗi cột sắp xếp một hàng: `Combobox` cột, `SegmentedControl` tăng/giảm, nút bỏ. Nút thêm ở cuối mỗi nhóm. Hàng chưa chọn cột bị bỏ qua khi Apply.
  4. `SegmentedControl` `AND`/`OR` (`aria-label` `filter.joinLabel`) cạnh tiêu đề Filter, chỉ hiện khi có ≥ 2 hàng điều kiện; mặc định AND; lựa chọn được nhớ khi số hàng giảm rồi tăng lại. Gửi `join` khi có ≥ 2 điều kiện hợp lệ.
  5. Text: hai ô `FieldInput type="textarea"` tự giãn 1–4 dòng, nhãn `WHERE` và `ORDER BY`, font đơn cách. MongoDB: hai ô nhãn `filter.filterTitle`, `filter.sortTitle` với placeholder Mongo, không có nút chuyển.
  6. Hàng nút cuối khung bên phải: Clear (`ds-pill outline`), Apply (`ds-pill filled`). Khi `applying`, Apply thành Cancel gọi `cancelApply`. Enter trong ô Builder và Ctrl+Enter trong ô Text = Apply.
  7. Apply và Clear: có sửa đổi chưa Commit thì hỏi `C000014`; từ chối → dừng. Chỉ `rollback()` và bỏ chọn sau khi `apply` trả `true`. Điều kiện rỗng hoàn toàn → `apply(null)`. Clear xoá nội dung cả hai chế độ, và gọi `apply(null)` khi đang có `applied`.
  8. Lưới có lớp mờ `inert` khi `applying`, như lúc Commit; không thay cả màn bằng Loader.
  9. 0 dòng khi có `applied`: lưới SQL vẫn hiện tiêu đề cột, dưới là `EmptyState` `filter.noMatch`; MongoDB chỉ hiện `EmptyState`.
  10. `cursorLost`: `WarningIcon` cạnh số dòng đã tải, tooltip `filter.cursorLost`; ô "Fetch all data" khoá.
- **Hiệu năng**: PERF-F2-01: state nằm trong `DataFilterPanel` (memo); gõ 10 ký tự → lưới render lại 0 lần.
- **3 cỡ UI**: hàng Builder dùng grid `minmax(8rem,14rem) minmax(7rem,10rem) minmax(8rem,1fr) 2.125rem`; vùng hẹp hơn 30rem thì ô giá trị xuống dòng dưới; không chữ nào tràn ở 7 ngôn ngữ.
- **Phụ thuộc**: F1. **Hành vi cũ phải giữ**: RG-F2-01.
- **Không được làm**: sắp xếp khi bấm tiêu đề cột; lưu điều kiện vào tab hay đĩa.
- **Test**: react-tester, bước 1–10.
- **Tiêu chí xong**: `DataFilterPanel`; mọi key `filter.*`.

## Test
### Case mới
| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|
| N1 b1 | rust-tester | serde `TableFilter` | thiếu `filter` → None; thiếu `join` → and; `"xor"` → `invalidRequest` |
| N1 b2,4 | rust-tester | `suffix` builder × 4 dialect | mỗi `op`; 2 điều kiện AND → `((a) AND (b))`; 3 điều kiện OR → `((a) OR (b) OR (c))`; 1 điều kiện với `or` → một nhóm; cột lạ → `unknown column`; tên cột chứa dấu quote → được quote |
| N1 b5–6 | rust-tester | literal × 4 dialect | giá trị `'`, `''`, `\'`, `\\`, `"; DROP TABLE t; --`, `%_[!`, emoji, chuỗi 1 MB → dữ liệu nguyên văn; NUL, hex sai, `contains` trên cột nhị phân → đúng câu lỗi |
| N1 b7,9 | rust-tester | `suffix` text WHERE | `1=1; DROP TABLE t`, `1=1) OR (1=1`, `1=1 --`, `/* x`, `'abc`, `((1=1)` → `invalid WHERE: `; `a = ';'` → hợp lệ; rỗng → chuỗi rỗng |
| N1 b8 | rust-tester | `suffix` text ORDER BY | `a DESC, b` → hợp lệ; `a; SELECT 1`, `a SELECT 1`, `a) --`, `1 OFFSET 5 ROWS` → `invalid ORDER BY: ` |
| N2 b1–3 | rust-tester | `tableRows` PostgreSQL, MySQL, SQL Server, SQLite | kết quả AND và OR khớp câu viết tay; 3 trang có sắp xếp trùng giá trị → đủ dòng, không trùng; view; bảng `WITHOUT ROWID`; PERF-N2-01 |
| N2 b4–5 | rust-tester | `parse_document`, `tableRows` MongoDB | `{}`, `{a: ObjectId("…")}`, `{d: {$gte: ISODate("…")}}` → đúng; `{a:1} x`, `[1]`, `db.t.find()` → lỗi kèm vị trí; `builder` → `invalidRequest` |
| N2 b6 | rust-tester | huỷ | lọc chậm rồi huỷ, cả trong transaction và quá hạn chờ → lỗi huỷ, kết nối dùng tiếp được |
| B1 b1–3 | go-tester | `OpenTableRows` | SQLite có filter OR → đúng dòng; điều kiện sai → DBE006 kèm chi tiết; ctx huỷ → im lặng; log không chứa giá trị điều kiện |
| F1 b1–5 | react-tester | `useTableRows` | apply thành công; lỗi → hàng cũ còn, `cursorLost` true; huỷ; hai apply chồng → chỉ kết quả sau; đổi bảng khi đang apply → bỏ kết quả; refresh và sau Commit gửi `applied`; trang Fetch all về muộn → bỏ |
| F2 b1–3,5 | react-tester | `DataFilterPanel`, `TableDataView` | mở/đóng khung và chuyển chế độ giữ nội dung; thêm/bỏ hàng; hàng chưa chọn cột bị bỏ; MongoDB không có Builder; chấm báo khi khung đóng; đổi tab con rồi quay lại → `applied` và hàng khớp nhau |
| F2 b4 | react-tester | nút AND/OR | 1 hàng → ẩn; 2 hàng → hiện, AND; chọn OR, Apply → `join: 'or'`; bỏ còn 1 rồi thêm lại → vẫn OR |
| F2 b6–8 | react-tester | Apply, Clear, Cancel | Enter, Ctrl+Enter; có sửa đổi: từ chối → không gọi, đồng ý + lỗi → sửa đổi còn, đồng ý + thành công → rollback; Clear → `apply(null)`; lưới `inert` khi đang chạy; PERF-F2-01 |
| F2 b9–10 | react-tester | trạng thái | 0 dòng → tiêu đề cột và `filter.noMatch`; `cursorLost` → biểu tượng, Fetch all khoá |

### Test hồi quy
| Mã | Tester | Đối tượng (qua nơi gọi) | Chuẩn bị | Thao tác (hành vi cũ) | Mong đợi cũ |
|---|---|---|---|---|---|
| RG-N1-01 | rust-tester | `commit::plan` | `rust/tests/*_commit.rs` | chạy | pass nguyên trạng |
| RG-N2-01 | rust-tester | `tableRows` không `filter` | 5 DB | mở, đọc hết, huỷ, bảng không tồn tại | như cũ, `tableNotFound` |
| RG-N2-02 | rust-tester | `execute` MongoDB | `rust/tests/mongo*.rs` | chạy | như cũ |
| RG-B1-01 | go-tester | `OpenTableRows`, `FetchRows` | SQLite 25.000 dòng | mở, tải thêm | như cũ; JSON không có `filter` |
| RG-F1-01 | react-tester | `useTableRows` | nhiều trang | tải thêm, Fetch all, refresh, lỗi | như cũ |
| RG-F2-01 | react-tester | `TableDataView` | có sửa đổi, chỉ đọc, MongoDB, bảng rỗng | Commit, Rollback, Refresh | như cũ |

- Test cũ phải pass nguyên trạng: `rust/tests/**`, `TableDataView.test.tsx`, `useTableEdits.test.ts`.
- Test cũ được phép sửa theo plan: `dbObjectSource.test.ts`, `useTableRows.test.tsx`: chỉ case so chính xác tham số của `openTableRows`, thêm tham số thứ tư (R12).

## Checklist verifier
- [ ] `cargo test` với Docker `db`, `mssql`, `S3B_REQUIRE_DB=1`; `go test ./internal/modules/db/...`.
- [ ] Bindings có `TableFilter`, `TableFilterCondition`, `TableSort`.
- [ ] Log có `elapsedMs` mở bảng PostgreSQL 10.000 dòng không filter, trước và sau.
- [ ] Coverage include: `sql/hooks/useTableRows.ts`, `sql/utils/dbObjectSource.ts`, `sql/components/tableStructure/{DataFilterPanel,TableDataView}.tsx`.

## Verify Playwright
| Case | Yêu cầu | Thao tác chính → kết quả phải thấy | Cách chạy | Docker profile |
|---|---|---|---|---|
| VF-DFS-01 | R12 | PostgreSQL: Builder hai điều kiện AND, sắp giảm, Apply → đúng hàng trên toàn bảng (lớn hơn một trang); đổi sang OR, Apply → nhiều hàng hơn, đúng | auto-ui | db |
| VF-DFS-02 | R12 | Chuyển sang Text, gõ WHERE và ORDER BY → đúng; chuyển lại Builder → nội dung cũ còn | auto-ui | db |
| VF-DFS-03 | R12 | Gõ `1=1; DROP TABLE t`, rồi `age >` → toast lỗi rõ, hàng và chữ đã nhập còn, bảng còn | auto-ui | db |
| VF-DFS-04 | R12 | MongoDB: filter theo `ObjectId`, sort `{ name: -1 }` → đúng document | auto-ui | db |
| VF-DFS-05 | R12 | Lọc không khớp → vẫn thấy tên cột và dòng báo rỗng; đóng khung → nút vẫn có chấm; Clear → đủ dữ liệu | auto-ui | db |
| VF-DFS-06 | R12 | Đang lọc: sửa một ô, Commit → đúng hàng trong DB, điều kiện còn; sửa rồi Apply → hỏi xác nhận | auto-ui | db |
| VF-DFS-07 | R12 | `pg_sleep(30) IS NOT NULL`, Apply rồi Cancel → dừng ngay, hàng cũ còn | auto-ui | db |
| VF-DFS-08 | R12 | MySQL, MariaDB, SQL Server, SQLite: một `contains` và một sắp xếp → đúng | auto-ui | db, mssql |

## Checklist review
- Mọi literal đi qua một hàm; không `format!` giá trị người dùng ở nơi khác; tên cột luôn kiểm rồi quote.
- Không đường nào chạy được câu thứ hai; `ORDER BY` phải hết token.
- Mọi lần ghi state sau `await` kiểm `aborted`; sửa đổi chưa Commit chỉ mất khi Apply thành công.
- Không được đổi: luồng Commit, `execute` của tab SQL, hành vi bấm tiêu đề cột.

## Tiêu chí xong của branch
- Lọc và sắp xếp chạy ở DB trên toàn bảng cho 6 loại DB.
- Mọi case mới, RG và VF-DFS-01..08 đạt; `s3b-check verify` ĐẠT.
