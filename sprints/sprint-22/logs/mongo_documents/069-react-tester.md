# react-tester — SP-22/mongo_documents — F11, RG-F11-01 — vòng 1 — 2026-12-24
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
không có

## Kết quả
- Chế độ: Sprint đỏ (F11).
- vitest (`src/test/components/tabs` + `src/test/pages/erd`): 13 FAIL mới, 620 PASS. Console: sạch.
- Không chạy `s3b-check verify` (chế độ đỏ).

### Test đỏ
| File / tên test (dưới `frontend/src/test/`) | Mã | Trên code hiện tại |
|---|---|---|
| `pages/erd/ErdApp.test.tsx` — paints the selected tab on the page background... (test cũ được phép sửa) | F11 bước 1 | FAIL mới |
| `pages/erd/ErdApp.test.tsx` — same `--chrome-bg` as a selected S3/SQL tab | F11 bước 1 | FAIL mới |
| `pages/erd/ErdApp.test.tsx` — same `--chrome-line`, `color`; first tab no left foot | F11 bước 1, RG-F11-01 | PASS cũ |
| `pages/erd/components/ErdToolbar.test.tsx` — page background for a diagram / an empty tab (2) | F11 bước 2 | FAIL mới |
| `pages/erd/components/ErdToolbar.test.tsx` — other bars stay on chrome colour | F11 bước 2 | PASS cũ |
| `components/tabs/SortableTabRow.test.tsx` — shield while dragged; removed by drop, Escape, pointercancel, tab id change (5) | F11 bước 3 | FAIL mới |
| `components/tabs/SortableTabRow.test.tsx` — no shield when idle, under 5px, only one tab (3) | F11 bước 3 | PASS cũ |
| `components/tabs/SortableTabRow.test.tsx` — reorder keys, close, drop target, 90% collision, scroll to active (9) | RG-F11-01 | PASS cũ |
| `components/tabs/TabDragPreview.test.tsx` — the label does not receive the mouse | F11 bước 4 | FAIL mới |
| `pages/erd/components/ErdTabs.test.tsx` — label after schema pick, after close, after request change then close (3) | F11 bước 5 | FAIL mới |
| `pages/erd/components/ErdTabs.test.tsx` — id without a diagram draws an empty tab, no error | F11 bước 5 | PASS cũ |
| `components/tabs/tabConst.test.ts` — `TAB_HEIGHT`, `TAB_WIDTH`, `STRIP_STYLE` (3) | UI-12 | PASS cũ |

### Kịch bản hồi quy của plan
| Mã RG | File test | Kết quả |
|---|---|---|
| RG-F11-01 | `ErdApp.tabDrag`, `ErdTabs`, `TabStrip`, `TabDragPreview`, `SortableTab`, `SortableTabRow` (mới) | PASS |

### File test sửa / tạo mới
- Mới: `frontend/src/test/components/tabs/SortableTabRow.test.tsx`, `tabConst.test.ts`.
- Sửa: `TabDragPreview.test.tsx`, `ErdApp.test.tsx`, `ErdTabs.test.tsx`, `ErdToolbar.test.tsx`.
- Helper `frontend/src/test/_helpers/styleRules.ts`: `cascaded` bỏ qua selector jsdom không đọc được (gặp khi import `design.css`).

### Ghi chú
- Case nền toolbar đặt ở `ErdToolbar.test.tsx` thay vì `ErdApp.test.tsx` như plan, vì `ErdApp.test.tsx` mock `ErdWorkspace` và `design.css`.
- Đã thử `SortableTabRow.test.tsx` và `ErdTabs.test.tsx` trên bản sao component viết theo plan (thư mục tạm trong `src/test`, đã xoá): 36/36 PASS, console sạch. Phần CSS và `TabDragPreview` chưa thử kiểu này.
- Coverage `SortableTabRow.tsx` chỉ với test của nó trên code hiện tại: lines 93.47%, branches 94.44%; dòng 92-94 (`onDragCancel`) chưa phủ do test Escape/pointercancel dừng ở assert tấm chắn.
- Test yêu cầu: tấm chắn `[data-tab-drag-shield]` là con trực tiếp của `document.body`; `pointer-events: none` đặt trên phần tử cha trực tiếp của nhãn trong `TabDragPreview`.
- `biome check` báo `biome.json` khai schema 2.6.11 trong khi CLI là 2.6.12 (mức info).
