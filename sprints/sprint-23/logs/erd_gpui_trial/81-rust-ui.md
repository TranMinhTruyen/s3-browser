# 81 rust-ui: sửa nhỏ M2, chuyển động của công tắc và control chọn (U5)

## Thiết kế
- `gc/mod.rs`: `ease(theme, ms) -> Transition` (CSS `ease`; `theme.reduced_motion` → 0 ms, `App::reduce_motion` do `transition` tự xử lý) và `mix(from, to, t) -> Hsla` (pha trong sRGB).
- Dùng `gpui_kit::base::motion::transition` (gpui-base 1.2.0, `motion.rs:368`), không tự viết vòng animation. Đảo chiều giữa chừng chạy tiếp từ giá trị hiện tại.
- Switch, checkbox: một tiến độ `t` 0..1 theo `checked`, vị trí và màu nội suy từ `t` (đổi theme/cỡ không kéo theo chuyển động).
- SegmentedControl: đo khung từng đoạn (`canvas` phủ đoạn, state theo key), một nền chọn trượt (`left`, `width`), màu chữ chuyển theo `t`. Khung hình đầu chưa đo thì đoạn đang chọn tự tô nền.

## Đối chiếu Mantine 9.9.2
| Control | React | Trước | Sau |
|---|---|---|---|
| Switch | rãnh màu 150 ms ease; núm 150 ms ease | nhảy | như React |
| Checkbox | nền, viền 100 ms ease; dấu tích mờ→rõ, scale 0,5→1, trượt 0,3125rem, 100 ms ease | nhảy | như React |
| SegmentedControl | nền chọn trượt 200 ms ease; màu chữ 200 ms ease | nhảy | như React |

- Radio: gallery và `gc/` không có. Tab đã có chuyển động riêng.
- Thêm: đoạn đang chọn không còn nền hover (sẽ che nền đang trượt; màu cũ trùng màu chọn nên nhìn không đổi).

## API thiếu trong plan
`gpui_kit::base::motion::{transition, Transition}`, `gpui_kit::base::animation::cubic_bezier` (tra source crate).

## Kiểm tra
- `s3b-check verify --only ui --base bcf8c200`: fmt, clippy, test PASS; kết luận ĐẠT. Lần đầu fmt FAIL (segmented_control.rs), đã `cargo fmt`. Cảnh báo "Test cũ không bị sửa" nằm ở `frontend/`, ngoài task này.
- Build release `erd-gpui-gallery` ở target mặc định (exe không bị giữ): `tools/erd-gpui-trial/target/x86_64-pc-windows-msvc/release/erd-gpui-gallery.exe`.
- Ảnh cửa sổ thật mục inputs, light và dark, cỡ medium: nền chọn đúng vị trí. Chưa xem tay chuyển động, cỡ small/large.

## Ghi chú (không sửa)
Rãnh Switch của Mantine cỡ sm rộng 2,375rem, bản thử đang 2,25rem.
