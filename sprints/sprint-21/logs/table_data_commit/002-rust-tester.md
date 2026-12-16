# rust-tester — SP-21/table_data_commit — N14 (a-c, e-g), RG-N14-01..04 — vòng 1 — 2026-12-09
- Trạng thái: XONG (có lỗi cho rust-native)
- Phản hồi log: sprints/sprint-21/logs/table_data_commit/001-rust-native.md
## Cần xử lý
- **Lỗi cho rust-native (N14-L1)**: sau khi connection ghi (đã WAL) chạy INSERT/CREATE rồi `close`, file `<db>-wal` (4152 byte) KHÔNG bị checkpoint/xoá; mong đợi plan (a): `-wal` mất ≤ 2 giây. Hệ quả: `std::fs::copy` file `.db` sau `close` mất dữ liệu (thiếu bảng). Làm hỏng test cũ `sqlite_cursor.rs::close_with_open_cursor_releases_file_and_reopens` (RG-N14-04, `tests/sqlite_cursor.rs:19`, SELECT trên bản copy lỗi `no such table`); test này pass trước N14 (file DELETE copy được). Test mới `sqlite_wal.rs::close_after_write_removes_wal_file` cũng fail.
  - Chẩn đoán: chỉ xảy ra sau lệnh GHI qua `s3b_call`; open+close, hoặc open+SELECT+close thì `-wal` không tồn tại/được xoá. File đã WAL sẵn (tạo bằng sqlx `journal_mode(Wal)`) rồi s3b INSERT + close cũng còn `-wal` → không riêng `ensure_wal`, mà đường đóng connection của s3b (actor `close` → `conn.close()` / handle `lock_handle` + `InterruptHandle` / statement raw) không để SQLite checkpoint-on-close. Sqlx thuần (WAL, INSERT, close) xoá `-wal` đúng. Mở thêm connection thứ hai rồi đóng cũng không dọn → có thể còn một handle sqlite3 chưa đóng thật. Cần rust-native điều tra; không sửa assert test cũ.
  - Phương án (cho planner/orchestrator nếu fix không gọn): (A) rust-native tìm và sửa chỗ rò handle/checkpoint (đề xuất); (B) `close` chạy `PRAGMA wal_checkpoint(TRUNCATE)` / `journal_mode=DELETE` trước khi đóng (trái "Không được làm: không chuyển về DELETE khi đóng"); (C) bỏ N14 (Q26). 
- Cần hỏi người dùng: không có.
## Kết quả
- Mốc đo SAU `sqlite_perf` (release, 3 warmup + 15 runs, 10.000 dòng, 2,96 MB) so với TRƯỚC (log 001):

| Chỉ số | TRƯỚC min/trung vị/max | SAU min/trung vị/max | Ngưỡng (trước × 1,05) | Kết quả |
| --- | --- | --- | --- | --- |
| elapsedMs (ms) | 11,00 / 12,00 / 13,00 | 10,00 / 12,00 / 14,00 | 12,60 | PASS |
| s3b_call wall (ms) | 15,40 / 17,05 / 18,63 | 15,31 / 16,79 / 19,75 | 17,90 | PASS |

- Case N14: (a) switch+reopen PASS (`write_open_switches_delete_file_to_wal_and_reopen_keeps_it`); (a) dọn `-wal` sau close FAIL (`close_after_write_removes_wal_file`, lỗi N14-L1); (b) PASS; (c) PASS (UPDATE < 1000 ms, snapshot giữ, SELECT lại thấy `changed`); (e) PASS (open khi bị giữ read transaction mất ~5,5 giây = busy_timeout 5 s, mode vẫn delete, SELECT chạy; sau khi nhả thì chuyển được); (f) PASS; (g) PASS (`unit/drivers/sqlite/mod.rs`). (d) hoãn nhóm 2.
- RG-N14-01 PASS (`rg_n14_01_open_errors_unchanged`, cộng test cũ `sqlite_exec.rs`); RG-N14-02 PASS; RG-N14-03 PASS (biến thể file WAL, 25.000 dòng); RG-N14-04 FAIL: 1 test cũ (`close_with_open_cursor_releases_file_and_reopens`) do N14-L1; còn lại pass.
- cargo test (không Docker): FAIL, 2 test fail (đều N14-L1), 4 ignored (perf/Docker sẵn có). clippy và fmt sạch sau sửa.
- File: `rust/tests/sqlite_wal.rs` (mới, 9 test), `rust/tests/unit/drivers/sqlite/mod.rs` (mới, 2 test `is_unc`), `rust/src/drivers/sqlite/mod.rs` (thêm 3 dòng `#[cfg(test)]`/`#[path]`/`mod tests;`, CRLF).
- Lưu ý: sqlx 0.9 `raw_sql` cần `AssertSqlSafe`; mode journal trong test đọc từ header file (byte 18/19).
## Tiến độ
- Tạo test + 3 dòng mod tests; chạy `--test sqlite_wal`: 8/9 pass; đo perf SAU trong ngưỡng; `s3b-check verify --only rust`: sqlite_cursor 1 fail (N14-L1).
<!-- end -->
