# rust-tester — SP-21/table_data_commit — N5b, N6b — vòng 1 — 2026-12-09
- Trạng thái: PASS (không có lỗi cho rust-native)
- Phản hồi log: sprints/sprint-21/logs/table_data_commit/011-rust-native.md
## Cần xử lý
- Không có.
## Kết quả
- N5b (`rust/tests/sqlite_commit.rs`, file tạm): (a) huỷ khi chờ khoá -> `cancelled` sau 20 ms kể từ lần huỷ đầu (< 1 s), DB không đổi, commit lại `applied 1`; (b) khoá nhả sau 1 s -> `applied 1`, commit xong sau 1,009 s; (c) giữ 6 s -> `sqlError` chứa `locked` sau 5,03 s (trong 4,5–6,5 s), DB không đổi; (d) `PRAGMA busy_timeout` = 5000 sau cả ba. RG-N5b-02: `execute UPDATE` sau nhánh (b) và (c) chờ khoá rồi `rowsAffected 1`.
- N6b unit (`rust/tests/unit/drivers/commit.rs`): SqlServer `SET = NULL` không tham số, `@Pn` liên tục; Postgres NULL giữ `CAST` + `Null`; Sqlite/MySql giữ `Null`/`Text("2.0")`; `integral_text` (5 dạng đổi, 12 dạng giữ nguyên); `is_integer` theo dialect; Postgres SET/WHERE `4.0`->`4`, `1.0`->`1`, text/`integer[]`/numeric giữ; SqlServer INSERT `5.0`,`6.00` -> `5`,`6`.
- N6b Docker: `mssql_commit.rs`: bỏ `#[ignore]` `writing_null_into_binary_columns` (PASS); `decimal_text_into_int_column_is_a_clean_failure` -> `decimal_text_into_int_column_is_written` (`3.0`, PK `1.0` ghi được; `2.5` vẫn failure Conversion failed); thêm `null_binary_and_decimal_int_in_one_update` (applied 1). `postgres_commit.rs`: thêm `integral_decimal_text_into_integer_columns_is_written` (UPDATE/INSERT/`2.5` failure `invalid input syntax`).
- RG: N5b-01, N5b-02, N6b-01, N6b-02, N6b-03 đều PASS (test cũ liên quan nằm trong lần chạy toàn bộ, không đổi assert).
- Lệnh: `s3b-check verify --only rust --require-db` ĐẠT (cargo test 214 s, 0 fail, ignored sẵn có 1+2+1, skip do thiếu server 0); `cargo clippy --tests -- -D warnings` sạch; `cargo fmt --check` sạch.
- Ghi chú: một lần chạy đầu `mysql::cancel_while_peeking_the_next_row_is_cancelled_not_deferred::mariadb` fail (ngưỡng thời gian 2 s, file không đổi); chạy lại riêng và chạy toàn bộ lần sau đều PASS: nghi flaky khi máy tải cao lúc build song song.
## Tiến độ
- unit commit.rs xong (1 test sai kỳ vọng WHERE, đã sửa); mssql/postgres xong; sqlite_commit.rs xong (25 pass); verify đạt.
<!-- end -->
