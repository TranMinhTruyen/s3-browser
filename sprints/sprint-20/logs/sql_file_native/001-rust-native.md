# rust-native — SP-20/sql_file_native — N5, N6 — vòng 1 — 2026-12-01
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
Báo cho planner: không có.
## Kết quả
- File: `rust/Cargo.toml`, `rust/Cargo.lock`, `rust/src/{ffi,dispatch}.rs`, `rust/src/protocol/mod.rs` (sửa); `rust/crates/s3b_ffi/{Cargo.toml,src/lib.rs}`, `rust/crates/s3b_file/{Cargo.toml,src/{lib,ffi,dispatch,protocol,text,file_io}.rs}` (tạo).
- Crate mới: `chardetng 0.1` (dò encoding, theo yêu cầu R5), `encoding_rs 0.8`.
- Lệnh: `cargo fmt --all --check` OK; `cargo clippy --target x86_64-pc-windows-msvc --all-targets -- -D warnings` OK; `cargo build --release` ra `s3b_db.dll` (26.5 MB) và `s3b_file.dll` (714 KB); `cargo test` (không Docker) toàn bộ pass; `git diff rust/tests rust/examples` rỗng.
- API cho Go: theo `plan.md` §11.4.1 đúng nguyên văn (readFile/writeFile/statFiles, mã lỗi fileNotFound/accessDenied/notAFile/fileTooLarge/ioError/invalidRequest/internal). Export `s3b_call`, `s3b_free` (không `s3b_init`/`s3b_cancel`).
- Lưu ý cho tester: `unmappable.line` đếm `\n` trong văn bản đã chuẩn hoá xuống dòng (lone `\r` cũng tính là dòng); `dispatch.rs` của `s3b_db` thêm `#[cfg(test)] use` cho `missing_field`, `RawValue` để unit test cũ biên dịch.
## Tiến độ
- N5 xong: workspace + `s3b_ffi`, `s3b_db` dùng lại; fmt/clippy/test pass.
- N6 xong: crate `s3b_file`; clippy, build release pass.
<!-- end -->
