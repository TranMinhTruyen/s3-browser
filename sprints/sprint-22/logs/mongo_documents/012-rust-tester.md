# rust-tester — SP-22/mongo_documents — V1 (sửa test theo người dùng chốt) — 2026-12-22
- Trạng thái: XONG; `verify --only rust --require-db` ĐẠT
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/011-rust-tester.md (V1)
- Tiếp tục từ: không có

## Cần xử lý
Cần hỏi người dùng: không. Lỗi cho rust-native: không.

## Kết quả

### Sửa `rust/tests/mysql.rs`, `close_inside_a_transaction_with_a_big_cursor_is_fast` (mysql + mariadb)
Đổi test cũ, người dùng đã đồng ý. Không sửa `my_common`, không sửa code production. Test cùng tên ở `mssql.rs` là test riêng, không đụng.
- Nguồn dòng: tích 3 `information_schema.columns` đổi sang `endless_rows` (125 triệu dòng, dòng đầu có ngay, đã dùng ở test khác).
- Giữ nguyên: ngưỡng `close` < 3 s, `connNotFound`, `wait_until_gone` hạn 10 s.
- Thêm: chờ `connection_id()` của connection đã close biến khỏi `processlist` (hạn 10 s).
- Sửa doc comment: câu cũ "MySQL không phân biệt được code cũ và mới" không còn đúng (xem M1).

### Chạy hẹp
`S3B_REQUIRE_DB=1`, 5 lần liên tiếp: mỗi lần 2/2 PASS, khoảng 2,1 s (trước đó MySQL mất 45–68 s cho trang đầu và đỏ 3/3).

### Kiểm test còn bắt được lỗi
Cài lỗi vào bản sao `rust/` trong scratchpad (test đọc `test-env` của repo), repo không đổi.

| Bản | Lỗi cài vào | MySQL | MariaDB |
|---|---|---|---|
| M0 | không | PASS | PASS |
| M1 | `hold` (`drivers/common.rs`) `abandon` cursor khi `Close` (đọc bỏ trong transaction) | FAIL ở ngưỡng 3 s (32,1 s) | FAIL (32,1 s) |
| M2 | `shutdown` bỏ `CLOSE_TIMEOUT` quanh `disconnect` | FAIL ở ngưỡng 3 s (329 s) | FAIL (327 s) |
| M3 | `shutdown` không đóng connection (`mem::forget`) | FAIL: hết hạn chờ marker | FAIL: hết hạn chờ marker |

Assert thread id mới chưa có lỗi cài riêng để chứng minh: M3 đã đỏ ở `wait_until_gone` đứng trước nó.

### Kiểm đầy đủ
`s3b-check verify --only rust --require-db` (một lần, ở gốc repo): ĐẠT; FFI, fmt, clippy, build, `cargo test` PASS (2180 PASS, 0 FAIL, 6 ignored; `--require-db` nên không có test nào được skip).
Hai CẢNH BÁO: `bench_alloc.rs`, `lib.rs` không có `#[cfg(test)]` (lý do ở log 011); "Test cũ không bị sửa" có thêm `rust/tests/mysql.rs` (12 dòng, là thay đổi của log này).
