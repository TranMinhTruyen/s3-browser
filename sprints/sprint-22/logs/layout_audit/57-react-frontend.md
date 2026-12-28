# react-frontend — SP-22/layout_audit — B2 (vòng sửa) — 2026-12-28
- Trạng thái: XONG
- Phản hồi log: logs/layout_audit/55-code-reviewer-recheck.md, 56-react-tester.md
- Tiếp tục từ: không có

## Cần xử lý

### verify: biome FAIL, ngoài phạm vi
- `s3b-check verify --only fe --skip-tests --base 325b3f34`: biome FAIL 1 lỗi, là format của `frontend/tsconfig.json` (file của người dùng, được dặn không đụng). Không sửa.
- Cảnh báo "Test cũ không bị sửa": `TabFrame.endGap.test.tsx`, `TabScroller.test.tsx` là thay đổi của tester; tôi không sửa file test nào.

### Còn phải đo
- Chưa đo trong trình duyệt thật ca B2 (tiêu chí của 55: tab cuối cách "<" ít nhất một khe): việc của `verifier`.

## Thiết kế
- B2: `ScrollState` thêm `more: boolean`, `measure` tính `more = pos < max - EPS`; `data-more` lấy từ `more`, `atEnd` giữ nguyên để khoá mũi tên (không có nhánh lỗi).
  Vì sao: tách hai ý nghĩa đang dùng chung một cờ, không đổi CSS, `keepFoot`, Q1=A. Ước lượng: vài dòng, không thêm hàm.

## Kết quả
- Task: B2 đã sửa. T1 thuộc tester (đã làm ở 56). Q2, C2 bỏ qua theo kế hoạch của reviewer.
- File sửa: `frontend/src/components/tabs/TabScroller.tsx`.
- Test viết trước: `vitest run src/test/components/tabs/TabScroller` 355/355 PASS (gồm 9 case B2). `vitest related` PASS 618/618 (24 file).
- Coverage `TabScroller.tsx`: lines 100%, branches 97.29% (dòng chưa phủ 155, 186, 287 không phải dòng đổi).
- Đã rà lại: 1/1 file đã đổi; lỗi tự tìm thấy: không có.
- Function đã sửa: `TabScroller` (`measure`, state khởi tạo, `data-more`).
- verify: tsc, oxlint, knip, "File FE đổi có test", "Không console.*" PASS; biome FAIL (chỉ `tsconfig.json`); i18n BỎ QUA (không đổi locale).
- Cỡ giao diện: chưa xem tay; không đổi CSS hay kích thước.
- Log đã đọc: 55-code-reviewer-recheck.md, 56-react-tester.md.
