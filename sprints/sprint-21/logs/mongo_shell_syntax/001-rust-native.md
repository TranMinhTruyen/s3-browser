# rust-native — SP-21/mongo_shell_syntax — N8, N20 — vòng 1 — 2026-12-10
- Trạng thái: XONG (code); test cũ của `command.rs` cần rust-tester cập nhật
- Phản hồi log: không có
## Cần xử lý
- Cho rust-tester: 10 test cũ trong `rust/tests/unit/drivers/mongodb/command.rs` fail vì hành vi đổi có chủ ý (không sửa test ở vòng này): `HINT` mới dài hơn (empty_command_is_an_error_with_the_hint, syntax_error_*, deep_nesting_*, invalid_extended_json_value_*, trailing_garbage_*), số âm nay Int32 (known_limit_negative_integers_are_int64, numbers_become_int32_int64_or_double: -1 và -2147483647 Int32), lệnh không bắt đầu bằng `{`/`db.` báo `expected a JSON document or a db.<collection>.<method>(...) call` (root_array_is_not_a_command, root_scalars_and_garbage_are_errors, trailing_garbage_*).
- Báo cho planner: không có.
## Kết quả
- N8: tạo `rust/src/drivers/mongodb/shell.rs` (parser literal + bảng dịch, `parse_one`, `is_call`, `trivia`); `command.rs` `parse` rẽ nhánh `{` / `db.` / lỗi, tách `parse_json`, `parse_shell`, `finish`, `line_col`, `invalid`; `HINT` mới; `mod.rs` thêm `mod shell;`.
- N20: nhánh `{` đọc `serde_json::Value` rồi `to_document` (`Bson::try_from`, từ chối số 2^63..2^64-1 bằng `cannot represent`); doc `//!` của command.rs cập nhật.
- Quyết định nhỏ ngoài chữ plan: (1) giữa các lệnh bỏ cả chú thích `//` và `/* */` (qua `shell::trivia`, dùng cho cả lệnh JSON); (2) `ISODate("YYYY-MM-DD")` ngày trần tính 00:00 UTC; `ObjectId()`/`ISODate()` không đối số sinh giá trị mới/hiện tại; (3) lỗi đối số (sai số lượng/kiểu) báo tại dấu `(`; (4) method lạ sau `find()` (`.pretty()`...) báo `unsupported method X; supported after find(): ...`.
- File: rust/src/drivers/mongodb/shell.rs (mới), command.rs, mod.rs. Không thêm crate. Không đổi API Go/JSON request.
- Kiểm: `cargo fmt`, `cargo clippy -D warnings` sạch; `s3b-check verify --only rust`: 909 pass, 10 fail (test cũ nêu trên). Đã chạy test tạm (xoá sau) xác nhận: bảng dịch, `fooBar` ở dòng 3 cột 6 sau `{"ping":1}`, `-7` Int32, `-2147483649`/`3000000000` Int64 ở đường JSON, mongosh `3000000000` Double, `-0` Double, 300 `[` -> `recursion limit exceeded`, 2^63 -> `cannot represent`.
## Tiến độ
- N8 xong: shell.rs, command.rs, mod.rs; clippy sạch.
- N20 xong: to_document trong command.rs; verify rust: 10 test cũ fail do đổi hành vi có chủ ý.
<!-- end -->
