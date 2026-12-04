# rust-native — SP-21/mysql_mssql_connect — N12 — vòng 1 — 2026-12-04
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
- Không có. Cảnh báo `deprecated` còn ở `rust/tests/mssql_provider.rs:105` là việc của rust-tester (theo plan).
## Kết quả
- N12: thêm `#[allow(deprecated)]` kèm comment lý do trên `install_provider` và `provider` trong `rust/src/drivers/tls.rs`. Không đổi gì khác, không đổi Cargo.
- Kiểm: `cargo clippy --target x86_64-pc-windows-msvc --lib -- -D warnings` sạch; `cargo fmt --check` sạch.
## Tiến độ
- N12 xong: sửa `tls.rs`, chạy clippy `--lib` và fmt.
