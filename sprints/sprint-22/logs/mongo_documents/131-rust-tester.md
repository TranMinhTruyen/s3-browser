# rust-tester — SP-22/mongo_documents — Huỷ SQL, task N6 (viết trước) — vòng 1 — 2026-12-25
- Trạng thái: XONG (test đỏ cố ý, chờ rust-native N6)
- Log đã đọc: `129-rust-native.md`, `130-rust-tester.md`, `plan/sql_cancel.md`

## Cần xử lý
- Cho rust-native (N6), chữ ký mà test cần:
  - `mysql::actor::drive(fut, &CancelWait<'_>, &Shared)`.
  - `sqlserver::actor::drive(fut, &CancelWait<'_>, &AtomicBool)`.
  - `sqlserver::actor::Held<'s>` thêm trường `user: bool`, `reads: bool`; `Held::read_page(limits, &CancelWait<'_>)`.
  - Test đang dựa vào, giữ nguyên: các trường `Session { client, config, in_tx, stale, lost, reset_notice, dirty }`, `Driver::finish_execute(res, &CancelSignal)`.
- Cho rust-native (N6): `commit` MySQL mà `COMMIT` không được trả lời phải xong trong dưới 7 s sau huỷ. Hiện mất 20 s (`COMMIT` chờ 10 s, rồi `ROLLBACK` chờ thêm 10 s). Chỉ đổi `COMMIT` sang hạn User là chưa đủ: `ROLLBACK` sau đó (App, 10 s) phải bị bỏ qua khi `shared.is_broken()`. Cận 7 s lấy theo mức chung của plan; plan không ghi riêng cho `commit`.
- Cho orchestrator: đến khi N6 xong, target unit test của lib không biên dịch (26 lỗi: 24 `E0308` `&CancelSignal`/`&CancelWait`, 2 `E0560` `user`/`reads`), nên mọi unit test (kể cả N5) chưa chạy được.
- Lưu ý về kỳ vọng (không chặn N6): `select sleep(N)` đứng một mình khi bị `KILL QUERY` trả 1 và không có lỗi, nên theo chính sách User là thành công, không phải `cancelled` như dòng "SLEEP ... huỷ -> cancelled" của plan §Test. Test `mysql.rs` dùng câu `select ... for update` bị khoá dòng để có `cancelled` ổn định. Nếu muốn `sleep` đơn lẻ cũng báo `cancelled` thì phải hỏi lại planner.

## Kết quả
### Đã làm
| Test mới | File | Trên code hiện tại |
|---|---|---|
| `a_write_that_finishes_after_cancel_is_reported_as_done` | `mysql.rs` | FAIL (lỗi request `cancelled`) |
| `a_server_that_never_answers_after_cancel_is_abandoned_in_five_seconds` | `mysql.rs`, `mssql.rs` | FAIL |
| `cancel_while_commit_is_awaiting_its_reply_reports_what_the_server_did` | `mysql_commit.rs` | PASS (test giữ hành vi) |
| cùng tên | `mssql_commit.rs` | FAIL (server đã commit nhưng báo `cancelled`) |
| `cancel_of_a_commit_that_never_answers_is_abandoned_in_five_seconds` | `mysql_commit.rs` | FAIL (20 s) |
| `a_write_that_finishes_within_the_deadline_after_cancel_succeeds` | `mssql.rs` | FAIL |
| `cancel_in_a_script_keeps_finished_statements_and_marks_the_rest_not_run` | `mssql.rs` | FAIL |
| `a_user_statement_that_finishes_within_five_seconds_keeps_its_result`, `a_user_statement_is_abandoned_five_seconds_after_cancel`, `an_app_command_still_waits_ten_seconds_after_cancel` | `unit/drivers/mysql/actor.rs` | không biên dịch |
| `a_user_batch_that_finishes_within_five_seconds_keeps_the_connection`, `a_user_batch_is_abandoned_five_seconds_after_cancel`, `a_server_error_after_cancel_is_cancelled_for_a_user_batch`, `a_cancel_while_counting_rows_keeps_the_finished_statement` | `unit/drivers/sqlserver/actor.rs` | không biên dịch |

Test lọc `cancel`/`rg_n6` (MySQL gồm cả MariaDB), `S3B_REQUIRE_DB=1`, 0 SKIP:
- `mysql.rs`: 16 FAIL (8 test x 2 server), đều do hiện trả lỗi request `cancelled`.
- `mssql.rs`: 8 FAIL đỏ cố ý; `cancel_during_fetch...` fail vì trả sau 1,6 ms thay vì chờ hạn 5 s.
- `mysql_commit.rs`: 4 PASS, 2 FAIL. `mssql_commit.rs`: 1 PASS, 1 FAIL.

### Kịch bản hồi quy
| Mã | Kết quả |
|---|---|
| RG-N6-01 (`rg_n6_01_cancel_table_rows_then_the_next_statement_runs`) | PASS trên code hiện tại: MySQL, MariaDB, SQL Server |

### Test cũ đã sửa kỳ vọng (plan cố ý đổi hành vi: lỗi request -> mã từng câu, <= 7 s)
- `mysql.rs`: helper `assert_cancelled_quickly_and_usable`; các case huỷ peek, select, script, ghi bị khoá dòng, huỷ lặp lại, huỷ trong transaction.
- `mssql.rs`: `a_user_cancel_does_not_produce_the_reset_notice`, `close_cancels_a_running_waitfor_and_returns_fast` (< 2 s thành < 7 s; không nằm trong danh sách dòng của plan, theo lưu ý đã duyệt "ngắt kết nối/thoát app lúc đang chạy có thể mất 5 giây"), `cancel_waitfor_returns_cancelled_fast_and_reconnects_with_a_fresh_session`, `cancel_during_fetch...`, `cancelling_one_connection_leaves_the_others_untouched`.
- Unit: lời gọi `drive`/`read_page` cũ đổi sang `CancelWait::app`, không đổi assert.

### File test đã sửa / thêm (trong `rust/tests/`)
`common/mod.rs` (thêm `hold_reply_proxy`: giữ trả lời của server tới khi thả), `mysql.rs`, `mssql.rs`, `mysql_commit.rs`, `mssql_commit.rs`, `unit/drivers/mysql/actor.rs`, `unit/drivers/sqlserver/actor.rs`. Không sửa code production. `cargo fmt --check` sạch. Không chạy `verify` (viết trước).

### Chưa phủ
- Tạo khoá ngoại dùng hạn User (MySQL, SQL Server).
- Trang `fetch` về sau khi đã huỷ; batch SQL Server giữ kết quả đã có của cùng batch khi câu sau bị huỷ.

Container: chỉ `s3b-test-mssql` do tôi khởi động, đã dừng. `s3b-check recheck`: đã chạy.
