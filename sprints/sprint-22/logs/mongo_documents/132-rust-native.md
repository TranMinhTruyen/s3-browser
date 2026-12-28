# rust-native — SP-22/mongo_documents — Huỷ SQL, task N6 — vòng 1 — 2026-12-25
- Trạng thái: XONG phần code; `cargo test` còn 4 case FAIL do test giữ kỳ vọng cũ hoặc chỉ đúng với một server (mục "Test cần tester xem")
- Log đã đọc: `131-rust-tester.md`, `129-rust-native.md`, `plan/sql_cancel.md`

## Thiết kế
- N6 `drive` (cả hai): nhận `&CancelWait`, chờ qua `wait.run`; MySQL chính sách app chờ thêm `CANCEL_GRACE`, quá hạn `mark_broken`; SQL Server `None` → `stale` + `cancelled`.
- N6 `execute` (cả hai): `(.., &CancelWait, ..)` trả `Vec<StatementResult>`; câu chưa gửi → `notRun`, câu đã gửi → `cancelled_statement`; một iterator câu để `push_not_run` phần còn lại. `Held` thêm `user`, `reads`, `settle` theo N5 bước 10.
- N6 `wrote`: MySQL `committed_write`; SQL Server `WriteLog` theo batch trong `execute`, trả `wrote_before_last`/`wrote` để `Driver::execute` chọn sau `settle_cancelled`.
- N6 SQL Server đếm dòng: đã huỷ thì không gửi `@@ROWCOUNT` (gửi rồi bỏ ngay sẽ đóng connection, rollback transaction của câu vừa báo xong); `row_count` không còn trả lỗi. Trước `COMMIT` đã huỷ thì không gửi, bỏ connection.
- Đổi khi viết: `settle` SQL Server rẽ theo `cancel_safe` (chỉ đọc và ngoài transaction) thay vì `reads`; cursor chỉ đọc trong transaction đọc bỏ theo hạn 5 s (SQL Server không có lệnh huỷ, `abandon` chờ được 30 s). Đã huỷ thì xoá cờ `lost` để nối lại im lặng.
  Vì sao: dùng lại `CancelWait::run`, `push_not_run`, `settle_cancelled`, `committed_write`, `WriteLog`, `words`; hàm mới `settle` (2), `record`, `in_tx_after`, `Executed::stopped`.

## Kết quả
- File: `rust/src/drivers/{mysql,sqlserver}/{actor,schema}.rs`. Không thêm crate.
- `s3b-check verify --only rust --base origin/SP-22/release`: FFI PASS, fmt PASS, clippy PASS, build DLL PASS, cargo test FAIL (fail-fast dừng ở `mssql_tls`). Chạy lại cả bộ bằng `cargo test --workspace --no-fail-fast` (`S3B_REQUIRE_DB=1`, để thấy hết case fail): 2290 pass, 4 fail, 6 ignored.
- Sau lần chạy đó chỉ ngắt dòng một doc comment trong `mysql/actor.rs` (không chạy lại).
- `recheck` đã chạy. Đã dừng container `s3b-test-mssql` (do tôi bật).

## Test cần tester xem
- `mssql_tls.rs::cancel_over_tls_is_fast_and_the_new_connection_is_still_encrypted`: còn chờ lỗi cấp request và `< 2 s`. Theo Q55: `ok`, câu `cancelled`, khoảng 5 s.
- `mysql_tls.rs::cancel_over_tls_returns_cancelled_and_the_connection_keeps_working` (mysql, mariadb): còn chờ lỗi cấp request. MariaDB: câu `cancelled`. MySQL: `KILL QUERY` làm `sleep()` trả 1 không lỗi, câu thành công.
- `mysql.rs::a_write_that_finishes_after_cancel_is_reported_as_done::mariadb`: MariaDB huỷ `insert ... values (sleep(20) ...)` thì trả `ERROR 1317`, không ghi dòng nào (đã thử bằng client `mariadb`: `rows=0`). Trả `cancelled`, `wrote:false` là đúng; kỳ vọng chỉ đúng với MySQL.

## Dòng chưa có test
- Khoá ngoại (MySQL, SQL Server) dùng hạn câu người dùng; `fetch` huỷ mà trang về sau; batch SQL Server giữ kết quả trước khi batch sau bị huỷ (như "Chưa phủ" log 131).
- SQL Server: huỷ ngay trước `COMMIT` thì không gửi; đã huỷ thì bỏ đếm dòng; `settle` đọc bỏ cursor của câu ghi hoặc trong transaction (xong, lỗi, quá hạn).

## Báo cho planner
- Danh sách "test cũ được phép sửa" của plan thiếu `mysql_tls.rs`, `mssql_tls.rs`.
- SQL Server `WriteLog` (theo bước 6): batch nhiều câu, không phải batch cuối, câu cuối là DML 0 dòng (`update a ..; update b .. where 1=0`) cho `wrote:false` dù câu trước đã ghi.
- SQL Server: câu chỉ đọc trong transaction của người dùng, đọc bỏ quá 5 s sau huỷ thì đóng connection (mất transaction, không notice) mà câu vẫn báo thành công, `truncated`.
