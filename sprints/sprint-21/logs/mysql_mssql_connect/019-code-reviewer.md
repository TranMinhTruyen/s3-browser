# 019 code-reviewer: review vòng 3 (chỉ diff mới) — SP-21/mysql_mssql_connect — 2026-12-04

- Trạng thái: XONG
- Phản hồi log: 016-code-reviewer.md, 017-rust-native.md, 018-rust-tester.md
- Phạm vi: `git diff --no-index review-2.diff review-3.diff`: chỉ một hunk ở `rust/src/drivers/mysql/schema.rs` (`table_info`, nhánh `SHOW CREATE`).

## Cần xử lý

### 0. Kết quả review lại
- B4: đã sửa đúng. Điều kiện nuốt lỗi thành `Err(e) if e.code == SQL_ERROR && !shared.is_broken()`. Đã đối chiếu `drive` ([actor.rs:96-105](rust/src/drivers/mysql/actor.rs#L96)): closure `fail` gọi `shared.mark_broken()` khi `e.is_fatal()` trước khi `db_error` trả `SQL_ERROR`, nên lỗi fatal ở `SHOW CREATE` giờ trả ra; thiếu quyền `SHOW VIEW` (lỗi server, không fatal) vẫn cho `ddl: None`. Huỷ vẫn ra `CANCELLED` (không khớp nhánh). Comment mới khớp code. Rust-tester (018): `mysql_schema` 36 pass x3 với `S3B_REQUIRE_DB=1`, test B3 `table_info_of_a_view_without_show_view_privilege_has_no_ddl` vẫn pass. Không thêm test cho nhánh fatal là chấp nhận được (016 đã ghi không bắt buộc).
- C2, Q2: bên gọi đã ghi nhận, bỏ qua.

### 1. Phát hiện mới
- Không có.

### 2. Kế hoạch sửa
- Không có.

## Kết quả
- Vấn đề có sẵn: không có mới.
- Cần cập nhật CLAUDE.md: không.
- Kết luận: ĐẠT (không còn phát hiện từ medium trở lên; verifier 015 PASS, dòng "Test cũ nguyên trạng" đã được chấp nhận; 017 fmt/clippy/build PASS; 018 mysql_schema 36 pass x3).
<!-- end -->
