# go-tester — mongo_documents — R16/B2 — vòng 1 — 2026-12-26
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/145-go-backend.md
- Tiếp tục từ: không có

## Cần xử lý
không có

## Kết quả
Chế độ: Sprint bổ sung (task B2). Chỉ sửa 2 file `*_test.go`, không đụng code production, không đổi assert nào.

### Lỗi golangci-lint của 145
| Mã | File | Sửa |
|---|---|---|
| L1 (golines) | `internal/modules/db/submodule_query_mng_test.go` | Tách `log := h.logs.String()` ra khỏi câu `if` |
| L2 (SA1029) | `internal/modules/db/cancel_registry_test.go` | Key context đổi sang kiểu riêng `parentKey struct{}` |
| L3 (unused) | `internal/modules/db/submodule_query_mng_test.go` | Xoá method `(*queryFake).isCancelled` |

"Dòng chưa có test" trong 145: không có, không bổ sung test.

### `s3b-check verify --only go --base origin/SP-22/release` (gồm test)
Exit 0, kết luận tool: ĐẠT.

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| FFI an toàn | BỎ QUA | không đổi Rust |
| File Go đổi có test | CẢNH BÁO | `module.go`, `submodule_native_mng.go` không có `_test.go` cùng tên; 145 xác nhận dòng đã đổi được test ở file khác cùng package |
| alias.go | PASS | |
| Message code đủ 7 ngôn ngữ | PASS | mã mới: DBW003, DBW004 |
| Test cũ không bị sửa | CẢNH BÁO | mọi file được liệt kê thuộc `frontend/` và `rust/`, không có file test Go |
| i18n đủ 7 ngôn ngữ | PASS | |
| Frontend | BỎ QUA | |
| go vet | PASS | |
| go build | PASS | |
| go test | PASS | 5 package đạt, 0 FAIL |
| golangci-lint | PASS | |

### Coverage package (`go test -count=1 -tags portable -cover`, không `-race` vì không có cgo)
| Package | Coverage |
|---|---|
| `S3Browser/internal/modules/db` | 51.9% |
| `S3Browser/internal/handlers` | 5.1% |

### Test Go
| File | Package | Test |
|---|---|---|
| `internal/handlers/db_handler_test.go` | `internal/handlers` | `TestDbHandlerCancelDbRequest` |
| `internal/modules/db/cancel_registry_test.go` | `internal/modules/db` | `TestCancelRegistry{EmptyId, CancelWhileRunning, CancelBeforeBegin, ReleaseRemovesTheId, EarlyCancelExpires, ConcurrentUse}` |
| `internal/modules/db/submodule_query_mng_test.go` | `internal/modules/db` | `TestRGB201CancelledCallStaysSilent`, `TestRGB202TimedOutExecuteReportsDBE015`, `TestExecuteWithoutCancelledStatementsIsUnchanged`, `TestStreamFetchAllSendsEveryPage`, `TestCommitChangesMessagesAreUnchanged`, `TestCreateForeignKeyMessagesAreUnchanged`, `TestFetchRowsIsUnchanged`, `TestExecuteStoppedScript`, `TestCancelDbRequest{StopsRunningExecute, OfAnotherId, DoesNotWaitForTheStop, WhileTheTabConnectionOpens, BeforeTheCall}`, `TestRequestIdIsReleasedAfterTheCall`, `TestCancelledFetchRowsKeepsTheArrivedPage`, `TestCommitChangesStopped`, `TestCreateForeignKeyStopped`, `TestStreamFetchAllCancelDbRequest`, `TestStreamFetchAllRequestId` |
