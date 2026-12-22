# 016 rust-tester (vòng sửa 1): `close_inside_a_transaction_with_a_big_cursor_is_fast::mysql`

- Kết luận: KHÔNG tái hiện được ở cả bản gốc HEAD lẫn cây hiện tại. Không có bằng chứng N1 gây lỗi; không sửa code/test.
- Cách làm: bản gốc trích bằng `git archive HEAD rust test-env` vào scratchpad (không đổi cây git), `S3B_REQUIRE_DB=1`, MySQL + MariaDB Docker đang chạy (`s3b-test-mysql`, `s3b-test-mariadb` healthy).
- Lệnh: `cargo test -q --test mysql close_inside_a_transaction_with_a_big_cursor_is_fast` (khớp cả `::mysql` và `::mariadb`).

| Bên | Lần 1 | Lần 2 | Lần 3 |
|---|---|---|---|
| HEAD | PASS (2/2) | PASS | PASS |
| Cây hiện tại | PASS (2/2) | PASS | PASS |

- Thêm: chạy cả `--test mysql` ở cây hiện tại: 146 passed, 0 failed, 2 ignored.
- Lưu ý: 3 lần HEAD và 3 lần cây hiện tại chạy song song nhau trên cùng server (tải cao, 120-139s/lần) mà vẫn đạt.
- Nhận xét: verifier 012 báo FAIL 3/3 ("hết hạn chờ: p2_close", `wait_for` ở `rust/tests/my_common/mod.rs:328`, tức là chờ thread cũ biến khỏi `processlist` sau `close`). Test phụ thuộc trạng thái server (truy vấn tích 3 `information_schema.columns` còn sót từ lần chạy trước/đang chạy song song sẽ làm `wait_until_gone` trễ). Nghi ngờ lỗi môi trường/trạng thái server lúc verifier chạy, không phải N1 (N1 không đụng driver MySQL: chỉ `drivers/actor.rs`, `drivers/mod.rs`, `postgres/*`).
- Đề xuất: verifier chạy lại; nếu còn lỗi, chụp `show full processlist` ngay lúc lỗi để xem truy vấn mồ côi.
- Lỗi cho rust-native: không.
