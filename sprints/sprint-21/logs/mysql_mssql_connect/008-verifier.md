# verifier — SP-21/mysql_mssql_connect — 2026-12-04
- Trạng thái: XONG, có 2 lỗi cần xử lý (1 test flaky, 1 test cũ bị đổi) và 1 BỎ QUA
## Cần xử lý
- [rust/tests/mssql_schema.rs:161](rust/tests/mssql_schema.rs#L161): `schema_tree_has_dbo_and_populated_schemas_but_not_system_or_empty_ones` flaky (FAIL 2/6 lần chạy): `views` của `s3b_a` có thêm `nav_slow_*`, do test `table_rows_cancel_returns_cancelled_and_connection_stays_usable` (dòng ~367) tạo view tạm trong `s3b_a` song song trên cùng fixture. Agent nên sửa: rust-tester (tạo view cancel ở schema riêng, hoặc lọc tiền tố `nav_slow`; kiểm `mysql_schema.rs:403` cùng kiểu, MySQL chưa thấy fail).
- [frontend/src/test/pages/sql/navbar/DbProfiles.test.tsx:1011](frontend/src/test/pages/sql/navbar/DbProfiles.test.tsx#L1011): thuộc "Test cũ phải pass nguyên trạng" (`DbProfiles*.test.tsx`) nhưng bị sửa (thêm `provider: 'postgres'` và tham số thứ 4 của `buildDatabaseNodes`). Do đổi chữ ký `buildDatabaseNodes`/`DbTree`, assert không đổi nghĩa. Cần planner/người dùng duyệt rồi bổ sung vào "Test cũ được phép sửa". Tương tự 2 test Rust tester đã nêu ở 003 (`mysql.rs`, `mssql.rs`, `dispatch_open.rs`).
- Redis (ngoài branch): `redis.rs`, `redis_tls.rs` FAIL do cổng host Docker Desktop; không tính lỗi branch.
## Kết quả
| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| cargo fmt / clippy --all-targets / build DLL | PASS | hết cảnh báo deprecated (N12) |
| cargo test (S3B_REQUIRE_DB=1) | PASS có điều kiện | mysql, mariadb, mssql, mssql_provider, ffi_tls, dispatch_open, postgres_schema pass 0 skip; mssql_schema flaky (xem trên); redis FAIL (môi trường) |
| FFI an toàn | PASS | |
| File Rust đổi có test | PASS | `drivers/mod.rs` CẢNH BÁO: test ở dispatch_open/unit |
| go vet, go build, golangci-lint | PASS | |
| không còn *_test.go | PASS | |
| alias.go, message code 7 ngôn ngữ | PASS | |
| bindings | PASS | không đổi file handler/binding; tsc PASS; Go đổi chỉ models/db/db_profile_input.go (chỉ field cấu hình) và modules/db |
| sqlc diff | BỎ QUA | không đổi queries/schemas |
| tsc, oxlint, biome, knip | PASS | |
| i18n 7 ngôn ngữ, `{{database}}` | PASS | 2 file locale |
| vitest | PASS | 196 file, 4225 test |
| console sạch | PASS | |
| FE coverage ≥ 95% (8 file) | PASS | |
| Cargo.toml/Cargo.lock không đổi | PASS | |
| RG của plan (N2, N3, N12, B2, F3, F4) | PASS | theo 003/005/007; chạy lại phần Rust pass |
| Đo db-bench (Docker) | BỎ QUA | PowerShell chặn chạy script (execution policy); chưa ghi số đo |
| Test cũ nguyên trạng | FAIL | DbProfiles.test.tsx bị đổi (xem trên) |
