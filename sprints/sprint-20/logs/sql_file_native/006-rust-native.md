# rust-native — SP-20/sql_file_native — N6 — vòng 2 — 2026-12-01
- Trạng thái: XONG
- Phản hồi log: `005-code-reviewer.md`
## Cần xử lý
Báo cho planner: không có.
## Kết quả
- File: `rust/crates/s3b_file/src/text.rs`, `rust/crates/s3b_file/src/file_io.rs`.
- P1: đã sửa. Thêm `const DETECT_WINDOW` và `fn detect_encoding` (cửa sổ 1 MiB từ đầu dòng chứa byte `>= 0x80` hoặc ESC, lùi tối đa 4096 byte, theo plan N6 bước 6); `decode` nhánh `None` gọi `detect_encoding`. Chưa chạy `perf.rs` (việc rust-tester).
- B1: đã sửa. `read_file` dùng `f.take(MAX_READ_BYTES + 1).read_to_end`, `bytes.len() > MAX_READ_BYTES` trả `fileTooLarge` ("file is more than N bytes").
- Q1: đã sửa doc `encoding_for` (nhãn trỏ tới `replacement`).
- Q2: đã thêm comment phòng thủ ở vòng lặp `encode`; đổi tên test do rust-tester.
- C1: đã thêm `///` cho `lookup`.
- Lệnh (trong `rust/`): `cargo fmt --check` OK; clippy `-D warnings` OK; `cargo build --release` OK; `cargo test -p s3b_file`: 35 + 8 pass, 0 fail, test cũ không hỏng.
- Hàm đã sửa: `text::decode`, `text::detect_encoding` (mới), `text::lookup`/`encoding_for` (doc), `file_io::read_file`.
- Test cần thêm (rust-tester): file > 1 MiB ASCII rồi Shift_JIS ≥ 200 byte → `Shift_JIS`; ISO-2022-JP > 1 MiB; chạy `perf.rs` release 3 lần.
<!-- end -->
