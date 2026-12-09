# go-tester — SP-21/mongo_redis_connect — Q6 — vòng 2 — 2026-12-08
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-21/logs/mongo_redis_connect/014-go-backend.md
## Cần xử lý
- Lỗi cho go-backend: không có.
- Cần hỏi người dùng: không có.
## Kết quả
- go test (`go test -count=1 -tags portable ./internal/modules/db/`): PASS. `go vet -tags portable`: sạch.
- Đã xoá file test tạm: CÓ (không còn `*_test.go` Go nào trong git status).
- Test tạm (`internal/modules/db/submodule_profile_mng_regression_test.go`, đã xoá): `TestRegressionValidateConfig` 25 case, kiểm `errors.Is(errInvalidConfig)` và message chính xác:
  - mongodb/redis host rỗng (có/không user) -> "invalid profile config: host is required".
  - mongodb/redis username rỗng, có host -> hợp lệ (ssl mặc định `prefer`); mongodb có user hợp lệ.
  - postgres/mysql/mariadb/sqlserver thiếu host hoặc user -> "host and username are required".
  - Hồi quy B3: port 0, redis database "abc"/"3", ssl sai, provider lạ, sqlite (thiếu file, cắt trường thừa).
### Bảng RG
| Mã RG | Tên test | Kết quả |
|---|---|---|
| Q6 | TestRegressionValidateConfig | PASS |
## Tiến độ
- Viết test, chạy PASS, xoá file, xác nhận sạch.
<!-- end -->
