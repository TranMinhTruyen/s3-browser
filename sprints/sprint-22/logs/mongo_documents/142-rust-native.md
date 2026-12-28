# rust-native — SP-22/mongo_documents — R16, N6 b8, N7 b7, b8, b9 — vòng 1 — 2026-12-25
- Trạng thái: XONG (N6 b8; N7 b7, b8, b9 — cả N7)
- Phản hồi log: `140-rust-tester.md`, `141-rust-tester.md`
- Log đã đọc: `138`, `140`, `141`

## Cần xử lý
Không.

## Thiết kế
- N6 b8: `skip_name(rest) -> Option<&str>` (thêm, tách khỏi `assigns_column`) — bỏ qua tên cột nhiều phần, `[..]`/`"..."` kể cả dấu cách; thiếu dấu đóng -> `None` (false). Vì sao: tách để `assigns_column` chỉ còn xét toán tử. +12 dòng.
- N7 b9: `SqliteInterrupt{handle, shield}` (thêm, `mod.rs`), `Shield` guard (thêm, field cuối của `Held`), `Stmt::is_readonly` (thêm), `Session::shield()` (thêm). `Driver::execute` bật `shield` trước `done` khi cursor không readonly (theo plan). +35 dòng.
- N7 b7: `affected(reply) -> i64` (tách khỏi `written`); `statement` nhận thêm `wrote: &mut bool` (theo plan; hàm vốn đã 6 tham số và > 50 dòng); `Command::writes` nhánh `Cursor` xét stage cuối, chỉ với `aggregate`. +15 dòng.
- N7 b8: `raw::is_complete` (thêm, `sqlite3_complete`); `next_statement` nối các mảnh của `cut_statement`; `cut_statement` kẹp theo `max`. +18 dòng.

## Kết quả
- `s3b-check verify --only rust --require-db --base origin/SP-22/release`: ĐẠT. FFI an toàn, fmt, clippy, build DLL, cargo test PASS (2375 pass, 0 fail, 6 ignored). Cảnh báo: `bench_alloc.rs`, `lib.rs` không có `#[cfg(test)]`; "Test cũ không bị sửa" liệt kê file test đã đổi trên branch so với base (verifier đối chiếu).
- Test viết trước: 21/21 PASS (140: 14, 141: 7).
- DB thật: SQLite, MongoDB (standalone, replica set), SQL Server và các DB khác trong `verify` với `S3B_REQUIRE_DB=1`. Container `s3b-test-mssql` do tôi bật, đã dừng.
- Rà: 7/7 file. Đã sửa: `writes()` xét cả `listCollections`/`listIndexes` có khoá `pipeline` (unit test bắt); `use super::raw` đặt giữa file.
- `recheck`: đã chạy.

## Dòng chưa có test
- `sqlite/raw.rs` `is_complete`: nhánh SQL có byte NUL.

## Hàm đã sửa
- `drivers/sqlserver/actor.rs` `assigns_column` + `skip_name` (mới): nhận `SET [cột có dấu cách] = ...`, `"..."`; thiếu dấu đóng -> false.
- `drivers/sqlite/mod.rs` `open`, `SqliteInterrupt::interrupt` (mới): không ngắt khi `shield` bật.
- `drivers/sqlite/actor.rs` `Session::new`, `Session::shield` (mới), `Driver::execute`, `open_cursor`, `Held`/`Shield`: giữ cursor của câu không readonly thì bật `shield`, tắt khi cursor drop (sau finalize).
- `drivers/sqlite/raw.rs` `Stmt::is_readonly`, `is_complete` (mới).
- `drivers/sqlite/split.rs` `next_statement` (trọn cả `CREATE TRIGGER`, câu dài), `first_statement`/`cut_statement` (giới hạn theo `max`; `first_statement` giữ hành vi).
- `drivers/mongodb/actor.rs` `execute`, `statement`, `affected` (mới), `written`: lệnh ghi đặt `wrote` theo `n > 0`, kể cả reply có `writeErrors`/`writeConcernError`.
- `drivers/mongodb/command.rs` `Command::writes`: `aggregate` có stage cuối `$out`/`$merge` là ghi.

## API cho Go
Không đổi `method`, JSON, mã lỗi, chữ ký export so với log 138. Chỉ đổi hành vi:
- MongoDB `wrote`: true khi ghi được một phần rồi lỗi, hoặc `aggregate` `$out`/`$merge` chạy xong; false khi `update`/`delete` không khớp document nào.
- SQLite: huỷ `fetch`/`close` khi đang giữ cursor `... RETURNING` của câu ghi không còn rollback dữ liệu.
