# rust-tester — SP-23/erd_gpui_trial — U24 (b3, sửa test theo plan mới) — vòng 1 — 2026-12-31
- Trạng thái: XONG (viết trước: cả file còn đỏ vì thiếu tên trong hợp đồng)
- Phản hồi log: hai mục "Cần xử lý" của `146-rust-tester.md` đã được plan giải quyết (field của `Backdrop`, "10% đen")
- Tiếp tục từ: `146-rust-tester.md`

## Cần xử lý
Không có.

## Kết quả
### Kiểm
- `cargo test -q --locked --release --test gallery_glass`: exit 101, 6 lỗi, chỉ do thiếu tên (`cli::GlassMode`, `theme::glass`, `theme::GlassMode`, field `GalleryArgs.glass`). Dừng ở lỗi phân giải tên nên lỗi lệch chữ ký (`Backdrop`, `Spot`) chỉ lộ khi các tên này có.
- `rustfmt --check` file test: sạch. `s3b-check recheck`: đã chạy. Không chạy `verify` (viết trước).

### Test viết trước (`tools/erd-gpui-trial/tests/gallery_glass.rs`)
| Test | Mã | Code cũ | Code mới chưa viết |
|---|---|---|---|
| `u24_b3_backdrop_uses_the_planned_colors` (mới): `from`, `to`, `spots` (màu, `x`, `y`, `radius`), hai theme | U24 b3 | — | đỏ |
| `u24_b3_text_stays_readable_on_glass`: 5 màu nền lấy từ field của `glass::backdrop(mode)` | U24 b3 | — | đỏ |
| `u24_b3_filled_keeps_white_text_readable`: thêm `bottom` = 10% đen + 90% màu gốc, và trắng → `#e6e6e6` | U24 b3 | — | đỏ |

Các test khác giữ nguyên.

### Kịch bản hồi quy của plan
RG-U24-01, RG-U24-02: không đổi so với log 146 (không sửa test, không chạy lại).

### File đã đổi
- `tools/erd-gpui-trial/tests/gallery_glass.rs`
