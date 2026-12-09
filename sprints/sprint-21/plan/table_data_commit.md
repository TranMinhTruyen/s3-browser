# Plan SP-21/table_data_commit (R2)

- Thứ tự: branch 4/9. Tách từ `origin/SP-21/release` sau khi PR `SP-21/mongo_redis_connect` đã merge (Q2). Dùng trạng thái sửa MongoDB ở Grid/Tree (`components/display/mongoView/**`, branch 3 R10 F19–F22: mỗi thay đổi là cả document canonical trong `useTableEdits` cột `document`), `table_info` MySQL/SQL Server (branch 2).
- Hợp đồng dùng: `plan.md` §4.1.2 (`commit`), §4.1.6 (document MongoDB canonical), §4.2.2 (`CommitTableChanges`), §4.3 (DBE023–DBE026, DBW001, DBS001, C000018), §4.4 nhóm R2.
- Câu trả lời liên quan: Q4=B (thêm MongoDB: replace/insert/delete theo `_id`, transaction khi replica set/mongos), Q5=A (read-only chỉ SQLite), Q6=A (toast), Q7=B (hỏi khi có xoá, kèm số lượng), Q26=A (SQLite bật WAL khi mở, chỉ khi file chưa WAL và connection không read-only), Q27 (làm ở branch này), Q28 (test cursor + ghi/Commit chéo connection, đo `sqlite_perf`), Q29=A, Q30=A (N14 bước 1–2 đúng như đã viết), Q32=A, Q33=A (R10: branch 3 làm trạng thái sửa Mongo + canonical EJSON, branch này làm lệnh commit + nối).
- Nền code: sau N13 (branch 3): `rust/src/drivers/sqlite/mod.rs` đã ở kiến trúc `drivers/actor.rs` + `context.rs`; N14 chỉ sửa `sqlite/mod.rs`.

## Task native (rust-native)

### N5: Lệnh `commit`: hợp đồng, dựng câu, SQLite và PostgreSQL (R2)
- Mục tiêu: ghi `ChangeSet` xuống SQLite/PostgreSQL trong một transaction, rollback khi một câu lỗi; SQLite read-only bị từ chối.
- File:
  - `rust/src/protocol/mod.rs` (sửa), `rust/src/dispatch.rs` (sửa), `rust/src/drivers/mod.rs` (sửa)
  - `rust/src/drivers/commit.rs` (tạo: phần dùng chung, thuần, không chạm mạng)
  - `rust/src/drivers/actor.rs` (sửa: `Methods.commit`, method trait `commit`, nhánh `run`; kiến trúc sau N13, `plan.md` §4.1.5)
  - `rust/src/drivers/sqlite/actor.rs`, `rust/src/drivers/sqlite/mod.rs` (sửa: field `read_only` của `sqlite::actor::Session`)
  - `rust/src/drivers/postgres/actor.rs` (sửa)
- Bước thực hiện:
  1. `protocol/mod.rs`: hằng `READ_ONLY = "readOnly"`; struct `CommitParams`, `RowUpdate`, `RowDelete`, `CommitResult`, `CommitFailure` đúng JSON ở `plan.md` §4.1.2 (`changes` là map tên cột → `Option<String>`, duyệt theo thứ tự `columns`).
  2. (theo `plan.md` §4.1.5, kiến trúc sau N13) `drivers/mod.rs`: `Cmd::Commit(Job<CommitParams, CommitResult>)`; thêm vào `request()`, `reject_cancelled()`, `supported_by` (`Commit → m.commit`). `drivers/actor.rs`: `Methods.commit: bool`; method trait `fn commit(&mut self, p: &CommitParams, cancel: &CancelSignal) -> impl Future<Output = DbResult<CommitResult>> + Send` mặc định `Err(unsupported())`; nhánh `Cmd::Commit` trong `run` theo mẫu metadata (`res = driver.commit(..)` → `set_running(id, 0)` → `after_command` → reply). `commit: true` trong `METHODS` của sqlite, postgres (task này), mysql/mariadb, sqlserver (N6), mongodb (N7); redis giữ mặc định.
  3. `dispatch.rs` `route`: `"commit"` → parse `CommitParams` → `ask(id, conn_id, p, Cmd::Commit)`.
  4. `commit.rs`: `enum Dialect { Sqlite, Postgres, MySql, SqlServer }` với `quote_ident` (SQLite/PG `"x"` nhân đôi `"`, MySQL backtick, SQL Server `[x]` nhân đôi `]`) và placeholder (`?`, `$n`, `?`, `@Pn`). `fn plan(dialect, p: &CommitParams, table_columns: &[ColumnInfo]) -> Result<Vec<Planned>, DbError>` (`Planned { kind: &'static str, key: String, sql: String, params: Vec<Param> }`, `enum Param { Null, Text(String), Bytes(Vec<u8>) }`):
     - Kiểm (`invalidRequest`): `columns` rỗng; mỗi `original`/`inserts[i]` khác độ dài `columns`; khoá trong `changes` không có trong `columns`; tên trong `columns` không có trong `table_columns`.
     - Cột khoá = cột có `pk > 0` theo thứ tự `pk`; không có PK → mọi cột trong `columns`. WHERE: mỗi cột khoá `col = <param>`, giá trị gốc `None` → `col IS NULL` (không param).
     - Thứ tự câu: mọi `deletes` (theo thứ tự gửi) → mọi `updates` → mọi `inserts` (theo thứ tự gửi).
     - UPDATE: `UPDATE <s>.<t> SET c1 = <p>, c2 = <p> WHERE <khoá>`; DELETE: `DELETE FROM <s>.<t> WHERE <khoá>`; INSERT: chỉ các cột có giá trị khác `None` (`INSERT INTO <s>.<t> (c..) VALUES (<p>..)`), mọi cột `None` → `INSERT INTO <s>.<t> DEFAULT VALUES` (MySQL: `INSERT INTO <s>.<t> () VALUES ()`).
     - Giá trị: cột nhị phân (kiểu khai báo chứa, không phân biệt hoa thường, `blob`, `binary`, `bytea`, `image`) nhận chuỗi `0x` + hex (dạng `common::hex` trả ra) → `Param::Bytes` (PG: `Param::Text` với tiền tố `\x` thay `0x`); hex sai → lỗi của chính thay đổi đó (`CommitFailure.message = "invalid hex value for column <c>"`). Cột khác → `Param::Text`.
     - PostgreSQL: mọi placeholder viết `CAST($n AS <ty>)` với `<ty>` = `ColumnInfo.ty` của cột.
     - `key` (cho thông báo): `c=v` của cột khoá (UPDATE/DELETE) hoặc các cột khác `None` (INSERT), nối `", "`, `None` → `NULL`, mỗi giá trị cắt 50 ký tự, cả chuỗi cắt 200 ký tự (ranh giới ký tự) kèm `…`; INSERT toàn `None` → `DEFAULT VALUES`.
  5. Chạy (mỗi driver): đọc `table_info` của chính driver (`schema`, `table`; không có → `tableNotFound`), `commit::plan`, rồi `BEGIN` → chạy từng câu, số dòng ảnh hưởng phải đúng 1 (khác 1 → `CommitFailure { kind, key, message: "expected 1 row, matched <n>" }`) → lỗi DB → `CommitFailure { message: <thông báo DB> }` → khi có failure: `ROLLBACK`, trả `Ok(CommitResult { applied: 0, total, transaction: true, failure: Some(..) })`; hết câu: `COMMIT`, trả `applied = total`. Huỷ (`cancel`) giữa chừng → `ROLLBACK`, trả `cancelled`. `total = 0` → trả `applied 0` không mở transaction.
  6. SQLite: `sqlite::actor::Session` thêm field `read_only: bool` (gán từ `OpenParams.read_only` ở `sqlite::open` khi dựng `Session`); `commit` khi `read_only` → `Err(DbError::new(READ_ONLY, "connection is read-only"))` trước mọi câu. Transaction `BEGIN IMMEDIATE`; bind bằng sqlx (`Text` → `&str`, `Bytes` → `&[u8]`, `Null` → `Option::<&str>::None`); số dòng = `rows_affected()`.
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
  1. Kiểm: `columns == ["document"]` (khác → `invalidRequest`); `schema` = database, `table` = collection. Hợp đồng giữ nguyên sau R10: FE gửi `columns` = `["document"]`, `original[0]`, `changes.document`, `inserts[i][0]` là chuỗi canonical Extended JSON của **cả document** (`plan.md` §4.1.6).
  2. Mỗi thay đổi đọc JSON bằng đúng cách `command.rs` đọc document (`serde_json` → `Document`, Extended JSON) và phải giữ kiểu canonical: `{"$numberInt":"5"}` → Int32, `{"$numberLong":"9007199254740993"}` → Int64 (đủ chính xác), `{"$numberDouble":"2.0"}` → Double, `{"$date":{"$numberLong":"…"}}` → Date. Trước khi viết phần ghi: thêm test round-trip (đọc chuỗi canonical → `Document` → `ejson::document_to_string` ra đúng chuỗi ban đầu) cho 4 kiểu trên; đường đọc của `command.rs` không giữ kiểu → dừng, báo planner (rủi ro #24). `_id` lấy từ document gốc (`original[0]`); thiếu `_id` → failure "document has no _id". JSON mới sai → failure "invalid JSON: <lỗi>". Ô insert `None`/chuỗi rỗng → document rỗng `{}`.
  3. Lệnh: delete → `{"delete": c, "deletes": [{"q": {"_id": id}, "limit": 1}]}`; update (thay cả document) → `{"update": c, "updates": [{"q": {"_id": id}, "u": <doc mới>, "multi": false, "upsert": false}]}`; insert → `{"insert": c, "documents": [<doc>]}`. Kết quả: có `writeErrors` → failure `writeErrors[0].errmsg`; `n != 1` → failure "expected 1 document, matched <n>". Thứ tự: deletes → updates → inserts. `key` = `_id=<Extended JSON gọn của _id>` (insert: `_id` của doc nếu có, không thì `{}`), cắt 200 ký tự.
  4. Dò kiểu server mỗi lần commit: `{"hello": 1}` trên `admin`; có `setName` (chuỗi) hoặc `msg == "isdbgrid"` → dùng transaction: `Client::start_session`, `ClientSession::start_transaction`, mỗi lệnh `Database::run_command(doc).session(&mut session)`, failure → `abort_transaction`, trả `applied 0, transaction true`; hết lệnh → `commit_transaction` (lỗi commit → `Err(sqlError)` với thông báo server). Không phải → chạy lần lượt không session, dừng ở failure đầu tiên, trả `applied = số lệnh đã thành công trước đó, transaction false`.
  5. Huỷ giữa chừng: transaction → abort, trả `cancelled`; standalone → dừng, trả `cancelled` (lệnh đã chạy giữ nguyên).
- Dùng lại: cách đọc Extended JSON của `command.rs`, `ejson.rs` (in `_id`), `Client`/`Database` trong actor.
- Hiệu năng: như N5; `hello` một round trip mỗi lần commit.
- Hành vi cũ phải giữ: `execute`, `tableRows` MongoDB như branch 3 (RG-N7-01).
- Không được làm: không đổi `command.rs` (branch `mongo_shell_syntax` sửa file này), `ejson.rs`; không cache kiểu server.
- Phụ thuộc: N5.
- Tiêu chí xong: round-trip canonical Int32/Int64/Double/Date đạt (bước 2); Docker mongo (standalone): sửa 1 + xoá 1 + thêm 1 → `applied 3`, field Int32/Int64 không sửa vẫn giữ kiểu (`$type` trên server); replace bằng document thiếu một field và thêm một field mới so với bản gốc (thêm/xoá field ở Tree/Grid, Q41=B) → field thiếu mất, field mới có trên server; lệnh thứ 2 lỗi (`_id` bị đổi trong JSON) → `applied 1, transaction false`, document đầu đã đổi; mongo khởi tạo replica set 1 node (test dựng bằng `rs.initiate` trong test hoặc container riêng — rust-tester ghi rõ cách dựng) → lỗi lệnh 2 → `applied 0, transaction true`, không document nào đổi.

### N14: SQLite bật WAL khi mở connection ghi (rủi ro #20; Q26=A, Q27, Q28)
- Mục tiêu: lệnh ghi (UPDATE/INSERT/Commit) ở một tab không còn chờ `busy_timeout` 5 giây rồi báo `database is locked` khi tab SQL khác còn giữ cursor Execute (`Held`, investigation bổ sung #4 F4–F7) trên cùng file, bằng cách chuyển file sang WAL ở lần mở connection không read-only.
- File: `rust/src/drivers/sqlite/mod.rs` (sửa)
- Bước thực hiện:
  0. Trước khi sửa: chạy mốc đo **trước** (mục Hiệu năng), chép min/trung vị/max `elapsedMs` và thời gian `s3b_call` vào log của task.
  1. `sqlite/mod.rs`: thêm `async fn ensure_wal(conn: &mut SqliteConnection)` (import `sqlx::sqlite::SqliteConnection`), không trả `Result`:
     a. `sqlx::query_scalar::<_, String>("PRAGMA journal_mode").persistent(false).fetch_one(&mut *conn)`; `Err` → return.
     b. Kết quả `eq_ignore_ascii_case("wal")` → return (file đã WAL: không ghi gì vào file).
     c. `sqlx::query_scalar::<_, String>("PRAGMA journal_mode=WAL")` cùng cách gọi. Mọi kết quả đều bỏ qua, không log, không trả về FFI (Q29, đề xuất A): `Ok("wal")` = đã chuyển; `Ok` giá trị khác (DB `:memory:` trả `memory`) hoặc `Err` (`SQLITE_BUSY` khi connection/tiến trình khác đang đọc file ở rollback mode — đổi sang WAL cần khoá EXCLUSIVE không chờ được bằng busy handler, comment sqlx `options/mod.rs:180-184`; `SQLITE_READONLY` khi file/media chỉ đọc; lỗi IO khi không tạo được `-wal`/`-shm`) = giữ mode cũ, connection chạy như trước N14. Lần mở connection sau (tab mới) tự thử lại.
     Doc comment của hàm ghi: WAL cho reader không chặn writer (cursor tab SQL giữ read transaction giữa các trang); WAL lưu trong header file (mọi ứng dụng khác thấy, Q26 đã chấp nhận); SQLite tạo `<file>-wal`, `<file>-shm` cạnh file và checkpoint + xoá `-wal` khi connection cuối đóng; thất bại thì giữ mode cũ.
  2. `open` (mod.rs:59): ngay **sau** khối kiểm `PRAGMA schema_version` (:77, file đã chắc là SQLite, nhánh lỗi đã đóng `conn`) và **trước** `conn.lock_handle()` (:87): `if !p.read_only && !is_unc(path) { ensure_wal(&mut conn).await; }`. Thêm `fn is_unc(path: &str) -> bool { path.starts_with(r"\\") || path.starts_with("//") }` (Q30, đề xuất A: share mạng dạng UNC giữ rollback vì WAL không an toàn khi nhiều máy cùng mở file qua mạng; ổ mạng đã map ký tự `Z:` không phân biệt được bằng chuỗi, đi qua nhánh thường). Cuối `mod.rs` thêm `#[cfg(test)] #[path = "../../../tests/unit/drivers/sqlite/mod.rs"] mod tests;` (cùng mẫu `actor.rs:465-466`, pitfall 2026-11-22 `[rust]`) để rust-tester test `is_unc`.
  3. Sửa comment mod.rs:64 thành: không ép `foreign_keys`; `journal_mode` không đặt ở options mà ở `ensure_wal` (lý do: sqlx chạy pragma của options lúc connect nên `SQLITE_BUSY` khi đổi mode làm hỏng cả `open`, và options không có điều kiện "chưa WAL / không read-only").
- Dùng lại: cách gọi `sqlx::query(..).persistent(false).fetch_one(&mut conn)` của khối `schema_version` (mod.rs:77-84); `p.read_only` của `OpenParams` (không cần field `read_only` của N5).
- Hiệu năng: `open` thêm 1 PRAGMA đọc (file đã WAL) hoặc 2 PRAGMA (lần chuyển đầu); không chạm đường đọc dòng (`Held::next_page`, `PagedTable`). Mốc đo: `cargo test --release --target x86_64-pc-windows-msvc -- --ignored sqlite_perf --nocapture` (bản release, không debugger), trước (bước 0) và sau (rust-tester); ngưỡng: trung vị `elapsedMs` và trung vị thời gian `s3b_call` sau ≤ trước × 1,05. Vượt ngưỡng → dừng, báo planner kèm hai bảng số.
- Hành vi cũ phải giữ: lỗi `open` (`invalidRequest` thiếu path, `openFailed` file không có — không tạo file, `notADatabase`) (RG-N14-01); connection read-only không đổi file, không tạo `-wal`/`-shm` (RG-N14-02); read-only mở được file đã WAL và đọc cursor (RG-N14-03); mọi test SQLite sẵn có và golden giữ nguyên (RG-N14-04).
- Không được làm: không dùng `SqliteConnectOptions::journal_mode` (`options/mod.rs:319`); không đặt `synchronous`, `wal_autocheckpoint`, `locking_mode`; không đổi `BUSY_TIMEOUT`, `foreign_keys`, `sqlite/actor.rs`, `raw.rs`, `drivers/common.rs` (`hold`), `PagedTable`; không chuyển file về `DELETE` khi đóng; không thêm mã lỗi/cảnh báo FFI, không sửa Go/FE.
- Tiêu chí xong: case mới N14 (mục Test) pass; file `DELETE` mở bằng connection ghi → `PRAGMA journal_mode` trả `wal`; tab A giữ cursor 25.000 dòng, connection B `UPDATE` 5 dòng → `rowsAffected 5` dưới 1 giây (trước N14: ~5 giây rồi `sqlError` "database is locked"); số đo `sqlite_perf` trong ngưỡng.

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
  5. i18n 7 ngôn ngữ (§4.4 nhóm R2, §4.3): `edit.commitReadOnly` (`edit.invalidJson` đã bỏ, không thêm); xoá key `edit.commitUnsupported` khỏi 7 file; `C000018` vào `confirmModal.json`; DBE023–DBE026, DBW001, DBS001 vào `ipcMessage.json` nhóm `db`.
- Dùng lại: `ConfirmModal`, `callIPC` (`rejectAction` nhận `Output` kèm `body`), `useTableEdits.getChangeSet` (useTableEdits.ts:120-130), `useTableRows.refresh`, `setTableDirty`.
- Hiệu năng: payload tỉ lệ số dòng đổi; không copy `rows`.
- Hành vi cũ phải giữ: sửa ô/thêm/xoá/rollback/refresh (C000014)/dirty khi đóng tab như cũ (RG-F8-01, RG-F8-02); profile mạng không read-only (Q5=A).
- Không được làm: không sinh SQL ở FE; không đổi `useTableRows`, `DataGrid`, `useGridEdit`.
- Phụ thuộc: B4 (bindings).
- UI 3 cỡ: nút dùng wrapper `Button size="xs"` sẵn có; không thêm phần tử kích thước cố định.
- Tiêu chí xong: sửa 2 ô + thêm 1 dòng → Commit (không hỏi) → toast "Committed 3 change(s)." → lưới nạp lại, "Changed rows: 0"; có xoá 2 dòng → hỏi "… 2 row(s) will be deleted." → Huỷ thì không gọi IPC; lỗi → toast DBE02x, thay đổi giữ nguyên; profile SQLite read-only → Commit khoá, tooltip "The profile is read-only.".

### F9: Commit collection MongoDB từ trạng thái sửa Grid/Tree (R2, Q4; viết lại 2026-12-08 do R10)
- Mục tiêu: nút Commit của tab Data collection MongoDB ghi các thay đổi đã làm ở Grid/Tree (branch 3 R10), cùng luồng F8. Bản F9 cũ (sửa JSON trong `JsonDocumentList`) bỏ: R10 cho JSON chỉ xem (Q32=A).
- File: `frontend/src/pages/sql/components/tableStructure/TableDataView.tsx` (sửa, cùng lần sửa của F8)
- Bước thực hiện:
  1. `TableDataView.tsx` sau R10 đã hiện Add row, Delete/Restore, Commit, Rollback, Changed rows cho MongoDB (chỉ ẩn Fit columns) và truyền `edit` cho `MongoDocumentView`. F8 bước 4 áp cho mọi provider có Commit, nên với MongoDB: Commit bật khi `dirty`, không có `readOnly` (Q5=A), bỏ tooltip `edit.commitUnsupported` như F8.
  2. `onClickCommit` (F8 bước 3) không có nhánh riêng cho MongoDB ngoài điều kiện nạp lại `provider === 'mongodb' && applied > 0`; `toCommitInput` gửi nguyên `columns` (`["document"]`) và chuỗi document lấy từ `getChangeSet()` (không parse/format lại ở FE; `inserts[i][0]` `null` giữ `null`, N7 coi là `{}`). Thêm/xoá field của branch 3 (Q41=B) đã nằm trong chuỗi cả document nên change set không đổi dạng, không có nhánh riêng.
  3. Trong lúc `committing`, truyền `edit={undefined}` cho `MongoDocumentView` (Grid/Tree thành chỉ xem, không mở editor) cùng lúc các nút bị khoá theo F8 bước 4; xong thì truyền lại `edit`.
- Dùng lại: luồng F8 (`tableCommit.ts`, `ConfirmModal` C000018 khi có xoá), `getChangeSet` (useTableEdits.ts:120-130), `MongoDocumentView` (branch 3).
- Hiệu năng: không chạm đường nóng (payload = số document đổi).
- Hành vi cũ phải giữ: kết quả tab SQL MongoDB chỉ xem ở cả 3 chế độ (RG-F9-01); trạng thái sửa Grid/Tree của branch 3 (sửa ô, thêm/xoá, Rollback, Refresh hỏi C000014) không đổi.
- Không được làm: không sửa `components/display/mongoView/**`, `JsonDocumentList.tsx`, `useTableEdits.ts`, `useGridEdit.ts`, `DataGrid.tsx`; không dựng lại document ở `tableCommit.ts`.
- Phụ thuộc: F8.
- UI 3 cỡ: không thêm phần tử mới.
- Tiêu chí xong: Grid sửa `qty` (Int32) 5 → 6 → Commit → toast "Committed 1 change(s).", lưới nạp lại hiện 6, Tree cột kiểu vẫn `Int32`; xoá 2 document → hỏi "… 2 row(s) will be deleted."; Add row nhập `name` → Commit → document mới có `_id` server sinh; trong lúc commit double-click ô không mở editor.

## Test

### Case mới
| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|
| N5 | rust-tester | `rust/tests/unit/drivers/commit.rs` (unit `plan`), `rust/tests/sqlite_commit.rs`, `rust/tests/postgres_commit.rs` (Docker) | quote từng dialect; PK nhiều cột; không PK + `IS NULL`; INSERT chỉ cột khác NULL, DEFAULT VALUES; thứ tự delete→update→insert; hex BLOB/bytea; lỗi validate → `invalidRequest`; rollback khi lỗi câu 3; "matched 2"; read-only; huỷ |
| N6 | rust-tester | `rust/tests/mysql_commit.rs`, `rust/tests/mssql_commit.rs` (Docker) | như N5; UPDATE giá trị không đổi dạng chữ khác vẫn đếm khớp |
| N7 | rust-tester | `rust/tests/mongo_commit.rs` (Docker standalone + replica set 1 node), unit round-trip ở `rust/tests/unit/drivers/mongodb/commit.rs` | round-trip canonical Int32/Int64 (9007199254740993)/Double (`2.0`)/Date; replace giữ kiểu field không sửa; replace/insert/delete; thiếu `_id`; JSON sai; standalone dừng giữa chừng `applied`; replica set rollback |
| N14 | rust-tester | `rust/tests/sqlite_wal.rs` (tạo; file tạm, không Docker) qua `s3b_call`/`dispatch` như `sqlite_cursor.rs` | (a) file `DELETE` (tạo bằng sqlx thuần) → `open` ghi → `execute "PRAGMA journal_mode"` trả `wal`; `close` → `<file>-wal` không còn (chờ ≤ 2 giây), mở lại bằng sqlx thuần vẫn `wal`. (b) file đã WAL → `open` thành công, vẫn `wal`. (c) Q28: bảng `items` 25.000 dòng `(id, name='item-<id>')`; conn A `execute "SELECT id, name FROM items ORDER BY id"` pageSize 10.000 → có `cursorId`; conn B `UPDATE items SET name = 'changed' WHERE id IN (1, 15000)` → `rowsAffected 2`, đo thời gian < 1.000 ms, không lỗi; A `fetch` trang 2 → dòng `id 15000` vẫn `item-15000` (snapshot của cursor); A chạy lại SELECT → `changed`. (d) Q28 (sau N5): như (c) nhưng conn B `commit` 1 update theo PK → `applied 1`, `failure` null, < 1.000 ms. (e) fallback Q29: connection sqlx thuần giữ `BEGIN; SELECT` (read transaction) trên file `DELETE` → `open` ghi thành công, mode vẫn `delete`, `execute SELECT 1` chạy; ghi thời gian `open` vào log. (f) fallback: file đặt thuộc tính chỉ đọc (`set_permissions` readonly, khôi phục khi dọn) → `open` không read-only thành công, SELECT chạy, không có `-wal`. (g) Q30: `is_unc` với `\\srv\s\a.db`, `//srv/s/a.db` → true; `C:\a.db`, `a.db` → false (unit, tạo `rust/tests/unit/drivers/sqlite/mod.rs`, nạp qua `#[path]` của N14 bước 2) |
| B4 | go-tester | `submodule_query_mng_regression_test.go` (tạm) | thành công/failure 3 kind/DBW001/readOnly/input rỗng/tab đóng im lặng |
| F8 | react-tester | `test/pages/sql/utils/tableCommit.test.ts`, `tableStructure/TableDataView.test.tsx` | `toCommitInput` (đảo inserts, không `rowIndex`, `database` null); confirm khi có xoá (huỷ/đồng ý); ok → rollback + refresh; fail giữ edits; Mongo fail `applied>0` → reload; read-only khoá + tooltip; unmount giữa chừng không set state |
| F9 | react-tester | `TableDataView.test.tsx` (provider `mongodb`, mock `callIPC`) | Commit bật khi dirty; `CommitTableChangesInput` có `columns ['document']` và chuỗi document đúng bằng chuỗi `getChangeSet` (không format lại), kể cả document đã thêm/xoá field (Q41=B); có xoá → C000018; fail `applied>0` → rollback + refresh; trong lúc commit `MongoDocumentView` nhận `edit` undefined |

### Test hồi quy
| Mã | Tester | Đối tượng (qua nơi gọi) | Chuẩn bị | Thao tác (hành vi cũ) | Mong đợi cũ |
|---|---|---|---|---|---|
| RG-N5-01 | rust-tester | `dispatch::route` → `dispatch::ask` | — | method lạ; `open`/`execute`/`tableRows` SQLite | `invalidRequest` "unknown method"; kết quả như cũ |
| RG-N5-02 | rust-tester | `tableRows` → `commit` → `fetch` cùng conn SQLite | bảng 25.000 dòng | `tableRows`, `commit` 1 thay đổi, `fetch` cursor cũ | `fetch` cũ → `cursorNotFound` (cursor bị bỏ như mọi lệnh khác); `tableRows` mới chạy được |
| RG-N6-01 | rust-tester | `execute` MySQL `UPDATE t SET v=v` | Docker mysql | chạy trong tab SQL | `rowsAffected` như cũ (0) |
| RG-N6-02 | rust-tester | test sẵn có `rust/tests/mssql*.rs` | Docker mssql | — | pass nguyên trạng |
| RG-N7-01 | rust-tester | `execute`/`tableRows` MongoDB | Docker mongo | lệnh JSON | như branch 3 |
| RG-N14-01 | rust-tester | `dispatch::open` SQLite (test sẵn có `dispatch_open.rs`, `sqlite_exec.rs`) | file không tồn tại; file văn bản; JSON thiếu `path` | `open` | `openFailed` (file không được tạo), `notADatabase`, `invalidRequest` "missing path" như cũ |
| RG-N14-02 | rust-tester | `open` read-only (Q5) | file `DELETE` 1.000 dòng | `open` `readOnly: true`, SELECT, `close` | đọc được; sau đó sqlx thuần báo mode `delete`; không có `-wal`, `-shm` |
| RG-N14-03 | rust-tester | `read_only_connection_reads_rows_with_cursor` (`sqlite_cursor.rs:937`) + biến thể file đã WAL | file đã chuyển WAL bởi connection ghi rồi đóng | `open` read-only, `execute` 25.000 dòng, `fetch` tới hết | đủ 25.000 dòng, `done` |
| RG-N14-04 | rust-tester | mọi test SQLite sẵn có | — | `cargo test` (không Docker) | `sqlite_cursor.rs`, `sqlite_table_rows.rs`, `sqlite_golden.rs`, `sqlite_exec.rs`, `sqlite_schema.rs`, `unit/drivers/sqlite/**` pass nguyên trạng (golden không đổi byte) |
| RG-B4-01 | go-tester | `executeSql`, `openTableRows` | native giả | gọi như cũ | output như cũ |
| RG-B4-02 | go-tester | `errorCodeMessage` | mã `sqlError`, `tableNotFound`, `internal` | map | DBE006, DBE007, DBE008 |
| RG-F8-01 | react-tester | `TableDataView` + `useTableEdits` | rows 3 dòng | sửa ô, thêm dòng, xoá, Rollback | `Changed rows` đúng; Rollback về 0 |
| RG-F8-02 | react-tester | `TableDataView` Refresh khi dirty | dirty | Refresh | hỏi C000014, đồng ý → rollback + refresh |
| RG-F9-01 | react-tester | `SqlResultPanel` Mongo | provider `mongodb`, 2 document | render; double-click ô Grid; chuyển Tree, double-click node lá; chuyển JSON | `MongoDocumentView` mặc định Grid, không mở editor ở Grid/Tree, JSON `readOnly`; không có nút Commit |

- Thứ tự rust-tester: case N14 (d) cần N5 xong; case (a)–(c), (e)–(g) và RG-N14-* chạy ngay sau N14.
- Test cũ phải pass nguyên trạng: `test/pages/sql/hooks/useTableEdits.test.ts`, `hooks/useTableRows.test.tsx`, `utils/dirtyTables.test.ts`, `stores/sqlTabStore.dirty.test.ts`, `components/display/dataGrid/DataGrid*.test.tsx`, `tableStructure/TableStructureDetail.data.test.tsx`; Rust: mọi test hiện có của 6 driver.
- Test cũ được phép sửa theo plan: `test/pages/sql/components/tableStructure/TableDataView.test.tsx`: case assert Commit luôn khoá + tooltip `edit.commitUnsupported` (SQL và MongoDB, case R10 của branch 3) → Commit bật khi dirty (R2); `rust/tests/unit/dispatch.rs`, `rust/tests/unit/protocol/mod.rs`: thêm biến thể/method mới (không sửa assert cũ).

## Checklist verifier
- [ ] coverage include: `tableCommit.ts`, `TableDataView.tsx`, `useTableEdits.ts`.
- [ ] Docker + `S3B_REQUIRE_DB=1 cargo test` tuần tự: commit 6 driver, 0 skip; replica set Mongo chạy thật (ghi cách dựng).
- [ ] `go-tester` regression; bindings sinh lại: `CommitTableChanges` có trong `frontend/bindings/.../dbhandler`, model `CommitTableChangesInput/Output` có class; `tsc --noEmit` pass.
- [ ] Message DBE023–DBE026, DBW001, DBS001 và `C000018`, `edit.commitReadOnly` đủ 7 ngôn ngữ; không có key `edit.invalidJson`; `edit.commitUnsupported` không còn ở cả 7 file.
- [ ] N14: `cargo test --test sqlite_wal` (không Docker) và RG-N14-01..04 pass; bảng số `sqlite_perf` trước (log rust-native bước 0) / sau, trung vị `elapsedMs` và `s3b_call` ≤ +5%.
- [ ] Verify Playwright VF-TDC-01 pass; chạy lại VF-MRC-11 (`verify/mongo_redis_connect`) vẫn pass.

## Verify Playwright
- Kịch bản: [verify/table_data_commit/scenario.md](../verify/table_data_commit/scenario.md), spec `verify/table_data_commit/verify.spec.mts`; case: VF-TDC-01 (N14); case Commit R2 (N5–F9) chưa viết. Docker profile: không cần cho VF-TDC-01.

## Checklist review
- [ ] bất biến: mọi `callIPC` mới kiểm `signal.aborted` sau `await` trước khi set state; transaction luôn kết thúc (commit hoặc rollback) trên mọi nhánh kể cả huỷ; tên định danh qua `quote_ident`, giá trị qua tham số (không nối chuỗi giá trị vào SQL); không log giá trị ô.
- [ ] hành vi cũ phải đọc lại: RG-N5-01..02, RG-N6-01..02, RG-N7-01, RG-B4-01..02, RG-F8-01..02, RG-F9-01.
- [ ] rủi ro: UPDATE/DELETE trúng nhiều dòng (bảng không PK) — phải lỗi + rollback; MySQL "matched" khác "affected"; Mongo standalone ghi một phần (DBW001 + nạp lại); commit trong lúc Fetch all (nút khoá).
- [ ] N14: `ensure_wal` chỉ chạy khi `!p.read_only && !is_unc(path)`, sau kiểm `schema_version`, trước `lock_handle`; chỉ đổi khi mode hiện tại khác `wal`; mọi lỗi của hai PRAGMA bị nuốt (không `?`, không `unwrap`), `open` không bao giờ thất bại vì WAL; không có `journal_mode` trong `SqliteConnectOptions`; RG-N14-01..04.
- [ ] rủi ro N14: cursor giữ lâu làm `-wal` lớn dần (checkpoint không vượt reader) — chấp nhận, ghi trong rủi ro #20; snapshot của cursor tab SQL không thấy ghi mới (chủ ý, `plan.md` §3).
- [ ] Mongo: chuỗi document trong `CommitTableChangesInput` là chuỗi nguyên từ `getChangeSet` (canonical, `plan.md` §4.1.6), FE không `JSON.parse`/`Number()` lại; N7 giữ kiểu Int32/Int64/Double/Date (test round-trip).
- [ ] không được đổi: `common.rs`, `command.rs`, `useTableRows.ts`, `DataGrid.tsx`, `useGridEdit.ts`, `components/display/mongoView/**`, `JsonDocumentList.tsx`, `tabConnOf`; N14 không đổi `sqlite/actor.rs`, `raw.rs`, `BUSY_TIMEOUT`.

## Tiêu chí xong của branch
- [ ] SQLite, PostgreSQL, MySQL, MariaDB, SQL Server, MongoDB: sửa/thêm/xoá → Commit → toast thành công, dữ liệu nạp lại, `Changed rows` 0.
- [ ] Lỗi một câu: toast có thông báo DB và khoá dòng gây lỗi, DB không đổi (MongoDB standalone: thêm cảnh báo DBW001, lưới nạp lại).
- [ ] Có xoá → hỏi kèm số dòng; profile SQLite read-only → không Commit được.
- [ ] SQLite: tab SQL giữ kết quả 25.000 dòng (trang đầu 10.000), tab khác UPDATE/Commit → xong ngay (< 1 giây ở Rust, < 4,5 giây qua UI), không `database is locked`; file chuyển WAL, đóng kết nối thì `-wal` biến mất (VF-TDC-01).
