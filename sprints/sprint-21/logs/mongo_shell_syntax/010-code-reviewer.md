# code-reviewer — SP-21/mongo_shell_syntax — N8, N20 (sửa B1-B6) — vòng 2 — 2026-12-14
- Trạng thái: XONG (ĐẠT)
- Phản hồi log: sprints/sprint-21/logs/mongo_shell_syntax/006-code-reviewer.md, 007-rust-native.md, 008-rust-tester.md, 009-verifier.md
## Cần xử lý
Không có phát hiện mới, không có mục cho planner hay cần người dùng quyết. C1, P1 để lại theo quyết định trước, không tính.

## Kết quả

### Trạng thái mã vòng 1
- B1: đã sửa đúng
- B2: đã sửa đúng
- B3: đã sửa đúng
- B4: đã sửa đúng
- B5: đã sửa đúng
- B6: đã sửa đúng

### Test mới có bắt được lỗi cũ không: có
Chạy trong bản sao ở scratchpad (`bson` 2.15.0, đúng phiên bản của repo). Test mới với `shell.rs` của HEAD: 10 test fail (9 test `b1_`..`b6_` và `insert_update_delete_drop`). Hoàn lại từng phần sửa một:

| Phần bị hoàn lại | Test fail |
|---|---|
| B1 bỏ luật toán tử; hoặc đổi "khoá đầu" thành "có khoá nào" | `b1_update_needs_operators...` (cả hai) |
| B2 `pos += 1` như cũ | `b2_missing_open_paren...`, `b2_every_char_boundary...` |
| B3 bỏ im lặng khoá lạ | `b3_unknown_update_options...` |
| B4 không gọi `plain_tag_numbers` | cả 3 test `b4_` |
| B4 bỏ điều kiện một khoá | `b4_plain_numbers_inside_tags...` |
| B5 bỏ giới hạn 2^53-1; hoặc đọc thẻ qua f64 | `b5_number_long_rejects...` (cả hai) |
| B6 bỏ `coll.is_empty()` | `b6_get_collection...` |

Hai test Docker B1/B2 trong `mongo_shell.rs` chỉ đọc code, không chạy lại với bản cũ; assert đúng hành vi (document giữ nguyên, `{"ping": 1}` chạy sau lỗi).

### Lỗi mới do phần sửa: không tìm thấy
- Fuzz 3 triệu chuỗi so bản cũ và mới: bản mới 0 panic (cũ 2.111), offset lỗi luôn ở ranh giới ký tự. Bỏ các chuỗi có `ObjectId()`/`Date(` (giá trị sinh theo lúc chạy), không chuỗi nào được cả hai bản nhận mà cho BSON khác nhau. Chuỗi trước nhận nay lỗi chỉ thuộc luật B1 và thiếu `(` (B2).
- `plain_tag_numbers`: chỉ chạm object một khoá `$minKey`/`$maxKey`/`$date`/`$timestamp`. Các khoá này chỉ có nghĩa là thẻ EJSON: bản cũ báo lỗi với số trơn ở đó. `{t: 1, i: 2}`, `{$set: {t: 1, i: 2}}` không đổi. Thẻ kèm khoá khác (`{$minKey: 1, x: 2}`) lỗi ở cả hai đường. `{$date: 1.5}`, `t` âm hoặc quá u32 lỗi ở cả hai đường.
- Khác nhau giữa hai đường, chấp nhận: `{$date: 9007199254740993}` lỗi ở đường mongosh (số đã mất chính xác), chạy ở đường JSON; `{$date: {$numberInt: "5"}}` chạy ở đường mongosh, lỗi ở đường JSON. Không trường hợp nào đổi giá trị im lặng.
- `NumberInt`: đúng ở ±2^31, lỗi ngay ngoài biên. `NumberLong`: nhận ±(2^53-1) dạng số và đủ khoảng i64 dạng chuỗi, lỗi ngay ngoài biên. Chuỗi `' 5 '`, `'+5'`, `'-0'` nhận; `''`, `'- 5'`, `'5.0'`, `'1e3'`, số lẻ, `NaN`, `Infinity` lỗi.
- `{$numberLong: '5'}` gõ tay giữ nguyên trong literal, `$date`, `limit`, `NumberLong`/`NumberInt`. `{$numberLong: 5}` (số trơn) lỗi như đường JSON.
- Khoá lẫn lộn, lệnh thô chạy trên MongoDB 8.0 (database tạm, đã xoá), document giữ nguyên ở mọi trường hợp:
  - `updateOne` với `{a, $set}`: chặn ở parser. `{$set, a}`: server báo `Unknown modifier: a`.
  - `replaceOne` với `{$set, a}`: chặn ở parser. `{a, $set}`: server báo `The dollar ($) prefixed field '$set' ... is not allowed`.
  - mongosh cũng để server báo ở hai trường hợp lọt qua. `updateOne(f, [])` không sửa gì (mongosh báo lỗi), vô hại.

### Nơi gọi của symbol đã đổi
- `Parser::call`: 4 nơi (`getCollection`, method chính, chuỗi sau `find`, hàm trong `word`); ba nơi đã đứng tại `(`, `paren` không đổi.
- `as_i64`: `NumberLong`/`Long`, `NumberInt`/`Int32`, `plain`. `as_f64`: chỉ `Double`. `number_tag`: hai hàm đó. `copy_keys` đã xoá, không còn nơi gọi.
- `parse_one`: nơi gọi production duy nhất là `command.rs:136`, chữ ký không đổi.

### Phạm vi
Diff `rust/` trong working tree trùng `review-2.diff`. Build, lint, test đầy đủ và Playwright dùng kết quả log 009, không chạy lại. Không sửa file nào trong repo ngoài log này.

### Kết luận
**ĐẠT**.
<!-- end -->
