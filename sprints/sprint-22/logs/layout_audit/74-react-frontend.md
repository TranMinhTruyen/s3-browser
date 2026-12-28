# react-frontend — SP-22/layout_audit — V5 — vòng 1 — 2026-12-28
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/73-react-tester.md (nguyên nhân: 72-investigator.md)
- Tiếp tục từ: không có

## Cần xử lý
- **Test cần tester xem** (react-tester): `s3b-check verify --only fe` FAIL đúng một dòng "File FE đổi có test": `frontend/src/pages/sql/components/sqlEditor/keepTopLine.ts` thiếu `src/test/pages/sql/components/sqlEditor/keepTopLine.test.ts` (hoặc lý do trong "Không test được"). Hiện file được test qua `SqlEditor.fontSizeScroll.test.tsx` (lines 100%).
- **Dòng chưa có test** (react-tester): `keepTopLine.ts` branches 78.57% (file mới), tổng hai file đổi 93.33% < 95%. Nhánh đáng test: `scroll()` với đích cuộn không phải của extension (`!own`, vd `EditorView.scrollIntoView` của tìm/thay hoặc `scrollIntoView: true` khi gõ, kể cả lúc đang chờ cuộn ở editor ẩn) phải để CodeMirror cuộn như thường. Hai nhánh `?? false` / `?? []` chỉ do kiểu (`view.plugin()` có thể null), không tới được.
- Verifier: cần đo trên app; biến thể `scrollIntoView` + `scrollHandler` và thời điểm chụp trong `subscribe` mới chỉ kiểm bằng jsdom.

## Thiết kế
- V5: `keepTopLine.ts` (mới): ViewPlugin `keepTopLine` + `restoreTopLine(view): StateEffect[]` — vào: view; ra: hiệu ứng cuộn dòng trên cùng cũ lên đầu (`[]` khi đang ở đầu tài liệu); lỗi: không có. `SqlEditor.tsx` dispatch nó sau khi đổi cỡ chữ và sau khi đổi cỡ giao diện.
  Vì sao: API công khai (`ViewPlugin`, `scrollIntoView`, `scrollHandler`, `lineBlockAt*`, `documentPadding`), không đụng trường nội bộ, không tạo lại view, không sửa store. Plugin gắn với vòng đời view nên tự huỷ listener; `useSettingStore.subscribe` chạy trước khi DOM đổi cỡ. Không dùng `scrollSnapshot()` (offset px theo cỡ cũ). Ước lượng: +75 dòng.

## Kết quả
- File: `frontend/src/pages/sql/components/sqlEditor/keepTopLine.ts` (mới), `SqlEditor.tsx` (thêm extension; hai chỗ dispatch). Không đổi locale.
- Cơ chế: nhớ vị trí tài liệu của dòng trên cùng (sự kiện `scroll` khi còn hiện, và ngay trước mỗi lần store đổi); trong lúc chờ CodeMirror cuộn tới đích thì không chụp lại (editor ẩn, đổi liên tiếp). `scrollHandler` chỉ đặt `scrollTop` cho đích của mình.
- Test viết trước: `SqlEditor.fontSizeScroll.test.tsx` 29/29 PASS; cả thư mục `sqlEditor/` 125/125 PASS; `vitest related` 147/147 PASS (11 file); không còn "Measure loop restarted".
- Coverage (file đổi): lines 100%, statements 99.09%, functions 100%, branches 93.33% (xem trên).
- Đã rà lại: 2/2 file. Lỗi tự tìm và sửa: dispatch hiệu ứng rỗng khi đổi cỡ giao diện làm `requestMeasure` chạy hai lần (test cũ "measures once for every size change").
- `s3b-check verify --only fe --skip-tests`: tsc, oxlint, biome, knip, console, test cũ PASS; "File FE đổi có test" FAIL (trên).
- Cỡ giao diện: không đổi layout; chưa xem tay (ba cỡ chỉ kiểm qua test jsdom).
