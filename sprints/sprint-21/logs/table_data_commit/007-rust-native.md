# rust-native — SP-21/table_data_commit — N6 — vòng 1 — 2026-12-09
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
- Cho rust-tester: kiểm bằng Docker `rust/tests/mysql_commit.rs`, `rust/tests/mssql_commit.rs` (chưa có). Hai điểm chưa probe: (1) MySQL UPDATE giá trị không đổi phải `matched 1` (lấy từ `Conn::info()`, không phải `affected_rows`); (2) SQL Server `Param::Null` gửi `ColumnData::String(None)` (NVARCHAR NULL): ghi NULL vào cột varbinary/image có thể bị server từ chối "implicit conversion nvarchar -> varbinary". Nếu fail thì báo lại, cách sửa là bind NULL theo kiểu cột (cần đổi `commit.rs`, ngoài N6).
- Báo planner (không chặn): plan N6 nói lấy `info()` của kết quả truy vấn; dùng `Conn::info()` sau `exec_drop` (cùng OK packet, mysql_async 0.37.1 có cả hai).
## Kết quả
- File sửa: `rust/src/drivers/mysql/actor.rs`, `rust/src/drivers/sqlserver/actor.rs` (`commit: true`, `Driver::commit`). Không thêm crate.
- MySQL: `commit_planned`, `rollback`, `exec_simple`, `run_planned`, `rows_matched` (START TRANSACTION/COMMIT/ROLLBACK, `exec_drop` giao thức nhị phân, mỗi câu qua `drive` + `shared.begin` nên huỷ được; UPDATE lấy `Rows matched`, DELETE/INSERT lấy `affected_rows`; không đụng `in_tx`/`OptsBuilder`).
- SQL Server: `commit_planned`, `batch`, `rollback`, `run_planned` (`BEGIN/COMMIT/ROLLBACK TRANSACTION` qua `simple_query`; `execute` + `total()`; Text -> NVARCHAR, Bytes -> VARBINARY; huỷ giữa chừng: `drive` bật `stale`, connection bị bỏ, server tự rollback).
- Hợp đồng API Go: không đổi (§4.1.2).
- `s3b-check verify --only rust --skip-tests`: ĐẠT (fmt, clippy, build, FFI). Chưa chạy test Docker (việc của rust-tester). graphify update đã chạy.
## Tiến độ
- N6 MySQL + SQL Server xong; verify như trên.
<!-- end -->
