# react-frontend — SP-22/layout_audit — F2 (ND2; RG-F2-01) — vòng 8 — 2026-12-27
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/29-react-tester.md
- Tiếp tục từ: không có

## Cần xử lý
Ghi nhận cho verifier/orchestrator (không chặn, chưa đo trong app):
- Thả/Esc xong, tab chọn khuất hoặc nằm trong vòng 34px từ mép giờ được `scrollIntoView` (nhảy tức thì, không trượt 300ms như `settle`), dừng ở gap khoảng 34px thay vì 33px. Verifier đừng đòi đúng 33.
- Phía phải (thả lúc đang tự cuộn sang phải) cũng đi qua cùng dòng này nhưng chưa có test.
- Esc sau autoscroll (ghi nhận 3 của log 28): giờ cũng cuộn tới tab chọn, nhưng đo ở mốc 150ms lúc tab có thể còn trượt (200ms) nên theo suy luận vẫn có thể khuất một phần; chưa có test.

## Thiết kế
- F2: `TabScroller` (sửa effect kết thúc kéo) — vào: `isDragging` về `false`; ra: sau 150ms cuộn tab đang chọn vào tầm nhìn (`scrollActiveIntoView` có sẵn) rồi `settle`; lỗi: không có.
  Vì sao: chỉ chạy lúc kết thúc kéo nên không đụng `keepFoot`/`settle` sau khi cuộn. Đã cân nhắc cho `keepFoot` nhận `gap < 0` (kéo dải về sau mọi lần cuộn, sai). Ước lượng: +4 dòng, 0 hàm mới.

## Kết quả
- Đã làm: F2 (thả tab lúc dải đang tự cuộn sang trái). Không có task bỏ lại.
- Nguyên nhân: kéo đổi chỗ không đổi `activeTab`/số tab nên không có `scrollIntoView` nào chạy; `keepFoot` chỉ chỉnh khi `gap >= 0`.
- File đã sửa: `frontend/src/components/tabs/TabScroller.tsx` (effect theo `isDragging`). Không đổi locale, test.
- Test viết trước → pass: `src/test/components/tabs` 301/301 (gồm 5 ca `TabScroller.autoscroll.test.tsx` và ca "does not pull the selected tab back"); `vitest related` 390/390 (22 file), không thấy warning.
- Coverage `TabScroller.tsx`: dòng 100%, nhánh 96,8%; dòng đã đổi đều được phủ.
- `tsc --noEmit` PASS. `s3b-check verify --only fe --skip-tests`: tsc, oxlint, knip, có test, không console.* PASS; biome FAIL chỉ do `frontend/tsconfig.json` (ngoài branch, như log 27); CẢNH BÁO test cũ: `TabFrame.endGap.test.tsx`, `TabScroller.test.tsx` (plan đã cho phép).
- Đã rà lại: 1/1 file đã đổi của vòng này; lỗi tự tìm thấy: không có.
- Function/hook đã sửa: `TabScroller` (effect kết thúc kéo).
- Test cũ cần cập nhật theo plan: không có.
- Cỡ giao diện: chưa xem tay (không đổi bố cục).
- Log đã đọc: `sprints/sprint-22/logs/layout_audit/29-react-tester.md`, `27-react-frontend.md`, `28-verifier.md`.
