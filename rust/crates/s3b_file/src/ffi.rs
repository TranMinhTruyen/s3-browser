//! 2 hàm C export cho Go: `s3b_call` và `s3b_free`, cùng chữ ký và mã trả về với `s3b_db.dll`.
//!
//! Vị trí trong luồng: Go -> `ffi` (file này) -> `dispatch`. Thân hàm nằm ở `s3b_ffi`
//! (`catch_unwind`, kiểm con trỏ, cấp/giải phóng buffer); file này chỉ giữ chữ ký C.
//! `unsafe` kèm `// SAFETY:` nói vì sao đúng; `#[unsafe(no_mangle)]` giữ nguyên tên để Go tìm theo tên.

use crate::dispatch;

/// Xử lý một request JSON và chặn tới khi xong. Trả 0 khi `out` chứa JSON response (cả khi lỗi
/// nghiệp vụ); 1 khi tham số là con trỏ null; -1 khi panic. Buffer trả về chỉ giải phóng bằng `s3b_free`.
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

/// Giải phóng buffer do `s3b_call` cấp.
///
/// # Safety
/// `ptr`/`len` đúng là cặp `out_ptr`/`out_len` mà `s3b_call` đã trả và chưa được giải phóng.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn s3b_free(ptr: *mut u8, len: usize) {
    // SAFETY: cùng hợp đồng `ptr`/`len` với `s3b_ffi::free`.
    unsafe { s3b_ffi::free(ptr, len) }
}
