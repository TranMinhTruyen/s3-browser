# Plan SP-22/mongo_documents, R16 "Huỷ SQL": bước Rust đã xong

Phần của `plan/sql_cancel.md` đã code và test xanh, tách ra vì trần kích thước. Là hành vi phải giữ; chỉ đọc khi sửa hoặc review SQL Server, SQLite, MongoDB, Redis. Quyết định, hợp đồng, `RG`, checklist: ở `plan/sql_cancel.md`.

## N5 b4: `cancel_wait.rs`, `WriteLog { pending, wrote }`
- `new(in_tx)`: `pending = in_tx` (COMMIT của transaction mở từ lần chạy trước tính là đã ghi).
- `record(text, is_write, in_tx_after, rows_affected)`, chỉ gọi cho câu không lỗi: `is_write` đúng, trừ khi `rows_affected == Some(0)` và từ đầu là insert/update/delete/merge/replace → `pending = true`. Sau đó nếu `!in_tx_after`: câu có từ đầu `rollback`/`abort` → `pending = false`; ngược lại `wrote |= pending`, `pending = false`.
- `is_write(text)` = `!is_cancel_safe(text)` và (`has_write_keyword(text)` hoặc từ đầu là call/do/replace/rename/load).

## N6 b5–b8: SQL Server
5. `patch_count`: đã huỷ thì không gửi `@@ROWCOUNT`; lỗi → giữ câu thành công, `rows_affected = None`.
6. `wrote` qua `WriteLog` (cả MySQL). SQL Server: `is_write` = `has_write_keyword(text)`; `in_tx_after` = `session.in_tx && !contains_word(text, "commit")`. Hàm `record` của `sqlserver/actor.rs` luôn truyền `rows_affected = None` cho `WriteLog::record`: `@@ROWCOUNT` chỉ là của câu cuối trong batch. Batch ghi 0 dòng tính là đã ghi (chấp nhận).
7. Q56, chỉ `sqlserver/actor.rs`:
   - Bật `lost` khi người dùng đã huỷ, ở 3 chỗ: cuối `finish_execute` (sau `patch_count`, kể cả khi không cần đếm); `Held::next_page`, sau `read_page`, nếu `self.user && wait.is_cancelled()`; đầu `Held::settle`, nếu `wait.is_cancelled()`.
   - `release_if_stale`: luôn `lost.swap(false)`, kể cả khi `stale` tắt (huỷ mà kết nối còn thì không để lại dấu). `stale && lost && dirty` → `reset_notice` như cũ.
   - `changes_session_state`: không tính `set` mà ngay sau là tên cột (chữ, số, `_$.[]"`) rồi `=` hoặc `+= -= *= /= %= &= ^= |=`; `set` khác vẫn tính, kể cả `SET @x`.
   - Câu báo (`ensure_connected`): `connection was reset (session state lost: transaction, database, #temp, SET); run again`.
8. `assigns_column` (`sqlserver/actor.rs:850`): đọc tên cột theo từng phần; gặp `[` hoặc `"` thì bỏ qua mọi ký tự tới `]` hoặc `"` đóng (kể cả dấu cách), còn lại như b7. Không có dấu đóng → `false`. Tên chứa `]]` có thể vẫn báo thừa (chấp nhận).

## N7: SQLite, MongoDB, Redis
1. SQLite `execute`: kiểm `only_trivia` TRƯỚC cờ huỷ. Mọi `Err(cancelled())` → `cancelled_statement` + `push_not_run` với các câu còn lại tách bằng `split::next_statement`.
2. SQLite `read_page`: User thì không dừng vì cờ huỷ mà đọc tiếp tới khi trang đầy, hết dòng hoặc `sqlite3_interrupt` làm lỗi (lỗi khi đã huỷ = `cancelled`). App giữ như cũ. Cursor còn lại: `settle` mặc định.
3. MongoDB `drive` và `cursor.next()` trong `read_page` nhận `&CancelWait`, chạy qua `wait.run`. `execute` User; `table_rows`, `schema.rs` App.
4. MongoDB `commit.rs`: standalone: mỗi `run_op` User; đầu vòng lặp đã huỷ hoặc `run_op` trả `cancelled` → `applied ≥ 1` thì `CommitResult` với `failure.kind = "cancelled"`, `applied = 0` thì `Err(cancelled())`. Transaction: `run_op` App, `commit_transaction` User, `None` → `cancelled`.
5. Redis `send` nhận `&CancelWait`: `ensure_connected` huỷ ngay; gửi lệnh qua `wait.run`, `None` → `live = None`, `cancelled`. `databases`, `schema_metadata` App.
6. MongoDB, Redis `execute`: câu bị huỷ, chưa chạy như N6 bước 4; lỗi cú pháp ở cuối script chỉ thêm khi chưa huỷ.
7. `wrote`: SQLite qua `WriteLog` (`in_tx_after` = `track_tx`). Redis: lệnh xong không thuộc `READ_COMMANDS` của `redis/actor.rs` (đã duyệt). MongoDB:
   - Plain xong không thuộc `READ_COMMANDS` của `command.rs` (17 lệnh, đã duyệt, không đổi).
   - Write: reply có `n > 0`, kể cả khi có `writeErrors`, `writeConcernError` (câu vẫn hiện lỗi như cũ, lệnh sau vẫn không chạy); `n = 0` thì không. `statement` nhận thêm `wrote: &mut bool`; phần đọc `n` tách khỏi `written` để dùng chung, chữ ký `written` giữ nguyên.
   - `Command::writes`: `aggregate` có stage cuối của `pipeline` là `$out` hoặc `$merge` → `true`; `Cursor` khác `false`.
8. SQLite `split::next_statement` trả trọn một câu, để mỗi câu đúng một mục (Q49):
   - Không kẹp 500 byte: `cut_statement` dùng `i.min(max)`; `first_statement` không đổi.
   - `CREATE TRIGGER ... END;` là một câu: nối các mảnh của `cut_statement` tới khi hết `rest` hoặc `raw::is_complete(mảnh đã nối)`. `is_complete` (`raw.rs`) gọi `ffi::sqlite3_complete` qua `CString`, trả `== 1`; có byte NUL → `true`.
9. SQLite, cursor của câu ghi có trả dòng: không ngắt khi đọc trang sau (Q51). SQLite ghi xong hết ở dòng đầu, các dòng sau nằm trong RAM nên trang về ngay; ngắt lúc này rollback cả câu, hoặc cả transaction đang mở.
   - `Session` có `shield: Arc<AtomicBool>` (`new` tự tạo, giữ chữ ký) và `shield()` trả bản sao. `sqlite/mod.rs` `open`: đăng ký với `spawn_actor` một kiểu `Interrupt` giữ `InterruptHandle` và `shield`: `shield` bật thì không làm gì, tắt thì ngắt. `InterruptHandle` không đổi.
   - `raw::Stmt::is_readonly()` gọi `ffi::sqlite3_stmt_readonly`. Không dùng `is_write(text)`: `WITH ... SELECT` có chữ `'delete'` sẽ thành không huỷ được.
   - `Driver::execute`: có `held` mà câu không readonly → bật `shield` TRƯỚC `running.done()` (mọi lần ngắt chạy dưới khoá `conns` mà `done` cũng lấy, nên không lọt). Tắt bằng guard là field của `Held` khai báo SAU `stmt`, để tắt sau khi finalize.
   - Phản hồi giữ hợp đồng: trang đã tới, cursor bỏ, dữ liệu còn. Áp dụng cả khi đóng kết nối.

- Hành vi cũ phải giữ: kết quả MongoDB, Redis khi không huỷ không đổi.
- Không được làm: đổi parser lệnh MongoDB, Redis.
