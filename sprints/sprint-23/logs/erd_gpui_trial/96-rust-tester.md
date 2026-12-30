# rust-tester — SP-23/erd_gpui_trial — U23 b2, PERF-U23-01, RG-U23-01 (viết trước) — vòng 1 — 2026-12-30
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-23/logs/erd_gpui_trial/95-rust-ui.md
- Tiếp tục từ: không có

## Cần xử lý
không có

## Kết quả

Crate: `tools/erd-gpui-trial`. Chế độ viết trước nên không chạy `verify`; không sửa `src/`. `gallery_u8.rs` giữ tắt.

### Trạng thái đỏ trên code hiện tại
`cargo test --locked --release --test ram`: exit 101, lỗi duy nhất `E0432 unresolved import erd_gpui_trial::erd::table_node::compact_card` (`tests/ram.rs:21`). Cả file `ram.rs` không biên dịch cho tới khi có `compact_card`; rust-analyzer sẽ báo lỗi ở file này, đúng mong đợi.

Trước khi thêm test U23, `ram.rs` biên dịch và PASS 37/37 trên code hiện tại.

### Test viết trước (`tests/ram.rs`)
| Test | Mã | Code hiện tại | Bản mẫu `compact_card` |
|---|---|---|---|
| `rg_u23_01_card_size_radius_and_thresholds_are_unchanged` | RG-U23-01 | không biên dịch (chỉ dùng symbol đã có) | PASS |
| `u23_b2_compact_card_is_background_header_then_border` | U23 b2 | FAIL (biên dịch) | PASS |
| `u23_b2_compact_card_paints_the_given_style` | U23 b2 | FAIL (biên dịch) | PASS |
| `perf_u23_01_2000_tables_are_6000_quads_without_allocating` | PERF-U23-01 | FAIL (biên dịch) | PASS |
| `perf_u23_01_cards_of_2000_tables_within_1_ms` (chỉ release) | PERF-U23-01 | FAIL (biên dịch) | PASS |

Bản mẫu làm trên bản sao crate trong thư mục tạm (đã xoá, không đưa vào repo): `ram` 42 PASS, clippy `-D warnings` sạch.

### Kịch bản hồi quy
| Mã RG | Tên test | Kết quả |
|---|---|---|
| RG-U23-01 | Test hiện có: `erd_style`, `erd_font`, `erd_rows`, `erd_layout`, `erd_pointer` (gồm RG-U13-01, `hand_cursor`), `cli_inputs`, `positions`, `ram` (`node_style`, `shows_header_text`) | PASS trên code hiện tại, giữ nguyên assert |
| RG-U23-01 | `rg_u23_01_card_size_radius_and_thresholds_are_unchanged` (cỡ card, `radii.md`, `MIN_ZOOM`, `DETAIL_MIN_ZOOM`) | PASS trên bản mẫu |
| RG-U23-01 | Cặp ảnh ở bước 4, (a)–(f) ở bước 5 | không unit test được: cần cửa sổ thật |

### Hàm đã kiểm
| Hàm | Nơi gọi | Kịch bản |
|---|---|---|
| `compact_card` (mới) | `node_renderer` (`src/erd/screen.rs`, nhánh `compact`) | zoom 0,1, 0,49, 0,499; 3 cỡ; 2 theme; chọn và không; gốc lệch và gốc âm; bảng 0 cột (header cao bằng card); `style` tự dựng; không cấp phát |

### File test đã thêm / sửa
- `tools/erd-gpui-trial/tests/ram.rs`: 5 test U23.

### Không test được
- `node_renderer` nhánh `canvas`: shape tên, `…`, đổi `\n` thành dấu cách, content mask, thứ tự vẽ tên giữa quad 1 và 2, không shape tên bảng ngoài khung nhìn: phần vẽ, kiểm ở bước 4 và 5.
- Bước 1, 6: ảnh và số đo.

### Khác
- Đã chạy `s3b-check recheck`.
