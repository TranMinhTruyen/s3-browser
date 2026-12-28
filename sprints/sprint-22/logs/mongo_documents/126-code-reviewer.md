# code-reviewer — SP-22/mongo_documents — F-PGCANCEL, huỷ createForeignKey PostgreSQL — vòng 8 — 2026-12-25
- Trạng thái: XONG
- Phản hồi log: 119, 120, 122, 125
- Tiếp tục từ: không có

## Cần xử lý
### 0. Mã cũ (log 119, đều `low`, không chặn)
Frontend `src` và `biome.json` không đổi giữa `review-8.diff` và `review-9.diff`.
- Q2, Q3 (`biome.json`), Q4 (`SortableTabRow.tsx`): chưa sửa, để ngỏ.
- C2, B2 (CSS tab): chưa sửa, chờ người dùng xem trên desktop.

### 1. Phát hiện
Không có lỗi từ `medium` trở lên.

- **Q5 [low]** `rust/src/drivers/postgres/actor.rs:16-20`: comment đầu file viết mọi lần chờ I/O đều "trả `cancelled` ngay, không chờ server". Câu này nay sai với `create_foreign_key`: sau khi huỷ, hàm còn chờ server trả lời tối đa `CANCEL_TIMEOUT`, và có thể trả thành công.
  - Sửa: thêm sau câu đó: "Ngoại lệ: `create_foreign_key` chờ server trả lời thêm tối đa `CANCEL_TIMEOUT` để biết khoá đã tạo hay chưa."
  - Sửa kèm: doc của `CANCEL_TIMEOUT` (`rust/src/drivers/postgres/mod.rs:73`) nêu cả cách dùng thứ hai: "..., và chờ server trả lời câu tạo khoá ngoại sau khi huỷ."
  - Agent: `rust-native`. Chỉ đổi comment, không cần test.

### 2. Kế hoạch sửa
- Bắt buộc: không có.
- Bỏ qua được (`low`, không chặn): Q2, Q3, Q4, C2, B2, Q5.

## Kết quả
### Phạm vi
- Phần khác giữa hai snapshot, chỉ tính của branch: `rust/src/drivers/postgres/{actor,mod}.rs`, `rust/tests/postgres_cancel_lost.rs`, `rust/tests/unit/drivers/postgres/{actor,mod}.rs`. Đã so: bỏ các file này và file của người dùng ra thì hai snapshot giống nhau.
- Bỏ qua theo yêu cầu: `.claude/`, `frontend/tsconfig.json`, `tools/`.
- `rust/tests/ffi_tls.rs` đã review ở log 119.
- Plan: checklist ghi không đổi Rust. Theo tin giao việc, người dùng đã chốt đưa phần này vào PR #85, nên không tính là lỗi.

### Đã kiểm bằng đọc code
- `create_foreign_key`: huỷ trước khi gửi thì không gửi. Huỷ giữa chừng thì chờ kết quả thật; quá hạn trả `cancelled`, và câu cũ do `ensure_idle` xử lý ở lệnh kế tiếp.
- `DrainOnShutdown`: không gửi FIN, chỉ đọc tới EOF hoặc lỗi. Áp dụng cho cả đường TLS. Server không đóng thì bị chặn bởi `CANCEL_TIMEOUT`.
- Bên gọi Go (`callNativeRaw`, `createForeignKey`) nhận đúng phản hồi thành công đến sau khi huỷ.
- Test mới assert đúng ba nhánh huỷ, mất connection, không có FIN, và yêu cầu huỷ tới muộn không trúng câu kế tiếp. Không assert cũ nào bị nới.

### Không tự chạy
clippy, cargo test, `verify`, `review-pack`. Số liệu của agent khác (log 123): verify rust `--require-db` ĐẠT, 2188 pass; test F-PGCANCEL fail 10/10 trên code cũ, pass trên code mới.

### Giới hạn đã biết, không tính lỗi
- Mất connection sau khi đã huỷ, hoặc quá 5 s: trả `cancelled` dù chưa chắc server đã tạo khoá hay chưa.
- `CreateForeignKeyModal.tsx` bỏ qua kết quả sau khi abort, nên khoá đã tạo thật chưa hiện trên ERD tới khi tải lại. Hành vi FE có sẵn.

### Vấn đề có sẵn (ngoài diff, không chặn)
- `rust/src/drivers/postgres/actor.rs:567`: `or_cancel(cancel, tx.commit())` có thể trả `cancelled` khi server đã commit; DML autocommit cũng vậy. Suy từ đọc code (log 120), chưa tái hiện. Đề xuất task riêng cho `rust-native`.
- `rust/tests/mysql.rs:1115` (F-MYABANDON): ngưỡng 10 s phụ thuộc tải máy, theo số đo ở log 122. `rust-tester`. Dòng 121 của `progress.md` ghi người dùng chốt sửa cả hai lỗi trong PR #85, còn log 122 không vá lỗi này: orchestrator cần xác nhận lại.

### Cần cập nhật CLAUDE.md
- §3 ghi Wails `v3.1.0`: điểm nêu ở log 113 vẫn mở.

**Kết luận:** ĐẠT
