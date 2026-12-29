# rust-tester — SP-23/db_objects — N1, RG-N1-01 — vòng 1 (bổ sung) — 2026-12-29

- Trạng thái: XONG
- Phản hồi log: sprints/sprint-23/logs/db_objects/05-rust-native.md
- Tiếp tục từ: không có

## Cần xử lý
không có lỗi cho rust-native.

Ghi chú (ngoài phạm vi N1):
- `s3b-check verify` FAIL ở test cũ `abandoning_a_big_cursor_gives_no_canceling_statement_error` (rust/tests/postgres.rs:996, 29,7 s > hạn 20 s): test theo thời gian, lỗi khi máy tải nặng; chạy riêng 5/5 PASS và PASS trong lần chạy đủ. Không sửa. Bên chạy verify cần chạy lại nếu gặp.
- Lỗi có trước N1: driver PostgreSQL giữ kết nối đã chết trong registry (lệnh sau trả `sqlError` "connection closed", không phải `connNotFound`), trái `rust.md` (registry bỏ kết nối chết). Test mới chỉ assert lỗi rõ ràng ở lệnh thứ hai.

## Kết quả

### Lỗi rust-native báo (cả 3 là lỗi test, đã sửa, không nới điều plan yêu cầu)
| Mã | Sửa |
|---|---|
| T1 | table_stats_sqlite.rs: kết nối giữ khoá mở bằng đường dẫn `\\?\` để không bật WAL, thêm assert `journal_mode` = `delete` |
| T2 | table_stats_sqlite.rs: chuỗi cần tìm "string" đổi thành "(Data)"; đổi tên test cho đúng nội dung |
| T3 | unit/drivers/mod.rs: assert hằng đặt trong `const { }` |

### Test bổ sung cho "Dòng chưa có test" (PASS)
- MariaDB bảng `WITH SYSTEM VERSIONING` (table_stats_mysql.rs).
- SQLite schema khác `main` trả rỗng (table_stats_sqlite.rs).
- MongoDB database khác (table_stats_mongo.rs).
- Mất kết nối giữa lệnh mới: PostgreSQL, MySQL, MariaDB, SQL Server, MongoDB; proxy `cut_reply_proxy` và hai helper assert trong common/mod.rs (`hold_reply_proxy` cũ giữ nguyên hành vi).

### Hồi quy và hiệu năng
| Mã | Kết quả |
|---|---|
| RG-N1-01 | PASS |
| PERF-N1-01 | PASS |

### Kiểm tra
- 6 target table_stats_* (`S3B_REQUIRE_DB=1`): PASS (sqlite 13, postgres 10, mysql 13, mssql 7, mongo 7, redis 2).
- `s3b-check verify --only rust --base 03088558 --require-db`: fmt, clippy, build DLL PASS; cargo test FAIL chỉ ở test cũ nêu trên (dừng tại target đó). Không chạy lại verify sau đó.
- Lệnh gốc thay thế vì verify dừng ở target lỗi: `cargo test --workspace --no-fail-fast` (`S3B_REQUIRE_DB=1`): 2468 pass, 0 fail, 6 ignored.
- Cảnh báo verify: postgres/schema.rs không có `#[cfg(test)]` (test nằm ở rust/tests/table_stats_postgres.rs); SqlTabPage.test.tsx, SqlTabPageClose.test.tsx bị sửa (FE, không thuộc task này).
- `s3b-check recheck`: exe hiện tại không có lệnh này (chỉ in cách dùng).
- Coverage: chưa đo (`cargo-llvm-cov` có sẵn).
- Không thấy file test bị phiên rust-native dở dang đổi ngoài ý (số test mỗi file khớp log 01; không diff chính xác được vì đã gộp trong commit WIP).

### File đã sửa (chỉ test)
- rust/tests/common/mod.rs
- rust/tests/table_stats_sqlite.rs
- rust/tests/table_stats_postgres.rs
- rust/tests/table_stats_mysql.rs
- rust/tests/table_stats_mssql.rs
- rust/tests/table_stats_mongo.rs
- rust/tests/unit/drivers/mod.rs
