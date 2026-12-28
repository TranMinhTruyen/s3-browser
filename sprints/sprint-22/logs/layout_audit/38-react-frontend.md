# react-frontend — SP-22/layout_audit — F2 (ND2; RG-F2-01) — vòng 10 (tiếp) — 2026-12-27
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/37-react-tester.md, 36-react-frontend.md
- Tiếp tục từ: không có

## Cần xử lý
Cho verifier (đo trong app, jsdom không mô phỏng được):
- Thả hoặc Esc sau autoscroll rồi trong 300ms bấm đóng một tab bên trái (cả khi bấm sát mốc 300ms): tab đang chọn không mất chân trái.
- Nhấn giữ một tab trong 300ms sau thả/Esc: dải đứng yên.

## Thiết kế
- F2: `TabScroller` (sửa) — vào: số tab không đang đóng lúc thả/Esc và lúc hết 300ms; ra: dải đã bị nhấn mà một tab đã đóng trong khoảng chờ thì vẫn gọi `settle` (chỉ chỉnh chân, không `scrollIntoView`); lỗi: không có.
  Vì sao: đếm tab không bị `transform` của tab đang trượt về làm sai, khác `scrollWidth`; không thêm ref, effect, prop.

## Kết quả
- CHAN-SAU-DONG: đã sửa trong `frontend/src/components/tabs/TabScroller.tsx`.
- `src/test/components/tabs`: 372/372 PASS (gồm 6 ca đang fail và 10 ca nhấn giữ tab); `vitest related` 461/461 (23 file), không thấy warning.
- Coverage `TabScroller.tsx`: dòng 100%, nhánh 97,16%; dòng đã đổi đều được phủ.
- `tsc --noEmit` PASS. `s3b-check verify --only fe --skip-tests --base 325b3f34`: tsc, oxlint, knip, có test, không console.* PASS; biome FAIL do format `frontend/tsconfig.json` (ngoài phạm vi được sửa của vòng này, như log 36); CẢNH BÁO test cũ: `TabFrame.endGap.test.tsx`, `TabScroller.test.tsx` (vòng này không sửa).
- Đã rà lại: 1/1 file đã đổi; không có lỗi tự tìm thấy.
- Function/hook đã sửa: `TabScroller` (effect kết thúc kéo), thêm `countTabs`.
- Test cũ cần cập nhật theo plan: không có. File test không sửa.
- Cỡ giao diện: chưa xem tay (không đổi bố cục).
- Log đã đọc: `37-react-tester.md`, `36-react-frontend.md`.
