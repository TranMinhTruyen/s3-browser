# rust-native — SP-21/known_issues_low — N1 — vòng 1 — 2026-12-03
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
không có
## Kết quả
N1 xong. File: rust/src/drivers/sqlite/actor.rs (PagedTable, table_sql, Cmd::TableRows dùng PagedTable), rust/src/drivers/sqlite/split.rs (first_statement lùi về ranh giới UTF-8). API cho Go: không đổi.
fmt/clippy/build release OK; test lib sqlite 65 pass, sqlite_cursor 46 pass (full `cargo test` lần đầu gặp link.exe 1318 do chạy chồng, không phải lỗi code).
## Tiến độ
- N1 xong: sửa actor.rs, split.rs; fmt/clippy/build/test OK
<!-- end -->
