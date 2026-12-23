# react-tester — SP-22/mongo_documents — F8, RG-F8-01..03 (đỏ) — vòng 1 — 2026-12-23
- Trạng thái: XONG (còn 1 điểm mâu thuẫn test cũ cần quyết)
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/028-react-frontend.md
- Tiếp tục từ: không có

## Cần xử lý
### Cần hỏi người dùng (chuyển planner)
Mã F8 bước 4. `frontend/src/test/pages/sql/components/tableStructure/TableDataView.test.tsx`, test cũ `turns Delete row into a red Restore row icon once the selected row is marked` assert `button('Restore row').getAttribute('style')).toContain('red')`. Plan yêu cầu Restore màu gray, nhưng test này không có trong "Test cũ được phép sửa theo plan", nên sẽ fail sau khi làm F8. Chưa sửa. Test mới `SP-22 F8: Restore row is filled gray once the selected row is marked` (cùng file) assert gray theo plan.

Câu hỏi: nút Restore row trên tab Data giữ màu nào?
1. (Recommended) Gray theo plan: thêm test trên vào "Test cũ được phép sửa theo plan" và giao `react-tester` đổi assert màu sang gray.
2. Giữ red: sửa bước 4 của plan, `react-tester` đổi test mới sang red.

## Kết quả
### vitest (chạy hẹp 43 file, trên code hiện tại)
1032 pass, 38 fail. Cả 38 fail đều là assert màu/CSS của F8 (gồm test mới và các test cũ được phép sửa). Mọi test RG-F8 và guard PASS. Console: không thấy warning hay stderr. `tsc --noEmit` exit 0, `biome check` sạch trên file test đã đổi. Không chạy coverage và `s3b-check verify` (chế độ đỏ).

### Test đỏ
Đường dẫn tính từ `frontend/src/test/`.

| File / tên test | Mã task / bước | Trên code hiện tại |
|---|---|---|
| pages/s3/navbar/S3HeaderButtonGroup, pages/sql/navbar/SqlHeaderButtonGroup: `every header button is filled blue` | F8 b1 | FAIL mới |
| pages/s3/components/TabActionBar: màu objectList + selection, bucketList | F8 b1, b3-5 | FAIL mới |
| pages/sql/components/SqlTabActionBar: `colours every editor toolbar button by its action` | F8 b1-4 | FAIL mới |
| pages/erd/components/ErdToolbar: Refresh blue, toggle theo trạng thái mở (blue/gray + aria-pressed), picking mode | F8 b1, b6 | FAIL mới (riêng ca "open: false -> gray" PASS, là ca giữ) |
| pages/erd/components/ErdTabs, components/tabs/TabStrip: add tab blue | F8 b1 | FAIL mới |
| pages/s3/components/BucketDetailDrawer, ObjectDetailDrawer; components/layouts/MainLayoutRetry: Retry blue | F8 b1 | FAIL mới |
| pages/s3/bucket/BucketListView, pages/s3/object/ObjectListView: `"Search more"` blue | F8 b5 | FAIL mới |
| pages/sql/components/tableStructure/TableDataView: màu toolbar, Restore row gray | F8 b1-4 | FAIL mới |
| components/display/mongoView/MongoTree: add blue, confirm green, cancel red, delete field red, picker gray | F8 b1-4 | FAIL mới |
| components/display/mongoView/MongoGrid, components/display/dataGrid/DataGridEdit: value picker gray | F8 b4 | FAIL mới |
| components/display/mongoView/MongoDocumentView: Expand/Collapse all gray, indicator blue | F8 b4, b6 | FAIL mới |
| pages/erd/components/ErdCanvas: zoom/fit gray | F8 b4 | FAIL mới |
| components/tabs/TabScroller.fill (file mới, ActionIcon thật): chevron gray | F8 b4 | FAIL mới |
| components/layouts/MainLayout: Settings/history gray, indicator blue, bỏ CSS `.segmentIndicator` và `.segmentLabel[data-active]` | F8 b4, b6 | FAIL mới |
| pages/sql/components/FindReplacePanel: 3 toggle gray sang blue, giữ aria-pressed | F8 b6 | FAIL mới |
| components/inputs/SegmentedControl: mặc định blue, chữ active trắng | F8 b6 | FAIL mới |
| components/inputs/SegmentedControl: `lets the caller colour win` | F8 b6 | PASS (guard) |
| SearchInput, ErdObjectList, DbProfileItem, MongoGrid: `SP-22 F8 (guard)` nút không nền | F8 b7 | PASS (guard) |
| pages/s3/transfer/TransferPanel (cancelAll red), TransferRow (cancel red), ErdToolbar (it.each cũ filled/light) | F8, test cũ được phép sửa | FAIL mới |

Không viết test riêng cho các nút đứng lẻ đang sẵn gray (floating transfer, moreActions, copy ở DetailRow, find/replace, fitColumns của bảng kết quả) vì sẽ PASS ngay trên code hiện tại.

### Kịch bản hồi quy của plan
| Mã RG | File test / tên test | Kết quả |
|---|---|---|
| RG-F8-01 | S3HeaderButtonGroup, SqlHeaderButtonGroup, TabActionBar, SqlTabActionBar, ErdToolbar: `RG-F8-01: ...` (tooltip, disabled, số lời gọi); tab Data dùng test sẵn có `RG-F1-01: disabled states and calls of the toolbar` | PASS |
| RG-F8-02 | pages/s3/bucket/BucketListView.rows, pages/s3/object/ObjectListView.rows (file mới, virtualizer thật, khung 400x600, 10.000 phần tử: đúng 12 card trong DOM) | PASS |
| RG-F8-03 | MainLayout, MongoDocumentView: `RG-F8-03: ...` (onChange một lần, aria-label, class căn chữ) | PASS |

### File test sửa / tạo mới (`frontend/src/test/`)
- Mới: components/tabs/TabScroller.fill.test.tsx, pages/s3/bucket/BucketListView.rows.test.tsx, pages/s3/object/ObjectListView.rows.test.tsx
- Sửa: components/{display/dataGrid/DataGridEdit, display/mongoView/MongoDocumentView, display/mongoView/MongoGrid, display/mongoView/MongoTree, inputs/SearchInput, inputs/SegmentedControl, layouts/MainLayout, layouts/MainLayoutRetry, tabs/TabStrip}.test.tsx; pages/erd/components/{ErdCanvas, ErdObjectList, ErdTabs, ErdToolbar}.test.tsx; pages/s3/{bucket/BucketListView, components/BucketDetailDrawer, components/ObjectDetailDrawer, components/TabActionBar, navbar/S3HeaderButtonGroup, object/ObjectListView, transfer/TransferPanel, transfer/TransferRow}.test.tsx; pages/sql/{components/FindReplacePanel, components/SqlTabActionBar, components/tableStructure/TableDataView, navbar/DbProfileItem, navbar/SqlHeaderButtonGroup}.test.tsx

### Lưu ý cho react-frontend
- Test đọc màu qua `test/_helpers/buttonFill.ts`: nút tô màu phải là `variant="filled"` và không còn class `ds-quiet`.
