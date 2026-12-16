# go-tester — SP-21/mysql_mssql_connect — B2 — vòng 1 — 2026-12-04
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
không có
## Kết quả
- go test: PASS (`go test -count=1 -cover ./internal/modules/db/`, không dùng `-race` vì thiếu cgo); go vet sạch; coverage package 37.2%.
- Đã xoá file test tạm: CÓ (git status --porcelain -- '*_test.go' rỗng).
- File tạm (đã xoá): `submodule_profile_mng_regression_test.go`, `submodule_conn_mng_regression_test.go`.
- Cách dựng: fake `nativeCaller` ghi lại request `open`, trả JSON giả; sqlite in-memory (modernc, sẵn trong go.mod) cho `sqlc.Queries`; `application.New(application.Options{})` cho `m.app.Context()`.
### Kịch bản hồi quy của plan
| Mã RG | Tên test | Kết quả |
|---|---|---|
| RG-B2-01 | TestRegConnectMultiDb/postgres (open nhận database "postgres", main.dbs["postgres"]) | PASS |
| RG-B2-02 | TestRegSqliteSingleDb (dbConnOf trả main.connId qua schemaTree, dbs nil, dbName rỗng) | PASS |
| RG-B2-03 | TestRegConnectOpenFailed (openFailed -> DBE016, params database/host/port; postgres, mysql, sqlserver) | PASS |
### Function đã kiểm
| Function | Kịch bản | Kết quả |
|---|---|---|
| validateConfig | 4 provider: hợp lệ (sslMode prefer, field sqlite bị loại), thiếu host/user, port 0/65536, ssl sai, giữ ssl require; sqlite; provider lạ/rỗng | PASS |
| multiDatabase, defaultDatabases | 5 provider; mặc định postgres/information_schema/master | PASS |
| profileParams | database mặc định 4 provider, database tự đặt, sqlite, redis -> errUnsupported, config "null" | PASS |
| connect | 4 provider, connect lặp mở 1 lần, hồ sơ không có DBE012, redis DBE001 | PASS |
| dbName, dbConnOf, listDatabases, openDatabase, tabConnOf, closeDatabase | 4 provider mạng (không DBE001; db khác -> errDbNotOpen; tab mở theo database); sqlite: list/open trả DBE001, closeDatabase no-op | PASS |
### Lỗi cho go-backend
không có
### Không test được
- `profileParams` giải mã secret (cần `KeyManager` thật, trường khoá không khởi tạo được từ test): bỏ qua, không đổi trong B2.
- Chạy `-race`: thiếu cgo.
### Cần hỏi người dùng
không có
## Tiến độ
- B2: RG-B2-01..03 và case mới PASS; đã xoá file test.
<!-- end -->
