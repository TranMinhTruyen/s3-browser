# rust-tester — SP-21/mysql_mssql_connect — N2, N3, N12 — vòng 1 — 2026-12-04
- Trạng thái: XONG, có 1 vấn đề môi trường (redis) và 2 điểm cần người duyệt
- Phản hồi log: 001, 002 (T-N2-01 đã xử lý)
## Cần xử lý
- Không có lỗi cho rust-native: N2, N3, N12 đúng plan trên mysql 8.4, mariadb 11.4, mssql 2022 thật.
- Môi trường: `tests/redis.rs` (47/49 fail, `openFailed` timed out / forcibly closed) và `redis_tls.rs` không chạy được vì cổng host 10035 của Docker Desktop không trả lời (socket tới 127.0.0.1:10035 timeout; trong container `redis-cli ping` PONG; đã restart, recreate container vẫn vậy). Redis không nằm trong branch này; `s3b-check verify --require-db` vì vậy báo FAIL. Cần người dùng khởi động lại Docker Desktop rồi chạy lại redis*.
- Cần người duyệt: 2 test cũ ngoài danh sách "được phép sửa" của plan phải đổi vì hành vi đổi theo R1: `rust/tests/mysql.rs` (`schema_methods_are_invalid_request_for_mysql_and_mariadb`) và `rust/tests/mssql.rs` (`..._for_sqlserver`) từng assert 3 lệnh schema trả `invalidRequest`. Nay assert `schemaTree` ok, `tableInfo`/`tableRows` thiếu `schema` vẫn `invalidRequest`. Tương tự `rust/tests/dispatch_open.rs`: vòng lặp "bị chặn" chỉ còn mongodb, redis; thêm test mysql/mariadb/sqlserver tới được actor. Đề nghị planner bổ sung vào danh sách "Test cũ được phép sửa".
## Kết quả
- Test mới: `tests/mysql_schema.rs` (16 kịch bản x mysql/mariadb = 32 test), `tests/mssql_schema.rs` (14), `tests/unit/drivers/mysql/schema.rs`, `tests/unit/drivers/sqlserver/schema.rs` (3 test mỗi file; thêm 3 dòng `#[cfg(test)]` cuối 2 file `schema.rs`).
- Test sửa theo plan: `unit/drivers/mysql/actor.rs` (bỏ `unsupported`), `unit/drivers/sqlserver/actor.rs` (xoá test `schema_methods_are_invalid_request`), `mssql_provider.rs` (`#[allow(deprecated)]` + comment trên câu `let ring`).
- Chạy với `S3B_REQUIRE_DB=1`, 0 SKIP: mọi binary trừ redis/redis_tls PASS (lib 833, mysql_schema 32, mssql_schema 14, mysql, mssql, mssql_provider, ffi_tls, dispatch_open, postgres*...), 4 ignored sẵn có. `cargo fmt`, `clippy --all-targets` PASS (hết cảnh báo deprecated). Docker đã `compose down`.
- RG: N2-01, N3-01, N12-01, N2-02 PASS.
- Coverage: chưa đo (không chạy cargo llvm-cov).
## Tiến độ
- Viết mysql_schema, mssql_schema, unit quote_ident, sửa test cũ; chạy verify; redis hỏng do Docker host port; down Docker.
<!-- end -->
