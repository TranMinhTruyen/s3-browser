# rust-tester — SP-23/erd_gpui_trial — U21 (viết trước), RG-U21-01, PERF-U21-01 — vòng 1 — 2026-12-30
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-23/logs/erd_gpui_trial/87-rust-ui.md, 90-rust-ui.md
- Tiếp tục từ: không có

## Cần xử lý
không có

## Kết quả
`tools/erd-gpui-trial/tests/ram.rs` thêm 19 test U21 (file đỏ đúng lý do cho tới khi `rust-ui` thêm `MINIMAP_MERGE_MIN`, `merge_minimap` vào `erd/canvas.rs`): `E0432: unresolved imports erd_gpui_trial::erd::canvas::MINIMAP_MERGE_MIN, merge_minimap`. Trong lúc đó `cargo test` cả crate và 9 test U19, U20 của `ram.rs` không biên dịch.

Lệnh hẹp (trong `tools/erd-gpui-trial`): `cargo test --locked --release -q --test ram -- --nocapture` (mốc 1 ms chỉ chạy ở release, bản debug ignore).

### Test viết trước
| Test (`ram.rs`) | Mã | PASS cũ / FAIL mới |
|---|---|---|
| `erd_canvas.rs` (19 test), `erd_pointer.rs` (15 test) sẵn có, không sửa | RG-U21-01 | PASS cũ (34/34) |
| `rg_u21_01_merging_starts_at_300_tables` | RG-U21-01 | FAIL (chưa có hằng) |
| `u21_b2_*` (16 test) | U21 b2 | FAIL (không biên dịch) |
| `perf_u21_01_2000_tables_become_at_most_1000_shapes` | PERF-U21-01 (số hình) | FAIL (không biên dịch) |
| `perf_u21_01_merging_2000_tables_within_1_ms` | PERF-U21-01 (thời gian) | FAIL (không biên dịch) |

- Kiểm chính các test: chạy tạm 19 test mới cùng 9 test cũ của `ram.rs` với một bản tham chiếu `merge_minimap` viết theo §Dữ liệu và chữ ký của U21 (file test tạm, đã xoá): 28/28 PASS ở release; số hình ở 2000 bảng là 419 (trần 1000). Số thật lấy lại từ code của `rust-ui`.
- Test so toạ độ tránh giá trị đúng nửa ô (.5); không assert ca rect chỉ chạm mép `panel`.
- Đã chạy `s3b-check recheck`. Không sửa code production.

### Không test được (kiểm bằng ảnh, U21 bước 1, 3–5)
- `build_diagram` (ngưỡng gắn resolver, `appearance` gọi tối đa một lần, buffer dùng lại) và `lens_painter` (màu, thứ tự vẽ, `clear()` ở mọi đường thoát): cần cửa sổ thật. Phần này của PERF-U21-01 do review kiểm.
- RG-U21-01 phần chạy thật: ảnh (d), (f).
- Bước 6: số đo và tài liệu.
