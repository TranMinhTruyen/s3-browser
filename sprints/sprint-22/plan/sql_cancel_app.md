# Plan SP-22/mongo_documents, R16 "Huỷ SQL": phần Go và Frontend

- Đọc trước ở `plan/sql_cancel.md`: bảng Q45–Q57, §Thứ tự chạy, §Quyết định kỹ thuật, §Hợp đồng giữa các lớp (model, bảng tình huống, message code, key i18n). File này không chép lại.
- Bảng tác động: các dòng Go, FE ở §Hiện trạng và bảng tác động của file đó.

## Task backend (go-backend)
### B2: Huỷ theo `requestId`, kết quả từng câu (R16)
- File: `internal/modules/db/cancel_registry.go` (mới), `submodule_query_mng.go`, `submodule_conn_mng.go`, `module.go`, `internal/handlers/db_handler.go`, `models/db/{query_input,query_output,commit_input}.go`, `models/alias.go`, locale `ipcMessage` 7 ngôn ngữ.
- Bước thực hiện:
  1. `cancel_registry.go`: `cancelRegistry` (mutex, map id → `context.CancelFunc`, map id đã huỷ sớm). `begin(ctx, id) (context.Context, func())`: id rỗng → trả `ctx` và hàm rỗng; id đã huỷ sớm → ctx huỷ sẵn; hàm trả về gỡ id. `cancel(id)`: id rỗng → bỏ qua; đang chạy → gọi cancel; chưa thấy → nhớ id và xoá sau 1 phút (`time.AfterFunc`), vì lệnh huỷ đôi khi tới trước lệnh chạy.
  2. `module.go`: `NewModule` tạo một registry, truyền cho `queryMng` và `connMng`; method `CancelDbRequest`. Handler theo hợp đồng. Thêm hằng DBW003, DBW004.
  3. `execute`, `commitChanges`, `fetchRows`, `createForeignKey`: gọi `begin` ngay trước `withCallContext`.
  4. `streamFetchAll`: `begin(c.Context(), input.RequestId)` một lần cho cả stream; vòng lặp kiểm ctx này và truyền nó vào `fetchRows` (không truyền `RequestId`). Trang đọc xong sau khi huỷ vẫn được gửi rồi mới dừng, outcome `cancelled`.
  5. `execute`: sau khi decode, áp bảng tình huống; vòng đổi mã bỏ qua `cancelled`, `notRun`. Dòng cuối của bảng gọi `failCall` với `&nativeError{Code: codeCancelled}`.
  6. `commitChanges`: `failure.kind == "cancelled"` → message gồm DBW001 `{applied}`; ctx hết giờ thêm DBE015 đứng trước; ctx còn sống thêm DBE004 đứng trước. Trả `ThrowError` với các message đó, giữ `Body.Applied`.
  7. `models/db/query_output.go`: `RowsAffected` đổi `int64` thành `*int64`, giữ tag `json:"rowsAffected"` (như `CursorId`), comment ghi nil là không rõ số dòng. Không cần sửa chỗ khác trong Go. Rồi `s3b-check bindings`: `models.ts` phải có `"rowsAffected": number | null`, mặc định `null`.
- Hành vi cũ phải giữ: `RequestId` rỗng thì mọi hàm chạy như trước; đường chuyển nguyên `raw` khi không có câu lỗi.
- Không được làm: log câu SQL, dữ liệu; đổi `callNativeRaw`, `failCall`.
- Phụ thuộc: N7.
- Cần sinh lại bindings: có | sqlc: không
- Tiêu chí xong: test B2, `RG-B2-*` pass; `CancelDbRequest` có trong binding.

## Task frontend (react-frontend)
### F17: Tab SQL chờ kết quả sau khi huỷ (R16)
- File: `common/utils/dbRequest.ts` (mới), `common/utils/ipcUtils.ts` (b13), `pages/sql/hooks/useSqlRunner.ts`, `pages/sql/utils/dbObjectSource.ts`, `pages/sql/components/{SqlTabActionBar,SqlTabDetail}.tsx`, `pages/sql/components/sqlResult/{SqlMessageList,SqlResultPanel}.tsx`, `sqlTab.json` 7 ngôn ngữ.
- Bước thực hiện:
  1. `dbRequest.ts`: `createDbRequest(): { requestId: string; readonly cancelled: boolean; cancel: () => void }`. `requestId` = `crypto.randomUUID()`; `cancel` lần đầu gọi `callIPC(CancelDbRequest, [{ requestId }], { showMessage: false })`, lần sau không làm gì.
  2. `useSqlRunner`: `runRef`, `fetchRef` giữ `DbRequest` thay `AbortController`. `run` gửi `requestId`, không truyền `signal`, `showMessage: false`; `resolveAction` và `rejectAction` gọi `showOutputMessages` chỉ khi `runRef.current === request`.
  3. Kết quả về mà `runRef.current !== request` (đã đóng tab hoặc `detach`): `output?.wrote` → `toast.success(t('toast.savedAfterClose'))`; ngược lại im lặng. Không `setState`.
  4. State `canceling: boolean`: `cancel()` gọi `request.cancel()` và bật; tắt khi có kết quả, `detach`. `running` giữ `true` suốt lúc chờ. `run` return ngay khi `runRef.current` đang có request (chặn cả phím tắt).
  5. Có kết quả sau khi huỷ: câu cuối còn `cursorId` → `cursorId: null`, `truncated: true`, `cursorRef = null`. `cancelled` = đã huỷ và `statements.length === 0`.
  6. `loadMore`: gửi `requestId`. Trang về sau khi huỷ mà `fetchRef.current === request` → nối dòng, chưa `done` thì `cursorId: null`, `truncated: true`; không có trang → giữ dòng cũ, đánh dấu cũng vậy.
  7. `streamCursorRows` thêm tham số cuối tuỳ chọn `request?: DbRequest`. Có `request`: gửi `requestId`; mỗi trang nhận sau khi huỷ vẫn gọi `onPage`; stream đóng sau khi huỷ → `resolve(false)`. Không có: như cũ (tab Data).
  8. `setFetchAllRows(false)` khi đang tải: gọi `cancel()`, giữ `loadingMore = true` và khoá ô Fetch All (`fetchAllDisabled`) tới khi stream kết thúc; rồi đánh dấu như bước 6. Bỏ kiểm `aborted` ở `onPage` của `fetchAllRows`.
  9. `run` mới khi đang tải thêm: `cancel()` request tải, bỏ kết quả của nó (native xếp hàng). Unmount, `detach`: `cancel()` cả hai rồi đặt ref `null`.
  10. `SqlTabActionBar`: prop `canceling`; nút Huỷ `loading={canceling}`, tooltip `canceling ? t('tooltip.canceling') : t('tooltip.cancel')`. Run khoá sẵn bởi `running`. `SqlTabDetail` truyền xuống.
  11. `SqlMessageList`: `error.code` `cancelled`, `notRun` → một dòng `--ds-muted` với key mới, không kèm mã, message. `rowsAffected` vắng → chỉ hiện thời gian (kiểm theo b12). Dòng "Execution canceled." chỉ khi `cancelled` (không có câu nào).
  12. `SqlMessageList`: đổi điều kiện `statement.rowsAffected !== undefined` thành `!== null` (theo binding mới ở B2 b7).
  13. `common/utils/ipcUtils.ts`: `Optionals` thêm `ignoreError?: () => boolean` (trả `true` khi không còn ai chờ kết quả); `catch` của `callIPC`: `err instanceof CancelError || ignoreError?.()` → `return null`, không toast, không `rejectAction`. `useSqlRunner`: `messagesWhileWaiting` trả thêm `ignoreError: () => ref.current !== request` (dùng cho `run`, `loadMore`). Đã bấm Huỷ mà còn ở tab: lỗi ném ra vẫn hiện toast CME001.
- Dùng lại: `showOutputMessages`, `ActionIcon.loading`, `result.firstRowsOnly`.
- Hiệu năng: không thêm render theo dòng; `canceling` đổi hai lần mỗi lần huỷ.
- Hành vi cũ phải giữ: tab Data (`useTableRows`) huỷ ngay.
- Không được làm: sửa `callIPC` ngoài b13; thêm nút mới.
- Phụ thuộc: B2 (b12 cần binding của B2 b7).
- Tiêu chí xong: test F17, `RG-F17-*` pass.

### F18: Commit ở tab Data, tạo khoá ngoại ở ERD (R16)
- File: `pages/sql/utils/tableCommit.ts`, `pages/sql/components/tableStructure/TableDataView.tsx`, `pages/erd/modals/CreateForeignKeyModal.tsx`.
- Bước thực hiện:
  1. `commitTableChanges(input, request: DbRequest)`: gửi `requestId`, không `signal`, `showMessage: false`. Output về: chưa huỷ → `showOutputMessages`; đã huỷ → chỉ hiện khi `result` là `true` (DBS001) hoặc `messages` có `DBW001`.
  2. `TableDataView`: ref giữ `DbRequest`; unmount gọi `cancel()`; sau khi `await`, `request.cancelled` → return, không `setState`.
  3. `CreateForeignKeyModal.onClickCreate`: dùng `DbRequest`; `resolveAction` luôn `showOutputMessages` (DBS002 cả khi hộp đã đóng); `rejectAction` chỉ `setError` khi chưa huỷ. `onCloseModal` đang chạy: `cancel()`, `resolve({ status: 'aborted' })`, `hide()` ngay. Xem trước (`dryRun`) giữ `signal`.
  4. `commitTableChanges` và `CreateForeignKeyModal.onClickCreate`: truyền `ignoreError: () => request.cancelled` cho `callIPC` (cả hai chỉ huỷ khi đóng tab, đóng hộp).
- Không được làm: tự nạp lại sơ đồ ERD sau khi hộp đã đóng.
- Phụ thuộc: F17.
- Tiêu chí xong: test F18, `RG-F18-01` pass.

## Test
### Case mới
| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|
| B2 b1 | go-tester | `cancel_registry_test.go` | huỷ khi đang chạy; huỷ trước `begin`; id rỗng; gỡ sau khi xong; `-race` |
| B2 b2–5 | go-tester | `submodule_query_mng_test.go` (caller giả) | từng dòng của bảng tình huống; mã khác vẫn thành DBE; stream huỷ → gửi trang cuối rồi đóng |
| B2 b3, 6 | go-tester | `commitChanges`, `createForeignKey` | huỷ mà native `ok` → DBS001, DBS002; `cancelled` + applied 2 → DBW001; hết giờ → DBE015, DBW001 |
| F17 b1 | react-tester | `dbRequest.ts` | hai lần `cancel` → một lời gọi; id khác nhau |
| F17 b2–6, 9 | react-tester | `useSqlRunner` | huỷ → `running`, `canceling` tới khi có kết quả; kết quả từng câu; Q54; body null → `cancelled`; `run` khi đang huỷ → không gọi; unmount, `detach` + `wrote` → một toast, không `wrote` → không toast |
| F17 b7, 8 | react-tester | `streamCursorRows`, `useSqlRunner` | bỏ tick → chờ trang cuối, nối dòng, `truncated`; không `request` → đóng ngay |
| F17 b10, 11 | react-tester | `SqlTabActionBar`, `SqlMessageList` | nút khoá, tooltip "Canceling..."; dòng "Canceled", "Not run" màu nhạt; `rowsAffected` vắng |
| F18 | react-tester | `commitTableChanges`, `TableDataView`, `CreateForeignKeyModal` | đóng khi đang ghi: thành công → toast; DBW001 → toast; thất bại, null → im lặng |
| B2 b7 | go-tester | `execute` (caller giả), so trên JSON của `output.Body` (`json.Marshal`) để compile được trước khi đổi kiểu | đỏ: câu 1 `affected` không có `rowsAffected`, không lỗi, câu 2 `notRun`, ctx huỷ → câu 1 có `"rowsAffected":null`. Hồi quy: câu 1 có `"rowsAffected":5` → 5; có `0` → 0 |
| F17 b12 | react-tester | `SqlMessageList.test.tsx` | đỏ: `rowsAffected: null` → chỉ có thời gian (đổi `undefined` thành `null` ở hai test "F17 step 11"). Hồi quy: `0` → vẫn hiện 0 dòng |
| F17 b13 | react-tester | `ipcUtils.test.ts`, `useSqlRunner.test.tsx` | đỏ: binding ném lỗi, `ignoreError` trả `true` → `null`, không toast, không `rejectAction`; `run`, `loadMore` truyền `ignoreError`: `false` khi đang chờ và sau `cancel()`, `true` sau unmount, `detach`. Hồi quy: `ignoreError` vắng hoặc trả `false` → toast CME001, `rejectAction(undefined)` |
| F17 b8, b9 | react-tester | `useSqlRunner` (`fetchAllRows`), dòng chưa có test ở log 149 | xanh sẵn: stream ném lỗi sau unmount → không toast; ném lỗi sau khi bỏ tick → không toast, `truncated`, `cursorId: null` |
| F18 b4 | react-tester | `tableCommit.test.ts`, `CreateForeignKeyModal.test.tsx` | đỏ: lời gọi ném lỗi sau khi đóng hộp → không toast; `ignoreError` của commit là `false`, sau `cancel()` là `true`. Hồi quy: ném lỗi khi hộp còn mở → một toast (test sẵn có) |

### Test hồi quy
| Mã | Tester | Đối tượng (qua nơi gọi) | Chuẩn bị | Thao tác (hành vi cũ) | Mong đợi cũ |
|---|---|---|---|---|---|
| RG-B2-01 | go-tester | `execute`, `fetchRows` | `RequestId` rỗng | huỷ ctx của lời gọi | `Result=false`, không message |
| RG-B2-02 | go-tester | `execute` một câu | ctx hết giờ | native trả `cancelled` | DBE015 |
| RG-F17-01 | react-tester | `useTableRows` | đang Fetch All | bỏ tick | stream đóng ngay |
| RG-F17-02 | react-tester | `useSqlRunner` | cursor mở | tải thêm, Fetch All tới hết | đủ dòng, `done` |
| RG-F18-01 | react-tester | `CreateForeignKeyModal` | hộp mở | tạo lỗi khi chưa đóng | lỗi hiện trong hộp |

- Test cũ phải pass nguyên trạng: `useTableRows.test.tsx`, ba file `*_test.go` sẵn có của module `db`.
- Test cũ được phép sửa theo plan (`signal` → `requestId`, trạng thái theo F17, F18): `useSqlRunner.test.tsx:75,142,203,284,689-718`, `SqlMessageList.test.tsx:34-86`, `SqlResultPanel.test.tsx:109`, `SqlTabDetail.test.tsx:737`, `tableCommit.test.ts:93`, `TableDataView.test.tsx:709`, test nút Huỷ ở `SqlTabActionBar*.test.tsx`. Thêm:
  - `useSqlRunner.test.tsx`: assert tham số ExecuteSql, FetchRows, `streamCursorRows` (F17 b2, b6, b7); thay test "Cancel aborts the call" (b2, b4), "a new run cancels the old one" (b4), abort khi rời tab, `detach` (b9), hai test `loadMore` dùng `signal` (b6, b9), "stops the stream when the switch is turned off" (b8).
  - `SqlTabDetail.test.tsx`: helper `executed`, hai assert ExecuteSql trên SQLite, assert FetchRows "same profile is picked again" thêm `requestId` (b2, b6); thay test "shows Cancel while running and aborts the call" (b4, b10).
  - `TableDataView.test.tsx`: assert tham số commit, test unmount huỷ commit (F18 b1, b2).
  - `SqlTabDetail.toolbar.test.tsx`, `SqlTabDetail.file.test.tsx`: chỉ thêm `CancelDbRequest` vào mock binding (F17 b1).

## Checklist verifier
- [ ] coverage include: các file FE ở F17, F18.

## Verify Playwright
| Case | Yêu cầu | Thao tác chính → kết quả phải thấy | Cách chạy | Docker profile |
|---|---|---|---|---|
| VF-MGD-19 | Q47, Q49, Q50 | PostgreSQL: chạy `INSERT; SELECT 1; SELECT pg_sleep(20); DELETE; SELECT 2`, bấm Huỷ → nút Huỷ khoá, quay; Run khoá; rồi Messages có 5 dòng: 2 kết quả, "Canceled", "Not run", "Not run"; dòng INSERT có trong bảng, DELETE không chạy | auto-ui | `db` |
| VF-MGD-20 | Q52, Q55 | SQL Server: `WAITFOR DELAY '00:00:20'`, Huỷ → "Canceling..." khoảng 5 s rồi "Canceled"; chạy `SELECT 1` ngay sau → có kết quả. Chạy `WAITFOR DELAY '00:00:03'; INSERT ...` vào bảng thường, Huỷ ngay → dòng có trong bảng, Messages chỉ hiện thời gian, không có "0 row(s) affected" | auto-ui | `db`, `mssql` |
| VF-MGD-21 | Q51 | PostgreSQL: SELECT 200.000 dòng, bật Fetch All rồi bỏ tick → ô khoá tới khi dừng; hiện dòng báo kết quả bị cắt; cuộn cuối không tải thêm | auto-ui | `db` |
| VF-MGD-22 | Q53 | Đóng tab SQL khi `INSERT` đang chờ khoá, nhả khoá trong 2 s → hoặc toast đã lưu và có dòng trong bảng, hoặc không toast và không có dòng; đóng tab khi `SELECT pg_sleep(20)` → không toast | auto-ui | `db` |
| VF-MGD-23 | Q46 | Tab Data bảng lớn: Fetch All rồi bỏ tick → dừng ngay (≤ 1 s) | auto-ui | `db` |

## Checklist review
- [ ] bất biến: mọi `begin` có hàm gỡ được `defer`; không rò id trong registry.
- [ ] `callIPC` chỉ thêm `ignoreError`; nơi gọi không truyền thì như cũ.
- [ ] không được đổi: `callNativeRaw`, `failCall`, `useTableRows.ts`, `sqlTabStore.ts`.

## Tiêu chí xong
- [ ] VF-MGD-19 tới 23 đạt.
