# rust-tester — SP-21/mongo_redis_connect — N4 — vòng 1 — 2026-12-07
- Trạng thái: BLOCKED một phần (Redis Docker: cổng host 10035 nhận TCP nhưng không trả lời; cần restart Docker Desktop). Mọi phần còn lại PASS.
## Cần xử lý
- Môi trường: Redis `s3b-test-redis` healthy trong container nhưng truy cập từ host treo (PING qua 127.0.0.1:10035 time out). Test sẵn có `rust/tests/redis.rs` cũng fail 47/49 vì lý do này, nên `cargo test` toàn bộ FAIL. `rust/tests/redis_databases.rs` (5 test) chưa chạy được với server thật. Cần restart Docker Desktop rồi chạy `S3B_REQUIRE_DB=1 cargo test --test redis_databases --test redis`.
- Lỗi cho rust-native: không có.
- Ghi chú (không thuộc N4): doc `Cmd::supported_by` nói `None` = coi là hỗ trợ, nhưng code `matches!(driver, Some(..))` trả false cho `None`; chỉ gọi với `reg.conn_driver()` nên chưa ảnh hưởng.
## Kết quả
- T1: `dispatch_open.rs` sửa theo plan (mongodb chỉ chặn tableInfo; redis chặn schemaTree/tableInfo/tableRows) + test mới tới actor. `mongo.rs::schema_methods_are_invalid_request_for_mongodb` đổi thành `table_info_is_invalid_request_for_mongodb` (cùng lý do; plan "pass nguyên trạng" mâu thuẫn với R1).
- Mới: `tests/mongo_schema.rs` (13, PASS với Docker mongo), `tests/redis_databases.rs` (5, BLOCKED), unit `tests/unit/drivers/mongodb/schema.rs` (4), `tests/unit/drivers/mod.rs` (4, supported_by), thêm 9 unit vào `tests/unit/drivers/redis/actor.rs` (database_count, databases fake).
- s3b-check verify --only rust: fmt PASS, clippy PASS, build PASS, FFI PASS, file đổi có test PASS, cargo test FAIL chỉ ở `redis.rs` (môi trường).
## Tiến độ
- Xong test Mongo + unit + dispatch; Redis integration chờ Docker.
<!-- end -->
