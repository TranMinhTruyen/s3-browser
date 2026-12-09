# react-tester — SP-21/mongo_redis_connect — R10 test hồi quy review vòng 3 — 2026-12-09
- Trạng thái: XONG
- Phản hồi log: 027-react-frontend.md
## Tiến độ
- useTableEdits.setCellValues: describe mới (10 ca) trong useTableEdits.test.ts; test cũ giữ nguyên.
- useMongoDocs: apply/addField/removeFields assert `onSetDocs` (Map hàng -> JSON) thay cho `edit.onSetCell`; thêm describe commitDocs/editedCache (gọi 1 lần, chỉ parse hàng đổi chuỗi, identity, không có onSetDocs).
- pinnedRange.test.ts (mới): 10 ca withPinned.
- MongoGrid: B4 (nút tiêu đề + trong ô lưu đúng field, focus về grid), onEndReached chờ khi đang sửa, T4 collection rỗng; đổi tên case "multi cell edit" (không còn nhánh lỗi).
- MongoTree: mock virtualizer dùng rangeExtractor; B5 (editor ghim khi cuộn xa, node biến mất).
- MongoDocumentView, TableDataView: truyền/ghi `onSetDocs`.
## Cần xử lý
- Không có.
## Kết quả
- s3b-check verify --only fe: ĐẠT (203 file / 4648 test PASS, console sạch, tsc/oxlint/biome/knip PASS, coverage 10 file đạt).
- Coverage Branches/Lines: MongoGrid 95.42/100, MongoTree 96.79/100, useMongoDocs 99.4/100, useTableEdits 98.59/100; pinnedRange, MongoDocumentView, TableDataView, mongoValue đạt (verify PASS, không nằm trong dòng chưa phủ).
- Không có bug production.
