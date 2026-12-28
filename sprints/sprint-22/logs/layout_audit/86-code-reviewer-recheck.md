# code-reviewer-recheck — SP-22/layout_audit — V5/B3 vòng sửa (review-8 → review-9) — 2026-12-28
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/82-code-reviewer-recheck.md, 83-react-tester.md, 84-react-frontend.md
- Tiếp tục từ: không có

## Cần xử lý
**0. Kết quả review lại**
```
B3: đã sửa đúng (jsdom và đọc source CodeMirror; việc vẽ trên app thật do verifier đo)
```

**1. Danh sách phát hiện**
Không có phát hiện mới.

**2. Kế hoạch sửa**
```
Không có.
```

## Kết quả
- Phạm vi: chỉ hunk mới trong `sqlEditor/**` và `frontend/src/test/**`: `keepTopLine.ts` (`TopLine.scroll`, +3 dòng) và 5 test mới cùng helper `paintedRows` trong `SqlEditor.fontSizeScroll.test.tsx`.
- B3: trong `@codemirror/view`, `DOMObserver.onScroll` chạy `flush`, các handler `scroll` và `measure()` đồng bộ khi editor đang hiện (`intersecting`), nên DOM được dựng lại ngay trong microtask, trước khi vẽ. `measure()` này là lời gọi mới, bộ đếm "Measure loop" tính lại từ đầu. Listener `remember` nhận sự kiện giả giống sự kiện thật của trình duyệt (chạy sau đó ở khung sau), không thêm hành vi mới.
- Test mới assert dòng ở mép trên tại từng khung và bước nhảy > 1000px; theo log 83 đỏ trước khi sửa, theo log 84 đạt sau khi sửa. Reviewer không chạy lại test.
- Giới hạn đơn giản và `## Thiết kế` của log 84: khớp.
- Còn chờ `verifier` đo trên app thật (CDP screencast không còn khung trắng; Small -> Medium khi ẩn, cuộn 90% không cảnh báo "Measure loop"), như log 84 đã ghi.

**Kết luận: ĐẠT**
