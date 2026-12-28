# rust-tester — SP-22/mongo_documents — R16, N6 b8, N7 b9 (viết trước) — vòng 1 — 2026-12-25
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/140-rust-tester.md
- Tiếp tục từ: không có

## Cần xử lý

### Lỗi cho rust-native
1. N6 b8, trung bình — `rust/src/drivers/sqlserver/actor.rs:850` (`assigns_column`).
   - `UPDATE t SET [First Name] = 'x'` (và `"First Name"`, `t.[First Name] +=`, tên nhiều phần) đang bị coi là `SET` của phiên; mong `changes_session_state` = false.
   - Tên không có dấu đóng (` [a = 1`, ` "a=1`, ` t.[a = 1`) đang trả true; plan bước 8 yêu cầu false.
2. N7 b9, cao (mất dữ liệu đã ghi) — `rust/src/drivers/sqlite/` (`actor.rs`, `mod.rs`, `raw.rs`).
   - Huỷ khi `fetch` cursor của `INSERT/UPDATE/DELETE ... RETURNING`: trả `cancelled` và rollback câu ghi (bảng còn 0 dòng với `INSERT`). Trong `BEGIN`, mong `COMMIT` được và còn cả hai lần ghi.
   - `close` kết nối khi đang `fetch`: câu ghi bị rollback (mở lại file còn 0 / 200000 dòng).

## Kết quả

### Test viết trước
| Test | Mã | Code hiện tại |
|---|---|---|
| `the_set_of_a_quoted_column_name_with_spaces_does_not_change_session_state` | N6 b8 | FAIL (đỏ) |
| `an_unclosed_quoted_column_name_is_not_an_assignment` | N6 b8 | FAIL (đỏ) |
| `a_session_set_next_to_quoted_column_names_still_changes_session_state` | N6 b8, hồi quy | PASS |
| `cancelled_fetch_of_insert_returning_with_room_for_every_row_keeps_all_rows` | N7 b9 | FAIL (đỏ) |
| `cancelled_fetch_of_insert_returning_returns_the_page_and_keeps_all_rows` | N7 b9 | FAIL (đỏ) |
| `cancelled_fetch_of_insert_returning_keeps_the_open_transaction` | N7 b9 | FAIL (đỏ) |
| `cancelled_fetch_of_any_returning_write_keeps_the_write` (UPDATE, DELETE, CTE + INSERT) | N7 b9 | FAIL (đỏ) |
| `close_while_fetching_insert_returning_keeps_all_rows` | N7 b9 | FAIL (đỏ) |
| `cancelled_fetch_of_a_read_that_mentions_delete_stops_quickly` | N7 b9, hồi quy | PASS |
| `connection_is_interruptible_again_after_a_write_cursor_is_released` | N7 b9, hồi quy | PASS |
| `close_with_idle_insert_returning_cursor_keeps_all_rows` | N7 b9, hồi quy | PASS |

### File test đã sửa
- `rust/tests/unit/drivers/sqlserver/actor.rs`
- `rust/tests/sqlite_cursor.rs`
- `rust/tests/sqlite_close.rs`
- Không sửa code production.

### Lệnh đã chạy (`rust/`, `S3B_REQUIRE_DB=1`, skip 0)
| Lệnh | Kết quả |
|---|---|
| `cargo test --test sqlite_cursor` | 47 pass, 4 fail (đúng 4 test đỏ, lỗi `cancelled`); lặp 6 lần như nhau |
| `cargo test --test sqlite_close` | 10 pass, 1 fail (test đỏ); lặp 6 lần như nhau |
| `cargo test --lib drivers::sqlserver::actor` | 40 pass, 2 fail (2 test đỏ) |
| `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings` | sạch |
| `s3b-check recheck` (gốc repo) | đã chạy |

- Kiểm kỳ vọng xanh: tạm thay huỷ bằng `fetch` thường trong `sqlite_cursor.rs` → 51 pass, rồi khôi phục. Phần này kiểm số dòng và dữ liệu, không kiểm đường huỷ.
- Không chạy `verify` (chế độ viết trước). Không khởi động hay dừng container.

### Ghi chú cho rust-native
- Test b9 chỉ đi qua `s3b_call`, `s3b_cancel`, `close`, không gọi tên mới nào trong plan bước 9.
- `close_while_fetching_insert_returning_keeps_all_rows` chờ 10 ms (`thread::sleep`) để `fetch` vào trước `close` vì không có tín hiệu "đang đọc"; máy quá chậm thì `fetch` có thể nhận `connNotFound`.
- RG-N7-02: các test cũ trong `sqlite_cursor.rs` vẫn pass.
