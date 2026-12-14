# rust-tester — SP-21/sql_editor_hints — N9, N10, N11 — vòng 1 — 2026-12-14
- Trạng thái: XONG
- Phản hồi log: đã đọc 001-rust-native.md
## Cần xử lý
- Lỗi cho rust-native: không có.
- Cần hỏi người dùng: không có.
- Ghi nhận (không chặn): `s3b-check verify` cảnh báo "file Rust đổi có test" cho `drivers/postgres/schema.rs` (không có `#[cfg(test)]`; hàm kiểm qua FFI ở `tests/postgres_metadata.rs`, hàm không private nên không cần unit). `redis/docs.rs` đã nối `mod tests`.
## Kết quả
- `verify --only rust --require-db` (Docker chạy): ĐẠT (fmt, clippy, build, cargo test PASS, 283s); skipped: 0.
- Test mới: unit `redis/docs.rs` 13 pass; `sqlite_metadata` 10, `postgres_metadata` 5+1 (perf), `mysql_metadata` 3x2 (mysql, mariadb), `mssql_metadata` 5, `mongo_metadata` 3, `redis_metadata` 3: tất cả PASS.
- Perf PG 1.000 bảng x 50 cột: `schemaMetadata` 986 ms (mục tiêu < 2 s). SQLite 200 bảng: chỉ ghi nhận.
- File test thêm/sửa: `rust/tests/unit/drivers/redis/docs.rs` (mới), `rust/src/drivers/redis/docs.rs` (3 dòng cfg(test)/path/mod tests), `rust/tests/unit/drivers/{mod,actor}.rs` (sửa: cổng 7 driver + driver đóng/tên lạ, default trait `invalidRequest`, huỷ trước khi chạy `cancelled`, `Methods` mặc định), `rust/tests/{sqlite,postgres,mysql,mssql,mongo,redis}_metadata.rs` (mới).
## Tiến độ
- RG-N9-01/02, RG-N10-01, RG-N11-01: các test cũ (`*_schema.rs`, `mongo.rs`, `redis.rs`, `dispatch_open.rs`, `request_path.rs`...) PASS nguyên trạng trong lần cargo test toàn bộ; RG-N11-01 thêm gián tiếp `metadata_does_not_change_execute_or_databases` (Redis GET + listDatabases sau 2 lần schemaMetadata).
- Chưa phủ: Redis lỗi `COMMAND DOCS` thật (server giả đã có ở `redis/mod.rs` unit nhưng chưa thêm case `schemaMetadata` → `commands: null`); huỷ `cancelled` ở mức FFI cho schemaMetadata (chỉ ở mức actor).
<!-- end -->
