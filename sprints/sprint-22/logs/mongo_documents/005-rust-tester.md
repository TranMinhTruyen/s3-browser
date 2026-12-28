# rust-tester — SP-22/mongo_documents — N2, RG-N2-01, RG-N2-03, chế độ đỏ (cập nhật theo plan sửa) — vòng 2 — 2026-12-22
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: sprints/sprint-22/logs/mongo_documents/001-rust-tester.md

## Cần xử lý
- rust-native: golden nay có 370 ca, ghi bằng code cũ. Không sửa file, không chạy với `S3B_UPDATE_GOLDEN=1`.
- rust-native: hai kết quả của code cũ cần giữ, dễ lệch khi làm N2 bước 6-8:
  - `db.c.find().limit({$numberInt: 5})` không chạy được: lỗi `invalid type: map, expected a string at line 1 column 1` (không phải `limit: argument 1 must be an integer`).
  - `{$code: 'y', $scope: {$oid: 'zz'}}` và `{$scope: {$date: 5}}` được nhận; `$scope` giữ `$oid` là chuỗi, `$date` là Int32.

## Kết quả

### RG-N2-01: golden
- Thêm 26 ca ở dòng "golden, thêm trước khi sửa code" (chưa ca nào có sẵn), ghi bằng code cũ. 344 ca cũ không đổi byte nào (khác duy nhất: dấu `,` sau ca 344 vì có ca nối tiếp), không có CR. Chạy lại không có biến: PASS.
- Kết quả code cũ của các ca mới khớp cột "Trước" ở `investigation/bs-10.md` §2.2, §2.3 cho các ca có nêu ở đó.
- Sửa helper `tests/mongo_shell_golden.rs::run`: `Document::from_reader(raw)` thành `Document::try_from(&*raw)`. `from_reader` hiểu khoá `$oid` trong `$scope` là Extended JSON nên panic với ca `$scope: {$oid: 'zz'}` mà code cũ nhận. 344 ca cũ cho cùng byte sau khi đổi.
- Giới hạn của golden: so chuỗi canonical Extended JSON nên trong `$scope` không phân biệt được document con có khoá thẻ với giá trị có kiểu. Bù bằng test `n2_a_tag_shaped_scope_keeps_its_plain_keys`.

### Test đã đổi (`rust/tests/unit/drivers/mongodb/shell.rs`)
| Test | Mã | Code cũ | Code mới |
|---|---|---|---|
| `n2_a_syntax_error_is_reported_before_a_bad_tag` (đổi tên, kỳ vọng theo plan; gồm ca `limit(1.5)` báo tại `(`) | N2 | FAIL (biên dịch); PASS với adapter | phải PASS |
| `n2_a_tag_shaped_scope_keeps_its_plain_keys` (mới) | N2 bước 4, 8 | FAIL (biên dịch); PASS với adapter | phải PASS |

- Rà 3 test N2 còn lại (`..._built_as_bson_values`, `..._bad_tag_value_is_reported_...`, `..._argument_kinds_follow_the_bson_type`) và assert `{$minKey: 1, x: 2}`: khớp plan mới, không đổi.
- Kiểm bằng adapter `parse_one` cũ + `Bson::try_from` chèn tạm vào file test rồi gỡ: `--lib mongodb::` 187 pass, 4 fail (4 test C1, đỏ đúng dự kiến); clippy `--lib --tests -D warnings` sạch.

### Kịch bản hồi quy của plan (code cũ)
| Mã RG | Tên test | Kết quả |
|---|---|---|
| RG-N2-01 | `mongo_shell_golden::rg_n2_01_commands_build_the_same_documents_and_errors_as_before` (370 ca) | PASS |
| RG-N2-02 | `rust/tests/mongo*.rs` | không chạy lại lượt này (các file đó và code production không đổi; lượt 001: 122 pass, 0 skip) |
| RG-N2-03 | `mongo_shell_golden::rg_n2_03_commands_before_an_error_are_kept_and_the_position_is_right` | PASS |

`rustfmt --check` 2 file test đã sửa sạch; clippy `--test mongo_shell_golden` sạch. Không sửa code production. Chưa chạy `verify` (chế độ đỏ).
