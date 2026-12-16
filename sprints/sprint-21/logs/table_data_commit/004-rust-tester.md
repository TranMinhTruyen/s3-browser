# rust-tester — SP-21/table_data_commit — N14-L1 hồi quy `Session::close` — vòng 2 — 2026-12-09
- Trạng thái: XONG (không có lỗi cho rust-native)
- Phản hồi log: sprints/sprint-21/logs/table_data_commit/003-rust-native.md
## Cần xử lý
- Không có.
## Kết quả
- Test mới `rust/tests/sqlite_close.rs` (9 test, pass): BEGIN...COMMIT, DDL, PRAGMA user_version, giao dịch mở dở (rollback), cursor mở sau ghi, close read-only (id hết dùng, connection ghi vẫn chạy), read-only trên file WAL đóng và mở lại được, close sau cancel giữa câu (INFINITE), close hai lần idempotent. Mỗi ca ghi kiểm `-wal` mất <= 2 giây và bản copy chỉ `.db` còn đủ dữ liệu.
- cargo test (không Docker, toàn bộ): PASS, 0 fail, 5 ignored (perf/Docker sẵn có). `sqlite_wal` 9/9 (gồm `close_after_write_removes_wal_file`), `sqlite_cursor` pass (gồm `close_with_open_cursor_releases_file_and_reopens`), `sqlite_close` 9/9, unit sqlite pass. clippy/fmt sạch.
- Ghi chú: close connection read-only trên file WAL không bắt buộc xoá `-wal`/`-shm` (SQLite không checkpoint ở read-only), test không đòi.
## Tiến độ
- Viết sqlite_close.rs, sửa 3 test sai kỳ vọng (mã lỗi `connNotFound`, close idempotent), chạy cargo test toàn bộ: PASS.
<!-- end -->
