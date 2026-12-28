# react-frontend — SP-22/layout_audit — F2 (ND2; RG-F2-01) — vòng 6 — 2026-12-27
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/21-verifier.md, sprints/sprint-22/logs/layout_audit/22-react-tester.md
- Tiếp tục từ: không có

## Cần xử lý
không có

## Thiết kế
- F2 (ND2 cuối dải): `animateTo` đổi `left >= max - EPS` thành `left > max - EPS`. Đích của `keepFoot` (tối đa `max - 1`) không còn bị coi là cuối dải, vẫn giữ sai số làm tròn dưới 1px. Ước lượng: +1 dòng.
- F2 (ND2 kéo tab): `TabScroller` thêm prop `draggingRef?: RefObject<string | null>`, `SortableTabRow` truyền `draggingIdRef` có sẵn; đang kéo thì `settle` hẹn lại sau `SETTLE_DELAY`, nên thả/Escape xong tự chỉnh chân. Vì sao: không thêm state; đưa `activeId` vào deps của effect sẽ đăng ký lại `ResizeObserver`, callback đầu cuộn tới tab chọn giữa lúc kéo. Ước lượng: +7 dòng (`TabScroller` đã quá 150 dòng từ trước, thêm dưới 10 dòng).

## Kết quả
- Theo mã lỗi: ND2 cuối dải: đã sửa. ND2 kéo rồi tạm dừng: đã sửa.
- File đã sửa: `frontend/src/components/tabs/TabScroller.tsx`, `frontend/src/components/tabs/SortableTabRow.tsx`. Không đổi locale, không sửa test.
- vitest `src/test/components/tabs`: 288/288 PASS (13 file). `tsc --noEmit`: PASS. `biome check --write` 2 file: không phải sửa.
- Test viết trước: 6/6 PASS. `vitest related` (2 file đã đổi): PASS, 378/378 (22 file).
- Coverage (bộ `src/test/components/tabs`, cả file): `TabScroller.tsx` branches 97.75%, lines 100%; tổng 2 file branches 98.57% (138/140), lines 100%. 2 nhánh thiếu (dòng 166, 195) là guard có từ trước vòng này; nhánh mới đều chạy.
- `s3b-check verify --only fe --skip-tests`: tsc, oxlint, knip, "File FE đổi có test", "Không console.*" PASS; i18n BỎ QUA; biome FAIL chỉ ở `frontend/tsconfig.json` (format, thay đổi ngoài task, không sửa, giống log 21); CẢNH BÁO "Test cũ không bị sửa": `TabFrame.endGap.test.tsx` (5 dòng), `TabScroller.test.tsx` (2 dòng), do tester.
- Đã rà lại: diff của 2/2 file đã đổi ở vòng này; không có lỗi phải sửa thêm.
- Function đã sửa (cho react-tester): `TabScroller` (`animateTo`, `settle`, prop `draggingRef`), `SortableTabRow` (truyền prop).
- Dòng chưa có test: không có (ngoài 2 guard trên). Test cũ cần cập nhật theo plan: không có.
- Cỡ giao diện: không đổi CSS/kích thước; chưa xem tay (verifier đo trong app). Chưa kiểm trong app: chỉnh chân sau khi thả chạy trễ tối đa 150ms, có thể trùng animation thả 150ms của dnd-kit.
