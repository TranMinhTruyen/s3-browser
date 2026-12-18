# Plan SP-22/mongo_documents (R4, R13, R8: thanh công cụ tab Data và bỏ chọn)

- Câu trả lời liên quan: Q3=A, Q6=A, Q13=A
- Hợp đồng dùng chung cần đọc thêm: `plan.md` mục 4 (kiểu nút thanh công cụ)

## Thứ tự chạy
- Nhóm 1 (song song): N1 → N2 (rust-native → rust-tester) ‖ F1 → F2 → F3 (react-frontend → react-tester) — không đụng nhau vì phần Rust chỉ ở `rust/**`, phần F chỉ ở `frontend/src/**`; không đổi hợp đồng FFI, không sinh lại bindings. Trong mỗi chuỗi chạy lần lượt.

## Hiện trạng và bảng tác động
Căn cứ: `investigation.md` §4, §8, §12; `investigation/bs-4.md` mục 7; `investigation/bs-5.md` mục 9.

| Symbol bị sửa | Vị trí | Loại thay đổi | Rủi ro | RG | Nơi gọi / test |
|---|---|---|---|---|---|
| `shell::Parser`, `function`, `translate`, `parse_one` | `rust/src/drivers/mongodb/shell.rs:91-1005` | kiểu trả về nội bộ | high | RG-N2-01, RG-N2-02 | bs-4 mục 7 |
| `command::{finish, parse_shell, build}` | `rust/src/drivers/mongodb/command.rs:133-197` | chữ ký nội bộ, câu lỗi | medium | RG-N2-01, RG-N2-03 | §4 |
| `TableDataView` (toolbar) | `pages/sql/components/tableStructure/TableDataView.tsx:165-261` | loại nút | medium | RG-F1-01 | §8 |
| `useGridSelection.selectRow` | `components/display/dataGrid/useGridSelection.ts` | click lại bỏ chọn | medium | RG-F2-01 | §8 |
| `MongoTree` (`onClickRow`, `onDoubleClickRow`, `items`, ghim) | `components/display/mongoView/MongoTree.tsx:357-533` | hành vi, hiệu năng | high | RG-F2-02, RG-F3-01 | bs-5 mục 9 |
| `MongoDocumentView`, `MongoGrid` (`expanded`) | `MongoDocumentView.tsx:54-105`, `MongoGrid.tsx:76-518` | kiểu prop | medium | RG-F3-01, RG-F3-02 | bs-5 mục 9 |
| `useMongoDocs.editedCache` | `components/display/mongoView/useMongoDocs.ts:132-145` | dọn bộ nhớ | low | RG-F2-03 | §4 |

## Quyết định kỹ thuật
- P1: mỗi số nguyên hiện thành một map với hai chuỗi trong cây `serde_json::Value`, rồi chuyển thành cây BSON thứ hai. Parser dựng thẳng `Bson`/`Document` thì bỏ được cả hai. Mức đích: đỉnh cấp phát ≤ 200 MB với `insertMany` 4,4 MB toàn số nguyên (lần đo sprint-21: 491 MB). Không đạt thì dừng và báo planner kèm số đo.
- Đo bằng bộ đếm cấp phát bọc `mimalloc`, bật bằng feature `bench-alloc` (mặc định tắt) vì `lib.rs` đã khai báo `#[global_allocator]` nên test không tự khai báo được. DLL phát hành không có code đo, như cách làm của `bench-timing`.
- Nhánh JSON thuần (`{"insert": …}`) giữ `serde_json::Value` như cũ, ngoài phạm vi P1.
- Hai lỗi trong một lệnh: lỗi được báo là lỗi gặp trước khi đọc từ trái sang; trước đây thẻ Extended JSON sai chỉ được phát hiện sau cùng. Chấp nhận khác thứ tự này, không chấp nhận khác kết quả của lệnh hợp lệ.
- Bỏ chọn trong Tree: click chọn áp dụng ngay; riêng việc **bỏ** chọn chờ 250 ms và bị huỷ nếu là double click. Nhờ đó double click không làm lựa chọn nhấp nháy.
- Expand All lưu dạng "mở tất cả, trừ các node trong danh sách" thay vì liệt kê từng node, nên document tải thêm tự mở (Q13) và bộ nhớ không tăng theo số node.
- Grid: Expand All chỉ mở cột kiểu Document; cột mảng vẫn mở tay. Requirement nói "cột document lồng nhau", và mở mọi mảng phải quét số phần tử × số document.

## Hợp đồng giữa các lớp
### Rust ↔ Go
Không đổi method, JSON, mã lỗi. Câu lỗi của lệnh rỗng và `$db` sai kiểu có thêm vị trí, cùng dạng `invalid command: <lý do> at line L column C (<gợi ý>)`; lý do: `empty command`, `"$db" must be a non-empty string`.

### Key i18n mới
| Namespace | Key | en | Placeholder |
|---|---|---|---|
| `tableStructure` | `mongo.expandAll` | Expand all | |
| `tableStructure` | `mongo.collapseAll` | Collapse all | |

## Task native (rust-native)
### N1: Công cụ đo, số đo trước, và lỗi C1 (R4)
- Mục tiêu: đo lại được bằng một lệnh; lỗi lệnh rỗng và `$db` có dòng/cột.
- File: `rust/Cargo.toml` (sửa), `rust/src/lib.rs` (sửa), `rust/src/bench_alloc.rs` (tạo), `rust/examples/mongo_parse_mem/main.rs` (tạo), `rust/src/drivers/mongodb/command.rs` (sửa), `rust/README.md` (sửa)
- Bước thực hiện:
  1. `Cargo.toml`: feature `bench-alloc = []`; `[[example]] name = "mongo_parse_mem"`, `required-features = ["bench-alloc"]`.
  2. `bench_alloc.rs` (chỉ biên dịch khi có feature): bộ cấp phát bọc `mimalloc::MiMalloc`, đếm byte đang dùng và đỉnh bằng `AtomicUsize`; hàm `reset_peak()`, `peak()`. `lib.rs`: có feature thì `GLOBAL` là bộ này, không thì như cũ.
  3. Example: dựng chuỗi `db.t.insertMany([{a:1,b:2,c:3},…])` tới 4,4 MB với giá trị tăng dần và lệnh JSON tương đương; với mỗi chuỗi: `reset_peak`, `command::parse`, `to_raw(1000)`, in kích thước lệnh, đỉnh (trừ phần đang dùng trước khi đo), thời gian (trung vị 5 lần).
  4. Chạy `cargo run --release --example mongo_parse_mem --features bench-alloc` **trước** khi làm N2, ghi số vào log và `rust/README.md` mục đo.
  5. C1: `build` trả lý do trần (`empty command`, không kèm `HINT`); `finish` bọc mọi lỗi của `build` bằng `invalid(text, pos, &reason)`.
- Hành vi cũ phải giữ: RG-N2-03.
- Tiêu chí xong: có số đo trước; `db.runCommand({})` ở dòng 2 báo `line 2 column 1`.

### N2: Parser dựng thẳng BSON (R4 P1)
- Mục tiêu: giảm đỉnh RAM, kết quả lệnh giữ nguyên.
- File: `rust/src/drivers/mongodb/shell.rs`, `rust/src/drivers/mongodb/command.rs`, `rust/README.md` (sửa); `rust/tests/fixtures/mongo_shell_golden.json` (tạo, rust-tester ghi **trước** khi sửa code)
- Bước thực hiện:
  1. Golden: với mọi lệnh hợp lệ có trong `rust/tests/mongo_shell.rs`, `rust/tests/unit/drivers/mongodb/shell.rs` và danh sách ở "Case mới", lưu document lệnh dạng canonical Extended JSON do code cũ sinh ra.
  2. `Parser::value`, `array`, `regex`, `number`, `word` trả `Bson`; `Call.args: Vec<Bson>`; `parse_one(text) -> Res<(Document, usize)>`; `translate`, `find` trả `Document`.
  3. `number()`: nguyên vừa i32 (trừ `-0`) → `Bson::Int32`, còn lại `Bson::Double`.
  4. `object()`: khi gặp `}`, nếu document có khoá thuộc danh sách thẻ Extended JSON (danh sách trong `Call::want` cộng `$uuid`) thì đổi sang `Value` canonical, chạy `plain_tag_numbers` và `Bson::try_from` như hiện nay, lấy kết quả; lỗi → `ShellError { offset: 0, reason }` để vị trí vẫn là đầu lệnh. Không có khoá đó thì giữ `Document`, không tạo `Value`.
  5. `function()`: trả `Bson` trực tiếp (`ObjectId`, `DateTime`, `Int64`, `Int32`, `Decimal128`, `Binary` UUID, `Double`); chuỗi sai định dạng đi qua cùng `Bson::try_from` với thẻ tương ứng để câu lỗi giữ nguyên, `offset: 0`.
  6. `as_i64`, `as_f64`: đọc từ `Bson::{String, Int32, Int64, Double}` với đúng luật cũ, gồm giới hạn ±2^53 cho Double.
  7. `Call::want`: `Object` ⇔ `Bson::Document`; `Array`, `Text` tương ứng; `Integer` ⇔ `Int32 | Int64`.
  8. `command::parse_shell` gọi thẳng `build` với `Document`; `to_document` chỉ còn phục vụ JSON thuần. Bỏ hàm `Value` không còn dùng.
  9. Chạy lại example, ghi số sau cạnh số trước.
- Hiệu năng: đỉnh ≤ 200 MB, thời gian không tăng so với trước.
- Không được làm: đổi `parse_json`, `to_raw`, `ejson.rs`, cú pháp được hỗ trợ; thêm crate.
- Phụ thuộc: N1.
- Tiêu chí xong: golden khớp từng byte; đạt mức đích.

## Task frontend (react-frontend)
### F1: Thanh công cụ tab Data dùng nút icon (R8)
- Mục tiêu: giống thanh công cụ tab SQL.
- File (sửa): `frontend/src/pages/sql/components/tableStructure/TableDataView.tsx`
- Bước thực hiện:
  1. Sáu `Button` → `ActionIcon` mặc định, `Group gap="xs"`, cùng thứ tự, icon, điều kiện khoá, handler: `RefreshCw` (`edit.refresh`), `Plus` (`edit.addRow`), `Trash2`/`RotateCcw` `color="red"` (`edit.deleteRow`/`edit.restoreRow`), `Check` (`edit.commit`), `Undo2` (`edit.rollback`), `ChevronsLeftRight` (`edit.fitColumns`, chỉ DB SQL). `tooltip` là tên nút.
  2. Commit: `loading={committing}`; tooltip là `edit.commitReadOnly` khi `readOnly`, ngược lại `edit.commit`; `aria-label` luôn là `edit.commit`. Bỏ `Tooltip` và `span` tự bọc vì `ActionIcon` đã hiện tooltip khi bị khoá.
  3. Dòng "Changed rows", số dòng đã tải, checkbox "Fetch all data" giữ nguyên.
- Hành vi cũ phải giữ: RG-F1-01.
- 3 cỡ giao diện: thanh một hàng ở vùng rộng 600px, chữ phụ cắt trước khi đẩy nút.
- Tiêu chí xong: không còn `Button` nào trên thanh này.

### F2: Bỏ chọn khi click lại, bỏ ghim, dọn cache (R8, Q6, R4 Q10, Q11)
- Mục tiêu: click lại hàng đang chọn duy nhất thì bỏ chọn, ở cả lưới và Tree.
- File (sửa): `frontend/src/components/display/dataGrid/useGridSelection.ts`, `frontend/src/components/display/mongoView/{MongoTree.tsx,useMongoDocs.ts}`
- Bước thực hiện:
  1. `selectRow(row, shift, mod)`: không `shift`, không `mod`, lựa chọn hiện là kiểu hàng và chỉ gồm đúng `row` → trả `EMPTY` (callback vùng chọn nhận `[]`). Dùng chung cho lưới SQL và Mongo Grid.
  2. `MongoTree.onClickRow`: click thường trên hàng là lựa chọn duy nhất: `e.detail >= 2` → không làm gì; `e.detail === 1` → hẹn 250 ms rồi bỏ chọn và báo `onSelectionChange([])`. Timer bị huỷ khi: double click, một click khác, `newCount` đổi, unmount. Click vào mũi tên mở/đóng node không đi qua đường này (như cũ).
  3. Q10: khi `editing` về `null`, gọi `virtualizer.measure()` trong effect theo `editing` để dải hàng được tính lại ngay và node bỏ ghim rời DOM nếu ở ngoài khung.
  4. Q11: cuối `useMemo` của `editedDocs`, xoá khỏi `editedCache` mọi khoá không có trong `edited`.
- Hành vi cũ phải giữ: RG-F2-01, RG-F2-02, RG-F2-03.
- Tiêu chí xong: click lại → bỏ chọn, nút Delete row khoá; nhiều hàng đang chọn, click một → chỉ còn hàng đó; double click sửa giá trị → lựa chọn không đổi.

### F3: Expand All, Collapse All (R13)
- Mục tiêu: hai nút cho Tree và Grid, mượt với 10.000 document.
- File: `frontend/src/components/display/mongoView/{MongoDocumentView,MongoGrid,MongoTree}.tsx` (sửa), `frontend/src/components/display/mongoView/expansion.ts` (tạo), `frontend/src/locales/<7 ngôn ngữ>/pages/sql/tableStructure.json` (sửa)
- Bước thực hiện:
  1. `expansion.ts`:
     ```ts
     /** `all`: mặc định mở; `ids`: các node khác với mặc định. */
     export type Expansion = { all: boolean; ids: ReadonlySet<string> };
     export const COLLAPSED: Expansion; // { all: false, ids: rỗng }
     export const EXPANDED: Expansion;  // { all: true, ids: rỗng }
     export const isOpen: (e: Expansion, id: string, auto?: boolean) => boolean; // (e.all && auto) !== e.ids.has(id), auto mặc định true
     export const toggle: (e: Expansion, id: string) => Expansion;
     ```
  2. `MongoDocumentView`: hai state thành `Expansion`, khởi tạo `COLLAPSED`; toggle dùng hàm trên. Thay mọi `expanded.has(id)` ở vị trí bs-5 mục 9 bằng `isOpen`; Grid truyền `auto = column.type === 'Document'`.
  3. Hai `ActionIcon` (`UnfoldVertical`, `FoldVertical`) ở footer, ngay bên trái `[data-mongo-switch]`, trong `Group gap="xs"`; chỉ tác động chế độ đang xem; chế độ JSON thì không render. Không gọi `onSelectionChange`, không đụng dữ liệu sửa.
  4. `MongoTree.items`: cache danh sách node theo document, khoá `docKey(row)`, dùng lại khi cùng object document, cùng `row`, cùng `stateOf(row)`, cùng `all`, cùng chuỗi nối các id ngoại lệ của document đó. Document `New` không cache. Bỏ mục cache của document không còn. Bật/tắt một node chỉ dựng lại document chứa nó.
- Hiệu năng: 10.000 document × 20 trường: Expand All ≤ 500 ms, bật/tắt một node sau đó ≤ 50 ms, cuộn không có khung quá 50 ms; đo trên bản build bằng Performance, ghi log. Không đạt thì báo planner.
- Hành vi cũ phải giữ: RG-F3-01, RG-F3-02.
- 3 cỡ giao diện: footer giữ chiều cao hiện có (nút `size="sm"`), hai nút không co.
- Tiêu chí xong: mở tất cả, đóng riêng một node, tải thêm trang → document mới mở, node vừa đóng vẫn đóng; Collapse All đóng hết.

## Test
### Case mới
| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|
| N1 | rust-tester | `command::parse` | `{}`, `{"$db":1,"ping":1}`, `db.runCommand({})`, `{"$db":""}` → có `line`/`column` đúng cả khi ở dòng 3, `HINT` xuất hiện một lần |
| N2 | rust-tester | golden của `parse_one` | số: `0`, `-0`, `2147483647`, `2147483648`, `1.0`, `1e3`, `.5`, `+1`; thẻ: `$oid`, `$date` (số, chuỗi, `$numberLong`), `$numberLong`, `$numberDecimal`, `$timestamp`, `$minKey`, `$binary`, `$uuid`, `$regularExpression`; khoá trùng; lồng 50 tầng; regex; mỗi hàm giá trị với đối số đúng |
| N2 | rust-tester | lỗi | mỗi hàm với đối số sai, hex sai, ngày sai, `limit(1.5)`, `limit(2**53)` viết bằng số → câu lỗi và vị trí như cũ |
| F2 | react-tester | `useGridSelection`, `MongoTree` | click lại; nhiều hàng rồi click một; double click; click rồi click hàng khác trong 250 ms; unmount khi đang chờ |
| F2 | react-tester | `MongoTree`, `useMongoDocs` | đóng editor khi node ngoài khung → rời DOM; rollback 100 document → cache rỗng |
| F3 | react-tester | `expansion`, `MongoDocumentView` | mở hết, đóng hết, ngoại lệ, tải thêm, đổi chế độ, JSON không có nút; vùng chọn và sửa giữ nguyên |

### Test hồi quy
| Mã | Tester | Đối tượng (qua nơi gọi) | Chuẩn bị | Thao tác (hành vi cũ) | Mong đợi cũ |
|---|---|---|---|---|---|
| RG-N2-01 | rust-tester | `command::parse` | golden ghi trước N2 | mọi lệnh hợp lệ | document bằng nhau, gồm kiểu số và thứ tự khoá |
| RG-N2-02 | rust-tester | `rust/tests/mongo*.rs` | Docker, `S3B_REQUIRE_DB=1` | chạy toàn bộ | đạt |
| RG-N2-03 | rust-tester | `command::parse` | nhiều lệnh, lệnh lỗi ở giữa | đọc | lệnh trước lỗi vẫn có, vị trí lỗi đúng |
| RG-F1-01 | react-tester | `TableDataView` | dirty, read-only, đang commit, Mongo | từng nút | điều kiện khoá, số lần gọi như cũ |
| RG-F2-01 | react-tester | `DataGrid`, `MongoGrid` | 10 hàng | Ctrl, Shift, kéo, chuột phải, chọn ô, chọn cột | như cũ |
| RG-F2-02 | react-tester | `MongoTree` | 5 document | Ctrl, Shift, mũi tên, double click sửa, thêm và xoá field | như cũ |
| RG-F2-03 | react-tester | `useMongoDocs` | sửa cùng document hai lần | đọc lại | chỉ parse khi chuỗi đổi |
| RG-F3-01 | react-tester | `MongoTree`, `MongoGrid` | test sẵn có | bật/tắt từng node, cột | như cũ |
| RG-F3-02 | react-tester | `SqlResultPanel` | kết quả Mongo chỉ đọc | render, đổi chế độ | như cũ |

- Test cũ phải pass nguyên trạng: `rust/tests/mongo*.rs`, `useGridEdit`, `DataGrid*.test.tsx`, `MongoGrid.test.tsx`, `SqlResultPanel.test.tsx`.
- Test cũ được phép sửa theo plan: `TableDataView.test.tsx`, `TableStructureDetail.data.test.tsx`: tìm nút theo `aria-label` (R8); `MongoTree.test.tsx`, test `useGridSelection`: case "click lại vẫn chọn" → bỏ chọn (R8, Q6); `rust/tests/unit/drivers/mongodb/{shell,command}.rs`: kiểu trả về `Bson`/`Document` và câu lỗi C1, giá trị mong đợi giữ nguyên; test truyền prop `expanded` dạng `Set` → `Expansion`.

## Checklist verifier
- [ ] `cargo test --workspace` và `rust/tests/mongo*.rs` với Docker; `cargo build --release` không có feature đo.
- [ ] Bảng số đo P1 trước/sau (đỉnh, thời gian) và số đo Expand All có trong log.
- [ ] coverage include: file FE ở F1–F3.

## Verify Playwright
| Case | Yêu cầu | Thao tác chính → kết quả phải thấy | Cách chạy | Docker profile |
|---|---|---|---|---|
| VF-MGD-01 | R8 | Mở bảng PostgreSQL và collection → thanh công cụ toàn icon; rê từng nút thấy tooltip; profile SQLite chỉ đọc → Commit khoá, tooltip "read-only" | auto-ui | `db` |
| VF-MGD-02 | R8 | Tree: click document → xanh, click lại → hết xanh, Delete row khoá; double click giá trị → vào ô sửa, document vẫn xanh | auto-ui | `db` |
| VF-MGD-03 | R8 | Lưới SQL và Mongo Grid: click số hàng hai lần → bỏ chọn | auto-ui | `db` |
| VF-MGD-04 | R13 | Tree: Expand All, đóng một node, tải thêm → document mới mở, node kia vẫn đóng; Collapse All; Grid: mở mọi cột document; JSON: không có nút | auto-ui | `db` |
| VF-MGD-05 | R4 | Chạy `db.runCommand({})` ở dòng 2 → lỗi ghi dòng 2; `insertMany` 100.000 số → chạy xong, đếm đủ | auto-ui | `db` |
| VF-MGD-06 | R13 | Bảng SQL → không có hai nút Expand/Collapse | auto-ui | `db` |

## Checklist review
- [ ] bất biến: document lệnh sau N2 giống hệt trước; không `unwrap` mới trên dữ liệu người dùng.
- [ ] timer bỏ chọn được huỷ ở mọi đường; `onSelectionChange` luôn khớp vùng tô xanh.
- [ ] cache của Tree không trả node cũ sau sửa, thêm field, rollback, commit.
- [ ] không được đổi: `to_raw`, `parse_json`, `ejson.rs`, luồng Commit, JSON mode.

## Tiêu chí xong của branch
- [ ] Đỉnh RAM của `insertMany` 4,4 MB ≤ 200 MB, có số trước và sau.
- [ ] Thanh công cụ tab Data toàn icon; click lại bỏ chọn ở cả ba dạng; Expand/Collapse All chạy mượt với 10.000 document.
