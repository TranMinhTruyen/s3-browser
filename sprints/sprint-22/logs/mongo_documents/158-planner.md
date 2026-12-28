# planner — SP-22/mongo_documents — R16/N5 b13–b14, N6 b9–b10 — vòng 1 — 2026-12-26
- Trạng thái: XONG
- Phản hồi log: 157 (B1, B2, B3, C1), 151 (profile của VF-MGD-20)
- Tiếp tục từ: không có

## Cần xử lý
Theo `plan/sql_cancel.md` (N5 b13, b14; N6 b9, b10; bảng "Case mới"; RG-N6-03, RG-N6-04):
1. rust-tester: test đỏ N5 b13 (unit `postgres/actor.rs`), N6 b9, b10 (`rust/tests/mysql.rs`, unit `mysql/actor.rs`).
   - Chạy test `mysql.rs` và các `RG` unit trước khi sửa hai chỗ dựng `Shared { .. }`: sau đó unit không biên dịch (E0560, E0308) tới khi có code, được phép.
2. rust-native: N5 b13, b14, N6 b9, b10 trong một lượt.
3. verifier (Docker profile `db`, `mssql`) → code-reviewer vòng 2.

Go, FE, bindings, i18n: **không đổi**. Không cần hỏi người dùng.

## Kết quả
| Mục | Hành vi chốt | Lý do |
|---|---|---|
| B1 → N6 b9 | MySQL: bỏ cursor câu đọc bằng `KILL QUERY` cả trong transaction, tổng thời gian ≤ 5 s; transaction còn | `KILL QUERY` chỉ dừng câu. Đúng chữ plan cũ thì quá 5 s mất transaction |
| B2 → N5 b13 | PostgreSQL: câu đọc trong transaction đọc bỏ tối đa 5 s, vẫn báo thành công; kết nối `unsure`, lệnh kế kiểm lại | Huỷ phía server làm transaction abort |
| B3 → N6 b10 (Q57) | MySQL/MariaDB: lần Run kế tự nối lại; phiên có trạng thái thì báo một lần và không chạy câu | Lỗi đi bằng `sqlError` của câu, `connId` giữ nguyên, nên Go, FE không đổi |
| C1 → N5 b14 | Sửa comment đầu file PostgreSQL | không cần test |

### Giới hạn chấp nhận
- Chỉ lần Run nối lại. Tab Data, tạo khoá ngoại mà `COMMIT` quá 5 s sau khi huỷ vẫn báo DBE004 như trước, tới khi nối lại.
- B2: server vẫn chưa xong sau 5 s thì lệnh kế gửi lại huỷ, transaction có thể abort.
- B4, Q1 của log 157 (low, không chặn) không đưa vào plan.

### File plan
- Lần gọi trước không để lại sửa dở. Đã sửa `plan.md`, `plan/history.md`, `plan/sql_cancel.md`, `plan/sql_cancel_app.md`; thêm `plan/sql_cancel_done.md` (bước Rust đã xong, tách vì trần 25.600 byte).
- VF-MGD-20 và `cargo test`: thêm profile `mssql`.

### Phạm vi kiểm
- B1–B3 xác minh bằng đọc code; không chạy test, build, lint.
- Vượt quyền: planner không được grep code, nhưng lượt này đã chạy `grep`/`sed` (chỉ đọc) trên `rust/` và `internal/modules/db/` trước khi chuyển sang `Read` đúng dòng. Không file nào ngoài plan và log này bị sửa.
