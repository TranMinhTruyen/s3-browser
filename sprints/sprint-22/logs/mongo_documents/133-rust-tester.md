# rust-tester — SP-22/mongo_documents — Huỷ SQL, task N6 (bổ sung) — vòng 1 — 2026-12-25
- Trạng thái: XONG
- Phản hồi log: `132-rust-native.md`
- Tiếp tục từ: không có

## Cần xử lý

### Lỗi cho rust-native
không có

### Cần hỏi người dùng
1. SQL Server: huỷ `fetch` của một câu chỉ đọc đang nằm trong transaction của người dùng, đọc bỏ không kịp 5 giây thì trang vẫn được giao (`ok`) nhưng connection bị đóng và transaction mất. Theo đọc code (`rust/src/drivers/sqlserver/actor.rs:180`, `:336`), hạn của `wait` chỉ bật `stale`, không bật `lost`, nên lần nối lại không báo gì. Nên xử lý thế nào?
   - Báo một lần "mất trạng thái phiên" ở lệnh kế tiếp (Recommended)
   - Giữ im lặng như hiện tại, vì người dùng đã bấm huỷ (Q23=A)

   Test `cancelling_a_fetch_of_a_read_in_a_transaction_past_the_deadline_keeps_the_page` chỉ assert trang và thời gian, không assert số phận transaction.

### Báo cho planner
Các mục ở log 132 vẫn còn (danh sách "test cũ được phép sửa" thiếu `mysql_tls.rs`, `mssql_tls.rs`; `wrote` của batch nhiều câu; transaction mất ở mục trên). Không có mục mới.

### Không test được
- SQL Server "huỷ ngay trước `COMMIT` thì không gửi" (`sqlserver/actor.rs`, `commit_planned`): chỉ tới được khi huỷ rơi đúng giữa trả lời câu trước và lần kiểm `is_cancelled`; không có điểm chèn từ ngoài.
- MySQL `fetch` bị huỷ mà trang về trong hạn: `KILL QUERY` đua với dòng đang gửi nên kết quả không xác định. Phần này chỉ test ở SQL Server.
- `settle` gặp lỗi server trong lúc đọc bỏ: chưa có test.
- "Đã huỷ thì bỏ đếm dòng": không thêm test, unit test `a_cancel_while_counting_rows_keeps_the_finished_statement` đã phủ (với `client` là `None`).
- Coverage: máy không có `cargo llvm-cov`.

## Kết quả

### Kiểm
- `s3b-check verify --only rust --require-db --base origin/SP-22/release`: fmt, clippy, FFI, build DLL, cargo test PASS. 55 binary, 2310 pass, 0 fail, 6 ignored, 0 skip.
- Cảnh báo "Test cũ không bị sửa" và "File Rust đổi có test" (`bench_alloc.rs`, `lib.rs`): không do lượt này ngoài 4 case dưới.
- `tests/mssql.rs` chạy thêm 3 lần liền: 87 pass, 1 ignored mỗi lần.
- `recheck` đã chạy.
- Đã bật `s3b-test-mssql` bằng `s3b-check env up --profile mssql`, đã dừng bằng `docker stop s3b-test-mssql` (không dùng `env down` để khỏi đụng container do người khác bật).

### 4 case fail của log 132 (đổi kỳ vọng)
| Case | Kỳ vọng mới | Lý do hợp đồng cho phép |
|---|---|---|
| `mssql_tls.rs` `cancel_over_tls_waits_the_deadline_and_the_new_connection_is_still_encrypted` (đổi tên từ `..._is_fast_...`) | `ok`, một câu `cancelled`, 4,5 đến 7 s; phần TLS giữ nguyên | `execute` đã bắt đầu thì trả `ok` kèm mã từng câu; Q55 SQL Server chờ đủ 5 s |
| `mysql_tls.rs` `cancel_over_tls_returns_cancelled_and_the_connection_keeps_working` (mysql, mariadb) | Đổi câu `sleep(30)` sang câu chờ khoá dòng; `ok`, câu `cancelled`, < 5 s | `execute` trả mã từng câu; "lỗi server sau khi huỷ = cancelled". `sleep()` bị `KILL` trên MySQL trả thành công nên không dùng được |
| `mysql.rs` `a_write_that_finishes_after_cancel_is_reported_as_done` (mariadb) | MariaDB: `["cancelled","notRun"]`, `wrote:false`, 0 dòng; MySQL giữ nguyên | MariaDB trả ERROR 1317 và không ghi gì |

Ý "câu ghi xong sau khi huỷ vẫn báo đã ghi" nay có thêm test không phụ thuộc server: `a_write_whose_reply_arrives_after_cancel_is_reported_as_done`.

### Test mới (đều PASS)
| Test | Nội dung |
|---|---|
| `mysql.rs` `a_write_whose_reply_arrives_after_cancel_is_reported_as_done` (x2) | trả lời bị giữ, huỷ, thả: `["","notRun"]`, `wrote:true` |
| `mysql.rs`, `mssql.rs` `a_foreign_key_whose_reply_arrives_after_cancel_is_created` | khoá ngoại được tạo, trả `ok` |
| `mysql.rs`, `mssql.rs` `a_foreign_key_never_answered_after_cancel_is_abandoned_in_five_seconds` | `cancelled` sau 5 s (không phải 10); MySQL bỏ connection, SQL Server nối lại |
| `mysql.rs`, `mssql.rs` `a_fetch_never_answered_after_cancel_is_abandoned_in_five_seconds` | `cancelled` sau 5 s |
| `mssql.rs` `a_fetch_whose_page_arrives_after_cancel_returns_it_and_drops_the_cursor` | giao trang, bỏ cursor |
| `mssql.rs` `cancelling_a_fetch_of_a_write_drains_the_cursor_so_the_write_is_kept` | đọc bỏ xong, câu ghi được giữ |
| `mssql.rs` `cancelling_a_fetch_of_a_write_that_cannot_be_drained_in_time_is_cancelled` | đọc bỏ quá hạn: `cancelled` |
| `mssql.rs` `cancelling_a_fetch_of_a_read_in_a_transaction_past_the_deadline_keeps_the_page` | đọc bỏ quá hạn: vẫn giao trang |
| `mssql.rs` `a_finished_result_set_in_the_same_batch_survives_cancel` | set đã xong trong cùng batch được giữ |

- Helper mới: `valve_proxy` trong `tests/common/mod.rs` (chặn byte server trả giữa chừng, cho `fetch`).
- Lần `verify` đầu, test đọc bỏ xong (bảng 20 000 dòng) fail với `cancelled` khi máy tải nặng ở build debug: phần đọc bỏ quá lớn so với hạn 5 s. Đã giảm còn 6 000 dòng, kỳ vọng giữ nguyên.

### File đã sửa
- `rust/tests/common/mod.rs`, `rust/tests/mysql.rs`, `rust/tests/mysql_tls.rs`, `rust/tests/mssql.rs`, `rust/tests/mssql_tls.rs`
- Không sửa code production.
