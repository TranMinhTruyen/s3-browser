# go-backend — SP-21/mongo_redis_connect — Q6 — vòng 2 — 2026-12-08
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-21/logs/mongo_redis_connect/010-code-reviewer.md
## Cần xử lý
Báo cho planner: không có. Cần hỏi người dùng: không có.
## Kết quả
- Q6: đã sửa. `validateConfig` (`internal/modules/db/submodule_profile_mng.go`): MongoDB/Redis thiếu host trả `invalid profile config: host is required`; 4 provider cũ giữ `host and username are required`. Message code DBE010 và `errInvalidConfig` giữ nguyên, không đổi key ipcMessage.json.
- Function đã sửa cho go-tester: `validateConfig` (nhánh postgres/mysql/mariadb/sqlserver/mongodb/redis; mongodb/redis host rỗng, username rỗng vẫn hợp lệ; 4 provider cũ thiếu host hoặc username vẫn lỗi như cũ).
- Wails bindings: KHÔNG CHẠY (không đổi handler/model/signature).
- s3b-check verify --only go --skip-tests: ĐẠT (go vet, go build, golangci-lint, alias.go, message code 7 ngôn ngữ đều PASS).
- graphify update .: đã chạy.
## Tiến độ
- Q6 xong: sửa submodule_profile_mng.go, verify PASS.
<!-- end -->
