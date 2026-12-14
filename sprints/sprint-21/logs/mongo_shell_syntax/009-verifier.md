# verifier — SP-21/mongo_shell_syntax — N8, N20 (sau sửa B1-B6) — vòng 2 — 2026-12-14
- Trạng thái: XONG, ĐẠT (không còn FAIL)
- Phản hồi log: sprints/sprint-21/logs/mongo_shell_syntax/008-rust-tester.md
## Cần xử lý
không có.
## Kết quả
`s3b-check verify --only rust --require-db` (CARGO_BUILD_JOBS=2, 461s): FFI an toàn PASS, File Rust đổi có test PASS, fmt PASS, clippy PASS, build DLL PASS, cargo test PASS (0 fail, kể cả hai test đo thời gian mssql/mysql, lần này không fail nên không cần chạy riêng). Phạm vi rust 3 file; Cargo.toml/Cargo.lock không đổi; command.rs và mongo.rs không đổi so với HEAD.
- Checklist: B1-B6 có test (unit shell.rs, Docker mongo_shell.rs `b1_update_without_operators...`, `b2_missing_paren_does_not_kill_the_connection` chạy `{"ping": 1}` sau lệnh lỗi), chạy trong lần cargo test có S3B_REQUIRE_DB=1.
- Playwright: `bun run e2e:build` rồi chạy toàn bộ: 4 passed (16.5s).
- DLL: `e2e:build` chỉ build, không copy; `build/bin/s3b_db.dll` cũ (2026-12-10). Đã copy `rust/target/x86_64-pc-windows-msvc/release/s3b_db.dll` (build 10:13, sau shell.rs sửa 09:56) và `s3b_file.dll` vào `build/bin/`; sha256 `00e175ee...` khớp. App chạy bản mới. Không có tiến trình S3Browser nào đang chạy lúc copy.
| Case | Kết quả | Ghi chú |
|---|---|---|
| VF-MSS-01 | ĐẠT | `3 row(s) affected`; find+sort+limit: c rồi b; countDocuments n=2; JSON cũ: a, b. Xem 4 ảnh |
| VF-MSS-02 | ĐẠT | Tree doc 1: neg Int32, pos Int32, big Int64, dbl Double; doc 2 (ảnh mongosh): neg Int32, pos Int32, big Double, dbl Double, long Int64, at Date `2024-01-02T03:04:05.000Z` |
| VF-MSS-03 | ĐẠT | `unsupported method fooBar; supported: ... at line 3 column 10 (a command is a JSON document ... db.users.find({}))`; `{"ping": 1}` chạy trước lỗi |
| VF-MSS-04 | ĐẠT | test pass (dọn hồ sơ) |
<!-- end -->
