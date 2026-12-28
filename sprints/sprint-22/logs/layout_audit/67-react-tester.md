# react-tester — SP-22/layout_audit — V4-1 (viết trước, test tái hiện) — vòng 1 — 2026-12-28
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/66-verifier.md
- Tiếp tục từ: không có

## Cần xử lý
- **V4-1 (Cao), agent nhận: react-frontend.** `frontend/src/pages/sql/components/sqlEditor/SqlEditor.tsx:67-72` (`useEditorFontSize`): đổi `sqlEditorFontSize` khi editor đang hiện chỉ gọi `requestMeasure()`, CodeMirror không đo lại dòng.
  - Mong đợi: sau khi đổi cỡ (không gõ, không cuộn), mỗi số dòng cao bằng dòng chữ mới; giữ nguyên view, nội dung, vùng chọn, undo.
  - Thực tế: gutter giữ chiều cao cũ, ví dụ `[19.6 x5]` thay vì `[44.8 x5]`.
  - Test bắt lỗi: `SqlEditor.fontSizeMeasure.test.tsx` (9 test FAIL).
  - Tiêu chí xong: 11/11 test trong file PASS, các test `SqlEditor*.test.tsx` cũ vẫn PASS.

## Kết quả
### Cách test (không phụ thuộc cách sửa)
Giả layout đúng điều kiện gây lỗi: `.cm-content` cao cố định 600px, `.cm-line` cao `cỡ chữ (biến --sql-editor-font-size, mặc định 14) x 1.4`; CodeMirror đo thật, test đọc `style.height` của số dòng. Bất kỳ cách nào buộc CodeMirror đo lại đều làm test PASS; test không assert facet, compartment hay method nội bộ.

Đã kiểm layout giả bằng một bản sao tạm của test có thêm `appendConfig(EditorView.theme({}))` (mô phỏng bản sửa): 11/11 PASS; bản sao đã xoá.

### Test viết trước
File: `frontend/src/test/pages/sql/components/sqlEditor/SqlEditor.fontSizeMeasure.test.tsx`

| Tên test | Mã | Trên code hiện tại |
|---|---|---|
| matches the lines when opened with size 0, 32 (2 ca) | V4-1, đối chứng | PASS |
| bigger: default to 32, default to 15 (2 ca) | V4-1 (tăng) | FAIL mới |
| smaller: 32 to 14, 32 to 8; back to the default from 32 (3 ca) | V4-1 (giảm) | FAIL mới |
| follows several size changes in a row | V4-1 | FAIL mới |
| follows Ctrl+wheel; follows Ctrl+= (2 ca) | V4-1 | FAIL mới |
| keeps the view, text, selection and undo history while re-measuring | V4-1 | FAIL mới |

- Ô cỡ chữ trên toolbar và đổi từ tab khác đều đi qua store `sqlEditorFontSize`, được phủ bởi các ca đổi store.
- Chạy `vitest run .../sqlEditor/SqlEditor`: 6 file, 87 PASS, 9 FAIL (đều là test mới). Không có `stderr`/warning.
- biome: sạch. Không chạy kiểm đầy đủ (pha viết trước).
- Đo thật trên trình duyệt (chiều cao/vị trí) jsdom không thay được: cần verifier/e2e xác nhận sau khi sửa, đọc DOM trước khi chụp ảnh (log 66).
