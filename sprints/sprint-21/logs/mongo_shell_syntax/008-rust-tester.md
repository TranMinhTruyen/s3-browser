# rust-tester — SP-21/mongo_shell_syntax — N8 B1-B6, RG-N8-01..02, RG-N20-01..02 — vòng 1 — 2026-12-14
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-21/logs/mongo_shell_syntax/007-rust-native.md
## Cần xử lý
không có lỗi cho rust-native. Ghi chú: 2 test timing (mssql `abandoning_a_big_cursor_makes_the_next_command_fast` 1,19s, mysql `cancel_while_peeking_the_next_row_is_cancelled_not_deferred::mariadb` 2,09s) fail lần chạy đầy đủ khi máy tải, pass khi chạy lại riêng; không liên quan N8.
## Kết quả
Kết quả cargo test --no-fail-fast (S3B_REQUIRE_DB=1, JOBS=2): 2030 pass, 2 fail (flaky nêu trên, pass khi chạy lại), 6 ignored, 0 SKIP. fmt và clippy --all-targets -D warnings sạch.
- B1: unit `b1_update_needs_operators...`, Docker `b1_update_without_operators...` PASS. B2: `b2_missing_open_paren...`, `b2_every_char_boundary_truncation...` (>1000 biến thể), Docker `b2_missing_paren...` PASS. B3: `b3_unknown_update_options...` + sửa `insert_update_delete_drop` (bỏ `junk`, thứ tự khoá hint trước arrayFilters theo thứ tự gõ) PASS. B4: `b4_each_extended_json_key...` (17 dạng), `b4_full_canonical_document...`, `b4_plain_numbers_inside_tags...` PASS. B5: `b5_number_long_rejects...` PASS. B6: `b6_get_collection...` PASS. RG-N8-01, RG-N8-02, RG-N20-01, RG-N20-02: test cũ pass nguyên trạng.
File: rust/tests/unit/drivers/mongodb/shell.rs, rust/tests/mongo_shell.rs.
## Tiến độ
- Đã viết test B1-B6 trong unit shell.rs (bỏ `junk`, đổi thứ tự khoá), 2 test Docker B1/B2 trong mongo_shell.rs; `cargo test --lib mongodb::shell`: 36 pass. Đang chạy toàn bộ cargo test.
<!-- end -->
