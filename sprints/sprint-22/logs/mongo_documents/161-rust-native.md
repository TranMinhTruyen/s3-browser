# rust-native — SP-22/mongo_documents — R16: N5 b13, b14, N6 b9, b10 — vòng 2 (sau review 157) — 2026-12-26

- Trạng thái: XONG
- Phản hồi log: `logs/mongo_documents/157-code-reviewer.md`, `logs/mongo_documents/159-rust-tester.md`
- Tiếp tục từ: không có

## Cần xử lý

- P1 — planner — **Báo cho planner** (không chặn, đã làm theo N6 b10): N6 b10 (drive bật `lost` khi `wait.is_user() && is_cancelled`) khác một phần "Hành vi cũ phải giữ" (huỷ `commit`, tạo khoá ngoại không sinh thông báo reset).
  - Code thật: `rust/src/drivers/mysql/actor.rs` dùng `CancelWait::user` cho `COMMIT` (`commit_planned`) và cho lệnh của `create_foreign_key`. Hai lệnh này treo quá 5 s sau huỷ thì connection thành `lost`; lần Run sau nối lại và, nếu phiên đã có trạng thái riêng (`USE`, `SET`, `BEGIN`...), báo reset một lần. SQL Server ở hai đường này không bật `lost`.
  - Chỉ xảy ra khi đủ ba điều: phiên có trạng thái, người dùng huỷ commit/khoá ngoại, server không trả lời.
  - Phương án: (1) giữ như hiện tại: nối lại được, báo đúng việc mất trạng thái phiên; (2) `commit`/khoá ngoại chỉ đánh dấu `broken`: đúng chữ "hành vi cũ" nhưng tab kẹt `connNotFound` và cần thêm cờ phân biệt.
  - Đã đổi cho task: không làm phương án 2.
- Dòng chưa có test: nhánh `mark_lost` trong `Held::read_page` của MySQL (dòng của câu người dùng vẫn đổ về sau hạn 5 s) chưa xác định được test nào phủ riêng.
- "Test cũ không bị sửa" của `s3b-check verify`: CẢNH BÁO (file test đã sửa trên branch). Lượt này rust-native không sửa file test nào; verifier đối chiếu với plan.

## Thiết kế

- N5 b13: `postgres Held::settle(self, wait) -> bool` (sửa). Câu đọc luôn `true`, câu ghi giữ nguyên; dùng `cancel_safe` sẵn có để phân biệt trong/ngoài transaction. Câu đọc trong transaction được đọc bỏ theo hạn của `wait`, quá hạn thì `mark_unsure`.
- N5 b14: chỉ sửa comment đầu file.
- N6 b9: `Held::abandon` gửi `KILL` khi `!finished && reads`, bỏ field `cancel_safe`. Nhánh `reads` của `settle` chạy `abandon` qua `wait.run`.
- N6 b10: `Shared::{mark_lost, is_lost, revive}`, `reconnect(&Shared) -> DbResult<Conn>`, `Session::ensure_connected(cancel)` (theo mẫu SQL Server), `changes_session_state(text)`, `give_up(shared, wait)` dùng ở `drive` (2 chỗ) và `settle`. `reconnect` đưa `INIT` qua `OptsBuilder::init` như `connect`. Lỗi của `ensure_connected` đi qua `fail` sẵn có.
- Làm khác Thiết kế: không.

## Kết quả

### Theo mã lỗi
- B1: đã sửa (N6 b9; câu đọc trong transaction được `KILL`, chờ tối đa 5 s).
- B2: đã sửa (N5 b13).
- B3: đã sửa (N6 b10).
- C1: đã sửa (N5 b14).
- B4, Q1: không thuộc task được giao.

### File đã sửa (crate thêm: không)
- `rust/src/drivers/postgres/actor.rs`
- `rust/src/drivers/mysql/actor.rs`
- `rust/src/drivers/mysql/mod.rs`

### Hàm đã sửa
| Hàm | File | Hành vi mới |
|---|---|---|
| `Held::settle` | postgres/actor.rs | Câu đọc trong transaction đọc bỏ theo hạn huỷ, vẫn trả `true`; quá hạn `mark_unsure` |
| `Held::settle` | mysql/actor.rs | Câu đọc: `abandon` trong hạn của `wait`, quá hạn bỏ connection; luôn `true` |
| `Held::abandon` | mysql/actor.rs | `KILL QUERY` câu đọc còn dòng, cả trong transaction |
| `Held::read_page` | mysql/actor.rs | Quá hạn huỷ của người dùng: `mark_lost` |
| `drive`, `give_up` (mới) | mysql/actor.rs | Người dùng đã huỷ thì `mark_lost`, còn lại `mark_broken` |
| `Session::ensure_connected` (mới) | mysql/actor.rs | Nối lại khi `lost`; phiên có trạng thái thì trả lỗi reset một lần, câu chưa chạy |
| `changes_session_state` (mới) | mysql/actor.rs | Nhận biết câu để lại trạng thái phiên |
| `statement`, `refuse_execute` | mysql/actor.rs | Gọi `ensure_connected` trước khi chạy; không từ chối `execute` khi `lost` |
| `Shared::{mark_lost, is_lost, revive}`, `reconnect` (mới), `kill_query` | mysql/mod.rs | `thread_id` thành `AtomicU32`; `KILL` nhắm thread mới sau khi nối lại |

### API cho Go
- Không có `method` mới, không đổi chữ ký export, không đổi JSON.
- MySQL/MariaDB: sau khi huỷ làm mất connection, `execute` kế tiếp tự nối lại. Phiên có trạng thái riêng: câu đầu trả lỗi trong `statements[].error`, code `sqlError`, message `connection was reset (session state lost: transaction, database, temporary tables, SET); run again`.
- Nối lại hỏng: lỗi của câu có message `reconnect failed: <lỗi>` (`reconnect failed: connection timed out` khi quá hạn). `statement_error` chỉ giữ message của lỗi.
- `tableRows`, schema, `commit`, khoá ngoại trên connection đã mất: vẫn `connNotFound`.

### Test
- Test viết trước (log 159): đều PASS, 0 fail.
- `--test mysql` (MySQL và MariaDB, `S3B_REQUIRE_DB=1`): 182 pass, 0 fail, 2 ignored.
- `--test postgres` (DB thật): 63 pass, 0 fail, 1 ignored.
- `--lib drivers::mysql drivers::postgres`: 271 pass, 0 fail.
- `cargo test` toàn bộ (trong verify): 2415 pass, 0 fail, 6 ignored.

### Đã rà lại
- 3/3 file đã đổi trong lượt này. Tự tìm thấy và đã sửa: doc của `refuse_execute` còn mô tả hành vi cũ. `verify` lần 1 FAIL ở `cargo fmt` (một dòng trong `reconnect`), đã sửa và chạy lại.

### s3b-check verify --only rust --require-db (lần 2): ĐẠT
| Kiểm tra | Kết quả |
|---|---|
| FFI an toàn | PASS |
| File Rust đổi có test | PASS |
| Test cũ không bị sửa | CẢNH BÁO |
| i18n | PASS |
| cargo fmt / clippy / build / test | PASS |
| Go, Frontend | BỎ QUA (không đổi) |

- `s3b-check recheck`: đã chạy.

### Log đã đọc
- `logs/mongo_documents/157-code-reviewer.md`, `logs/mongo_documents/159-rust-tester.md`
