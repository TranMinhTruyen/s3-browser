# rust-native — SP-21/mongo_redis_connect — N15 — vòng 1 — 2026-12-09
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
Báo cho planner: không có.
Lỗi cho rust-tester (test cũ đổi theo canonical, `cargo test --lib ejson`, file `rust/tests/unit/drivers/mongodb/ejson.rs`; chuẩn so sánh đổi `into_relaxed_extjson` → `into_canonical_extjson`, double hữu hạn so sau parse số):
- `keys_keep_document_order`, `output_is_compact_without_spaces_or_newlines`, `keys_are_escaped_and_may_be_empty_or_special`, `duplicate_keys_are_written_in_wire_order`, `javascript_code_with_and_without_scope`, `write_document_appends_to_the_buffer`: chuỗi mong đợi có số trần, nay là `{"$numberInt":"…"}`.
- `int32_and_int64_extremes_are_plain_numbers`: nay `$numberInt`/`$numberLong` (đổi tên test).
- `finite_doubles_use_shortest_round_trip_text`: nay `{"$numberDouble":"<ryu>"}`.
- `dates_in_1970_to_9999_are_iso_with_trimmed_fraction`: nay mọi ngày là `{"$date":{"$numberLong":"<ms>"}}` (đổi tên/viết lại).
- `every_type_in_one_document_matches_bson`, `nested_documents_and_arrays_match_bson` (helper `assert_matches_bson` dòng 25): chuẩn canonical.
- Test `--lib` khác ở `actor.rs`, `tests/mongo.rs` (cần Docker): chưa chạy hết, rà số/ngày trong chuỗi document. Test ở `command.rs` không đổi (chiều vào).
- Cần thêm test hồi quy cho `value_at`, `double`, `date`, `document_to_string` (Int64 > 2^53, Date âm/năm > 9999).
## Kết quả
Đo `db-bench` mongodb 10000 dòng (15 lần, khởi động 3). `db-bench.ps1` bị policy PowerShell chặn nên chạy thẳng `cargo run --release --target x86_64-pc-windows-msvc --features bench-timing --example db_bench -- ... --db mongodb --rows 10000` (cùng lệnh script gọi; không Bypass). Console chỉ in trung vị:
- Trước: elapsed 70.0 ms, firstRow 53.0, convert 16.0, json 5.3, call 75.6.
- Sau: elapsed 64.0 ms, firstRow 44.0, convert 18.0, json 7.8, call 73.3. Không tăng (ngưỡng 1,2x = 84 ms). Min/max không in ra console (file xlsx đã xoá).

File sửa: `rust/src/drivers/mongodb/ejson.rs` (Int32/Int64/Double/Date canonical, xoá nhánh ISO + `push_padded` + `use civil_from_days` — hàm đó còn dùng ở `datetime.rs`; capacity `size * 2`; `//!` và doc cập nhật). Không đổi chữ ký pub. `grep ejson::`: chỉ `mongodb/actor.rs:189, 530`, không nơi nào parse ngược.

`s3b-check verify --only rust --skip-tests`: ĐẠT (fmt, clippy, build DLL, FFI an toàn). `graphify update .` đã chạy.

API cho frontend (chuỗi trong ô `document`, một dòng, thứ tự khoá theo dây):
- Int32 `5` → `{"$numberInt":"5"}`; Int64 → `{"$numberLong":"9007199254740993"}`
- Double `1.5` → `{"$numberDouble":"1.5"}`; `2.0` → `{"$numberDouble":"2.0"}`; `1e21` → `{"$numberDouble":"1e21"}`; `-0.0` → `{"$numberDouble":"-0.0"}`; NaN/Infinity/-Infinity như cũ (`{"$numberDouble":"NaN"}`...)
- Date mọi năm → `{"$date":{"$numberLong":"1704164645678"}}` (ms, có thể âm)
- Không đổi: `$oid`, `$numberDecimal`, `$binary`, `$regularExpression`, `$code`, `$timestamp`, string/bool/null/document/array.
- Mẫu: `{"_id":{"$oid":"65f0c0ffee0123456789abcd"},"qty":{"$numberInt":"5"},"price":{"$numberDouble":"1.5"},"at":{"$date":{"$numberLong":"1704164645678"}},"tags":["x"]}`
## Tiến độ
- Bước 0: đo mốc trước (70.0 ms).
- Bước 1-5: sửa `ejson.rs`; clippy/fmt/build PASS; đo sau 64.0 ms; liệt kê test ejson fail.
<!-- end -->
