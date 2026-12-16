# rust-tester — SP-21/mongo_redis_connect — N15 — 2026-12-09
- Trạng thái: XONG
- Phản hồi log: 020-rust-native, 019-code-reviewer (T3)
## Cần xử lý
Báo cho planner: không có.
Lỗi cho rust-native: không có. Ghi chú: số âm nhỏ ở lệnh nhập (`-7`, `-1`) vào Mongo thành Int64 (đường nhập `command.rs`/bson, không đổi ở N15); số dương nhỏ thành Int32. Test khớp hành vi này.
Cần hỏi người dùng: không có.
## Kết quả
- `s3b-check verify --only rust --require-db`: ĐẠT (fmt, clippy, build DLL, cargo test 1782 pass, 0 fail, 6 ignored). Docker có sẵn, test Mongo chạy thật.
- `tests/unit/drivers/mongodb/ejson.rs`: 11 test cập nhật theo canonical; helper `normalize` (double so theo bit) + `int`; thêm hồi quy Int64 > 2^53, Date 1970-9999 và Date âm/năm > 9999 (ms), NaN/Inf đã có.
- `tests/unit/drivers/mongodb/actor.rs`: `reply_row_is_compact_extended_json`.
- `tests/mongo.rs`, `tests/mongo_schema.rs`, `tests/mongo_tls.rs`, `tests/mongo_common/mod.rs` (helper `int_of`, `ids`): đổi sang canonical.
- T3: đổi tên thành `list_databases_cancelled_before_running_is_rejected` (`unit/drivers/redis/actor.rs`).
## Tiến độ
- ejson, actor, mongo*, T3 xong; verify ĐẠT.
<!-- end -->
