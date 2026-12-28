# react-tester — SP-23/db_objects — F1, F2, F3, RG-F1-01, RG-F1-02, RG-F2-01, RG-F2-02 — vòng 1 — 2026-12-28
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý

### Cần hỏi người dùng (planner trả lời trước; không chặn việc viết code)
Plan chưa chốt các điểm sau, test đang giả định như cột bên phải. `react-frontend` làm theo giả định này, khác thì báo.
1. Ô tìm của Objects: accessible name `Search tables` (role `textbox` hoặc `searchbox`).
2. Nút đếm: accessible name = `objects.count`; khi đang đếm = `objects.counting`.
3. Tiêu đề cột: role `columnheader`, nhãn bắt đầu bằng tên cột, sắp xếp thể hiện bằng `aria-sort`; bấm vào chữ của tiêu đề để sắp xếp.
4. `countTableRows(scope, table, signal)`: test truyền `table` là đối tượng `TableStat`.
5. `scopeOfNode` cho phạm vi cả database: `schema` là chuỗi rỗng hoặc null đều chấp nhận.
6. Dạng phần tử `applyTreeFilters` trả về không được chốt: test `treeFilter.test.ts` không phụ thuộc hình dạng cụ thể.

### Lỗi cho react-frontend
không có (mọi test đỏ là do chức năng chưa có)

## Kết quả

Chế độ: viết trước. vitest trên 9 file: 127 test, 46 PASS, 81 FAIL, cộng `treeFilter.test.ts` không nạp được (module chưa có). Console sạch (không stderr, không cảnh báo `act`). Biome đã chạy.

`tsc`: lỗi chỉ do tên chưa có trong hợp đồng (TS2305, TS2307, TS2339, TS2724) và 2 lỗi TS2322 ở `TabStripFixedTab.test.tsx` do prop `fixedTab` (TabStrip), `leading` (TabFrame) chưa có.

### Test viết trước
Đường dẫn dưới `frontend/src/test/`.

| File / nhóm | Mã | Trên code hiện tại |
|---|---|---|
| `pages/sql/stores/dbTreeStore.filter.test.ts` / F1 step 1 (6) | F1 b1 | FAIL mới |
| `pages/sql/utils/treeFilter.test.ts` / F1 step 2 | F1 b2, PERF-F1-01 | FAIL mới (thiếu module) |
| `pages/sql/navbar/DbProfilesFilter.test.tsx` / F1 steps 3 to 5 (10) | F1 b3-5 | FAIL mới |
| `components/tabs/TabStripFixedTab.test.tsx` / fixed tab (6) | F2 b1-3 | FAIL mới |
| `pages/sql/stores/sqlTabStore.objects.test.ts` / Objects tab id (5) | F2 b4 | FAIL mới |
| `pages/sql/SqlTabPageObjects.test.tsx` (37) | F2 b5-6, F3 b2-8, PERF-F3-01 | FAIL mới |
| `pages/sql/utils/dbObjectSource.scope.test.ts` (16) | F3 b1-2 | FAIL mới |
| `pages/sql/SqlTabPage.test.tsx` / one tab: not closable, not sortable | F2 (R11) | FAIL mới (chờ 2 tab) |

`SqlTabPageObjects.test.tsx`: cả 37 test hiện dừng ở bước tìm tab `Objects`, nên phần sau của kịch bản chưa chạy được lần nào. Khi code xong mà còn đỏ do selector/giả lập của test thì trả về tester, không sửa theo ý code.

### Kịch bản hồi quy của plan
| Mã RG | File test | Kết quả trên code hiện tại |
|---|---|---|
| RG-F1-01 | `pages/sql/navbar/DbProfilesFilter.test.tsx` (4) | PASS |
| RG-F1-02 | `pages/sql/stores/dbTreeStore.filter.test.ts` (6) | PASS |
| RG-F2-01 | `components/tabs/TabStripFixedTab.test.tsx` (12, TabStrip và TabFrame) | PASS |
| RG-F2-02 | `pages/sql/stores/sqlTabStore.objects.test.ts` (5) | PASS |

### Test cũ đã sửa (plan cho phép: đếm tab thêm 1 tab Objects, R11)
- `pages/sql/SqlTabPage.test.tsx`: thêm helper `sqlTabs()` (chỉ tab `label-*`) thay cho `getAllByRole('tab')`; case `one tab` thêm assert tổng 2 tab.
- `pages/sql/SqlTabPageClose.test.tsx`: 2 chỗ chọn tab theo chỉ số đổi sang chỉ lấy tab `label-*`.

Chưa sửa `DbProfiles.test.tsx` (plan cho phép ở case đếm hàng khi nhóm Tables mở, thêm 1 hàng lọc): chưa chạy file này với code mới; `react-frontend` chạy, case đó đỏ thì trả về tester.

### Không test được
- Chiều cao tab cố định và chân cong ở 3 cỡ giao diện (jsdom không có layout): để verify giao diện.
- Số lần render của `ObjectRow` (plan không chốt props); PERF-F3-01 đo bằng số hàng DOM và số lời gọi, không đo mốc 50 ms.
- Icon của tab Objects.

### Coverage
Không chạy (chế độ viết trước). Lượt bổ sung lấy phạm vi: `sql/stores/{dbTreeStore,sqlTabStore}.ts`, `sql/utils/{treeFilter,dbObjectSource}.ts`, `sql/navbar/{DbProfiles,DbTreeFilterRow}.tsx`, `sql/components/objects/*.tsx`, `sql/hooks/useTableStats.ts`, `sql/SqlTabPage.tsx`, `components/tabs/{TabFrame,TabStrip,FixedTab}.tsx` (`sql/` = `frontend/src/pages/sql/`).
