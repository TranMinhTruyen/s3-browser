# Plan SP-21/known_issues_low (R3)

- Thứ tự: branch 1/9. Tách từ `origin/SP-21/release` khi sprint bắt đầu.
- Hợp đồng dùng: không có hợp đồng mới giữa lớp (không đổi binding, message code, key i18n).
- Câu trả lời liên quan: Q3=A (đóng T3, T4, C2, P5: không làm, ghi vào report), Q8=A (B3 đọc lại theo trang `LIMIT/OFFSET`).
- Ký hiệu: "Q8(s19)" là mục Q8 của R2 sprint-19 (cắt câu lỗi theo byte), khác Q8 của sprint này.

## Task native (rust-native)

### N1: SQLite tab Data không giữ read transaction; cắt câu lỗi đúng ranh giới UTF-8 (R3: B3, Q8(s19))
- Mục tiêu: cursor của tab Data (lệnh `tableRows`) SQLite không còn giữ câu `SELECT` mở giữa hai trang (ghi từ connection khác không phải chờ `busy_timeout` 5 s); `first_statement` không cắt giữa một ký tự UTF-8.
- File:
  - `rust/src/drivers/sqlite/actor.rs` (sửa)
  - `rust/src/drivers/sqlite/split.rs` (sửa)
- Bước thực hiện:
  1. `actor.rs`: thêm struct `PagedTable<'c>` (có `///` tiếng Việt theo `rust.md`) gồm `cursor_id: u64`, `conn: &'c mut SqliteConnection`, `base_sql: String` (câu `SELECT * FROM <schema>.<table>` đã `schema::quote_ident`), `offset: u64` (số dòng đã trả).
  2. `impl Cursor for PagedTable<'_>`: `id()` trả `cursor_id`; `next_page(limits, cancel)`: chuẩn bị câu `"{base_sql} LIMIT -1 OFFSET {offset}"` (offset là số nguyên tự sinh, không phải input người dùng) bằng đúng đường `raw::Stmt` mà `execute` đang dùng, đọc bằng `read_page(&mut stmt, &mut peeked_cục_bộ /* None */, limits, cancel.flag())`, **drop `Stmt` ngay sau khi đọc** (finalize, nhả read transaction), cộng `offset += page.rows.len()`, trả `page`. Dòng đã peek (dòng thứ `n+1` dùng để biết `done`) bị bỏ, trang sau đọc lại từ `offset`. `abandon` giữ mặc định (drop).
  3. `table_rows` (dòng 404-439): giữ bước `table_exists` và nhánh `tableNotFound`. Trang đầu vẫn chạy qua `execute(conn, &sql, limits, ...)` như hiện nay để có `StatementResult` (cột, trang đầu). Đổi kiểu trả về thành `(DbResult<StatementResult>, Option<PagedTable<'c>>)`: nếu `execute` trả `Some(held)` thì **drop `held` trước** rồi tạo `PagedTable { cursor_id, conn, base_sql: sql, offset: <số dòng trang đầu> }`; `cursor_id` giữ đúng id đã ghi trong `StatementResult.cursorId`.
  4. `run`, nhánh `Cmd::TableRows` (dòng 119-128): gọi `drop_cursor_if_cancelled` trên kết quả của `execute` trước khi đổi sang `PagedTable` (thứ tự: `execute` → `set_running(id, 0)` → `drop_cursor_if_cancelled` → drop `Held` → tạo `PagedTable` → `reply` → `hold`). Nếu cần sửa chữ ký `table_rows`/`drop_cursor_if_cancelled` để đúng thứ tự này thì sửa trong file này, không đổi `common.rs`.
  5. Nhánh `Cmd::Execute` (tab SQL) **không đổi**: cursor `Held` của câu người dùng vẫn giữ câu mở như cũ.
  6. `split.rs` `first_statement` dòng 71: tính `end = i.min(MAX_ERROR_SQL).min(rest.len())`, rồi lùi `end` khi `end < rest.len()` và `rest[end] & 0xC0 == 0x80` (byte tiếp nối UTF-8), trả `&rest[..end]`. Dòng 48 (`&rest[..=i]`, `i` là vị trí `;` ASCII) không đổi.
  7. Cập nhật `//!`/`///` của `table_rows` và comment `Held` cho đúng hành vi mới (tiếng Việt).
- Dùng lại: `execute`, `read_page`, `raw::Stmt`, `schema::quote_ident`, `schema::table_exists`, `common::hold`, `Cursor`, `Limits`, `Page` (`rust/src/drivers/common.rs:300-382`).
- Hiệu năng: đường đọc dòng (đường nóng). Mỗi trang thêm một lần prepare + `OFFSET` quét bỏ `offset` dòng (SQLite bước qua dòng, không đọc ô). Fetch all gọi `fetch` với trang lớn (`unlimited` dòng, trần 16 MiB) nên số lần prepare nhỏ. Bắt buộc số đo trước/sau (Checklist verifier).
- Hành vi cũ phải giữ: cột, thứ tự dòng, nội dung ô, `done`, `cursorId` của tab Data như cũ (RG-N1-01); `tableNotFound` (RG-N1-02); huỷ trả `cancelled`, `fetch` sai id trả `cursorNotFound` (RG-N1-03); tab SQL (`execute`) giữ cursor như cũ (RG-N1-04); `first_statement` với SQL ASCII không đổi (RG-N1-05).
- Không được làm: không đổi `common.rs`, `Cursor`, `hold`, các driver khác, nhánh `Execute`; không thêm `ORDER BY` (giữ thứ tự `SELECT *` như hiện nay); không bật WAL.
- Phụ thuộc: không có.
- Tiêu chí xong: bảng 25.000 dòng, `tableRows` pageSize 10.000 rồi 2 lần `fetch` → 10.000/10.000/5.000 dòng, `done=true` ở lần cuối, nội dung trùng `SELECT *`; trong lúc cursor tab Data chưa hết dòng, connection SQLite thứ hai `INSERT` vào cùng file xong < 1 s; `first_statement` của chuỗi 600 byte toàn ký tự `é` trả độ dài chẵn ≤ 500 và `from_utf8` hợp lệ.

## Task backend (go-backend)

### B1: Lỗi gốc khi tab đã đóng, `closeAll` đánh dấu lần mở, profile SQLite không lưu secret (R3: B2, closeAll, Q6(s19))
- Mục tiêu: sửa 3 known issue Go của #46 và R2 sprint-19.
- File:
  - `internal/modules/db/submodule_conn_mng.go` (sửa)
  - `internal/modules/db/submodule_profile_mng.go` (sửa)
- Bước thực hiện:
  1. `tabConnOf` (dòng 390-399): sau khi đọc `closed := p.closed` và gỡ `p` khỏi `m.opening`, xét `closed` **trước** `err`: `closed == true` → unlock, nếu `err == nil` thì `m.closeConns(connId)`, trả `0, errTabClosed`; sau đó mới tới nhánh `err != nil` → trả `0, err`. Các nhánh còn lại (dòng 400-429) giữ nguyên thứ tự và kết quả.
  2. `closeAll` (dòng 303-318): trong lúc giữ `m.mu`, trước khi reset map: `for _, set := range m.opening { for p := range set { p.closed = true } }` và `for p := range m.dbOpening { p.closed = true }`. Không xoá `m.opening`/`m.dbOpening` (lần mở tự gỡ khi xong). Đóng connection vẫn ngoài lock (`m.closeConns(ids...)` sau `Unlock`).
  3. `prepare` (dòng 126-144): sau khi `json.Marshal(cfg)`: `if input.Provider == providerSqlite { return string(raw), sql.NullString{}, nil }` (không giữ secret cũ, không `seal`). Nhánh mạng giữ nguyên.
  4. Comment Go (tiếng Việt) của 3 hàm cập nhật đúng hành vi.
- Dùng lại: `errTabClosed`, `pendingOpen`, `closeConns`.
- Hiệu năng: không chạm đường nóng.
- Hành vi cũ phải giữ: `tabConnOf` mở/dùng lại/đóng connection cũ như trước (RG-B1-01, RG-B1-02); lỗi mở khi tab chưa đóng vẫn trả lỗi gốc → DBE016 (RG-B1-03); `closeAll` đóng mọi main/tab/db connection (RG-B1-04); profile mạng: secret trống + cùng provider giữ secret cũ, đổi provider bỏ secret (RG-B1-05).
- Không được làm: không đổi `closeTab`, `closeDatabase`, `openDatabase`, `connect`; không đổi `validateConfig`; không thêm migration.
- Phụ thuộc: không có.
- Tiêu chí xong: test Go tạm: `open` lỗi + `closeTab` chạy giữa chừng → `errTabClosed`; `closeAll` chạy lúc `tabConnOf`/`openDatabase` đang mở → connection vừa mở bị đóng, không ghi vào `m.tabs`/`main.dbs`; lưu profile sqlite kèm `Secret:"x"` → cột `secret` NULL.
- Cần sinh lại bindings: không | sqlc: không

## Task frontend (react-frontend)

### F1: Cây không re-render mọi hàng khi toggle; cây lỗi không tự tải lại khi đổi tab (R3: P1, B4)
- Mục tiêu: `DbTreeRow` chỉ render lại hàng thực sự đổi; đổi tab không gọi lại `GetSchemaTree`/toast cho cây đang lỗi.
- File:
  - `frontend/src/pages/sql/utils/flattenTree.ts` (tạo)
  - `frontend/src/pages/sql/navbar/DbProfiles.tsx` (sửa)
  - `frontend/src/pages/sql/stores/dbTreeStore.ts` (sửa)
- Bước thực hiện:
  1. `flattenTree.ts`: export `flattenTreeCached(nodes: TreeNodeData[], expanded: Record<string, boolean>): FlattenedTreeNodeData[]`. Duyệt cây theo đúng thứ tự và quy tắc của `flattenTreeData` của Mantine (đọc `.d.ts`/source Mantine 9 để có đủ mọi field của `FlattenedTreeNodeData` với cùng giá trị). Cache module-level `WeakMap<TreeNodeData, FlattenedTreeNodeData>`: nếu entry cũ của cùng `node` có cùng `level`, `expanded`, `hasChildren` (và mọi field khác bằng nhau) thì trả **chính object cũ**, không thì tạo mới và ghi đè cache.
  2. `DbProfiles.tsx` dòng 220: thay `flattenTreeData(tree.nodes, expanded)` bằng `flattenTreeCached(tree.nodes, expanded)`; bỏ import `flattenTreeData` nếu không còn dùng.
  3. `dbTreeStore.ts`: `openProfile: (profileId: string, retryOnError?: boolean) => Promise<void>`; `needsLoad = !current || (retryOnError === true && current.status === 'error')`. `toggleProfile` gọi `get().openProfile(profileId, true)`. Effect `DbProfiles.tsx:199-201` giữ nguyên (không truyền cờ). Cập nhật doc comment trong `DbTreeAction`.
- Dùng lại: `FlattenedTreeNodeData`, `TreeNodeData` của Mantine; `refreshProfile` (dòng 223-236) là đường thử lại của cây lỗi.
- Hiệu năng: giảm render: toggle một node chỉ hàng đó (và hàng mới hiện) render lại; cache theo `WeakMap` không giữ node đã bị bỏ.
- Hành vi cũ phải giữ: thứ tự, thụt lề, chevron, trạng thái mở rộng của cây như cũ (RG-F1-01); lần mở đầu tải cây, cây `ready` không tải lại (RG-F1-02); "Làm mới" tải lại cả cây lỗi (RG-F1-03).
- Không được làm: không đổi `DbTreeRow.tsx`, `dbObjectSource.ts`, `getRowHeight`, animation hàng mới; không đổi `refreshProfile`.
- Phụ thuộc: không có.
- Tiêu chí xong: toggle một node có 100 node anh em → chỉ `DbTreeRow` của node đó render lại (đếm qua mock/Profiler); cây `error` + đổi tab cùng profile → không gọi `GetSchemaTree`; bấm mở lại accordion cây lỗi → gọi lại.

### F2: Làm tròn `estimateSize` của 6 list S3 (R3)
- Mục tiêu: virtualizer của 6 list không ra px lẻ ở cỡ small/large.
- File (sửa): `frontend/src/pages/s3/navbar/ConnectionProfiles.tsx` (dòng 217), `frontend/src/pages/s3/bucket/BucketListView.tsx` (237), `frontend/src/pages/s3/object/ObjectListView.tsx` (236), `frontend/src/components/display/dataGrid/DataGrid.tsx` (98 hàng, 109 cột), `frontend/src/pages/s3/modals/upload/UploadFileList.tsx` (178), `frontend/src/pages/s3/modals/history/HistoryModal.tsx` (153).
- Bước thực hiện:
  1. Mỗi chỗ: `estimateSize: () => <px> * scale` → `estimateSize: () => Math.round(<px> * scale)`; `DataGrid` cột: `Math.round(widths[i] * scale)`.
  2. File nào chưa gọi `useRemeasureOnScale(virtualizer, scale)` thì thêm (mẫu `DbProfiles.tsx:245`).
- Dùng lại: `useUiScale`, `useRemeasureOnScale` (`frontend/src/common/hooks/useUiScale.ts`).
- Hiệu năng: không đổi chi phí.
- Hành vi cũ phải giữ: ở cỡ medium kích thước hàng/cột y như cũ (RG-F2-01).
- Không được làm: không đổi hằng px; không sửa `DeleteKeyList`, `VirtualItemList`, `SqlMessageList`.
- Phụ thuộc: không có.
- Tiêu chí xong: với scale 0.875 và 1.125, `estimateSize` của cả 6 list trả số nguyên (68→60/77, 36→32/41, 100→88/113).

## Test

### Case mới
| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|
| N1 | rust-tester | `rust/tests/sqlite_cursor.rs` (thêm case) hoặc file mới `rust/tests/sqlite_table_rows.rs` qua `dispatch` | 25.000 dòng: `tableRows` 10.000 + `fetch` 10.000 + `fetch` 5.000 `done`; trong lúc cursor tab Data mở, connection thứ hai `INSERT` cùng file < 1 s; huỷ giữa `fetch` → `cancelled`; bảng có dòng bị xoá giữa hai trang bởi connection khác → không lỗi |
| N1 | rust-tester | `rust/tests/unit/drivers/sqlite/split.rs` | chuỗi 600 byte `é`/emoji → kết quả ≤ 500 byte, UTF-8 hợp lệ; `;` trước byte 500 → cắt tại `;` |
| B1 | go-tester | `submodule_conn_mng_regression_test.go`, `submodule_profile_mng_regression_test.go` (tạm) | `tabConnOf`: `closeTab` giữa lúc `open` lỗi → `errTabClosed`; `closeAll` giữa lúc mở → connection mới bị đóng, map rỗng; `prepare` sqlite với secret → NullString; postgres giữ/bỏ secret như cũ |
| F1 | react-tester | `test/pages/sql/utils/flattenTree.test.ts`, `test/pages/sql/stores/dbTreeStore.test.ts`, `test/pages/sql/navbar/DbProfiles*.test.tsx` | cùng input → cùng output `flattenTreeData`; toggle → object của node khác giữ identity; `openProfile` cây lỗi không tải lại, `openProfile(id, true)` tải lại; `toggleProfile` tải lại cây lỗi |
| F2 | react-tester | test của 6 file | `estimateSize` trả số nguyên ở scale 0.875/1.125 |

### Test hồi quy
| Mã | Tester | Đối tượng (qua nơi gọi) | Chuẩn bị | Thao tác (hành vi cũ) | Mong đợi cũ |
|---|---|---|---|---|---|
| RG-N1-01 | rust-tester | `dispatch` `tableRows` + `fetch` (SQLite) | file tạm bảng `t(id INTEGER PRIMARY KEY, v TEXT)` 25.000 dòng | `tableRows` pageSize 10.000, `fetch` tới `done` | cột `id,v` kiểu khai báo như cũ; 25.000 dòng đúng thứ tự `id` tăng; trang cuối `done=true`; `cursorId` của `fetch` khớp `StatementResult.cursorId` |
| RG-N1-02 | rust-tester | `dispatch` `tableRows` | file tạm không có bảng `x` | `tableRows` schema `main` table `x` | lỗi `tableNotFound` |
| RG-N1-03 | rust-tester | `dispatch` `fetch`, `s3b_cancel` | như RG-N1-01 | `fetch` với `cursorId` sai; huỷ trong lúc `fetch` | `cursorNotFound`; `cancelled` |
| RG-N1-04 | rust-tester | `dispatch` `execute` (tab SQL) | file tạm 25.000 dòng | `execute "SELECT * FROM t"` rồi `fetch` | như cũ (test sẵn có `rust/tests/sqlite_cursor.rs` pass nguyên trạng) |
| RG-N1-05 | rust-tester | `first_statement` qua `actor::execute` | SQL ASCII lỗi cú pháp `SELEC 1; SELECT 2` | `execute` | `StatementResult.sql`/error như cũ |
| RG-B1-01 | go-tester | `tabConnOf` qua `queryMng.execute` | native giả (`callNative` stub) trả `connId` 7 | gọi 2 lần cùng tab/profile/db | lần 2 dùng lại connId 7, không gọi `open` |
| RG-B1-02 | go-tester | `tabConnOf` + `closeTab` | `open` giả chặn tới khi `closeTab` chạy, trả connId 8 | `closeTab` giữa chừng | trả `errTabClosed`, connId 8 bị `close` |
| RG-B1-03 | go-tester | `tabConnOf` → `failCall` | `open` trả `nativeError{Code: openFailed}` | gọi khi tab chưa đóng | lỗi `openError` → message DBE016 params `database/host/port` |
| RG-B1-04 | go-tester | `closeAll` | `mains` 1 profile có `dbs` 2 db, `tabs` 2 tab | `closeAll` | gọi `close` cho đủ 5 connId (không trùng main), 2 map rỗng |
| RG-B1-05 | go-tester | `prepare` qua `saveDbProfile` | stored postgres có secret | update postgres `Secret:""`; update đổi sang sqlite | giữ secret cũ; đổi provider → secret NULL |
| RG-F1-01 | react-tester | `DbProfiles` render cây | store cây PG 2 database, 1 ready | mở rộng/thu gọn schema | hàng hiện/ẩn, thụt lề, chevron như cũ (`DbProfilesTree.test.tsx` pass nguyên trạng) |
| RG-F1-02 | react-tester | `dbTreeStore.openProfile` | mock `GetSchemaTree` trả 1 schema | gọi 2 lần | gọi IPC 1 lần, `status` `ready` |
| RG-F1-03 | react-tester | `dbTreeStore.refreshProfile` | cây `error` | `refreshProfile` | gọi lại IPC, `status` `ready` |
| RG-F2-01 | react-tester | 6 list S3 + `DataGrid` | scale 1 | render | `estimateSize` = hằng px như cũ; test sẵn có pass |

- Test cũ phải pass nguyên trạng: `rust/tests/sqlite_cursor.rs`, `rust/tests/unit/drivers/sqlite/actor.rs` (trừ case ghi ở dòng dưới), `rust/tests/unit/drivers/sqlite/split.rs`, `rust/tests/dispatch_open.rs`; `frontend/src/test/pages/sql/navbar/DbProfiles.test.tsx`, `DbProfilesTree.test.tsx`, `DbTreeRow.test.tsx`; `frontend/src/test/pages/s3/navbar/ConnectionProfiles.test.tsx`, `s3/bucket/BucketListView.test.tsx`, `s3/object/ObjectListView.test.tsx`, `s3/modals/upload/UploadFileList.test.tsx`, `s3/modals/history/HistoryModal.test.tsx`, `components/display/dataGrid/DataGrid*.test.tsx`.
- Test cũ được phép sửa theo plan:
  - `rust/tests/unit/drivers/sqlite/actor.rs`, `rust/tests/sqlite_cursor.rs`: case nào assert cursor của `tableRows` giữ câu mở/khoá đọc → đổi thành "không giữ" (theo Q8=A).
  - `frontend/src/test/pages/sql/stores/dbTreeStore.test.ts`: case "openProfile tải lại cây lỗi" → không tải lại khi không có `retryOnError` (theo R3 B4).

## Checklist verifier
- [ ] coverage include: `frontend/src/pages/sql/utils/flattenTree.ts`, `frontend/src/pages/sql/navbar/DbProfiles.tsx`, `frontend/src/pages/sql/stores/dbTreeStore.ts`, 6 file của F2 (C1 ≥ 95%, Lines ≥ 95% từng file).
- [ ] `vitest run` toàn bộ pass, console sạch.
- [ ] `cargo fmt --check`, `cargo clippy ... -D warnings`, `cargo test` (không cần Docker cho branch này) pass.
- [ ] Bài đo N1 (đường nóng): file SQLite tạm 1.000.000 dòng (`id INTEGER PRIMARY KEY, a TEXT, b REAL`), bản release, so `origin/SP-21/release` (trước) với branch (sau): `elapsedMs` trang đầu `tableRows` 10.000 dòng, tổng thời gian `fetch` tới hết, RAM đỉnh; ghi vào log verifier. Chấp nhận khi trang đầu không chậm hơn 10% và tổng Fetch all không chậm hơn 25%; vượt thì báo planner.
- [ ] `go build ./...`, `go vet ./...`, `go tool golangci-lint run ./...` pass; không còn file `*_test.go` mới.
- [ ] Binding: không đổi (`frontend/bindings` không có diff).

## Checklist review
- [ ] bất biến: `closeConns` luôn gọi ngoài `m.mu`; `PagedTable` không giữ `Stmt` giữa hai `next_page`; không `unwrap/expect` ngoài test; comment Rust tiếng Việt theo `rust.md`.
- [ ] hành vi cũ phải đọc lại: RG-N1-01..05, RG-B1-01..05, RG-F1-01..03, RG-F2-01.
- [ ] rủi ro: race `closeAll`/`tabConnOf` (memory 2026-11-22: đánh dấu theo từng lần mở, không theo tabId); `OFFSET` khi có ghi đồng thời giữa hai trang (dòng lệch là chấp nhận, không lỗi).
- [ ] không được đổi: `rust/src/drivers/common.rs`, driver khác SQLite, `DbTreeRow.tsx`, `dbObjectSource.ts`, mọi file `internal/handlers/**`, `models/**`.

## Tiêu chí xong của branch
- [ ] Mở tab Data bảng SQLite lớn, cuộn một trang; từ tab SQL khác `INSERT` vào cùng file → xong ngay (không chờ 5 s).
- [ ] Lỗi cú pháp ở câu có ký tự tiếng Việt dài > 500 byte → câu lỗi hiện không có ký tự `�` ở cuối.
- [ ] Đóng app/`closeAll` trong lúc đang mở database → không rò connection (test Go tạm).
- [ ] Lưu profile SQLite → DB app không có secret.
- [ ] Toggle node cây → chỉ hàng đó render lại; cây lỗi + đổi tab → không toast lặp lại.
- [ ] Cỡ small/large: 6 list S3 không mờ icon/lệch nửa pixel.
- [ ] Report ghi: T3, T4, C2, P5 đóng theo Q3 (không còn định nghĩa trong repo).
