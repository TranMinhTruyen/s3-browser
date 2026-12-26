# rust-tester — SP-22/mongo_documents — N1, N2, RG-N2-01..03, chế độ đỏ (bổ sung case theo §Bẫy đúng đắn) — vòng 3 — 2026-12-22
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: sprints/sprint-22/logs/mongo_documents/005-rust-tester.md

## Cần xử lý

### rust-native
- Golden nay có 492 ca (370 cũ + 122 mới), ghi bằng code gốc. Không sửa file, không chạy với `S3B_UPDATE_GOLDEN=1`.
- `--lib` còn đúng 1 lỗi biên dịch, là hệ quả tất yếu của N2 "Bước thực hiện" bước 2: `rust/tests/unit/drivers/mongodb/shell.rs:20:5` `error[E0308]: mismatched types` trong `fn parsed(text) -> Document`. `parse_one` cũ trả `Res<(Value, usize)>`, plan đổi thành `Res<(Document, usize)>`. E0308 không nằm trong danh sách mã của `testing.md` §TDD; không sửa phía test vì cách duy nhất là chuyển đổi trong helper, khi đó test không còn buộc kiểu trả về mới.

### Cần hỏi người dùng
Ba hành vi dưới đây là của code gốc, N2 giữ nguyên, không lỗi nào làm sập. Không assert theo chúng (không có trong golden).
1. `{$code: 'x', $scope: null}` được nhận và `$scope` bị bỏ im lặng. Lựa chọn: (a) giữ như cũ, N2 không đổi hành vi (Recommended); (b) báo lỗi, làm thành task riêng.
2. Câu lỗi sai chữ với đầu vào nhiều byte: `ObjectId('日本')` báo "invalid character 'æ'" (crate `bson` đọc byte thành ký tự); `Hàm(1)` báo "unexpected identifier H", `new Ngày()` báo "after new Ng" (`ident` chỉ nhận ASCII). Lựa chọn: (a) để nguyên trong sprint này (Recommended); (b) task riêng sửa câu lỗi.
3. Khoá `create` trong tuỳ chọn `createCollection`, khoá `aggregate`/`pipeline` trong tuỳ chọn `aggregate` bị bỏ im lặng (có comment cố ý trong code). Lựa chọn: (a) giữ (Recommended); (b) báo lỗi, task riêng.

## Kết quả

### Bảng bẫy × hàm (N1/N2)
"Đã có" là test trước lượt này; "bổ sung" là ca golden mới (`rg_n2_01`) hoặc test mới. Test unit ở `shell.rs`/`command.rs` trong `rust/tests/unit/drivers/mongodb/`.

| Hàm | Cụt | Rỗng / chỉ khoảng trắng, comment | UTF-8 nhiều byte | null khác `''` và 0 | Method/tuỳ chọn lạ |
|---|---|---|---|---|---|
| `value`, `value_inner`, `object`, `array` | đã có: `syntax_errors_have_exact_offsets`, `b2_every_char_boundary_truncation_never_panics` (chỉ không panic); thiếu câu lỗi/vị trí: bổ sung | đã có: `object_keys_in_every_form_and_trailing_commas`; thiếu `{'': 1}`, `[]`, `$in: []`, `[,]`, `{,}`: bổ sung | đã có: `multibyte_text_never_panics...`; thiếu khoá/giá trị và ký tự lạ tại chỗ lỗi: bổ sung | đã có: `bool_null_and_regex`; thiếu null/''/0/false cạnh nhau: bổ sung | không chạm (không có method) |
| `string`, `escape`, `hex4` | đã có: `escape_errors`, `syntax_errors_have_exact_offsets`; thiếu cụt giữa `\u`, nửa surrogate: bổ sung | đã có: `strings_and_escapes` | đã có: `strings_and_escapes`; thiếu `'\é'`, `'\😀'`, `\u` + CJK: bổ sung | đã có: `''` ở `strings_and_escapes` | đã có: `escape_errors` |
| `regex`, `number` | đã có: `bool_null_and_regex`, `numbers_out_of_range_or_malformed_are_errors`; thiếu `/[`, `/x\`, `-`, `1.`, `1e+`, `//`: bổ sung | `//` là comment: bổ sung | thiếu cờ regex nhiều byte: bổ sung | 0, 0.0: bổ sung | không chạm |
| `word`, `function()`, `call` | đã có: b2; thiếu `ObjectId(`, `new `, `new Date(`, `ISODate('2024`, `tru`: bổ sung | đã có: `constructor_functions` | thiếu tên hàm có dấu (test mới), đối số nhiều byte: bổ sung | thiếu `Hàm(null)` cho 7 hàm: bổ sung | đã có: `unknown_function_and_bare_identifier_are_errors`; thiếu `undefined`: bổ sung |
| `number_tag`, `plain_tag_numbers`, `as_f64`, `as_i64` | thiếu cụt giữa `{$oid`, `{$timestamp`, `{$date`: bổ sung | đã có: `constructor_functions` | bổ sung qua `NumberLong('một')`, `NumberInt('１')`, `Double('😀')` | thiếu null: bổ sung | đã có: `b4_*`, `b5_*` |
| `want`, `take_or`, `take`, `into_map` | không chạm (nhận giá trị đã đọc xong) | đã có: `argument_count_and_type_errors`; thiếu `limit()`, `insertOne()`: bổ sung | không chạm (chỉ xét kiểu) | thiếu null ở mọi vị trí đối số: bổ sung | không chạm |
| `translate`, `find`, `command()` | đã có: b2; thiếu `db`, `db.`, `getCollection(...`, chain dở: bổ sung | đã có: `find_defaults_and_options_in_any_chain_order`; thiếu `find(  )`, chỉ comment trong `()`: bổ sung | thiếu tên collection/field nhiều byte: bổ sung | thiếu: bổ sung | đã có: `unknown_method_reports...`, `chain_after_non_find...`, `b3_*`, `b6_*`; thiếu tham số thừa ở 11 method, `maxTimeMS`: bổ sung |
| `parse_one`, `resolve` (mới) | đã có: `parse_one_stops_after_the_last_paren...`, b2 | không chạm (chỉ gọi sau `is_call`) | đã có: b2, `multibyte_text...`; thiếu thẻ sai nhiều byte: test mới | đã có: `n2_*`; thiếu `{$oid: null}`, `{$date: null}`: bổ sung | không chạm |
| `command::parse_shell`, `finish`, `build` | đã có: `shell_errors_use_the_standard_shape`, `shell_garbage_never_panics`, `rg_n2_03`; thiếu vị trí khi cụt sau lệnh đầu, `/*` chưa đóng: bổ sung | đã có: `empty_and_separator_only_text...`, `comments_between_commands_are_skipped`, `empty_command_is_an_error_with_the_hint` | đã có: `shell_error_position_is_absolute_even_after_multibyte_text`, `unicode_before_the_error...` | đã có: `db_key_must_be_a_non_empty_string` (`null`, `""`) | không chạm |

Bẫy Huỷ và Mất kết nối: không chạm (parser thuần, không I/O).

### Đã thêm
- `rust/tests/fixtures/mongo_shell_golden.json`: 122 ca (cụt 39, rỗng 16, UTF-8 20, null 33, method/tuỳ chọn lạ 14). 370 ca cũ không đổi byte nào (khác duy nhất: dấu `,` sau ca 370), không có CR.
- `shell.rs::multibyte_names_that_are_not_identifiers_are_errors_at_that_place`.
- `command.rs::multibyte_object_id_text_is_an_error_that_quotes_the_input`.

### Kết quả chạy (code gốc)
| Nhóm | Kết quả |
|---|---|
| Golden `rg_n2_01` (492 ca), `rg_n2_03` | PASS 2/2 |
| `--lib mongodb::` qua adapter tạm ở `parsed` (đã gỡ) | 187 pass, 6 fail, đúng dự kiến đỏ |
| Trong đó 2 test mới | PASS |
| `--lib` không adapter | không biên dịch (E0308 ở trên) |
| RG-N2-02 (`rust/tests/mongo*.rs`, cần DB) | không chạy lại (file test và code production không đổi; lượt 001: 122 pass, 0 skip) |

6 fail: 4 test C1 (`c1_empty_command_and_bad_db_report...`, `commands_before_an_empty_command_are_kept...`, `db_key_must_be_a_non_empty_string`, `empty_command_is_an_error_with_the_hint`); 2 test hành vi mới của N2 (`b4_plain_numbers_inside_tags...`, `n2_a_bad_tag_value_is_reported_by_parse_one...`; adapter này không đổi `err()`).

`rustfmt --check` 2 file unit test sạch; clippy `--all-targets -D warnings` sạch (khi có adapter), clippy golden sạch. `git status` trong `rust/` chỉ còn 4 file test. Không sửa code production. Chưa chạy `verify` (chế độ đỏ).
