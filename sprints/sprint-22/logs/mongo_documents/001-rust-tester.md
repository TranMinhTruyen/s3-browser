# rust-tester — SP-22/mongo_documents — N1, N2, RG-N2-01..03, chế độ đỏ — vòng 1 — 2026-12-22
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
- rust-native: N1 bước 1-4 (feature `bench-alloc`, `bench_alloc.rs`, example `mongo_parse_mem`, số đo TRƯỚC N2, README) không phải test, rust-tester chưa làm gì. Mức đích RAM/thời gian chỉ đo bằng example, không có unit test.
- rust-native: target test `--lib` chỉ biên dịch được sau khi `parse_one` trả `(Document, usize)` (N2). Vì vậy test C1 (N1) chỉ chạy lại được sau N2.
- rust-native: không sửa `tests/fixtures/mongo_shell_golden.json` (ghi bằng code cũ) và không chạy với `S3B_UPDATE_GOLDEN=1`.
- Báo cho planner: một assert cũ trong `shell.rs` phải đổi ngoài phạm vi "giá trị mong đợi giữ nguyên". `lit("{$minKey: 1, x: 2}")` trước cho object JSON trung gian; theo N2 bước 4 `parse_one` phải lỗi. Nay assert `(offset 0, "invalid type: map, expected u8")`. Kết quả đầu-cuối không đổi (đã thêm vào golden bằng code cũ).
- Báo cho planner: hệ quả của N2 bước 7, `db.c.find({$code: 'y', $scope: {}})` trước được parser coi là object (2 khoá), sau N2 sẽ báo `find: argument 1 must be an object`. Ca vô nghĩa, không có trong golden, không viết test.
- Ngoài phạm vi (hành vi có sẵn, golden giữ nguyên): `Decimal128('')` thành `0` không báo lỗi; cột trong câu lỗi đếm theo byte, không theo ký tự.

## Kết quả

### Test đỏ
| Test | Mã | Code cũ | Code mới |
|---|---|---|---|
| `command.rs::c1_empty_command_and_bad_db_report_the_command_position_and_one_hint` (mới) | N1 bước 5 | FAIL (assert) | phải PASS |
| `command.rs::empty_command_is_an_error_with_the_hint` (sửa theo C1) | N1 bước 5 | FAIL (assert) | phải PASS |
| `command.rs::db_key_must_be_a_non_empty_string` (sửa theo C1) | N1 bước 5 | FAIL (assert) | phải PASS |
| `command.rs::commands_before_an_empty_command_are_kept_and_later_ones_dropped` (sửa theo C1) | N1 bước 5, RG-N2-03 | FAIL (assert) | phải PASS |
| `shell.rs` (toàn bộ 40 test, chuyển sang `Document`/`Bson`) | N2 bước 2, 3 | FAIL (E0308, không biên dịch) | phải PASS |
| `shell.rs::n2_numbers_functions_and_hand_written_tags_are_built_as_bson_values` (mới) | N2 bước 2-5 | FAIL (biên dịch) | phải PASS |
| `shell.rs::n2_a_bad_tag_value_is_reported_by_parse_one_at_the_command_start` (mới) | N2 bước 4, 5 | FAIL (biên dịch; code cũ `parse_one` trả `Ok`) | phải PASS |
| `shell.rs::n2_the_first_error_from_the_left_is_reported` (mới) | N2, quyết định thứ tự lỗi | FAIL (biên dịch và hành vi) | phải PASS |
| `shell.rs::n2_argument_kinds_follow_the_bson_type` (mới) | N2 bước 6, 7 | FAIL (biên dịch) | phải PASS |

Cách kiểm bản chuyển `shell.rs`: chèn tạm adapter `parse_one` cũ + `Bson::try_from` rồi gỡ. `--lib mongodb::`: 185 pass, 5 fail (4 test C1 và `n2_the_first_error_...`), clippy `-D warnings` sạch. Nghĩa là giá trị mong đợi cũ (đã đưa về canonical) khớp code cũ.

### Kịch bản hồi quy của plan (code cũ)
| Mã RG | Tên test | Kết quả |
|---|---|---|
| RG-N2-01 | `mongo_shell_golden::rg_n2_01_commands_build_the_same_documents_and_errors_as_before` (344 ca, gồm "Case mới" và ca lỗi) | PASS |
| RG-N2-02 | `mongo`, `mongo_commit`, `mongo_metadata`, `mongo_schema`, `mongo_shell`, `mongo_tls`, `mongo_shell_golden` với `S3B_REQUIRE_DB=1` | PASS, 122 pass, 0 fail, 0 skip |
| RG-N2-03 | `mongo_shell_golden::rg_n2_03_commands_before_an_error_are_kept_and_the_position_is_right` | PASS |

### File test đã thêm / sửa
- `rust/tests/mongo_shell_golden.rs` (mới, không cần server)
- `rust/tests/fixtures/mongo_shell_golden.json` (mới)
- `rust/tests/unit/drivers/mongodb/command.rs` (C1)
- `rust/tests/unit/drivers/mongodb/shell.rs` (`Document`/`Bson`, 4 test N2)

Không sửa code production. `rustfmt --check` trên 3 file test `.rs` sạch. Chưa chạy `verify` (chế độ đỏ).
