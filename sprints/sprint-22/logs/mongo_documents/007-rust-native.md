# rust-native — SP-22/mongo_documents — N1, N2 — vòng 1 — 2026-12-22
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/006-rust-tester.md (cùng 005, 001)
- Tiếp tục từ: không có

## Cần xử lý
Không có việc chặn. Một khác biệt ở ca rìa của N2 nằm ở mục "Khác biệt còn lại"; N3 sẽ xoá nó.

## Thiết kế
- N1: `bench_alloc::reset_peak() -> usize` (đặt đỉnh = mức đang dùng, trả mức đó) và `peak() -> usize`, chỉ có khi bật feature `bench-alloc`; `lib.rs` chọn `GLOBAL` theo feature. Example `mongo_parse_mem` dùng `command::parse` + `to_raw(1000)`. `build` trả lý do trần, `finish` bọc bằng `invalid`. Dùng lại mimalloc, không thêm crate. Ước lượng +130 dòng.
- N2: `shell::parse_one(text) -> Res<(Document, usize)>` (sửa): vào lệnh `db.…`, ra document BSON, lỗi `ShellError`, thẻ sai báo ở offset 0 (theo plan). Parser: `value/array/object/regex/word/function -> Res<Bson>`, field `tags`; thêm `typed(&mut self, tag, s) -> Bson`, `is_tag_key(&str) -> bool`, `resolve(&mut Bson) -> Result<(), String>`; `tag_integer(tag, s) -> Option<i64>` và `float_integer(f64)` dùng chung cho `as_i64` và `plain_tag_numbers`; `command::finish` nhận `Document`. Vì sao: bỏ cây `serde_json::Value` trung gian; chỉ cây con mang thẻ viết tay đi vòng qua Extended JSON. Ước lượng +60/-50 dòng, 4 hàm mới.

## Kết quả

### Task
- N1: xong. N2: xong. N3: chưa làm (đúng yêu cầu, chờ tester xác nhận N2).
- File sửa: `rust/Cargo.toml` (feature `bench-alloc`, `[[example]]`), `rust/README.md`, `rust/src/lib.rs`, `rust/src/drivers/mongodb/command.rs`, `rust/src/drivers/mongodb/shell.rs`.
- File tạo: `rust/src/bench_alloc.rs`, `rust/examples/mongo_parse_mem/main.rs`. Không thêm crate.

### RAM (`mongo_parse_mem`, đỉnh byte xin cấp phát)
| Đường | Lệnh | Đỉnh trước | Đỉnh sau | Thời gian trước (2 lần) | Thời gian sau (2 lần) |
|---|---|---|---|---|---|
| mongosh `insertMany` | 4,40 MB (155555 document) | 253,2 MB | 123,1 MB | 351,8 / 344,0 ms | 70,1 / 70,2 ms |
| JSON | 5,33 MB | 124,0 MB | 124,0 MB | 164,5 / 173,7 ms | 144,7 / 147,4 ms |

- Đạt đích ≤ 200 MB. Số "trước" đo trên code gốc trước khi làm N2.
- "Trước" khác 491 MB của sprint-21: bộ đếm cộng byte xin cấp, không tính phần mimalloc làm tròn.

### Test đỏ → xanh
| Nhóm | Kết quả |
|---|---|
| `--lib mongodb::` (gồm 4 test C1, 2 test N2, hết E0308) | 193/193 PASS |
| `--test mongo_shell_golden` (RG-N2-01: 492 ca; RG-N2-03) | 2/2 PASS |
| RG-N2-02, DB thật, `S3B_REQUIRE_DB=1` (`mongo*`) | 120/120 PASS, 0 skip |
| Toàn bộ `cargo test` trong verify (`--require-db`) | 2145 PASS, 0 FAIL, 6 ignored (đo hiệu năng/chạy tay) |

### So sánh vi sai cũ/mới (ngoài repo)
- 1.500.000 lệnh sinh ngẫu nhiên (có lệnh cụt, byte lạ, chữ nhiều byte), so kết quả `command::parse` của code gốc với code mới.
- Lần 1 ra 91 khác biệt: Double subnormal (`5e-324`) trong cây con có thẻ thành số trơn, làm đổi câu lỗi và có một lệnh trước được nhận bị từ chối. Đã sửa trong `plain_tag_numbers`.
- Khác biệt chủ ý (C1): câu lỗi "empty command" và `"$db"` nay có dòng, cột.

### Khác biệt còn lại (4 ca, cả cũ và mới đều nhận)
- Chỉ khi `$scope` là giá trị không phải object nhưng bộ đọc biểu diễn bằng thẻ: `$scope: 1e300`, `$scope: /a/ig`. Cả hai bản đều coi thẻ là document thường; chỉ chuỗi bên trong khác: `"1e300"` thành `"1000…000.0"`, flags `"ig"` thành `"gi"`.
- Không sửa: phải viết nhánh riêng cho đầu vào vô nghĩa, và N3 bước 1 từ chối cả hai (`$scope must be an object`). Golden không có ca này.

### Ghi chú cho tester
- Log 001 nói `{$code: 'y', $scope: {}}` sẽ lỗi sau N2: thiết kế của plan (đổi ở cuối) vẫn nhận như cũ, so sánh vi sai không thấy khác ở dạng này.
- `limit({$numberInt: 5})` giữ nguyên câu lỗi cũ; `$scope` hình thẻ sai vẫn được nhận.

### Đã rà lại
- 7/7 file production đã đổi (đọc diff, đọc trọn file mới). Lỗi tự tìm thấy và đã sửa: ca Double subnormal ở trên.

### DB thật
- MongoDB (Docker, `s3b-test-mongo`, `s3b-test-mongo-rs`): PASS, không skip.

### Dòng chưa có test
- `shell.rs` `plain_tag_numbers`, nhánh `Value::Number` f64 (Double subnormal trong cây con có thẻ). Ca gợi ý: `db.c.deleteOne({$code: 'x', $scope: 5e-324})` được nhận như code gốc (đúng tới hết N2; N3 đổi thành lỗi); và `5e-324` nằm trong `$scope` là object thì giữ kiểu Double.
- `bench_alloc.rs`: công cụ đo sau feature, không vào DLL phát hành.

### Test cần tester xem
Không có.

### Hàm đã sửa
| Hàm | File | Hành vi |
|---|---|---|
| `parse_one` | `shell.rs` | Trả `Document`; chỉ đổi thẻ (`resolve`) khi lệnh có khoá thẻ viết tay; gốc không phải document thì lỗi ở offset 0 |
| `value`, `value_inner`, `object`, `array`, `regex`, `number`, `word`, `function`, `command`, `call` | `shell.rs` | Dựng thẳng `Bson`; hành vi không đổi |
| `typed`, `number_tag`, `is_tag_key`, `resolve`, `plain_tag_numbers`, `float_integer`, `tag_integer` (mới hoặc viết lại) | `shell.rs` | Đổi cây con có thẻ viết tay qua Extended JSON |
| `as_f64`, `as_i64`, `want`, `take_or`, `into_document`, `translate`, `find` | `shell.rs` | Nhận và trả `Bson`/`Document`; hành vi không đổi |
| `parse_json`, `parse_shell`, `finish`, `build` | `command.rs` | `finish` nhận `Document`; mọi lỗi `build` kèm dòng, cột |

### API cho Go
Không đổi `method`, JSON request/response, mã lỗi, event hay chữ ký export. Chỉ hai câu lỗi "empty command" và `"$db" must be a non-empty string` có thêm vị trí dòng, cột.

### s3b-check verify --only rust --require-db
| Kiểm tra | Kết quả |
|---|---|
| FFI an toàn | PASS |
| cargo fmt | PASS |
| cargo clippy | PASS |
| cargo build (DLL) | PASS |
| cargo test | PASS |
| File Rust đổi có test | CẢNH BÁO: `bench_alloc.rs`, `lib.rs` (công cụ đo sau feature) |
| Test cũ không bị sửa | CẢNH BÁO: file test do tester sửa (FE, `rust/tests/unit/drivers/mongodb/*`), rust-native không sửa test |

Kết luận tool: ĐẠT. `clippy` và `check` với `--all-targets --features bench-alloc` cũng sạch.
