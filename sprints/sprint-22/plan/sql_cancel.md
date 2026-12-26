# Plan SP-22/mongo_documents, phần R16 "Huỷ SQL" (PR #85)

File này: hợp đồng và phần Rust. Go, FE, Verify Playwright: `plan/sql_cancel_app.md`. Bước Rust đã xong: `plan/sql_cancel_done.md`. Phần khác của branch: `plan/mongo_documents.md`. Dữ kiện: `investigation/bs-19.md`, log 120 (mẫu sửa), log 127 (test đã viết).

| # | Câu hỏi | Trả lời của người dùng |
|---|---|---|
| Q45 | Phạm vi | PR #85; mọi driver SQL, MongoDB, Redis; Rust, Go, FE |
| Q46 | Lệnh nào chờ server sau khi huỷ | mọi lệnh người dùng chạy, có hạn; app tự đọc thì huỷ ngay |
| Q47 | Script huỷ giữa chừng | kết quả từng câu |
| Q48 | Script hết 5 phút giữa chừng | kết quả từng câu + báo hết giờ |
| Q49 | Hiện câu bị huỷ, câu chưa chạy | mỗi câu một dòng: "Canceled", "Not run" |
| Q50 | Giao diện lúc đang huỷ | nút Huỷ khoá và quay, "Canceling..."; Run khoá tới khi có kết quả |
| Q51 | Huỷ khi tải thêm, Fetch All | chờ server, cùng hạn |
| Q52 | Hết hạn chờ, chưa rõ server đã ghi | báo như đã huỷ, không thông báo riêng |
| Q53 | Đóng tab SQL, tab Data, hộp tạo khoá ngoại khi đang ghi | chỉ báo khi server đã ghi |
| Q54 | Huỷ nhưng SELECT cuối vừa trả trang đầu | hiện trang đầu, ghi kết quả bị cắt, không tải thêm |
| Q55 | SQL Server, MongoDB, Redis | chờ đủ 5 giây |
| Q56 | SQL Server: huỷ làm mất phiên (transaction, `USE`, `#temp`, `SET`) | báo một lần, cả khi câu hiện "Canceled" (thay Q23 sprint-19): lần Run kế tiếp không chạy mà báo kết nối đã nối lại, Run lại thì chạy; phiên không có trạng thái thì im lặng |
| Q57 | MySQL/MariaDB: huỷ mà quá 5 s không có trả lời | lần Run kế tự nối lại; phiên có transaction/trạng thái thì báo một lần và không chạy câu đó, như Q56 |

Q52 với Q53: đóng tab mà chưa rõ kết quả thì **im lặng**; toast chỉ khi server xác nhận đã ghi.

- Hợp đồng dùng chung cần đọc thêm: không có

## Thứ tự chạy
1. Đã xong: N5 b1–b12, N6 b1–b8, N7, B2, F17, F18, spec VF-MGD-19 tới 23.
2. rust-tester (test đỏ) → rust-native: N5 b13, b14, N6 b9, b10 trong một lượt (review 157: B1, B2, B3, C1). Go, FE, bindings, i18n **không đổi**.
3. verifier → review.

## Hiện trạng và bảng tác động
- Người dùng huỷ, hết giờ, đóng kết nối đều tới Rust là `s3b_cancel` (Go lặp mỗi 100 ms tới khi có phản hồi).
- Go chờ Rust không giới hạn, trả nguyên phản hồi `ok` sau khi huỷ (`submodule_native_mng.go:120`).
- FE `cancelOn(signal)` làm mất phản hồi muộn. `callIPC` chỉ thêm tuỳ chọn `ignoreError` (F17 b13).

| Symbol bị sửa | Vị trí | Loại thay đổi | Rủi ro | RG | Nơi gọi / test |
|---|---|---|---|---|---|
| `Driver::execute`, `finish_execute`, `run` | `rust/src/drivers/actor.rs:110,271` | kiểu trả | mọi driver phải đổi theo | RG-N5-01 | `bs-19.md`, 6 `actor.rs` |
| `Cursor`, `hold` | `common.rs:300,321` | thêm method, đổi tham số | tab Data mất huỷ ngay | RG-N5-02 | 6 driver |
| `execute`, `next_page`, `next_item`, `commit_planned`, `create_foreign_key` | `postgres/actor.rs` | hành vi | kết nối lệch pha | RG-N5-03 | log 127 |
| `drive`, `execute`, `read_page` | `mysql/`, `sqlserver/`, `mongodb/actor.rs`; `send` ở `redis/` | tham số chờ | app tự đọc bị chậm khi huỷ | RG-N6-01, RG-N7-01 | cả `schema.rs`, `commit.rs` cùng thư mục |
| `execute`, `read_page` | `sqlite/actor.rs:410` | thứ tự kiểm cờ | câu đã ghi báo huỷ | RG-N7-02 | `sqlite_cursor.rs` |
| `execute`, `commitChanges`, `fetchRows`, `streamFetchAll`, `createForeignKey` | `internal/modules/db/` | thêm huỷ theo id | toast thừa | RG-B2-01, 02 | `db_handler.go` |
| `useSqlRunner`, `streamCursorRows`, `SqlMessageList`, `SqlTabActionBar` | `frontend/src/pages/sql/` | hành vi | tab Data dùng chung stream | RG-F17-01, 02 | `SqlTabDetail`, `useTableRows` |
| `commitTableChanges`, `CreateForeignKeyModal` | `pages/sql/utils`, `pages/erd/modals` | hành vi | toast sau khi đóng | RG-F18-01 | `TableDataView` |

## Quyết định kỹ thuật
- Một hạn chờ chung `CANCEL_WAIT` = 5 s, tính **một lần cho cả request** từ lúc thấy huỷ (Q52, Q55). MySQL đang chờ 10 s (`CANCEL_GRACE`): lệnh người dùng chuyển về 5 s, app tự đọc giữ 10 s.
- Hai chính sách: `User` (chờ) cho `execute`, `fetch` của cursor do `execute` mở, `COMMIT`, tạo khoá ngoại thật. `App` (như hiện nay) cho `tableRows`, `fetch` của nó, schema, danh sách database, mở kết nối, các lệnh trước `COMMIT`.
- Request-level `cancelled` chỉ còn khi: request bị huỷ lúc còn trong hàng đợi; `commit`, `createForeignKey`, `fetch` bị huỷ. `execute` đã bắt đầu luôn trả `ok` kèm danh sách câu.
- Lỗi server sau khi huỷ = `cancelled`; riêng Redis giữ lỗi thật (app không gửi lệnh dừng, nên lỗi không do huỷ).
- Cursor còn mở khi huỷ: câu đọc thì bỏ cursor, trả trang đầu. Câu ghi có trả dòng (`RETURNING`, `OUTPUT`) thì đọc bỏ tới hết để biết kết quả thật: xong → trang đầu, lỗi hoặc quá hạn → `cancelled` (log 127, RT-03, RT-04).
- `wrote` tính ở Rust; ghi trong transaction chưa commit không tính (đóng tab là rollback).
- Giới hạn chấp nhận: `SELECT` gọi hàm có ghi, `SELECT INTO` (trừ SQL Server), MySQL `autocommit=0`, lệnh MongoDB, Redis ngoài `READ_COMMANDS` (tính là ghi) không nhận ra đúng; chỉ ảnh hưởng toast sau khi đóng tab.
- MySQL: `select sleep(n)` bị `KILL QUERY` trả 1, không lỗi → câu thành công (đúng điều server trả). MariaDB trả lỗi 1317 → `cancelled`.
- Script bị dừng do hết giờ hoặc kết nối đóng: có ≥ 1 câu đã xong → trả body kèm cảnh báo; chưa câu nào xong → lỗi DBE015, DBE004 như hiện nay.

## Hợp đồng giữa các lớp
### Rust ↔ Go
`execute` (request không đổi). Script 5 câu, huỷ ở câu 3:
```json
{"ok":true,"result":{"wrote":true,"statements":[
 {"index":0,"sql":"INSERT ...","kind":"affected","rowsAffected":1,"elapsedMs":2},
 {"index":1,"sql":"SELECT ...","kind":"rows","columns":[],"rows":[],"done":true,"elapsedMs":1},
 {"index":2,"sql":"UPDATE ...","kind":"affected","elapsedMs":900,"error":{"code":"cancelled","message":""}},
 {"index":3,"sql":"DELETE ...","kind":"affected","elapsedMs":0,"error":{"code":"notRun","message":""}},
 {"index":4,"sql":"SELECT 1","kind":"affected","elapsedMs":0,"error":{"code":"notRun","message":""}}]}}
```
- `wrote`: bool, luôn có mặt.
- Câu bị cắt do huỷ (Q54): không có `cursorId`, `"done":false`, `"truncated":true`.
- `fetch` bị huỷ mà trang đã tới: `ok` với trang đó (`done` đúng thực tế), cursor đã bỏ. Không có trang: lỗi `cancelled`.
- `commit` MongoDB standalone bị huỷ sau khi đã ghi `n ≥ 1` thay đổi: `ok`, `{"applied":n,"total":t,"transaction":false,"failure":{"kind":"cancelled","key":"","message":""}}`. `n = 0`: lỗi `cancelled`.
- SQL Server: `rowsAffected` vắng mặt khi câu đã xong nhưng không hỏi được số dòng vì huỷ.

### Go ↔ Frontend (binding, model, event)
- Field mới `RequestId string` với tag `json:"requestId,omitempty"` ở `ExecuteSqlInput`, `FetchRowsInput`, `CreateForeignKeyInput` (`models/db/query_input.go`), `CommitTableChangesInput` (`models/db/commit_input.go`). Rỗng = hành vi cũ.
- `ExecuteSqlOutput` (`models/db/query_output.go`): thêm `Wrote bool` với tag `json:"wrote"`. `StatementResult.RowsAffected` là `*int64`, tag `json:"rowsAffected"`: Rust không gửi thì FE nhận `null`.
- Model mới `CancelDbRequestInput { RequestId string }`, tag `json:"requestId"`, ở `query_input.go`, alias trong `models/alias.go`.
- Handler mới `func (h *DbHandler) CancelDbRequest(input models.CancelDbRequestInput) models.Output[bool]`: luôn `Result=true`, không message, trả ngay (không chờ lệnh dừng).
- Stream `db-fetch-rows`: JSON mở đầu nhận thêm `requestId`. Sau `CancelDbRequest`, Go gửi nốt trang đang đọc (hoặc output `result=false` không message) rồi đóng stream, không chờ ack khi `done=false`.
- `statements[].error.code` tới FE: `cancelled` và `notRun` giữ nguyên; mã khác vẫn đổi thành `DBE...`.

| Tình huống `execute` (sau khi Rust trả `ok`) | Go trả |
|---|---|
| không có câu `cancelled`, `notRun` | như hiện nay |
| có, ctx `Canceled` | body, `Result=true`, không message |
| có, ctx `DeadlineExceeded`, ≥ 1 câu không có `error` | body, `Result=true`, DBW003 |
| có, ctx còn sống (kết nối bị đóng), ≥ 1 câu không có `error` | body, `Result=true`, DBW004 |
| có, chưa câu nào xong | hết giờ → DBE015; ctx còn sống → DBE004 (`failCall` như cũ) |

### Message code mới
| Mã | Loại | Nội dung en | Params |
|---|---|---|---|
| DBW003 | Warn | The script timed out after {timeout}. Statements that finished are listed in Messages. | `timeout` = `timeoutText(queryTimeout)` |
| DBW004 | Warn | The connection was closed before the script finished. Statements that finished are listed in Messages. | không |

### Key i18n mới
| Namespace | Key | en | Placeholder |
|---|---|---|---|
| sqlTab | `tooltip.canceling` | Canceling... | |
| sqlTab | `message.statementCancelled` | Canceled | |
| sqlTab | `message.statementNotRun` | Not run | |
| sqlTab | `toast.savedAfterClose` | The SQL was already saved on the server before it could be canceled. | |

### Migration / query
Không có.

## Task native (rust-native)
### N5: Nền chờ sau khi huỷ, PostgreSQL (R16)
- Trạng thái: b1–b12 đã xong, là hành vi phải giữ. Còn b13, b14, file `postgres/actor.rs`.
- Bước thực hiện:
  1, 3, 5, 8. Kiểu, chữ ký, hàm tạo câu `cancelled`/`notRun`: theo code (`protocol/mod.rs`, `cancel_wait.rs`, `common.rs`, `actor.rs`).
  2. `cancel_wait.rs`, `CancelWait`:
     - `must_stop() -> bool`: App → đã huỷ; User → đã huỷ và quá hạn.
     - `async run(fut) -> Option<T>`: `None` = thôi chờ (App: vừa huỷ; User: quá hạn). `deadline` đặt lần đầu thấy huỷ.
  4. `WriteLog` (tính `wrote`): `plan/sql_cancel_done.md`.
  6. `cancel_wait.rs`: `settle_cancelled(out, held, wait) -> Option<C>`: không có `held` hoặc chưa huỷ → trả `held`. App → bỏ cursor, đổi câu cuối thành `cancelled_statement`. User → `settle`: `true` → câu cuối `cursor_id = None`, `truncated = Some(true)`; `false` → câu cuối thành `cancelled_statement`. Gọi SAU `running.done()`.
  7. `hold`: trang `ok` mà `!done` và đã huỷ: App → như cũ; User → `settle`, `true` → trả trang, `false` → `cancelled`; cursor bỏ trong cả hai.
  9. `postgres/actor.rs` `execute` nhận `wait: &CancelWait`. Đầu vòng lặp đã huỷ → `push_not_run`, trả `Ok`. `prepare` huỷ ngay; chạy câu và `next_item` qua `wait.run`. Bị huỷ → `cancelled_statement` cho câu này, `push_not_run` cho câu sau. `ensure_idle` lỗi vì huỷ → câu này giữ kết quả, câu sau `notRun`.
  10. `Held` thêm `user: bool`, `reads: bool` (= `is_cancel_safe(text)`). `next_page` kiểm `wait.must_stop()`. `settle`: `reads` → `abandon`, `true`; ngược lại đọc bỏ tới hết qua `wait.run`: hết → `true`, lỗi hoặc quá hạn → `abandon`, `false`.
  11. `COMMIT`, `create_foreign_key`: `CancelWait::user`; `None` hoặc lỗi khi đã huỷ → `cancelled`.
  12. `table_rows`: `CancelWait::app`; lỗi câu đầu vẫn là lỗi request.
  13. `Held::settle` (dòng 430), câu đọc trong transaction (không được huỷ phía server vì transaction sẽ abort):
     - Nhánh đầu thành `if self.reads && self.cancel_safe { abandon; return true; }`.
     - Sau đó câu đọc luôn coi là xong: `finished` → `self.reads || !matches!(self.peeked, Some(Err(_)))`; hết hạn `wait` → `mark_unsure()`, trả `self.reads`; cuối hàm `self.reads || matches!(drained, Ok(true))`. `abandon` không đổi.
     - Hệ quả chấp nhận: server vẫn chưa xong thì `ensure_idle` của lệnh kế gửi lại huỷ, transaction có thể abort; người dùng thấy lỗi server ở câu kế.
  14. Doc đầu file (dòng 16–20): lệnh app trả `cancelled` ngay; SQL người dùng chờ server tối đa `CANCEL_WAIT`. Chỉ sửa comment, không cần test.
- Hiệu năng: giữ đường nhanh `now_or_never`; không đọc đồng hồ khi chưa huỷ.
- Hành vi cũ phải giữ: chưa huỷ thì phản hồi chỉ khác thêm `wrote`; `ensure_idle`, `unsure`, `gate` không đổi.
- Tiêu chí xong: `RG-N5-*` vẫn pass.

### N6: MySQL, SQL Server (R16)
- Trạng thái: b1–b8 đã xong. Còn b9, b10, file `mysql/{actor,mod}.rs`.
- Bước thực hiện:
  1. MySQL `drive` nhận `&CancelWait`: User → hạn của `CancelWait`; App → `CANCEL_GRACE` 10 s như cũ. Quá hạn vẫn `mark_broken`.
  2. SQL Server `drive` chạy qua `wait.run`; `None` → `stale` + `cancelled`. Cả hai: `COMMIT`, tạo khoá ngoại dùng User; nơi gọi còn lại App.
  3. Cả hai: `read_page` kiểm `must_stop()`; `settle` như N5 bước 10. MySQL: b9. `reads` của SQL Server là `is_cancel_safe(text) && !has_write_keyword(text)`; SQL Server chỉ `abandon` khi `reads` và ngoài transaction, câu đọc trong transaction đọc bỏ qua `wait.run` rồi trả `true` (`abandon` chờ được 30 s).
  4. Cả hai `execute`: `Step::Cancelled` → `cancelled_statement` cho câu này (kết quả đã có của cùng batch giữ nguyên) + `push_not_run`; trước mỗi câu đã huỷ → `push_not_run`. `table_rows` dùng App.
  5, 6, 7, 8. `patch_count`, `wrote`, Q56 của SQL Server: `plan/sql_cancel_done.md`.
  9. MySQL, bỏ cursor của câu đọc (`KILL QUERY` chỉ dừng câu, không rollback transaction):
     - `Held::abandon`: điều kiện `KILL` thành `!self.finished && self.reads`. Bỏ field `cancel_safe` của `Held` và biến cùng tên trong `statement`; sửa comment của field, của `abandon`, của `Session::in_tx`.
     - `Held::settle`, nhánh `reads`: chạy `abandon` qua `wait.run`; `None` (quá 5 s tính cả nối để `KILL`) → `mark_lost()` (b10). Luôn trả `true`. Các nhánh khác giữ.
  10. MySQL, Q57, theo mẫu `ensure_connected` của `sqlserver/actor.rs:132`:
     - `Shared`: thêm `lost: AtomicBool` (hỏng do người dùng huỷ) và `mark_lost()` = bật `lost` rồi `mark_broken()`; `thread_id` thành `AtomicU32`; `revive(thread_id)`: ghi id mới, tắt `lost`, tắt `broken`. Giữ nguyên `Arc<Shared>` vì `MySqlInterrupt` đang giữ nó.
     - Gọi `mark_lost()` thay `mark_broken()` khi `wait.is_user() && wait.is_cancelled()` ở: `drive` (lỗi fatal và quá hạn), `read_page` (`must_stop`), `settle` (b9). Mọi chỗ khác giữ `mark_broken()`: app huỷ, lỗi mạng không huỷ, đọc bỏ quá 30 s.
     - `mod.rs` `reconnect(shared) -> DbResult<Conn>`: trong `CONNECT_TIMEOUT`, `Conn::new(kill_opts.clone())` rồi chạy `INIT`. Lỗi → `OPEN_FAILED`, `reconnect failed: <lỗi>`; quá hạn → `reconnect failed: connection timed out`.
     - `Session`: thêm `dirty`, `reset_notice` (đều `false` trong `new`, chữ ký `new` không đổi). `ensure_connected(cancel)`: `lost` tắt → `Ok`. `lost` bật → `reset_notice |= dirty`, `dirty = false`, `in_tx = false`; `select!` `biased` giữa huỷ (→ `cancelled`) và `reconnect`; được thì thay `conn`, `revive`, đóng connection cũ bằng `disconnect` trong `CLOSE_TIMEOUT` (không thả trần, xem `shutdown`). `reset_notice` bật → tắt, trả `sqlError`: `connection was reset (session state lost: transaction, database, temporary tables, SET); run again`. Nối lỗi hoặc bị huỷ → `lost`, `reset_notice` còn nguyên, lần Run sau thử lại.
     - `statement`: gọi `ensure_connected` trước `track_tx`, xử lý lỗi đúng như `sqlserver/actor.rs:925–931` (`cancelled` → `Step::Cancelled`; khác → `statement_error` + `Step::Stop`). Ngay sau đó `dirty |= changes_session_state(text)`.
     - `refuse_execute`: chỉ từ chối khi `broken` mà không `lost`.
     - `changes_session_state(text)` (mới, `mysql/actor.rs`) là `true` khi: từ đầu là use/set/begin/start/xa/lock/flush/prepare/call; hoặc từ đầu là create và có từ `temporary`; hoặc có từ `get_lock`; hoặc có `:=`. Nhận nhầm chỉ báo thừa. Chấp nhận bỏ sót: `SELECT ... INTO @x`.
     - Chỉ lần Run (`execute`) nối lại. `tableRows`, schema, `commit`, tạo khoá ngoại trên kết nối `lost` vẫn trả `connNotFound` như cũ.
- Hành vi cũ phải giữ: phiên sạch nối lại im lặng; huỷ `tableRows`, schema, lỗi mạng không huỷ: không báo reset; huỷ `COMMIT`, tạo khoá ngoại: SQL Server không báo, MySQL theo b10; `BEGIN TRAN` đã `COMMIT` vẫn tính là có trạng thái (báo thừa). MySQL hỏng không do người dùng huỷ: mọi lệnh sau vẫn `connNotFound`.
- Không được làm: gửi thêm lệnh huỷ mới tới server (trừ `kill_query` sẵn có ở b9); sửa Go, FE, i18n cho Q56, Q57 (thông báo đi bằng `sqlError` → DBE006 sẵn có).
- Phụ thuộc: N5.
- Tiêu chí xong: test N6, `RG-N6-*` pass.

### N7: SQLite, MongoDB, Redis (R16)
- Trạng thái: b1–b9 đã xong; các bước: `plan/sql_cancel_done.md`.
- Tiêu chí xong: test N7, `RG-N7-*` pass.

## Task backend (go-backend)
B2: `plan/sql_cancel_app.md`.

## Task frontend (react-frontend)
F17, F18: `plan/sql_cancel_app.md`.

## Test
### Case mới
| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|
| N5 b1–b12, N6 b1–b8, N7 | rust-tester | `cancel_wait.rs`, test của 6 driver | đã viết, xanh (log 127–144) |
| N5 b13 | rust-tester | unit `postgres/actor.rs`, server giả (`fake_actor`, `fake_run`) | trong `BEGIN`, cursor `SELECT` của `execute`; huỷ `fetch`, trang về sau khi huỷ, các dòng sau ngừng đổ. Đỏ: phản hồi `ok`, `done` false sau 4,5–7 s (nay 30 s). Hồi quy: ngoài transaction vẫn gửi huỷ, trả nhanh; câu `RETURNING` quá hạn → `cancelled` |
| N6 b9 | rust-tester | `rust/tests/mysql.rs` (`valve_proxy`, `hold_reply_proxy`), MySQL và MariaDB | `BEGIN; INSERT` 1 dòng, `SELECT` rất lớn giữ cursor, huỷ `fetch`, trang về sau khi huỷ. Đỏ: `ok` ≤ 6 s; `COMMIT` được, dòng `INSERT` còn. Như trên với `SELECT` nằm giữa script → câu đó có trang đầu, câu sau `notRun`, ≤ 6 s. Van đóng hẳn khi đang `settle` → `ok` sau 4,5–7 s, mở van, lần Run kế báo mất trạng thái, không phải `connNotFound` |
| N6 b10 | rust-tester | `rust/tests/mysql.rs`, MySQL và MariaDB; mở lại van trước lần Run kế | đỏ, sau khi huỷ mà server im 5 s (`cancelled`): (1) phiên sạch → `SELECT 1` ra 1; (2) phiên đã `BEGIN; INSERT` → Run lần 1: câu đầu `sqlError` đúng câu chữ, câu sau không chạy; lần 2 chạy; dòng `INSERT` không còn; (3) phiên đã `USE` → như (2); (4) phiên đã `BEGIN`, van còn đóng → câu lỗi bắt đầu bằng `reconnect failed:`, mở van → vẫn báo mất trạng thái một lần rồi chạy; (5) nối lại xong, huỷ `SELECT SLEEP(30)` → xong ≤ 2 s; (6) huỷ khi đang nối lại → câu `cancelled` ≤ 1 s; (7) sau (1), `tableRows` chạy được; chưa Run mà gọi `tableRows` → `connNotFound` |
| N6 b10 | rust-tester | unit `mysql/actor.rs` | đỏ: `changes_session_state` true: `USE d`, `SET x=1`, `begin`, `START TRANSACTION`, `XA START 'a'`, `LOCK TABLES t READ`, `FLUSH TABLES WITH READ LOCK`, `PREPARE`, `CALL p()`, `CREATE TEMPORARY TABLE`, `CREATE OR REPLACE TEMPORARY TABLE`, `SELECT GET_LOCK('a',1)`, `SELECT @a := 1`; false: `SELECT 1`, `UPDATE t SET a=1`, `CREATE TABLE t(a int)`. `drive` quá hạn: User bật `lost`, `broken`; App, lỗi fatal không huỷ chỉ bật `broken` |

### Test hồi quy
| Mã | Tester | Đối tượng (qua nơi gọi) | Chuẩn bị | Thao tác (hành vi cũ) | Mong đợi cũ |
|---|---|---|---|---|---|
| RG-N5-01 | rust-tester | `run` + `execute` | 6 driver | script không huỷ, câu 2 lỗi | câu 1 xong, câu 2 `sqlError`, không có `notRun` |
| RG-N5-02 | rust-tester | `hold` | cursor App | huỷ `fetch` | `cancelled` ngay |
| RG-N5-03 | rust-tester | PostgreSQL | huỷ một câu | chạy tiếp `SELECT 1` | đúng kết quả, không treo |
| RG-N6-01 | rust-tester | MySQL, SQL Server | bảng lớn | huỷ `tableRows`; rồi chạy câu mới | `cancelled`; câu mới chạy được |
| RG-N6-02 | rust-tester | SQL Server, lệnh của app | phiên đã `USE tempdb` | huỷ `tableRows` làm bỏ kết nối; chạy `SELECT 1` | chạy được, không có thông báo reset |
| RG-N6-03 | rust-tester | MySQL, MariaDB: `load_data_local_is_refused_...`, `broken_flag_is_sticky` | lỗi fatal, không huỷ | chạy câu mới | `connNotFound`, không nối lại |
| RG-N6-04 | rust-tester | MySQL `abandon` | `BEGIN`, `INSERT`, cursor `SELECT` lớn đang mở, không huỷ | chạy câu mới rồi `COMMIT` | không lỗi, dòng còn |
| RG-N7-01 | rust-tester | MongoDB, Redis | bảng lớn | huỷ `tableRows`, `schema_metadata` | `cancelled` ≤ 1 s |
| RG-N7-02 | rust-tester | SQLite | cursor đang mở | huỷ rồi chạy câu mới | không lỗi `interrupted` |

- Test cũ phải pass nguyên trạng: `a_commit_blocked_by_a_row_lock_...`, mọi test không huỷ của 6 driver.
- Test cũ được phép sửa theo plan (Q46, Q47, Q51, Q54):
  - Đã sửa, đã duyệt, không sửa thêm (log 127–136): danh sách ở `plan/history.md`.
  - Xoá `sqlite_cursor.rs` `cancel_racing_execute_is_cancelled_not_statement_error`: trùng hẳn `cancel_racing_execute_never_leaves_interrupted_cursor` (cùng gọi `race_execute()`); giữ test sau.
  - N6 b10: hai chỗ dựng `Shared { .. }` ở `rust/tests/unit/drivers/mysql/{actor,mod}.rs` (thêm `lost`, `thread_id` kiểu `AtomicU32`); kỳ vọng giữ nguyên. Hai chỗ này lỗi biên dịch E0560, E0308 tới khi có code: được phép; chạy `RG` unit và test `mysql.rs` trước khi sửa chúng.
  - N6 b10 (Q57): `mysql.rs` `a_foreign_key_never_answered_...`, `a_fetch_never_answered_...`: chỉ assert cuối, `select 1` từ `connNotFound` thành `1`; `cancelled`, hạn 5 s giữ nguyên.
  - Giữ lỗi request `cancelled`: request huỷ khi còn xếp hàng, `tableRows`, schema, `commit`, `fetch` của câu đọc bị ngắt giữa trang (SQLite).
  - `mongo_commit.rs:234,395`, `postgres_commit.rs:528`, `mysql_commit.rs:412`, `mssql_commit.rs:463`, `sqlite_commit.rs:503`: chỉ sửa khi case huỷ đúng lúc `COMMIT` hoặc standalone đã ghi một phần; huỷ trước `COMMIT` giữ nguyên.

## Checklist verifier
- [ ] `cargo test` với Docker profile `db`, `mssql`: đủ 6 driver.
- [ ] PERF-N5-01, một lần sau N7, lúc máy không chạy việc khác:
  1. Nền = `git archive f44a6b51 rust` giải nén ra thư mục tạm; mới = cây hiện tại. Mỗi bên build example `db_bench` (`--release --features bench-timing`) với `CARGO_PROFILE_RELEASE_CODEGEN_UNITS` = 1, 4, 16, mỗi lần một `CARGO_TARGET_DIR` tạm (6 exe).
  2. Mỗi cặp nền/mới cùng cách build: 6 lượt `--db sqlite,postgres --rows 100000 --runs 5`, xen kẽ, đổi bên chạy trước sau mỗi lượt. Chênh = trung vị `elapsed` 6 lượt, mới so với nền.
  3. KHÔNG ĐẠT khi cùng một DB chậm hơn > 3% ở **cả 3** cách build, hoặc trung vị 3 chênh > 10% → lỗi cho rust-native. Còn lại ĐẠT. Ghi đủ 6 chênh vào log.

## Verify Playwright
VF-MGD-19 tới 23: `plan/sql_cancel_app.md`.

## Checklist review
- [ ] bất biến: không đường nào trả `cancelled` cho câu mà server đã xác nhận xong; sau quá hạn kết nối được đánh dấu hỏng, `stale` hoặc `unsure` như trước.
- [ ] `CancelWait::user` chỉ ở `execute`, `fetch` của nó, `COMMIT`, thay đổi MongoDB standalone, tạo khoá ngoại.
- [ ] Q56: mọi đường người dùng huỷ làm SQL Server bỏ kết nối đều bật `lost`; app thì không (chấp nhận: huỷ đúng lúc trang `fetch` về).
- [ ] Q57: `lost` chỉ bật khi người dùng huỷ; sau khi nối lại, huỷ `KILL` đúng `thread_id` mới; connection cũ luôn được `disconnect`; không câu nào chạy trên phiên mới trước khi báo mất trạng thái.
- [ ] không được đổi: `context.rs`, `dispatch.rs`, `begin_immediate`.

## Tiêu chí xong của branch
- [ ] Huỷ ở 6 driver: kết quả app báo khớp dữ liệu trên server, trừ khi quá 5 s không có trả lời.
- [ ] Huỷ xong, câu kế tiếp chạy bình thường ở cả 6 driver; riêng SQL Server, MySQL, MariaDB mất trạng thái phiên thì báo một lần rồi mới chạy (Q56, Q57).
- [ ] Người dùng huỷ `execute`, `fetch` ở MySQL, PostgreSQL trong transaction: có phản hồi ≤ 6 s.
- [ ] VF-MGD-19 tới 23 đạt.
