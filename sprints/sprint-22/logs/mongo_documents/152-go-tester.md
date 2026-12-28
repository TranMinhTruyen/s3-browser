# go-tester — SP-22/mongo_documents — B2 b7 (R16), RG-B2-01, RG-B2-02 — vòng 1 — 2026-12-26
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/150-planner.md (P1)
- Tiếp tục từ: không có

## Cần xử lý
1. `go-backend` (trung bình), B2 b7: `TestExecuteUnknownRowsAffectedIsNull` đang đỏ (2 case) trên code hiện tại.
   - `internal/modules/db/submodule_query_mng_test.go:774`: `rowsAffected = ["0" "0"], want ["null" "null"]`
   - `internal/modules/db/submodule_query_mng_test.go:774`: `rowsAffected = ["5" "0"], want ["5" "null"]`
   - Nguyên nhân: `models/db/query_output.go:31` `RowsAffected int64`; đường decode (có câu lỗi, `cancelled`, `notRun`) marshal lại thành `0`.
   - Tiêu chí xong: hai package ở "Test Go" PASS; sau đó `s3b-check bindings` (plan B2 b7; go test không kiểm được `models.ts`).

## Kết quả
Chế độ: Sprint viết trước (task B2 b7). Chỉ sửa 1 file test, không đổi assert cũ, không đụng code production.

### Test viết trước
| Test (case) | Mã / bước | Code hiện tại | Sau b7 phải |
|---|---|---|---|
| `TestExecuteKeepsKnownRowsAffected` (huỷ + `notRun`: `5`, `0`; câu sau `sqlError`: `5`, `0`) | B2 b7 hồi quy | PASS | PASS |
| `TestExecuteUnknownRowsAffectedIsNull/count_lost_to_the_cancel...` (câu 1 và câu `notRun` đều `null`) | B2 b7 | FAIL | PASS |
| `TestExecuteUnknownRowsAffectedIsNull/failed_statement_has_no_count` (câu `sqlError` là `null`) | B2 b7, hợp đồng "Rust không gửi thì FE nhận null" | FAIL | PASS |

Case thứ hai ở mỗi test (đường `sqlError`) và assert câu `notRun` thêm ngoài dòng "B2 b7" của bảng Case mới, theo "Hợp đồng giữa các lớp" (`plan/sql_cancel.md`, Go ↔ Frontend).

### Kịch bản hồi quy của plan
| Mã RG | Tên test | Kết quả |
|---|---|---|
| RG-B2-01 | `TestRGB201CancelledCallStaysSilent` | PASS |
| RG-B2-02 | `TestRGB202TimedOutExecuteReportsDBE015` | PASS |

Đường chuyển nguyên `raw` khi không có câu lỗi: `TestExecuteWithoutCancelledStatementsIsUnchanged/raw_forwarded` PASS.

### Chạy lệnh (hẹp, `-tags portable`; pha viết trước nên không chạy `s3b-check verify`)
- `go test -count=1 ./internal/modules/db/ ./internal/handlers/`: FAIL đúng 2 case đỏ ở trên; `handlers` ok, mọi test khác của `db` pass.
- `go vet` hai package: sạch. `golangci-lint run` hai package: 0 issues.
- Kiểm chính bộ test: `go test -overlay` với bản tạm của `query_output.go` (chỉ đổi `int64` thành `*int64`, nằm ngoài repo, đã xoá): hai package PASS; `-count=30` cho nhóm `RowsAffected` pass. Đây không phải kết quả của b7.
- `-race`: không chạy được (không có cgo).

### Coverage package
| Package | Coverage |
|---|---|
| `S3Browser/internal/modules/db` | 51.9% |

### Test Go
| File | Package | Test |
|---|---|---|
| `internal/modules/db/submodule_query_mng_test.go` (sửa: thêm) | `internal/modules/db` | `TestExecuteKeepsKnownRowsAffected`, `TestExecuteUnknownRowsAffectedIsNull` (helper `affectedStatement`, `bodyRowsAffected`) |

`go-backend` chạy `go test -count=1 -tags portable ./internal/modules/db/ ./internal/handlers/`.
