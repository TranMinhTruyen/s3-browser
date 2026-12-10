# go-backend — SP-21/query_file_types — B5 — vòng 1 — 2026-12-10
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
Báo cho planner: không có. Lỗi cho react-frontend (F10): sqlTabStore.ts:190 và :419 lệch binding mới (xem Kết quả).
## Kết quả
### API cho frontend
- `ChooseSqlFiles(input: ChooseSqlFilesInput)` (trước không tham số); `ChooseSqlFilesInput{allLabel, sqlLabel, mongoLabel, redisLabel}`, nhãn rỗng thì Go dùng tiếng Anh.
- `ChooseSqlSavePathInput` thêm `group` ("sql"|"mongodb"|"redis", khác thì "sql") và `filterLabel`.
- Event `db:sql-files-dropped` giữ nguyên; `skipped` = số mục không có đuôi .sql/.js/.mongodb/.redis/.txt.
- Không có message code mới.
### Function đã sửa (cho go-tester)
- submodule_sql_file_mng.go: mới `groupOf`, `labelOr`, `withDefaultExt`, `isQueryFile`; sửa `chooseFiles(input)` (4 bộ lọc), `chooseSavePath` (lọc/đuôi theo nhóm), `buildSqlFilesDropped` (dùng `isQueryFile`).
- module.go `ChooseSqlFiles(input)`, db_handler.go `ChooseSqlFiles(input)`.
### File sửa
models/db/sql_file_input.go, models/db/sql_file_output.go (comment), models/alias.go, internal/modules/db/{module.go,submodule_sql_file_mng.go}, internal/handlers/db_handler.go.
### Wails bindings
- Lệnh sinh: `go tool wails3 generate bindings -f "-tags=wailsgen" -clean=true -ts`: THÀNH CÔNG (75 methods, 192 models)
- tsc --noEmit: FAIL (chờ F10)
- Bindings cũ: KHÔNG
- Sửa: dbhandler.ts (ChooseSqlFiles nhận input), models/db/{index,models}.ts, models/{index,models}.ts (ChooseSqlFilesInput, field mới của ChooseSqlSavePathInput).
- Frontend cần sửa (react-frontend): src/pages/sql/stores/sqlTabStore.ts:190 thiếu `group`, `filterLabel`; :419 `callIPC(ChooseSqlFiles, [])` thiếu input.
### s3b-check verify --only go --skip-tests
ĐẠT: không còn *_test.go, alias.go, message code, go vet, go build, golangci-lint đều PASS.
## Tiến độ
- B5 xong: file như trên; go build, bindings, verify ĐẠT.
<!-- end -->
