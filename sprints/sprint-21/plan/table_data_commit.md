# Plan SP-21/table_data_commit (R2)

- Thứ tự: branch 4/9. Tách từ `origin/SP-21/release` sau khi PR `SP-21/mongo_redis_connect` đã merge (Q2). Dùng `JsonDocumentList` (branch 3), `table_info` MySQL/SQL Server (branch 2).
- Hợp đồng dùng: `plan.md` §4.1.2 (`commit`), §4.2.2 (`CommitTableChanges`), §4.3 (DBE023–DBE026, DBW001, DBS001, C000018), §4.4 nhóm R2.
- Câu trả lời liên quan: Q4=B (thêm MongoDB: replace/insert/delete theo `_id`, transaction khi replica set/mongos), Q5=A (read-only chỉ SQLite), Q6=A (toast), Q7=B (hỏi khi có xoá, kèm số lượng).

## Task native (rust-native)

### N5: Lệnh `commit`: hợp đồng, dựng câu, SQLite và PostgreSQL (R2)
- Mục tiêu: ghi `ChangeSet` xuống SQLite/PostgreSQL trong một transaction, rollback khi một câu lỗi; SQLite read-only bị từ chối.
- File:
  - `rust/src/protocol/mod.rs` (sửa), `rust/src/dispatch.rs` (sửa), `rust/src/drivers/mod.rs` (sửa)
  - `rust/src/drivers/commit.rs` (tạo: phần dùng chung, thuần, không chạm mạng)
  - `rust/src/drivers/sqlite/actor.rs`, `rust/src/drivers/sqlite/mod.rs` (sửa: truyền `read_only` vào actor)
  - `rust/src/drivers/postgres/actor.rs` (sửa)
- Bước thực hiện:
  1. `protocol/mod.rs`: hằng `READ_ONLY = "readOnly"`; struct `CommitParams`, `RowUpdate`, `RowDelete`, `CommitResult`, `CommitFailure` đúng JSON ở `plan.md` §4.1.2 (`changes` là map tên cột → `Option<String>`, duyệt theo thứ tự `columns`).
  2. `drivers/mod.rs`: `Cmd::Commit(Job<CommitParams, CommitResult>)`; thêm vào `request()`, `reject_cancelled()`; `supported_by`: `Commit` cho `sqlite | postgres | mysql | mariadb | sqlserver | mongodb` (bảng `plan.md` §4.1). Mọi actor phải có nhánh `Cmd::Commit` (driver chưa làm ở task này trả `invalidRequest` "method not supported by driver" như nhánh `ListDatabases` của SQLite; N6/N7 thay bằng cài thật).
  3. `dispatch.rs` `route`: `"commit"` → parse `CommitParams` → `drivers::request(id, conn_id, p, Cmd::Commit)`.
  4. `commit.rs`: `enum Dialect { Sqlite, Postgres, MySql, SqlServer }` với `quote_ident` (SQLite/PG `"x"` nhân đôi `"`, MySQL backtick, SQL Server `[x]` nhân đôi `]`) và placeholder (`?`, `$n`, `?`, `@Pn`). `fn plan(dialect, p: &CommitParams, table_columns: &[ColumnInfo]) -> Result<Vec<Planned>, DbError>` (`Planned { kind: &'static str, key: String, sql: String, params: Vec<Param> }`, `enum Param { Null, Text(String), Bytes(Vec<u8>) }`):
     - Kiểm (`invalidRequest`): `columns` rỗng; mỗi `original`/`inserts[i]` khác độ dài `columns`; khoá trong `changes` không có trong `columns`; tên trong `columns` không có trong `table_columns`.
     - Cột khoá = cột có `pk > 0` theo thứ tự `pk`; không có PK → mọi cột trong `columns`. WHERE: mỗi cột khoá `col = <param>`, giá trị gốc `None` → `col IS NULL` (không param).
     - Thứ tự câu: mọi `deletes` (theo thứ tự gửi) → mọi `updates` → mọi `inserts` (theo thứ tự gửi).
     - UPDATE: `UPDATE <s>.<t> SET c1 = <p>, c2 = <p> WHERE <khoá>`; DELETE: `DELETE FROM <s>.<t> WHERE <khoá>`; INSERT: chỉ các cột có giá trị khác `None` (`INSERT INTO <s>.<t> (c..) VALUES (<p>..)`), mọi cột `None` → `INSERT INTO <s>.<t> DEFAULT VALUES` (MySQL: `INSERT INTO <s>.<t> () VALUES ()`).
     - Giá trị: cột nhị phân (kiểu khai báo chứa, không phân biệt hoa thường, `blob`, `binary`, `bytea`, `image`) nhận chuỗi `0x` + hex (dạng `common::hex` trả ra) → `Param::Bytes` (PG: `Param::Text` với tiền tố `\x` thay `0x`); hex sai → lỗi của chính thay đổi đó (`CommitFailure.message = "invalid hex value for column <c>"`). Cột khác → `Param::Text`.
     - PostgreSQL: mọi placeholder viết `CAST($n AS <ty>)` với `<ty>` = `ColumnInfo.ty` của cột.
     - `key` (cho thông báo): `c=v` của cột khoá (UPDATE/DELETE) hoặc các cột khác `None` (INSERT), nối `", "`, `None` → `NULL`, mỗi giá trị cắt 50 ký tự, cả chuỗi cắt 200 ký tự (ranh giới ký tự) kèm `…`; INSERT toàn `None` → `DEFAULT VALUES`.
  5. Chạy (mỗi driver): đọc `table_info` của chính driver (`schema`, `table`; không có → `tableNotFound`), `commit::plan`, rồi `BEGIN` → chạy từng câu, số dòng ảnh hưởng phải đúng 1 (khác 1 → `CommitFailure { kind, key, message: "expected 1 row, matched <n>" }`) → lỗi DB → `CommitFailure { message: <thông báo DB> }` → khi có failure: `ROLLBACK`, trả `Ok(CommitResult { applied: 0, total, transaction: true, failure: Some(..) })`; hết câu: `COMMIT`, trả `applied = total`. Huỷ (`cancel`) giữa chừng → `ROLLBACK`, trả `cancelled`. `total = 0` → trả `applied 0` không mở transaction.
  6. SQLite: `run` nhận thêm `read_only: bool` (từ `OpenParams.read_only` ở `sqlite::open`); `Cmd::Commit` khi `read_only` → `Err(DbError::new(READ_ONLY, "connection is read-only"))` trước mọi câu. Transaction `BEGIN IMMEDIATE`; bind bằng sqlx (`Text` → `&str`, `Bytes` → `&[u8]`, `Null` → `Option::<&str>::None`); số dòng = `rows_affected()`.
  7. PostgreSQL: transaction của `tokio-postgres`; câu chuẩn bị bằng `prepare_typed` với mọi tham số kiểu `TEXT`; số dòng từ `execute`.
  8. Lệnh `Commit` tới actor đang `hold` cursor → `hold` bỏ cursor như mọi lệnh khác (không đổi `common.rs`).
- Dùng lại: `sqlite::schema::table_info`, `postgres::schema::table_info`, `quote_ident` sẵn có, `common::hex` (dạng `0x..`), `CancelSignal`.
- Hiệu năng: số câu = số thay đổi (người dùng sửa tay, nhỏ); một round trip mỗi câu, không chạm đường đọc dòng.
- Hành vi cũ phải giữ: mọi `method` cũ của `route` (RG-N5-01); `tableRows`/`fetch` sau commit vẫn chạy trên cùng connection (RG-N5-02).
- Không được làm: không sinh SQL ở Go/FE; không đổi `common.rs`, `hold`, đường đọc dòng; không thêm read-only cho DB mạng (Q5=A).
- Phụ thuộc: không có.
- Tiêu chí xong: SQLite và PG (Docker `postgres`): sửa 2 ô + thêm 1 dòng + xoá 1 dòng → `applied 4`, dữ liệu đúng; câu thứ 3 vi phạm UNIQUE → `failure.kind`, `key`, DB không đổi; bảng không PK có 2 dòng trùng, xoá 1 → `failure.message` "expected 1 row, matched 2", DB không đổi; SQLite read-only → `readOnly`; BLOB `0x0aff` ghi đúng 2 byte.

### N6: `commit` cho MySQL/MariaDB và SQL Server (R2)
- Mục tiêu: như N5 cho `mysql`, `mariadb`, `sqlserver`.
- File: `rust/src/drivers/mysql/actor.rs` (sửa), `rust/src/drivers/sqlserver/actor.rs` (sửa)
- Bước thực hiện:
  1. MySQL/MariaDB: `table_info` của branch 2, `commit::plan(Dialect::MySql, ..)`, `START TRANSACTION`/`COMMIT`/`ROLLBACK` của `mysql_async`; tham số `Text` → `Value::Bytes(utf8)`, `Bytes` → `Value::Bytes`, `Null` → `Value::NULL`. Số dòng của UPDATE lấy **số dòng khớp** (`Rows matched: N` trong `info()` của kết quả), không lấy `affected_rows()` (MySQL không đếm dòng giá trị không đổi); DELETE/INSERT lấy `affected_rows()`. Không đổi cờ kết nối (`CLIENT_FOUND_ROWS`) vì làm đổi `rowsAffected` của tab SQL. Crate không có `info()` ở bản đang dùng → dừng và báo planner.
  2. SQL Server: `table_info` của branch 2, `commit::plan(Dialect::SqlServer, ..)`, `BEGIN TRANSACTION`/`COMMIT TRANSACTION`/`ROLLBACK TRANSACTION`; bind `Text` → `&str` (NVARCHAR), `Bytes` → `&[u8]`, `Null` → `Option::<&str>::None`; số dòng từ `rows_affected()`. Câu commit không làm phiên "bẩn" (transaction đã kết thúc khi trả lời), không bật cờ "connection was reset".
- Dùng lại: `commit.rs` (N5).
- Hiệu năng: như N5.
- Hành vi cũ phải giữ: `execute` MySQL/SQL Server như cũ, `rowsAffected` của UPDATE trong tab SQL không đổi (RG-N6-01); SQL Server nối lại phiên sạch im lặng (RG-N6-02).
- Không được làm: không đổi `in_tx`/`cancel_safe`; không đổi `OptsBuilder`.
- Phụ thuộc: N5.
- Tiêu chí xong: Docker mysql/mariadb/mssql: kịch bản N5; UPDATE giá trị bằng giá trị cũ dạng chữ khác (`1.0` → cột INT đang 1) → `applied` tính đủ, không báo "matched 0".

### N7: `commit` cho MongoDB (R2, Q4)
- Mục tiêu: replace/insert/delete document theo `_id`; transaction khi server là replica set hoặc mongos; standalone chạy lần lượt, dừng ở lỗi đầu tiên.
- File: `rust/src/drivers/mongodb/actor.rs` (sửa), `rust/src/drivers/mongodb/commit.rs` (tạo)
- Bước thực hiện:
  1. Kiểm: `columns == ["document"]` (khác → `invalidRequest`); `schema` = database, `table` = collection.
  2. Mỗi thay đổi đọc JSON bằng đúng cách `command.rs` đọc document (`serde_json` → `Document`, Extended JSON). `_id` lấy từ document gốc (`original[0]`); thiếu `_id` → failure "document has no _id". JSON mới sai → failure "invalid JSON: <lỗi>". Ô insert `None`/chuỗi rỗng → document rỗng `{}`.
  3. Lệnh: delete → `{"delete": c, "deletes": [{"q": {"_id": id}, "limit": 1}]}`; update (thay cả document) → `{"update": c, "updates": [{"q": {"_id": id}, "u": <doc mới>, "multi": false, "upsert": false}]}`; insert → `{"insert": c, "documents": [<doc>]}`. Kết quả: có `writeErrors` → failure `writeErrors[0].errmsg`; `n != 1` → failure "expected 1 document, matched <n>". Thứ tự: deletes → updates → inserts. `key` = `_id=<Extended JSON gọn của _id>` (insert: `_id` của doc nếu có, không thì `{}`), cắt 200 ký tự.
  4. Dò kiểu server mỗi lần commit: `{"hello": 1}` trên `admin`; có `setName` (chuỗi) hoặc `msg == "isdbgrid"` → dùng transaction: `Client::start_session`, `ClientSession::start_transaction`, mỗi lệnh `Database::run_command(doc).session(&mut session)`, failure → `abort_transaction`, trả `applied 0, transaction true`; hết lệnh → `commit_transaction` (lỗi commit → `Err(sqlError)` với thông báo server). Không phải → chạy lần lượt không session, dừng ở failure đầu tiên, trả `applied = số lệnh đã thành công trước đó, transaction false`.
  5. Huỷ giữa chừng: transaction → abort, trả `cancelled`; standalone → dừng, trả `cancelled` (lệnh đã chạy giữ nguyên).
- Dùng lại: cách đọc Extended JSON của `command.rs`, `ejson.rs` (in `_id`), `Client`/`Database` trong actor.
- Hiệu năng: như N5; `hello` một round trip mỗi lần commit.
- Hành vi cũ phải giữ: `execute`, `tableRows` MongoDB như branch 3 (RG-N7-01).
- Không được làm: không đổi `command.rs` (branch `mongo_shell_syntax` sửa file này), `ejson.rs`; không cache kiểu server.
- Phụ thuộc: N5.
- Tiêu chí xong: Docker mongo (standalone): sửa 1 + xoá 1 + thêm 1 → `applied 3`; lệnh thứ 2 lỗi (`_id` bị đổi trong JSON) → `applied 1, transaction false`, document đầu đã đổi; mongo khởi tạo replica set 1 node (test dựng bằng `rs.initiate` trong test hoặc container riêng — rust-tester ghi rõ cách dựng) → lỗi lệnh 2 → `applied 0, transaction true`, không document nào đổi.

## Task backend (go-backend)

### B4: Handler `CommitTableChanges` (R2)
- Mục tiêu: chuyển `ChangeSet` sang Rust trên connection của tab, đổi kết quả thành message.
- File:
  - `models/db/commit_input.go` (tạo), `models/db/commit_output.go` (tạo), `models/alias.go` (sửa: re-export 4 type)
  - `internal/modules/db/module.go` (sửa: mã message, method public)
  - `internal/modules/db/submodule_query_mng.go` (sửa: `commitChanges`)
  - `internal/modules/db/submodule_native_mng.go` (sửa: `readOnly` → DBE023 trong `errorCodeMessage`)
  - `internal/handlers/db_handler.go` (sửa)
- Bước thực hiện:
  1. Model đúng `plan.md` §4.2.2: `CommitTableChangesInput`, `CommitRowUpdate`, `CommitRowDelete`, `CommitTableChangesOutput`.
  2. `module.go`: khai báo `DBE023`–`DBE026`, `DBW001`, `DBS001` (comment = nội dung en ở §4.3); `func (m *Module) CommitTableChanges(ctx context.Context, input models.CommitTableChangesInput) models.Output[models.CommitTableChangesOutput]` có doc comment.
  3. `submodule_query_mng.go` `commitChanges`: `TabId`, `ProfileId`, `Table` rỗng hoặc `Columns` rỗng → `ThrowError(DBE001)`. `connId, err := tabConnOf(ctx, ProfileId, Database, TabId)`, xử lý lỗi giống hệt `openTableRows` (`errNotConnected` → DBE014, `errTabClosed`/ctx huỷ → `Result=false` im lặng, lỗi mở → `failCall`). Gọi `callNative[commitResult](ctx, m.native, "commit", commitParams{...})` trong `withCallContext(..., queryTimeout)`; lỗi → `logCallFailure` (không log dữ liệu) + `failCall(ctx, output, err, queryTimeout, map[string]any{"name": input.Table})`.
  4. Kết quả: `output.Body = {Applied, Total, Transaction}`. `Failure == nil` → `AddMessage(Success DBS001 {count: Applied})`, trả output. Có failure → message lỗi theo `kind` (`update` → DBE024, `insert` → DBE025, `delete` → DBE026; params `{key, detail}`); thêm `Warn DBW001 {applied}` khi `!Transaction && Applied > 0`; `return output.ThrowError(msgs...)` (giữ `Body` để FE đọc `applied`).
  5. `errorCodeMessage`: `readOnly` → DBE023 (thêm hằng `codeReadOnly` cạnh các hằng ở dòng 19-27).
  6. Handler: `func (h *DbHandler) CommitTableChanges(ctx context.Context, input models.CommitTableChangesInput) models.Output[models.CommitTableChangesOutput]` gọi module.
- Dùng lại: `tabConnOf`, `withCallContext`, `failCall`, `logCallFailure`, `callNative`, `queryTimeout`.
- Hiệu năng: không chạm đường nóng.
- Hành vi cũ phải giữ: `ExecuteSql`, `OpenTableRows`, `FetchRows` như cũ (RG-B4-01); mã lỗi Rust cũ map như cũ (RG-B4-02).
- Không được làm: không dựng SQL, không đọc PK ở Go; không đổi `tabConnOf`.
- Phụ thuộc: N5 (chạy thật), không cần cho build.
- Tiêu chí xong: test Go tạm với native giả: thành công → `Result=true`, message DBS001 `{count: 3}`; failure update → `Result=false`, DBE024 `{key, detail}`, `Body.Applied=0`; Mongo `transaction=false, applied=2` → DBE02x + DBW001 `{applied: 2}`; `readOnly` → DBE023.
- Cần sinh lại bindings: có | sqlc: không

## Task frontend (react-frontend)

### F8: Nút Commit tab Data (R2)
- Mục tiêu: Commit ghi thay đổi đang chờ, hỏi khi có xoá, báo bằng toast, xong thì nạp lại và `Changed rows` về 0.
- File:
  - `frontend/src/pages/sql/utils/tableCommit.ts` (tạo)
  - `frontend/src/pages/sql/components/tableStructure/TableDataView.tsx` (sửa)
  - `frontend/src/pages/sql/hooks/useTableEdits.ts` (sửa: chỉ doc comment của `getChangeSet`)
  - `frontend/src/locales/<7>/pages/sql/tableStructure.json`, `.../components/modals/confirmModal.json`, `.../messages/ipcMessage.json` (sửa)
- Bước thực hiện:
  1. `tableCommit.ts`: `toCommitInput(ref: { tabId; profileId; database: string | null; schema; table }, columns: string[], cs: ChangeSet): CommitTableChangesInput` (bỏ `rowIndex`; `inserts` đảo thứ tự thành cũ → mới, vì `newRows` để dòng mới nhất trước; `database` chỉ gửi khi khác `null`). `commitTableChanges(input, signal): Promise<{ ok: boolean; applied: number }>`: `callIPC(CommitTableChanges, [input], { signal, rejectAction: out => { applied = out?.body?.applied ?? 0 } })`, `ok = output !== null`.
  2. `TableDataView.tsx`: lấy thêm `getChangeSet`; `readOnly` = profile `sqlite` có `config.readOnly` (selector hẹp); state `committing`; `AbortController` trong ref, abort khi unmount.
  3. `onClickCommit` (`useCallback`): `cs = getChangeSet()`; `total = updates + inserts + deletes`; `deletes > 0` → `ConfirmModal.show({ type: 'warning', confirmCode: 'C000018', params: { total, count: deletes } })`, từ chối → return. `setCommitting(true)` → `await commitTableChanges(...)` → nếu `signal.aborted` → return (không set state). `ok` hoặc (`provider === 'mongodb'` và `applied > 0`) → `rollback()`, `setSelectedRows([])`, `refresh()`. Không thì giữ nguyên thay đổi. Cuối cùng `setCommitting(false)`.
  4. Nút Commit (dòng 123-129): `disabled = !dirty || readOnly || committing || loadingMore`, `loading = committing`, `onClick = onClickCommit`. Chỉ khi `readOnly` mới bọc `Tooltip` (span `inline-flex` như hiện tại) với `edit.commitReadOnly`; bỏ `edit.commitUnsupported`. Trong lúc `committing`: Refresh, Add row, Delete, Rollback `disabled`.
  5. i18n 7 ngôn ngữ (§4.4 nhóm R2, §4.3): `edit.commitReadOnly`, `edit.invalidJson`; xoá key `edit.commitUnsupported` khỏi 7 file; `C000018` vào `confirmModal.json`; DBE023–DBE026, DBW001, DBS001 vào `ipcMessage.json` nhóm `db`.
- Dùng lại: `ConfirmModal`, `callIPC` (`rejectAction` nhận `Output` kèm `body`), `useTableEdits.getChangeSet` (useTableEdits.ts:120-130), `useTableRows.refresh`, `setTableDirty`.
- Hiệu năng: payload tỉ lệ số dòng đổi; không copy `rows`.
- Hành vi cũ phải giữ: sửa ô/thêm/xoá/rollback/refresh (C000014)/dirty khi đóng tab như cũ (RG-F8-01, RG-F8-02); profile mạng không read-only (Q5=A).
- Không được làm: không sinh SQL ở FE; không đổi `useTableRows`, `DataGrid`, `useGridEdit`.
- Phụ thuộc: B4 (bindings).
- UI 3 cỡ: nút dùng wrapper `Button size="xs"` sẵn có; không thêm phần tử kích thước cố định.
- Tiêu chí xong: sửa 2 ô + thêm 1 dòng → Commit (không hỏi) → toast "Committed 3 change(s)." → lưới nạp lại, "Changed rows: 0"; có xoá 2 dòng → hỏi "… 2 row(s) will be deleted." → Huỷ thì không gọi IPC; lỗi → toast DBE02x, thay đổi giữ nguyên; profile SQLite read-only → Commit khoá, tooltip "The profile is read-only.".

### F9: Sửa document MongoDB trong `JsonDocumentList` (R2, Q4)
- Mục tiêu: tab Data collection MongoDB sửa/thêm/xoá document trước khi Commit.
- File:
  - `frontend/src/components/display/jsonList/JsonDocumentList.tsx` (sửa), `JsonDocumentList.module.css` (sửa)
  - `frontend/src/pages/sql/components/tableStructure/TableDataView.tsx` (sửa)
- Bước thực hiện:
  1. Props thêm `edit?: GridEdit` (type từ `components/display/dataGrid/useGridEdit`) và `invalidJsonText?: string`. Có `edit`: danh sách = `edit.newRows` (trên cùng, index 0..newCount-1) rồi các dòng đã tải; gutter: dòng mới hiện `edit.labels.rowNew`, dòng đã tải hiện số thứ tự (index + 1), dòng sửa/xoá thêm chữ `labels.rowEdited`/`labels.rowDeleted` (màu `var(--mantine-color-yellow-6)`/`var(--mantine-color-red-6)`); dòng xoá `opacity: 0.5` và `readOnly`.
  2. Giá trị hiển thị: dòng mới = `newRows[i][0]`; dòng đã tải có sửa = `edit.edited.get(index)?.get(0)`, không sửa = giá trị gốc (format thụt lề như branch 3). `JsonInput` không `readOnly` (trừ dòng xoá), `validationError={invalidJsonText}`, state nháp cục bộ theo hàng; `onBlur` → `edit.onSetCell(gridRow, 0, nháp === bảnFormatGốc ? giáTrịGốc : (nháp === '' ? null : nháp))` (không đổi gì thì không tạo thay đổi).
  3. Chọn dòng bằng click gutter: click thường → `[row]`; Ctrl/Cmd+click → thêm/bỏ dòng; Shift+click → khoảng từ dòng neo; gọi `edit.onSelectionChange`; gutter được chọn có nền `var(--mantine-color-blue-light)` và `aria-selected`.
  4. `TableDataView.tsx` khi `mongodb`: hiện lại Add row, Delete/Restore, Commit, Rollback, Changed rows (Fit columns vẫn ẩn), truyền `edit` và `invalidJsonText={t('edit.invalidJson')}` cho `JsonDocumentList`; Commit dùng đúng luồng F8.
- Dùng lại: `GridEdit`, `isAllDeletedLoaded`, `useTableEdits` (một cột `document`).
- Hiệu năng: state nháp chỉ ở hàng đang mount; cập nhật `edits` khi blur (không mỗi phím).
- Hành vi cũ phải giữ: chế độ chỉ đọc của kết quả tab SQL MongoDB như branch 3 (RG-F9-01).
- Không được làm: không đổi `useGridEdit.ts`, `DataGrid.tsx`.
- Phụ thuộc: F8.
- UI 3 cỡ: gutter rộng `3rem`; chữ trạng thái `size="xs"` cho xuống dòng trong gutter; khung JSON co theo chiều ngang.
- Tiêu chí xong: sửa document → blur → "Changed rows: 1"; sửa rồi trả lại đúng nội dung → "Changed rows: 0"; Add row → khung trống trên cùng; chọn 2 dòng Shift+click → Delete → 2 dòng mờ; Commit → toast thành công, nạp lại.

## Test

### Case mới
| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|
| N5 | rust-tester | `rust/tests/unit/drivers/commit.rs` (unit `plan`), `rust/tests/sqlite_commit.rs`, `rust/tests/postgres_commit.rs` (Docker) | quote từng dialect; PK nhiều cột; không PK + `IS NULL`; INSERT chỉ cột khác NULL, DEFAULT VALUES; thứ tự delete→update→insert; hex BLOB/bytea; lỗi validate → `invalidRequest`; rollback khi lỗi câu 3; "matched 2"; read-only; huỷ |
| N6 | rust-tester | `rust/tests/mysql_commit.rs`, `rust/tests/mssql_commit.rs` (Docker) | như N5; UPDATE giá trị không đổi dạng chữ khác vẫn đếm khớp |
| N7 | rust-tester | `rust/tests/mongo_commit.rs` (Docker standalone + replica set 1 node) | replace/insert/delete; thiếu `_id`; JSON sai; standalone dừng giữa chừng `applied`; replica set rollback |
| B4 | go-tester | `submodule_query_mng_regression_test.go` (tạm) | thành công/failure 3 kind/DBW001/readOnly/input rỗng/tab đóng im lặng |
| F8 | react-tester | `test/pages/sql/utils/tableCommit.test.ts`, `tableStructure/TableDataView.test.tsx` | `toCommitInput` (đảo inserts, không `rowIndex`, `database` null); confirm khi có xoá (huỷ/đồng ý); ok → rollback + refresh; fail giữ edits; Mongo fail `applied>0` → reload; read-only khoá + tooltip; unmount giữa chừng không set state |
| F9 | react-tester | `JsonDocumentList.test.tsx`, `TableDataView.test.tsx` | hiển thị dòng mới/sửa/xoá; blur không đổi → không thay đổi; chọn click/Ctrl/Shift; Mongo hiện nút sửa |

### Test hồi quy
| Mã | Tester | Đối tượng (qua nơi gọi) | Chuẩn bị | Thao tác (hành vi cũ) | Mong đợi cũ |
|---|---|---|---|---|---|
| RG-N5-01 | rust-tester | `dispatch::route` | — | method lạ; `open`/`execute`/`tableRows` SQLite | `invalidRequest` "unknown method"; kết quả như cũ |
| RG-N5-02 | rust-tester | `tableRows` → `commit` → `fetch` cùng conn SQLite | bảng 25.000 dòng | `tableRows`, `commit` 1 thay đổi, `fetch` cursor cũ | `fetch` cũ → `cursorNotFound` (cursor bị bỏ như mọi lệnh khác); `tableRows` mới chạy được |
| RG-N6-01 | rust-tester | `execute` MySQL `UPDATE t SET v=v` | Docker mysql | chạy trong tab SQL | `rowsAffected` như cũ (0) |
| RG-N6-02 | rust-tester | test sẵn có `rust/tests/mssql*.rs` | Docker mssql | — | pass nguyên trạng |
| RG-N7-01 | rust-tester | `execute`/`tableRows` MongoDB | Docker mongo | lệnh JSON | như branch 3 |
| RG-B4-01 | go-tester | `executeSql`, `openTableRows` | native giả | gọi như cũ | output như cũ |
| RG-B4-02 | go-tester | `errorCodeMessage` | mã `sqlError`, `tableNotFound`, `internal` | map | DBE006, DBE007, DBE008 |
| RG-F8-01 | react-tester | `TableDataView` + `useTableEdits` | rows 3 dòng | sửa ô, thêm dòng, xoá, Rollback | `Changed rows` đúng; Rollback về 0 |
| RG-F8-02 | react-tester | `TableDataView` Refresh khi dirty | dirty | Refresh | hỏi C000014, đồng ý → rollback + refresh |
| RG-F9-01 | react-tester | `SqlResultPanel` Mongo | provider `mongodb` | render | `JsonDocumentList` chỉ đọc, không gutter chọn |

- Test cũ phải pass nguyên trạng: `test/pages/sql/hooks/useTableEdits.test.ts`, `hooks/useTableRows.test.tsx`, `utils/dirtyTables.test.ts`, `stores/sqlTabStore.dirty.test.ts`, `components/display/dataGrid/DataGrid*.test.tsx`, `tableStructure/TableStructureDetail.data.test.tsx`; Rust: mọi test hiện có của 6 driver.
- Test cũ được phép sửa theo plan: `test/pages/sql/components/tableStructure/TableDataView.test.tsx`: case assert Commit luôn khoá + tooltip `edit.commitUnsupported` → Commit bật khi dirty (R2); `rust/tests/unit/dispatch.rs`, `rust/tests/unit/protocol/mod.rs`: thêm biến thể/method mới (không sửa assert cũ).

## Checklist verifier
- [ ] coverage include: `tableCommit.ts`, `TableDataView.tsx`, `useTableEdits.ts`, `JsonDocumentList.tsx`.
- [ ] Docker + `S3B_REQUIRE_DB=1 cargo test` tuần tự: commit 6 driver, 0 skip; replica set Mongo chạy thật (ghi cách dựng).
- [ ] `go-tester` regression; bindings sinh lại: `CommitTableChanges` có trong `frontend/bindings/.../dbhandler`, model `CommitTableChangesInput/Output` có class; `tsc --noEmit` pass.
- [ ] Message DBE023–DBE026, DBW001, DBS001 và `C000018`, `edit.commitReadOnly`, `edit.invalidJson` đủ 7 ngôn ngữ; `edit.commitUnsupported` không còn ở cả 7 file.

## Checklist review
- [ ] bất biến: mọi `callIPC` mới kiểm `signal.aborted` sau `await` trước khi set state; transaction luôn kết thúc (commit hoặc rollback) trên mọi nhánh kể cả huỷ; tên định danh qua `quote_ident`, giá trị qua tham số (không nối chuỗi giá trị vào SQL); không log giá trị ô.
- [ ] hành vi cũ phải đọc lại: RG-N5-01..02, RG-N6-01..02, RG-N7-01, RG-B4-01..02, RG-F8-01..02, RG-F9-01.
- [ ] rủi ro: UPDATE/DELETE trúng nhiều dòng (bảng không PK) — phải lỗi + rollback; MySQL "matched" khác "affected"; Mongo standalone ghi một phần (DBW001 + nạp lại); commit trong lúc Fetch all (nút khoá).
- [ ] không được đổi: `common.rs`, `command.rs`, `useTableRows.ts`, `DataGrid.tsx`, `useGridEdit.ts`, `tabConnOf`.

## Tiêu chí xong của branch
- [ ] SQLite, PostgreSQL, MySQL, MariaDB, SQL Server, MongoDB: sửa/thêm/xoá → Commit → toast thành công, dữ liệu nạp lại, `Changed rows` 0.
- [ ] Lỗi một câu: toast có thông báo DB và khoá dòng gây lỗi, DB không đổi (MongoDB standalone: thêm cảnh báo DBW001, lưới nạp lại).
- [ ] Có xoá → hỏi kèm số dòng; profile SQLite read-only → không Commit được.
