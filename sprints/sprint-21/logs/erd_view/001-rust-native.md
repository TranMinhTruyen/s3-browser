# rust-native — SP-21/erd_view — N21 — vòng 1 — 2026-12-15
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
- Báo cho planner: không có. Ghi chú: `rust/README.md` không có bảng method, chỉ có sơ đồ luồng nên đã thêm `create_foreign_key` vào sơ đồ (plan bước 6 nói "bảng method").
- Cho rust-tester: xem "Điểm cần test" ở dưới.
## Kết quả
- File tạo: `rust/src/drivers/foreign_key.rs` (`build_sql(dialect, &CreateForeignKeyParams, quote) -> DbResult<String>`).
- File sửa: `rust/src/protocol/mod.rs` (`CreateForeignKeyParams`, `CreateForeignKeyResult`), `rust/src/dispatch.rs` (route `createForeignKey`), `rust/src/drivers/mod.rs` (`Cmd::CreateForeignKey`, `request`, `supported_by`, `reject_cancelled`, `pub mod foreign_key`), `rust/src/drivers/actor.rs` (`Methods.create_foreign_key`, method trait, nhánh `run`), `rust/src/drivers/{postgres,mysql,sqlserver}/actor.rs`, `rust/README.md`.
- Không thêm crate.
- Hàm mới: `foreign_key::build_sql` (câu chung cho dryRun và chạy thật; tên qua `quote`, `name` được `trim` rồi quote, hành động chỉ lấy từ hằng, so khớp chính xác chữ HOA); `create_foreign_key` của PgActor (`or_cancel` + `batch_execute`), mysql `Session` (`exec_simple`), sqlserver `Session` (`ready` + `batch`).
- API cho Go: method `createForeignKey`, request/response đúng §4.1.7; `onDelete`, `onUpdate` bắt buộc (thiếu: `invalidRequest` từ parse), `dryRun` mặc định false. Lỗi: `invalidRequest` (tên rỗng, hành động ngoài danh sách, driver SQLite/Mongo/Redis qua `supported_by` "method not supported by driver"), `sqlError` (database từ chối), `cancelled`, `connNotFound`. Chữ ký hàm export không đổi.
- s3b-check verify --only rust --skip-tests: ĐẠT (fmt, clippy, build PASS; FFI PASS; cảnh báo "file đổi có test" cho `foreign_key.rs` chờ rust-tester).
## Điểm cần test (rust-tester)
- Unit `foreign_key.rs`: câu từng dialect (Postgres, MySql, SqlServer), quote tên có `"`/backtick/`]` và dấu chấm, `name` rỗng/chỉ khoảng trắng, hành động ngoài danh sách (ví dụ `SET DEFAULT` với MySql, `RESTRICT` với SqlServer, chữ thường), `Dialect::Sqlite` -> `invalidRequest`.
- `tests/{postgres,mysql,mssql}_metadata.rs`: dryRun không tạo FK; chạy thật rồi đọc lại bằng `schemaMetadata`; sai kiểu cột -> `sqlError`; huỷ; SQLite/Mongo/Redis bị `supported_by` từ chối.
- RG-N21-01: lệnh cũ trên 7 driver giữ nguyên.
## Tiến độ
- N21 xong: file như trên; `cargo fmt`, verify --skip-tests ĐẠT.
<!-- end -->
