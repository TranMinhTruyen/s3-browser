# go-tester — SP-22/mongo_documents — B2 (R16), RG-B2-01, RG-B2-02 — vòng 1 — 2026-12-26
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
1. `go-backend` (trung bình): làm B2 cho 3 file test dưới đây pass. Trạng thái đỏ hiện tại là 2 package `internal/modules/db`, `internal/handlers` không biên dịch. Liệt kê bằng `-gcflags=-e` thì chỉ thiếu các tên plan đã chốt:
   - `undefined: cancelRegistry`, `undefined: DBW003`, `undefined: DBW004`, `undefined: models.CancelDbRequestInput`
   - `*Module`, `*DbHandler` chưa có `CancelDbRequest`
   - `models.ExecuteSqlInput`, `FetchRowsInput`, `CommitTableChangesInput`, `CreateForeignKeyInput` chưa có `RequestId`; `ExecuteSqlOutput` chưa có `Wrote`
2. `verifier` (thấp): plan yêu cầu `-race` cho registry nhưng máy không có cgo/gcc (`go: -race requires cgo`), nên chưa chạy `-race`. `TestCancelRegistryConcurrentUse` chỉ được chạy không `-race`.

## Kết quả

### Chữ ký go-backend cần cung cấp
- `internal/modules/db/cancel_registry.go`: kiểu `cancelRegistry`, **zero value dùng được** (test tạo `&cancelRegistry{}`, map khởi tạo khi cần; plan không chốt hàm tạo).
  - `func (r *cancelRegistry) begin(ctx context.Context, id string) (context.Context, func())`: id rỗng trả đúng `ctx` đầu vào và hàm rỗng gọi được.
  - `func (r *cancelRegistry) cancel(id string)`: id chưa thấy được nhớ 1 phút bằng `time.AfterFunc` (test dùng `testing/synctest`: 59 s còn, 61 s hết; không chạy goroutine dọn thường trực).
- `func (m *Module) CancelDbRequest(input models.CancelDbRequestInput) models.Output[bool]`
- `func (h *DbHandler) CancelDbRequest(input models.CancelDbRequestInput) models.Output[bool]`
- `models.CancelDbRequestInput{RequestId}` (alias trong `models/alias.go`); `RequestId` trên 4 input; `ExecuteSqlOutput.Wrote bool` `json:"wrote"` (không `omitempty`).
- Hằng `DBW003`, `DBW004` trong package `db`.
- Giữ nguyên: chữ ký `NewModule(app, logger, db, km)`; các field test đang seed (`nativeMng.load`, `connMng.mains`, `connMng.tabs`, `mainConn`, `tabConn`, `openParams`).
- `submodule_query_mng_test.go` đã có `TestMain` cho package `db` (app Wails dùng transport giả để chạy stream trong tiến trình); không thêm `TestMain` khác.

### Test viết trước
| Test | Mã / bước | Code hiện tại | Sau B2 phải |
|---|---|---|---|
| `TestRGB201CancelledCallStaysSilent` | RG-B2-01 | PASS | PASS |
| `TestRGB202TimedOutExecuteReportsDBE015` | RG-B2-02 | PASS | PASS |
| `TestExecuteWithoutCancelledStatementsIsUnchanged` | B2 hành vi cũ | PASS | PASS |
| `TestStreamFetchAllSendsEveryPage` | B2 hành vi cũ | PASS | PASS |
| `TestCommitChangesMessagesAreUnchanged` | B2 hành vi cũ | PASS | PASS |
| `TestCreateForeignKeyMessagesAreUnchanged` | B2 hành vi cũ | PASS | PASS |
| `TestFetchRowsIsUnchanged` | B2 hành vi cũ | PASS | PASS |
| `TestCancelRegistry*` (6 test) | B2 b1 | FAIL (biên dịch) | PASS |
| `TestExecuteStoppedScript` | B2 b5, bảng tình huống | FAIL (biên dịch) | PASS |
| `TestCancelDbRequestStopsRunningExecute`, `...OfAnotherId`, `...DoesNotWaitForTheStop`, `...WhileTheTabConnectionOpens` | B2 b2, b3 | FAIL (biên dịch) | PASS |
| `TestCancelDbRequestBeforeTheCall`, `TestRequestIdIsReleasedAfterTheCall` (4 lời gọi) | B2 b3 | FAIL (biên dịch) | PASS |
| `TestCancelledFetchRowsKeepsTheArrivedPage` | B2 b3 | FAIL (biên dịch) | PASS |
| `TestStreamFetchAllCancelDbRequest`, `TestStreamFetchAllRequestId` | B2 b4 | FAIL (biên dịch) | PASS |
| `TestCommitChangesStopped` | B2 b6 | FAIL (biên dịch) | PASS |
| `TestCreateForeignKeyStopped` | B2 b3 | FAIL (biên dịch) | PASS |
| `TestDbHandlerCancelDbRequest` | B2 b2 | FAIL (biên dịch) | PASS |

- Bằng chứng PASS trên code hiện tại: `go test -count=1 -v -tags portable ./internal/modules/db/` chạy trước khi thêm test mới, exit 0, 136 dòng `--- PASS` (gồm test sẵn có của package).
- Kiểm chính bộ test: chạy với một bản tham chiếu tạm qua `go test -overlay`, nằm ngoài repo, không sửa file production nào: hai package PASS, `go vet` sạch, `-count=30` cho nhóm huỷ/stream không flaky. Việc này chỉ chứng minh test biên dịch được và thoả được, không phải kết quả của B2.

### Kịch bản hồi quy
| Mã RG | Tên test | Kết quả |
|---|---|---|
| RG-B2-01 | `TestRGB201CancelledCallStaysSilent` | PASS (code hiện tại) |
| RG-B2-02 | `TestRGB202TimedOutExecuteReportsDBE015` | PASS (code hiện tại) |

### Chỗ plan để ngỏ, test không ép
- Stream bị huỷ mà không có trang: kiểm trang `result=false` không message rồi đóng; không kiểm `outcome`.
- Stream bị huỷ trước khi mở: chấp nhận 0 trang hoặc trang `result=false` im lặng; bắt buộc không gọi `fetch`.
- `Body` của `CancelDbRequest`: không kiểm.

### Test Go
Cả 3 file là file mới; 3 file `*_test.go` sẵn có của module `db` không đổi.
- `internal/modules/db/cancel_registry_test.go` (package `db`): `TestCancelRegistryEmptyId`, `TestCancelRegistryCancelWhileRunning`, `TestCancelRegistryCancelBeforeBegin`, `TestCancelRegistryReleaseRemovesTheId`, `TestCancelRegistryEarlyCancelExpires`, `TestCancelRegistryConcurrentUse`.
- `internal/modules/db/submodule_query_mng_test.go` (package `db`): 19 test trong bảng trên (7 test hành vi cũ, 12 test mới).
- `internal/handlers/db_handler_test.go` (package `handlers`): `TestDbHandlerCancelDbRequest`.
- Lệnh: `go test -count=1 -tags portable ./internal/modules/db/ ./internal/handlers/` và `go vet -tags portable` cho hai package.
- Coverage: chưa đo (giai đoạn viết trước).
