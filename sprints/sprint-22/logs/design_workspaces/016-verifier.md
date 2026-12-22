# 016 verifier — design_workspaces (vòng 2)
Trạng thái: FAIL (spec verify, không phải code)

## s3b-check verify
Kết luận ĐẠT: tsc, oxlint, biome, knip, vitest (243 file, 5664 test), console sạch, coverage 28 file đạt, "File FE đổi có test" PASS. CẢNH BÁO "Test cũ không bị sửa": các file nêu đều nằm trong danh sách cho phép của plan. Không còn `tintedColor` trong `frontend/src`; grep tiêu chí F5 chỉ còn `box-shadow: none` (MainLayout) và `DEFAULT_PROFILE_COLOR` (hằng màu profile, được loại trừ). RG-F3-03 nằm trong UploadPickerModal.test.tsx, pass cùng vitest. Không đổi Go/Rust.

## Playwright (6 case, 0 ĐẠT, 6 KHÔNG ĐẠT, đều do spec)
- 01: đo `borderLeftColor` nhưng vạch trái là `::before` → thực tế rgb(224,224,224).
- 02: nút Close khớp 2 phần tử; 6 ảnh đầu đã chụp.
- 03: không thấy `input[type=file]` trong `dialog.last()`.
- 04, 05: cây SQL chưa mở schema `public` nên không thấy `orders` (B1, Q2 chưa kiểm).
- 06: ô tìm bucket thu gọn sau nút kính lúp.

Ghi chú: profile test tích luỹ trong lần chạy (bucket zz-vf-dsw-* trên MinIO), chưa dọn.
