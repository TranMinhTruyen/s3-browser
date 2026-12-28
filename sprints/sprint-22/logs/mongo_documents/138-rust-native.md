# rust-native — SP-22/mongo_documents — Huỷ SQL N7 (SQLite, MongoDB, Redis) — vòng 1 — 2026-12-25
- Trạng thái: BLOCKED (code N7 xong, test pass; `verify` còn FAIL ở clippy do 2 dòng trong file test)
- Phản hồi log: `136-rust-tester.md`, `137-rust-tester.md`
- Log đã đọc: `135`, `136`, `137`

## Cần xử lý
### Test cần tester xem (Lỗi cho rust-tester)
- `rust/tests/unit/drivers/sqlite/actor.rs:360-362` và `:556`: clippy `ok_expect` (`-D warnings`) làm `s3b-check verify` FAIL. Sửa: bỏ `.ok()`, gọi thẳng `.expect(..)`. Đã chạy `clippy --workspace --all-targets -- -D warnings -A clippy::ok_expect`: sạch, không còn lỗi clippy nào khác.
### Báo cho planner
- N7 b7 ghi "nhóm đọc đã có trong `command.rs`" nhưng file này chưa có danh sách: đã thêm `READ_COMMANDS` (17 lệnh) cho lệnh Plain của MongoDB.
- Theo tester 137: `cancel_racing_execute_never_leaves_interrupted_cursor` và `..._is_cancelled_not_statement_error` nay giống nhau.
### Giới hạn đã biết (đọc từ code, chưa tái hiện)
- SQLite: sau huỷ, phần script còn lại tách theo `;`, nên `CREATE TRIGGER ... BEGIN ...; END` sinh thêm mục `notRun`.
- SQLite: huỷ `fetch` của cursor ghi `RETURNING` có thể interrupt và rollback insert mà `execute` đã báo (hành vi interrupt có sẵn).
- SQLite: interrupt rơi giữa kiểm cờ sau prepare và bước đầu tiên bị SQLite bỏ qua (khe có sẵn).
- MongoDB: Write có `writeErrors` (insert ordered ghi một phần) không tính vào `wrote` (plan: "Write chạy xong").
- MongoDB báo lỗi server sau khi đã huỷ là `cancelled`; Redis giữ lỗi thật của server.

## Thiết kế
SQLite (N7 b1, b2, b7):
- `Session::execute` (sửa): `settle_cancelled` thay `drop_cursor_if_cancelled`; `wrote` = `committed_write(open_before, ..)`, `open_before` lấy từ `sqlite3_get_autocommit`.
- `execute` (sửa): huỷ -> câu đang xét `cancelled`, còn lại `notRun`, không lỗi cấp request. `table_rows` (sửa): huỷ -> `cancelled()` như cũ.
- `cancel_rest`, `read_user_page`, `in_transaction`, `raw::in_transaction` (thêm); `split::next_statement` (thêm, không cắt 500 byte như `first_statement`).

MongoDB (N7 b3, b4, b7):
- `drive`, `read_page`: nhận `CancelWait` (user/app). `execute` (sửa): trả `Executed{res,wrote,held}`; `stopped` (thêm) tách nhánh user (`notRun`) và app (`Err(cancelled)`).
- `commit` (sửa): standalone huỷ sau khi đã áp >= 1 -> `failure.kind = cancelled`; chưa áp -> lỗi request.
- `Command::writes`, `READ_COMMANDS` (thêm).

Redis (N7 b5-b7):
- `send` (sửa): nhận `&CancelWait`; huỷ -> bỏ connection (`live = None`). `execute` (sửa): huỷ -> `cancelled`/`notRun` theo câu. `Held::is_user` = true.
- `writes`, `READ_COMMANDS` (thêm).

## Kết quả
- N7: code xong cho SQLite, MongoDB, Redis. Không thêm crate.
- File N7 đã sửa: `rust/src/drivers/sqlite/{actor,raw,split}.rs`, `rust/src/drivers/mongodb/{actor,command,commit,schema}.rs`, `rust/src/drivers/redis/actor.rs`.
- Test viết trước: `cargo test` 55 binary, 2345 pass, 0 fail (gồm test N7 của 136/137 và 3 test unit redis chưa từng chạy). Unit `drivers::` chạy hẹp: 1096 pass.
- Đã rà lại: 8/8 file; tự sửa: `break`/cờ thừa trong `execute` MongoDB, comment lệch chỗ ở `table_rows` SQLite, doc cũ về `select!`.
- DB thật (`S3B_REQUIRE_DB=1`, 0 skip): PostgreSQL, MySQL, MariaDB, SQL Server, MongoDB (cả replica set), Redis, SQLite.
- Container: chỉ tự khởi động `s3b-test-mssql` (`env up --profile mssql`) và đã `docker stop` nó. Lần `verify` đầu FAIL 12 test `create_foreign_key` vì SQL Server chưa chạy.
- `s3b-check recheck`: đã chạy.

| `verify --only rust --require-db --base origin/SP-22/release` | Kết quả |
|---|---|
| FFI an toàn | PASS |
| cargo fmt | PASS |
| cargo clippy | FAIL (2 lỗi `ok_expect` trong file test) |
| cargo build (DLL) | PASS |
| cargo test | PASS |
| File Rust đổi có test | CẢNH BÁO (`bench_alloc.rs`, `lib.rs`; không thuộc N7) |
| Test cũ không bị sửa | CẢNH BÁO (tester đối chiếu plan) |

## Dòng chưa có test
- SQLite: tách `notRun` khi script có trigger; huỷ `fetch` của cursor `RETURNING`.
- MongoDB: `wrote` khi Write có `writeErrors`.

## Hàm đã sửa
- `sqlite/actor.rs`: `Session::execute`, `execute`, `table_rows`, `next_page`, `Held::is_user` (user); mới `cancel_rest`, `read_user_page`, `in_transaction`. `raw.rs`: `in_transaction`. `split.rs`: `next_statement`.
- `mongodb/actor.rs`: `drive`, `read_page`, `execute`, `table_rows`, `Session::execute`; mới `stopped`. `command.rs`: `Command::writes`. `commit.rs`: commit/`supports_transaction`. `schema.rs`: 3 lời gọi `drive` dùng `CancelWait::app`.
- `redis/actor.rs`: `send`, `execute`, `Session::execute`, `databases`, `schema_metadata`, `Held::is_user`; mới `writes`.

## API cho Go
Không đổi `method`, hình dạng JSON, mã lỗi hay chữ ký export. Hành vi:
- `execute` trả `wrote` thật cho SQLite, MongoDB, Redis.
- Huỷ `execute` -> response `ok`, từng câu `cancelled`/`notRun`, không còn lỗi cấp request.
- Commit MongoDB standalone bị huỷ sau khi đã áp một phần: `transaction:false`, `failure:{kind:"cancelled", key:"", message:""}`.
- `fetch` bị huỷ khi trang đã tới: trả trang đó, cursor bị bỏ.
