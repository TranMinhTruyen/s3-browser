# react-frontend — SP-22/mongo_documents — F17, F18 (R16) — vòng 1 — 2026-12-26
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/147-react-tester.md
- Tiếp tục từ: không có

## Cần xử lý
- P1 (thấp, planner) "Báo cho planner": hợp đồng nói `rowsAffected` của SQL Server có thể vắng, nhưng `models/db/query_output.go` khai `RowsAffected int64 json:"rowsAffected"` và binding là `number` bắt buộc, nên không diễn đạt được "vắng". Frontend đã xử lý `undefined`. Chưa có driver SQL Server.
- P2 (thấp, planner) "Báo cho planner": bỏ `signal` nên lời gọi *ném lỗi* (không phải `result=false`) sau khi rời tab hay đóng hộp thoại vẫn được `callIPC` hiện toast CME001. Plan cấm sửa `callIPC`; nếu cần im lặng thì plan phải chỉ cách.
- V1 (thấp, orchestrator) `s3b-check verify` FAIL ở biome: chỉ 1 lỗi format `frontend/tsconfig.json` (thay đổi của người dùng, không được đụng). `biome check` trên 16 file của task này: sạch.
- T1 (thấp, react-tester) Full `vitest run` kèm coverage: 7 test timeout 5000ms ở `DateTimePickerModal.test.tsx`, `ConnectModal.test.tsx`, `DbProfileModal.test.tsx` (ngoài vùng sửa). Chạy riêng 3 file: 166/166 PASS.
- Dòng chưa có test: `useSqlRunner.ts:216` (stream Fetch All ném lỗi sau khi đã rời tab), `useSqlRunner.ts:241` (stream ném lỗi sau khi đã huỷ).

## Thiết kế
F17
- `createDbRequest` trong `common/utils`, dùng chung cho runner, commit, tạo FK; chỉ huỷ một lần.
- `useSqlRunner`: `runRef`/`fetchRef` giữ `DbRequest`; `abandon()` chung cho unmount, detach, run mới; "còn chờ" là `ref.current === request`; thêm state `canceling`.
- `messagesWhileWaiting(ref, request)` cấp module cho `run` và `loadMore` (thêm lúc sửa: `loadMore` cũng phải im lặng khi đã rời tab như hành vi cũ); `truncate()` cho các nơi đánh dấu cắt bớt.
- `streamCursorRows` thêm tham số thứ 5 `request?` (plan yêu cầu, vượt giới hạn 4 tham số); runner truyền signal không bao giờ abort.
- UI: prop `canceling` vào `ActionIcon.loading` (để optional vì test cũ của `SqlTabActionBar` không truyền); `SqlMessageList` tra bảng key cho `cancelled`/`notRun`; `SqlResultPanel` không đổi (ô Fetch All đã khoá do `loadingMore`).

F18
- `commitTableChanges` nhận `DbRequest`; một hàm cục bộ `notify` dùng cho resolve và reject quyết định có toast.
- `TableDataView`: ref giữ `DbRequest`, đặt `null` khi xong để unmount không gửi huỷ thừa.
- `CreateForeignKeyModal`: đổi `AbortController` sang `DbRequest` cho câu lệnh thật; preview giữ `signal`. Không thêm prop.

## Kết quả
Task: F17 đã làm, F18 đã làm.

File sửa / tạo (trong `frontend/src/`):
- Mới: `common/utils/dbRequest.ts`
- `pages/sql/hooks/useSqlRunner.ts`, `pages/sql/utils/dbObjectSource.ts`, `pages/sql/utils/tableCommit.ts`
- `pages/sql/components/SqlTabActionBar.tsx`, `SqlTabDetail.tsx`, `sqlResult/SqlMessageList.tsx`, `tableStructure/TableDataView.tsx`
- `pages/erd/modals/CreateForeignKeyModal.tsx`
- `locales/{en,vi,ja,zh-CN,zh-TW,ru,de}/pages/sql/sqlTab.json`: `tooltip.canceling`, `message.statementCancelled`, `message.statementNotRun`, `toast.savedAfterClose`
- Không đụng `callIPC`, `useTableRows.ts`, `sqlTabStore.ts`, `tsconfig.json`, file test.

Test viết trước -> pass:
- 12 file (gồm `useTableRows.test.tsx`): 489/489 PASS, không cảnh báo `act`/console.
- `vitest related`: PASS, 1163/1163.
- Full `vitest run` kèm coverage: 6352/6359, 7 timeout (T1), chạy riêng PASS.
- Coverage (chạy `related`): lines 100%, branches 98.4% trên 9 file production đã đổi. Một ngưỡng statements FAIL: `SqlTabActionBar.tsx` 94.11% do dòng 72 có sẵn, không thuộc phần đã đổi.

Đã rà lại: 16/16 file production + locale. Tự tìm và đã sửa: prop `canceling` bắt buộc làm tsc lỗi ở test cũ; `loadMore` lỗi về muộn sau khi rời tab sẽ hiện toast.

Function/hook/store action đã sửa: `createDbRequest` (mới); `useSqlRunner` (`abandon`, `run`, `cancel`, `detach`, `loadMore`, `dropCursor`, `fetchAllRows`, `setFetchAllRows`), `messagesWhileWaiting`, `truncate`; `streamCursorRows`; `commitTableChanges`; `TableDataView` (`onClickCommit`, cleanup unmount); `CreateForeignKeyModal` (`onClickCreate`, `onCloseModal`); `SqlTabActionBar`, `SqlTabDetail`, `SqlMessageList`.

Test cũ cần cập nhật theo plan: không có (test cũ đều PASS).

`s3b-check verify --only fe --skip-tests --base origin/SP-22/release`:

| Kiểm tra | Kết quả |
|---|---|
| Test cũ không bị sửa (đối chiếu plan) | CẢNH BÁO (file test do tester và agent khác sửa) |
| i18n đủ 7 ngôn ngữ | PASS |
| File FE đổi có test | PASS |
| Không console.* trong production | PASS |
| tsc | PASS |
| oxlint | PASS |
| biome | FAIL (V1: `tsconfig.json`) |
| knip | PASS |

Cỡ giao diện: chưa xem tay; chỉ dùng `ActionIcon.loading` và `Text size="sm"`, không có giá trị px mới.
