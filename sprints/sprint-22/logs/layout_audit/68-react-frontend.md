# react-frontend — SP-22/layout_audit — V4-1 — vòng 1 — 2026-12-28
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/67-react-tester.md, 66-verifier.md
- Tiếp tục từ: không có

## Cần xử lý
- V4-1: đã sửa. Chưa đo trên trình duyệt thật (jsdom không có layout): verifier cần đo lại theo log 66, đọc DOM trước mọi lần chụp ảnh.

## Thiết kế
- V4-1: `useEditorFontSize` (sửa effect cỡ chữ) — vào: `sqlEditorFontSize`; ra: sau khi đặt biến CSS, dispatch `reconfigure` một compartment bật/tắt theme rỗng để CodeMirror đo lại dòng; bỏ qua lần mount; lỗi: không có.
  Vì sao: chỉ dùng API công khai (facet `EditorView.theme`), không tạo lại view; bật/tắt một theme hằng nên không sinh thêm style module mỗi lần đổi. `requestMeasure()` không đủ. Bỏ qua mount vì view tự đo, và test cũ khoá "mount không gọi `reconfigure`". Ước lượng: +13 dòng.

## Kết quả
- File đã sửa: `frontend/src/pages/sql/components/sqlEditor/SqlEditor.tsx` (đường dẫn thật; không có `components/code_editor/SqlEditor.tsx`). Không đổi locale, không sửa test.
- Test viết trước `SqlEditor.fontSizeMeasure.test.tsx`: 11/11 PASS; cả nhóm `SqlEditor*`: 96/96; `vitest related`: PASS 118/118, không stderr/warning.
- Coverage `SqlEditor.tsx`: dòng 100%, nhánh 100%.
- `s3b-check verify --only fe --skip-tests --base 325b3f34`: ĐẠT (tsc, oxlint, biome, knip, console, file đổi có test PASS). CẢNH BÁO "Test cũ không bị sửa" ở `TabFrame.endGap.test.tsx`, `TabScroller.test.tsx`: không phải từ việc này.
- Đã rà lại: 1/1 file đổi; tự tìm thấy 1 lỗi (dispatch lúc mount làm FAIL `SqlEditor.test.tsx:112`), đã sửa.
- Function đã sửa: `useEditorFontSize`; thêm `remeasure`, `REMEASURE_THEME`; `SqlEditor` thêm `remeasure.of([])`.
- Đường đổi cỡ giao diện (`useRemeasureOnScale`, vẫn gọi `requestMeasure()`): giữ nguyên; log 66 đo không lỗi khi đổi medium sang large lúc đang mở, và không có test tái hiện.
- Cỡ giao diện: chưa xem tay.
- Log đã đọc: 66-verifier.md, 67-react-tester.md.
