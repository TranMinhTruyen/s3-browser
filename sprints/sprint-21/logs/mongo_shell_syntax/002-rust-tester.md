# rust-tester — SP-21/mongo_shell_syntax — N8, N20, RG-N8-01..02, RG-N20-01..02 — vòng 1 — 2026-12-10
- Trạng thái: XONG (1 lỗi cho rust-native)
- Phản hồi log: sprints/sprint-21/logs/mongo_shell_syntax/001-rust-native.md
## Cần xử lý
- Lỗi cho rust-native: [shell.rs `Call::want`](rust/src/drivers/mongodb/shell.rs#L676) (`Want::Object`, `ObjectOrArray`, và `Want::Object` ở `findOne/countDocuments/deleteOne/...`). Kịch bản: `db.c.find(1)`, `db.c.findOne(1)`, `db.c.find(NumberLong(1))`, `db.c.find(ObjectId('507f1f77bcf86cd799439011'))`, `db.c.find(/a/)`, `db.c.find().sort(1)`, `db.c.countDocuments(1)`, `db.c.deleteOne(ISODate('2024-01-02'))`, `db.c.updateOne({}, 1)`, `db.c.updateMany({}, {}, 1)`. Mong đợi (plan N8 bước 5, "filter không phải object" → lý do `<method>: argument N must be an object`): lỗi. Thực tế: parse thành công, `filter`/`sort` thành `{"$numberInt":"1"}`... rồi `Bson::try_from` đổi thành Int32 và gửi lên server (lỗi chỉ ra ở phía server, không có dòng/cột). Nguyên nhân: `v.is_object()` đúng với object thẻ Extended JSON do literal số/hàm/regex sinh ra. Gợi ý: Want::Object chỉ nhận object không phải thẻ EJSON do parser sinh (parser nên đánh dấu, hoặc kiểm `o.len()==1 && key bắt đầu bằng "$" thuộc 16 khoá EJSON`; riêng `$set`... không phải khoá EJSON nên không ảnh hưởng). Test đang fail: `drivers::mongodb::shell::tests::scalar_wrappers_are_not_accepted_as_object_arguments` (giữ fail cho tới khi sửa).
- Báo cho planner: không có. Cần hỏi người dùng: không có.
## Kết quả
- cargo test: lib 962 pass, 1 fail (test trên). Mọi test tích hợp pass với `S3B_REQUIRE_DB=1` (Docker mongo + mongo-rs chạy), 0 skip. `s3b-check verify --only rust --require-db`: clippy PASS, fmt đã `cargo fmt` (sạch); cargo test dừng ở lib fail nên chạy thêm `cargo test --no-fail-fast` để thấy các test tích hợp (không có fail ngoài test trên).
- Test cũ sửa (command.rs, theo danh sách plan): HINT mới trong `HINT` + `HINT_TEXT` (empty_command, syntax_error_*, deep_nesting, invalid_extended_json, trailing_garbage dùng `NOT_A_COMMAND` ở cột 13), `root_array_is_not_a_command` (chứa `NOT_A_COMMAND`, cột 1), `root_scalars_and_garbage_are_errors` (bỏ `db.users.find()`, nay hợp lệ và được test riêng ở `shell_call_becomes_a_command_with_its_own_text`), `numbers_become_int32_int64_or_double` (`d` Int32), `known_limit_negative_integers_are_int64` đổi tên `negative_integers_in_i32_are_int32`.
- `rust/tests/mongo.rs` sửa 2 chỗ mong `$numberLong` cho số âm trơn → `$numberInt`: `findAndModify` trong test `plain_commands_return_one_row_holding_the_whole_reply` ($set v:-1), và `bson_types_round_trip_as_canonical_extended_json` (`neg`: -7). Thêm case mới `json_path_keeps_int32_for_negative_integers_and_int64_beyond_i32`.
- Thêm `#[cfg(test)]`/`#[path]`/`mod tests;` ở cuối `rust/src/drivers/mongodb/shell.rs`.
### RG
| Mã | Test | Kết quả |
|---|---|---|
| RG-N8-01 | command.rs `rg_n8_01_json_commands_db_key_and_error_after_a_good_command` | PASS |
| RG-N8-02 | mongo_shell.rs `rg_n8_02_json_find_pages_through_25000_documents` (Docker) | PASS |
| RG-N20-01 | các test cũ của command.rs (assert giữ nguyên, chỉ đổi HINT) | PASS |
| RG-N20-02 | mongo_shell.rs `rg_n20_02_json_insert_keeps_each_numeric_and_date_type` (Docker) | PASS |
## Tiến độ
- Sửa 10 test cũ command.rs + case N20/N8 qua parse; mongo.rs sửa + case N20: pass với Docker.
- shell.rs unit (hook + tests/unit/drivers/mongodb/shell.rs), mongo_shell.rs 12 test Docker: pass; phát hiện lỗi `Want::Object`.
<!-- end -->
