# rust-tester — SP-22/mongo_documents — Huỷ SQL N7 (viết trước), mục "Còn phải sửa" — vòng 1 — 2026-12-25
- Trạng thái: XONG (đã sửa hết mục "Còn phải sửa"; unit redis chưa biên dịch được tới khi có N7)
- Phản hồi log: `136-rust-tester.md`
- Tiếp tục từ: `136-rust-tester.md`

## Cần xử lý
### Lỗi cho rust-native
- Không có mục mới ngoài log `136-rust-tester.md` (chữ ký và lưu ý ở đó vẫn đúng).
- Sau khi làm N7 phải chạy unit `drivers::redis::actor` (hiện chưa biên dịch: `send` chưa nhận `&CancelWait`). Ba test sửa lần này ở file đó chưa từng chạy, mới chỉ qua type-check (không có lỗi ngoài 22 `E0308` đã biết).

### Báo cho planner
- `cancel_racing_execute_never_leaves_interrupted_cursor` và `cancel_racing_execute_is_cancelled_not_statement_error` (`rust/tests/sqlite_cursor.rs`) nay có kỳ vọng giống hệt nhau, cùng gọi `race_execute()`. Giữ cả hai tên; muốn bỏ một thì ghi vào plan.

### Cần hỏi người dùng
- Không có.

## Kết quả
Đã sửa (chỉ code test, không đụng code production):

| Test | Kỳ vọng mới | Trên code hiện tại |
|---|---|---|
| `sqlite_exec`: `stale_cancel_does_not_hit_next_request` | `ok`, câu đang chạy `cancelled` | FAIL (đúng chỗ: nhận `cancelled` cấp request) |
| `redis`: `close_cancels_a_blocked_blpop_and_returns_fast` | `ok`, câu `cancelled`, giới hạn 7 s | FAIL (như trên) |
| `redis`: `a_cancelled_request_does_not_cancel_the_next_one_on_the_same_connection` | `ok`, câu thứ hai `cancelled` | FAIL (như trên) |
| `mongo`: `close_cancels_a_running_find_and_returns_fast` | `ok`, câu `cancelled`, giới hạn 7 s | FAIL (như trên) |
| `mongo`: `cancelling_one_connection_leaves_the_others_and_their_cursors_untouched` | `ok`, câu `cancelled` | FAIL (như trên) |
| `sqlite_cursor`: 2 test `race_execute` | câu lỗi chỉ được `cancelled`; không `cursorId` thì `truncated`, `done=false`, 10 dòng đầu | PASS (10 lần chạy) |
| `sqlite_cursor`: `cancel_racing_fetch_never_yields_sql_error` | sau `ok` được phép `cursorNotFound` rồi mở cursor mới | PASS (10 lần chạy) |
| unit `redis/actor`: 2 test huỷ trước khi gửi | `[NOT_RUN]` | chưa biên dịch |
| unit `redis/actor`: `cancelling_a_running_request_through_the_actor_...` | `ok`, `[cancelled]`; `tokio::time` pause để không chờ thật 5 s | chưa biên dịch |

- Ba test `cancel_racing_*` là test theo xác suất và chấp nhận cả hành vi cũ lẫn mới, nên xanh trên code hiện tại.
- Kiểm: chạy hẹp với `S3B_REQUIRE_DB=1` (5 FAIL đỏ cố ý, 3 PASS, 0 skip); `cargo fmt --check` sạch; clippy `-D warnings` sạch cho `sqlite_cursor`, `sqlite_exec`, `redis`, `mongo`; đã chạy `s3b-check recheck`. Không chạy `verify` (chế độ viết trước).
- Unit: `cargo test --lib --no-run` dừng với đúng 22 `E0308` ở `tests/unit/drivers/redis/actor.rs`.
- Không khởi động hay dừng container nào (server `test-env` đã chạy sẵn).
