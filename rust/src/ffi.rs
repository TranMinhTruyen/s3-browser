//! 4 hàm C export cho Go. Mọi thân hàm bọc `catch_unwind`: panic không bao giờ đi qua ranh giới C.
//!
//! Vị trí trong luồng: Go -> `ffi` (file này) -> `dispatch` -> driver. File này chỉ giữ chữ ký C;
//! phần chung (kiểm con trỏ, copy dữ liệu, cấp/giải phóng buffer, `catch_unwind`) nằm ở crate
//! `s3b_ffi`, dùng chung với `s3b_file.dll`.
//!
//! Khái niệm Rust dùng ở đây:
//! - `extern "C"` + `#[unsafe(no_mangle)]`: hàm có ABI C và giữ nguyên tên để Go tìm theo tên.
//! - `unsafe`: chỗ compiler không kiểm được (con trỏ thô do Go đưa); mỗi chỗ có `// SAFETY:`
//!   nói vì sao đúng.
//! - `catch_unwind`: bắt panic (giống `recover` của Go); panic mà lan ra ngoài hàm C sẽ làm
//!   chết cả app. Nó trả `Err` nếu có panic, ta đổi thành mã `ERR_PANIC`.

use crate::drivers::tls;
use crate::{dispatch, registry, runtime};
use s3b_ffi::{ERR_PANIC, OK};
use std::panic::catch_unwind;

/// Không tạo được runtime.
const ERR_INIT: i32 = 2;

/// Tạo runtime tokio và cài provider mã hoá TLS (một lần). Gọi nhiều lần vô hại. Trả 0 nếu thành công.
#[unsafe(no_mangle)]
pub extern "C" fn s3b_init() -> i32 {
    catch_unwind(|| match runtime::init() {
        Ok(()) => {
            tls::install_provider();
            OK
        }
        Err(_) => ERR_INIT,
    })
    .unwrap_or(ERR_PANIC)
}

/// Xử lý một request JSON và chặn tới khi xong. Trả 0 khi `out` chứa JSON response (cả khi lỗi
/// nghiệp vụ); khác 0 khi tham số là con trỏ null hoặc có panic. Buffer trả về chỉ giải phóng
/// bằng `s3b_free`.
///
/// # Safety
/// `req_ptr` trỏ tới `req_len` byte đọc được; `out_ptr` và `out_len` trỏ tới ô ghi được.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn s3b_call(
    req_ptr: *const u8,
    req_len: usize,
    out_ptr: *mut *mut u8,
    out_len: *mut usize,
) -> i32 {
    // SAFETY: caller của `s3b_call` có cùng hợp đồng con trỏ với `s3b_ffi::call`.
    unsafe { s3b_ffi::call(req_ptr, req_len, out_ptr, out_len, dispatch::call) }
}

/// Huỷ request `id` đang chạy; id lạ hoặc đã xong thì bỏ qua.
#[unsafe(no_mangle)]
pub extern "C" fn s3b_cancel(id: u64) {
    let _ = catch_unwind(|| registry::global().cancel(id));
}

/// Giải phóng buffer do `s3b_call` cấp.
///
/// # Safety
/// `ptr`/`len` đúng là cặp `out_ptr`/`out_len` mà `s3b_call` đã trả và chưa được giải phóng.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn s3b_free(ptr: *mut u8, len: usize) {
    // SAFETY: cùng hợp đồng `ptr`/`len` với `s3b_ffi::free`.
    unsafe { s3b_ffi::free(ptr, len) }
}
