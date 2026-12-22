# rust-tester — SP-22/mongo_documents — đỏ N3, bổ sung N2, tab Data — vòng 4 — 2026-12-22
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: sprints/sprint-22/logs/mongo_documents/007-rust-native.md

## Cần xử lý

### rust-native
- Làm N3 cho 9 test đỏ dưới đây (8 test `--lib` N3 và `rg_n2_01` của golden, đúng 4 ca). Không chạy `S3B_UPDATE_GOLDEN=1`.
- [commit.rs `parse_doc`](rust/src/drivers/mongodb/commit.rs): **lỗi CÓ THẬT, mất dữ liệu khi lưu ở tab Data** (chờ người dùng chốt phạm vi, xem dưới; plan N3 đang cấm đổi `commit.rs`).
  - Kịch bản: document trên server có `v: {a: 7, $code: "x"}`; người dùng thêm một trường khác rồi lưu.
  - Mong đợi: giữ `v.a`, hoặc báo lỗi và không ghi.
  - Thực tế: `{"applied":1,"failure":null}`, đọc lại `v` là `{$code: "x"}`, `a` mất.
  - Đường thêm mới (`inserts`) dùng cùng `parse_doc` nên cũng bị (theo nguồn, chưa chạy riêng).
  - Nguyên nhân: `BsonVisitor::visit_map` của `bson` 2.15.0 trả về ngay khi gặp khoá thẻ, bỏ các khoá đã đọc trước.
  - Lưu ý nếu đổi sang `Bson::try_from(serde_json::Value)`: theo nguồn (chưa chạy) đường đó từ chối khoá thừa, nhưng nhận `$scope: null` thành code không scope; `save_path_rejects_scope_that_is_not_an_object` phải vẫn pass.

### Cần hỏi người dùng
1. Lỗi mất khoá khi lưu ở tab Data (3b) sửa ở đâu? Trong lúc chưa sửa, `save_path_never_drops_keys_that_come_before_a_tag_like_key` và `update_never_silently_drops_keys_before_a_literal_dollar_code_key` đỏ, `verify` không ĐẠT.
   - (a) Sửa ngay trong branch này, planner thêm task cho `commit.rs`: lưu báo lỗi hoặc giữ đủ khoá (Recommended).
   - (b) Task riêng ở sprint sau; hai test tạm gắn `#[ignore]` kèm lý do.

## Kết quả

### Bằng chứng trước khi sửa golden
Chạy `--test mongo_shell_golden` trên code sau N2, trước mọi sửa đổi: 2/2 PASS, 492/492 ca khớp (N2 không đổi hành vi). sha1 file khi đó: `d497e5b96f449d80d3dfd00fff790a0183d46691`. Sau khi sửa tay: khác đúng dòng 63, 92, 367, 368.

### Test đỏ
| Test (file) | Mã | Code hiện tại |
|---|---|---|
| `rg_n2_01_...` (`mongo_shell_golden.rs`, 4 ca) | N3.4, RG-N3-04 | FAIL mới |
| `n3_1_scope_that_is_not_an_object_is_rejected` (`shell.rs`) | N3.1 | FAIL mới |
| `n3_2_method_names_are_quoted_as_typed` (`shell.rs`) | N3.2 | FAIL mới |
| `multibyte_names_that_are_not_identifiers_are_errors_at_that_place` (`shell.rs`, sửa) | N3.2 | FAIL mới |
| `n3_3_object_id_errors_name_the_real_character` (`command.rs`) | N3.3 | FAIL mới |
| `multibyte_object_id_text_is_an_error_that_quotes_the_input` (`command.rs`, sửa) | N3.3 | FAIL mới |
| `n3_4_options_that_repeat_the_command_keys_are_rejected` (`shell.rs`) | N3.4 | FAIL mới |
| `n3_5_json_scope_that_is_not_an_object_is_rejected` (`command.rs`) | N3.5 | FAIL mới |
| `n3_5_json_scope_error_on_a_later_command_keeps_the_earlier_ones` (`command.rs`) | N3.5 | FAIL mới |
| `save_path_never_drops_keys_that_come_before_a_tag_like_key` (`commit.rs`) | 3b | FAIL mới |
| `update_never_silently_drops_keys_before_a_literal_dollar_code_key` (`mongo_commit.rs`, DB thật) | 3b | FAIL mới |

### Test phải PASS (đều PASS)
| Test | Mã |
|---|---|
| `rg_n3_01_object_scope_is_still_accepted`, `rg_n3_01_json_object_scope_is_still_accepted` | RG-N3-01 |
| `rg_n3_02_other_errors_keep_their_text_and_offset`, `rg_n3_02_ascii_and_length_object_id_errors_are_unchanged` | RG-N3-02 |
| `rg_n3_03_other_options_and_run_command_are_kept_in_order` | RG-N3-03 |
| 488 ca golden còn lại | RG-N3-04 |
| `n2_subnormal_double_inside_a_tagged_subtree_keeps_its_type_and_bits` | bổ sung N2 |
| `save_path_rejects_scope_that_is_not_an_object` | 3a |
| `save_path_rejects_a_tag_like_key_followed_by_other_keys` | 3b (chiều ngược) |

- Bổ sung N2: đặt 5e-324 trong `$scope` là object để còn đúng sau N3. Bằng code gốc theo giá trị mong đợi (Double, đúng từng bit); không chạy lại trên code gốc.
- 3a: `parse_doc` từ chối `$scope` null, số, chuỗi, bool, mảng, thẻ `$numberLong`, cả hai thứ tự khoá và lồng sâu.
- 3b: khoá thường đứng **trước** khoá thẻ bị bỏ im lặng với `$code` (kể cả kèm `$scope`), `$oid`, `$symbol`, `$numberInt`, `$numberLong`, `$numberDouble`, `$numberDecimal`, `$binary`, `$uuid`, `$timestamp`, `$regularExpression`, `$dbPointer`, `$date`, `$minKey`, `$maxKey`, `$undefined`. Khoá thẻ đứng **trước** khoá thường thì bị từ chối. Round-trip DB thật mới thử với `$code`.
- Liên quan, không assert: object con thật chỉ có một khoá như `{$numberLong: "5"}` cũng bị đọc thành Int64 khi lưu (mơ hồ vốn có của Extended JSON).

### Test cũ đã sửa theo plan N3
- `find_one_aggregate_counts_distinct` bỏ `pipeline`, `aggregate`; `collection_names_and_database_methods` bỏ `create`.
- Hai test multibyte nay assert câu đầy đủ; 4 ca golden và comment ngoại lệ ở `mongo_shell_golden.rs`.

### Đã chạy
- `--lib mongodb::`: 199 PASS, 9 FAIL. `--test mongo_shell_golden`: 1 PASS, 1 FAIL (4 ca). `--test mongo_commit` (`S3B_REQUIRE_DB=1`): 14 PASS, 1 FAIL, 0 skip.
- `clippy --all-targets -D warnings`: sạch; đã `rustfmt` các file test. Không chạy `verify` (chế độ đỏ).
- Không sửa code production.
