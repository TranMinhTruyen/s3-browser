# rust-native — SP-22/mongo_documents — Huỷ SQL, task N5 — vòng 1 — 2026-12-25
- Trạng thái: XONG (còn: PERF-N5-01 vượt ngưỡng 3%; test chờ rust-tester, xem cuối log)
- Log đã đọc: `128-rust-tester.md`, `plan/sql_cancel.md`

## Thiết kế
- N5 `drivers/cancel_wait.rs` (mới): `CancelWait{cancel,user,deadline}` (`run`, `must_stop`), `cancelled/not_run/failed_statement`, `push_not_run`, `cancel_last`, `WriteLog`, `is_write`, `committed_write(open_before, statements)`, `settle_cancelled`.
  Vì sao: dùng lại `statement_error`, `track_tx`, `is_cancel_safe`, `has_write_keyword`. `wrote` tính một lần từ danh sách kết quả cuối cùng (sau `settle`) thay vì ghi dần trong `execute`: câu giữ cursor hỏng lúc đọc bỏ không bị tính nhầm. `WriteLog` không có field `in_tx` (không ai đọc).
- N5 `common.rs`, `actor.rs`, `protocol`: `Cursor` thêm `is_user`, `settle`; `next_page` nhận `&CancelWait`; `hold` tách nhánh trang dở bị huỷ ra hàm riêng; `Driver::execute` trả `ExecuteResult`.
- N5 `postgres/actor.rs`: `execute(.., &CancelWait, ..)` trả `Vec<StatementResult>` (không còn `Err` cấp request); `run_statement` cho câu gửi server; câu ghi còn dòng (cả câu không cuối) đi qua `settle` để huỷ tới lúc đọc bỏ không bị báo nhầm là xong.
  `next_item` giữ chữ ký (test cũ); nhánh bị huỷ của lệnh người dùng chạy gọi `late_item` ngay tại `read_row` (đổi từ lớp bọc `wait_item` để không thêm future trên đường đọc từng dòng).
- N5 5 driver còn lại: sửa cơ học (`wrote: false`, `is_user` false, `wait.signal()`).
- (lượt 2) `PgActor::ready`: huỷ trong lúc chờ → `cancelled` cấp request (`execute` chưa bắt đầu). `ensure_idle` không đổi.

## Lượt 2 (tiếp tục)
- fmt, clippy, build DLL, FFI: PASS (`verify --only rust`). `cargo check --all-targets` sạch.
- PostgreSQL thật: `postgres_cancel_lost` 8/8, `postgres_cancel_race` 11/11, `postgres_commit` 18/18, `postgres_schema` 11/11, `dispatch_open` 36/36.
- Unit `--lib`: 1103/1104.
- `docs/conventions/rust.md` dòng 18, 37: đã sửa.
- `#[path]` cuối `cancel_wait.rs`: guard chặn agent code thêm → rust-tester thêm; 32 test chưa chạy.
- Toàn bộ `cargo test --no-fail-fast` với DB thật: lỗi còn lại = SQL Server chưa chạy (`s3b-test-mssql` exited 137), `sqlite_golden` (thiếu `wrote`), 2 test `postgres.rs`, 1 `postgres_tls`, 1 unit fetch.
- PERF-N5-01: A/B với bản HEAD (16 lượt xen kẽ) postgres chậm +4,3% → bỏ lớp future `wait_item`, chỉ gọi `late_item` ở nhánh bị huỷ; đang đo lại.
- PERF-N5-01: **vượt ngưỡng**. Lệnh của plan, 3 lượt: sqlite 138/109/123 ms (giữa 123, nền 117, +5%); postgres 229/208/225 ms (giữa 225, nền 216, +4%). A/B với exe dựng từ HEAD (scratchpad, xen kẽ): postgres chậm +3% đến +8% (chủ yếu cột convert, code đổi chuỗi không sửa); sqlite bản mới lại nhanh hơn 11% dù vòng đọc không đổi → nhiễu giữa hai bản build khoảng 10%, chưa tách được nguyên nhân. Bỏ `wait_item` không làm hết chênh.
- Sau sửa cuối: fmt, clippy, build DLL, FFI, i18n PASS (`verify --only rust --skip-tests`); `recheck` đã chạy.
- DB thật sau sửa cuối: postgres 61/2, cancel_lost 8/8, cancel_race 11/11, commit 18/18, schema 11/11, tls 11/1, dispatch_open 36/36, create_foreign_key 15/15, mssql* 133/133 (1 ignored), unit lib 1103/1. SQL Server: bật bằng `s3b-check env up --profile mssql`, chạy xong dừng bằng `docker stop s3b-test-mssql` (`env down` dừng cả compose).

## Test cần tester xem
1. Thêm 3 dòng `#[cfg(test)]`, `#[path = "../../tests/unit/drivers/cancel_wait.rs"]`, `mod tests;` cuối `drivers/cancel_wait.rs`; chạy 32 test (chưa chạy lần nào, có thể lỗi kiểu ở file test).
2. Unit `drivers/postgres/actor.rs::cancelled_fetch_of_an_execute_cursor_returns_the_page_that_arrived`: server giả không kết thúc câu đã huỷ → `unsure` → fetch thứ hai chờ probe quá 10 s của `within`. Đề xuất (chưa chạy): thêm `server.reply(Reply::Done);` sau `server.reply(Reply::Row("3"));`.
3. Trái hợp đồng (execute đã bắt đầu trả `ok`), còn đợi `cancelled` cấp request: `postgres.rs` `cancel_while_peeking_the_next_row_is_cancelled_not_deferred`, `cancel_on_a_localhost_connection_leaves_the_next_command_fast` (`cancel_cycle`); `postgres_tls.rs` `cancel_over_tls_returns_cancelled_and_the_connection_keeps_working`.
4. `sqlite_golden`: golden `01_multi_statements.json` thiếu `"wrote": false` (diff chỉ có field này).
