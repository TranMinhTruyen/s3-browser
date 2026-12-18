# 013 rust-tester: sửa theo review 010
T1: câu đổi thành `select generate_series(1,500000000) as x` (BIG_STREAM), mốc 20 s giữ. Mutant `(select generate_series(...) as x)`: ELAPSED 632.7040877s, assert 20 s fail (test 633,76 s). Mutant `select * from (select ...) q`: driver vẫn huỷ (0,72 s), không phải mutant hợp lệ. File tạm server: < 30 MB (từ vòng 2M dòng sẵn có), không còn 1,3 GB.
T3: đo 127.0.0.1 và localhost xen kẽ trong cùng vòng. T4: thêm câu doc comment ở mssql.rs. Q2: ngắt dòng mysql.rs.
Đo: postgres 10 lần dưới tải 20 tiến trình đều đạt (63 passed), T1 lâu nhất 10,6 s. mysql 146 passed, mssql 75 passed (không tải). fmt/clippy sạch. Output: scratchpad loaded3_N.txt, summary3.txt, t1_proof.txt. Đã dừng 20 PID tải.

## Bổ sung (T5)
BIG_STREAM 500M -> 200M dòng, mốc 20 s giữ; comment ghi 632 s là đo với 500M, 250 s cho 200M là ước lượng. Chạy một lần không tải: 63 passed, 1 ignored; fmt --check và clippy sạch.
