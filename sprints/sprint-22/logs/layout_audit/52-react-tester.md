# react-tester — SP-22/layout_audit — ND7, ND8 (viết trước) — vòng 15 — 2026-12-28
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý

### Lỗi cho react-frontend
- ND7 [chromeTab.module.css](../../../../frontend/src/components/tabs/chromeTab.module.css): dải tràn, đã cuộn tới cuối (cả ba cỡ). Mong đợi: tab cuối cách nút "<" đúng một khe tab (4/4/5px CSS, bằng lúc chưa tràn tới nút "+"). Thực tế (tính từ CSS): 15/16/18px. Chân phải không được bị cắt; tab khuất ở mép phải lúc chưa cuộn hết vẫn cách "<" ít nhất một khe. Test: `TabFrame.endGap.test.tsx`, `$size, tabs overflow: the "<" button is one tab gap after the last tab`.
- ND8 [chromeTab.module.css](../../../../frontend/src/components/tabs/chromeTab.module.css), [SortableTabRow.tsx](../../../../frontend/src/components/tabs/SortableTabRow.tsx): đang kéo một tab đang chọn (không phải tab đầu) tới vị trí đầu dải, kể cả kéo quá đầu. Mong đợi: góc trên trái khung nội dung vuông ('0px'). Thực tế: vẫn bo, vì luật `.strip:has(.row > :first-child [data-active])` xét thứ tự DOM mà thứ tự chỉ đổi khi thả. Ảnh kéo đã có `data-at-start` đúng lúc này. Test: `TabFrame.dragCorner.test.tsx`, `has a square corner while tab $id is held at the start`.

## Kết quả

### Test viết trước
| File / tên test | Mã | Trên code hiện tại |
|---|---|---|
| endGap / `tabs overflow: the "<" button is one tab gap after the last tab` (x3 cỡ) | ND7 | FAIL mới |
| endGap / `end of an overflowing strip: the right foot of the last tab is not cut` (x3) | ND7 | PASS cũ (canh khi sửa) |
| dragCorner / `square corner while tab $id is held at the start` (x3) | ND8 | FAIL mới |
| dragCorner / `keeps the square corner after the tab is dropped on the first place` | ND8 | PASS cũ |
| dragCorner / `first tab is picked up and barely moved, and after it is put back` | ND8 | PASS cũ |
| dragCorner / `round corner while dragged between other places`, `rounds the corner again when the tab leaves the start`, `... when Escape sends the tab back` | ND8 | PASS cũ (canh khi sửa) |

- vitest `test/components/tabs`: 514 PASS, 6 FAIL (đúng 6 test mới ở trên). Console: SẠCH. Không chạy coverage, verify (chế độ viết trước).
- tsc: còn 4 lỗi ở `SqlEditor.tsx` và `SqlEditor.keys.test.tsx` (hai bản `@codemirror/view` trong `node_modules`), không thuộc ND7/ND8, không sửa. Biome 2 file test: sạch.

### Test cũ đã cập nhật theo ND7
- `TabFrame.endGap.test.tsx`: case `the "<" button is clear of the foot and no further` (khe trong [foot-1, foot]) thay bằng case khe = `size.gap` và case chân phải không bị cắt, cả hai đo ở cuối dải. Các case khác giữ nguyên assert.

### File test sửa / tạo mới
- `frontend/src/test/components/tabs/TabFrame.endGap.test.tsx` (sửa)
- `frontend/src/test/components/tabs/TabFrame.dragCorner.test.tsx` (mới, dnd-kit thật, `TabFrame` dùng chung cho S3, SQL, ERD)

### jsdom không đo được (verifier đo trong trình duyệt thật, S3, SQL, ERD, ba cỡ)
- ND7: khe px thật giữa tab cuối và "<" ở dải tràn (ảnh người dùng thấy khoảng 30px, jsdom tính 15/16/18px nên phải đo lại); kiểm đầu, giữa, cuối dải; "<" không đè chân phải tới mức mất nét cong; tab đầu và tab cuối được chọn.
- ND8: góc dưới trái liền mạch khi đang giữ tab ở đầu, trong lúc ảnh kéo bay về, sau khi thả; cả dải tràn lẫn không tràn (animation `chrome-corner` theo cuộn có thể ghi đè bán kính; sau khi thả, `:has` và view-timeline có cập nhật lại không).
- Ghi nhận, không assert: chiều ngược lại (kéo tab đầu đang chọn đi chỗ khác) góc khung vẫn vuông tới khi thả; người dùng chưa yêu cầu đổi.
