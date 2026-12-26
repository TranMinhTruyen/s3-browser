# rust-tester — SP-22/mongo_documents — Huỷ SQL, N6 bước 6, 7 (viết trước) — vòng 1 — 2026-12-25
- Trạng thái: XONG
- Phản hồi log: `133-rust-tester.md`
- Tiếp tục từ: không có

## Cần xử lý
### Lỗi cho rust-native
Code nằm ở `rust/src/drivers/sqlserver/actor.rs`.
- R16-N6-b6, `record` (dòng 792): batch `UPDATE a ...; UPDATE b ... WHERE 1 = 0` cho `wrote` false. Mong đợi true (truyền `rows_affected = None` cho `WriteLog::record`).
- Q56, `finish_execute` (429), `next_page` (306), `settle` (312): người dùng huỷ làm bỏ connection của phiên đã dùng thì lệnh kế vẫn chạy im lặng (`INSERT` chạy ngoài transaction, `USE tempdb` rơi về `master`). Mong đợi báo reset một lần. `settle` hiện còn đặt `lost = false`.
- Q56, `release_if_stale` (110): `lost` không được xoá khi `stale` tắt.
- Q56, `changes_session_state` (815): `UPDATE t SET a = 1` bị coi là đổi trạng thái phiên.
- Q56, `ensure_connected` (129): thông báo phải là `connection was reset (session state lost: transaction, database, #temp, SET); run again` (test so nguyên chuỗi).

### Cần hỏi người dùng
- không có

### Báo cho planner
Hai điểm dưới không có assert.
- Quy tắc `changes_session_state` của plan tách theo `;`, mà T-SQL không bắt buộc `;`. `UPDATE STATISTICS t` xuống dòng rồi `SET ...` (không `;`) sẽ bị coi là không đổi trạng thái, nên có thể thiếu notice.
- Đọc code (chưa tái hiện): cursor của app (`tableRows`) có trang về đúng lúc bị huỷ thì `abandon` có thể đặt `lost`, nên app huỷ cũng có thể sinh notice.

### Không test được
- Cuộc đua ở gạch đầu dòng thứ hai trên: không dựng được tất định.

## Kết quả
- Chế độ: Sprint viết trước (N6 bước 6, 7; RG-N6-02).
- Chữ ký mới cần rust-native cung cấp: không có (test dùng `Session`, `Held`, `record`, `changes_session_state` sẵn có).
- Không sửa code production.
- Test cũ chỉ sửa 3 test plan cho phép trong `mssql.rs`; `mssql_tls.rs`, `mssql_commit.rs` không cần sửa cho Q56 (đọc code).

### Kiểm
| Lệnh (trong `rust/`) | Kết quả |
|---|---|
| `cargo test -q --lib sqlserver::actor` | 30 pass, 7 fail (đỏ cố ý) |
| `S3B_REQUIRE_DB=1 cargo test -q --test mssql` | 89 pass, 5 fail (đỏ cố ý), 1 ignored, 0 skip |
| `cargo fmt --check`, `cargo clippy --all-targets` | sạch |
| `s3b-check recheck` | đã chạy |

Không chạy `verify` (chế độ viết trước). `mssql_commit`, `mssql_tls` không chạy lại ở lượt này.

### Test đỏ cố ý
| Test | Mã | Nơi |
|---|---|---|
| `a_batch_counts_as_a_write_even_when_its_last_statement_changed_no_row` | b6 | unit |
| `a_write_in_a_batch_whose_last_statement_changes_no_row_still_counts` | b6 | mssql.rs |
| `a_user_cancel_that_dropped_a_used_session_leaves_a_reset_notice` | Q56 | unit |
| `releasing_a_live_connection_clears_the_lost_mark` | Q56 | unit |
| `a_cancelled_fetch_of_a_user_cursor_marks_the_session_lost` | Q56 | unit |
| `a_fetch_of_a_user_cursor_abandoned_after_the_deadline_marks_the_session_lost` | Q56 | unit |
| `settling_a_cancelled_cursor_marks_the_session_lost` | Q56 | unit |
| `the_set_of_an_update_does_not_change_session_state` | Q56 | unit |
| `a_cancel_that_loses_a_transaction_reports_the_reset_once` | Q56 (a) | mssql.rs |
| `a_cancelled_fetch_that_drops_the_connection_reports_the_reset` | Q56 (b) | mssql.rs |
| `cancel_waitfor_returns_cancelled_fast_and_reconnects_with_a_fresh_session` | test cũ được phép sửa | mssql.rs |
| `cancelling_a_fetch_of_a_read_in_a_transaction_past_the_deadline_keeps_the_page` | test cũ được phép sửa | mssql.rs |

### Test xanh ngay (chặn hồi quy)
| Test | Mã |
|---|---|
| `rg_n6_02_cancel_table_rows_in_a_used_database_reconnects_silently` | RG-N6-02: PASS |
| `a_cancel_that_keeps_the_connection_produces_no_notice` | Q56 (c) |
| `a_cancel_after_an_update_set_produces_no_notice` | Q56 (d); sau khi sửa chỉ còn xanh nếu loại được `SET` của `UPDATE` |
| `an_app_cancel_after_a_user_cancel_that_kept_the_connection_stays_silent` | dấu `lost` sót lại |
| `a_user_cancel_of_a_clean_session_reconnects_silently` | đổi tên từ `a_user_cancel_does_not_produce_the_reset_notice`, giữ assert |

Unit xanh ngay (biên): `a_drop_without_a_user_cancel_or_of_a_clean_session_is_silent`, `a_user_cancel_that_kept_the_connection_leaves_no_mark`, `an_app_cursor_or_an_uncancelled_fetch_does_not_mark_the_session_lost`, `settling_a_truncated_result_without_cancel_does_not_mark_the_session_lost`, `a_set_outside_an_update_still_changes_session_state`.

### File đã sửa
- `rust/tests/mssql.rs`
- `rust/tests/unit/drivers/sqlserver/actor.rs`
