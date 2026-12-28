# rust-native — SP-22/user_bugs — N1 — 2026-12-21
- Trạng thái: XONG (còn 1 test đỏ do lỗi race của test, xem "Test cần tester xem")
- Phản hồi log: 001-rust-tester.md
- Tiếp tục từ: không có

## Thiết kế
- N1: `Session::ensure_idle(&self, cancel) -> DbResult<()>` (thêm, postgres/actor.rs) — vào: cancel của request; ra: `Ok` khi connection rảnh/request bị huỷ/connection đóng, `SQL_ERROR` (message theo hợp đồng) sau `RECOVER_TIMEOUT`.
  Vì sao: dùng lại `CancelGate::settle`; cờ `unsure` trong gate thay vì state mới; gate.send tách từ `PgInterrupt` để dùng lại. Ước lượng: +60 dòng, 1 hàm chính + 1 hàm phụ (`wait_idle`, để `select!` với cancel gọn).
- `Cmd::reject`, `Driver::ready -> DbResult<()>` theo plan.
- Lệch plan nhỏ: `track` không bật `unsure`; `PgInterrupt::interrupt` gọi `mark_unsure()` rồi `send`. Lý do: lần gửi lại trong `ensure_idle` cũng đi qua `send`, nếu `track` bật cờ thì mỗi lần phục hồi để lại cờ và lệnh sau lại gửi câu rỗng thừa.

## Đã làm
- `drivers/mod.rs`: `Cmd::reject(e)`, `reject_cancelled` gọi nó.
- `drivers/actor.rs`: `Driver::ready` trả `DbResult<()>`; `run`: lỗi thì `running.done()`, `cmd.reject(e)`, `continue`.
- `postgres/mod.rs`: `CancelGate` thêm `unsure`, `send`, `mark_unsure`, `take_unsure`; `PgInterrupt::interrupt` dùng chúng.
- `postgres/actor.rs`: hằng `CANCEL_DRAIN`, `IDLE_WAIT`, `RECOVER_TIMEOUT`, `ROLLBACK_WAIT`, `STILL_RUNNING`; `Session::ensure_idle`/`wait_idle`; `Held.gate`; `abandon` (nhánh cancel_safe: đọc bỏ `CANCEL_DRAIN`, chưa hết thì `mark_unsure`); `PgActor::ready`; `execute` gọi `ensure_idle` sau `abandon` của câu giữa script; `commit_planned` nhánh huỷ bọc rollback trong `timeout(ROLLBACK_WAIT)`; doc comment.

## API cho Go
Không đổi method, params, ExportC. Lệnh sau một lần huỷ không thành công trả lỗi cấp request `sqlError`, message: `the previous statement could not be cancelled and is still running on the server; try again or reconnect`.

## Test cần tester xem
- `cancelling_the_waiting_next_command_returns_cancelled_at_once_and_a_later_one_runs` (d) đỏ do race trong test, không do code: `stuck()` làm sinh 2 lần gửi huỷ ngay (một từ `interrupt`, một từ `abandon` của cursor `select pg_sleep(25), 'm'` sau 50 ms), nên `wait_for(cancel_attempts() >= 2)` đúng ngay lập tức; test gọi `cancel(id2)` trước khi thread `t2` kịp đăng ký request (id lạ thì bị bỏ qua), lệnh không bị huỷ và trả `sqlError` sau 10 giây. Đề nghị đợi theo điều kiện chắc chắn lệnh kế đã vào vòng phục hồi, ví dụ `cancel_attempts() >= 3` (sau lần gửi lại đầu của `ensure_idle`, khoảng 1 giây).
- Các test (a), (b), (c), (e), (f), (g) pass (6/7).
