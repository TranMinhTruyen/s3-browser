# rust-native — SP-21/mysql_mssql_connect — B1, B3 — vòng sửa lỗi — 2026-12-04
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-21/logs/mysql_mssql_connect/010-code-reviewer.md
## Tiến độ
- B1: rust/src/drivers/mysql/schema.rs `table_info`: nối thêm `cc.TABLE_NAME = tc.TABLE_NAME` khi `conn.server_version().0 >= 10` (MariaDB); MySQL giữ câu cũ.
- B3: cùng file: `SHOW CREATE` lỗi `SQL_ERROR` (thiếu quyền SHOW VIEW) -> `ddl: None`; lỗi khác (huỷ, ngắt kết nối) vẫn trả lỗi.
- `s3b-check verify --only rust --skip-tests`: PASS (fmt, clippy, build); chưa chạy test Docker.
## Cần xử lý
- Không có. B3 chưa thử với user giới hạn quyền thật (suy từ mã lỗi SQL_ERROR); B1 chưa chạy lại trên Docker, tin phép thử của reviewer.
## Kết quả
- Hàm đã sửa: `table_info` (schema.rs). rust-tester cần test B1 (CHECK không tên/trùng tên cột trên MariaDB) và B3.
- Log đã đọc: 010-code-reviewer.md
<!-- end -->
