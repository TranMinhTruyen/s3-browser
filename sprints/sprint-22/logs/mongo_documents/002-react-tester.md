# react-tester — SP-22/mongo_documents — F1, F2, F3 (RG-F1-*, RG-F2-*, RG-F3-*), chế độ đỏ — vòng 1 — 2026-12-22
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có (lượt trước chạm giới hạn lượt, chưa ghi log; giữ nguyên test đã viết)

## Cần xử lý
- **Báo cho planner** (F2, bước 3, Q10; agent nhận: planner, react-frontend): chỉ gọi `virtualizer.measure()` khi `editing` về `null` thì node đang ghim không rời DOM. `@tanstack/virtual-core` 3.22.0 memo `getVirtualIndexes` theo `rangeExtractor`, `overscan`, `count`, `startIndex`, `endIndex`, `lanes`; `extractRange` trong `MongoTree.tsx` là `useCallback(..., [])` nên identity không đổi và `measure()` không làm tính lại. Đã kiểm bằng script gọi thẳng `Virtualizer`: sau `measure()` chỉ số ghim vẫn còn, đổi identity `rangeExtractor` thì mất. Đề xuất: cho identity `extractRange` phụ thuộc node đang sửa (ví dụ deps `editing?.id`). Kỳ vọng của test (`MongoTree.virtual.test.tsx`: đóng editor bằng Escape/Enter thì node ngoài khung rời DOM) giữ nguyên.

Ghi chú cho react-frontend (test dựa vào, theo plan):
- `components/display/mongoView/expansion.ts` export `COLLAPSED`, `EXPANDED`, `Expansion`, `isOpen`, `toggle`; prop `expanded` của `MongoGrid`/`MongoTree` là `Expansion`.
- Hai nút là `ActionIcon` của app, tên truy cập "Expand all" / "Collapse all".
- Hiệu năng F3 (thời gian mở hết trên tập lớn) không đo được trong jsdom; cần đo trên bản build và ghi log.

## Kết quả

### Test đỏ
Đường dẫn gốc: `frontend/src/test/`.

| File | Mã task / RG | Trên code hiện tại (fail / tổng) |
|---|---|---|
| `pages/sql/components/tableStructure/TableDataView.test.tsx` | F1, RG-F1-01 | 9 / 84 FAIL mới (F1); RG PASS |
| `components/display/dataGrid/useGridSelection.test.ts` | F2, RG-F2-01 | 1 / 88 FAIL mới (click lại bỏ chọn); RG PASS |
| `components/display/dataGrid/DataGridEdit.test.tsx` | F2 | 1 / 103 FAIL mới (click lại số hàng) |
| `components/display/mongoView/MongoGrid.test.tsx` | F2, F3 | 4 / 69 FAIL mới (1 F2, 3 F3) |
| `components/display/mongoView/MongoTree.test.tsx` | F2, F3, RG-F2-02 | 14 / 75 FAIL mới; RG PASS |
| `components/display/mongoView/MongoTree.virtual.test.tsx` (mới) | F2 (Q10) | 2 / 2 FAIL mới (node ghim còn trong DOM) |
| `components/display/mongoView/useMongoDocs.test.tsx` | F2 (Q11), RG-F2-03 | 1 / 55 FAIL mới (Q11); RG PASS |
| `components/display/mongoView/MongoDocumentView.expansion.test.tsx` (mới) | F3, RG-F3-02 | 8 / 9 FAIL mới (chưa có nút Expand all); RG PASS |
| `components/display/mongoView/expansion.test.ts` (mới) | F3 | Suite FAIL: chưa có module `expansion` |

Tổng lượt chạy 15 file liên quan: 40 test fail, 664 pass (704), cộng suite `expansion.test.ts` không import được. Mọi test fail là case mới; test cũ đều pass.

### Kịch bản hồi quy của plan
| Mã RG | File test | Kết quả |
|---|---|---|
| RG-F1-01 | `TableDataView.test.tsx` | PASS |
| RG-F2-01 | `useGridSelection.test.ts` | PASS |
| RG-F2-02 | `MongoTree.test.tsx` | PASS |
| RG-F2-03 | `useMongoDocs.test.tsx` | PASS |
| RG-F3-01 | `MongoTree.test.tsx`, `MongoGrid.test.tsx` (test bật/tắt từng node sẵn có) | PASS |
| RG-F3-02 | `MongoDocumentView.expansion.test.tsx`, `SqlResultPanel.test.tsx` | PASS |

### Kiểm tra
- Console: SẠCH (không warning `act`, không stderr/Unhandled).
- `biome check src/test`: sạch. `tsc --noEmit -p .`: 0 lỗi.
- Coverage và `s3b-check verify`: không chạy (chế độ đỏ).
- Không test được trong jsdom: F1 (3 cỡ UI, một hàng ở bề rộng 600px), hiệu năng F3.

### File test sửa / tạo mới
- Sửa: `TableDataView.test.tsx`, `useGridSelection.test.ts`, `DataGridEdit.test.tsx` (chỉ thêm case), `MongoGrid.test.tsx` (thêm case, `expanded` Set sang Expansion), `MongoTree.test.tsx`, `MongoDocumentView.test.tsx` (stub đọc `expanded` kiểu mới), `useMongoDocs.test.tsx`.
- Mới: `_helpers/mongoExpansion.ts`, `_helpers/virtualizerMock.ts`, `MongoTree.virtual.test.tsx`, `expansion.test.ts`, `MongoDocumentView.expansion.test.tsx`.
