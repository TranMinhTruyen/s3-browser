# 017 rust-native: sửa B4 (016-code-reviewer)

Trạng thái: XONG

## Tiến độ
- B4: `rust/src/drivers/mysql/schema.rs` `table_info`: nhánh nuốt lỗi `SHOW CREATE` thành `Err(e) if e.code == SQL_ERROR && !shared.is_broken()`; comment cập nhật. Không đụng `actor.rs` (`Shared::is_broken` đã dùng được từ schema.rs).
- `s3b-check verify --only rust --skip-tests`: fmt, clippy, build PASS.

## Cần xử lý
- không có

## Kết quả
- B4: đã sửa. Lỗi fatal (đã `mark_broken`) giờ trả ra thay vì `ddl: None`; thiếu quyền `SHOW VIEW` vẫn cho `ddl` null.
- Chưa chạy test (không phải việc của rust-native): rust-tester chạy lại `mysql_schema` (Docker db).
