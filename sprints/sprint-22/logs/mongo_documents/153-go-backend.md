# go-backend — SP-22/mongo_documents — R16/B2 b7 — vòng 1 — 2026-12-26
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/152-go-tester.md (mục 1)
- Tiếp tục từ: không có

## Cần xử lý
1. `react-frontend` (F17 b12): binding `StatementResult.rowsAffected` nay là `number | null` (mặc định `null`). `SqlMessageList` phải đổi điều kiện `!== undefined` thành `!== null` theo plan `sql_cancel_app.md`; tsc hiện PASS nên trình biên dịch không tự chỉ ra chỗ này.

## Thiết kế
- B2 b7: `StatementResult.RowsAffected` (sửa) `int64` thành `*int64`, giữ tag `json:"rowsAffected"` — vào: phản hồi Rust; ra: số dòng, hoặc `null` khi Rust không gửi; lỗi: không có (theo plan)
  Vì sao: cùng cách với `CursorId *uint64`; không nơi nào trong Go đọc field này ngoài test. Ước lượng: 2 dòng, 0 hàm mới

## Kết quả
- Task: B2 b7 đã làm (mã 1 của log 152: đã sửa). Không có "Báo cho planner".
- File sửa: `models/db/query_output.go` (kiểu field và comment).
- Test viết trước → pass: `go test -count=1 -tags portable ./internal/modules/db/ ./internal/handlers/` exit 0; `-v`: 49/49 test cấp trên, 220/220 dòng `--- PASS` tính cả subtest, 0 FAIL, 0 SKIP; gồm `TestExecuteUnknownRowsAffectedIsNull` (trước đỏ), `TestExecuteKeepsKnownRowsAffected`, RG-B2-01, RG-B2-02. Không sửa `*_test.go`: CÓ.
- Đã rà lại: diff của file đã sửa ở lần này (1/1); lỗi tự tìm thấy: không có. Các file Go khác của B2 không đổi ở lần này.
- `go build ./models/... ./internal/...`: sạch. `go tool sqlc generate`: không chạy (không đổi SQL).
- `models.ts` (đã kiểm): `"rowsAffected": number | null`, mặc định `null`.

### Function đã sửa (cho go-tester)
| Hàm / model | File | Hành vi mới |
|---|---|---|
| `StatementResult.RowsAffected` | `models/db/query_output.go` | `*int64`; đường decode (có câu lỗi, `cancelled`, `notRun`) marshal `null` khi Rust không gửi, giữ `0` và số khác |

### API cho frontend
- `StatementResult.rowsAffected: number | null`; `null` là không rõ số dòng hoặc câu không có số dòng trong JSON đã decode. Không đổi binding, input, message code, event nào khác.
- Đường chuyển nguyên JSON của Rust (không có câu lỗi) không đổi: field vắng thì FE nhận `null` từ constructor của binding.

## Wails bindings
- Lệnh sinh: `go tool wails3 generate bindings -f "-tags=wailsgen" -clean=true -ts`: THÀNH CÔNG
- tsc --noEmit: PASS
- Bindings cũ: KHÔNG

### Binding thay đổi
| File | Loại (mới/xoá/sửa) | Hàm / model thay đổi |
|---|---|---|
| S3Browser/models/db/models.ts | sửa | đổi: StatementResult |

## s3b-check verify (`--only go --skip-tests --base origin/SP-22/release`)
| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| FFI an toàn | BỎ QUA | không đổi Rust |
| File Go đổi có test | CẢNH BÁO | `module.go`, `submodule_native_mng.go` không có `_test.go` cùng tên (test ở file khác cùng package) |
| alias.go | PASS | |
| Message code đủ 7 ngôn ngữ | PASS | mã mới: DBW003, DBW004 |
| Test cũ không bị sửa | CẢNH BÁO | phần đuôi danh sách là file trong `rust/tests/`; B2 b7 không sửa file test nào |
| i18n đủ 7 ngôn ngữ | PASS | |
| Frontend | BỎ QUA | |
| go vet | PASS | |
| go build | PASS | |
| golangci-lint | PASS | |

Kết luận tool: ĐẠT. L1–L3 của log 145 (lint ở file test) không còn.
