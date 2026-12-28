# rust-tester — SP-23/db_objects — N1, RG-N1-01 — vòng 1 — 2026-12-28
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
không có

## Kết quả
Chế độ viết trước. Chạy hẹp với `S3B_REQUIRE_DB=1`, server `test-env` thật, skip 0. Không chạy `verify`. `cargo fmt --check` sạch, clippy 6 file `table_stats_*` sạch, đã chạy `recheck`.

### Test viết trước (`rust/tests/`)
| File / test | Mã | PASS cũ / FAIL mới |
|---|---|---|
| `unit/drivers/mod.rs` `n1_methods_support_table_stats_and_count_rows_on_every_driver_but_redis` | N1 b1 | FAIL: E0609 `table_stats`, `count_rows` (cả lib test chưa biên dịch) |
| `table_stats_redis.rs` `new_commands_are_not_supported` | N1 b1 | FAIL (`unknown method`) |
| `table_stats_sqlite.rs` (11 test: rỗng, null trước/sau ANALYZE, không view/bảng hệ thống, read-only, 0/1.234 dòng, quote tên, `tableNotFound`, `connNotFound`, `invalidRequest`, cursor đang giữ, huỷ khi chờ khoá trong/ngoài transaction) | N1 b1-b4 | 11 FAIL |
| `table_stats_postgres.rs` (7 test: nhiều schema + sắp xếp, comment Unicode, không tự ANALYZE, cây partition, schema chứa nháy, `countRows`, `sqlError`, huỷ khi chờ khoá, huỷ quá hạn chờ) | N1 b2-b4 | 7 FAIL |
| `table_stats_postgres.rs` `perf_n1_01_table_stats_of_ten_thousand_tables_takes_at_most_two_seconds` | PERF-N1-01 | FAIL (`unknown method`; chưa có số đo) |
| `table_stats_mysql.rs` (4 test x MySQL, MariaDB) | N1 b2-b4 | 8 FAIL |
| `table_stats_mssql.rs` (5 test) | N1 b2-b4 | 5 FAIL |
| `table_stats_mongo.rs` (4 test: hơn 8 collection, DB rỗng, `countRows`, huỷ) | N1 b2-b4 | 4 FAIL |

### Hồi quy
| Mã RG | Tên test | Kết quả trên code cũ |
|---|---|---|
| RG-N1-01 | `rg_n1_01_*` trong 6 file `table_stats_*.rs` (7 lượt, MySQL và MariaDB riêng) | PASS |
| RG-N1-01 (bảng `Methods`) | có sẵn: `rg_n21_01_support_matrix_of_old_commands_is_unchanged`, lọc `create_foreign_key` | PASS (1 + 7) |

### Giả định test đặt ra (rust-native cần khớp)
- `tableStats`/`countRows` khi đang giữ cursor: bỏ cursor như `schemaMetadata`, sau đó `fetch` trả `cursorNotFound` (mới kiểm ở SQLite).
- SQLite: danh sách bảng trùng tập bảng không phải view của `schemaMetadata`; chờ khoá phải huỷ được.
- Huỷ trả `cancelled` cả khi server đã chạy xong nhưng trả lời bị giữ; lệnh sau chạy được (MSSQL/MySQL trong transaction: cho phép một thông báo reset do `ROLLBACK` nhận).
- MongoDB: plan không nói view; test chấp nhận view có hoặc không có trong `tableStats`, nếu có thì `rows`/`bytes` là null.
- PERF-N1-01 chỉ đo thời gian; "số truy vấn không phụ thuộc số bảng" không đo được qua FFI, cần soát ở review.

### File đã đổi
- Mới: `rust/tests/table_stats_{sqlite,postgres,mysql,mssql,mongo,redis}.rs`
- Sửa: `rust/tests/common/mod.rs` (chỉ thêm helper), `rust/tests/unit/drivers/mod.rs` (thêm 1 test)
- Không sửa code production.
