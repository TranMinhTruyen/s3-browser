# rust-tester — SP-23/erd_gpui_trial — U22, RG-U22-01 (viết trước) — vòng 1 — 2026-12-30
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-23/logs/erd_gpui_trial/92-rust-ui.md
- Tiếp tục từ: không có

## Cần xử lý
không có

## Kết quả

Crate: `tools/erd-gpui-trial`. Chế độ viết trước nên không chạy `verify`; không sửa `src/`. `gallery_u8.rs` giữ tắt; không viết test U23.

### Trạng thái đỏ trên code cũ
`cargo test --locked --release --no-run --tests`: exit 101, chỉ lỗi E0308 (`String` so với `SharedString`): `ram.rs` 10, `schema_sql.rs` 2, `metadata.rs` 2. Đây là đỏ đúng của một thay đổi kiểu.

Vì ba file đó không biên dịch được trên code cũ, hành vi được chạy trước khi thêm assert kiểu: RG và b1–b5 PASS 35/35 trên code cũ (kỳ vọng khớp hành vi cũ); thêm hai test PERF thì 36 PASS, 1 FAIL.

### Test viết trước (`tests/ram.rs`)
| Test | Mã | Code cũ (chưa assert kiểu) | Code cũ (bản cuối) |
|---|---|---|---|
| `rg_u22_01_sql_of_200_tables_is_unchanged` | RG-U22-01 | PASS | không biên dịch |
| `u22_b1_every_string_of_the_metadata_is_kept_byte_for_byte` | U22 b1, b3 | PASS | FAIL (biên dịch) |
| `u22_b2_generate_gives_the_same_strings_every_time` | U22 b2 | PASS | FAIL (biên dịch) |
| `u22_b3_columns_of_a_foreign_key_are_still_marked` | U22 b3 | PASS | FAIL (biên dịch) |
| `u22_b4_sql_keeps_column_lists_order_and_quotes` | U22 b4 | PASS | không biên dịch |
| `u22_b5_graph_labels_the_first_pair_with_the_key_name` | U22 b5 | PASS | FAIL (biên dịch) |
| `u22_b5_column_view_name_with_and_without_the_marker` | U22 b5 | PASS | FAIL (biên dịch) |
| `perf_u22_01_column_is_not_bigger_than_with_two_strings` | PERF-U22-01 | PASS (test chặn: 56 ≤ 56, đúng theo plan) | không biên dịch |
| `perf_u22_01_cloning_a_schema_allocates_only_its_vectors` | PERF-U22-01 | FAIL: 15655 lần cấp phát, cần 388 | không biên dịch |

### Kịch bản hồi quy
| Mã RG | Tên test | Kết quả |
|---|---|---|
| RG-U22-01 | `rg_u22_01_sql_of_200_tables_is_unchanged`: mốc `(độ dài, FNV-1a)` = `(262_878, 11_710_885_820_745_950_780)` ghi bằng code cũ | PASS trên code cũ |
| RG-U22-01 | `schema_sql.rs`, `metadata.rs`, `erd_graph.rs`, `cli_inputs.rs`, `erd_style.rs` giữ nguyên giá trị assert | PASS trên bản mẫu U22 (dưới) |

### Kiểm test đạt được sau U22
Sửa thử U22 trên một bản sao tạm của crate (không đưa vào repo), chạy `ram`, `schema_sql`, `metadata`, `erd_graph`, `erd_style`, `cli_inputs`, `erd_search`, `positions` (bản debug): tất cả PASS, `ram` 36 PASS và 1 ignored (`perf_u21_01`, chỉ chạy ở release). Vậy mốc 388 lần cấp phát đạt được. `cargo check --tests` cho mọi target cũng sạch.

Khi làm bước 5, ngoài các file plan liệt kê, chỗ gán `link.label = edge.label.clone();` ở `src/erd/screen.rs:858` phải đổi sang `String` (plan bước 5 đã nêu).

### Hàm đã kiểm
| Hàm | Nơi gọi đã kiểm | Kịch bản |
|---|---|---|
| `from_metadata` | `generate`, `cli`, test metadata | chuỗi rỗng, 23 byte, 24 byte, tiếng Nhật, có dấu `"`; cột FK vẫn `is_fk` |
| `generate` | `to_sql`, đo RAM | gọi hai lần cho cùng chuỗi |
| `to_sql` | RG, `schema_sql.rs` | FK nhiều cột, tên có `"`, thứ tự cột |
| `build_graph` | `screen.rs` | nhãn chỉ ở cặp cột đầu, bằng tên FK |
| `column_view` | vẽ node bảng | có và không có marker, kể cả tên vượt 23 byte khi thêm ` *` |

### File test đã thêm / sửa
- `tools/erd-gpui-trial/tests/ram.rs`: 9 test U22 và allocator đếm theo thread.
- `tools/erd-gpui-trial/tests/fixtures/mod.rs`: `.to_string()` đổi thành `.into()`.
- `tools/erd-gpui-trial/tests/metadata.rs`: `.into()`; `strings` trả `Vec<SharedString>`.
- `tools/erd-gpui-trial/tests/schema_sql.rs`: `names` trả `Vec<SharedString>`; `|n| n.as_str()`; hai dòng phía DDL (vẫn là `String`) đổi cách dựng giá trị so sánh, giá trị assert giữ nguyên.
- `tools/erd-gpui-trial/tests/erd_graph.rs`: `label.map(Into::into)`.

### Không test được
- `screen.rs` (đổi nhãn sang `String` cho jellyflow): phần vẽ.
- U22 bước 6 và điều kiện PWS `fit` giảm ≥ 2 MB so với u21: đo bằng `scripts/measure-ram`, không phải unit test.

### Khác
- Đã chạy `s3b-check recheck`.
- `perf_generate.rs` giữ nguyên ngưỡng cũ.
