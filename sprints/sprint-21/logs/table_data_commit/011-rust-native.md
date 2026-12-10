# rust-native — SP-21/table_data_commit — N5b, N6b — vòng 1 — 2026-12-09
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
- Cho rust-tester: kiểm N5b (huỷ khi chờ khoá < 1 s; khoá nhả sau 1 s -> applied; giữ 6 s -> locked; `PRAGMA busy_timeout` = 5000 sau cả ba) và N6b (mssql NULL vào binary; `2.0` vào int SQL Server/PG; unit `commit.rs`). Chưa chạy test, chưa probe Docker.
## Kết quả
- File sửa: `rust/src/drivers/sqlite/raw.rs` (`set_busy_timeout`), `sqlite/actor.rs` (`BEGIN_RETRY`, `is_busy`, `set_busy`, `begin_immediate`, `commit_planned`), `commit.rs` (`is_integer`, `integral_text`, `Binder::bind`), doc comment `sqlserver/actor.rs::run_planned`, `postgres/actor.rs::commit_planned`. Không thêm crate.
- Hợp đồng API Go: không đổi.
- `s3b-check verify --only rust --skip-tests`: ĐẠT. graphify update đã chạy.
## Tiến độ
- N5b xong; N6b xong; verify như trên.
<!-- end -->
