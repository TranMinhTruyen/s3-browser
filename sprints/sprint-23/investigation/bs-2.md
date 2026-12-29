# Điều tra bổ sung #2 — Q-B1-01, Q1–Q6 (db_objects) — 2026-12-28

- HEAD `03088558`; `graphify update .` thành công. Chưa có code production của B1/N1/F1–F3 (`git status`: chỉ test, lockfile, memory, tài liệu sprint).
- `investigation.md`: không có dòng nào sai liên quan 7 câu này (không đề cập).
- Plan: chỉ dòng 132 thiếu so với code (Q-B1-01).

## Q-B1-01 — CloseDbTab khi countRows đang chạy

| Dữ kiện | file:line |
|---|---|
| `CloseDbTab` → `closeTab`: xoá `m.tabs[tabId]`, rồi `closeConns` (native `close`) | `internal/modules/db/module.go:406-409`; `submodule_conn_mng.go:371-387,212-220` |
| `close` phía Rust ngắt lệnh đang chạy và bật tín hiệu huỷ mọi request của kết nối | `rust/src/dispatch.rs:37-47`; `rust/src/context.rs:212-231` |
| `failCall`: ctx Canceled → im lặng (:267); native `cancelled` khi ctx còn sống → DBE004 (:274-275) | `submodule_native_mng.go:251-281` |
| `errTabClosed` chỉ phủ lúc tab **đang mở kết nối** | `submodule_conn_mng.go:20-21,503-508`; `submodule_query_mng.go:191-206` |
| Test "tab closed while opening" (im lặng) có; "tab closed while counting" chưa có | `submodule_query_mng_test.go:1277-1290` |

- Xác nhận tester đúng: làm theo `openTableRows`/`failCall` thì ra DBE004. Câu "tab đã đóng → không message" (plan:132) chỉ đúng sẵn cho pha mở kết nối.
- Nếu chọn im lặng: chưa có dấu "đóng do CloseDbTab" cho tab đã có kết nối. `m.tabs[tabId]` vắng mặt **không đủ phân biệt**, vì còn bị xoá bởi `removeProfile` (`submodule_conn_mng.go:347-352`) và `closeDatabase` (:810-815), hai đường mà comment `failCall` (:248-250) muốn báo DBE004; `closeAll` (:391-414) cũng đóng hết.
- FE: chưa nơi nào gọi `CloseDbTab` cho `objects`; nơi gọi hiện có chỉ ở `sqlTabStore.ts:129,379,396,410` (tab SQL). F3 (plan:176) huỷ đếm rồi mới đóng; `callIPC` đã `aborted` thì trả null **trước** khi hiện message (`frontend/src/common/utils/ipcUtils.ts:74-76,84-86`). Vậy trên đường F3 người dùng không thấy DBE004, bất kể backend chọn cách nào. Khác biệt chỉ lộ khi FE chưa abort.
- Chưa xác minh: cả 6 driver trả mã `cancelled` (không phải lỗi SQL) cho `countRows` bị `close` ngắt (countRows chưa viết). Cách kiểm: test Rust sau N1.

## Q1 — Tên truy cập ô tìm
- Key `objects.search` = "Search tables" (plan:91). Test nhận role `textbox` hoặc `searchbox`: `frontend/src/test/pages/sql/SqlTabPageObjects.test.tsx:195-196`.
- `FieldInput` mặc định là `TextInput` (role `textbox`): `FieldInput.tsx:67-108`. `type="search"` chỉ ở `components/inputs/SearchInput.tsx:52`, `erd/components/ErdObjectList.tsx:116`.
- plan:178 không nói `aria-label`/`placeholder`; tiền lệ trong cùng plan: `aria-label` + placeholder một key (plan:148).

## Q2 — Tên nút đếm
- Key: `objects.count` = "Count the exact number of rows" (plan:98), `objects.counting` = "Counting. Click to cancel" (plan:99).
- Test tìm button tên đúng bằng chuỗi đó trong hàng: `SqlTabPageObjects.test.tsx:192-194`; 4 nút cho 4 hàng: :351.
- Tiền lệ nút icon đặt `aria-label={t(...)}`: `TableDataView.tsx:193`, `EditorFontSizeInput.tsx:53`. plan:177 không nói tên truy cập.

## Q3 — Tiêu đề cột
- Test: role `columnheader`, tên bắt đầu bằng nhãn; bấm vào chữ trong tiêu đề (`SqlTabPageObjects.test.tsx:189-191`); trạng thái đọc từ `aria-sort`, thiếu = `none` (:470).
- plan:179 chỉ nêu `aria-sort`; thuộc tính này đặt trên phần tử role `columnheader`.
- FE chưa có tiêu đề sắp xếp được nào để theo (grep `aria-sort|columnheader|<Table.Th|<th` ngoài test: 0). `DataGrid.tsx:302-303` là `div` không role.

## Q4 — Chữ ký `countTableRows`
- plan:175 ghi `countTableRows(scope, table, signal)`, không nêu type của `table`. Test truyền object `{schema,name,rows,bytes,comment}`, kỳ vọng `tabId: 'objects'`: `frontend/src/test/pages/sql/utils/dbObjectSource.scope.test.ts:141-151`.
- `schema` gửi đi phải lấy từ **hàng**, không từ scope: phạm vi cả database vẫn kỳ vọng `schema:'sales'` (`SqlTabPageObjects.test.tsx:388`); contract `CountTableRowsInput.Schema` (plan:55-83). MySQL/Mongo/SQLite có scope schema ''/null, còn native cần `schema` (`rust/tests/table_stats_sqlite.rs:167-172`); giá trị trong hàng là tên db (`table_stats_mysql.rs:78`, `table_stats_mongo.rs:59`) hoặc `main` (`table_stats_sqlite.rs:46`).

## Q5 — `scopeOfNode` phạm vi cả database: `''` hay `null`
- plan:174 không nêu type của `database`/`schema`. Test: `schema || ''` (`dbObjectSource.scope.test.ts:57-63,79-87`); SQLite chỉ kiểm `database ?? null`, không kiểm `schema` (:89-97).
- Quy ước đang có: `databaseOfNode` trả `string | null`, rỗng → null (`dbObjectSource.ts:59-61`); `loadSchemaMetadata(profileId, database: string|null, schema: string|null, …)` bỏ trường khi null (:217-231).
- Binding cho trường `omitempty` cùng kiểu là `"schema"?: string`, không nhận `null` (`frontend/bindings/S3Browser/models/db/models.ts:1614`). `TableStatsInput` chưa sinh; suy ra cùng dạng (chưa xác minh, kiểm sau khi B1 sinh bindings).
- Bẫy cho `scopeOfNode`: DB phẳng (MySQL/MariaDB/MongoDB) giá trị node vẫn có đoạn schema (`dbObjectSource.ts:108,129`), nên không suy phạm vi chỉ từ đoạn thứ 2 của value.
- `openTableTab(..., schema: string, ...)` không nhận null (`sqlTabStore.ts:66`); lấy schema của hàng (`SqlTabPageObjects.test.tsx:511-526`).

## Q6 — Hình dạng phần tử `applyTreeFilters`
- plan:145-146 chỉ nêu loại `node`/`filter`/`noMatch`, key, và node giữ tham chiếu gốc.
- Test không phụ thuộc tên trường: mỗi phần tử có đúng một giá trị là `node`|`filter`|`noMatch`; phần tử node chứa `FlattenedTreeNodeData` gốc (`frontend/src/test/pages/sql/utils/treeFilter.test.ts:33-48`).
- Quy ước nơi tiêu thụ: `ListRow` phân biệt bằng `type`, node giữ ở `flat` (`DbProfiles.tsx:42-47,232-251`); `kind` đã dùng cho nghĩa khác ở `spacer`.
- Hàng lọc cần thụt lề như node con (plan:148); `level` nằm trong `FlattenedTreeNodeData` (`DbTreeRow.tsx:44,76`).
