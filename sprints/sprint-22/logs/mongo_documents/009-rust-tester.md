# rust-tester — SP-22/mongo_documents — đỏ N4, RG-N4-01..03 — vòng 5 — 2026-12-22
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: sprints/sprint-22/logs/mongo_documents/008-rust-tester.md

## Cần xử lý

### rust-native
- Làm N3 trước (9 test đỏ N3 ở log 008 vẫn còn; lượt này không chạy lại chúng), rồi N4 cho 13 test đỏ N4/3b dưới đây.
- [commit.rs `parse_doc`](rust/src/drivers/mongodb/commit.rs), thêm một biểu hiện của lỗi 3b: document có `v: {a: 7, $date: "x"}` (server nhận) hiện **không xoá được**. Mong đợi: `applied` 1. Thực tế: `invalid JSON: invalid value: string "x", expected rfc3339 formatted utc datetime at line 1 column 89`, key `{}`. N4 đúng plan sẽ sửa (khoá đầu là `a` nên cả object là document).

## Kết quả

### Server đã thử
MongoDB 8.0.38 (`s3b-test-mongo` standalone qua test; `s3b-test-mongo-rs` qua `mongosh` thăm dò, database tạm đã xoá).
- Nhận khoá `$code`, `$numberLong`, `$date`, `$oid`, `$minKey`, `$numberInt` lồng sau khoá thường, cả khi `insert` và `update` thay cả document.
- Nhận cả `{_id, a: 1, $code: "x"}` (khoá `$` ở cấp gốc) khi `insert`.
- Từ chối `_id: {a: 1, $code: "x"}` (code 52, `_id fields may not contain '$'-prefixed fields`), nên ca `_id` chỉ kiểm ở unit test `plan`.

### Test đỏ N4 (FAIL mới trên code hiện tại)
| Test | Mã |
|---|---|
| `n4_3_keys_after_a_plain_key_are_field_names` | N4.1-3 |
| `n4_2_the_same_object_inside_an_array` | N4.2 |
| `n4_3_the_same_object_inside_a_scope` | N4.3 |
| `n4_3_the_same_object_inside_a_scope_written_before_code` | N4.3 |
| `n4_3_the_same_object_nested_two_levels` | N4.3 |
| `n4_3_keys_after_a_plain_key_are_field_names_at_the_root` | N4.3 |
| `n4_3_values_under_field_keys_are_read_by_their_own_first_key` | N4.3 |
| `n4_4_plan_keeps_every_key_in_delete_update_and_insert` | N4.4 |
| `n4_4_plan_reads_an_id_object_with_a_tag_like_second_key_as_a_document` | N4.4 |
| `n4_delete_of_a_document_with_tag_like_second_keys_removes_it` (DB; FAIL ở ca `date`, ca `code`, `numberLong` qua) | N4.4 |
| `n4_insert_keeps_every_key_of_tag_like_objects` (DB) | N4.4 |
| `n4_update_of_another_field_keeps_every_key_of_tag_like_objects` (DB) | N4.4 |
| `save_path_never_drops_keys_that_come_before_a_tag_like_key` (có từ log 008) | 3b |
| `update_never_silently_drops_keys_before_a_literal_dollar_code_key` (DB, có từ log 008) | 3b |

Bảng có 14 dòng: 12 test mới, 2 test 3b cũ.

### Kịch bản hồi quy (PASS trên code hiện tại)
| Mã | Test | Kết quả |
|---|---|---|
| RG-N4-01 | `rg_n4_01_every_type_written_by_ejson_round_trips` | PASS |
| RG-N4-02 | `rg_n4_02_bare_values_keep_their_types` | PASS |
| RG-N4-03 | `rg_n4_03_invalid_input_is_still_rejected` | PASS |

`save_path_rejects_scope_that_is_not_an_object` và `save_path_rejects_a_tag_like_key_followed_by_other_keys` vẫn PASS.

### Ghi chú về test DB
Nhánh "server từ chối" của `assert_saved_or_refused` đòi `failure` không bắt đầu bằng `invalid JSON` và dữ liệu không đổi. Với server 8.0.38, kết quả mong đợi sau N4 là `applied` 1, đọc lại đúng từng byte chuỗi đã gửi.

### Đã chạy
- `--lib mongodb::commit`: 15 PASS, 10 FAIL.
- `--test mongo_commit` (`S3B_REQUIRE_DB=1`): 14 PASS, 4 FAIL, 0 skip.
- `clippy --all-targets -D warnings`, `cargo fmt --check`: sạch. Không chạy `verify` (chế độ đỏ).

### File đã sửa
- `rust/tests/unit/drivers/mongodb/commit.rs`
- `rust/tests/mongo_commit.rs`

Không sửa code production.
