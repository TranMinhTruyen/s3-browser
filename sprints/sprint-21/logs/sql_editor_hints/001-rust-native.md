# rust-native — SP-21/sql_editor_hints — N9, N10, N11 — vòng 1 — 2026-12-14
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
- Báo cho planner: không có. Lệch nhỏ so với plan (không chặn): `sqlite::schema::schema_metadata` có thêm tham số `cancel: &AtomicBool` (để kiểm cờ huỷ ở nhánh view hỏng, plan yêu cầu kiểm cờ nhưng không ghi tham số).
- Cho rust-tester: `rust/src/drivers/redis/docs.rs` chưa có `#[cfg(test)] mod tests;` (verify CẢNH BÁO); thêm theo `#[path = "../../../tests/unit/drivers/redis/docs.rs"]`. `postgres/schema.rs` cũng cần case `schema_metadata` (Docker PG).
- Lần verify đầu có `mssql::abandoning_a_big_cursor_makes_the_next_command_fast` fail (timing, test cũ, Docker), chạy lại PASS toàn bộ.
## Kết quả
- Task: N9, N10, N11 xong. Không thêm crate.
- File sửa: `rust/src/protocol/mod.rs`, `dispatch.rs`, `drivers/{mod,actor}.rs`, `drivers/sqlite/{actor,schema}.rs`, `drivers/postgres/{actor,schema}.rs`, `drivers/mysql/{actor,schema}.rs`, `drivers/sqlserver/{actor,schema}.rs`, `drivers/mongodb/{actor,schema}.rs`, `drivers/redis/{actor,mod}.rs`, `rust/README.md`. Tạo: `drivers/redis/docs.rs`.
- Hàm mới: `schema_metadata` ở 5 `schema.rs` (sqlite, postgres, mysql, sqlserver, mongodb); `redis::docs::{commands, render_syntax}`; `Driver::schema_metadata` (mặc định unsupported). `mysql::schema::exec` đổi sang tham số generic `P: Into<Params>` (hành vi cũ giữ). `sqlserver::schema`: macro `column_type_sql!`, `COLUMNS_SQL` dùng `concat!` cho ra đúng chuỗi cũ.
- API cho Go: method `schemaMetadata`, request `{"method":"schemaMetadata","params":{"connId":3,"schema":"public"}}` (`schema` bỏ/`null` = cả database). Response `{"schemas":[{"name","tables":[{"name","view","columns":[{"name","type","notNull","pk"}],"foreignKeys":[{"name","columns","refSchema","refTable","refColumns"}]}]}],"commands":null}`; Redis `schemas: []`, `commands: [{"name","syntax","summary","group"}]` hoặc `null`; MongoDB một schema tên = database, collection/view `columns: []`. Mã lỗi: `invalidRequest` ("method not supported by driver") nếu driver không hỗ trợ; `connNotFound`, `cancelled`, `sqlError`. Hàm export C không đổi.
- verify `--only rust`: ĐẠT (fmt, clippy, build, test PASS; FFI an toàn PASS; cảnh báo "file Rust đổi có test": postgres/schema.rs, redis/docs.rs).
## Tiến độ
- N9: protocol, dispatch, Cmd/Methods/trait, sqlite + postgres `schema_metadata`, README.
- N10: mysql + sqlserver `schema_metadata`, macro `column_type_sql!`.
- N11: mongodb `schema_metadata`, redis `docs.rs` + `schema_metadata`.
- `s3b-check verify --only rust`: ĐẠT sau khi sửa clippy (`as_chunks`) và `cargo fmt`.
<!-- end -->
