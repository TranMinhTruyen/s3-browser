//! Thư viện `s3b_db`: client database cho S3Browser, Go gọi qua 4 hàm C trong `ffi`.
//!
//! Luồng một request (4 lớp): Go -> `ffi` (hàm C, JSON) -> `dispatch` (chọn theo `method`)
//! -> `drivers::actor::run` (vòng lặp chung của connection) -> `impl Driver` của từng database
//! (`drivers::<db>::actor`) -> JSON trả ngược về Go. Sơ đồ đầy đủ ở `rust/README.md`.
//!
//! Trong Rust mỗi file là một module; `pub mod` bên dưới khai báo các module và cho phép
//! module khác (và test) dùng chúng.

/// Trạng thái toàn cục: tokio runtime, registry connection và request (phục vụ huỷ).
pub mod context;
/// Chọn xử lý theo `method`.
pub mod dispatch;
/// Driver theo loại database.
pub mod drivers;
/// Các hàm C export cho Go.
pub mod ffi;
/// Kiểu JSON và mã lỗi.
pub mod protocol;

/// Bộ cấp phát toàn cục: mimalloc nhanh hơn heap mặc định của Windows với rất nhiều lần cấp phát
/// nhỏ (mỗi ô kết quả là một `String`). Bench PostgreSQL 10.000 dòng: `s3b_call` nhanh hơn ~1–4 ms.
/// Bộ nhớ trả cho Go cũng do Rust giải phóng qua `s3b_free` nên vẫn đúng cặp cấp phát/giải phóng.
#[global_allocator]
static GLOBAL: mimalloc::MiMalloc = mimalloc::MiMalloc;
