# rust-tester — SP-21/mysql_mssql_connect — B1, B3 — vòng sửa lỗi — 2026-12-04
- Trạng thái: XONG, không còn lỗi
- Phản hồi log: sprints/sprint-21/logs/mysql_mssql_connect/010-code-reviewer.md, 011-rust-native.md
## Tiến độ
- rust/tests/mysql_schema.rs: thêm 4 bảng fixture (`nav_chk_a/b` CHECK không tên, `nav_chk_c/e` CHECK cột `price`) và test `table_info_check_constraints_are_not_mixed_between_tables` (B1): mỗi bảng đúng 1 CHECK, biểu thức của chính nó.
- B3 dựng được: test `table_info_of_a_view_without_show_view_privilege_has_no_ddl` tạo user chỉ có SELECT trên `s3b.nav_orders_v` (root CREATE USER/GRANT, DROP USER cuối test kể cả khi panic); xác nhận SHOW CREATE VIEW trực tiếp lỗi, `tableInfo` vẫn ok với `ddl` null, 2 cột.
- Cả hai chạy cho mysql và mariadb (`both!`).
## Kết quả
- Docker profile db, S3B_REQUIRE_DB=1: mysql_schema 36 test (trước 32), 0 skip, 0 fail, chạy 6 lần liên tiếp đều PASS.
- `s3b-check verify --only rust --require-db`: fmt, clippy, build PASS; cargo test FAIL chỉ ở các test `mssql*` vì không bật profile mssql (không liên quan thay đổi này); các binary khác (gồm mysql, postgres, mongo, redis) ok.
- Chưa chạy mutation (hoàn nguyên fix) để xác nhận test B1 bắt được lỗi; dựa vào kịch bản tái hiện của reviewer.
- Docker đã tắt bằng `docker compose --profile s3 --profile oidc --profile db --profile mssql down`.
## Cần xử lý
- Lỗi cho rust-native: không có.
<!-- end -->
