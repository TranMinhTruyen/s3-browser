# rust-native — SP-23/db_objects — N1 bước 5 (Q2) — vòng 3 — 2026-12-29
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-23/logs/db_objects/13-code-reviewer.md (Q2)
- Tiếp tục từ: không có

## Cần xử lý
- Tool (orchestrator): `s3b-check.exe recheck` in cách dùng, exit 2 (exe không có lệnh này, cũng đã ghi ở log 21). Chưa chạy lại được flycheck của VS Code.
- Test chập chờn (`rust-tester`, không do thay đổi này): `rust/tests/postgres.rs:996` `abandoning_a_big_cursor_gives_no_canceling_statement_error` fail một lần trong `verify` đầu (vượt giới hạn 20 s khi chạy cả bộ); chạy riêng pass 2,45 s, `verify` lần hai pass.

## Thiết kế
- N1 bước 5: `run_when_unlocked(conn, sql, undo: Option<&'static str>, cancel)` (đổi chữ ký) — `begin_immediate` truyền `Some("ROLLBACK")`, `wait_unlocked` truyền `None`; `undo` chỉ chạy khi `sql` đã thành công mà khôi phục `busy_timeout` lỗi (theo plan).
  Vì sao: bên gọi nói rõ lệnh hoàn tác, không đoán từ chữ SQL; không xét autocommit vì connection có thể đang trong transaction của người dùng. Đúng 4 tham số.

## Kết quả
- Q2: đã sửa.
- File đã sửa: `rust/src/drivers/sqlite/actor.rs` (+6 -5). Không thêm crate.
- Test viết trước: `a_commit_that_cannot_begin_leaves_the_user_transaction_open` pass (nằm trong `cargo test` của `verify`).
- Đã rà lại: 1/1 file (đọc `git diff`), không có lỗi tự tìm thấy. Nhánh chạy `undo` không test được; đã kiểm bằng đọc code hai nơi gọi.
- DB thật: `verify --require-db` (cả bộ) PASS. Thay đổi chỉ chạm SQLite.
- Hàm đã sửa: `run_when_unlocked`, `begin_immediate`, `wait_unlocked` (`sqlite/actor.rs`); hành vi giữ nguyên.
- API cho Go: không đổi.

### `s3b-check verify --only rust --base 03088558 --require-db` (ĐẠT)
| Kiểm tra | Kết quả |
|---|---|
| FFI an toàn | PASS |
| cargo fmt / clippy / build DLL | PASS |
| cargo test | PASS |
| File Rust đổi có test | CẢNH BÁO: `rust/src/drivers/postgres/schema.rs` không có `#[cfg(test)]` (không do lượt này) |
| Test cũ không bị sửa | CẢNH BÁO: `SqlTabPage.test.tsx`, `SqlTabPageClose.test.tsx` (frontend, không do lượt này) |
