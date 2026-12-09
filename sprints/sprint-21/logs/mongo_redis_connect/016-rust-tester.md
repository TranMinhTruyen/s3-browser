# rust-tester — SP-21/mongo_redis_connect — T1 + hồi quy Q1–Q4 — vòng 3 — 2026-12-08
- Trạng thái: XONG (không có lỗi cho rust-native)
- Phản hồi log: 010-code-reviewer.md (T1), 013-rust-native.md (Q1–Q4)
## Cần xử lý
- Lỗi cho rust-native: không có.
- Cần hỏi người dùng: không có.
- Lưu ý: `mysql.rs::cancel_while_peeking_the_next_row_is_cancelled_not_deferred::mariadb` fail 1 lần ở lần `verify` đầu (assert `t0.elapsed() < 2s`, dòng 550, nhiễu thời gian khi máy bận); chạy riêng 6 lần + cả file `--test mysql` 3 lần PASS, `verify` lần 2 PASS. Test dựa vào đồng hồ thật, có thể flaky khi máy tải.
## Kết quả
- T1 xong: thêm 2 test vào `rust/tests/unit/drivers/redis/actor.rs`: `databases_reports_cancelled_instead_of_the_default_count` (gọi thẳng `databases()` với tín hiệu đã huỷ, assert `cancelled`) và `databases_cancelled_while_config_get_is_pending` (huỷ khi `CONFIG GET` Hang). Xoá nhánh `Err(e) if e.code == CANCELLED` thì lỗi huỷ rơi vào `Err(_) => None` và hàm trả 16 db Ok, test đỏ (suy luận từ code, không sửa production để thử).
- `S3B_REQUIRE_DB=1 cargo test`: 1781 passed, 0 failed, 6 ignored, 0 SKIP (Docker chạy).
- `s3b-check verify --only rust --require-db`: ĐẠT (fmt, clippy, build DLL, test PASS; "FFI an toàn" PASS; cảnh báo "File Rust đổi có test" chỉ ở `lib.rs`).
- Hồi quy Q1–Q4: Q4 `mongodb/schema.rs` dùng `super::ADMIN_DB` pass `mongo_schema` 13, `mongo` 49; các mục còn lại chỉ doc.
### Trạng thái từng mã lỗi
| Mã lỗi | Trạng thái |
|---|---|
| T1 | ĐÃ SỬA (2 test mới, PASS) |
| Q1–Q4 | HỒI QUY PASS |
## Tiến độ
- Đọc `databases` (actor.rs:125) và test cũ: test cũ bị actor chặn trước vì tín hiệu huỷ đã bật nên không tới nhánh.
- Thêm 2 test, `cargo test --lib databases_` 8 passed.
- Cargo test toàn bộ PASS; verify lần 1 flake mariadb, lần 2 PASS.
- Không đo coverage.
<!-- end -->
