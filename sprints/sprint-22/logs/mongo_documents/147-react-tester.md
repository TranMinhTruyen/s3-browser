# react-tester — mongo_documents — R16/F17,F18 — vòng 1 — 2026-12-26
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/145-go-backend.md
- Tiếp tục từ: không có

## Cần xử lý

- react-frontend: làm F17, F18 cho 55 test đỏ và suite `dbRequest.test.ts` pass, theo mục "Tên/prop và ràng buộc" bên dưới. Không sửa test.
- Báo cho planner (thấp): danh sách "Test cũ được phép sửa theo plan" thiếu nhiều assert bắt buộc phải đổi vì hợp đồng `signal` -> `requestId` (mục "Test cũ đã đổi ngoài danh sách").

## Kết quả

Chế độ: Sprint viết trước (F17, F18). Chạy hẹp 12 file (11 file test đã đổi hoặc tạo, cùng `useTableRows.test.tsx`): 432 pass, 55 fail; 9 file fail, 3 file pass (`useTableRows`, `SqlTabDetail.toolbar`, `SqlTabDetail.file`). `dbRequest.test.ts` (2 test) fail ở import nên không nằm trong 487. `tsc` (chạy trước hai sửa assert cuối trong `SqlTabDetail.test.tsx`, chỉ thêm `requestId`) chỉ báo lỗi ở file test do tên/prop chưa có (`dbRequest`, prop `canceling`, tham số thứ 5 của `streamCursorRows`, `DbRequest` thay `AbortSignal`). biome: đã format. Không chạy coverage, `s3b-check verify` (viết trước).

### Test viết trước

Đường dẫn gốc `frontend/src/test/`.

| File / tên test | Mã task / RG / PERF | Trên code hiện tại |
|---|---|---|
| `common/utils/dbRequest.test.ts` (2 test) | F17 b1 | FAIL mới (chưa có module) |
| `pages/sql/hooks/useSqlRunner.test.tsx` "cancel and re-run": Cancel gọi native 1 lần, `canceling` tới khi có kết quả; bỏ cursor; `cancelled` khi body null / rỗng; không gửi câu thứ hai; chỉ hiện message khi tab còn chờ; detach/unmount x `wrote` (1 toast / 0); detach khi đang huỷ | F17 b2-5, b9 | FAIL mới |
| cùng file, "loadMore": run mới / detach / unmount huỷ request fetch; trang về sau khi huỷ (chưa cuối / cuối / null) | F17 b6, b9 | FAIL mới |
| cùng file, Fetch All: bỏ tick thì gọi huỷ, giữ `loadingMore` tới khi stream kết thúc (2 case) | F17 b8 | FAIL mới |
| cùng file "RG-F17-02" | RG-F17-02 | PASS cũ |
| `pages/sql/utils/dbObjectSource.test.ts` "with a DbRequest": gửi `requestId`; trang sau huỷ vẫn tới `onPage`, đóng thì resolve false | F17 b7 | FAIL mới (case "đóng sớm không huỷ thì reject": PASS, chốt chặn) |
| cùng file "RG-F17-01" | RG-F17-01 | PASS cũ |
| `pages/sql/components/sqlResult/SqlMessageList.test.tsx` `cancelled`, `notRun`, không có `rowsAffected` (3 test) | F17 b11 | FAIL mới |
| `pages/sql/components/SqlTabActionBar.test.tsx` "Canceling..." | F17 b10 | FAIL mới |
| `pages/sql/components/SqlTabDetail.test.tsx` "F17 step 10" | F17 b10 | FAIL mới |
| `pages/sql/utils/tableCommit.test.ts` gửi `requestId`; bảng luật hiện message (6 case) | F18 b1 | FAIL mới (case không được hiện message đang PASS) |
| `pages/sql/components/tableStructure/TableDataView.test.tsx` "F18 step 2" và assert tham số commit | F18 b2 | FAIL mới |
| `pages/erd/modals/CreateForeignKeyModal.test.tsx` đóng khi đang chạy: gọi huỷ; DBS002 về muộn vẫn toast; lỗi về muộn thì im lặng | F18 b3 | FAIL mới (2), case im lặng PASS |
| cùng file "RG-F18-01" | RG-F18-01 | PASS cũ |

- Console: CÓ WARNING trên code hiện tại: "An update to SqlTabDetail inside a test was not wrapped in act(...)" ở 3 test "Ctrl+E ..." của `SqlTabDetail.test.tsx`, đều là test đang đỏ (`waitFor` hết giờ rồi state mới cập nhật). Phải hết khi code xong; còn thì react-tester xử lý.

### Kịch bản hồi quy của plan

| Mã RG | File test / tên test | Kết quả |
|---|---|---|
| RG-F17-01 | `dbObjectSource.test.ts` "RG-F17-01: without a request (Data tab)..."; `useTableRows.test.tsx` giữ nguyên | PASS |
| RG-F17-02 | `useSqlRunner.test.tsx` "RG-F17-02: loads one page, then fetches all the rest..." | PASS |
| RG-F18-01 | `CreateForeignKeyModal.test.tsx` "RG-F18-01: a failure while the dialog is open..." | PASS |

### Tên/prop và ràng buộc react-frontend phải cung cấp

- `frontend/src/common/utils/dbRequest.ts`: `createDbRequest()`, type `DbRequest { requestId; readonly cancelled; cancel() }`; `cancel` gọi `callIPC(CancelDbRequest, [{ requestId }], { showMessage: false })` đúng một lần.
- `useSqlRunner` trả thêm `canceling`. ExecuteSql: input có `requestId`, options `showMessage: false`, không `signal`, `resolveAction`/`rejectAction` chỉ gọi `showOutputMessages` khi tab còn chờ.
- `setFetchAllRows(false)` phải huỷ mọi request fetch đang chạy, kể cả một lần `loadMore` đơn (3 test b6 đi đường này).
- `streamCursorRows(tabId, cursorId, signal, onPage, request?)`; `useSqlRunner` truyền `request`.
- Toast sau khi rời tab: `toast.success(t('toast.savedAfterClose'))`, một tham số.
- `SqlTabActionBar` prop `canceling`; nút Cancel `loading`, tên truy cập = `tooltip.canceling`.
- `SqlMessageList`: dòng `cancelled`/`notRun` có `--ds-muted` trong thuộc tính `style` (ví dụ `c="var(--ds-muted)"`).
- `commitTableChanges(input, request: DbRequest)`; `TableDataView` cancel request khi unmount.
- `CreateForeignKeyModal`: đóng khi đang chạy thì `cancel()`, DBS002 về muộn vẫn toast.
- i18n `sqlTab` (7 ngôn ngữ): `tooltip.canceling` "Canceling...", `message.statementCancelled` "Canceled", `message.statementNotRun` "Not run", `toast.savedAfterClose` "The SQL was already saved on the server before it could be canceled."

### File test sửa / tạo mới

- Mới: `common/utils/dbRequest.test.ts`.
- Sửa: `useSqlRunner.test.tsx`, `dbObjectSource.test.ts`, `SqlMessageList.test.tsx`, `SqlTabActionBar.test.tsx`, `SqlTabDetail.test.tsx`, `SqlTabDetail.toolbar.test.tsx`, `SqlTabDetail.file.test.tsx` (hai file sau chỉ thêm `CancelDbRequest` vào mock binding), `tableCommit.test.ts`, `TableDataView.test.tsx`, `CreateForeignKeyModal.test.tsx`.

### Test cũ đã đổi ngoài danh sách của plan (hành vi plan cố ý đổi)

- `useSqlRunner.test.tsx`: assert tham số ExecuteSql/FetchRows thêm `requestId`, bỏ `signal`; `streamCursorRows` thêm tham số thứ 5. Thay các test "Cancel aborts the call", "a new run cancels the old one" (trái F17 b4: `run` trả về ngay khi đang chạy), test abort khi rời tab / detach, hai test `loadMore` dùng `signal`, và "stops the stream when the switch is turned off" (trái F17 b8).
- `SqlTabDetail.test.tsx`: helper `executed`, hai assert ExecuteSql trên SQLite, assert FetchRows "same profile is picked again" thêm `requestId`; test "shows Cancel while running and aborts the call" thay bằng test F17 b10.
- `TableDataView.test.tsx`: assert tham số commit và test unmount huỷ commit (`AbortSignal` -> `DbRequest`).
- `SqlResultPanel.test.tsx:109` (có trong danh sách): không cần đổi.

### Không test được / chưa phủ

- F17 b8 khoá checkbox Fetch All: chỉ test ở hook (`fetchAll: false`, `loadingMore: true`), không thêm test panel.
- Yêu cầu hiệu năng "`canceling` đổi hai lần mỗi lần huỷ": không có test đếm render.
