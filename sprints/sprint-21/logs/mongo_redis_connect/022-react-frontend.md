# react-frontend — SP-21/mongo_redis_connect — F19, F20, F21, F22 — vòng 1 — 2026-12-09
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
Báo cho planner: không có. Cần hỏi người dùng: không có.
Test cũ cần react-tester cập nhật: SqlResultPanel.test.tsx (2 case Mongo: json-list/props JsonDocumentList -> MongoDocumentView, mặc định Grid); TableDataView.test.tsx (2 case Mongo: không còn 'không nút sửa', Mongo có Add row/Delete/Commit khoá/Rollback/Changed rows, chỉ ẩn Fit columns, render MongoDocumentView có edit). JsonDocumentList: formatJson -> formatRelaxed (output không thẻ giữ nguyên), thêm prop edit.
## Kết quả
File tạo: components/display/mongoView/{mongoValue.ts,useMongoDocs.ts,MongoGrid.tsx+css,MongoTree.tsx+css,MongoDocumentView.tsx}. Sửa: jsonList/JsonDocumentList.tsx, SqlResultPanel.tsx, TableDataView.tsx, 7 locales tableStructure.json (key `mongo.*`, 17 key lá). verify fe: tsc/oxlint/biome/knip/i18n/console PASS; chỉ FAIL 'file có test' (react-tester). Cỡ giao diện: chưa xem tay.
## Tiến độ
- F19-F22 xong, biome + s3b-check verify fe PASS (trừ thiếu test), graphify update.
<!-- end -->
