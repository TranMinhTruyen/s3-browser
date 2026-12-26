# rust-native — SP-22/mongo_documents — huỷ createForeignKey trên PostgreSQL (ngoài task của plan) — vòng 1 — 2026-12-25
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/118-verifier.md, 117-rust-tester.md
- Tiếp tục từ: không có

## Cần xử lý
- Dòng chưa có test (rust-tester), đều ở `PgActor::create_foreign_key`, `rust/src/drivers/postgres/actor.rs`:
  - đã huỷ trước khi gửi → `cancelled`, không gửi câu lệnh;
  - huỷ muộn, server đã chạy xong → trả `ok`;
  - server không trả lời trong `CANCEL_TIMEOUT` sau khi huỷ → `cancelled`.
- Báo cho planner (ngoài task, suy từ đọc code, chưa tái hiện, chưa sửa): cùng khe hở có thể có ở câu ghi khác của PostgreSQL vì vẫn dùng `or_cancel`, tức trả `cancelled` mà không biết server đã ghi chưa:
  - `commit_planned`: `or_cancel(cancel, tx.commit())` (`rust/src/drivers/postgres/actor.rs:567`);
  - `execute` với DML autocommit của người dùng (cùng file, dòng 719, 751, 757).
  - Phương án: (a) mở task riêng, viết test tái hiện trước rồi sửa (commit nên làm trước); (b) giữ nguyên, chấp nhận `cancelled` không bảo đảm chưa ghi.

## Thiết kế
- F1: `PgActor::create_foreign_key` (sửa, chỉ `drivers/postgres/actor.rs`). Đã huỷ trước khi gửi → `cancelled`. Huỷ giữa chừng → chờ server trả lời: lỗi → `cancelled`, thành công → `ok`. Quá `CANCEL_TIMEOUT` (5s) → `cancelled`, lệnh sau đi qua `ensure_idle`.
- Viết thẳng trong hàm vì chỉ dùng một chỗ; dùng lại `db_error`, `CANCEL_TIMEOUT`. Không gửi lại yêu cầu huỷ trong driver vì Go đã gửi lại `s3b_cancel` mỗi 100 ms.

## Kết quả
### Nguyên nhân gốc
Nguyên nhân là `create_foreign_key` dùng `or_cancel`: bỏ future của `ALTER` và trả `cancelled` ngay, vì không chờ server nên `ALTER` vẫn có thể chạy xong.

Bằng chứng (log thời gian tạm trong `postgres/mod.rs` và `actor.rs`, 6 lượt, đã gỡ):
- Response `cancelled` về khoảng 0,05 ms sau `interrupt`, trước khi `CancelRequest` được gửi.
- `CancelRequest` (TCP mới) mất 2–5 ms, lượt nào cũng gửi thành công. Đầu mối "`CancelTarget::send` bỏ qua lỗi nối" không đúng với lỗi này.
- `ROLLBACK` của phiên giữ khoá (connection có sẵn) chạy đua và thắng tín hiệu huỷ → `ALTER` lấy được khoá.

Giả định của test (`cancelled` thì không ghi gì) hợp lý, không phải lỗi test. Chờ `gate.settle()` rồi mới trả `cancelled` cũng không đủ vì `ALTER` có thể xong trước khi tín hiệu tới backend.

### Số đo (S3B_REQUIRE_DB=1)
| Phép đo | Trước | Sau |
|---|---|---|
| Riêng test huỷ FK (`--exact`) | 30 lượt: 17 fail (đều "postgres: FK vẫn được tạo sau khi huỷ") | 100 lượt: 0 fail |
| Cả file `create_foreign_key` | không đo | 10/10 lượt, mỗi lượt 15/15 |

### File đã đổi
- `rust/src/drivers/postgres/actor.rs`. Không thêm crate, không sửa test.
- Hàm đã sửa: `PgActor::create_foreign_key`, hành vi mới như mục Thiết kế.
- Đã rà lại: 1/1 file; lỗi tự tìm thấy: không có.

### API cho Go
- Không đổi `method`, JSON, mã lỗi, chữ ký export.
- Đổi hành vi (chỉ PostgreSQL): `createForeignKey` có thể trả `ok` kèm `sql` dù đã gọi `s3b_cancel`, khi server đã tạo xong. `cancelled` nghĩa là chưa tạo, trừ ca server không trả lời trong 5s.
- Response sau khi huỷ chờ server trả lời (thường vài ms); đóng connection lúc đang chạy lệnh này có thể chờ tối đa 5s nếu server treo.
- Không cần sửa Go. FE vẫn bỏ qua response khi đã abort nên ca `ok` sau huỷ không tự cập nhật sơ đồ.

### s3b-check verify --only rust --base origin/SP-22/release --require-db: ĐẠT
| Kiểm tra | Kết quả |
|---|---|
| FFI an toàn | PASS |
| cargo fmt | PASS |
| cargo clippy (`--all-targets -D warnings`) | PASS |
| cargo build (DLL) | PASS |
| cargo test | PASS (55 target, 2181 pass, 0 fail, 6 ignored) |
| File Rust đổi có test | CẢNH BÁO (`bench_alloc.rs`, `lib.rs`, không do lượt này) |
| Test cũ không bị sửa | CẢNH BÁO (thay đổi của cả branch, gồm `rust/tests/ffi_tls.rs` của rust-tester; không do lượt này) |

- DB thật: PostgreSQL, MySQL, MariaDB, SQL Server đều chạy, không skip.
- Lệnh gốc đã dùng: `cargo check` (biên dịch sớm), chạy lặp file exe của một test (tool không có việc này), `docker stop s3b-test-mssql` (chỉ container do lượt này bật; `env down` gọi `compose down`, có thể tắt cả container đang chạy sẵn).
- Log đã đọc: 118-verifier.md, 117-rust-tester.md.
