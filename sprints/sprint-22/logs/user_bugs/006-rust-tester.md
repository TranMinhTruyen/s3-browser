# 006 rust-tester (bổ sung, N1)

- Sửa race ở test (d) `cancelling_the_waiting_next_command_returns_cancelled_at_once_and_a_later_one_runs` ([rust/tests/postgres_cancel_lost.rs](rust/tests/postgres_cancel_lost.rs)): `stuck()` đã tạo sẵn 2 lần huỷ nên `cancel_attempts() >= 2` qua ngay trước khi t2 đăng ký. Giờ lấy `baseline = cancel_attempts()` trước khi spawn t2 và đợi `cancel_attempts() > baseline`, tức lệnh kế đã gửi thêm yêu cầu huỷ trong vòng phục hồi.
- Chạy `postgres_cancel_lost` với `S3B_REQUIRE_DB=1`: 7 passed, 0 skip, 3 lần liên tiếp (lần 4 xem báo cáo).
- Không đổi code production, không đổi assert.
