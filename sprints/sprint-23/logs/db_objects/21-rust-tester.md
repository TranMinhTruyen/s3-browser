# rust-tester — SP-23/db_objects — N1 bước 5 (Q2) — vòng 3 — 2026-12-29
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-23/logs/db_objects/13-code-reviewer.md (Q2)
- Tiếp tục từ: không có

## Cần xử lý
- Tool (orchestrator): `tools/s3b-check/target/release/s3b-check.exe recheck` in cách dùng, exit 2: exe cũ hơn mã nguồn (`tools/s3b-check/src/recheck.rs`). `go tool wails3 task tools:s3b-check` báo "up to date" nên không build lại. Chưa chạy được flycheck lại của VS Code; không ảnh hưởng test.

## Kết quả
- Chế độ: viết trước (test hồi quy). Chỉ chạy hẹp, không chạy `verify`.
- `cargo test -p s3b_db --test table_stats_sqlite`: 14 passed, 0 failed, 0 ignored trên code hiện tại. `clippy` cho target test này: đạt. `cargo fmt`: đã chạy.

### Test viết trước
| Test (`rust/tests/table_stats_sqlite.rs`) | Mã | Code cũ |
|---|---|---|
| `a_commit_that_cannot_begin_leaves_the_user_transaction_open` | N1 bước 5 (Q2) | PASS |

Kịch bản: 1 dòng đã commit, `BEGIN`, `INSERT` 1 dòng → `countRows` = 2; `commit` 1 thay đổi → `sqlError` ("within a transaction"); `busy_timeout` như trước lệnh; `countRows` vẫn = 2; `ROLLBACK` chạy được, còn 1 dòng `a`.

### Không test được
- `run_when_unlocked`, nhánh chạy `undo` (`set_busy` khôi phục lỗi sau khi `BEGIN IMMEDIATE` thành công): không gây lỗi được cho `set_busy` từ bên ngoài. Test trên không phân biệt `Some("ROLLBACK")` với `None` ở nhánh này; `rust-native`/reviewer kiểm bằng đọc code (`begin_immediate` truyền `Some("ROLLBACK")`, `wait_unlocked` truyền `None`).

### File đã sửa
- rust/tests/table_stats_sqlite.rs (chỉ thêm một test ở cuối; các thay đổi chưa commit khác trong file có từ trước lượt này)
