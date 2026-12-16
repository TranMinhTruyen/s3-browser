# code-reviewer — SP-21/erd_view — F14 (hiệu năng sơ đồ trên 1000 bảng) — vòng 7 — 2026-12-16
- Trạng thái: XONG
- Phản hồi log: 007-main-session.md (dòng cuối)
## Cần xử lý
Phạm vi: `git diff -- frontend/src/pages/erd` và `components/ErdFkEdge.tsx`, chưa commit. Không review `frontend/src/test/**`.

### B1 [medium] Chế độ chọn cột khoá ngoại không dùng được khi zoom < 0.3, thông báo vẫn bảo click cột
- Vị trí: `frontend/src/pages/erd/components/ErdTableNode.tsx` (`{detailed && table.columns.map(...)}`), `frontend/src/pages/erd/components/ErdCanvas.tsx` (`pickNotice`).
- Vấn đề: dưới 0.3 không có hàng cột nào trong DOM, nhưng nút New Foreign Key vẫn bật và thông báo vẫn là `erd.fk.pickSource`/`pickTarget`. Click bảng chỉ chọn bảng.
- Kịch bản: mở schema 1000 bảng (fit view về khoảng 0.1) → New Foreign Key → "Click the column that will hold the foreign key" nhưng không có cột để click. Đã chạy ở zoom 0.25: 0 phần tử `[data-column]`, click bảng ra `selected = table`, thông báo không đổi. Trước thay đổi, hàng cột vẫn được vẽ (rất nhỏ) và click được.
- **Cần người dùng quyết** (đổi nội dung người dùng thấy):
  - (a, đề xuất) Khi đang chọn cột và zoom < 0.3, thông báo đổi thành "Zoom in to see the columns. Esc to cancel."
  - (b) Click bảng đang thu gọn thì phóng tới bảng đó.
  - Không nên vẽ lại cột khi đang chọn: 449 bảng trong khung nhìn sẽ lag lại như cũ.
- Phương án sửa (a):
  1. Chuyển `DETAIL_MIN_ZOOM` sang `utils/erdLayout.ts` và export; `ErdTableNode` import lại.
  2. Trong `ErdCanvas` (đã nằm trong `ReactFlowProvider` của `ErdWorkspace`): `const isCompact = useViewportStore(s => s.transform[2] < DETAIL_MIN_ZOOM);` (selector trả boolean nên chỉ render khi qua ngưỡng).
  3. `const pickKey = isCompact ? 'erd.fk.zoomIn' : source ? 'erd.fk.pickTarget' : 'erd.fk.pickSource';` và `pickNotice = active ? t(pickKey) : ''`.
  4. Thêm key `erd.fk.zoomIn` vào `erd.json` của 7 ngôn ngữ.
- Test cần thêm: `active` với zoom 0.25 hiện `erd.fk.zoomIn`; zoom 0.3 hiện `pickSource`, có `source` thì `pickTarget`; không `active` thì không có thông báo.
- Tiêu chí xong: ở zoom < 0.3 thông báo không còn yêu cầu click cột; phóng to qua 0.3 thì trở lại câu cũ.
- Agent sửa: `react-frontend` (+ `react-tester`)

### Phát hiện low (không chặn)
- Q1 [low] `ErdTableNode.tsx` (`tip`): span bị gỡ khi zoom qua ngưỡng không phát `mouseleave`, nên `tip` giữ phần tử đã gỡ và `Tooltip` còn mounted tới lần rê chuột sau trên bảng đó. Người dùng không thấy: Mantine `hideDetached` đặt `display: none` (đã đo). Cách sửa: `{detailed && tip && <Tooltip ... />}`, gọn DOM khi thu nhỏ. Agent: `react-frontend`
- Q2 [low] `utils/erdGraph.ts` (`offset` trong `toEdges`): cột không có trong bảng thì `findIndex` trả -1, `?? 0` không bắt; đường nối vào vùng header (lệch 0.25rem dưới tâm header). Kết quả hợp lý, tốt hơn trước (không vẽ đường và báo lỗi 008), nhưng là ngầm định. Cách sửa: thêm comment "không thấy cột (-1) thì nối vào header". Agent: `react-frontend`

### Kế hoạch sửa
1. Cần người dùng quyết trước: B1 (a hay b)
2. react-frontend: B1; Q1, Q2 tuỳ chọn
3. react-tester: test cho B1

**Kết luận: CHƯA ĐẠT**, chặn bởi B1.
## Kết quả
Đo bằng bundle tạm của code thật (`ErdCanvas`, store dựng sẵn, ngoài repo) trong Chromium headless, 4 bảng, 5 khoá ngoại:
- Đường nối: root 14/16/18 ở zoom 0.8, đầu và cuối lệch tâm hàng cột 0px theo chiều dọc, 0.5px theo chiều ngang; gồm tự tham chiếu và bảng ghost. Đang kéo và sau khi kéo (root 18) vẫn 0px dọc.
- Cột đích không tồn tại: vẫn vẽ đường, nối vào header (Q2).
- Tooltip: cuộn thu nhỏ qua ngưỡng thì ẩn. Node rời khung nhìn thì tooltip bị gỡ cùng node.
- `ErdConnectLine`: điểm đầu đúng giữa hàng (root 18). Fit view lúc mở tính cả bảng ngoài khung nhìn (0.17, đủ 4 bảng). MiniMap đủ 4 bảng.
- React Flow: `updateNodeInternals` đo lại handle khi node hiện ra; `measured` khớp kích thước thật nên không phát `dimensions` change.
- `erdGraph` <-> `erdLayout`: `erdLayout` chỉ `import type` nên không có vòng lúc chạy.
- Selector zoom trong mỗi node trả boolean: mỗi lần pan chỉ chạy phép so sánh, không render lại.
- `tsc --noEmit`, biome, oxlint, stylelint (`src/pages/erd`): không lỗi.
- Chưa đo lại: số liệu hiệu năng 1000 bảng (lấy từ 007), WebView2 thật. Chưa chạy vitest vì react-tester đang sửa.
## Review lại sau khi sửa — 2026-12-16
- B1: đã sửa đúng theo phương án (a), đủ key `erd.fk.zoomIn` ở 7 ngôn ngữ. Q1: đã sửa đúng. Q2: đã sửa đúng.
- `ErdObjectList` `interpolate: 'linear'`: React Flow truyền đúng option xuống d3 (`setCenter` → `setViewport`), zoom giữ nguyên nên chỉ trượt thẳng. Không có lỗi.
- CSS `data-compact`: thứ tự và độ ưu tiên selector đúng, bảng đang chọn vẫn giữ màu `--ds-focus`. Không có lỗi.
- Test: assert đúng yêu cầu mới (biên 0.29/0.3, có/không có `source`, mất kết nối, tooltip khi qua ngưỡng, offset, cột -1, `interpolate`). Không có phát hiện.
- Đã chạy: vitest `src/test/pages/erd` 19 file, 415 test đạt; `tsc --noEmit`, biome, oxlint không lỗi. Chưa chạy: coverage, toàn bộ vitest, trình duyệt. Số đo 233 -> 67 ms lấy từ session chính.

**Kết luận: ĐẠT** (thay cho kết luận ở trên).
<!-- end -->
