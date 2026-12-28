# rust-tester — SP-22/mongo_documents — R16, N7 b7, b8 (viết trước) — vòng 1 — 2026-12-25
- Trạng thái: XONG
- Phản hồi log: `139-rust-tester.md`
- Tiếp tục từ: không có

## Cần xử lý
1. **Lỗi cho rust-native** (test đỏ, làm theo plan N7 b7, b8):
   - b7: `rust/src/drivers/mongodb/{actor,command}.rs`. Hiện `delete`/`update` không khớp báo `wrote` true; `writeErrors`/`writeConcernError` có `n > 0` báo `wrote` false; `aggregate` `$out`/`$merge` báo `wrote` false.
   - b8: `rust/src/drivers/sqlite/{split,raw}.rs`. Hiện `next_statement` cắt ở 500 byte và cắt trong thân trigger.
2. **Cho orchestrator**: `plan/sql_cancel.md` §Test còn **N6 b8** (unit `sqlserver/actor.rs`) và **N7 b9** (`sqlite_cursor.rs`, `sqlite_close.rs`), không nằm trong lần giao này nên **chưa viết**. Cần giao `rust-tester` trước khi `rust-native` làm hai bước đó.
3. **Cần hỏi người dùng** (không chặn b7, không có test assert): MongoDB `aggregate` có `$merge` lỗi giữa chừng có thể đã ghi một phần (không atomic); theo b7 hiện tại câu lỗi thì không tính `wrote`. `wrote` của `aggregate` ghi bị server trả lỗi nên là gì?
   - `true` (Recommended): làm mới thừa thì vô hại, bỏ sót thì màn hình giữ dữ liệu cũ.
   - `false`: giữ theo plan, chỉ câu chạy xong mới tính.

## Kết quả
### Test viết trước
Test không gọi tên mới nào, biên dịch được trên code hiện tại và đỏ bằng assert.

| File / test | Task, bước | PASS cũ / FAIL mới |
|---|---|---|
| unit `sqlite/split.rs` `next_statement_returns_a_long_statement_without_semicolon_whole` (é, あ, emoji; chuỗi/comment không đóng) | N7 b8 | FAIL |
| `..._keeps_a_trigger_whole_up_to_end` (`TEMP`, `TEMPORARY`, chữ thường, comment đầu) | N7 b8 | FAIL |
| `..._is_not_fooled_by_end_inside_a_trigger_body` (`CASE..END`, chuỗi, identifier, comment) | N7 b8 | FAIL |
| `..._takes_the_rest_of_an_unfinished_trigger` | N7 b8 | FAIL |
| `..._splits_consecutive_triggers` | N7 b8 | FAIL |
| `..._still_cuts_other_statements_at_the_first_semicolon` (`BEGIN;`, `END;`, `;`, rỗng, byte NUL) | N7 b8 hồi quy | PASS |
| `first_statement_does_not_join_a_trigger_body` (vẫn ≤ 500 byte) | N7 b8 hồi quy | PASS |
| unit `sqlite/actor.rs` `a_cancelled_script_with_a_trigger_runs_nothing`: siết thành đúng 4 mục, đủ `sql` (plan đã chốt cách tách trigger) | N7 b8 | FAIL |
| `sqlite_exec.rs` `cancelled_script_lists_a_trigger_and_a_long_statement_once_each` | N7 b8 | FAIL (6 mục, cần 3) |
| unit `mongodb/command.rs` `aggregate_ending_in_out_or_merge_writes` | N7 b7 | FAIL |
| `aggregate_without_a_final_write_stage_does_not_write` | N7 b7 hồi quy | PASS |
| `mongo.rs` `wrote_is_true_when_an_insert_fails_after_writing_some_documents` (cả `ordered: false`) | N7 b7 | FAIL |
| `wrote_is_true_when_an_update_fails_after_writing_some_documents` | N7 b7 | FAIL |
| `wrote_is_false_for_a_write_that_matched_nothing` (`delete`, `update`) | N7 b7 | FAIL |
| `wrote_is_true_for_aggregate_that_ends_in_out_or_merge` | N7 b7 | FAIL |
| `wrote_follows_n_when_the_write_concern_fails` (replica set, `w: 5`) | N7 b7 | FAIL |
| `wrote_stays_false_when_an_insert_fails_on_the_first_document` | N7 b7 hồi quy | PASS |

RT-139-01 (`a_cancelled_script_keeps_long_statements_whole`) vẫn đỏ, không viết trùng.

Đã xoá `sqlite_cursor.rs` `cancel_racing_execute_is_cancelled_not_statement_error` theo plan; giữ `cancel_racing_execute_never_leaves_interrupted_cursor`.

### Chữ ký rust-native cần cung cấp
- `split::next_statement(rest: &[u8]) -> &[u8]`: giữ chữ ký.
- `split::first_statement(rest: &[u8]) -> &[u8]`: giữ chữ ký và hành vi.
- `raw::is_complete`: mới theo plan, test chỉ kiểm qua `next_statement` (gợi ý `pub fn is_complete(sql: &[u8]) -> bool`).
- `Command::writes(&self) -> bool`: giữ chữ ký.
- MongoDB `written(&Document)`: giữ chữ ký; `statement` nhận thêm `wrote: &mut bool` (nội bộ, test không gọi).

### Lệnh đã chạy (chỉ lệnh hẹp, `S3B_REQUIRE_DB=1`, skip 0)
| Lệnh | Kết quả |
|---|---|
| `--lib sqlite::split sqlite::actor mongodb::command mongodb::actor` | 120 PASS, 8 FAIL |
| `--test sqlite_exec` | 46 PASS, 1 FAIL |
| `--test sqlite_cursor` | 45 PASS |
| `--test mongo` (có `rg_n7_01_...` PASS) | 63 PASS, 5 FAIL |
| `clippy --all-targets -D warnings`, `fmt --check` | sạch |

- `s3b-check recheck`: đã chạy. Không chạy `verify` (viết trước).
- Ngoài `s3b-check`: một lần `mongosh` trong container test để xác nhận server trả `writeConcernError` khi `w: 5`; database thử đã xoá. Không khởi động hay dừng container nào.
- Chỉ sửa code test trong `rust/tests/`.
