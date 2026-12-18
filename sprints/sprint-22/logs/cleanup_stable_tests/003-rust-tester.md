# 003 rust-tester: N2 + case mới N1 + hồi quy + đo 10 lần dưới tải

## Đã sửa
- rust/tests/mysql.rs: `sleep(3)` -> `sleep(30)`, giới hạn `< 2 s` -> `< 15 s`, comment khớp.
- rust/tests/mssql.rs: `abandoning_a_big_cursor_makes_the_next_command_fast` đo `t_conn`, `t_full` (đọc hết `series_ms(100_000)` trên connection thứ hai) rồi assert `< max(1 s, 4 x (t_conn + t_full))`; doc comment ghi lý do.
- rust/examples/db_bench/main.rs (chỉ test): `temp_db_path_is_unique_per_call`, `bench_db_sqlite_with_no_row_counts_creates_no_file`. `cargo fmt` đã chạy (chỉ đổi định dạng assert mới).

## Nhật ký
- Lần 1 (vô hiệu): lệnh tạo tải sai quy ước nháy/`-File` bị chặn execution policy, tiến trình tải chết ngay; 10 lần đạt nhưng KHÔNG tải thật. Không tính.
- Lần 2: 20 tiến trình tải (20 nhân logic) `for(;;){}`, CPU tổng 100%, PID 34148,30496,14144,27420,25196,33328,34920,27560,30632,2356,30316,18576,14680,31920,21580,29732,18728,15108,6992,34944. Biên dịch xong trước khi bật tải. S3B_REQUIRE_DB=1.
  - mysql `cancel_while_peeking...` (mysql+mariadb): 10/10, lâu nhất 0.55s
  - mssql `abandoning_a_big_cursor...`: 10/10, lâu nhất 4.31s
  - `cargo test --example db_bench` (87 test): 10/10, lâu nhất 1.56s
- Dừng tải: Stop-Process theo PID, xác nhận còn sống = 0. (Tiến trình tải lần 1 đã tự chết.)
- RG-N1-01: `bench_db_sqlite_measures_every_row_count` đạt (trong 87 test). RG-N1-02: toàn bộ `rust/tests/sqlite_*.rs` đạt khi rảnh và dưới tải; Cargo.lock không đổi.
- `s3b-check verify --only rust --require-db`: FAIL 1 test ngoài phạm vi: `postgres::cancel_in_a_script_stops_the_whole_request` (postgres.rs:819, giới hạn tuyệt đối 5 s) khi cả workspace chạy song song; chạy riêng 3 lần đều đạt.

## Báo cho planner
- `postgres.rs` `assert_cancelled_quickly_and_usable` có giới hạn tuyệt đối 5 s, chập chờn khi cả workspace chạy song song (ngoài R5, không sửa). Đề xuất xử lý như N2 ở branch sau nếu muốn.
