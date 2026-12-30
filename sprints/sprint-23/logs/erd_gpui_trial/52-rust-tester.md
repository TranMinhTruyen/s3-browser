# rust-tester — SP-23/erd_gpui_trial — U13, RG-U13-01, RG-U13-02 — vòng 1 — 2026-12-30
- Trạng thái: XONG
- Phản hồi log: logs/erd_gpui_trial/51-planner.md
- Tiếp tục từ: không có

## Cần xử lý
không có

## Kết quả
- Chế độ: viết trước. File test mới: `tools/erd-gpui-trial/tests/erd_pointer.rs` (10 test). Không sửa code production.
- Red: `cargo test --locked --release --manifest-path tools/erd-gpui-trial/Cargo.toml --test erd_pointer` FAIL, một lỗi `E0432: unresolved import erd_gpui_trial::erd::pointer`.
- Kiểm khung test trên code hiện tại: chạy bản sao tạm của file, thay import bằng stub của `press`/`is_click` theo bảng plan: 10 passed. Đã xoá bản sao. Nhờ đó các case engine (kể cả kéo bảng, click bảng, click đường nối ở `Select` là mode hiện tại) đúng với `jellyflow` 0.21.0.
- `recheck` đã chạy. `clippy` chưa chạy trên file này (chưa biên dịch được); `rustfmt` đã chạy.

### Test viết trước
| Test (`tests/erd_pointer.rs`) | Mã | PASS cũ / FAIL mới |
|---|---|---|
| `u13_b1_idle_mode_is_hand_and_click_slop_is_5` | U13 b1 | FAIL (E0432) |
| `u13_b1_press_on_background_pans_and_shift_does_nothing` | U13 b1 | FAIL (E0432) |
| `u13_b1_press_on_minimap_or_unpainted_frame_is_hand` | U13 b1 | FAIL (E0432) |
| `u13_b1_press_on_table_port_edge_or_label_is_select` | U13 b1 | FAIL (E0432) |
| `u13_b1_is_click_within_5_pixels` | U13 b1 | FAIL (E0432) |
| `u13_b1_dragging_background_pans_and_keeps_tables_and_selection` | U13 b1 | FAIL (E0432) |
| `u13_b1_shift_dragging_background_changes_nothing` | U13 b1 | FAIL (E0432) |
| `rg_u13_01_dragging_a_table_moves_only_that_table` | RG-U13-01 | PASS với stub trên engine hiện tại / FAIL (E0432) |
| `rg_u13_01_clicking_a_table_or_an_edge_selects_it` | RG-U13-01 | PASS với stub trên engine hiện tại / FAIL (E0432) |
| `rg_u13_02_minimap_never_deselects_and_background_click_still_does` | RG-U13-02 | FAIL (E0432) |

RG không chạy PASS được trên code hiện tại theo đúng file cuối vì assert gọi `press`, là symbol mới.

### Cho rust-ui
- Test cần: `erd::pointer::{IDLE_MODE, CLICK_SLOP, Press, press, is_click}`; `Press` derive `Debug`, `PartialEq`; `is_click(down: erd::Point, up: erd::Point)`.
- Chạy hẹp: lệnh ở mục Red.

### Không test được
- `Screen` (U13 bước 2–4: đặt `IDLE_MODE` khi dựng canvas, `pick_detail` trước `set_tool_mode`, `release` hoãn bằng `defer_in`, bỏ chọn khi click nền): cần cửa sổ thật; kiểm bằng bảng ở bước 5. Test engine chỉ mô phỏng thứ tự đổi mode, không chứng minh `Screen` làm đúng thứ tự đó.
- Kéo minimap ((g) ở bước 5): kiểm chạy thật.
- API engine đủ để gửi sự kiện chuột, không phải bỏ case nào của plan.
