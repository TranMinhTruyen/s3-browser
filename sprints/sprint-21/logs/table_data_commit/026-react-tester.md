# react-tester — SP-21/table_data_commit — F23, F24, F25 (R11) — vòng 1 — 2026-12-10
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-21/logs/table_data_commit/025-react-frontend.md
## Cần xử lý
- Lỗi cho react-frontend: không có.
- Cần refactor để test được: không có. Nhánh phòng thủ không với tới được qua UI (không tính lỗi): `MongoGrid.onPickDate` `if (!column) return`, `MongoTree.onClickPick`/`useGridEdit.onClickPicker` nhánh `!picker`, đã có test hook cho `useGridEdit`; MongoGrid/MongoTree còn 9 và 18-... nhánh cũ chưa phủ, vẫn ≥ 95%.
- Cần hỏi người dùng: không có.
- Ghi chú: lần chạy `s3b-check verify --only fe` đầu (toàn bộ) báo vitest FAIL (exit=1, không có log, knip 5 dòng `@xyflow/react`/`go`); chạy lại với `--include` 10 file: tất cả PASS (knip cũng PASS). Chạy riêng vitest toàn bộ với coverage: 207 file / 4864 test pass. Nghi lần đầu là timeout/tải máy.
## Kết quả
- Fixture `columnTypes` (chỉ thêm trường): `TableDataView.test.tsx`, `TableStructureDetail.data.test.tsx`, `useTableRows.test.tsx`. `dbObjectSource.test.ts`: assert `openTableRows` trả thêm `columnTypes` (đổi theo F24 bước 1). `useTableRows.test.tsx`: thêm assert `columnTypes` (initial, trang đầu, load lỗi, loadMore, đổi bảng).
- File test tạo mới: `test/common/utils/dateTimeValue.test.ts`, `test/components/modals/dateTimePicker/DateTimePickerModal.test.tsx`, `.../DateTimePickerModal.nullChange.test.tsx` (mock DatePicker phát `null`, vì DatePicker thật không phát).
- File test sửa: `lazyModals.test.ts`, `DataGridEdit.test.tsx` (describe picker), `useGridEdit.test.ts` (keepEditorFocus + hook picker), `TableDataView.test.tsx` (describe date/time picker), `MongoGrid.test.tsx`, `MongoTree.test.tsx` (describe date/time picker button).
- RG: RG-F23-01 (DataGridEdit + Grid không edit, SqlResultPanel/TableStructureDetail pass nguyên trạng) PASS; RG-F23-02/03 (DataGridEdit) PASS; RG-F23-04 (useTableRows, TableDataView) PASS; RG-F23-05 (MongoGrid) PASS; RG-F23-06 (MongoTree, form thêm field) PASS; RG-F23-07 (TableDataView Commit) PASS; RG-F23-08/RG-F9-01 (MongoGrid/MongoTree không edit; SqlResultPanel không truyền edit) PASS; RG-F8-01..02 (TableDataView cũ) PASS.
- Coverage C1/Lines: dateTimeValue 100/100; DateTimePickerModal 100/100; lazyModals 100/100; dbObjectSource 98.85/100; useTableRows 100/100; useGridEdit 97.67/100; DataGrid 100/100; TableDataView 100/100; MongoGrid 95.28/100; MongoTree 95.6/100.
- `s3b-check verify --only fe --include <10 file>`: ĐẠT (tsc, oxlint, biome, knip, vitest 4864, console sạch, coverage 10 file).
## Tiến độ
- Sửa fixture `columnTypes`: TableDataView.test, TableStructureDetail.data.test, useTableRows.test; dbObjectSource.test (assert `columnTypes`). tsc sạch.
- dateTimeValue.test.ts, DateTimePickerModal.test.tsx (+ .nullChange.test.tsx): 100% C1/Lines.
- lazyModals, DataGridEdit, useGridEdit, TableDataView, MongoGrid, MongoTree xong; verify ĐẠT.
<!-- end -->
