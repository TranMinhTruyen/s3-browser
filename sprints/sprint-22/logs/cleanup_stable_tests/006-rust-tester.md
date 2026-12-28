# 006 rust-tester: N3 postgres.rs không phụ thuộc tốc độ máy

Chỉ sửa `rust/tests/postgres.rs`. Cancel: `pg_sleep(30)` -> `pg_sleep(60)`, mốc 5 s -> 30 s (peek: sleep 3 -> 30, mốc 2 s -> 15 s).
Big cursor: 5M -> 100M dòng, mốc 10 s -> 20 s. open/cancel localhost: so với 127.0.0.1 đo xen kẽ, min của 3 lần, chênh < 1,2 s.
Đo: 10 lần không tải đạt (12,8-13,2 s), 10 lần dưới tải 20 tiến trình đạt (45-87 s), 63 passed, 1 ignored, 0 skip. Output: scratchpad `unloaded_N.txt`, `loaded_N.txt`, `summary.txt`.
Đã dừng 20 tiến trình tải theo PID (0 còn sống).
