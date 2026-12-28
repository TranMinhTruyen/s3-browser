# react-tester — SP-22/mongo_documents — F14, F15, RG-F14-01, RG-F15-01, PERF-F15-01 — vòng 1 — 2026-12-24
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/086-planner.md
- Tiếp tục từ: không có

## Cần xử lý

### RT-087-01 — Báo cho planner (chặn bước green)
Các test cũ ngoài "Test cũ được phép sửa theo plan" đang xanh, **sẽ đỏ** khi code đúng F14/F15 (xác định bằng đọc test đối chiếu quy tắc plan; chưa sửa dòng nào trong các file này). RG-F15-01 lại đòi `S3TabPage*`, `SqlTabPage*` đạt, nên cần planner bổ sung dòng được phép sửa trước khi giao `react-frontend`.

Đường dẫn dưới `frontend/src/test/`:

| File:dòng | Assert hiện tại | Vì sao đỏ | Mong đợi mới đề xuất |
|---|---|---|---|
| `pages/s3/S3TabPage.test.tsx:168` | `dnd.props.modifiers` undefined | F14 bước 4 | 2 phần tử, đầu là `restrictToHorizontalAxis` |
| `pages/s3/S3TabPage.test.tsx:172` | `overlayProps.modifiers` = `['h','s']` | F14 bước 4 | undefined |
| `pages/s3/S3TabPage.test.tsx:173` | `dropAnimation` null | F15 bước 2 | `{ duration: 150, easing: 'ease-out' }` |
| `pages/s3/S3TabPage.test.tsx:192` | `activeTab` = c (kéo a) | F14 bước 3, Q35 | a |
| `pages/sql/SqlTabPage.test.tsx:191-192` | `overlayProps.modifiers`, `dropAnimation` cũ | F14, F15 | như dòng 172, 173 ở trên |
| `pages/sql/SqlTabPage.test.tsx:206` | `active()` = c (kéo a) | F14 bước 3, Q35 | a |
| `components/tabs/TabStrip.test.tsx:147` | chỗ chọn là `a` (đang giữ `b`; a phủ 1,0, b phủ 0,95) | F15 bước 1: chênh 0,05 < 0,2 và a không xa hơn | `b` |

### RT-087-02 — react-frontend (lưu ý khi code F15)
Hoà 0,5/0,5 phải chọn chỗ **khác chỗ đang giữ**: case của plan "49 → a; 50 → b" (đi phải) và "phủ b 0,5 → b" (đi trái, chỗ đang giữ là `c`) chỉ cùng đạt khi vậy. "Lấy max" theo `>` hay `>=` trên thứ tự `droppableContainers` đều sai một trong hai chiều.

### RT-087-03 — Báo cho planner (thông tin, không chặn)
PERF-F15-01 ghi "`renderLabel` thêm 0 lần render". Không đạt được theo nghĩa đen: dnd-kit render lại chính tab đang kéo (đang ẩn) ở mỗi lần di chuyển. Test assert 0 lần cho 19 tab còn lại và cho `TabDragPreview`; đồng thời assert tab đang kéo có render lại để chứng tỏ các lần di chuyển có tác dụng. Case này xanh trên code hiện tại (test canh, đúng mong đợi).

## Kết quả

vitest hẹp 4 file: 99 test, **36 FAIL (đều là case mới hoặc dòng được phép sửa, đỏ vì chưa có code), 63 PASS**. Không chạy `s3b-check verify` (chế độ viết trước).

### Test viết trước
File dưới `frontend/src/test/`.

| File / tên test | Mã task / RG / PERF | Trên code hiện tại (PASS cũ / FAIL mới) |
|---|---|---|
| `components/tabs/TabDragPreview.test.tsx` / "the picture is marked as the selected tab…", "takes the colours, the shape and the curved feet…" (thay case UI-11 viên bo tròn) | F14 bước 1, 2 | FAIL mới (2) |
| như trên / "inside a wrapper with data-at-start\|data-at-end\|data-neither…" | F14 bước 5 (CSS) | FAIL mới (2); `data-neither` PASS |
| `components/tabs/SortableTabRow.test.tsx` / "SP-22 F14: the dragged tab is the selected one" | F14 bước 3 | FAIL mới (2); "tab a → 0 lần" PASS |
| như trên / "SP-22 F14: the picture stops at the ends of the strip" | F14 bước 4 | FAIL mới (5); "chưa đo được ảnh" PASS |
| như trên / "SP-22 F14: straight outer edge at the ends of the strip" | F14 bước 5 | FAIL mới (11) |
| `components/tabs/TabFrame.test.tsx` / "starting to drag an unselected tab selects it through onChangeTab" | F14 bước 3 | FAIL mới (1) |
| `SortableTabRow.test.tsx` / "takes a place when it covers half of it…" (thay case 90%) | F15 bước 1 | FAIL mới (1) |
| như trên / "SP-22 F15: where the dragged tab goes": rung tay, xa hơn, chiều trái, chỗ chưa đo (2 case) | F15 bước 1 | FAIL mới (5); "nhảy sang chỗ cách đều" PASS |
| như trên / "on drop the picture…" | F15 bước 2 | FAIL mới (1); reduced motion PASS |
| như trên / "measures the tab inside…", "measures the element itself…", "changes only how the dragged element is measured…" | F15 bước 3 | FAIL mới (3) |
| như trên / "PERF-F15-01: 100 moves with 20 tabs…" | PERF-F15-01 | PASS (xem RT-087-03) |
| `pages/erd/ErdApp.tabDrag.test.tsx` / "selects the dragged tab when another tab…", "keeps the drag on the tab row and slides…", "takes the place of another tab at half of it…" | F14 Q35, Q37; F15 Q36, Q38, Q39 | FAIL mới (3) |

- Console: SẠCH (không có `act(`, `stderr`, `console.error|warn`).

### Kịch bản hồi quy của plan

| Mã RG | File test / tên test | Kết quả |
|---|---|---|
| RG-F14-01 | `SortableTabRow.test.tsx` "SP-22 F11: shield…" (thả, Esc, huỷ con trỏ, đổi id khi đang kéo); `TabDragPreview.test.tsx` các case nhãn, nút đóng, cỡ và đệm, không `role="tab"` | PASS |
| RG-F14-01 | `SortableTab.test.tsx:109-120` (không đổi; chạy trong lượt nền `components/tabs` trước khi sửa) | PASS |
| RG-F15-01 | `ErdApp.tabDrag.test.tsx` (kéo đầu, cuối, kề; thả ngoài; click dưới 5px; không cuộn khi kéo) | PASS (trừ 3 case được phép sửa: FAIL mới) |
| RG-F15-01 | `pages/s3`, `pages/sql/SqlTabPage*` (lượt nền trước khi sửa) | PASS trên code hiện tại; xem RT-087-01 |

Lượt nền trước khi sửa (`components/tabs`, `ErdApp.tabDrag`, `pages/s3`, `pages/sql/SqlTabPage*`): 95 file, 2011 test PASS.

### File đã đổi (chỉ file test)
- `frontend/src/test/components/tabs/TabDragPreview.test.tsx`: thay dòng 34-43 bằng case F14.
- `frontend/src/test/components/tabs/SortableTabRow.test.tsx`: `Row` thêm `onChangeTab`; thay case 90%; thêm mock đếm render ảnh, ghi props `DragOverlay`, helper và 3 nhóm F14, 1 nhóm F15. `settle` giữ nguyên (jsdom không chạy hiệu ứng thả vì transform inline không phải `matrix`).
- `frontend/src/test/components/tabs/TabFrame.test.tsx`: thêm mock ghi props `DndContext` và 1 case.
- `frontend/src/test/pages/erd/ErdApp.tabDrag.test.tsx`: chỉ các dòng được phép (tách case "another tab…", `modifiers`/`dropAnimation`, 50% có khoảng đệm; bỏ import không còn dùng).

`biome check --write` không sửa gì. Biome báo `biome.json` khai schema 2.6.11 trong khi CLI là 2.6.12 (chỉ là thông báo, không thuộc task này).
