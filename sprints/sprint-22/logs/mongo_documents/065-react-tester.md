# react-tester — SP-22/mongo_documents — UI-12 (đỏ) — vòng 2 — 2026-12-23
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/064-react-tester.md
- Tiếp tục từ: sprints/sprint-22/logs/mongo_documents/064-react-tester.md

## Cần xử lý
### Lỗi cho react-frontend (điều kiện để test đỏ thành xanh)
Header (giữ nguyên các điều kiện ở log 064), thêm quyết định của người dùng:
- `<header class="ds-nav">` ghi "S3Browser" rồi "ERD" (test khớp `/S3Browser\s*\W{0,3}\s*ERD/`: "S3Browser ERD", "S3Browser - ERD", "S3Browser · ERD" đều được), kể cả khi không còn tab. Hiện header không có tên này (`ErdApp.tsx`).

Kéo thả tab ERD (hiện `ErdTabs.tsx` không có `DndContext`; `erdStore.ts` không có action đổi thứ tự):
- Kéo thả đổi `order`; chỉ `order` đổi: `tabs`, `activeTab`, workspace đang mount giữ nguyên. Thêm/đóng tab sau đó theo thứ tự mới.
- Giống `TabStrip`: `PointerSensor` `distance: 5`, va chạm phủ 90%, `OVERLAY_MODIFIERS`, `dropAnimation={null}`, `screenReaderInstructions` = `t('tab.drag')`, ảnh kéo trong `DragOverlay` (không có `role="tab"`), không tự cuộn hàng tab khi đang kéo.
- Ctrl+Shift+Left/Right đổi chỗ với tab bên cạnh, giữ tab đang chọn và focus, dừng ở hai đầu.
- Gợi ý `title` và con trỏ `grab` chỉ khi có từ 2 tab.
- Thả ra ngoài, lên chính nó, hoặc id không còn: không đổi gì.
- Tab đang kéo có thể đổi id giữa chừng (`pickTarget`, `erdStore.ts:234`): `renderLabel`/ảnh kéo phải chịu được id không còn trong `tabs`. Không chặn thì `tabs[id].request` ném `TypeError` (đã thấy khi thử với bản nháp).
- Khác S3/SQL: `TabStrip` ẩn nút đóng khi chỉ có 1 tab; ERD phải giữ nút đóng (test `giữ` "still closes the last diagram...").
- Nếu dùng lại `SortableTab`: tab đang chọn vẫn phải giữ `classes.tab` của `ErdApp.module.css` (`--chrome-bg: var(--ds-chrome)`, chữ `--ds-accent`), nếu không test "paints the selected tab as part of the toolbar below" fail.
- `ErdTabs.test.tsx` giữ nguyên: tablist có `chrome.row`, nằm trong `.chrome.strip` có con đầu là scroller.
- Tên action của store không bị test ràng buộc (test chỉ nhìn UI và `order`).

### Cần hỏi người dùng
Không. Hai câu ở log 064 đã được chốt: tên header là "S3Browser" kèm "ERD"; thêm kéo thả.

## Kết quả
- vitest (chạy hẹp 3 file ERD): FAIL, 30 fail / 29 pass (59). Console: SẠCH. biome, oxlint: sạch; tsc không báo lỗi ở `test/pages/erd`.
- Test đã được kiểm là làm xanh được: chạy bản sao `ErdApp.tabDrag.test.tsx` với bản nháp `ErdTabs` dùng `SortableTab` + `DndContext` thì 21/21 pass. Bản nháp và bản sao đã xoá.
- ERD không lưu danh sách tab (store không `persist`) nên không có test lưu thứ tự.

### Test đỏ
| File / tên test | Mã | Trên code hiện tại |
|---|---|---|
| ErdApp.tabDrag / moves ... (3 case) | UI-12 | FAIL mới |
| ErdApp.tabDrag / keeps the selected tab, its content and every tab data when ... (2 case) | UI-12 | FAIL mới |
| ErdApp.tabDrag / still shows the diagram that belongs to each tab after the move | UI-12 | FAIL mới |
| ErdApp.tabDrag / uses the new order for tabs added and closed afterwards | UI-12 | FAIL mới |
| ErdApp.tabDrag / changes nothing when a tab is ... (4 case) | UI-12 | FAIL mới |
| ErdApp.tabDrag / keeps working when the dragged tab gets another id during the drag | UI-12 | FAIL mới |
| ErdApp.tabDrag / shows a picture of the dragged tab ...; keeps the dragged picture on the tab row ... | UI-12 | FAIL mới |
| ErdApp.tabDrag / starts dragging only after ... 5px; takes the place ... 90%; does not scroll ... while dragging | UI-12 | FAIL mới |
| ErdApp.tabDrag / swaps the tab with its neighbour ...; stops at both ends | UI-12 | FAIL mới |
| ErdApp.tabDrag / offers reordering only when there are two tabs or more | UI-12 | FAIL mới |
| ErdApp.tabDrag / still closes the last diagram from its close button | giữ | PASS cũ |
| ErdApp / has one title bar with the logo, the app name, ERD and the window controls (đổi assert) | UI-12 | FAIL mới |
| ErdApp / names the ERD window in the title bar when no tab is open (mới) | UI-12 | FAIL mới |
| ErdApp / 8 test header, hàng tab, màu viền tab của log 064 | UI-12 | FAIL (chưa sửa code) |

### Không kiểm được bằng jsdom (cho verifier)
- Kéo chuột thật trong cửa sổ ERD: tab chỉ trượt ngang trong hàng, ảnh kéo đúng cỡ tab, hàng tab không tự cuộn, kéo tab không kéo cả cửa sổ.

### File đã đổi
- `frontend/src/test/pages/erd/ErdApp.tabDrag.test.tsx` (mới)
- `frontend/src/test/pages/erd/ErdApp.test.tsx` (mock `motion/react`, đổi 1 assert tên header, thêm 1 test)
