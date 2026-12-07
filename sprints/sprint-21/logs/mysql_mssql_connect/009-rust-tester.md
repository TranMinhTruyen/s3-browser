# rust-tester — SP-21/mysql_mssql_connect — 2026-12-04
- Trạng thái: XONG, không còn lỗi
## Tiến độ
- Sửa flaky `schema_tree_has_dbo_...` (mssql_schema.rs:161): nguyên nhân là test `table_rows_cancel_...` tạo view `nav_slow_*` trong `s3b_a` của fixture dùng chung.
- mssql_schema.rs: test cancel tạo database riêng `nav_slow_<pid>_<n>` (view dbo.<m> tham chiếu `s3b_nav.s3b_a.big`), dùng connection riêng, cuối test drop (SINGLE_USER ROLLBACK IMMEDIATE rồi DROP DATABASE). Assert không đổi.
- mysql_schema.rs: cùng kiểu, database riêng `<m>` chứa view tham chiếu `s3b.nav_big`, DROP DATABASE cuối test. Assert không đổi.
## Kết quả
- S3B_REQUIRE_DB=1: mssql_schema 8/8 lần PASS (14 test, 0 skip); mysql_schema 6/6 lần PASS (32 test, 0 skip). 0 flaky.
- cargo fmt --check, clippy --tests: sạch.
- Chỉ đổi test: rust/tests/mssql_schema.rs, rust/tests/mysql_schema.rs.
## Cần xử lý
- Không có. (Mục DbProfiles.test.tsx và redis của 008 không thuộc phạm vi lần này.)
