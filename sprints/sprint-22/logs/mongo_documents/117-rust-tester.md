# rust-tester — SP-22/mongo_documents — sửa CI `rust` của PR #85 (clippy `redundant_closure`) — vòng 1 — 2026-12-25
- Trạng thái: XONG
- Phản hồi log: không có (lỗi từ CI job `rust`, PR #85)
- Tiếp tục từ: không có

## Cần xử lý
- **Lỗi cho rust-native** (ngoài phạm vi lỗi clippy, chưa sửa): test PostgreSQL `cancel_while_waiting_for_a_table_lock_returns_cancelled_creates_no_fk_and_connection_stays_usable` (`rust/tests/create_foreign_key.rs:603`) chập chờn.
  - Kịch bản: connection khác giữ khoá bảng con, `createForeignKey` chờ khoá, `cancel(id)`, nhận `cancelled`, mở khoá, `select 1`, đọc khoá ngoại.
  - Mong đợi: không có FK. Thực tế: `postgres: FK vẫn được tạo sau khi huỷ`.
  - Tần suất: fail 13/20 lượt (verify 1/1; chạy riêng test 10/15; cả file 2/3; cả workspace 0/1).
  - Giả thuyết (đọc code, chưa kiểm chứng): `or_cancel` (`rust/src/drivers/postgres/actor.rs:194`) trả `cancelled` ngay, còn `CancelRequest` gửi bằng task riêng (`rust/src/drivers/postgres/mod.rs:444`). Test mở khoá ngay sau response nên `ALTER TABLE` có thể lấy được khoá và chạy xong trước khi yêu cầu huỷ tới server. Nếu đúng, ngoài app cũng còn cửa sổ đua này (hẹp hơn).
  - Branch này không đổi code PostgreSQL trong các commit gần đây (phần `rust/` chỉ đổi `Cargo.lock`); log 112 ghi `cargo test` PASS. Chưa rõ vì sao nay fail.
  - CI không bị ảnh hưởng: `quality.yml` không chạy `cargo test`.
- **Cần hỏi người dùng**: xử lý test chập chờn trên thế nào?
  1. (Recommended) Không chặn PR #85; giao `rust-native` điều tra thành việc riêng.
  2. Điều tra và sửa ngay trên branch này trước khi merge.

## Kết quả
- Sửa `rust/tests/ffi_tls.rs` (`concurrent_init_is_safe`): `assert_eq!(s3b_init(), 0)` chuyển vào trong thread, ngoài chỉ `h.join().unwrap()`. Vẫn 8 thread gọi đồng thời, mỗi lời gọi phải trả 0; thêm 1 comment.
- Không làm theo gợi ý `spawn(s3b_init)`: trên 1.100 lỗi E0277 (`extern "C" fn` không implement `FnOnce`, đã thử bằng `rustc` với file rời). Suy đoán 1.101 cho phép nên clippy mới báo; chưa kiểm vì không cài toolchain. Clippy 1.101 chưa chạy được ở máy này; closure mới có thân là `assert_eq!` nên không thuộc dạng lint này.
- Closure cùng kiểu: grep code test, example và production Rust, **không còn chỗ nào**. Hàm `extern "C"` an toàn chỉ có `s3b_init`, `s3b_cancel`; không closure nào khác chỉ bọc lời gọi chúng. Production không cần sửa. Grep không phát hiện được lint mới khác (nếu có) của 1.101.

| Kiểm tra | Kết quả |
|---|---|
| `cargo clippy --target x86_64-pc-windows-msvc --all-targets -- -D warnings` (1.100) | PASS |
| `cargo fmt --check` | PASS |
| `cargo test ... --test ffi_tls` | PASS 5/5 |
| `s3b-check verify --only rust` | FAIL ở `cargo test` (test chập chờn ở trên); fmt, clippy, build, FFI PASS; "Test cũ không bị sửa" CẢNH BÁO: `ffi_tls.rs` 2 dòng, sửa theo yêu cầu |
| `cargo test --target x86_64-pc-windows-msvc --no-fail-fast` | PASS: 2181 pass, 0 fail, 6 ignored (55 target) |

- `cargo test` chạy **không** đặt `S3B_REQUIRE_DB=1` vì container `mssql` chưa bật: test SQL Server tự SKIP (vẫn được tính là pass trong số trên; chưa đếm số skip). Không bật hay tắt container nào.
- Dùng lệnh cargo gốc cho test hẹp và `--no-fail-fast` (s3b-check không có; `verify` dừng ở target fail đầu tiên).
- Điều cần nhớ (orchestrator ghi memory nếu muốn): `[rust]` clippy 1.101 gợi ý truyền thẳng `extern "C" fn` thay closure, không biên dịch trên 1.100.
