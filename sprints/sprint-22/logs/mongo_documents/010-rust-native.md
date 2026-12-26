# rust-native — SP-22/mongo_documents — N3, N4 — vòng 2 — 2026-12-22
- Trạng thái: XONG (code); `verify` còn 1 test MySQL đỏ, ngoài phần đã sửa
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/008-rust-tester.md, 009-rust-tester.md
- Tiếp tục từ: sprints/sprint-22/logs/mongo_documents/007-rust-native.md

## Cần xử lý
- V1 (chặn `verify` ĐẠT, giao rust-tester/verifier): `close_inside_a_transaction_with_a_big_cursor_is_fast::mysql` đỏ, "hết hạn chờ: p2_close_*" (`rust/tests/my_common/mod.rs:328`). Đỏ cả khi chạy riêng 3/3; bản MariaDB qua. Diff hiện tại không chạm `drivers/mysql`, `drivers/actor.rs`, `tests/mysql.rs`, `tests/my_common`. Log 007 (cùng ngày) ghi toàn bộ `cargo test` PASS; `user_bugs/012` và `016` từng thấy test này đỏ rồi xanh lại. Nghi do trạng thái container MySQL, chưa xác minh nguyên nhân.

## Thiết kế
- N3 `shell.rs`: `check_scope(&Bson) -> Result<(), String>` (thêm), gọi ở nhánh thẻ của `resolve` trước `into_canonical_extjson`; `Parser::typed_name(at) -> &str` (thêm), chỉ dùng trong 4 câu lỗi.
- N3 `command.rs`: `extjson_error(&extjson::de::Error) -> String` và hằng `SCOPE_NOT_OBJECT` (thêm, `pub(super)`, shell và JSON dùng chung); `check` thêm điều kiện `$scope`. `translate`: tìm khoá trùng, `call.fail`, rồi `m.extend(options)`.
- N4 `commit.rs`: `JsonValue`, `JsonDoc`, `JsonVisitor`, `TagMap<A>` theo plan; `parse_doc` đọc `JsonDoc`; `shell::is_tag_key` thành `pub(super)`. Vì sao: `Document` của `bson` bỏ khoá đã đọc khi gặp khoá thẻ.

## Kết quả

### Task
- N3: xong. N4: xong. Không thêm crate, không sửa test hay golden, không đặt `S3B_UPDATE_GOLDEN`.
- File sửa lượt này: `rust/src/drivers/mongodb/{shell,command,commit}.rs`.

### Test đỏ -> xanh: 23/23
- N3: 9/9 (8 `--lib`, `rg_n2_01` của golden). N4 và 3b: 14/14 (10 `--lib`, 4 DB).
- `save_path_rejects_scope_that_is_not_an_object` (3a), `rg_n3_*`, `rg_n4_*` vẫn xanh. `--lib drivers::mongodb` 220/220.
- `cargo test --workspace --no-fail-fast` (`S3B_REQUIRE_DB=1`): 2175 PASS, 1 FAIL (V1), 6 ignored.

### s3b-check verify --only rust --require-db
| Kiểm tra | Kết quả |
|---|---|
| FFI an toàn | PASS |
| cargo fmt | PASS |
| cargo clippy | PASS |
| cargo build (DLL) | PASS |
| cargo test | FAIL (V1) |
| File Rust đổi có test | CẢNH BÁO: `bench_alloc.rs`, `lib.rs` (từ N1) |
| Test cũ không bị sửa | CẢNH BÁO: test FE và `unit/drivers/mongodb/{command,shell}.rs` do tester sửa |

Không sửa code sau lần `verify` này.

### Hiệu năng (`mongo_parse_mem`)
| Lệnh | Đỉnh trước/sau N3 | Thời gian trước (2 lần) | Sau (3 lần) |
|---|---|---|---|
| mongosh 4,40 MB | 123,1 / 123,1 MB | 57,0; 55,2 ms | 73,8; 55,9; 60,8 ms |
| JSON 5,33 MB | 124,0 / 124,0 MB | 133,8; 130,9 ms | 176,6; 131,6; 126,2 ms |

Trung vị JSON không tăng. Lần đầu sau biên dịch cao ở cả hai lệnh (nhiễu máy).

### Đã rà lại
- 3/3 file sửa lượt này. `visit_map` 49 dòng (giới hạn 50). Không thấy lỗi.

### DB thật
- MongoDB 8.0.38 (standalone và replica set): `mongo_commit` 18/18, không skip; các test MongoDB khác trong lượt `--workspace` đều qua.

### Hàm đã sửa
- `shell.rs`: `check_scope` (mới), `Parser::typed_name` (mới): tên trong câu lỗi giữ cả chữ ngoài ASCII; `Parser::command`, `Parser::word` dùng nó; `resolve` từ chối `$scope` không phải object và dùng `extjson_error`; `translate` từ chối `aggregate`/`pipeline`/`create` trong tuỳ chọn; `is_tag_key` thành `pub(super)`.
- `command.rs`: `to_document` từ chối `$code` kèm `$scope` không phải object; `extjson_error` (mới): ký tự ObjectId sai là ký tự thật.
- `commit.rs`: `parse_doc` đọc qua `JsonDoc`; object chỉ là giá trị thẻ khi khoá đầu là khoá thẻ, còn lại giữ đủ khoá đúng thứ tự.

### API cho Go
- Không đổi `method`, JSON request/response, mã lỗi, chữ ký export. Go không phải sửa.
- Chỉ đổi nội dung câu lỗi lệnh: `$scope must be an object`; `<method>: unsupported option <khoá>; it is already set by the call`; tên và ký tự nhiều byte in đúng như gõ.
- Commit tab Data: document có khoá kiểu thẻ đứng sau khoá thường nay lưu đủ khoá.

### Dòng chưa có test
- Commit với JSON lồng quá 128 cấp: dựa vào giới hạn đệ quy của `serde_json` (`visit_map`, `visit_seq` đi qua nó), chưa có test riêng.

### Test cần tester xem
- V1.

### Log đã đọc
- 007-rust-native.md, 008-rust-tester.md, 009-rust-tester.md.
