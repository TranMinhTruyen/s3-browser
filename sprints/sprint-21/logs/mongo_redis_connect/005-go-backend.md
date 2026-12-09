# go-backend — SP-21/mongo_redis_connect — B3 — vòng 1 — 2026-12-08
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
không có
## Kết quả
- Task: B3 xong. C2 (comment "PostgreSQL" ở module.go, submodule_profile_mng.go) xong trong file đã chạm: `module.go` không còn "PostgreSQL" (grep rỗng); comment `defaultSslMode`, `sslModes` ở `submodule_profile_mng.go` đã tổng quát.
- File sửa: `internal/modules/db/submodule_profile_mng.go`, `internal/modules/db/submodule_conn_mng.go`, `internal/modules/db/module.go` (doc `CreateDbProfile`), `models/db/db_profile_input.go` (chỉ comment field).
- Function đã sửa (cho go-tester):
  - `validateConfig` (submodule_profile_mng.go): thêm `mongodb`, `redis` vào nhánh mạng; username không bắt buộc với 2 provider này (host vẫn bắt buộc, port 1..65535, sslMode như cũ); Redis `Database` khác rỗng phải `strconv.Atoi` ra 0..65535, sai trả `errInvalidConfig` "database must be a number between 0 and 65535". Provider khác: username vẫn bắt buộc.
  - `defaultDatabases` (var): thêm `mongodb:"admin"`, `redis:"0"`. Hằng mới `providerMongodb`, `providerRedis`, `maxRedisDatabase`.
  - `(*submoduleConnMng).profileParams` (submodule_conn_mng.go): 2 provider mới đi nhánh mạng; database rỗng -> `defaultDatabases`, username rỗng giữ rỗng.
  - `multiDatabase`: không đổi (true cho mọi provider khác sqlite).
- API cho frontend (không đổi handler/model/event/message code; `DbProfileConfig` không thêm field):
  - `provider` hợp lệ thêm `"mongodb"`, `"redis"` cho `CreateDbProfile`/`UpdateDbProfile`/`ConnectDb`...; `config` dùng cùng field nhánh mạng (host, port, database, username, sslMode, caFile).
  - Username rỗng được chấp nhận với mongodb/redis, bắt buộc với 4 provider còn lại. Redis `config.database` là chuỗi số "0".."65535" hoặc rỗng (-> "0"); sai -> `DBE010` (invalid profile config) như các lỗi config khác. MongoDB `database` rỗng -> "admin".
  - Key i18n mới F5/F6 làm theo plan.md §4.4 (không thuộc Go; `ipcMessage.json` không đổi vì không có message code mới).
- Wails bindings:
  - Lệnh sinh: `go tool wails3 generate bindings -f "-tags=wailsgen" -clean=true -ts`: THÀNH CÔNG
  - tsc --noEmit: BỎ QUA (không đổi chữ ký, chỉ comment)
  - Bindings cũ: KHÔNG
  - Binding thay đổi: `frontend/bindings/S3Browser/models/db/models.ts` (sửa, chỉ comment của field `DbProfileConfig`). Không có chỗ frontend cần sửa do bindings.
- s3b-check verify --only go --skip-tests: ĐẠT (không còn *_test.go, alias.go, message code 7 ngôn ngữ, go vet, go build, golangci-lint đều PASS). Lần đầu golangci-lint FAIL do dòng >120 ký tự (lll), đã sửa.
- `graphify update .` đã chạy.
- Lưu ý: file Go trong working tree là LF (HEAD LF), đã giữ nguyên LF.
## Tiến độ
- B3: sửa 4 file trên, golangci-lint + verify PASS, sinh bindings, graphify update.
<!-- end -->
