# react-tester — SP-22/layout_audit — F2 (ND2; RG-F2-01) — vòng 10 (bổ sung) — 2026-12-27
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/36-react-frontend.md
- Tiếp tục từ: không có

## Cần xử lý

### Lỗi cho react-frontend (`frontend/src/components/tabs/TabScroller.tsx:208-230`, `:243`, `:325`)
CHAN-SAU-DONG: bấm nút đóng một tab bên trái trong 300ms sau khi thả hoặc Esc, tab đang chọn rơi vào 0..32px thì chân trái không được chỉnh. Test: `frontend/src/test/components/tabs/TabScroller.dragEnd.test.tsx`, nhóm `closing a tab on the left right after ... > 100 ms later`, 6 FAIL (thả, Esc x còn 8 / 20 / 32px).
- Mong đợi: như khi đóng ngoài khoảng chờ (vòng 6): gap > 32 và <= 40px.
- Thực tế: đứng nguyên 8 / 20 / 32px.
- Vì sao: nút đóng nằm trong vùng cuộn nên `onPointerDownCapture` đặt `touched`, hẹn giờ 300ms bỏ về; sự kiện đổi cỡ hàng tab trong khoảng chờ bị `schedule` bỏ qua vì `scrollLeft` không đổi. Không còn ai gọi `settle`.
- Lưu ý khi sửa: nhấn giữ thân tab rồi có `transitionend` / `scroll` / đo lại hàng tab (bề rộng không đổi) thì dải vẫn phải đứng yên (10 test `pressing on a tab right after ...` đang PASS).

## Kết quả
- Chế độ: Sprint bổ sung (vòng 10), task F2 / RG-F2-01.
- vitest `src/test/components/tabs`: 366 PASS / 6 FAIL (372); cả 6 là test mới nêu trên. Console: không thấy warning. `tsc --noEmit` PASS; biome PASS ở file test.

| Test mới | Mã | Trên code hiện tại |
|---|---|---|
| `pressing on a tab right after the drop / Escape`: `transitionend` (0, 32px), `scroll` không xê dịch (8, 20px), đo lại hàng tab (20px), 10 test | ND2 | PASS |
| `closing a tab ... 100 ms later`: còn 8 / 20 / 32px, 6 test | ND2 | FAIL mới |
| `closing a tab ... 100 ms later`: còn 40px thì để yên, 2 test | ND2 | PASS (đối chứng) |
| `closing a tab ... 600 ms later`: 8 / 20 / 32 / 40px, 8 test | ND2 | PASS (đối chứng) |

- Đã kiểm test không rỗng: tạm bỏ lệnh nhấn giữ thì cả 10 test `pressing on a tab` FAIL (dải bị dịch); đã trả file về như cũ.
- Coverage `TabScroller.tsx` (chạy `src/test/components/tabs`): dòng 100%, nhánh 97,11%.
- Kịch bản hồi quy: RG-F2-01 PASS (test cũ giữ nguyên).
- File test sửa: `frontend/src/test/components/tabs/TabScroller.dragEnd.test.tsx` (chỉ thêm test và import). Không sửa test cũ, helper, code production.
- `s3b-check verify`: chưa chạy vì còn 6 test FAIL chờ react-frontend.
- Không test được: thời gian thật của animation đóng tab và sự kiện `ResizeObserver` trong WebView2 (jsdom không có layout).
