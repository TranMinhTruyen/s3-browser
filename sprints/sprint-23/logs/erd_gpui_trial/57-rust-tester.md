# rust-tester — SP-23/erd_gpui_trial — U15, RG-U15-01, RG-U15-02, PERF-U15-01 — vòng 1 (viết trước) — 2026-12-30
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
không có

## Kết quả
- Chế độ: viết trước, task U15. Không sửa code production. Chỉ chạy hẹp (bản release), không chạy `verify`.
- File test: `tools/erd-gpui-trial/tests/erd_arrange.rs` (mới, 13 test), `tools/erd-gpui-trial/tests/erd_layout.rs` (thêm 8 test: RG-U15-01 và 7 test U15; 12 test `u3_*` không đổi).
- Hiện tại: cả hai file không biên dịch, chỉ vì `E0432 erd_gpui_trial::erd::arrange` chưa có.
- Để chạy được trên code hiện tại, đã tạm bỏ `use ...arrange::shelf` và `assert_is_shelf` khỏi `erd_layout.rs` rồi khôi phục: 13 PASS (12 `u3_*` + RG-U15-01), 7 test U15 FAIL ở assert.
- Kiểm chính test (vì `rust-ui` không được sửa): chạy 33 test với một bản tham chiếu nháp dựng theo plan trong file tạm (đã xoá, không nằm trong repo): PASS hết. `rustfmt --check` sạch; `clippy -D warnings` sạch với stub tạm của `arrange`. `recheck` đã chạy.

### RG
| Mã RG | Tên test | Kết quả |
|---|---|---|
| RG-U15-01 | `rg_u15_01_one_small_group_keeps_its_old_layout`, `u3_b2_*`, `u3_b3_*` | PASS trên code hiện tại. Mốc 6 `Rect` ghi từ `layout_graph` trước khi có code U15, sai số 1 px |
| RG-U15-02 | test `parse_positions` sẵn có (`tests/positions.rs`), không sửa | Không chạy lại ở lượt này (đường này U15 không đụng khi viết trước); phần `relayout` không gọi `layout_graph`: reviewer đọc diff |

### Test viết trước
| Test | Mã | Code hiện tại | Sau U15 |
|---|---|---|---|
| `erd_arrange::u15_b1_constants`, `u15_b1_shelf_*` (6 test) | U15 b1 | FAIL (không biên dịch) | phải PASS |
| `erd_arrange::u15_b1_wrap_layers_*` (6 test) | U15 b1 | FAIL (không biên dịch) | phải PASS |
| `u15_b3_unrelated_tables_form_a_landscape_block` (1031 bảng) | U15 b3–4 | FAIL: 256 x 321344 | phải PASS |
| `u15_b3_self_references_count_as_unrelated` | U15 b3 | FAIL: 256 x 43160 | phải PASS |
| `u15_b4_many_chains_and_loose_tables_form_a_landscape_block` | U15 b2, b4 | FAIL: 1008 x 124772 | phải PASS |
| `u15_b4_many_pairs_form_a_landscape_block` | U15 b2, b4 | FAIL: 632 x 173096 | phải PASS |
| `u15_b2_a_group_keeps_its_own_layout_among_other_tables` | U15 b2, b4 | FAIL: khối bảng rời không cách nhóm 120 px | phải PASS |
| `u15_b2_hub_referenced_by_600_tables_is_not_one_tall_column` | U15 b2 | FAIL: 632 x 100760 | phải PASS |
| `perf_u15_01_layout_of_1000_pairs_within_1100_ms` | PERF-U15-01 | FAIL ở assert tỉ lệ (632 x 333620); mốc giờ đã đạt | phải PASS |

### Lệnh hẹp
`cargo test --locked --release --manifest-path tools/erd-gpui-trial/Cargo.toml --test erd_arrange --test erd_layout`
(PERF bị `ignore` ở bản debug.)

### Không test được
- Ảnh Fit view và minimap 1000/2000 bảng (U15 bước 6), README (bước 5).

### Ghi nhận (ngoài phạm vi plan, không assert)
- Theo đọc plan: một nhóm nối nhau rất nhiều tầng (chuỗi FK dài) vẫn trải ngang, vì `wrap_layers` chỉ bẻ tầng cao.
