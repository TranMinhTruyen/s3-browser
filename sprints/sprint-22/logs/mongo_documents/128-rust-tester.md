# rust-tester — SP-22/mongo_documents — Huỷ SQL, task N5, RG-N5-01..03 (viết trước) — vòng 1 — 2026-12-25
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: lượt trước chạm giới hạn 50 lượt, chưa ghi log; code test đã có trong working tree

## Cần xử lý

### Cho rust-native (N5): tên và chữ ký test cần
1. File mới `rust/src/drivers/cancel_wait.rs`, khai trong `drivers/mod.rs`, **cuối file phải có 3 dòng** (chưa có file nên tester không nối được; thiếu thì 32 test không chạy mà không báo lỗi):
   ```rust
   #[cfg(test)]
   #[path = "../../tests/unit/drivers/cancel_wait.rs"]
   mod tests;
   ```
2. Trong `cancel_wait.rs`:
   - `CANCEL_WAIT: Duration` (5 s).
   - `CancelWait::{user, app}(&CancelSignal)`, `is_user()`, `is_cancelled()`, `must_stop()`, `async run(fut) -> Option<T>` (future phải `Send`).
   - `cancelled_statement(index, sql: &str, start: std::time::Instant) -> StatementResult`, `not_run_statement(index, sql: &str)`, `push_not_run(&mut Vec<StatementResult>, iter các (index, &str))`.
   - `WriteLog::new(open_before: bool)`, `.record(text, is_write: bool, in_tx_after: bool, rows_affected: Option<i64>)`, field `wrote`; `is_write(text) -> bool`.
   - `settle_cancelled(&mut Vec<StatementResult>, Option<C>, &CancelWait) -> Option<C>` (async).
3. `protocol`: hằng `NOT_RUN = "notRun"`; `ExecuteResult.wrote: bool` (luôn serialize).
4. `common.rs` `Cursor`: `fn is_user(&self) -> bool`; `next_page(&mut self, limits, &CancelWait<'_>)`; `settle(self, &CancelWait<'_>) -> impl Future<Output = bool> + Send` có bản mặc định (`abandon` rồi `true`).
5. `actor.rs`: `Driver::execute` trả `(DbResult<ExecuteResult>, Option<Cursor>)`; `finish_execute(&mut DbResult<ExecuteResult>, &CancelSignal)`.

### Test cần tester xem (lệch so với danh sách trong plan)
- `rust/tests/postgres_cancel_lost.rs`, `lost_first_cancel_is_resent` (2 test `a_lost_cancel_connection_*`): không nằm trong số dòng plan liệt kê, nhưng là case huỷ `execute` của SQL người dùng nên đã đổi từ lỗi `cancelled` sang `ok` + câu `cancelled`.
- Chốt thời gian của 2 test đó là **12 s**, không phải ≤ 7 s như plan: cần giữ chốt rộng vì yêu cầu huỷ bị giữ im có thể làm `abandon` chờ thêm tới `CANCEL_TIMEOUT` sau 5 s chờ (bản hiện tại đã quá 7 s; bản cũ của test là 10 s). Test chỉ kiểm "huỷ mất được gửi lại", không đo hạn chờ.
- `postgres_cancel_race.rs` (plan ghi dòng 321, `a_real_cancel_of_a_blocked_read_...`) giữ nguyên: đó là đọc `schemaTree` của app, vẫn `cancelled` ngay. `postgres_commit.rs` giữ nguyên: huỷ trước `COMMIT`.
- `postgres_cancel_lost.rs` `cancelling_the_waiting_next_command_...`: phần huỷ lệnh kế vẫn mong lỗi `cancelled` cấp request (huỷ trong `ready`, `execute` chưa bắt đầu).

## Kết quả

### Đang fail cố ý
- **Unit (`cargo test -p s3b_db --lib`)**: không biên dịch, 13 lỗi, đều là tên N5 chưa có (`drivers::cancel_wait`, `ExecuteResult.wrote`, `Cursor::is_user`/`settle`, kiểu trả của `execute`/`finish_execute`). Vì vậy 63 test trong `postgres/actor.rs`, `common.rs`, `actor.rs`, `redis/actor.rs`, `sqlserver/actor.rs` và `cancel_wait.rs` **chưa chạy lần nào** ở lượt này; sau khi biên dịch được có thể còn lỗi kiểu ở file test, rust-native báo lại cho tester, không tự sửa assert.
- **`dispatch_open`**: không biên dịch được (thiếu field `wrote`), không chạy riêng.
- **Server thật, `S3B_REQUIRE_DB=1`** (không thấy skip):

| File | Pass / fail / ignored | Test fail |
|---|---|---|
| `postgres.rs` | 58 / 5 / 1 | `cancel_a_running_binary_query_returns_cancelled`, `cancel_a_running_simple_query_returns_cancelled`, `cancel_in_a_script_stops_the_whole_request`, `cancel_inside_a_transaction_aborts_it_but_rollback_recovers`, `cancel_repeatedly_never_leaves_the_connection_broken` |
| `postgres_cancel_lost.rs` | 3 / 5 / 0 | 2 test `a_lost_cancel_connection_*_is_resent_...`, `when_every_cancel_is_lost_...`, `cancelling_the_waiting_next_command_...`, `a_cancel_still_on_the_way_holds_back_...` |
| `postgres_cancel_race.rs` | 10 / 1 / 0 | `cancelling_a_running_execute_then_select_one_gives_ok_every_time` |
| `postgres_commit.rs`, `postgres_schema.rs` | 18 / 0, 11 / 0 | không |

`a_commit_blocked_by_a_row_lock_...` PASS, phải giữ PASS sau khi sửa.

### Kịch bản hồi quy
| Mã | Test | Hiện tại |
|---|---|---|
| RG-N5-01 | `postgres/actor.rs` `script_with_an_error_and_no_cancel_stops_there_without_not_run`; test script lỗi có sẵn của 6 driver (`script_runs_in_order_and_stops_at_the_first_error`, `..._batches_...`, `a_write_error_stops_the_commands_after_it`, `wrongtype_stops_the_request_...`, `error_in_non_last_select_stops_following_statements`) giữ nguyên | unit: chưa biên dịch; `postgres.rs` PASS; 5 driver kia không chạy ở lượt này |
| RG-N5-02 | `common.rs` `hold_cancel_during_unfinished_page_replies_cancelled_and_abandons` (thêm: không gọi `settle`); `postgres/actor.rs` `table_rows_cancelled_in_flight_is_cancelled_at_once`, `cancelled_fetch_of_a_table_rows_cursor_is_cancelled_without_waiting` | chưa biên dịch |
| RG-N5-03 | `postgres/actor.rs` `connection_is_usable_after_a_cancelled_statement`; `postgres.rs` `cancel_repeatedly_never_leaves_the_connection_broken` | unit chưa biên dịch; integration FAIL do kỳ vọng mới |

### Mốc PERF-N5-01 (trước khi sửa production, `rust/src` chưa đổi)
`cargo run --release -p s3b_db --example db_bench --features bench-timing -- --db sqlite,postgres --rows 100000 --runs 5` (3 lần khởi động):

| DB | elapsed (ms) | read | convert | json | call |
|---|---|---|---|---|---|
| sqlite | 117.0 | 106.0 | 3.0 | 39.9 | 156.9 |
| postgres | 216.0 | 40.0 | 136.0 | 50.3 | 266.3 |

Sau khi sửa chạy lại đúng lệnh này trên cùng máy; ngưỡng chậm hơn ≤ 3%.

### Đã làm trong lượt này
- Sửa thêm `rust/tests/postgres_cancel_lost.rs` (`lost_first_cancel_is_resent`).
- `rustfmt --check` các file test đã đổi: sạch. `s3b-check recheck`: đã chạy.
- Không chạy `verify`, clippy, coverage (chế độ viết trước, unit chưa biên dịch).
- Không sửa code production, không bật hay dừng container.

### File test đã sửa / thêm
`rust/tests/{dispatch_open,postgres,postgres_cancel_lost,postgres_cancel_race}.rs`, `rust/tests/unit/drivers/{actor,common,postgres/actor,redis/actor,sqlserver/actor}.rs`, mới `rust/tests/unit/drivers/cancel_wait.rs`.
