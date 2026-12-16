# react-frontend — SP-21/table_data_commit — F23, F24, F25 — vòng 1 — 2026-12-10
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
Không có (không có Báo cho planner / Cần hỏi người dùng).
## Kết quả
F23, F24, F25 xong. @mantine/dates 9.9.0 (peer khớp core/hooks 9.9.0). bun.lock bị gitignore nên không nằm trong diff.
s3b-check verify --only fe --skip-tests: i18n/oxlint/biome/console PASS. FAIL còn lại: (1) tsc chỉ ở file test cũ thiếu fixture `columnTypes` (TableDataView.test, TableStructureDetail.data.test, useTableRows.test) -> react-tester; (2) knip 5 dòng ở file không đổi (@xyflow/react, go); (3) thiếu test cho dateTimeValue.ts, DateTimePickerModal.tsx -> react-tester.
Cỡ giao diện: chưa xem tay (rem, ActionIcon xs làm tròn sẵn).
## Tiến độ
- F23 xong (chưa chạy check): package.json (+bun.lock gitignored), dateTimeValue.ts, DateTimePickerModal.tsx, lazyModals.ts, 7 tableStructure.json. @mantine/dates 9.9.0.
- F24 xong: dbObjectSource.ts, useTableRows.ts, useGridEdit.ts, DataGrid.tsx/.module.css, TableDataView.tsx.
- F25 xong: MongoGrid.tsx, MongoTree.tsx, MongoTree.module.css. Đã biome --write, verify fe, graphify update.
<!-- end -->
