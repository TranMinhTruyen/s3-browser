# Plan SP-21/mongo_shell_syntax (R7, Q10, Q47)

- Thứ tự: branch 6/9. Đã tách từ `origin/SP-21/release` 7d4f6fd (gồm branch 1–5).
- Hợp đồng dùng: `plan.md` §4.1.4 (cú pháp, kiểu số, dạng lỗi), §4.1.5 (đường request sau N13). Không đổi JSON request/response của `execute`.
- Câu trả lời liên quan: Q10=B (Rust dịch `db.<collection>.<method>(...)` sang lệnh runCommand; planner quyết: giữ JSON runCommand song song, tập method, parse đối số ở Rust, lỗi cú pháp); Q47 (sửa `-7` → Int64 ở đường JSON tại branch này → N20).
- Đối chiếu code 7d4f6fd: `rust/src/drivers/mongodb/command.rs` không đổi từ khi viết plan; vị trí: `HINT` :67, `parse` :70-115 (đọc `into_iter::<Document>()` :84), `build` :118-139, `syntax_message` :143-159 (tính `base_line`/`base_col` :150-152), `to_raw` :165-190, module test `#[path]` :193-195. `mod.rs` khai báo `pub mod command;` :42 (danh sách module :42-48). `actor.rs` (N13) và `ejson.rs` (N15 canonical) đã đổi nhưng branch này không chạm. `commit.rs` (branch 4) tự đọc JSON (`serde_json::from_str`), không gọi `command`.

## Thứ tự chạy
- Tuần tự toàn bộ: N8 (rust-native) → N20 (rust-native) → rust-tester (case N8 + N20, RG) → verifier → code-reviewer. Không có task B/F nên không sinh bindings. N8 và N20 cùng sửa `parse` trong `command.rs` nên không song song; N20 sau N8 vì dựa vào việc N8 đã chặn mọi lệnh không bắt đầu bằng `{` trước đường JSON.

## Task native (rust-native)

### N8: Dịch cú pháp mongosh sang lệnh runCommand (R7, Q10)
- Mục tiêu: tab SQL MongoDB chạy được `db.users.find({age: {$gt: 30}}).sort({name: 1}).limit(10)` và các method ở bảng dưới, song song với lệnh JSON hiện có.
- File:
  - `rust/src/drivers/mongodb/shell.rs` (tạo: tokenizer + parser literal JS + bảng dịch method; thuần, không chạm mạng)
  - `rust/src/drivers/mongodb/command.rs` (sửa: `parse` rẽ nhánh, `HINT`)
  - `rust/src/drivers/mongodb/mod.rs` (sửa: `mod shell;`)
- Bước thực hiện:
  1. `command.rs` `parse` (:70-115): sau khi bỏ khoảng trắng/`;` (:75), ký tự đầu của `rest`:
     - `{` → đường JSON (:84-90; N20 đổi phần đọc số).
     - bắt đầu bằng định danh `db` theo sau là `.` (bỏ khoảng trắng giữa) → `shell::parse_one(rest) -> Result<(serde_json::Value /*lệnh EJSON*/, usize /*byte đã dùng*/), ShellError { offset: usize, reason: String }>`; thành công → `Bson::try_from(value)`: `Bson::Document(doc)` → `build(rest[..used].trim(), doc)`; lỗi `try_from` → lỗi tại đầu lệnh với lý do là chữ lỗi của `bson`; `Command.text` là đoạn mongosh người dùng gõ.
     - ký tự khác (kể cả `[`, số, chuỗi, định danh khác `db`) → lỗi lý do `expected a JSON document or a db.<collection>.<method>(...) call` tại đầu lệnh.
     Mọi lỗi (JSON, shell, `try_from`) theo đúng dạng `plan.md` §4.1.4: `invalid command: <lý do> at line L column C (<HINT>)`. Tách phần tính dòng/cột của `syntax_message` (:150-152) thành `fn line_col(text: &str, byte: usize) -> (usize, usize)` (cột đếm theo byte như hiện tại, `byte` luôn là ranh giới ký tự) và `fn invalid(text: &str, byte: usize, reason: &str) -> String`; `syntax_message` giữ cách cộng vị trí của `serde_json` và gọi `invalid`. Vị trí lỗi shell (`ShellError.offset`, byte tính từ đầu `rest`, cộng `pos` khi đổi ra toàn văn bản): token gây lỗi (ký tự lạ; tên method lạ; tên hàm lạ; dấu `.` của chuỗi `.sort` sai chỗ; `(` của lời gọi có đối số sai số lượng/kiểu), dấu nháy mở của chuỗi không đóng, hết văn bản (`rest.len()`) khi thiếu `)`/`}`/`]`. Tên method (kể cả method chuỗi `.sort`, `.limit`...) không có `(` theo sau → lỗi cú pháp `expected '('` tại token kế tiếp hoặc hết văn bản, không panic (panic làm chết connection actor).
  2. `HINT` (:67) đổi thành `a command is a JSON document such as {"find": "users"} or a shell call such as db.users.find({})`.
  3. `shell.rs` tokenizer: định danh (`[A-Za-z_$][A-Za-z0-9_$]*`), số (nguyên, thập phân, mũ, dấu `-`/`+` đứng trước), chuỗi `'...'`/`"..."` (escape `\\ \' \" \n \r \t \uXXXX`), regex `/.../flags` (chỉ ở vị trí giá trị), dấu `. , : ( ) [ ] { }`, chú thích `//...` và `/* ... */` bỏ qua.
  4. Parser literal → `serde_json::Value` dạng Extended JSON v2 canonical:
     - object `{ k: v, 'k': v, "k": v, $k: v, }` (cho dấu phẩy cuối), giữ thứ tự khoá; array `[...]` (cho dấu phẩy cuối).
     - số: đọc literal bằng `str::parse::<f64>()`; giá trị nguyên (`fract() == 0`), trong `[i32::MIN, i32::MAX]` và không phải `-0.0` → `{"$numberInt": "<v as i32>"}` (vậy `7`, `-7`, `7.0`, `1e3` là Int32); còn lại → `{"$numberDouble": "<format!("{v:?}")>"}` (luật js-bson của mongosh; `3000000000` là Double).
     - `true`, `false`, `null`; chuỗi → JSON string; regex `/p/f` → `{"$regularExpression": {"pattern": p, "options": f}}`.
     - hàm: `ObjectId("hex")` → `{"$oid": hex}`; `ISODate("…")`, `new Date("…")` → `{"$date": {"$numberLong": ms}}` (parse RFC 3339; `new Date()` không đối số → thời điểm hiện tại); `NumberLong(n|"n")`, `Long(...)` → `{"$numberLong": "n"}` (số trơn ngoài ±(2^53-1) → lỗi vì đã mất chính xác khi đọc, phải viết dạng chuỗi `NumberLong("9007199254740993")`); `NumberInt(n)`, `Int32(n)` → `{"$numberInt": "n"}`; `NumberDecimal("x")`, `Decimal128("x")` → `{"$numberDecimal": "x"}`; `UUID("…")` → `{"$uuid": "…"}`; `Double(x)` → `{"$numberDouble": "x"}`. Tên hàm khác → lỗi `unsupported function <name>`.
     - object do người dùng viết dạng Extended JSON (`{"$oid": "..."}`, `{$date: ...}`, `{$numberLong: "5"}`) giữ nguyên để `Bson::try_from` đổi kiểu (16 khoá `$oid`…`$undefined`). Ngoại lệ của luật số: số trơn là giá trị của `$minKey`, `$maxKey`, `$date` và của `t`/`i` trong `$timestamp` giữ là số JSON, không bọc `$numberInt`/`$numberDouble` (`Bson::try_from` không nhận thẻ ở đó); `{$date: {$numberLong: "…"}}` giữ nguyên. Dán document từ chế độ JSON: giá trị có thẻ giữ kiểu; số trơn theo luật số ở trên (Int64 lớn thành Double, rủi ro #41) — ghi điều này trong doc `//!` của `shell.rs`.
  5. Bảng dịch (`c` = tên collection; `f` = filter, mặc định `{}`; tuỳ chọn không có thì không thêm khoá):

     | Cú pháp | Lệnh runCommand |
     |---|---|
     | `db.c.find(f?, projection?)` + chuỗi `.sort(d)`, `.limit(n)`, `.skip(n)`, `.projection(d)`, `.batchSize(n)` (thứ tự tuỳ ý, mỗi cái tối đa một lần) | `{"find": c, "filter": f, "projection": p, "sort": d, "limit": n, "skip": n, "batchSize": n}` |
     | `db.c.findOne(f?, projection?)` | `{"find": c, "filter": f, "projection": p, "limit": 1, "singleBatch": true}` |
     | `db.c.aggregate([stages], options?)` | `{"aggregate": c, "pipeline": [...], "cursor": {}}` + các khoá của `options` (không ghi đè `aggregate`/`pipeline`) |
     | `db.c.countDocuments(f?)` | `{"count": c, "query": f}` |
     | `db.c.estimatedDocumentCount()` | `{"count": c}` |
     | `db.c.distinct("field", f?)` | `{"distinct": c, "key": field, "query": f}` |
     | `db.c.insertOne(doc)` / `insertMany([docs])` | `{"insert": c, "documents": [...]}` |
     | `db.c.updateOne(f, u, options?)` / `updateMany` / `replaceOne(f, doc, options?)` | `{"update": c, "updates": [{"q": f, "u": u, "multi": false/true/false}]}` + `upsert`, `arrayFilters`, `collation`, `hint` từ `options` vào phần tử `updates[0]` |
     | `db.c.deleteOne(f)` / `deleteMany(f)` | `{"delete": c, "deletes": [{"q": f, "limit": 1/0}]}` |
     | `db.c.drop()` | `{"drop": c}` |
     | `db.getCollection("c")` | thay cho `db.c` ở mọi dòng trên |
     | `db.runCommand(doc)` | `doc` |
     | `db.getCollectionNames()` | `{"listCollections": 1, "nameOnly": true}` |
     | `db.createCollection("c", options?)` | `{"create": c}` + khoá của `options` |
     | `db.dropDatabase()` | `{"dropDatabase": 1}` |

     Tên collection: các định danh nối bằng `.` sau `db.` cho tới định danh cuối đứng ngay trước `(` (đó là method), ví dụ `db.system.users.find()` → `c = "system.users"`. Kiểm đối số: thiếu đối số bắt buộc / thừa / sai kiểu (filter không phải object, pipeline không phải array, `limit`/`skip`/`batchSize` không phải `$numberInt` hoặc `$numberLong`) → lý do `<method>: <mô tả>`; method không có trong bảng → `unsupported method <name>; supported: find, findOne, aggregate, countDocuments, estimatedDocumentCount, distinct, insertOne, insertMany, updateOne, updateMany, replaceOne, deleteOne, deleteMany, drop`. Chuỗi `.sort()...` sau method khác `find` → lỗi `<chain> is only supported after find()`.

     Luật riêng (lỗi báo tại `(` như lỗi đối số khác):
     - `updateOne`/`updateMany`: `u` là object thì khoá đầu phải bắt đầu bằng `$`, kể cả `{}` cũng lỗi `update document requires update operators such as $set` (lệnh `update` thô hiểu document thường là thay thế cả document). `replaceOne`: khoá đầu không được bắt đầu bằng `$` → `replacement document must not contain update operators`; `{}` hợp lệ. `u` là mảng (pipeline) không xét luật này.
     - `options` của ba method trên có khoá ngoài `upsert`, `arrayFilters`, `collation`, `hint` → lỗi `unsupported option <k>; supported: upsert, arrayFilters, collation, hint`, không bỏ im lặng. Cần `sort`/`writeConcern` thì dùng `db.runCommand(...)` hoặc JSON.
     - `getCollection` chỉ nhận ngay sau `db`; `db.x.getCollection("y")` → lỗi `unsupported method getCollection; …` tại tên method.
  6. Kết thúc một lệnh: sau `)` cuối của chuỗi gọi; phần còn lại phải bắt đầu bằng khoảng trắng, `;`, hết văn bản hoặc lệnh mới (`{`/`db`). Lệnh đứng trước lỗi vẫn chạy như đường JSON (`Parsed.commands` + `error`).
- Dùng lại: `build`, `Kind`, `Parsed`, `ParseError`, `to_raw` của `command.rs`; `Bson::try_from(serde_json::Value)` của crate `bson` 2.15.0 (đã xác nhận, `plan.md` §3 quyết định N20, rủi ro #5); `serde_json::Map` giữ thứ tự khoá (rủi ro #39), parser shell dựng object bằng `serde_json::Map` theo thứ tự gõ. Không thêm crate.
- Hiệu năng: parser một lượt O(n) trên văn bản người dùng gõ; không chạm đường đọc dòng. Đệ quy của parser literal giới hạn độ sâu 128 (cùng giới hạn của `serde_json`), vượt → lý do `recursion limit exceeded`, không tràn stack.
- Hành vi cũ phải giữ: mọi lệnh JSON runCommand, `$db`, nhiều lệnh nối nhau, lệnh trước lỗi vẫn chạy, `batchSize` tự thêm (RG-N8-01, RG-N8-02).
- Không được làm: không đổi `actor.rs`, `ejson.rs`, `commit.rs`; không hỗ trợ biến, hàm JS, `use <db>`, `show ...`, `it`, `getSiblingDB` (ngoài phạm vi Q10); không thêm crate parser JS; không đổi phần đọc số của đường JSON (thuộc N20).
- Tiêu chí xong: unit test: mỗi dòng bảng dịch → document đúng thứ tự khoá và kiểu BSON (`Int32` cho `1`, `-7`, `7.0`; `Double` cho `1.5`, `3000000000`, `-0.0`; `ObjectId`, `DateTime`, `Int64`, `Decimal128`, `Regex`, `Binary` UUID); lỗi `db.c.fooBar({})` ở dòng 3 sau `{"ping": 1}` → `Parsed.commands` có 1 lệnh `ping`, lỗi `invalid command: unsupported method fooBar; supported: … at line 3 column 6 (<HINT mới>)` (cột của `fooBar`); chuỗi 300 `[` lồng → lỗi, không panic; Docker mongo: `db.c.insertOne({a: 1})` rồi `db.c.find({a: 1})` trả 1 document có `"a": {"$numberInt": "1"}`.

### N20: Đường JSON runCommand giữ Int32 cho số nguyên âm (Q47)
- Mục tiêu: tab SQL MongoDB, lệnh JSON như `{"insert": "c", "documents": [{"n": -7}]}` lưu `n` kiểu Int32 như `7` (Q47); luật số đủ ở `plan.md` §4.1.4.
- File:
  - `rust/src/drivers/mongodb/command.rs` (sửa)
- Bước thực hiện:
  1. `parse`, nhánh `{` (:84-90): đọc `serde_json::Deserializer::from_str(rest).into_iter::<serde_json::Value>()`. `Some(Ok(value))` → `used = stream.byte_offset()` → `to_document(value)` → `build(rest[..used].trim(), doc)`. `Some(Err(e))` → `syntax_message(text, pos, &e)` như cũ (lỗi cú pháp JSON, EOF, `recursion limit exceeded` vẫn do `serde_json` báo cùng vị trí).
  2. Hàm mới `fn to_document(value: serde_json::Value) -> Result<Document, String>` (lý do lỗi, chưa có vị trí):
     - Duyệt `value` (đệ quy, độ sâu đã bị `serde_json` giới hạn 128): gặp `Number` mà `is_u64()` và `as_i64()` là `None` → lý do `cannot represent <n> as a 64-bit signed integer` (giữ hành vi cũ: 2^63..2^64-1 bị từ chối, không thành Double).
     - `Bson::try_from(value)`: `Ok(Bson::Document(doc))` → `Ok(doc)`; `Ok(_)` (object toàn khoá EJSON như `{"$oid": "…"}` ở gốc) → lý do `a command must be a document, not an extended JSON value`; `Err(e)` → lý do `e.to_string()`.
  3. Lỗi của `to_document` → `invalid(text, pos, &reason)` (vị trí = đầu lệnh, rủi ro #40); lệnh trước đó vẫn ở `Parsed.commands`.
  4. Cập nhật doc `//!` đầu file (:1-18): thêm cú pháp mongosh (N8) và luật số của §4.1.4; bỏ câu nói `Document` đọc trực tiếp bằng `serde_json::Deserializer` (nay đọc `Value`).
- Dùng lại: `syntax_message`, `line_col`/`invalid` (N8 bước 1), `build`; `Bson::try_from` (`plan.md` §3).
- Hiệu năng: thêm một lớp `Value` trung gian và một lượt duyệt số, O(n) trên văn bản người dùng gõ; bộ nhớ tạm lúc parse cao hơn nhiều lần kích thước lệnh, tăng tuyến tính. Đo ở review vòng 1 (P1), `insertMany` toàn số nguyên: đường mongosh 4,4 MB đạt đỉnh 491 MB, 835 ms; đường JSON 6,3 MB đạt đỉnh 262 MB, 401 ms. Chấp nhận, không sửa P1 trong branch này (muốn giảm phải cho parser dựng thẳng `Bson`, đổi kiểu trả về của `parse_one`). Không chạm đường đọc dòng.
- Hành vi cũ phải giữ: số dương, Double, `-0.0`, `1e3`, 2^64 (Double), mọi dạng EJSON, thứ tự khoá, khoá trùng lấy giá trị sau, `$db`, `batchSize` tự thêm, lỗi cú pháp có dòng/cột như cũ (RG-N20-01, RG-N20-02, RG-N8-01).
- Không được làm: không đổi `commit.rs` (FE gửi số có thẻ, `plan.md` §3); không sửa `Cargo.toml` (kể cả feature `preserve_order`); không đổi đường mongosh của N8.
- Phụ thuộc: N8.
- Tiêu chí xong: `parse(r#"{"ping": 1, "a": -7, "b": 7, "c": -2147483648, "d": -2147483649, "e": 3000000000, "f": 2.0}"#)` → `to_raw` cho `a` Int32(-7), `b` Int32(7), `c` Int32(i32::MIN), `d` Int64, `e` Int64, `f` Double, khoá theo đúng thứ tự gõ (`ping` đầu); `{"ping": 1, "big": 9223372036854775808}` → lỗi chứa `cannot represent`; Docker: chèn `{"_id": 1, "n": -7}` qua `execute` rồi `find` → document `"n": {"$numberInt": "-7"}`.

## Task backend (go-backend)
không có.

## Task frontend (react-frontend)
không có (gợi ý cú pháp mongosh ở branch `sql_editor_hints`).

## Test

### Case mới
Chuỗi document Rust trả so theo `plan.md` §4.1.6 (một dòng, không khoảng trắng, ví dụ `"n":{"$numberInt":"-7"}`); mẫu trong file này viết có khoảng trắng cho dễ đọc.

| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|
| N8 | rust-tester | `rust/tests/unit/drivers/mongodb/shell.rs` (tạo, nối bằng `#[path]` từ `shell.rs`), `rust/tests/unit/drivers/mongodb/command.rs` (thêm case) | mỗi dòng bảng dịch; literal: khoá không ngoặc/nháy đơn/`$`, dấu phẩy cuối, chú thích, escape chuỗi, số âm/mũ, mọi hàm ở bước 4, EJSON viết tay; `db.system.users.find()`; `getCollection`; trộn JSON và mongosh trong một văn bản; lỗi: ký tự lạ đầu lệnh, method lạ, hàm lạ, thiếu `)`, chuỗi không đóng, `.sort` sau `insertOne`, sai kiểu đối số — dòng/cột đúng; lệnh trước lỗi vẫn có trong `commands` |
| N8 | rust-tester | `rust/tests/mongo_shell.rs` (tạo; Docker, `S3B_REQUIRE_DB=1`) | insertOne/insertMany/find+sort+limit/findOne/countDocuments/distinct/updateOne upsert/deleteMany/aggregate/drop qua `execute` thật; `insertOne({n: -7, m: 3000000000})` → `find` ra `"n": {"$numberInt": "-7"}` và `m` là `$numberDouble` có giá trị 3000000000 (dạng canonical §4.1.6) |
| N20 | rust-tester | `rust/tests/unit/drivers/mongodb/command.rs` (thêm case) | tiêu chí xong N20; `{"$oid": "507f1f77bcf86cd799439011"}` ở gốc → lỗi `a command must be a document`; số âm trong mảng/document lồng (`{"insert": "c", "documents": [{"a": {"b": [-1]}}]}`) → Int32; `{"$numberLong": "-7"}` → Int64, `{"$numberInt": "-7"}` → Int32 |
| N20 | rust-tester | `rust/tests/mongo.rs` (thêm case, Docker) | `{"insert": "c", "documents": [{"_id": 1, "n": -7, "e": 3000000000}]}` rồi `{"find": "c"}` → `"n": {"$numberInt": "-7"}`, `"e": {"$numberLong": "3000000000"}` |

### Test hồi quy
| Mã | Tester | Đối tượng (qua nơi gọi) | Chuẩn bị | Thao tác (hành vi cũ) | Mong đợi cũ |
|---|---|---|---|---|---|
| RG-N8-01 | rust-tester | `command::parse` | — | `{"find":"u"} ; {"ping":1}`; `{"listDatabases":1,"$db":"admin"}`; `{"find":"u"} {bad` | 2 lệnh Find/Plain; `db = Some("admin")` và `$db` bị gỡ; 1 lệnh + lỗi bắt đầu `invalid command: `, chứa `at line 1 column 15 `, kết thúc bằng HINT mới |
| RG-N8-02 | rust-tester | `execute` MongoDB qua `dispatch::ask` (§4.1.5) | Docker mongo, collection 25.000 document | `{"find": "c"}` rồi `fetch` | trang đầu 10.000 dòng một cột `document`, `fetch` tiếp như cũ |
| RG-N20-01 | rust-tester | `command::parse` → `Command::to_raw` | — | các case cũ của `rust/tests/unit/drivers/mongodb/command.rs`: `extended_json_values_become_their_bson_types`, `duplicate_keys_last_value_wins`, `to_raw_is_idempotent_and_keeps_the_command_name_first`, `integers_beyond_i64_are_never_truncated`, `invalid_extended_json_value_is_a_syntax_error`, `deep_nesting_is_rejected_with_recursion_limit_exceeded`, `unterminated_and_truncated_commands` | assert cũ giữ nguyên (đủ 11 kiểu EJSON; giá trị sau thắng; tên lệnh đầu; 2^63 lỗi `cannot represent`, 2^64 Double; lỗi bắt đầu `invalid command: ` và kết thúc bằng HINT mới) |
| RG-N20-02 | rust-tester | `execute` MongoDB qua `dispatch::ask` | Docker mongo | `{"insert": "c", "documents": [{"_id": 1, "p": 7, "d": 1.5, "l": {"$numberLong": "5"}, "at": {"$date": "2024-01-02T03:04:05.678Z"}}]}` rồi `{"find": "c", "filter": {"_id": 1}}` | `n = 1`; document `"p": {"$numberInt": "7"}`, `"d": {"$numberDouble": "1.5"}`, `"l": {"$numberLong": "5"}`, `"at": {"$date": {"$numberLong": "1704164645678"}}` |

- Test cũ phải pass nguyên trạng: `rust/tests/unit/drivers/mongodb/{actor,ejson,commit,schema}.rs`, `rust/tests/mongo_commit.rs`, `rust/tests/mongo_schema.rs`, `rust/tests/mongo_tls.rs`; `rust/tests/mongo.rs` trừ mục dưới.
- Test cũ được phép sửa theo plan (`rust/tests/unit/drivers/mongodb/command.rs` trừ khi ghi file khác):
  - Chuỗi `HINT` trong hằng `HINT` của test (:182) → chuỗi mới (Q10); assert `expected value at line 1 column 10/36/13` chỉ đổi phần HINT.
  - `root_scalars_and_garbage_are_errors`: bỏ `"db.users.find()"` khỏi danh sách (nay hợp lệ, Q10), thêm case riêng mong lệnh `find` collection `users`.
  - `root_array_is_not_a_command`: assert chứa `invalid type: sequence` → chứa `expected a JSON document or a db.<collection>.<method>(...) call` (Q10, N8 bước 1).
  - `numbers_become_int32_int64_or_double`: `d` (`-2147483647`) Int64 → Int32 và bỏ chú thích "số âm luôn thành int64" (Q47).
  - `known_limit_negative_integers_are_int64`: `a` (`-1`) Int64 → Int32, đổi tên thành `negative_integers_in_i32_are_int32`, bỏ doc "GIỚI HẠN ĐÃ BIẾT" (Q47).
  - `rust/tests/mongo.rs`: case nào chèn số nguyên âm trơn qua JSON `execute` và mong `$numberLong` → mong `$numberInt` (Q47); rust-tester ghi tên case vào log.

## Checklist verifier
- [ ] coverage include: không có file FE.
- [ ] `cargo test` (unit) + Docker `S3B_REQUIRE_DB=1 cargo test --test mongo_shell --test mongo --test mongo_commit --test mongo_schema` tuần tự, 0 skip (cần container `mongo` và `mongo-rs`, profile `db`).
- [ ] Trong lần chạy trên có test cho luật bổ sung sau review vòng 1 (B1–B6): unit `shell.rs` đủ B1–B6, gồm test cắt văn bản ở mọi ranh giới ký tự không panic; Docker `mongo_shell.rs`: `updateOne` thiếu toán tử thì lỗi và document giữ nguyên, sau `db.c.find().sort` connection vẫn chạy `{"ping": 1}`.
- [ ] `cargo clippy` không cảnh báo mới; `rust/Cargo.toml`, `rust/Cargo.lock` không đổi.

## Verify Playwright
- Kịch bản: [verify/mongo_shell_syntax/scenario.md](../verify/mongo_shell_syntax/scenario.md), spec `verify/mongo_shell_syntax/verify.spec.mts`; case VF-MSS-01..04 (auto-ui); Docker profile `db` (container `s3b-test-mongo`).

## Checklist review
- [ ] bất biến: đường JSON giữ mọi hành vi ngoài kiểu số âm trong i32 (Q47); parser shell không panic với mọi chuỗi (không `unwrap` trên chỉ số byte, cắt theo ranh giới ký tự, độ sâu ≤ 128); mọi lỗi theo dạng §4.1.4 có dòng/cột.
- [ ] bất biến: đường mongosh không âm thầm đổi ý người dùng: update/replace đúng luật toán tử `$` (B1), tuỳ chọn lạ báo lỗi (B3), `getCollection` chỉ ngay sau `db` (B6), `NumberLong` không làm tròn (B5); method thiếu `(` là lỗi cú pháp (B2); 16 khoá EJSON viết tay cho cùng kiểu ở hai đường (B4).
- [ ] hành vi cũ phải đọc lại: RG-N8-01..02, RG-N20-01..02.
- [ ] rủi ro: luật số mongosh (theo giá trị, `7.0` → Int32, `3000000000` → Double) khác đường JSON (`3000000000` → Int64) — đúng §4.1.4; `countDocuments` dịch sang lệnh `count` (không tính chính xác trên sharded orphan — chấp nhận, ghi doc comment); thứ tự khoá dựa vào `preserve_order` (rủi ro #39); vị trí lỗi EJSON về đầu lệnh (rủi ro #40).
- [ ] không được đổi: `actor.rs`, `ejson.rs`, `commit.rs`, `schema.rs` của `mongodb`, `rust/src/protocol/**`, `Cargo.toml`, Go, FE.

## Tiêu chí xong của branch
- [ ] Tab SQL MongoDB: gõ các lệnh ở bảng dịch chạy đúng, kết quả như lệnh JSON tương ứng.
- [ ] Lệnh JSON runCommand cũ chạy như trước; gõ sai thấy lỗi có dòng/cột và gợi ý cả hai cú pháp.
- [ ] Q47: chèn `-7` bằng JSON runCommand hoặc mongosh → Tree tab SQL hiện kiểu `Int32`; `3000000000` qua JSON → `Int64`, qua mongosh → `Double`.
