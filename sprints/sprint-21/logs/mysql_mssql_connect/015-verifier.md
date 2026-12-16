# verifier — SP-21/mysql_mssql_connect — vòng 2 — 2026-12-04
- Trạng thái: XONG, còn 1 mục cần duyệt (test cũ bị đổi); không còn lỗi code
## Cần xử lý
- [frontend/src/test/pages/sql/navbar/DbProfiles.test.tsx:1011](frontend/src/test/pages/sql/navbar/DbProfiles.test.tsx#L1011), `rust/tests/mysql.rs`, `rust/tests/mssql.rs`, `rust/tests/dispatch_open.rs`: thuộc "Test cũ phải pass nguyên trạng" nhưng bị sửa (đổi chữ ký/hành vi theo R1, assert không đổi nghĩa). Cần planner/người dùng duyệt rồi bổ sung "Test cũ được phép sửa". `mssql_provider.rs` được phép theo plan.
- Redis (ngoài branch): `redis.rs` (47/49 fail), `redis_tls.rs` (18/23 fail) do Docker Desktop; không tính lỗi branch.
## Kết quả
| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| cargo fmt / clippy / build DLL | PASS | |
| cargo test (S3B_REQUIRE_DB=1, profile db + mssql) | PASS có điều kiện | chạy `--no-fail-fast`: mọi binary pass 0 skip (mysql, mariadb, mssql, mssql_schema, mssql_provider, ffi_tls, dispatch_open, postgres_schema), mssql_schema hết flaky; chỉ redis, redis_tls FAIL (môi trường) |
| FFI an toàn | PASS | |
| File Rust đổi có test | CẢNH BÁO -> PASS | `drivers/mod.rs`: test ở dispatch_open/unit |
| go vet, go build, golangci-lint | PASS | |
| không còn *_test.go | PASS | |
| alias.go, message code | PASS | không có message code mới |
| bindings | PASS | không đổi handler/binding; tsc PASS |
| sqlc diff | BỎ QUA | không đổi queries/schemas |
| tsc, oxlint, biome, knip | PASS | knip 7 dòng ở file không đổi |
| i18n 7 ngôn ngữ, `{{database}}` | PASS | |
| vitest | PASS | lần đầu 4 test timeout 5s (sqlFormat, DbProfileModal, 2 ConnectModal.auth) do tranh CPU với Docker; chạy lại riêng 3 file: 179 pass. Lỗi giả do tải |
| console sạch | PASS | |
| FE coverage ≥ 95% (8 file) | PASS | |
| Cargo.toml/Cargo.lock không đổi | PASS | |
| N12 (không còn clippy deprecated --all-targets) | PASS | |
| RG plan (N2, N3, N12, B2, F3, F4) | PASS | theo tester + cargo test/vitest chạy lại |
| db-bench Docker (-Rows 10000, `powershell -ExecutionPolicy Bypass`) | PASS | elapsedMs: mysql 28.0, mariadb 32.0, sqlserver 76.0 (call 32.4/36.0/83.0); báo cáo `test-env/db/report/db_bench_20261204_145447.xlsx` |
| Test cũ nguyên trạng | FAIL | xem mục Cần xử lý |
## Dọn dẹp
- Docker đã tắt bằng `docker compose --profile s3 --profile oidc --profile db --profile mssql down` (container s3b-test-* đã gỡ).
<!-- end -->
