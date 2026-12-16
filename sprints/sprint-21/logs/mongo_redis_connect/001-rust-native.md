# rust-native — SP-21/mongo_redis_connect — N4 — vòng 1 — 2026-12-07
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
- Báo cho planner: không có.
- Lỗi cho rust-tester (T1): `rust/tests/dispatch_open.rs:601` `schema_methods_are_rejected_on_unsupported_drivers_without_reaching_the_actor` khẳng định mongodb/redis bị chặn `schemaTree`/`tableRows`/`listDatabases`; N4 bật có chủ đích (plan.md §4.1.1) nên test fail. Cần sửa: mongodb chỉ còn chặn `tableInfo`; redis chặn `schemaTree`, `tableInfo`, `tableRows` (không chặn `listDatabases`); thêm test cho code mới.
## Kết quả
- File: `rust/src/drivers/mongodb/schema.rs` (mới: `list_databases`, `schema_tree`, `collection_exists`), `mongodb/mod.rs` (`mod schema`), `mongodb/actor.rs` (`table_rows`, nối ListDatabases/SchemaTree/TableRows; `drive`, `bad_reply` thành `pub(super)`), `redis/actor.rs` (`databases`, `database_count`), `drivers/mod.rs` (`supported_by`). Không thêm crate.
- API cho Go (chữ ký 4 hàm export không đổi, dạng kết quả không đổi):
  - `listDatabases` `{"connId":N}` -> `{"databases":[...]}`. MongoDB: tên database sắp theo tên (lệnh `listDatabases` nameOnly + authorizedDatabases trên `admin`). Redis: `["0".."n-1"]` theo `CONFIG GET databases`; lệnh lỗi/không phải số dương -> 16 phần tử, không báo lỗi (tối đa 65536).
  - `schemaTree` MongoDB -> `{"schemas":[{"name":<database của connection>,"tables":[collection, timeseries],"views":[view],"indexes":[],"triggers":[]}]}`, bỏ `system.*`, sắp theo tên.
  - `tableRows` MongoDB `{"connId","schema":<database>,"table":<collection>,"pageSize","maxPageBytes"}` -> `StatementResult` một cột `document` kiểu `json`, Extended JSON gọn, có `cursorId` + `fetch` như cũ. Lỗi: `tableNotFound` (collection không có), `cancelled`, `sqlError`. `StatementResult.sql` = `{"find":"<collection>","$db":"<database>"}`.
  - `tableInfo` MongoDB, `schemaTree`/`tableInfo`/`tableRows` Redis: vẫn `invalidRequest` "method not supported by driver".
- Hàm đã sửa cho rust-tester: `Cmd::supported_by` (drivers/mod.rs), `mongodb::actor::table_rows` + nhánh `run`, `mongodb::schema::{list_databases,schema_tree,collection_exists}`, `redis::actor::{databases,database_count}`.
- s3b-check verify --only rust: fmt PASS, clippy PASS, build DLL PASS, FFI an toàn PASS, cargo test FAIL (1 test cũ nêu ở trên; 833 unit pass), cảnh báo file đổi chưa có test (do rust-tester).
## Tiến độ
- N4 xong: các file trên; chạy `s3b-check verify --only rust` (kết quả ở mục Kết quả). Chưa chạy với Docker mongo/redis.
<!-- end -->
