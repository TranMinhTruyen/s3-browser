# rust-native — SP-21/sql_editor_hints — P1, B3 — vòng 2 — 2026-12-14
- Trạng thái: XONG
- Đã đọc log: 011-code-reviewer.md
- P1: đã sửa. `rust/src/drivers/mysql/schema.rs::schema_metadata` thành 3 truy vấn không join (TABLES, COLUMNS, KEY_COLUMN_USAGE PK+FK); thêm type alias `MetaKeyUsage`; output không đổi.
- B3: đã sửa. `rust/src/drivers/sqlite/schema.rs`: câu cột `'table'` lỗi (chưa huỷ) thì chạy lại loại virtual table, virtual table lấy tên với `columns: []`; sắp tables trước vòng FK; hàm mới `bare_tables` dùng chung với đường lùi view.
- Q1: bỏ qua theo yêu cầu.
- verify --only rust: ĐẠT (fmt, clippy, build, test PASS; cảnh báo "postgres/schema.rs không có #[cfg(test)]" có sẵn).
- Báo cho planner: không.
<!-- end -->
