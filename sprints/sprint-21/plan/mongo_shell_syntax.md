# Plan SP-21/mongo_shell_syntax (R7, Q10)

- Thứ tự: branch 6/9. Tách từ `origin/SP-21/release` sau khi PR `SP-21/query_file_types` đã merge (Q2).
- Hợp đồng dùng: `plan.md` §4.1.4 (cú pháp mongosh được nhận). Không đổi JSON request/response của `execute`.
- Câu trả lời liên quan: Q10=B (Rust dịch `db.<collection>.<method>(...)` sang lệnh runCommand; planner quyết: giữ JSON runCommand song song, tập method, parse đối số ở Rust, lỗi cú pháp).

## Task native (rust-native)

### N8: Dịch cú pháp mongosh sang lệnh runCommand (R7, Q10)
- Mục tiêu: tab SQL MongoDB chạy được `db.users.find({age: {$gt: 30}}).sort({name: 1}).limit(10)` và các method ở bảng dưới, song song với lệnh JSON hiện có.
- File:
  - `rust/src/drivers/mongodb/shell.rs` (tạo: tokenizer + parser literal JS + bảng dịch method; thuần, không chạm mạng)
  - `rust/src/drivers/mongodb/command.rs` (sửa: `parse` rẽ nhánh, `HINT`)
  - `rust/src/drivers/mongodb/mod.rs` (sửa: `mod shell;`)
- Bước thực hiện:
  1. `command.rs` `parse`: sau khi bỏ khoảng trắng/`;`, ký tự đầu của `rest`:
     - `{` → đường JSON hiện tại (không đổi).
     - bắt đầu bằng định danh `db` theo sau là `.` (bỏ khoảng trắng giữa) → `shell::parse_one(rest) -> Result<(serde_json::Value /*lệnh EJSON*/, usize /*byte đã dùng*/), ShellError { offset: usize, reason: String }>`; thành công → `Bson::try_from(value)` lấy `Document` (lỗi → lỗi cú pháp tại đầu lệnh), rồi `build(rest[..used].trim(), doc)`; `Command.text` là đoạn mongosh người dùng gõ.
     - ký tự khác → lỗi `invalid command: expected a JSON document or a db.<collection>.<method>(...) call at line L column C (<HINT>)`.
     Lỗi của shell đổi `offset` (byte trong `rest`) thành dòng/cột trong toàn văn bản theo đúng cách `syntax_message` đang tính `base_line`/`base_col`; tách phần tính dòng/cột thành hàm `line_col(text, byte) -> (usize, usize)` dùng chung cho hai đường.
  2. `HINT` đổi thành `a command is a JSON document such as {"find": "users"} or a shell call such as db.users.find({})`.
  3. `shell.rs` tokenizer: định danh (`[A-Za-z_$][A-Za-z0-9_$]*`), số (nguyên, thập phân, mũ, dấu `-`/`+` đứng trước), chuỗi `'...'`/`"..."` (escape `\\ \' \" \n \r \t \uXXXX`), regex `/.../flags` (chỉ ở vị trí giá trị), dấu `. , : ( ) [ ] { }`, chú thích `//...` và `/* ... */` bỏ qua.
  4. Parser literal → `serde_json::Value` dạng Extended JSON v2 canonical:
     - object `{ k: v, 'k': v, "k": v, $k: v, }` (cho dấu phẩy cuối), giữ thứ tự khoá; array `[...]` (cho dấu phẩy cuối).
     - số nguyên trong khoảng i32 → `{"$numberInt": "n"}`; số khác → `{"$numberDouble": "x"}` (giống mongosh).
     - `true`, `false`, `null`; chuỗi → JSON string; regex `/p/f` → `{"$regularExpression": {"pattern": p, "options": f}}`.
     - hàm: `ObjectId("hex")` → `{"$oid": hex}`; `ISODate("…")`, `new Date("…")` → `{"$date": {"$numberLong": ms}}` (parse RFC 3339; `new Date()` không đối số → thời điểm hiện tại); `NumberLong(n|"n")`, `Long(...)` → `{"$numberLong": "n"}`; `NumberInt(n)`, `Int32(n)` → `{"$numberInt": "n"}`; `NumberDecimal("x")`, `Decimal128("x")` → `{"$numberDecimal": "x"}`; `UUID("…")` → `{"$uuid": "…"}`; `Double(x)` → `{"$numberDouble": "x"}`. Tên hàm khác → lỗi `unsupported function <name>`.
     - object do người dùng viết dạng Extended JSON (`{"$oid": "..."}`, `{$date: ...}`) giữ nguyên để `Bson::try_from` đổi kiểu — dán lại được giá trị app hiển thị.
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

     Tên collection: các định danh nối bằng `.` sau `db.` cho tới định danh cuối đứng ngay trước `(` (đó là method), ví dụ `db.system.users.find()` → `c = "system.users"`. Kiểm đối số: thiếu đối số bắt buộc / thừa / sai kiểu (filter không phải object, pipeline không phải array, `limit` không phải số nguyên) → lỗi `<method>: <mô tả>`; method không có trong bảng → `unsupported method <name>; supported: find, findOne, aggregate, countDocuments, estimatedDocumentCount, distinct, insertOne, insertMany, updateOne, updateMany, replaceOne, deleteOne, deleteMany, drop`. Chuỗi `.sort()...` sau method khác `find` → lỗi `<chain> is only supported after find()`.
  6. Kết thúc một lệnh: sau `)` cuối của chuỗi gọi; phần còn lại phải bắt đầu bằng khoảng trắng, `;`, hết văn bản hoặc lệnh mới (`{`/`db`). Lệnh đứng trước lỗi vẫn chạy như đường JSON (`Parsed.commands` + `error`).
- Dùng lại: `build`, `Kind`, `Parsed`, `ParseError`, `to_raw` của `command.rs`; `Bson::try_from(serde_json::Value)` của crate `bson` ("converts from the input JSON as if it were MongoDB Extended JSON v2", docs.rs `bson::Bson`); không thêm crate. Hàm `Bson::try_from(serde_json::Value)` không có ở bản `bson` đang khoá trong `Cargo.lock` → dừng, báo planner.
- Hiệu năng: parser một lượt O(n) trên văn bản người dùng gõ; không chạm đường đọc dòng.
- Hành vi cũ phải giữ: mọi lệnh JSON runCommand, `$db`, nhiều lệnh nối nhau, lệnh trước lỗi vẫn chạy, `batchSize` tự thêm (RG-N8-01, RG-N8-02).
- Không được làm: không đổi `actor.rs`, `ejson.rs`; không hỗ trợ biến, hàm JS, `use <db>`, `show ...`, `it`, `getSiblingDB` (ngoài phạm vi Q10); không thêm crate parser JS.
- Phụ thuộc: không có.
- Tiêu chí xong: unit test: mỗi dòng bảng dịch → document đúng thứ tự khoá và kiểu BSON (`Int32` cho `1`, `Double` cho `1.5`, `ObjectId`, `DateTime`, `Int64`, `Decimal128`, `Regex`, `Binary` UUID); lỗi có dòng/cột đúng ở dòng thứ 3; Docker mongo: `db.c.insertOne({a: 1})` rồi `db.c.find({a: 1})` trả 1 document có `"a": 1`.

## Task backend (go-backend)
không có.

## Task frontend (react-frontend)
không có (gợi ý cú pháp mongosh ở branch `sql_editor_hints`).

## Test

### Case mới
| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|
| N8 | rust-tester | `rust/tests/unit/drivers/mongodb/shell.rs` (tạo, nối bằng `#[path]` từ `shell.rs`), `rust/tests/unit/drivers/mongodb/command.rs` (thêm case) | mỗi dòng bảng dịch; literal: khoá không ngoặc/nháy đơn/`$`, dấu phẩy cuối, chú thích, escape chuỗi, số âm/mũ, mọi hàm ở bước 4, EJSON viết tay; `db.system.users.find()`; `getCollection`; trộn JSON và mongosh trong một văn bản; lỗi: ký tự lạ đầu lệnh, method lạ, hàm lạ, thiếu `)`, chuỗi không đóng, `.sort` sau `insertOne`, sai kiểu đối số — dòng/cột đúng; lệnh trước lỗi vẫn có trong `commands` |
| N8 | rust-tester | `rust/tests/mongo_shell.rs` (Docker, `S3B_REQUIRE_DB=1`) | insertOne/insertMany/find+sort+limit/findOne/countDocuments/distinct/updateOne upsert/deleteMany/aggregate/drop qua `execute` thật |

### Test hồi quy
| Mã | Tester | Đối tượng (qua nơi gọi) | Chuẩn bị | Thao tác (hành vi cũ) | Mong đợi cũ |
|---|---|---|---|---|---|
| RG-N8-01 | rust-tester | `command::parse` | — | `{"find":"u"} ; {"ping":1}`; `{"listDatabases":1,"$db":"admin"}`; `{"find":"u"} {bad` | 2 lệnh Find/Plain; `db = Some("admin")` và `$db` bị gỡ; 1 lệnh + lỗi có dòng/cột |
| RG-N8-02 | rust-tester | `execute` MongoDB qua `drivers::request` | Docker mongo, collection 25.000 document | `{"find": "c"}` rồi `fetch` | trang đầu 10.000 dòng một cột `document`, `fetch` tiếp như cũ |

- Test cũ phải pass nguyên trạng: `rust/tests/unit/drivers/mongodb/{actor,ejson}.rs`, `rust/tests/mongo*.rs`.
- Test cũ được phép sửa theo plan: `rust/tests/unit/drivers/mongodb/command.rs`: assert chứa chuỗi `HINT` cũ (`a command is a JSON document such as {"find": "users"}`) → chuỗi mới (Q10); case đang mong `db.users.find()` là lỗi cú pháp → nay là lệnh `find` hợp lệ (Q10).

## Checklist verifier
- [ ] coverage include: không có file FE.
- [ ] `cargo test` (unit) + Docker `S3B_REQUIRE_DB=1 cargo test --test mongo_shell --test mongo` tuần tự, 0 skip.
- [ ] `cargo clippy` không cảnh báo mới; không thêm crate (`Cargo.toml` không đổi).

## Checklist review
- [ ] bất biến: đường JSON không đổi hành vi; parser không panic với mọi chuỗi (không `unwrap` trên chỉ số byte, cắt theo ranh giới ký tự); lỗi luôn có dòng/cột.
- [ ] hành vi cũ phải đọc lại: RG-N8-01..02.
- [ ] rủi ro: số nguyên mặc định Int32/Double khác JSON path (đúng mongosh); `countDocuments` dịch sang lệnh `count` (không tính chính xác trên sharded orphan — chấp nhận, ghi doc comment).
- [ ] không được đổi: `actor.rs`, `ejson.rs`, `rust/src/protocol/**`, Go, FE.

## Tiêu chí xong của branch
- [ ] Tab SQL MongoDB: gõ các lệnh ở bảng dịch chạy đúng, kết quả như lệnh JSON tương ứng.
- [ ] Lệnh JSON runCommand cũ chạy như trước; gõ sai thấy lỗi có dòng/cột và gợi ý cả hai cú pháp.
