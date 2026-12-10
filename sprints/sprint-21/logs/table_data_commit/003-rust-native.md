# rust-native — SP-21/table_data_commit — N14 (sửa N14-L1) — vòng 2 — 2026-12-09
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-21/logs/table_data_commit/002-rust-tester.md
## Cần xử lý
không có
## Kết quả
- Nguyên nhân gốc N14-L1: `dispatch::close` gọi `remove_conn(id, true)` => `sqlite3_interrupt` cả khi connection rỗi. SQLite chỉ xoá cờ `isInterrupted` khi một câu mới bắt đầu lúc không còn câu nào chạy; cờ treo làm checkpoint lúc `sqlite3_close` trả INTERRUPT nên `-wal` không bị dọn (chỉ lộ khi đã có lệnh ghi, vì SELECT thì không có `-wal`). Không phải rò handle/statement (statement còn lại lúc đóng chỉ là cache của sqlx, sqlx tự finalize).
- Sửa: `Session::close` (`rust/src/drivers/sqlite/actor.rs`) chạy `SELECT 1` (bỏ qua lỗi) trước `conn.close()` để xoá cờ treo. Không đổi hợp đồng `remove_conn(.., true)` (test `tests/unit/context.rs` khẳng định nó interrupt cả khi rỗi) nên không sửa `context.rs`.
- Không chạm file ngoài danh sách. Đã gỡ mọi probe tạm (tests/zz_probe*.rs).
- Kiểm: `cargo test --test sqlite_wal --test sqlite_cursor`: 9/9 và 46/46 pass; `s3b-check verify --only rust`: fmt/clippy/build/test PASS (ĐẠT). graphify update: đã chạy.
## Tiến độ
- Bisect bằng probe: remove_conn interrupt lúc rỗi là gốc; sửa actor.rs; verify ĐẠT.
<!-- end -->
