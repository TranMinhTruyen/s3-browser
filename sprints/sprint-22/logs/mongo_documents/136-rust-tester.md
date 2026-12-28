# 136 - rust-tester - R16 "Huỷ SQL" N7 (viết trước) và RG-N7-01, RG-N7-02

Trạng thái: XONG (test đỏ đúng chỗ, chờ rust-native làm N7).
Phản hồi log: 135-rust-native (case `UPDATE STATISTICS t\nSET NOCOUNT ON`: đã thêm, xanh).
Tiếp tục từ: rust-native N7 b1-b7.

## Cần xử lý

### Lỗi cho rust-native
Chữ ký cần cung cấp:
- SQLite: giữ nguyên `read_page(stmt, peeked, limits, &AtomicBool)` (nghĩa App: dừng theo cờ) và `execute(conn, sql, limits, &AtomicBool, cursor_id)`; đường User "không dừng theo cờ" do rust-native chọn. `Held::is_user()` = true, `PagedTable` = false.
- MongoDB: `drive(fut, &CancelWait)`, `Held::read_page(limits, &CancelWait)`; giữ chữ ký hàm ở `schema.rs`.
- Redis: `Session::send(args, &CancelWait<'_>)`; giữ `execute(session, sql, limits, &CancelSignal, cursor_id)` và `databases(&mut Session, &CancelSignal)`.

Lưu ý khi làm:
- `execute` SQLite đã bắt đầu không được thành lỗi cấp request, kể cả qua `drop_cursor_if_cancelled` (hàm này vẫn dùng cho `tableRows`).
- Lỗi đang có, tái hiện bởi `a_cancel_at_any_moment_never_hides_a_committed_write`: huỷ sau khi `INSERT` đã commit trả `cancelled` cấp request.

### Cần hỏi người dùng
- Không có.

### Báo cho planner
Danh sách "Test cũ được phép sửa theo plan" thiếu các test sau, cũng huỷ `execute`/`fetch` của SQL người dùng nên đã sửa theo Q46, Q47, Q51:
- `tests/sqlite_exec.rs`: `cancel_infinite_execute_then_conn_reusable`, `cancel_only_affects_target_request`, `cancel_queued_request_does_not_interrupt_running_one` (chỉ request đang chạy).
- `tests/sqlite_cursor.rs`: `cancel_mid_page_of_last_select_...`, `cancel_mid_page_of_non_last_select_...`.
- `tests/sqlite_close.rs`: `close_after_cancel_mid_statement_...`.
- `tests/redis_tls.rs` (3 test huỷ `BLPOP`), `tests/mongo_tls.rs` (1 test huỷ `find`).
- Unit `sqlite/actor.rs`: `execute_cancelled_before_start`; `hold_fetch_with_cancel_flag_...` (đổi tên, nay trả trang đã tới).
- Unit `redis/actor.rs`: 3 test huỷ `exec` (một số đổi tên); các lời gọi `send` đổi sang `&CancelWait::app(..)`, kỳ vọng giữ nguyên.

### Không test được
- RG-N7-01 phần `tableRows` của Redis: driver Redis không có `tableRows`.
- Huỷ đúng lúc `commit_transaction` MongoDB, huỷ lúc `ensure_connected` của Redis: không có điểm giữ xác định.
- SQLite "huỷ sau câu cuối": không có hook; phủ bằng vòng 300 lần theo bất biến (xác suất).

## Kết quả

Đỏ cố ý:
- Tích hợp SQLite, Redis, MongoDB, FFI, dispatch (`S3B_REQUIRE_DB=1`): 424 pass, 28 fail, 0 skip. 28 fail đều là test N7 mới, test huỷ đã đổi kỳ vọng và `sqlite_golden`.
- Unit `drivers::sqlite::actor`: 27 pass, 4 fail.
- Binary `--lib` hiện không biên dịch (22 lỗi E0308 do `send` nhận `&CancelWait`), nên unit test Redis chưa chạy được; kiểm lại sau N7.
- fmt sạch; clippy `-D warnings` sạch cho 5 file tích hợp chính. Không chạy `verify` (viết trước).

| Mã RG | Tên test | Kết quả |
|---|---|---|
| RG-N7-01 | `rg_n7_01_cancelling_schema_metadata_returns_cancelled_at_once` (`redis.rs`) | PASS |
| RG-N7-01 | `rg_n7_01_cancelling_table_rows_and_schema_metadata_returns_cancelled_at_once` (`mongo.rs`) | PASS |
| RG-N7-02 | `rg_n7_02_a_cancel_leaves_no_interrupt_behind_for_later_statements` (`sqlite_exec.rs`) | PASS |

| Test viết trước | Mã | Cũ / mới |
|---|---|---|
| `cancel_on_the_second_...`, `cancel_on_the_first_...`, `cancelled_insert_is_rolled_back_...`, `cancelled_insert_returning_...`, `a_cancel_at_any_moment_...`, `wrote_is_true_only_when_...` (`sqlite_exec.rs`) | N7 b1, b2, b7 | FAIL mới, trừ `cancelled_insert_returning_...` đang PASS |
| Unit SQLite: `execute_of_trivia_only_...`, `a_query_tab_cursor_waits_...` và 2 test đã đổi | N7 b1, b2 | FAIL mới |
| Golden sqlite `01` (bước 0), `02` (bước 3), `10` (bước 0, 1): `wrote` = true | N7 b7 | FAIL mới |
| `cancel_keeps_the_write_...`, `a_reply_that_arrives_after_...`, `wrote_follows_the_commands_...` (`redis.rs`) | N7 b5-b7 | FAIL mới |
| `wrote_is_true_only_for_commands_that_write` (`mongo.rs`) | N7 b7 | FAIL mới |
| `cancel_on_standalone_counts_the_replies_...` (`mongo_commit.rs`) | N7 b4 | FAIL mới |
| Case `UPDATE STATISTICS t\nSET NOCOUNT ON` (unit sqlserver) | nợ N6 | PASS |

Container: dùng container đang chạy sẵn, không khởi động và không dừng gì. `s3b-check recheck` đã chạy.
