# rust-tester — SP-22/sql_profile_transfer — chẩn đoán lỗi IDE (ngoài branch) — vòng 1 — 2026-12-22
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
- Cần hỏi người dùng: chưa có nguyên văn 3 lỗi IDE báo và chưa tái hiện được. Poll:
  "rust-analyzer còn báo lỗi ở `rust/tests/unit/drivers/actor.rs` và `mod.rs` không?"
  - Chạy lệnh "rust-analyzer: Restart server" rồi xem lại; hết lỗi thì đóng việc (Recommended)
  - Vẫn còn lỗi: dán nguyên văn 3 dòng từ tab Problems (mã lỗi, nguồn, dòng) để chẩn đoán tiếp

## Kết quả
Kết luận: **không có lỗi biên dịch thật**. Không sửa code hay test.

### Nguyên văn lỗi
Không thu được lỗi nào:

| Kiểm tra (trong `rust/`, trừ hai dòng rust-analyzer) | Kết quả |
|---|---|
| `cargo test --no-run -q` | exit 0, không error/warning |
| `cargo check --all-targets` | exit 0 (`s3b_ffi`, `s3b_db`, `s3b_file`), `Finished` |
| `cargo clippy --all-targets -q` | exit 0, output rỗng |
| LSP rust-analyzer 0.3.3162, cấu hình theo `.vscode/settings.json`, mở hai file test và hai file nguồn | không có diagnostic mức error/warning |
| LSP rust-analyzer 0.3.3154, mở hai file test | 0 diagnostic ở cả hai file |

Ghi chú: `rust-analyzer diagnostics rust` (CLI) không dùng để kết luận vì chạy với `cfg(test)` tắt, không phân tích các module test. Cargo chỉ biên dịch, không chạy test.

### Cách nối file
- `rust/src/drivers/actor.rs:376` và `rust/src/drivers/mod.rs:155` nối hai file qua `#[cfg(test)] #[path = "../../tests/unit/drivers/..."] mod tests;`.
- `rust/tests/unit/**` không phải test target riêng của Cargo, nên `use super::*;` chỉ hợp lệ khi được phân tích như module con của file nguồn.
- `git status` trong `rust/` sạch.

### Nguyên nhân (suy đoán, chưa chứng minh)
Nhiều khả năng rust-analyzer báo nhầm hoặc giữ diagnostic cũ trong phiên IDE: bốn file liên quan đổi trên đĩa lúc 2026-12-21 14:33-14:59, trong khi server hiện tại khởi động mới thì không báo gì.

### Cách sửa đề xuất
1. "rust-analyzer: Restart server" (hoặc "Developer: Reload Window").
2. Còn lỗi thì gửi nguyên văn từ tab Problems; không sửa `#[path]` hay test khi chưa có lỗi cụ thể.
