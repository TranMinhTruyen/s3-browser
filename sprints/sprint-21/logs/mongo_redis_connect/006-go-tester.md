# go-tester — SP-21/mongo_redis_connect — B3 — vòng 1 — 2026-12-08
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-21/logs/mongo_redis_connect/005-go-backend.md
## Cần xử lý
- Lỗi cho go-backend: không có.
- Cần hỏi người dùng: không có.
## Kết quả
- go test (`go test -count=1 -cover -tags portable ./internal/modules/db/`): PASS. `-race` không chạy được (thiếu cgo). `go vet -tags portable`: sạch.
- Coverage package `internal/modules/db`: 5,7% (test tạm chỉ nhắm hàm đã đổi; phần còn lại cần Wails app/native DLL).
- Đã xoá file test tạm: CÓ (`git status --porcelain -- '*_test.go'` rỗng).
- Test tạm đã viết (file `internal/modules/db/submodule_profile_mng_regression_test.go`, đã xoá):
  - `TestRegressionValidateConfig` (31 case, table-driven): sqlite (ok/thiếu file/cắt trường thừa), postgres/mysql/mariadb/sqlserver (ok, thiếu user, thiếu host, port 0/65536, sslMode sai, mặc định `prefer`), provider lạ/rỗng, mongodb (không user, có user, thiếu host, port 0), redis (không user, db 0/65535/65536/-1/abc/" 1"/1.5/rỗng, ssl sai, ACL user).
  - `TestRegressionDefaultDatabases`: đủ 6 giá trị, sqlite không có, `multiDatabase`.
  - `TestRegressionProfileParams` (14 case, KeyManager thật, `-tags portable`): 6 provider mạng + sqlite, database rỗng -> default, ssl rỗng -> `prefer`, username rỗng giữ rỗng, giải mã mật khẩu, secret rỗng, secret hỏng, config `null`, JSON hỏng, provider lạ -> `errUnsupported`.
  - `TestRegressionPrepare` (nơi gọi validateConfig): JSON lưu không có trường thừa, mã hoá secret, giữ secret khi cùng provider, xoá khi đổi provider, database Redis sai -> `errInvalidConfig`.
### Bảng RG
| Mã RG | Tên test | Kết quả |
|---|---|---|
| RG-B3-01 | TestRegressionValidateConfig (case "RG-B3-01 ...": 4 provider cũ + sqlite), TestRegressionProfileParams (4 provider cũ), TestRegressionPrepare | PASS |
| B3 (mới) | TestRegressionValidateConfig mongodb/redis; Redis database không phải số -> lỗi | PASS |
### Không test được
- Handler/`connect` đầy đủ (cần Wails app, DB, native DLL): chỉ kiểm `profileParams`/`prepare`.
## Tiến độ
- Viết test tạm, chạy PASS, xoá file, xác nhận git status sạch test.
<!-- end -->
