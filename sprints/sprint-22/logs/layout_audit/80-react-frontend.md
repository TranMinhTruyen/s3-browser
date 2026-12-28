# react-frontend — SP-22/layout_audit — V5 (Q3, cảnh báo Measure loop) — vòng sửa — 2026-12-28

- Trạng thái: XONG
- Phản hồi log: `76-verifier.md` (Lỗi), `78-code-reviewer.md` (Q3), `79-react-tester.md`
- Tiếp tục từ: không có

## Cần xử lý
- verifier: đo lại trên app kịch bản Small -> Medium khi workspace SQL ẩn (cuộn 90%) và đổi cỡ giao diện với cỡ chữ editor riêng.

## Kết quả
### Thiết kế
- Q3: `measurer` bỏ `restoreTopLine` khi `sqlEditorFontSize` khác 0, chỉ `requestMeasure()` (đúng phương án reviewer).
- Measure loop: giữ cơ chế `scrollTarget`; `TopLine.scroll` đặt `scrollTop` trong `queueMicrotask` (sau vòng đo, trước khi vẽ). Không thêm state, listener hay API mới.
- Nguyên nhân (đo bằng log tạm trong jsdom, đã gỡ): editor vừa hiện lại cần khoảng 4 lượt đo để ổn định viewport và chiều cao; cuộn ngay trong vòng đo làm CodeMirror đo thêm 3 lượt (đổi viewport, chiều cao, layer con trỏ), vượt trần 6 lượt. Hoãn cuộn thì vòng đo dừng ngay, phần đo sau cuộn thuộc vòng kế.

### Theo mã lỗi
- Q3: đã sửa.
- 76-verifier (Measure loop): đã sửa.

### File đã sửa
- `frontend/src/pages/sql/components/sqlEditor/SqlEditor.tsx`
- `frontend/src/pages/sql/components/sqlEditor/keepTopLine.ts`

### Kiểm tra
- `vitest run sqlEditor/`: 141/141 PASS (gồm 6 test trước đó đỏ), không cảnh báo Measure loop.
- `vitest related` 2 file đổi: 12 file, 163/163 PASS; coverage statements 112/112, branches 47/47, functions 31/31, lines 93/93.
- `tsc --noEmit`: 0 lỗi; `biome check --write`: không đổi gì.
- `s3b-check verify --only fe --skip-tests --base 325b3f34`: ĐẠT; CẢNH BÁO "Test cũ không bị sửa" (`TabFrame.endGap.test.tsx`, `TabScroller.test.tsx`) do commit trước của branch, không phải vòng này.
- Đã rà lại: 2/2 file; lỗi tự tìm thấy: không có.
- Dòng chưa có test: không. Test cần tester xem: không.
- Function đã sửa: `SqlEditor` (`measurer.measure`), `TopLine.scroll`.
- Cỡ giao diện: chưa xem tay (chỉ test jsdom với small/medium/large); không chạy app/Playwright.
- Rủi ro: jsdom dùng layout giả, số lượt đo trên app có thể khác; cần verifier xác nhận.
