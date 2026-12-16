# react-tester — SP-21/mongo_redis_connect — F19, F20, F21, F22 — vòng 1 — 2026-12-09
- Trạng thái: XONG (còn 1 lỗi production cho react-frontend)
- Phản hồi log: không có
## Cần xử lý
- react-frontend: `mongoValue.ts` `print()` đệ quy vô hạn với `$date` trong khoảng ISO (dòng 173-176): nhánh `key === '$date'` gọi `print({ $date: <ISO> }, pad)`, lần gọi sau lại đọc `$date` là chuỗi ISO hợp lệ, trong khoảng nên gọi tiếp mãi. Stack overflow bị `try/catch` của `formatRelaxed` nuốt nên trả `raw` (không thụt lề). Mong đợi theo plan F19: Date trong khoảng in `{"$date": "<ISO>"}` thụt lề. Test bắt lỗi: `mongoValue.test.ts` > formatRelaxed > "Date in range becomes ISO", "Date from an ISO string stays ISO" (2 test đang FAIL, giữ nguyên). Ảnh hưởng: chế độ JSON của mọi document có Date (cả tab SQL lẫn tab Data).
- Cần hỏi người dùng: không có.
## Kết quả
- Test cũ cập nhật theo plan: SqlResultPanel.test.tsx (nhóm MongoDB result, mock `MongoDocumentView`), TableDataView.test.tsx (nhóm profile provider: Mongo có Add row/Delete/Commit khoá/Rollback/Changed rows, chỉ ẩn Fit columns). Không đổi assert của test khác.
- Test mới: `test/components/display/mongoView/{mongoValue.test.ts, useMongoDocs.test.tsx, MongoGrid.test.tsx, MongoTree.test.tsx, MongoDocumentView.test.tsx}`; thêm case vào `JsonDocumentList.test.tsx` (canonical, newRows/edited/deleted, đếm `onEndReached` theo hàng đã tải), `TableDataView.test.tsx` (RG-F22-03 Mongo: dirty, Rollback, Refresh hỏi C000014), `SqlResultPanel.test.tsx` (RG-F22-01 thêm `redis`).
- Coverage (Branches / Lines): mongoValue 100/100, useMongoDocs 99.38/100, MongoGrid 95.02/100, MongoTree 96.75/100, MongoDocumentView 100/100, JsonDocumentList 100/100, SqlResultPanel 97.77/100, TableDataView 100/100.
- Nhánh không phủ được (phòng thủ, không có đường UI): MongoGrid `getValue` cột thiếu (147), `onSetCell`/`onSetCells` cột thiếu (177, 185), `onSetCells` trả lỗi (188; giá trị chỉ là null hoặc rỗng nên không bao giờ sai định dạng), `dataset.id ?? ''` (254, 284), `value ?? ''` của ô lồng (429), `getTarget` null (513-515); MongoTree 421, 449, 458, 474, 489, 498 (guard `itemOf` và `finishEdit`).
- s3b-check verify --only fe: tsc (đã sửa, tsc.exe pass), oxlint, biome, knip, console sạch, coverage 8 file PASS. vitest: chỉ còn 2 test `formatRelaxed` Date (lỗi production trên) FAIL; `sqlFormat.test.ts` timeout 5s khi máy bận, chạy riêng pass.
## Tiến độ
- 4 test cũ cập nhật theo plan: pass.
- mongoValue, useMongoDocs, MongoGrid, MongoTree, MongoDocumentView, JsonDocumentList, RG-F22-01/03 xong.
- verify fe chạy, tsc sửa xong.
<!-- end -->
