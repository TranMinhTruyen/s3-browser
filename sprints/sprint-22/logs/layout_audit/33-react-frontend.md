# react-frontend — SP-22/layout_audit — F2 (ND2; RG-F2-01) — vòng 9 — 2026-12-27
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/32-react-tester.md
- Tiếp tục từ: không có

## Cần xử lý
Ghi nhận cho verifier/orchestrator (không chặn, chưa đo trong app):
- Sau khi thả hoặc Esc, việc cuộn tới tab đang chọn giờ chạy ở mốc 300ms (trước: 150ms). Chỉ thấy khi tab đang khuất hoặc mất chân; verifier đo sau khi hết chuyển động.
- Suy luận, chưa tái hiện: `settle` hẹn từ sự kiện scroll cuối của autoscroll vẫn có thể chạy khi tab còn trượt; chỉ gây lệch nếu đúng lúc đó khoảng trái đo được rơi vào 0..32px.

## Thiết kế
- F2: `TabScroller` (sửa hẹn giờ của effect kết thúc kéo) — vào: `isDragging` về `false`; ra: sau 300ms (`DRAG_END_DELAY`) cuộn tab đang chọn vào tầm nhìn rồi `settle`; lỗi: không có.
  Vì sao: transition `transform` của dnd-kit dài 200ms, chờ qua hẳn là đủ, chạy được cả khi không có `transitionend`, chỉ tác động lúc kết thúc kéo. Đã cân nhắc nghe `transitionend` trong effect (cuộn hai lần, phải tự gỡ listener). Ước lượng: +3 dòng, 0 hàm mới.

## Kết quả
- Đã làm: F2 (Esc sau autoscroll). Không có task bỏ lại.
- Nguyên nhân: hẹn giờ 150ms cuộn khi ô tab còn đang trượt về (200ms) nên đích cuộn lệch đúng phần chưa trượt xong.
- File đã sửa: `frontend/src/components/tabs/TabScroller.tsx` (hằng `DRAG_END_DELAY`, effect theo `isDragging`). Không đổi locale, test.
- Test viết trước → pass: `src/test/components/tabs` 306/306 (gồm 3 ca Esc mới và "does not pull the selected tab back"); `vitest related` 395/395 (22 file), không thấy warning.
- Coverage `TabScroller.tsx`: dòng 100%, nhánh 96,8%; dòng đã đổi đều được phủ.
- `tsc --noEmit` PASS. `s3b-check verify --only fe --skip-tests`: tsc, oxlint, knip, có test, không console.* PASS; biome FAIL do `frontend/tsconfig.json` format (ngoài file của vòng này, như log 30); CẢNH BÁO test cũ: `TabFrame.endGap.test.tsx`, `TabScroller.test.tsx` (plan đã cho phép).
- Đã rà lại: 1/1 file đã đổi của vòng này; lỗi tự tìm thấy: không có.
- Function/hook đã sửa: `TabScroller` (effect kết thúc kéo).
- Test cũ cần cập nhật theo plan: không có.
- Cỡ giao diện: chưa xem tay (không đổi bố cục).
- Log đã đọc: `sprints/sprint-22/logs/layout_audit/32-react-tester.md`, `30-react-frontend.md`, `31-verifier.md`.
