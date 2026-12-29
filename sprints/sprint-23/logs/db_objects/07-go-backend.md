# go-backend — SP-23/db_objects — B1, RG-B1-01 — vòng 1 — 2026-12-29
- Trạng thái: DỪNG: code B1 xong, test Go PASS; golangci-lint FAIL 1 lỗi `lll` trong file test của go-tester
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
Test cần tester xem (go-tester). Không có lỗi ở code production.
- T1 `models/db/table_stats_json_test.go:11`: `The line is 121 characters long, which exceeds the maximum of 120 characters. (lll)`. Cách sửa: ngắt chuỗi `typed` thêm một đoạn nối `+`. Tiêu chí xong: `s3b-check verify --only go --base 03088558` không còn FAIL.

## Thiết kế
- B1: `models/db/table_stats.go` (+ `_json.go`, `!wailsgen`), `listTableStats` theo khuôn `schemaMetadata`, `countTableRows` theo khuôn `openTableRows` — lỗi: DBE014/DBE017/DBE015/DBE004/DBE006/DBE007 qua `dbConnFail`/`tabFail`/`failCall`, ctx huỷ và tab đóng khi đang mở thì im lặng
  Vì sao: dùng lại `schemaMetadataParams` và `tableInfoParams` (JSON trùng hợp đồng), không thêm registry huỷ, không thêm message code. Ước lượng: +140 dòng, 2 hàm xử lý và 4 hàm chuyển tiếp.

## Kết quả
### File
- Tạo: `models/db/table_stats.go`, `models/db/table_stats_json.go`.
- Sửa: `models/alias.go`, `internal/modules/db/{module,submodule_conn_mng,submodule_query_mng}.go`, `internal/handlers/db_handler.go`.

### Test viết trước → pass
- `go test -count=1 ./internal/modules/db/ ./internal/handlers/ ./models/db/`: PASS.
- Lọc `TableStats|CountTableRows|RGB101`: 49/49 PASS (tính cả subtest; 14 hàm test), 0 SKIP.
- Không sửa `*_test.go`: CÓ (không sửa).

### Đã rà lại
8/8 file Go đã đổi (6 qua `git diff`, 2 file mới qua `Read`); lỗi tự tìm thấy: không có.

### Dòng chưa có test
không có nhánh mới nào ngoài các case của go-tester (chưa đo coverage).

### Function đã sửa (cho go-tester)
- `listTableStats` (`submodule_conn_mng.go`): gửi `tableStats` trên kết nối cây, chuyển nguyên JSON.
- `countTableRows` (`submodule_query_mng.go`): gửi `countRows` trên kết nối tab, trả `count`.
- `Module.ListTableStats`, `Module.CountTableRows`, `DbHandler.ListTableStats`, `DbHandler.CountTableRows`: chuyển tiếp.
- `TableStatsOutput.WithRaw`, `TableStatsOutput.MarshalJSON`.

### API cho frontend
Import từ `@wails/S3Browser/internal/handlers/dbhandler`:
- `ListTableStats({profileId, database?, schema?})` → `Output<TableStatsOutput>`; `Body.tables[] = {schema, name, rows|null, bytes|null, comment|null}`. `schema` rỗng hoặc bỏ = mọi schema. Message: DBE014, DBE017, DBE015 (30 s), DBE006, DBE004.
- `CountTableRows({profileId, tabId, database?, schema, table})` → `Output<number>`. Message: DBE014, DBE016 (mở kết nối tab lỗi), DBE007 `{name}`, DBE006 `{name}`, DBE015 (5 phút), DBE004 (kết nối bị đóng khi đang đếm). Huỷ lời gọi hoặc đóng tab khi đang mở kết nối: `Result=false`, không message.
- `CloseDbTab` không đổi. Không có event hay message code mới.

### Wails bindings (`s3b-check bindings`)
- Lệnh sinh `go tool wails3 generate bindings -f "-tags=wailsgen" -clean=true -ts`: THÀNH CÔNG
- tsc --noEmit: FAIL
- Bindings cũ: KHÔNG

| File | Loại | Hàm / model thay đổi |
|---|---|---|
| S3Browser/internal/handlers/dbhandler.ts | sửa | thêm: CountTableRows, ListTableStats; đổi: CreateForeignKey, ExecuteSql, FetchRows, GetAllDbProfile, GetSchemaMetadata, GetSchemaTree, GetTableInfo, ListDatabases, OpenTableRows, ReadSqlFile, SaveSqlFile, StatSqlFiles, TakeErdRequests |
| S3Browser/models/db/index.ts | sửa | chỉ đổi phần thân hoặc chú thích |
| S3Browser/models/db/models.ts | sửa | thêm: CountTableRowsInput, TableStat, TableStatsInput, TableStatsOutput |
| S3Browser/models/index.ts | sửa | chỉ đổi phần thân hoặc chú thích |
| S3Browser/models/models.ts | sửa | thêm: CountTableRowsInput, TableStatsInput, TableStatsOutput |

Chỗ frontend cần sửa: lỗi tsc chỉ ở file test viết trước cho F1–F3, không có lỗi ở code production (kiểm thêm bằng `bunx tsc --noEmit` vì danh sách của tool bị cắt): `TabStripFixedTab.test.tsx` 2, `DbProfilesFilter.test.tsx` 3, `dbTreeStore.filter.test.ts` 16, `sqlTabStore.objects.test.ts` 1, `dbObjectSource.scope.test.ts` 3, `treeFilter.test.ts` 1. Chữ ký Go của các hàm ở cột "đổi" không đổi.

Không chạy `sqlc generate` (không đổi query/migration).

### s3b-check verify --only go --skip-tests --base 03088558
| Kiểm tra | Kết quả |
|---|---|
| alias.go | PASS |
| Message code đủ 7 ngôn ngữ | PASS |
| go vet | PASS |
| go build | PASS |
| golangci-lint | FAIL (T1) |
| File Go đổi có test | CẢNH BÁO (`module.go`: test ở file khác cùng package) |
| Test cũ không bị sửa | CẢNH BÁO (`SqlTabPage.test.tsx`, `SqlTabPageClose.test.tsx`, phần FE) |
