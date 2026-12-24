# react-tester — SP-22/mongo_documents — F12, F13, RG-F12-01, RG-F13-01 — vòng 1 — 2026-12-24
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
Không có.

## Kết quả
Chế độ đỏ. Vitest hẹp (`components/tabs`, `ErdTabs`, `ErdApp*`, `S3TabPage*`, `SqlTabPage*`): 4 test fail đúng chủ đích, 278 pass, thêm `TabFrame.test.tsx` không nạp được vì chưa có `TabFrame`. Console sạch. Biome sạch; `tsc` chỉ còn lỗi thiếu module `@/components/tabs/TabFrame`. Không chạy `s3b-check verify` (chế độ đỏ).

### Test đỏ
Đường dẫn tính từ `frontend/src/test/`.

| File / tên test | Mã task / RG | Trên code hiện tại |
|---|---|---|
| `components/tabs/TabFrame.test.tsx` (mới, 15 case) | F12, F13 | FAIL mới (chưa có module) |
| `pages/erd/components/ErdTabs.test.tsx` "lets the scroller and the tab row reach down to the content below" (sửa theo plan) | F12 | FAIL mới |
| `components/tabs/SortableTab.test.tsx` "the last of three tabs", "the only tab" | F13 | FAIL mới |
| `components/tabs/SortableTab.test.tsx` "a middle tab", "the first of three tabs" | F13 / RG-F13-01 | PASS cũ |
| `pages/erd/ErdApp.test.tsx` "SP-22 F13: the last tab has no right foot when selected, also after adding and closing tabs" | F13 | FAIL mới |
| `components/tabs/TabFrame.callers.test.tsx` (mới, 3 case) | RG-F12-01 | PASS cũ |

### Kịch bản hồi quy của plan
| Mã RG | File test / tên test | Kết quả |
|---|---|---|
| RG-F12-01 | test sẵn có (tabs, S3TabPage, SqlTabPage, ErdApp, ErdTabs) giữ nguyên assert; `TabFrame.callers.test.tsx` (tab được memo ở TabStrip và ErdTabs, ERD đóng được tab duy nhất) | PASS |
| RG-F13-01 | `ErdApp.test.tsx` case RG-F11-01, `SortableTab.test.tsx` khối UI-11 | PASS |

### Ghi chú cho react-frontend
- `TabFrame` là `export default` tại `components/tabs/TabFrame.tsx`, props đúng như F12.
- Case cuối của `TabFrame.test.tsx` quét `src/**` (bỏ comment): `SortableTabRow`, `chrome.strip`, `chrome.root`, `STRIP_STYLE` chỉ được dùng trong `TabFrame.tsx`.
- Đã chạy thử các case đỏ với một bản thế `TabFrame` và một luật CSS `:last-child` chèn tạm trong `src/test/_tmp/` (đã xoá): 82/83 pass, case còn lại là case quét mã nguồn, fail đúng vì `TabStrip.tsx` và `ErdTabs.tsx` còn tự dựng dải tab.
