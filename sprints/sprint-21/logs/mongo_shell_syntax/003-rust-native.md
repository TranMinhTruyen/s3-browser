# rust-native — SP-21/mongo_shell_syntax — N8 bước 5 — sửa lỗi vòng 1 — 2026-12-10
- Trạng thái: XONG
- Phản hồi log: 002-rust-tester.md
## Cần xử lý
- Không có.
## Kết quả
- `Call::want` (shell.rs): Want::Object/ObjectOrArray loại object một khoá thuộc 16 khoá Extended JSON (literal số/hàm/regex) -> lỗi `argument N must be an object` có dòng/cột.
- Đổi tên `Parser::expect` -> `eat` để s3b-check (FFI unwrap/expect) không báo nhầm.
## Tiến độ
- Sửa + chạy s3b-check verify --only rust.
<!-- end -->
