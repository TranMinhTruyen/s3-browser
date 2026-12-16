# rust-native — SP-21/mysql_mssql_connect — N2, N3 — vòng 1 — 2026-12-04
- Trạng thái: XONG (code xong và đã kiểm với DB thật; `cargo test`/clippy toàn crate đang đỏ do 2 nguyên nhân ngoài phạm vi, xem Cần xử lý)
- Phản hồi log: không có
## Cần xử lý
- **Báo cho rust-tester (T-N2-01)**: tôi xoá hàm `unsupported()` ở `rust/src/drivers/mysql/actor.rs` và `rust/src/drivers/sqlserver/actor.rs` (4 lệnh giờ đã được hỗ trợ nên không còn dùng). Hai unit test cũ gọi nó nên không biên dịch: `rust/tests/unit/drivers/mysql/actor.rs:336-341` (`broken_and_unsupported_errors_have_stable_codes`, dùng thêm `INVALID_REQUEST`) và `rust/tests/unit/drivers/sqlserver/actor.rs:135`. Cần bỏ phần `unsupported` khỏi hai test này (phần `broken()` của MySQL vẫn giữ, nay là `pub(super)`). Tôi không sửa test.
- **Báo cho planner (P-01, ngoài phạm vi N2/N3)**: `cargo clippy -D warnings` (và `s3b-check verify`) đỏ sẵn từ trước khi tôi làm vì `rust/src/drivers/tls.rs:48` và `:55` dùng `rustls::crypto::ring::default_provider` bị đánh dấu deprecated ("no support for post-quantum algorithms") sau lần bump deps `c739dfb`. Không nằm trong file được phép sửa nên tôi không đụng. Cần một task sửa `tls.rs` (hoặc `#[allow(deprecated)]` có lý do) trước khi `verify` xanh. Với `-A deprecated` thì clippy `--lib -D warnings` sạch với code của tôi.
- Ghi chú (không chặn): MariaDB trả `COLUMN_DEFAULT` dạng chữ SQL (`NULL` cho cột nullable không default, `'x'` có nháy), MySQL trả giá trị trần (`x`) hoặc NULL. Tôi giữ nguyên giá trị server trả; nếu FE muốn hiển thị thống nhất thì xử lý ở FE/planner.
- Ghi chú: `TABLE_CONSTRAINTS` nối `CHECK_CONSTRAINTS` cần MySQL 8.0.16+ / MariaDB 10.2.1+ (đúng bản trong test-env: 8.4 và 11.4). MySQL 5.7 sẽ báo `sqlError` ở `tableInfo`.
## Kết quả
### Task đã làm
- N2 (MySQL/MariaDB) và N3 (SQL Server): xong.
### File sửa/tạo (không thêm crate)
- Tạo `rust/src/drivers/mysql/schema.rs`, `rust/src/drivers/sqlserver/schema.rs`.
- Sửa `rust/src/drivers/mysql/mod.rs`, `mysql/actor.rs`, `sqlserver/mod.rs`, `sqlserver/actor.rs`, `drivers/mod.rs`.
### Hàm đã sửa/thêm (cho rust-tester)
- `drivers/mod.rs::Cmd::supported_by`: `TableRows|SchemaTree|TableInfo` cho sqlite, postgres, mysql, mariadb, sqlserver; `ListDatabases` cho postgres, mysql, mariadb, sqlserver (mongodb, redis vẫn bị chặn `invalidRequest` cho 4 lệnh này).
- `mysql/schema.rs`: `quote_ident` (backtick, nhân đôi), `list_databases` (`SHOW DATABASES`, sắp theo chuỗi), `schema_tree` (một `SchemaNode` = `DATABASE()`, 3 truy vấn gom; `DATABASE()` NULL thì node tên `""` rỗng; `SYSTEM VERSIONED` của MariaDB tính là table), `table_kind`, `table_info` (7 truy vấn gom: kind, KEY_COLUMN_USAGE, COLUMNS, STATISTICS, TABLE_CONSTRAINTS+CHECK_CONSTRAINTS, REFERENTIAL_CONSTRAINTS, SHOW CREATE).
- `mysql/actor.rs`: 4 lệnh gọi schema; `table_rows` (kiểm tồn tại rồi `execute` + `hold`); `drive` và `broken` thành `pub(super)`; bỏ `unsupported`. Metadata đi qua `Shared::begin` + `drive` nên `s3b_cancel` vẫn `KILL QUERY` được; connection hỏng thì trả `connNotFound` như `execute`.
- `sqlserver/schema.rs`: `quote_ident` (`[ ]`, nhân đôi `]`), `list_databases` (`HAS_DBACCESS`), `schema_tree` (3 truy vấn trên `sys.objects` loại `U`/`V`, `is_ms_shipped=0`, thay cho `sys.tables` + `sys.views` riêng; luôn có `dbo`, bỏ `sys`/`INFORMATION_SCHEMA`), `find_object`, `table_info` (cột kèm `ty` dạng `nvarchar(50)`, `decimal(10,2)`, `varbinary(max)`; index theo cột khoá không gồm INCLUDE, `partial = has_filter`; PRIMARY KEY/UNIQUE/CHECK; FK nhiều cột đúng thứ tự `constraint_column_id`, `on_update/on_delete` dạng `NO ACTION`/`SET NULL`; `ddl` chỉ có ở view qua `OBJECT_DEFINITION`).
- `sqlserver/actor.rs`: 4 lệnh gọi schema qua `ready()` (nối lại nếu stale, giữ nguyên logic "connection was reset" của `ensure_connected`); `table_rows`; `drive` thành `pub(super)`; bỏ `unsupported`. Không đổi `in_tx`/`cancel_safe`/`dirty`/TLS/`open` (metadata không đi qua `statement` nên không làm phiên bẩn).
### API cho Go (hợp đồng plan.md §4.1.1, dạng JSON không đổi)
- `listDatabases` `{connId}` -> `{"databases":["demo","s3b",...]}` (mysql, mariadb, sqlserver; sắp theo tên).
- `schemaTree` `{connId}` -> `{"schemas":[{"name","tables":[],"views":[],"indexes":[{"name","table"}],"triggers":[{"name","table"}]}]}`. MySQL/MariaDB: đúng 1 schema = database đang dùng. SQL Server: mỗi schema có bảng/view + `dbo`.
- `tableInfo` `{connId, schema, table}` -> `{columns[{cid,name,type,notNull,defaultValue,pk}], indexes[{name,unique,origin(pk|u|c),partial,columns}], constraints[{kind,name,columns,expression}], foreignKeys[{id,columns,refTable,refColumns,onUpdate,onDelete}], ddl}`. `refTable` = `schema.table` khi tham chiếu sang schema khác. MySQL: `ddl` luôn có (table lẫn view); SQL Server: `ddl` chỉ có ở view, bảng `null`.
- `tableRows` `{connId, schema, table, pageSize, maxPageBytes}` -> một `StatementResult` (`columns`, `rows`, `done`, `cursorId` nếu còn trang; `fetch` lấy trang sau). `schema` là database của MySQL (`s3b`), là schema của SQL Server (`dbo`).
- Mã lỗi: `tableNotFound`, `cancelled`, `sqlError`, `connNotFound` (MySQL connection hỏng), `invalidRequest` (driver không hỗ trợ lệnh). Không thêm mã mới, không đổi chữ ký 4 hàm export.
### Kiểm tra
- Docker `s3b-test-mysql` (8.4) và `s3b-test-mariadb` (11.4), `s3b-test-mssql` 2022 (đã pull và bật cho đợt này, đã dừng lại): chạy test tạm (đã xoá, không để lại file) cho cả ba: bảng PK 2 cột + FK 2 cột + index + check + trigger + view; `listDatabases`, `schemaTree`, `tableInfo` (bảng, view, không tồn tại), `tableRows` (có/không tồn tại), câu `select 1` sau đó vẫn chạy. SQL Server thêm FK sang schema khác (`refTable` = `zzs.zz_o`), FK nhiều cột, index có INCLUDE và filter. Chưa chạy: `tableRows` 25.000 dòng qua `fetch` (dùng nguyên đường `execute`+`hold` đã có test; insert dữ liệu mẫu trong test tạm của SQL Server bị lỗi do UNIQUE NULL của chính bảng mẫu, MySQL/MariaDB không thử), FK sang database khác của MySQL (logic `refTable` giống PG, chưa chạy thật).
- `s3b-check verify --only rust --skip-tests`: FAIL, vì P-01 (tls.rs) và T-N2-01 (test cũ gọi `unsupported`); cảnh báo "không có #[cfg(test)]" cho `schema.rs` x2 và `drivers/mod.rs` là việc của rust-tester. `cargo fmt` đã chạy.
## Tiến độ
- N2 xong: tạo `mysql/schema.rs`, sửa `mysql/mod.rs`, `mysql/actor.rs`, `drivers/mod.rs`; clippy `--lib -A deprecated` sạch; chạy test tạm trên mysql + mariadb Docker: pass.
- N3 xong: tạo `sqlserver/schema.rs`, sửa `sqlserver/mod.rs`, `sqlserver/actor.rs`, `drivers/mod.rs`; test tạm trên mssql Docker: pass; xoá test tạm.
<!-- end -->
