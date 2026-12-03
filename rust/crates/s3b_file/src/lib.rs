//! `s3b_file.dll`: đọc/ghi file `.sql` cho Go (dò encoding, đổi xuống dòng, kiểm file bị sửa ngoài).
//!
//! Luồng: Go -> `ffi` (hai hàm C) -> `dispatch` (theo `method`) -> `file_io` (đọc/ghi đĩa) và
//! `text` (giải mã/mã hoá, thuần không I/O). Phần FFI dùng chung nằm ở crate `s3b_ffi`.
//! Không có runtime, không có `s3b_init`/`s3b_cancel`: mọi lời gọi chạy đồng bộ, file tối đa 10 MB.
//! Không đặt `#[global_allocator]`: DLL này nhỏ, không cần mimalloc.

pub mod dispatch;
pub mod ffi;
pub mod file_io;
pub mod protocol;
pub mod text;
