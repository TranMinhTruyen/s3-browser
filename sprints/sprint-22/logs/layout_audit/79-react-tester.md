# react-tester — SP-22/layout_audit — V5 (Q3, T2, cảnh báo Measure loop) — vòng 2 — 2026-12-28
- Trạng thái: XONG (viết trước; 6 test đang FAIL đúng lỗi)
- Phản hồi log: sprints/sprint-22/logs/layout_audit/76-verifier.md, 78-code-reviewer.md
- Tiếp tục từ: không có

## Cần xử lý
Lỗi cho react-frontend (không sửa test):
- **Q3** (`SqlEditor.tsx` measurer): editor có cỡ chữ riêng (32), dòng 194 cuộn dở, đổi cỡ giao diện. Mong đợi `scrollTop` không đổi; thực tế bị kéo về đầu dòng (8655.4 -> 8650.4 khi khuất 5px; 8685.4 -> 8650.4 khi khuất 35px), cả khi editor đang ẩn. 4 test FAIL.
- **Measure loop** (`SqlEditor.tsx` measurer + `keepTopLine.ts`): cỡ chữ mặc định, con trỏ ở cuối tài liệu 400 dòng, dòng 312 hoặc 331 trên cùng (khuất 12px), ẩn editor, Small -> Medium, hiện lại. Mong đợi không có cảnh báo và đúng dòng trên cùng; thực tế `console.warn("Measure loop restarted more than 5 times")`, dòng vẫn đúng. 2 test FAIL.
  - Đối chứng (mock tạm `keepTopLine` thành rỗng, đã xoá): không có cảnh báo nhưng sai dòng (312 -> 268, 331 -> 284). Vậy cảnh báo do đường `restore` gây ra, và bỏ `restore` không phải cách sửa.
  - Điều kiện để tái hiện trong jsdom: con trỏ ở cuối tài liệu. Con trỏ ở đầu tài liệu thì không có cảnh báo.

## Kết quả
### Test viết trước
File: `frontend/src/test/pages/sql/components/sqlEditor/SqlEditor.fontSizeScroll.test.tsx`

| Tên test | Mã | Trên code hiện tại |
|---|---|---|
| does not move when the editor has its own font size (small 5px, small 35px, large 35px) | T2/Q3 | FAIL mới (3) |
| does not move a hidden editor that has its own font size | T2/Q3 | FAIL mới |
| restores line 312 / 331 after a hidden Small to Medium change without restarting the measure loop | 76-verifier | FAIL mới (2) |

- Test cũ "does not move when the editor has its own font size" (chỉ assert dòng trên cùng) được thay bằng bộ `it.each` assert `scrollTop` theo T2.
- `vitest run src/test/pages/sql/components/sqlEditor/`: 135 PASS, 6 FAIL (đúng 6 test trên). `tsc --noEmit` sạch, đã chạy `biome check --write`.
- Console: CÓ WARNING ở đúng 2 test measure loop (chính là lỗi cần sửa); còn lại sạch.
- Helper không đổi. Chưa chạy coverage và `s3b-check verify` (chế độ viết trước).
- jsdom dùng layout giả (`codemirrorScroll.ts`): verifier vẫn cần đo lại trên app sau khi sửa.
