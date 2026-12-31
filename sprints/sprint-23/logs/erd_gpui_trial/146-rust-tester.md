# rust-tester — SP-23/erd_gpui_trial — U24 (b2, b3, b5), RG-U24-01, RG-U24-02 — vòng 1 — 2026-12-31
- Trạng thái: XONG (viết trước: test mới đang đỏ vì thiếu tên trong hợp đồng)
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
1. **Cần hỏi người dùng** (planner xem trước): plan không đặt tên field của `theme::glass::Backdrop`, nên `u24_b3_text_stays_readable_on_glass` chép cứng 5 màu nền ở U24 bước 3. Test chỉ gọi `glass::backdrop(mode)`, không phát hiện được khi hàm trả màu khác (kể cả khi chỉnh màu theo `kinh.md` §Số làm hỏng độ đọc được). "Test nền màu mẫu kiểm độ đọc được bằng màu nào?"
   - Planner đặt tên field của `Backdrop` trong `kinh.md`, rust-tester đọc màu thật từ hàm (Recommended)
   - Giữ 5 màu chép cứng, ai chỉnh màu nền phải báo để sửa test
2. **Báo cho planner**: `kinh.md` ghi "bottom = mix(color, đen, 0,10)", còn `tokens::mix(a, b, t)` có `t` là tỉ lệ của `a`. Gọi đúng nguyên văn `mix(color, black, 0.10)` cho ra 90% đen. Đề nghị ghi rõ "10% đen" (`mix(black, color, 0.10)`). `u24_b3_filled_keeps_white_text_readable` chỉ đòi đáy tối hơn đỉnh và tương phản chữ trắng không giảm, nên không bắt được lỗi 90% đen.

## Kết quả
### Kiểm
- `cargo test --locked --release` hẹp, không chạy `verify` (viết trước).
- Trước khi thêm test mới (code sau U24 bước 1): `gallery_glass` (2 test RG và 1 test thử `App` headless, test thử đã bỏ), `theme_tokens`, `theme_kit`, `component_style`, `gallery_u5`..`u9`, `gallery_tabs`, `field_input_u6`: PASS hết, 0 fail, 0 ignored.
- Sau khi thêm: `--test gallery_glass --test gallery_u5` exit 101. Chỉ có lỗi thiếu tên trong hợp đồng: E0432 `cli::GlassMode`, `theme::glass`; E0425 `theme::GlassMode`; E0560/E0609 field `GalleryArgs.glass`. Vì dừng ở lỗi phân giải tên, lỗi lệch chữ ký (nếu có) chỉ lộ sau khi các tên này tồn tại.
- `s3b-check recheck`: đã chạy.

### Test viết trước (`tools/erd-gpui-trial/tests/gallery_glass.rs`)
"Đỏ" = cả file chưa biên dịch.

| Test | Mã | Code cũ | Code mới chưa viết |
|---|---|---|---|
| `rg_u24_01_gallery_reads_old_flags_as_before` | RG-U24-01 | PASS | đỏ |
| `rg_u24_01_erd_parse_rejects_the_glass_flag` | RG-U24-01 | PASS | đỏ |
| `u24_b2_*` (5 test: mặc định off, ba giá trị, không đổi field khác, giá trị sai, usage) | U24 b2 | — | đỏ |
| `u24_b3_*` surface, popover, root_tint, filled, over, contrast, độ đọc được (7 test) | U24 b3 | — | đỏ |
| `u24_b3_glow_*` (3 test) | U24 b3 | — | đỏ |
| `u24_b3_strips_*` (4 test, gồm ≤ 24 ô) | U24 b3 | — | đỏ |
| `u24_b3_press_*`, `u24_b3_lift_*` | U24 b3 | — | đỏ |
| `u24_b5_active_is_some_only_when_glass_is_on` | U24 b5 | — | đỏ |

Giả định của test: `theme::glass` là module public; `theme` re-export `GlassMode`; `strips` trả `(x, y, w, h)`; `active` chạy được trên `App` của `gpui_kit::platform::headless()` (không thêm dependency).

### Kịch bản hồi quy của plan
| Mã RG | Tên test | Kết quả |
|---|---|---|
| RG-U24-01 | hai test `rg_u24_01_*`; `gallery_u5.rs` | PASS trên code cũ; hiện đỏ do field `glass` chưa có |
| RG-U24-02 | `theme_tokens`, `theme_kit`, `component_style`, `gallery_u5`..`u9`, `gallery_tabs`, `field_input_u6` | PASS trên code cũ, giữ nguyên assert |

### File đã đổi
- Mới: `tools/erd-gpui-trial/tests/gallery_glass.rs`.
- `tools/erd-gpui-trial/tests/gallery_u5.rs`: chỉ thêm import `GlassMode` và `glass: GlassMode::Off` trong `gallery_defaults()` (plan cho phép), không đổi assert.

### Không test được
- `set_look`, phần vẽ `layer`, nối gallery và nền (bước 4, 6–9): `rust-ui` kiểm bằng ảnh và số theo plan.
- Phần chạy thật của RG-U24-02 (ảnh ERD so với `out/glass/erd-before/`, `-TabDrag`, `-MongoRow`): `rust-ui`.
- U24 không có case `PERF` riêng; giới hạn ≤ 24 ô đã có test.
