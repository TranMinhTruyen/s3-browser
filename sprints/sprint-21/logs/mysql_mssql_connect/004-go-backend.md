# go-backend — SP-21/mysql_mssql_connect — B2 — vòng 1 — 2026-12-04
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
không có
## Kết quả
- Task: B2 xong.
- File sửa: `internal/modules/db/submodule_profile_mng.go` (hằng provider, `defaultDatabases`, `multiDatabase`, `validateConfig` dùng chung nhánh mạng), `internal/modules/db/submodule_conn_mng.go` (`profileParams` 4 provider, xoá `defaultPgDatabase`, 7 phép so provider -> `multiDatabase`), `internal/modules/db/module.go` và `models/db/db_profile_input.go` (chỉ comment).
- Function đã sửa (cho go-tester): `validateConfig`, `profileParams`, `connect`, `dbName`, `tabConnOf`, `dbConnOf`, `listDatabases`, `openDatabase`, `closeDatabase`; mới `multiDatabase`.
- Không thêm message code.
### API cho frontend
Không đổi: không binding/model/event/message code mới. `provider` nhận thêm `mysql`, `mariadb`, `sqlserver` ở Create/UpdateDbProfile; ConnectDb/ListDatabases/OpenDatabase chạy cho 3 provider này như postgres.
### Wails bindings
- Lệnh sinh: `go tool wails3 generate bindings -f "-tags=wailsgen" -clean=true -ts`: THÀNH CÔNG (có sinh lại dù không đổi chữ ký)
- tsc --noEmit: PASS
- Bindings cũ: KHÔNG
- Không thấy snapshot so sánh (bindings gitignored); chữ ký không đổi nên không có thay đổi. Bindings khớp, frontend không cần sửa.
### s3b-check verify --only go --skip-tests
ĐẠT (vet, build, golangci-lint, alias, message code, không còn *_test.go đều PASS).
## Tiến độ
- B2 xong: 4 file nêu trên; go build, verify go, wails3 generate bindings, tsc: đạt.
<!-- end -->
