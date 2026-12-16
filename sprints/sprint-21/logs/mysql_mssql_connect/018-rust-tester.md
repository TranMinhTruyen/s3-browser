# rust-tester — SP-21/mysql_mssql_connect — chạy lại mysql_schema sau sửa B4 — 2026-12-04
- Trạng thái: XONG, không còn lỗi
- Phản hồi log: 016-code-reviewer.md, 017-rust-native.md
## Tiến độ
- Docker profile db lên healthy; `S3B_REQUIRE_DB=1 cargo test -q --test mysql_schema` chạy 3 lần liên tiếp.
## Kết quả
- Cả 3 lần: 36 passed, 0 failed, 0 ignored (S3B_REQUIRE_DB=1 nên skip sẽ thành fail, không có).
- Không thêm test mới (chỉ đổi test, và không đổi file nào): nhánh B4 (SHOW CREATE gặp lỗi fatal làm kết nối broken) cần ép đứt kết nối đúng giữa `table_info`; không dựng ổn định (kill connection theo thời điểm gây flaky). Nhánh thiếu quyền `SHOW VIEW` -> `ddl` null đã có test ở 012 (`table_info_of_a_view_without_show_view_privilege_has_no_ddl`) và vẫn PASS, xác nhận `SQL_ERROR && !is_broken` không làm hỏng hành vi cũ.
- Docker đã tắt bằng `docker compose --profile s3 --profile oidc --profile db --profile mssql down`.
## Cần xử lý
- Lỗi cho rust-native: không có.
<!-- end -->
