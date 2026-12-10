# rust-tester — SP-21/table_data_commit — N16, N17, N18, T1, RG-N16/17/18/19-01 — vòng sửa 1 — 2026-12-10
- Trạng thái: XONG
- Phản hồi log: 019-rust-native.md
## Cần xử lý
- Lỗi cho rust-native: không có. Cần hỏi người dùng: không có.
- Không test được: nhánh ROLLBACK khi `COMMIT TRANSACTION` lỗi của SQL Server (N19) không dựng được lỗi COMMIT trên server thật (không có deferred constraint); RG-N19-01 kiểm bằng `@@trancount = 0` sau failure có sẵn ở `unique_violation_rolls_back_and_connection_stays_usable` và toàn `mssql_commit.rs` pass.
## Kết quả
- `s3b-check verify --only rust --require-db`: ĐẠT (fmt, clippy `--tests -D warnings`, build, cargo test 1963 pass, 0 fail, 6 ignored sẵn có, 0 SKIP; Docker đủ kể cả mongo-rs). Lần chạy đầu clippy fail do helper test của tôi (`.iter().next()`), đã sửa. Không gặp test chập chờn.
- N16: unit `postgres_cast_drops_length_of_varchar_char_and_bit_only`, `postgres_where_on_char_column_uses_bpchar_cast` (`rust/tests/unit/drivers/commit.rs`); Docker `values_longer_than_the_column_fail_instead_of_truncating`, `table_without_pk_matches_char_and_bit_originals` (`postgres_commit.rs`): PASS.
- N17: unit `sqlite_untyped_column_casts_canonical_numbers_only`, `sqlite_typed_columns_and_mysql_untyped_keep_plain_placeholder`, `sqlite_untyped_column_in_where_casts_canonical_original`; tích hợp `untyped_primary_key_matches_integer_original_and_set_values_get_numeric_affinity`, `untyped_table_without_pk_deletes_rows_matched_by_grid_strings` (`sqlite_commit.rs`): PASS.
- N18: `sqlite_wal.rs` case (e) thêm assert `open` < 1.000 ms (đo 4,5 ms), `PRAGMA busy_timeout` = 5000; mở lại -> wal (sẵn có): PASS.
- T1: `rs_server` ở `mongo_common/mod.rs`; 4 test `replica_*` ở `mongo_commit.rs` (rollback lệnh 2, delete+update+insert applied 3, huỷ -> cancelled count 0 rồi commit tiếp, change set rỗng), kiểm `hello.setName == "rs0"`; doc đầu file sửa: PASS (14 test mongo_commit, 0 skip).
| RG | Kết quả |
|---|---|
| RG-N16-01 | PASS (`postgres_commit.rs` 18 test + unit commit.rs 33 test, không sửa assert cũ) |
| RG-N17-01 | PASS (`sqlite_commit.rs`, unit cũ) |
| RG-N18-01 | PASS (`sqlite_wal.rs` 9, `sqlite_commit.rs` 27; RG-N14/N5b cũ pass) |
| RG-N19-01 | PASS (`mssql_commit.rs` toàn file; `@@trancount` = 0 đã có) |
## Tiến độ
- File test: rust/tests/mongo_common/mod.rs, mongo_commit.rs, postgres_commit.rs, sqlite_commit.rs, sqlite_wal.rs, unit/drivers/commit.rs.
- Verify rust --require-db: ĐẠT.
<!-- end -->
