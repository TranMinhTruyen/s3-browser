# rust-tester — SP-22/mongo_documents — PostgreSQL huỷ lệnh ghi (viết trước) — vòng 1 — 2026-12-25
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/126-code-reviewer.md (mục "Vấn đề có sẵn")
- Tiếp tục từ: không có

## Cần xử lý

### Lỗi cho rust-native (đã tái hiện bằng server giả, `rust/src/drivers/postgres/actor.rs`)

| Mã | Mức | Chỗ | Mong đợi | Thực tế |
|---|---|---|---|---|
| RT-01 | cao | `commit_planned`, `or_cancel(tx.commit())` (dòng 567) | Huỷ khi `COMMIT` đã gửi: chờ server tối đa `CANCEL_TIMEOUT`; thành công thì `ok`, lỗi thì `cancelled` | Trả `cancelled` ngay, server vẫn có thể commit |
| RT-02 | cao | `execute`, câu không có cột: `or_cancel(execute_raw)` (dòng 719). Gồm DML autocommit, DML trong transaction, `commit` người dùng gõ, câu ghi trong script | Như RT-01 | Trả `cancelled` ngay |
| RT-03 | cao | Câu ghi trả dòng (`returning`, CTE ghi, `explain analyze` DML, đường simple query): `or_cancel(query_raw / simple_query_raw)` (dòng 751, 757), kiểm huỷ trong `Held::next_page` (dòng 335), `drop_if_cancelled` (dòng 643) | Như RT-01. Huỷ khi trang đã đầy vẫn phải chờ kết quả cuối của câu | Trả `cancelled` ngay, hoặc (đã có dòng) chờ server báo xong rồi vẫn trả `cancelled` |
| RT-04 | trung bình | Câu ghi trả dòng, server ngừng gửi sau dòng đầu rồi huỷ: `abandon` của câu không `cancel_safe` | `cancelled` sau `CANCEL_TIMEOUT` (5 s) | Chờ `DRAIN_TIMEOUT` (30 s) |

Lưu ý khi sửa:
- Đường đọc giữ huỷ ngay, kể cả `select` trong transaction. `cancel_safe` là `false` trong transaction nên không dùng cờ này để phân biệt đọc/ghi; phân loại theo câu (`is_cancel_safe(text)`).
- `prepare` (cả của câu ghi) và các thay đổi trước `COMMIT` trong `commit_planned` vẫn huỷ ngay: chưa ghi gì.
- Đã huỷ từ đầu: không gửi gì. Sau lệnh đã huỷ, script không gửi câu kế tiếp.
- Đường ghi `create_foreign_key` đã đúng. `schema.rs` chỉ đọc. Không thấy đường ghi nào khác trong actor PostgreSQL.

### Cần hỏi người dùng
1. `select` gọi hàm có ghi (vd `select nextval(...)` hay hàm người dùng) không nhận ra được theo câu chữ, nên huỷ vẫn trả ngay và server có thể đã ghi. Lựa chọn:
   - (Recommended) Giữ huỷ ngay cho mọi câu đọc, chấp nhận giới hạn này.
   - Mọi câu SQL người dùng đều chờ server trả lời sau khi huỷ (tối đa `CANCEL_TIMEOUT`).
2. Script autocommit bị huỷ khi một số câu đã ghi xong: phản hồi nên là gì? Test `script_...` cố ý không assert mã. Lựa chọn:
   - (Recommended) Giữ hình dạng hiện tại: `cancelled` ở cấp request (không đổi JSON).
   - `ok`, kèm kết quả các câu đã chạy, câu chưa chạy mang lỗi `cancelled`.

## Kết quả

### Test viết trước
File `rust/tests/unit/drivers/postgres/actor.rs` (server giả, đã hỗ trợ thêm extended protocol; đã nối sẵn bằng `#[path]`, không sửa code production).

| Test | Mã | Trên code hiện tại |
|---|---|---|
| `commit_cancelled_while_committing_but_done_by_the_server_is_ok` | RT-01 | FAIL mới |
| `commit_cancelled_while_committing_is_cancelled_only_after_the_server_replies` | RT-01 | FAIL mới |
| `commit_gives_up_after_cancel_timeout_without_a_reply` | RT-01 | FAIL mới |
| `commit_rejected_by_the_server_without_cancel_is_sql_error` | giữ cũ | PASS |
| `commit_cancelled_during_a_change_rolls_back_and_never_commits` | giữ cũ | PASS |
| `write_cancelled_in_flight_but_done_by_the_server_is_ok` | RT-02 | FAIL mới |
| `write_cancelled_in_flight_is_cancelled_only_after_the_server_replies` | RT-02 | FAIL mới |
| `write_gives_up_after_cancel_timeout_without_a_reply` | RT-02 | FAIL mới |
| `write_inside_a_transaction_cancelled_in_flight_but_done_by_the_server_is_ok` | RT-02 | FAIL mới |
| `typed_commit_cancelled_in_flight_but_done_by_the_server_is_ok` | RT-02 | FAIL mới |
| `script_cancelled_in_a_write_waits_for_it_and_sends_no_further_statement` | RT-02 | FAIL mới |
| `write_rejected_by_the_server_without_cancel_is_a_statement_error` | giữ cũ | PASS |
| `write_already_cancelled_sends_nothing` | giữ cũ | PASS |
| `write_cancelled_during_prepare_is_cancelled_at_once_and_never_runs` | giữ cũ | PASS |
| `returning_cancelled_before_the_first_row_but_done_by_the_server_is_ok` | RT-03 | FAIL mới |
| `returning_cancelled_in_flight_is_cancelled_only_after_the_server_replies` | RT-03 | FAIL mới |
| `returning_cancelled_after_the_first_row_but_done_by_the_server_is_ok` | RT-03 | FAIL mới |
| `returning_more_than_a_page_cancelled_but_done_by_the_server_is_ok` | RT-03 | FAIL mới |
| `returning_more_than_a_page_cancelled_and_failed_by_the_server_is_cancelled` | RT-03 | FAIL mới |
| `writable_cte_cancelled_in_flight_but_done_by_the_server_is_ok` | RT-03 | FAIL mới |
| `explain_analyze_of_a_write_cancelled_in_flight_but_done_by_the_server_is_ok` | RT-03 | FAIL mới |
| `returning_read_as_text_cancelled_in_flight_but_done_by_the_server_is_ok` | RT-03 | FAIL mới |
| `returning_gives_up_after_cancel_timeout_when_the_rows_stop_coming` | RT-04 | FAIL mới |
| `select_cancelled_in_flight_is_cancelled_at_once` | giữ cũ | PASS |
| `select_inside_a_transaction_cancelled_in_flight_is_cancelled_at_once` | giữ cũ | PASS |
| `select_cancelled_mid_stream_does_not_wait_for_the_end` | giữ cũ | PASS |

### Đã chạy
- Vòng lặp chế độ viết trước nên gọi cargo hẹp, không chạy `verify`: `cargo test -p s3b_db --lib postgres::actor` cho 29 PASS, 18 FAIL (đúng 18 test "FAIL mới" trên); 5 lần chạy sau khi thêm test RT-04 cho cùng kết quả.
- `cargo test -p s3b_db --test postgres_cancel_lost` với `S3B_REQUIRE_DB=1` (server thật): 8 PASS, không thấy skip. File này không sửa; `a_commit_blocked_by_a_row_lock_...` phải vẫn PASS sau khi sửa.
- `cargo clippy -p s3b_db --lib --tests -- -D warnings`: sạch. `rustfmt --check` file test: sạch.
- `s3b-check recheck`: đã chạy.
- Không bật hay dừng container nào.

### Không test được
- Huỷ đúng giữa lúc `UPDATE` cuối xong và lúc gửi `COMMIT`: không điều khiển được xác định. Kỳ vọng vẫn là `cancelled` và không commit.
- Sau khi quá `CANCEL_TIMEOUT`, kết quả trên server thật là không xác định (câu có thể còn chạy), giống `create_foreign_key`; test chỉ chốt mã `cancelled` và connection còn dùng được.
- Coverage: không đo ở chế độ viết trước.
