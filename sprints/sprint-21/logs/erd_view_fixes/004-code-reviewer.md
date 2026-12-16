# code-reviewer — SP-21/erd_view_fixes — B1, T1, C1, C2 — vòng 2 — 2026-12-16
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-21/logs/erd_view_fixes/002-code-reviewer.md

## Cần xử lý
- B1: đã sửa đúng theo phương án A. Còn chờ **người dùng xác nhận** (session chính chọn thay): đang xem ở zoom dưới 100% mà chọn khoá ngoại thì sơ đồ được phóng to tới 100% nếu hai bảng vừa khung; dưới 30% mà chọn bảng thì phóng tới 30%.
- T1: đã sửa đúng (test tạm PASS, không còn `*_test.go`). Cửa sổ thật có phóng to hay không vẫn phải test tay.
- C1: đã sửa đúng.
- C2 [low]: không sửa, có chủ ý. Chấp nhận, không chặn.
- Phát hiện mới: không có.

### Kế hoạch sửa
- Không còn việc cho agent.
- Cần người dùng quyết: B1 (xác nhận phương án A).

## Kết quả
- `ErdObjectList.tsx`: `maxZoom: Math.max(zoom, 1)` và `zoom: Math.max(zoom, DETAIL_MIN_ZOOM)` đúng phương án A. `ErdTableNode` vẽ cột khi zoom `>= DETAIL_MIN_ZOOM` nên đúng 0.3 là thấy cột.
- Test mới assert đúng hai nhánh zoom 0.1; nhánh giữ 1.7 đã có ở test khác. Mock `getZoom` được reset giữa các test.
- Giới hạn còn lại, không chặn: hai bảng rất xa (cần zoom dưới `minZoom` 0.1) thì không cùng vừa khung.
- `review-2.diff` khớp working tree (`frontend`, `internal`).
- Lệnh tôi đã chạy: vitest `ErdObjectList.test.tsx` 21/21, `biome check` (pages/erd, test) qua, `tsc --noEmit` không báo lỗi. Số liệu vitest toàn bộ 5611/5611, oxlint, Playwright 16/16 là do session chính báo, tôi không chạy lại.
- Kết luận: CHƯA ĐẠT, chỉ vì B1 chờ người dùng xác nhận; code không còn phát hiện từ `medium`. Người dùng đồng ý phương án A thì tính là ĐẠT, không cần review vòng 3.
