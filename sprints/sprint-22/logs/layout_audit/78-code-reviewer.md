# code-reviewer — SP-22/layout_audit — V5 — vòng 7 (review đầy đủ) — 2026-12-28
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/77-code-reviewer-recheck.md, 74-react-frontend.md, 75-react-tester.md, 72-investigator.md
- Tiếp tục từ: không có

## Cần xử lý
**1. Danh sách phát hiện** (chỉ `low`, không chặn)
- Q3 [low] [SqlEditor.tsx:205](frontend/src/pages/sql/components/sqlEditor/SqlEditor.tsx#L205): editor có cỡ chữ riêng (`sqlEditorFontSize` khác 0) thì đổi cỡ giao diện không đổi chiều cao dòng, nhưng `measure` vẫn gọi `restoreTopLine`, kéo dòng đang cuộn dở về sát mép (tối đa gần một dòng, khoảng 44px ở cỡ 32); trước V5 không xê dịch. Dòng trên cùng vẫn đúng → trong `measure`: `const effects = useSettingStore.getState().sqlEditorFontSize ? [] : restoreTopLine(view);`. Agent: `react-frontend`
- T2 [low] [SqlEditor.fontSizeScroll.test.tsx:247](frontend/src/test/pages/sql/components/sqlEditor/SqlEditor.fontSizeScroll.test.tsx#L247): test "does not move when the editor has its own font size" chỉ assert dòng 194 còn trên cùng nên không thấy Q3 → nếu sửa Q3: lưu `scrollTop` trước `setUiSize('small')` rồi `expect(view.scrollDOM.scrollTop).toBe(before)`. Agent: `react-tester`

**2. Kế hoạch sửa**
```
Bỏ qua được (low, không chặn): Q3, T2
Nếu sửa: react-tester: T2 (đỏ) → react-frontend: Q3
```

## Kết quả
Phạm vi: `keepTopLine.ts` (mới), hunk V5 của `SqlEditor.tsx`, `codemirrorScroll.ts`, `SqlEditor.fontSizeScroll.test.tsx`, `keepTopLine.test.ts`. Plan (R8, R9) không có task hay mục nào về cuộn editor; đối chiếu theo quyết định của người dùng (cả ba trường hợp) và log 72.

Đã kiểm bằng đọc code app và mã `@codemirror/view`:
- **Thời điểm chụp**: mọi luồng đổi cỡ giao diện (`setDraft`, `resetDraft`, `revert`, `sync`, `setBoth`) gọi `set` trước `applySettings`; biến CSS cỡ chữ chỉ đặt trong effect. Vậy `subscribe` luôn đọc layout cũ. Sự kiện `scroll` do trình duyệt kẹp tới sau khi `pending` đã đặt nên không ghi đè vị trí nhớ.
- **Editor ẩn**: tab và mode đều ẩn bằng `display: none` (`TabFrame.tsx`, `MainLayout.tsx`), view không bị huỷ. Khi ẩn, `editorHeight` là 0 nên CodeMirror giữ `scrollTarget` tới lúc hiện lại; `pending` giữ theo.
- **Đích khác** (tìm, thay): `scroll()` xoá `pending` và trả `false`, CodeMirror cuộn như thường. Tài liệu đổi lúc đang chờ: đích được ánh xạ hoặc cắt về cuối, đi đường cuộn mặc định, `pending` không kẹt.
- **Hiệu năng**: mỗi sự kiện cuộn đọc `clientHeight`/`scrollTop` và một lần `lineBlockAtHeight` (tìm trong các dòng của viewport, ngoài viewport là O(log n)); không tăng theo cỡ tài liệu, không ghi DOM. `lineBlockAtHeight` chỉ ép đo sớm khi đã có lượt đo đang chờ. Editor ẩn thoát sớm.
- **Rò rỉ**: `destroy()` gỡ listener `scroll` và huỷ `subscribe`; `view.destroy()` chạy khi unmount; có test.
- **SQL/Mongo/Redis**: extension không phụ thuộc `mode`.
- **Giới hạn đơn giản**: đạt, khớp Thiết kế ở log 74.

Đã chạy: `vitest run src/test/pages/sql/components/sqlEditor/` → 136/136 PASS (8 file).

Giới hạn đã biết, không tính lỗi: ở sát cuối tài liệu, thu nhỏ chữ làm dòng cũ không thể lên đầu khung (kẹp vật lý, log 72).

Cho verifier: biến thể `scrollIntoView` + `scrollHandler` chưa được đo trên trình duyệt thật (log 72, 74, 75). Cần đo lại các ca của log 72: 32→14 ở 50%, 14→32 và 32→14 khi editor ở tab ẩn, cỡ giao diện 17→14 và 14→12 ở 90%; thêm ca đổi cỡ khi đang ở mode khác (log 72 chưa đo).

**Kết luận**: ĐẠT
