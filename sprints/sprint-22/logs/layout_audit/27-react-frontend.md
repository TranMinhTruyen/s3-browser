# react-frontend — SP-22/layout_audit — F2 (ND2; RG-F2-01) — vòng 7 — 2026-12-27
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/25-verifier.md, sprints/sprint-22/logs/layout_audit/26-react-tester.md
- Tiếp tục từ: không có

## Cần xử lý
- Dòng chưa có test: nhánh `propertyName !== 'transform'` của `onTransitionEnd` (`frontend/src/components/tabs/TabScroller.tsx:238`); dòng đã đổi vẫn phủ 100%.
- Verifier đo lại trong app 2 ca của log 25 (thả tại chỗ, Esc sau khi dải đã cuộn). Test chỉ mô phỏng `transitionend`; chưa xem trong WebView thật. Theo suy luận (chưa đo): Esc lúc tab còn lệch vài px ở mốc 150ms có thể làm dải chỉnh thành hai nhịp nhỏ trước khi đứng đúng chỗ.

## Thiết kế
- F2: `TabScroller` (sửa): prop `isDragging?: boolean` (thêm) — vào: đang kéo tab; ra: `false` thì hẹn `settle` sau 150ms; `settle` thành `useCallback` dùng chung; nghe `transitionend` (`transform`) để đo lại; bỏ vòng tự hẹn lại 150ms khi đang kéo. `SortableTabRow` truyền `isDragging={activeId !== null}`.
  Vì sao: thả tại chỗ / Esc không chắc sinh sự kiện; giữ `draggingRef` làm cổng đồng bộ chặn cuộn khi đang giữ. Đã cân nhắc bắn sự kiện `scroll` giả từ `SortableTabRow` (đường vòng). Ước lượng: +10 dòng, 0 hàm dùng chung mới.

## Kết quả
- Đã làm: F2 (cả hai lỗi kéo tab của log 25). Không có task bỏ lại.
- Nguyên nhân: (1) thả tại chỗ không có `scroll`/resize nên `settle` không được hẹn cho tab vừa chọn; (2) sau Esc, dnd-kit trượt tab bằng `transition: transform 200ms` nên `settle` đo giữa chừng.
- File đã sửa: `frontend/src/components/tabs/TabScroller.tsx`, `frontend/src/components/tabs/SortableTabRow.tsx`. Không đổi locale, test.
- Giữ nguyên: đang giữ kéo thì dải không tự cuộn (3 ca test PASS).
- Test viết trước → pass: `src/test/components/tabs` 296/296 (gồm 8 ca mới của `TabScroller.drag.test.tsx`); `vitest related` PASS (386/386, 22 file), không thấy warning React.
- Coverage (`src/test/components/tabs`): `TabScroller.tsx` dòng 100%, nhánh 96,8%; tổng 2 file: dòng 100%, nhánh 97,93%.
- Lần chạy đầu sau sửa fail 2 ca cũ của `TabScroller.test.tsx` (effect hẹn timer ngay lúc mount khi không truyền `isDragging`); đã sửa bằng điều kiện `isDragging !== false`.
- Đã rà lại: 2/2 file đã đổi của vòng này (đoạn đã sửa); lỗi tự tìm thấy ngoài ca trên: không có.
- Function/hook đã sửa: `TabScroller` (`settle`, effect mới theo `isDragging`, effect theo dõi cuộn: `onTransitionEnd`), `SortableTabRow` (truyền prop).
- Test cũ cần cập nhật theo plan: không có.
- `s3b-check verify --only fe --skip-tests`: tsc, oxlint, knip, có test, không console.* PASS; biome FAIL chỉ do `frontend/tsconfig.json` (thay đổi ngoài branch, như log 25); CẢNH BÁO test cũ: `TabFrame.endGap.test.tsx`, `TabScroller.test.tsx` (plan đã cho phép cả hai).
- Cỡ giao diện: chưa xem tay (không đổi bố cục; `keepFoot` lấy đệm từ CSS nên không phụ thuộc cỡ).
- Log đã đọc: `sprints/sprint-22/logs/layout_audit/25-verifier.md`, `sprints/sprint-22/logs/layout_audit/26-react-tester.md`.
