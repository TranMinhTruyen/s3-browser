# rust-tester — SP-23/erd_gpui_trial — U11 b4 (viết trước) — vòng 1 — 2026-12-29
- Trạng thái: XONG
- Phản hồi log: `18-rust-ui.md`
- Tiếp tục từ: không có

## Cần xử lý
- rust-ui: `tests/erd_font.rs` import `erd_gpui_trial::erd::table_node::quantize_font`, chữ ký theo plan §Dữ liệu và chữ ký của U11.
- Không có "Lỗi cho rust-ui", không có "Cần hỏi người dùng".

## Kết quả
- Chế độ: viết trước, task U11 case b4. Không có RG.
- File thêm: `tools/erd-gpui-trial/tests/erd_font.rs` (5 test). Không sửa test cũ, không sửa `src/`.
- Chạy hẹp: `cargo test --locked --release -q --test erd_font` → exit 101, `error[E0432]: unresolved import erd_gpui_trial::erd::table_node::quantize_font`. Cả 5 test FAIL vì không biên dịch; thân test chưa được trình biên dịch kiểm kiểu.
- `rustfmt --check` trên file mới: đạt. Không chạy `verify`, không chạy lại test cũ (viết trước).
- `s3b-check recheck`: đã chạy.
- Ngoài case của plan: làm tròn gần nhất (12,15 và 12,35, loại cắt xuống và làm tròn lên); 0 và 0,25; 101 mức zoom từ 1,0 đến 1,1 với cỡ 12 chỉ sinh 6 cỡ chữ; zoom 0,3 đến 2 với cỡ 10/12/14/17: là bội 0,25 và lệch không quá 0,125 px. Điểm chính giữa hai bội không assert vì plan không chốt.

### Không test được
- Ba chỗ `text_size` trong `node_renderer` (`erd/screen.rs`: header `font.sm`, hàng `font.xs`, nhãn khoá `font.micro`) có gọi `px(quantize_font(font * zoom))` hay không: cần cửa sổ GPUI. Test của hàm vẫn PASS nếu quên nối một chỗ, nên kiểm bằng đọc code.
- Số đo lại cổng 1 sau bước 4: theo "Cách đo lại" của plan.

### Test viết trước
| Test (`erd_font.rs`) | Mã | Cũ | Mới |
|---|---|---|---|
| `u11_b4_font_size_rounds_to_the_nearest_quarter_pixel` | U11 b4 | không có | FAIL |
| `u11_b4_font_size_never_goes_below_a_quarter_pixel` | U11 b4 | không có | FAIL |
| `u11_b4_nearby_zoom_levels_share_one_font_size` | U11 b4 | không có | FAIL |
| `u11_b4_a_zoom_sweep_produces_few_distinct_font_sizes` | U11 b4 | không có | FAIL |
| `u11_b4_quantized_size_stays_within_an_eighth_of_a_pixel` | U11 b4 | không có | FAIL |
