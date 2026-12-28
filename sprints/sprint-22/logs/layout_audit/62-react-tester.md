# react-tester — SP-22/layout_audit — V61-1 — vòng 19 — 2026-12-28
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/61-verifier.md
- Tiếp tục từ: không có

## Cần xử lý
- Lỗi cho react-frontend — V61-1 (nhỏ): [chromeTab.module.css](../../../../frontend/src/components/tabs/chromeTab.module.css), rule của `.strip` (dải `role="tablist"`) chưa khai bề rộng. Mong đợi: bề rộng có hiệu lực là `round(down, 100%, 1px)`, không bị `min-width`/`max-width`/style inline ghi đè. Thực tế: không có khai báo `width` (`''`). Test: `TabFrame.stripWidth.test.tsx` (2 case đang FAIL). Thêm `width` riêng cho `.strip`; không gộp vào nhóm `.strip, .root, .picture`.

## Kết quả
### Test viết trước
| File / tên test | Mã | Trên code hiện tại |
|---|---|---|
| `frontend/src/test/components/tabs/TabFrame.stripWidth.test.tsx` / rounds the strip width down to whole pixels while the tabs fit | V61-1 | FAIL mới (`expected '' to be 'round(down,100%,1px)'`) |
| cùng file / keeps that width once the tabs overflow and the scroll arrows appear | V61-1 | FAIL mới (cùng lỗi) |

- Test đọc cascade của mọi rule đã nạp, gồm `style.css`, `@mantine/core/styles.css`, `design.css` và CSS module, cộng style inline.
- Đã thăm dò tạm (chèn rule đề xuất bằng thẻ `<style>` trong test, sau đó gỡ): 2/2 PASS, nên jsdom giữ được giá trị `round(down, ...)` và test sẽ xanh khi rule có hiệu lực.
- Toàn bộ `src/test/components/tabs`: 529 PASS, 2 FAIL (đúng 2 test mới). Output vitest không thấy warning. biome sạch trên file mới (chỉ có thông báo lệch phiên bản schema của `biome.json`, có sẵn).
- jsdom không tính layout: khe cuối dải (`viewport.right - tabCuối.right = --chrome-foot` ±0,1) phải đo lại trong app thật.
- Chế độ viết trước: không chạy coverage và `s3b-check verify`. Không sửa code production.

### File test tạo mới
- `frontend/src/test/components/tabs/TabFrame.stripWidth.test.tsx`
