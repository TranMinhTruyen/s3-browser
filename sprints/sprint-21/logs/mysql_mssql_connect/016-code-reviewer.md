# code-reviewer — SP-21/mysql_mssql_connect — vòng review 2 (diff review-1 → review-2) — 2026-12-04
- Trạng thái: XONG, còn 1 phát hiện medium
- Phản hồi log: 010-code-reviewer.md, 011-rust-native.md, 012-rust-tester.md, 013-react-frontend.md, 014-react-tester.md, 015-verifier.md

## Cần xử lý

### 0. Kết quả review lại
- B1: đã sửa đúng. `table_info` thêm `AND cc.TABLE_NAME = tc.TABLE_NAME` khi `conn.server_version().0 >= 10`, đọc version trước `exec`, có comment lý do. Test `table_info_check_constraints_are_not_mixed_between_tables` assert đúng 1 CHECK cho mỗi bảng và biểu thức của chính bảng đó, chạy cho cả mysql và mariadb (012: 36 pass, 6 lần liên tiếp).
- B2: đã sửa đúng (phương án 1, Q14=A). `DEFAULT_PORT_LIST` là hằng module; khi loại cũ là SQLite thì cổng mặc định của bất kỳ loại mạng nào được đổi, cổng tự gõ thì giữ. Có đủ 3 test theo plan sửa: MySQL→SQLite→SQL Server ra 1433, 15432 giữ nguyên, profile SQLite→MySQL ra 3306. RG-F3-01 vẫn giữ.
- Q1: đã sửa đúng (gộp còn một return).
- C1: đã sửa đúng.
- B3: sửa chưa đủ, comment sai với code (chi tiết ở B4). Test B3 của tester dựng được user thiếu `SHOW VIEW` thật và assert `ddl` null, đủ 2 cột, connection dùng tiếp được: đạt.
- C2, Q2: bên gọi đã ghi nhận, bỏ qua.

### 1. Phát hiện mới

### B4 [medium] `SHOW CREATE` lỗi mạng (fatal) bị nuốt thành `ddl: None`, trái với comment "ngắt kết nối vẫn báo lỗi"
- Vị trí: [schema.rs:354-358](rust/src/drivers/mysql/schema.rs#L354)
- Vấn đề: nhánh `Err(e) if e.code == SQL_ERROR => Vec::new()` coi mọi `SQL_ERROR` là thiếu quyền. `drive` ([actor.rs:100-105](rust/src/drivers/mysql/actor.rs#L100)) gặp lỗi fatal (mạng đứt, giao thức lệch) thì gọi `shared.mark_broken()` rồi `db_error`, và `db_error` ([actor.rs:81-87](rust/src/drivers/mysql/actor.rs#L81)) trả `SQL_ERROR` khi request không bị huỷ. Kết quả: lỗi mạng ở câu cuối cũng trả `Ok` kèm `ddl: None`. Chỉ huỷ (`CANCELLED`) và connection đã hỏng sẵn trước câu (`CONN_NOT_FOUND`) mới còn báo lỗi. Comment ở dòng 353 vì vậy nói sai.
- Kịch bản: mở tab Structure của một view hoặc table trên MySQL, mạng đứt (hoặc server restart) đúng lúc chạy `SHOW CREATE`. Tab hiện cấu trúc với DDL trống, không báo lỗi gì, như trường hợp thiếu quyền. Lần gọi sau mới báo "connection is broken". Biên hiếm, nhưng che mất lỗi kết nối.
- Phương án sửa:
  1. `rust/src/drivers/mysql/schema.rs` → `table_info`: chỉ nuốt lỗi khi connection không bị đánh dấu hỏng sau câu đó.
  ```rust
  // trước
  Err(e) if e.code == SQL_ERROR => Vec::new(),
  // sau: lỗi fatal đã làm `drive` đánh dấu connection hỏng, phải báo ra thay vì coi là thiếu quyền.
  Err(e) if e.code == SQL_ERROR && !shared.is_broken() => Vec::new(),
  ```
  2. Giữ comment dòng 353 (sau khi sửa thì comment đúng).
- Phương án khác: so mã lỗi server 1142/1143 (`ER_TABLEACCESS_DENIED`) qua `mysql_async::Error::Server`. Không chọn vì `query` đã đổi lỗi sang `DbError`, phải sửa thêm đường lỗi; cờ `is_broken` đủ để tách lỗi fatal.
- Test cần thêm/sửa: test B3 hiện có phải vẫn pass. Lỗi fatal đúng lúc `SHOW CREATE` không dựng ổn định được bằng test tích hợp, nên không bắt buộc thêm test. Nếu rust-tester dựng được (ví dụ `KILL CONNECTION` từ root ngay trước `SHOW CREATE`) thì assert `tableInfo` trả lỗi, không trả `ok` với `ddl` null.
- Tiêu chí xong: điều kiện của nhánh nuốt lỗi có `!shared.is_broken()`; `mysql_schema` vẫn 36 pass trên Docker.
- Agent sửa: `rust-native` (+ `rust-tester` chạy lại `mysql_schema`)

## Kết quả

### Kiểm chứng
- Chỉ review các hunk trong `git diff --no-index review-1.diff review-2.diff`: `schema.rs` (B1, B3), `mysql_schema.rs` (test B1, B3), `DbProfileModal.tsx`/test (B2), `dbObjectSource.ts` (Q1), `SqlTabDetail.tsx` (C1). Không có hunk mới ngoài các mã cũ.
- B4: xác minh bằng cách đọc `drive`/`db_error` ([actor.rs:81-123](rust/src/drivers/mysql/actor.rs#L81)) và `query` ([schema.rs:30-42](rust/src/drivers/mysql/schema.rs#L30)): lỗi fatal ra `SQL_ERROR`, và `mark_broken` được gọi trước khi trả lỗi.
- Không chạy lại build/test: 015 đã chạy, mọi mục PASS trừ redis (lỗi môi trường, ngoài branch) và dòng "Test cũ nguyên trạng".
- Dòng FAIL "Test cũ nguyên trạng" (015): giữ đánh giá ở 010, việc sửa các file test này hợp lệ (`DbProfiles.test.tsx`, `mysql.rs`, `mssql.rs`, `dispatch_open.rs`). Orchestrator/người dùng cần ghi nhận để đóng dòng này.

### Kế hoạch sửa
1. rust-native: B4
2. rust-tester: chạy lại `mysql_schema` (Docker db) cho B4
- Cần người dùng quyết trước: không có (chỉ cần orchestrator ghi nhận dòng "Test cũ nguyên trạng" của 015 là hợp lệ)
- Bỏ qua được: C2, Q2 (đã biết)

### Vấn đề có sẵn
- không có

### Cần cập nhật CLAUDE.md
- không có

Kết luận: CHƯA ĐẠT, chặn bởi B4 (medium) và dòng FAIL "Test cũ nguyên trạng" của 015 (cần orchestrator ghi nhận là hợp lệ).
<!-- end -->
