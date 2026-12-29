# go-tester — SP-23/db_objects — B1, RG-B1-01 — vòng 1 — 2026-12-28
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
- Cần hỏi người dùng — Q-B1-01 (orchestrator): Tab `objects` bị đóng (`CloseDbTab`) trong lúc `countRows` đang chạy thì `CountTableRows` trả gì? B1 bước 4 ghi "tab đã đóng → `Result=false`, không message", còn làm theo mẫu `openTableRows`/`failCall` thì native trả `cancelled` khi ctx còn sống nên ra DBE004. Chưa viết test cho ca này (ca đóng tab khi đang mở kết nối thì đã có test, im lặng).
  - (Recommended) Im lặng như plan ghi: `go-backend` nhận biết tab đã đóng, thêm 1 test.
  - Giữ DBE004 như `openTableRows`: chỉ làm rõ câu trong plan.

## Kết quả
### Test viết trước
| File / test | Mã | Code hiện tại | Sau khi viết |
|---|---|---|---|
| `submodule_conn_mng_test.go`: `TestRGB101GetTableInfoIsUnchanged`, `TestRGB101GetSchemaMetadataIsUnchanged`, `TestRGB101TableErrorsAreUnchanged` | RG-B1-01 | PASS | PASS phải giữ |
| `db_handler_test.go`: `TestRGB101DbHandlerTableCallsNotConnected` | RG-B1-01 | PASS | PASS phải giữ |
| `table_stats_json_test.go`: `TestTableStatsOutputMarshalJSON` | B1 bước 1 | FAIL (biên dịch) | PASS |
| `submodule_conn_mng_test.go`: `TestListTableStatsSqlite`, `TestListTableStatsForwardsNativeJson`, `TestListTableStatsParams`, `TestListTableStatsErrors`, `TestListTableStatsInterrupted` | B1 bước 1–2, PERF (1 request/lần gọi) | FAIL (biên dịch) | PASS |
| `submodule_query_mng_test.go`: `TestCountTableRows`, `TestCountTableRowsErrors`, `TestCountTableRowsInterrupted` | B1 bước 3–4, PERF (1 `open`, dùng lại kết nối tab) | FAIL (biên dịch) | PASS |
| `db_handler_test.go`: `TestDbHandlerTableStatsNotConnected` | B1 bước 5 | FAIL (biên dịch) | PASS |

- RG chạy trước khi thêm test mới: `go test -count=1 -run RGB101 ./internal/modules/db/ ./internal/handlers/` PASS.
- Sau khi thêm: `go test ./internal/modules/db/ ./internal/handlers/ ./models/db/` FAIL build; với `-gcflags=-e` mọi lỗi đều là tên trong hợp đồng/bước thực hiện (`TableStat*`, `CountTableRowsInput`, `listTableStats`, `countTableRows`, `ListTableStats`, `CountTableRows`).
- Kiểm chiều green: bản cài đặt nháp ngoài repo (`go test -overlay`, `-count=3`) cho 3 package PASS; `go vet` với overlay (bản stub) sạch; `gofmt -l` sạch. Không chạy `-race` (CGO tắt). Không dùng `-tags portable` (test dùng harness profile bị skip, test mới không cần).
- "SQLite 2 bảng / 3 dòng" được giả bằng native fake; hành vi SQL thật thuộc test Rust của N1.

### Test Go (cho go-backend)
- `internal/modules/db/submodule_conn_mng_test.go` (sửa: thêm vào cuối + import), package `internal/modules/db`; helper mới `newTableHarness`, `lastParams`.
- `internal/modules/db/submodule_query_mng_test.go` (sửa: thêm vào cuối), cùng package; helper mới `countReply`, `paramsOf`, `countInput`.
- `internal/handlers/db_handler_test.go` (sửa: thêm vào cuối + import), package `internal/handlers`.
- `models/db/table_stats_json_test.go` (mới), package `models/db`.
- Tên gọi test yêu cầu: `m.connMng.listTableStats(ctx, models.TableStatsInput)`, `m.queryMng.countTableRows(ctx, models.CountTableRowsInput)`, `TableStatsOutput.WithRaw`; method native `tableStats`, `countRows`.

### Coverage
Đo sau khi có code (đang red). Baseline trước sprint: `internal/modules/db` 39.8%, `internal/handlers` 5.1% (không `-tags portable`).
