# code-reviewer — SP-21/mongo_shell_syntax — N8, N20 — vòng 1 — 2026-12-14
- Trạng thái: XONG (CHƯA ĐẠT: B1, B2, B3, B4, B5)
- Phản hồi log: không có (vòng đầu, chạy bù sau khi mở PR #72)
## Cần xử lý

### B1 [critical, chặn] `updateOne` với document không có toán tử `$` ghi đè cả document
- Vị trí: [shell.rs:825-848](rust/src/drivers/mongodb/shell.rs#L825)
- Vấn đề: `u` được chuyển nguyên sang lệnh `update`. Với lệnh thô, `u` không có toán tử nghĩa là **thay thế**. mongosh chặn trường hợp này ở client, bản dịch thì không.
- Kịch bản (đã chạy lệnh runCommand mà `shell.rs` sinh ra trên `s3b-test-mongo`, database tạm đã xoá):
  - `db.c.updateOne({_id: 1}, {name: 'x'})` (quên `$set`): `{_id:1,a:1,keep:1}` thành `{_id:1,name:"x"}`, báo thành công.
  - `db.c.updateOne({_id: 3}, {})`: document chỉ còn `_id`.
  - mongosh thật báo `Update document requires atomic operators` cho cả hai.
  - Chiều ngược: `db.c.replaceOne({_id: 2}, {$set: {z: 1}})` chạy như update; mongosh báo `Replacement document must not contain atomic operators`.
- Phương án sửa: trong nhánh `updateOne/updateMany/replaceOne` của `translate`, **sau** ba lời gọi `call.want(...)` (giữ thứ tự để lỗi `argument 3 must be an object` hiện có không đổi), xét khoá đầu tiên của đối số 2 (cùng luật driver Node):
  ```rust
  if let Some(Value::Object(u)) = call.args.get(1) {
      let operators = u.keys().next().is_some_and(|k| k.starts_with('$'));
      if name == "replaceOne" && operators {
          return call.fail("replacement document must not contain update operators".to_owned());
      }
      if name != "replaceOne" && !operators {
          return call.fail("update document requires update operators such as $set".to_owned());
      }
  }
  ```
  `u` là mảng (pipeline) không bị xét. `replaceOne(f, {})` vẫn hợp lệ. Thêm comment vì sao: lệnh thô hiểu document thường là thay thế.
- Test cần thêm: unit `shell.rs`: `updateOne`/`updateMany` với `{name:'x'}` và `{}` ra lỗi; `replaceOne` với `{$set:..}` ra lỗi; pipeline và `replaceOne(f, {})` vẫn được. Docker `mongo_shell.rs`: sau lệnh `updateOne` lỗi, document giữ nguyên.
- Tiêu chí xong: hai lệnh đầu ở kịch bản trả lỗi có dòng/cột, document không đổi.
- Agent sửa: `rust-native` (+ `rust-tester`)

### B2 [high, chặn] `.sort`/`.limit`... thiếu `(` làm panic và chết connection
- Vị trí: [shell.rs:239-243](rust/src/drivers/mongodb/shell.rs#L239), [shell.rs:261-263](rust/src/drivers/mongodb/shell.rs#L261)
- Vấn đề: vòng chuỗi gọi `self.call(name, at)` mà không kiểm `(`; `call` cộng `pos += 1` vô điều kiện. `pos` vượt cuối văn bản hoặc rơi vào giữa ký tự UTF-8, rồi `&self.s[self.pos..]` panic.
- Kịch bản (đã chạy code thật trong scratchpad):
  - `db.c.find().sort` (gõ dở rồi chạy): `start byte index 17 is out of bounds for string of length 16`.
  - `db.c.find().sort é`: `start byte index 18 is not a char boundary`.
  - `db.c.find().limit;`: không panic nhưng nuốt `;`, báo sai lý do và vị trí. `.limit[5)` được nhận như `.limit(5)`.
  - Hậu quả (đọc code): panic nằm trong task `tokio::spawn(run(..))` ([actor.rs:330](rust/src/drivers/actor.rs#L330)), không phải trong `catch_unwind` của FFI. App không sập, nhưng actor chết: request đó và **mọi** request sau trên connection trả `connection actor stopped` (`dispatch.rs:82-86`) cho tới khi kết nối lại, cursor đang mở mất.
- Phương án sửa: để `call` tự kiểm, mọi nơi gọi đều an toàn:
  ```rust
  // trước
  let paren = self.pos;
  self.pos += 1;
  // sau
  self.skip_ws();
  let paren = self.pos;
  self.eat('(')?;
  ```
  Ba nơi gọi còn lại đã đứng đúng tại `(` nên không đổi hành vi.
- Test cần thêm: 4 input trên cùng `db.c.find().sort\ndb.c.drop()` ra lỗi `unexpected ..., expected '('` đúng vị trí, `commands` rỗng. Thêm test quét: cắt một văn bản mẫu có Unicode và đủ loại literal tại mọi ranh giới ký tự, `parse` không panic. Docker: sau `db.c.find().sort`, connection vẫn chạy `{"ping": 1}`.
- Tiêu chí xong: không input nào panic. Fuzz 3 triệu chuỗi cho 8 panic, tất cả là chuỗi có `sort`/`limit`.
- Agent sửa: `rust-native` (+ `rust-tester`)

### B3 [high, chặn] Tuỳ chọn của `updateOne/updateMany/replaceOne` ngoài 4 khoá bị bỏ im lặng
- Vị trí: [shell.rs:750-757](rust/src/drivers/mongodb/shell.rs#L750), [shell.rs:841-845](rust/src/drivers/mongodb/shell.rs#L841)
- Vấn đề: `copy_keys` chỉ lấy `upsert`, `arrayFilters`, `collation`, `hint`, phần còn lại biến mất không báo.
- Kịch bản:
  - `db.c.updateOne({}, {$set: {hit: 1}}, {sort: {d: -1}})`: MongoDB 8.0 (bản test-env) hỗ trợ `sort` ở `updates[0]`, đã chạy và document `d: 2` được sửa. Bản dịch bỏ `sort` nên server chọn document không theo thứ tự người dùng yêu cầu: **sửa nhầm document**, vẫn báo `1 row(s) affected`.
  - `{upsret: true}` (gõ sai), `{writeConcern: {w: 'majority'}}`: mất tác dụng, không báo.
  - `deleteOne(f, {collation: ..})`, `countDocuments(f, {..})` thì báo lỗi số đối số (đúng). Tuỳ chọn lạ của `aggregate`/`createCollection` đi thẳng tới server để server báo (đúng).
- Phương án sửa: thay `copy_keys` (chỉ dùng ở đây) bằng vòng lặp trong nhánh update; khoá lạ thì lỗi:
  ```rust
  for (k, v) in into_map(call.take(2).unwrap_or_default()) {
      if !matches!(k.as_str(), "upsert" | "arrayFilters" | "collation" | "hint") {
          return call.fail(format!(
              "unsupported option {k}; supported: upsert, arrayFilters, collation, hint"
          ));
      }
      spec.insert(k, v);
  }
  ```
  Ai cần `sort`/`writeConcern` dùng `db.runCommand(...)` hoặc JSON.
- Phương án khác: dịch thêm `sort`, `writeConcern`, `let`; không chọn vì mở rộng bảng của plan.
- Test cần sửa: `rust/tests/unit/drivers/mongodb/shell.rs:172` đang có `junk: 1` và assert nó bị bỏ, tức là xác nhận lỗi này. Bỏ `junk`, thêm case `junk`, `sort`, `upsret` ra lỗi. Thứ tự khoá nay theo thứ tự người dùng gõ nên sửa assert `keys(spec)`.
- Tiêu chí xong: khoá lạ ra lỗi có tên khoá; 4 khoá hỗ trợ vẫn vào `updates[0]`.
- Agent sửa: `rust-native` (+ `rust-tester`)

### B4 [medium, chặn] Extended JSON có số trơn bên trong bị từ chối ở đường mongosh
- Vị trí: [shell.rs:312-338](rust/src/drivers/mongodb/shell.rs#L312) (`object`), [shell.rs:532](rust/src/drivers/mongodb/shell.rs#L532) (`number`)
- Vấn đề: mọi số trơn thành `{"$numberInt": ..}`, kể cả số nằm trong thẻ `$timestamp`, `$minKey`, `$maxKey`, `$date`. `Bson::try_from` cần số JSON ở đó. Plan N8 bước 4 yêu cầu 16 khoá EJSON viết tay đổi được kiểu.
- Kịch bản (đã chạy), đều báo ở cột 1 với lý do khó hiểu, trong khi cùng giá trị ở đường JSON chạy được:
  - `db.c.find({ts: {$timestamp: {t: 1, i: 2}}})`: `invalid type: map, expected u32`
  - `db.c.find({a: {$minKey: 1}})`, `$maxKey`: `invalid type: map, expected u8`
  - `db.c.find({a: {$date: 5}})`: `data did not match any variant of untagged enum DateTimeBody`
  - Chép document có Timestamp/MinKey từ ô kết quả (dạng canonical) dán vào `insertOne(...)` là gặp ngay.
- Phương án sửa: khi `object` gặp `}`, trước khi trả `map`, gỡ thẻ số ở đúng các khoá này:
  ```rust
  /// Số trơn bên trong thẻ Extended JSON phải là số JSON, không phải `$numberInt`.
  fn plain(v: &mut Value) {
      if !v.as_object().is_some_and(|o| o.contains_key("$numberLong"))
          && let Some(n) = as_i64(v)
      {
          *v = json!(n);
      }
  }
  ```
  Gọi cho giá trị của `$minKey`, `$maxKey`, `$date`, và cho `t`, `i` bên trong `$timestamp`. Loại trừ `$numberLong` để `{$date: {$numberLong: ".."}}` giữ nguyên. `as_i64` nhận cả chuỗi số nên chỉ gọi khi giá trị là object. `t` lớn hơn i32 (tới 4294967295) đi qua nhánh `$numberDouble`, vẫn đúng.
- Test cần thêm: 4 input trên cho cùng BSON với đường JSON; `t: 4294967295`; `{$date: {$numberLong: "5"}}`; `{$date: "2024-01-02T03:04:05Z"}`; một document canonical đủ 16 khoá dán vào `insertOne` cho cùng `Document` với đường JSON.
- Tiêu chí xong: 16 khoá EJSON viết tay cho cùng kiểu ở hai đường.
- Agent sửa: `rust-native` (+ `rust-tester`)

### B5 [medium, chặn] `NumberLong(<số lớn>)` làm tròn im lặng
- Vị trí: [shell.rs:555-567](rust/src/drivers/mongodb/shell.rs#L555)
- Vấn đề: số đi qua `f64` nên mất chính xác từ 2^53. Plan ghi `NumberLong(n|"n")` → `{"$numberLong": "n"}`.
- Kịch bản (đã chạy): `db.c.deleteOne({_id: NumberLong(9007199254740993)})` gửi `_id: 9007199254740992`, có thể **xoá nhầm document**. mongosh cũng làm tròn vì là số JS, nhưng app có thể chặn. Dạng chuỗi `NumberLong("9007199254740993")` đúng.
- Phương án sửa: trong `as_i64`, giá trị có thẻ `$numberInt`/`$numberLong` thì parse thẳng chuỗi bên trong sang `i64`; `$numberDouble` chỉ nhận khi `fract() == 0` và `abs() <= 9007199254740991.0` (hằng `MAX_SAFE_INTEGER`), ngoài khoảng trả `None`. Đổi chữ lỗi của `NumberLong` thành `expected one integer (quote values beyond 2^53) or numeric string`.
- Ảnh hưởng: `Long(3000000000)` vẫn chạy (test hiện có). `NumberInt` không đổi.
- Test cần thêm: `NumberLong(9007199254740991)` đúng; `NumberLong(9007199254740993)` lỗi; dạng chuỗi và `NumberLong({$numberLong: "9007199254740993"})` giữ nguyên giá trị.
- Agent sửa: `rust-native` (+ `rust-tester`)

### Phát hiện low (không chặn)
- B6 [low] [shell.rs:193-198](rust/src/drivers/mongodb/shell.rs#L193): `db.x.getCollection('y').drop()` được nhận và xoá `y`, phần `x` bị bỏ im lặng (mongosh báo lỗi kiểu) → chỉ nhận `getCollection` khi `coll.is_empty()`, ngược lại rơi vào `unsupported`. Agent: `rust-native`
- C1 [low] [command.rs:179-182](rust/src/drivers/mongodb/command.rs#L179): `db.runCommand({})` báo `empty command: ...` không có `invalid command:`/dòng/cột như §4.1.4; `"$db"` sai kiểu cũng vậy (đường JSON đã thế từ trước) → cho `build` trả lý do trần và `finish` bọc bằng `invalid(text, pos, ..)`; cần sửa assert cũ của hai lỗi này. Agent: `rust-native`
- P1 [low] [shell.rs:532](rust/src/drivers/mongodb/shell.rs#L532): mỗi số thành một `Map` cộng hai `String`. Đo bằng bộ đếm cấp phát: `insertMany` 4,4 MB toàn số nguyên đạt đỉnh 491 MB và 835 ms (JSON 6,3 MB: 262 MB, 401 ms); plan ước khoảng 2 lần kích thước lệnh. Tăng tuyến tính, chỉ là bộ nhớ tạm lúc parse nên không chặn. Muốn giảm thì cho parser dựng thẳng `Bson`, là thay đổi kiểu trả về của `parse_one` ghi trong plan. Agent: planner quyết, rồi `rust-native`

### Kế hoạch sửa
```
1. rust-native: B2, B1, B3, B4, B5 (kèm B6, C1 nếu tiện; cùng file)
2. rust-tester: test của B1-B5, sửa shell.rs:172 (đang xác nhận lỗi B3)
3. verifier, rồi review vòng 2
Cần người dùng quyết trước: không có
Bỏ qua được (low, không chặn): B6, C1, P1
```
- Báo cho planner: bảng N8 bước 5 chưa nói luật toán tử của update/replace (B1) và cách xử lý tuỳ chọn lạ (B3); nên bổ sung theo phương án trên. Con số bộ nhớ ở N20 "khoảng 2 lần" thấp hơn thực đo (P1).

## Kết quả

### Đánh giá các quyết định ngoài plan
| Quyết định | Đánh giá |
|---|---|
| Bỏ chú thích `//`, `/* */` giữa các lệnh, cả đường JSON | Chấp nhận. `trivia` chỉ chạy **ngoài** lệnh; chuỗi do `serde_json` hoặc `string()` đọc trọn. Đã chạy `{"u":"http://x/*y*/"} // c` và `'http://a//b /*'`: giá trị nguyên vẹn. Trước đây `/` ở vị trí này luôn là lỗi nên không đổi lệnh hợp lệ nào. `/*` không đóng báo lỗi. |
| `ISODate("YYYY-MM-DD")` = 00:00 UTC | Chấp nhận, đúng mongosh và chuẩn JS cho ngày trần. Chuỗi có giờ mà thiếu múi giờ thì báo lỗi, không đoán. |
| `ObjectId()`/`ISODate()` không đối số | Chấp nhận, đúng mongosh; `new Date()` có trong plan. |
| Lỗi đối số báo tại `(` | Đúng plan (N8 bước 1 ghi rõ vị trí này). |
| Method lạ sau `find()` báo danh sách hỗ trợ | Chấp nhận, lỗi tại tên method, rõ hơn danh sách chung. Thiếu `(` sau tên method thì gặp B2. |
| `Call::want` phân biệt thẻ EJSON (log 003) | Chấp nhận. Chỉ loại object **một khoá** thuộc 16 thẻ; `$set`, `$and`, `$expr`, `$or` không nằm trong đó nên không filter hợp lệ nào bị chặn. `{$code, $scope}` hai khoá lọt qua nhưng server từ chối. |

### Các điểm được yêu cầu kiểm
- Panic: B2 là lớp duy nhất tìm thấy. Escape `\u`, regex, số dở và ký tự nhiều byte an toàn.
- Đệ quy: chặn ở 128 cho cả `[`, `{`, hàm lồng; 1 triệu `[` trả lỗi, không tràn stack.
- Độ phức tạp: tuyến tính. 40.000 lệnh (703 KB) 93 ms; 2 MB khoảng trắng 3 ms; gấp đôi input thì thời gian khoảng gấp đôi.
- Lệnh ghi: `updateOne` `multi:false`, `updateMany` `multi:true`, `replaceOne` `multi:false`, `deleteOne` `limit:1`, `deleteMany` `limit:0`, `upsert` vào `updates[0]`: đều đúng. Filter bắt buộc, `deleteMany()` báo lỗi. Lỗi nằm ở nội dung `u` (B1) và tuỳ chọn bị bỏ (B3).
- Int32 cho số âm ở `command.rs`: nơi gọi duy nhất là `actor.rs:359`; `commit.rs` không dùng. `actor.rs` không đọc lại số từ lệnh. So 35 giá trị giữa đường đọc cũ (`Document`) và mới: khác ở số âm trong i32 (chủ ý, gồm cả trong `$scope`), vị trí lỗi EJSON về đầu lệnh (rủi ro #40), và `{"x":1,"$oid":".."}` nay báo lỗi thay vì âm thầm bỏ `x` (tốt hơn).
- Checklist plan: `actor.rs`, `ejson.rs`, `commit.rs`, `schema.rs`, `protocol`, `Cargo.toml`, Go, FE không đổi. RG-N8-01..02, RG-N20-01..02 có test assert đúng mong đợi của plan. Bất biến "không panic với mọi chuỗi" **bị vi phạm** (B2).
- Build, lint, test, Playwright: dùng kết quả log 005, không chạy lại.
- Cách kiểm: biên dịch nguyên `shell.rs`/`command.rs` với `bson` 2.15.0 trong scratchpad; ngữ nghĩa update kiểm bằng mongosh trên container test. Không sửa file nào trong repo ngoài log này.

### Kết luận
**CHƯA ĐẠT**. Đang chặn: B1, B2, B3, B4, B5. Không nên merge PR #72 trước khi sửa.
<!-- end -->
