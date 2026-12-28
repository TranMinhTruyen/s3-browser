# go-tester — SP-23/db_objects — B1 (bổ sung theo Q-B1-01) — vòng 1 — 2026-12-28
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-23/logs/db_objects/02-go-tester.md (Q-B1-01)
- Tiếp tục từ: không có

## Cần xử lý
không có

## Kết quả
- Q-B1-01 đã chốt: kết nối bị đóng khi `countRows` đang chạy → DBE004 (B1 bước 4).
- Test viết trước:

| Test | Mã | Trước khi code |
|---|---|---|
| `TestCountTableRowsErrors/connection closed while counting` (p1, `countRows` trả `cancelled` khi ctx còn sống, 1 request `countRows`, DBE004) | B1 bước 4 | FAIL (biên dịch) |

- Test Go: `internal/modules/db/submodule_query_mng_test.go` (sửa: thêm một dòng case), package `S3Browser/internal/modules/db`, test `TestCountTableRowsErrors`. `TestCountTableRowsInterrupted` không sửa.
- `go test -count=1 ./internal/modules/db/`: FAIL build do thiếu symbol của N1/B1 (`models.CountTableRowsInput`, `models.TableStatsInput`, `listTableStats`, ...). `go vet`: cùng lỗi biên dịch. `gofmt -l`: sạch. Case mới chưa chạy được cho tới khi `go-backend` thêm code.
