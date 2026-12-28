# rust-tester — SP-22/mongo_documents — R16: N5 b13, N6 b9, N6 b10, RG-N6-03, RG-N6-04 — vòng 1 — 2026-12-26
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
- T-1 — planner: đã đổi một assert cũ ở hai test `a_foreign_key_never_answered_after_cancel_is_abandoned_in_five_seconds` và `a_fetch_never_answered_after_cancel_is_abandoned_in_five_seconds` (`rust/tests/mysql.rs`). Trước: `select 1` sau đó trả `connNotFound`. Sau: trả `1` (Q57 đã duyệt: phiên sạch, lần Run kế nối lại im lặng). Hai test này chưa có trong "Test cũ được phép sửa" của `plan/sql_cancel.md`; cần bổ sung.
- T-2 — rust-native: unit test dùng các tên theo plan b10: `Shared.lost: AtomicBool`, `Shared.thread_id: AtomicU32`, `Shared::mark_lost()`, `Shared::revive(u32)`, `mod.rs::reconnect(&Shared)` (gọi bằng `&s`), `mysql/actor.rs::changes_session_state(&str) -> bool`. Test lib không biên dịch tới khi đủ các tên này.

## Kết quả

### Test viết trước
"PASS cũ / FAIL mới": kết quả trên code production hiện tại (chưa có b9, b10, b13).

| File / test | Mã | Kết quả trên code hiện tại |
|---|---|---|
| `unit/drivers/postgres/actor.rs` `cancelled_fetch_inside_a_transaction_returns_the_page_after_cancel_timeout` | N5 b13 | FAIL (chờ 31,0 s) |
| cùng file `cancelling_while_a_middle_select_is_drained_in_a_transaction_gives_up_in_time` | N5 b13 | FAIL (chờ 29,8 s) |
| cùng file `cancelled_fetch_outside_a_transaction_still_cancels_the_rest_on_the_server` | N5 b13, hồi quy | PASS |
| cùng file `cancelled_fetch_of_a_returning_cursor_that_keeps_running_is_cancelled` | N5 b13, hồi quy | PASS |
| `tests/mysql.rs` `abandoning_a_big_read_cursor_inside_a_transaction_kills_it` | N6 b9 | FAIL (mysql, mariadb) |
| `tests/mysql.rs` `cancelling_a_fetch_inside_a_transaction_kills_the_read` | N6 b9 | FAIL |
| `tests/mysql.rs` `cancelling_while_a_middle_select_is_read_in_a_transaction_kills_it` | N6 b9 | FAIL |
| `tests/mysql.rs` `a_read_that_cannot_be_drained_after_cancel_is_abandoned_in_five_seconds` | N6 b9 | FAIL |
| `tests/mysql.rs` `a_clean_session_lost_by_cancel_reconnects_silently_on_the_next_run` (case 1, 7) | N6 b10 | FAIL (`connNotFound`) |
| `tests/mysql.rs` `a_transaction_lost_by_cancel_is_reported_once_then_runs_work` (case 2) | N6 b10 | FAIL |
| `tests/mysql.rs` `a_changed_database_lost_by_cancel_is_reported_once` (case 3) | N6 b10 | FAIL |
| `tests/mysql.rs` `a_committed_transaction_still_counts_as_session_state_after_cancel` | N6 b10 | FAIL |
| `tests/mysql.rs` `a_reconnect_that_is_cancelled_or_fails_keeps_the_session_lost` (case 4, 6) | N6 b10 | FAIL |
| `tests/mysql.rs` `after_reconnecting_cancel_stops_the_statement_of_the_new_thread` (case 5) | N6 b10 | FAIL |
| `tests/mysql.rs` hai test ở T-1 | N6 b10 | FAIL |
| `unit/drivers/mysql/actor.rs` `a_user_statement_abandoned_after_cancel_marks_the_session_lost` | N6 b10 | FAIL (không biên dịch) |
| cùng file `a_fatal_error_after_a_user_cancel_marks_the_session_lost` | N6 b10 | FAIL (không biên dịch) |
| cùng file `a_server_error_after_a_user_cancel_keeps_the_connection`, `an_app_command_abandoned_after_cancel_is_broken_but_not_lost`, `a_network_error_without_a_cancel_is_broken_but_not_lost` | N6 b10, hồi quy | không biên dịch |
| cùng file `statements_that_leave_state_in_the_session_are_recognised`, `statements_that_leave_no_state_in_the_session_are_not_counted` | N6 b10 | FAIL (không biên dịch) |
| `unit/drivers/mysql/mod.rs` `only_mark_lost_allows_a_reconnect`, `revive_clears_the_flags_and_kill_targets_the_new_thread`, `reconnect_opens_a_connection_with_the_same_session_settings`, `reconnect_refused_by_the_server_says_why`, `reconnect_to_a_silent_server_times_out` | N6 b10 | FAIL (không biên dịch) |

Lần chạy đỏ:
- `--test mysql` (10 test mới đỏ + 2 test ở T-1, mỗi test trên mysql và mariadb, `S3B_REQUIRE_DB=1`): 0 passed, 24 failed, 0 ignored.
- `--lib` lọc test PostgreSQL mới và lân cận, chạy trước khi sửa unit MySQL: 7 passed, 2 failed (hai test N5 b13), 0 ignored.
- `--lib -- drivers::mysql` sau khi sửa unit: không biên dịch, 19 lỗi (E0425 `changes_session_state`, `reconnect`; E0308 `thread_id`; E0560, E0609 `lost`; E0599 `mark_lost`, `revive`; E0599 `id`/`disconnect` trên `!` là lỗi kéo theo `reconnect` chưa có).

### Hồi quy (chạy trước khi sửa hai chỗ dựng `Shared { .. }`)

| Mã RG | Tên test | Kết quả |
|---|---|---|
| RG-N6-03 | `tests/mysql.rs` `load_data_local_is_refused_...` (mysql, mariadb) | PASS |
| RG-N6-03 | unit `broken_flag_is_sticky` | PASS |
| RG-N6-04 | `tests/mysql.rs` `rg_n6_04_abandoning_a_cursor_in_a_transaction_then_commit_keeps_the_row` (mới, mysql, mariadb) | PASS |

`--test mysql -- rg_n6_04 load_data_local`: 4 passed, 0 failed, 0 skip.

### File đã đổi
- `rust/tests/common/mod.rs`: thêm `lost_second_connection_proxy` (nuốt connection thứ 2, tức connection `KILL QUERY`); tách `gated_proxy`, `valve_proxy` giữ hành vi.
- `rust/tests/mysql.rs`: helper và test mới; hai assert ở T-1.
- `rust/tests/unit/drivers/postgres/actor.rs`: `FakePg` ghi nhận CancelRequest; 4 test.
- `rust/tests/unit/drivers/mysql/actor.rs`: `shared()` thêm `lost`, `thread_id` kiểu `AtomicU32` (kỳ vọng cũ giữ nguyên); test mới.
- `rust/tests/unit/drivers/mysql/mod.rs`: như trên.

Không sửa code production. `rustfmt --check` 5 file test sạch; đã chạy `s3b-check recheck`. Không chạy `verify` (chế độ viết trước).
