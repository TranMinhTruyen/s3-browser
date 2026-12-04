# rust-tester — SP-21/known_issues_low — T1, B1 — vòng sửa 2 — 2026-12-03
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-21/logs/known_issues_low/010-code-reviewer.md, 011-rust-native.md

## Tiến độ
- T1: viết lại `cancel_during_table_fetch_is_cancelled_and_drops_cursor` (rust/tests/sqlite_table_rows.rs): view vô hạn, 20 vòng, mỗi vòng tableRows mới + fetch bị huỷ, assert bắt buộc `cancelled`, rồi `cursorNotFound`; cuối `SELECT 8` chạy.
- Chạy target `sqlite_table_rows` 20 lần liên tiếp: 20/20 pass. Các target sqlite, lib, dispatch_open pass; fmt, clippy -D warnings sạch.

## Cần xử lý
- không có

## Kết quả
- T1: đã sửa, không còn nhánh chấp nhận `done`, không flaky trong 20 lần chạy (mỗi lần 20 vòng huỷ).
- B1: test phủ gián tiếp (huỷ lặp, vòng chẵn huỷ ngay để dồn vào cửa sổ prepare), 400 lần huỷ không lần nào ra `sqlError`. Không tái tạo tất định được cửa sổ prepare (vài µs, không có hook trong code production), nên không chứng minh được test fail khi bỏ fix B1.
- Target: sqlite_table_rows 10, sqlite_cursor 46, sqlite_exec 39, sqlite_schema 13, sqlite_golden 1, dispatch_open 34, lib 828+15+40: pass.
<!-- end -->
