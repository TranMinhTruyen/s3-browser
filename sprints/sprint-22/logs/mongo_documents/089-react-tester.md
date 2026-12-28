# react-tester — SP-22/mongo_documents — F14, F15, RG-F14-01, RG-F15-01 — vòng 2 — 2026-12-24
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/088-planner.md
- Tiếp tục từ: sprints/sprint-22/logs/mongo_documents/087-react-tester.md

## Cần xử lý
không có

## Kết quả

Chế độ viết trước, chỉ chạy hẹp (không `s3b-check verify`). vitest 15 file (`components/tabs`, `S3TabPage.test.tsx`, `SqlTabPage*`, `ErdApp.tabDrag`): 288 test, **246 PASS, 42 FAIL**.

42 FAIL = 36 của log 087 + 6 test chứa dòng vừa sửa. Sáu test đó đỏ đúng ở assert mới (chưa có code F14, F15). Test cũ khác trong 15 file đều xanh.

### Test viết trước (phần thêm, sửa ở lượt này)
File dưới `frontend/src/test/`.

| File / tên test | Mã task / RG / PERF | Trên code hiện tại (PASS cũ / FAIL mới) |
|---|---|---|
| `pages/s3/S3TabPage.test.tsx` / "configures sortable items, sensors and modifiers" | F14 bước 4, F15 bước 2 | FAIL mới |
| như trên / "moves the dragged tab to the position of the tab it is dropped on, selecting it" (đổi tên) | F14 bước 3 (Q35) | FAIL mới |
| như trên / "renders the drag preview in the overlay (portal to body) only while dragging" | F14 bước 5 | FAIL mới |
| `pages/sql/SqlTabPage.test.tsx` / "configures items, sensors, modifiers and the screen-reader text" | F14 bước 4, F15 bước 2 | FAIL mới |
| như trên / "moves the dragged tab onto the tab it is dropped on, selecting it" (đổi tên) | F14 bước 3 (Q35) | FAIL mới |
| `components/tabs/TabStrip.test.tsx` / "keeps the slot it is on when another one is covered only slightly more" (đổi tên) | F15 bước 1 (Q38) | FAIL mới |
| `components/tabs/SortableTabRow.test.tsx` / "does not select a dragged tab that the store no longer has" (mới) | F14 bước 3 | PASS (test canh: chưa có code nào gọi `onChangeTab`; chỉ có tác dụng từ bước green) |

- Console: SẠCH (grep chỉ trúng các dòng `act(...)` trong đoạn mã trích của lỗi assert).

### Kịch bản hồi quy của plan

| Mã RG | File test | Kết quả |
|---|---|---|
| RG-F14-01 | `SortableTabRow.test.tsx` "SP-22 F11: shield…", `TabDragPreview.test.tsx`, `SortableTab.test.tsx` | PASS |
| RG-F15-01 | `S3TabPage.test.tsx`, `SqlTabPage*`, `TabStrip.test.tsx`, `ErdApp.tabDrag.test.tsx` | PASS, trừ các case được phép sửa (FAIL mới) |

### File đã đổi (chỉ file test)
- `frontend/src/test/pages/s3/S3TabPage.test.tsx`: đúng các dòng cũ 168, 172-173, 179, 192, 224 của bảng "Còn phải sửa".
- `frontend/src/test/pages/sql/SqlTabPage.test.tsx`: đúng các dòng cũ 191-192, 196, 206.
- `frontend/src/test/components/tabs/TabStrip.test.tsx`: dòng 145, 147.
- `frontend/src/test/components/tabs/SortableTabRow.test.tsx`: `Row` thêm prop tuỳ chọn `storeIds` (mặc định `ids`), thêm 1 case.

`biome check --write` không sửa gì. `verify` sẽ cảnh báo "Test cũ không bị sửa" cho các file trên: là các dòng plan cho phép.
