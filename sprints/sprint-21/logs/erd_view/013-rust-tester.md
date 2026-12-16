# rust-tester — SP-21/erd_view — B2 (012-code-reviewer) — vòng sửa — 2026-12-15
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
- Báo cho planner: không có.
- Lỗi cho rust-native: không có.
- Cần hỏi người dùng: không có.
- Ghi chú: `verify --only rust --require-db` lần đầu báo cargo test FAIL (log tạm đã mất, không rõ test nào); chạy lại `cargo test` toàn bộ với S3B_REQUIRE_DB=1: 53 bộ test, 0 fail. Nghi flaky do máy tải (như 002-rust-tester, test huỷ theo thời gian). fmt, clippy, build, FFI an toàn PASS.
## Kết quả
- Thêm 5 test vào `rust/tests/sqlite_metadata.rs` (16 test, pass): `fk_target_names_are_normalized_to_real_case`, `implicit_pk_target_uses_real_table_name_and_pk_order` (gồm PK nhiều cột), `multi_column_fk_mixed_case_keeps_real_names_and_order`, `missing_target_table_or_column_keeps_written_names` (bảng đích thiếu: giữ tên, refColumns giữ nguyên/rỗng; cột thiếu: bảng chuẩn hoá, cột giữ), `self_reference_with_different_case_is_normalized`.
- Test cũ không đổi assert, pass.
