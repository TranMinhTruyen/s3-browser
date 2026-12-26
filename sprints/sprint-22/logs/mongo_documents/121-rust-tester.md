# rust-tester — SP-22/mongo_documents — test hồi quy huỷ createForeignKey trên PostgreSQL (ngoài task của plan) — vòng 1 — 2026-12-25
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/120-rust-native.md
- Tiếp tục từ: không có

## Cần xử lý
Hai lỗi chập chờn dưới đây nằm ngoài phần vừa sửa. Không đổi assert nào.

- **Lỗi cho rust-native — F-PGCANCEL (trung bình)**: huỷ `schemaTree` xong, câu SQL kế tiếp trên cùng connection bị huỷ nhầm.
  - Test: `schema_tree_cancel_returns_cancelled_and_connection_stays_usable`, `rust/tests/postgres_schema.rs:238`.
  - Mong đợi: `select 42` trả `42`. Thực tế: `{"sql":"select 42","kind":"affected","error":{"code":"sqlError","message":"canceling statement due to user request"}}`.
  - Tần suất: chạy riêng (`--exact`) 3/60 lượt fail; cả file 0/30; fail 1 lần trong lượt `verify` đầu.
  - Người dùng thấy được: huỷ tải cây schema rồi chạy query có thể nhận lỗi huỷ.
  - Có trước lượt sửa này: code PostgreSQL của branch chỉ đổi `create_foreign_key`, test này không gọi nó (kết luận từ đọc code, chưa chạy trên code cũ).
  - Chỗ nên xem: `CancelTarget::send` và `DrainOnShutdown` (`rust/src/drivers/postgres/mod.rs:335`), `Session::ensure_idle` (`actor.rs:104`). Giả thuyết **chưa kiểm**: proxy cổng của Docker đóng connection huỷ trước khi server gửi tín hiệu cho backend, nên EOF không bảo đảm tín hiệu đã tới.
  - Tiêu chí xong: 200 lượt `--exact` không fail.
- **Lỗi cho rust-native — F-MYABANDON (thấp)**: `abandoning_a_big_read_cursor_kills_it_and_the_next_statement_works::mariadb`, `rust/tests/mysql.rs:1115`.
  - Mong đợi: câu sau khi bỏ cursor lớn xong dưới 10s. Thực tế: 15,2s, 1 lần trong lượt `verify` thứ hai.
  - Chạy riêng 17 lượt: 0 fail. Lượt `cargo test --no-fail-fast`: pass. Branch không đổi `rust/src/drivers/mysql`.
  - Chưa rõ do máy tải nặng (các làn `verify` chạy song song) hay do driver.
- **Cần hỏi người dùng**: hai test DB thật trên thỉnh thoảng fail khi chạy `cargo test`, không do phần sửa FK. Xử lý thế nào?
  - Tách thành task riêng, không chặn PR đang mở (Recommended).
  - Sửa luôn trong PR đang mở.

## Kết quả
- Chế độ: bổ sung. Cả 3 nhánh đã có test, ổn định, không cần refactor. Không có mã RG được giao.
- `cargo test --no-fail-fast` (`S3B_REQUIRE_DB=1`): PASS, 55 target, 2186 pass, 0 fail, 6 ignored; không test DB nào bị skip.
- `s3b-check verify --only rust --base origin/SP-22/release --require-db`: **FAIL** ở cả 2 lượt, chi tiết:

| Kiểm tra | Lượt 1 | Lượt 2 |
|---|---|---|
| FFI an toàn, cargo fmt, cargo build | PASS | PASS |
| cargo clippy | FAIL (`ok_expect` trong test mới, đã sửa) | PASS |
| cargo test (dừng ở target fail đầu tiên) | FAIL (F-PGCANCEL) | FAIL (F-MYABANDON) |
| File Rust đổi có test | CẢNH BÁO (`bench_alloc.rs`, `lib.rs`) | như lượt 1 |
| Test cũ không bị sửa | CẢNH BÁO (thay đổi cũ của branch, file của lượt này chỉ thêm) | như lượt 1 |

### Test đã thêm
File: `rust/tests/unit/drivers/postgres/actor.rs` (chỉ thêm ở cuối). Dùng server PostgreSQL giả trên loopback nên thứ tự huỷ/trả lời là tất định, không cần Docker, không sleep thật.

| Test | Nhánh | Code cũ (HEAD) | Code mới |
|---|---|---|---|
| `create_foreign_key_already_cancelled_sends_nothing` | huỷ trước khi gửi → `cancelled`, không gửi gì | PASS | PASS |
| `create_foreign_key_cancelled_late_but_done_by_the_server_is_ok` | huỷ muộn, server đã xong → `ok` kèm `sql` | FAIL | PASS |
| `create_foreign_key_cancelled_in_flight_is_cancelled_only_after_the_server_replies` | huỷ giữa chừng, server báo lỗi → `cancelled`, không trả sớm | FAIL | PASS |
| `create_foreign_key_gives_up_after_cancel_timeout_without_a_reply` | không trả lời → `cancelled` sau 5s; trả lời muộn không lẫn sang câu sau | FAIL | PASS |
| `create_foreign_key_connection_lost_mid_statement_is_sql_error` | mất connection, không huỷ → `sqlError` | PASS | PASS |

- Kiểm độ phân biệt trên bản sao trong thư mục tạm: bỏ kiểm `is_cancelled` trước khi gửi thì test 1 FAIL; bỏ hạn `CANCEL_TIMEOUT` thì test 4 FAIL.
- Độ ổn định: 200 lượt lọc `create_foreign_key`, 0 fail.
- Hàm đã kiểm: `PgActor::create_foreign_key`. Nơi gọi đã đọc: `dispatch.rs` (`createForeignKey`) → `drivers/actor.rs` (`Cmd::CreateForeignKey`); vòng actor đã từ chối request huỷ khi còn xếp hàng.
- Ghi chú (không assert): nếu connection mất **sau khi** đã huỷ, hàm trả `cancelled` dù không biết server đã tạo khoá chưa. Log 120 chỉ nêu ngoại lệ "không trả lời trong 5s".
- Coverage: không đo (chưa cài `cargo llvm-cov`).

### Lệnh gốc đã dùng
- `cargo test` hẹp và chạy lặp file exe của test (tool không có việc này).
- `cargo test --no-fail-fast` vì `verify` dừng ở target fail đầu tiên.
- `docker stop s3b-test-mssql`: chỉ container do lượt này bật (bằng `s3b-check env up --profile mssql`).
- Log đã đọc: 120-rust-native.md, 117-rust-tester.md.
