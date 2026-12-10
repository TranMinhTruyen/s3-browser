# rust-native — SP-21/table_data_commit — N14 — vòng 1 — 2026-12-09
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
Báo cho planner: bước 2 yêu cầu thêm `#[cfg(test)] #[path = "../../../tests/unit/drivers/sqlite/mod.rs"] mod tests;` nhưng file `rust/tests/unit/drivers/sqlite/mod.rs` chưa tồn tại (rust-native không được tạo test); thêm dòng này lúc chưa có file làm hỏng build. Đã KHÔNG thêm dòng; rust-tester tạo file test rồi thêm đúng dòng đó vào cuối `rust/src/drivers/sqlite/mod.rs`.
## Kết quả
- Mốc đo TRƯỚC (`sqlite_perf`, release, 3 warmup + 15 runs, 10.000 dòng, 2,96 MB):

| Chỉ số | min | trung vị | max |
| --- | --- | --- | --- |
| elapsedMs (Rust, ms) | 11,00 | 12,00 | 13,00 |
| s3b_call wall (ms) | 15,40 | 17,05 | 18,63 |

- File: `rust/src/drivers/sqlite/mod.rs`: `ensure_wal`, `is_unc` mới; `open` gọi `ensure_wal` sau `schema_version`, trước `lock_handle`, khi `!read_only && !is_unc`; sửa comment.
- Không thêm crate. Không đổi API FFI/Go.
## Tiến độ
- Bước 0 đo mốc, bước 1-3 xong. Agent bị ngắt (lỗi xác thực) trước bước verify; session chính chạy s3b-check verify --only rust --skip-tests: FFI, fmt, clippy, build PASS; cảnh báo "File Rust đổi có test" chờ rust-tester.
<!-- end -->
