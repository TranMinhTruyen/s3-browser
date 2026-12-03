//! Phần FFI dùng chung cho `s3b_db.dll` và `s3b_file.dll`.
//!
//! Vị trí trong luồng: hàm C export của từng DLL (`ffi.rs`) -> crate này (`call`/`free`, đóng gói
//! JSON, parse params) -> `dispatch` của DLL đó. Crate không export hàm C nào (không có
//! `no_mangle`): mỗi DLL tự giữ export của mình và chuyển vào đây.
//!
//! Khái niệm Rust: `fn(Vec<u8>) -> Vec<u8>` là kiểu con trỏ hàm (như `func(...)` của Go), cho phép
//! mỗi DLL đưa `dispatch::call` riêng vào `call` mà không cần generic hay trait.

use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use serde_json::value::RawValue;
use std::panic::catch_unwind;
use std::{ptr, slice};

/// Mã trả về: 0 là thành công.
pub const OK: i32 = 0;
/// Tham số là con trỏ null.
pub const ERR_ARG: i32 = 1;
/// Có panic bên trong hàm.
pub const ERR_PANIC: i32 = -1;

// Mã lỗi chung trả cho Go; Go map sang message `DBE<NNN>`.
pub const INVALID_REQUEST: &str = "invalidRequest";
pub const INTERNAL: &str = "internal";

/// Lỗi nghiệp vụ: `message` chỉ là chi tiết kỹ thuật, không chứa dữ liệu truy vấn hay nội dung file.
/// `derive` tự thêm các khả năng: in debug, nhân bản (`Clone`), so sánh bằng (`PartialEq`).
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct ApiError {
    /// Mã lỗi ổn định (`&'static str`: chuỗi cố định có sẵn trong chương trình).
    pub code: &'static str,
    /// Chi tiết kỹ thuật cho log/hiển thị.
    pub message: String,
}

impl ApiError {
    /// Tạo lỗi từ mã và thông báo. `impl Into<String>` cho phép truyền cả `&str` lẫn `String`.
    pub fn new(code: &'static str, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
        }
    }

    /// Lỗi nội bộ (`internal`): bug hoặc trạng thái không mong đợi, không phải lỗi người dùng.
    pub fn internal(message: impl Into<String>) -> Self {
        Self::new(INTERNAL, message)
    }
}

/// Kết quả của một thao tác: `Ok(T)` hoặc `Err(ApiError)`.
pub type ApiResult<T> = Result<T, ApiError>;

/// Request từ Go: `{"id":..,"method":"..","params":{..}}`.
/// `'a` là lifetime: `params` *mượn* một lát của buffer JSON gốc (không copy) nên `Request`
/// không được sống lâu hơn buffer đó; compiler kiểm điều này lúc build.
#[derive(Deserialize)]
pub struct Request<'a> {
    /// Id request, dùng cho `s3b_cancel`.
    pub id: u64,
    /// Tên method để `dispatch` chọn handler.
    pub method: String,
    /// JSON thô của params, chỉ parse khi biết method cần kiểu nào. `Option` vì có thể vắng.
    #[serde(borrow)]
    pub params: Option<&'a RawValue>,
}

/// Tạo response `{"ok":true,"result":...}` ghi thẳng vào một buffer.
/// `T: Serialize` nhận mọi kiểu ghi được ra JSON; `&T` là mượn, không lấy quyền sở hữu.
pub fn ok_response<T: Serialize>(result: &T) -> Vec<u8> {
    let mut out = Vec::with_capacity(256);
    out.extend_from_slice(br#"{"ok":true,"result":"#);
    if serde_json::to_writer(&mut out, result).is_err() {
        return error_response(&ApiError::internal("serialize response"));
    }
    out.push(b'}');
    out
}

/// Tạo response `{"ok":false,"error":{code,message}}`.
pub fn error_response(err: &ApiError) -> Vec<u8> {
    /// Khung response lỗi; chỉ dùng trong hàm này nên khai báo ngay trong thân hàm.
    #[derive(Serialize)]
    struct Body<'a> {
        ok: bool,
        error: &'a ApiError,
    }
    serde_json::to_vec(&Body {
        ok: false,
        error: err,
    })
    // Serialize hai chuỗi không thể lỗi; có chuỗi cố định để không phải unwrap.
    .unwrap_or_else(|_| {
        br#"{"ok":false,"error":{"code":"internal","message":"serialize error"}}"#.to_vec()
    })
}

/// Parse `params` JSON thành kiểu `T` mà method cần.
/// `T: DeserializeOwned` (generic có ràng buộc, giống interface của Go): `T` tự sở hữu dữ liệu,
/// không mượn từ chuỗi JSON gốc. Dấu `?` nghĩa là: nếu `Err` thì thoát hàm và trả lỗi đó ngay
/// (thay cho `if err != nil { return err }` của Go).
pub fn parse_params<T: DeserializeOwned>(raw: Option<&RawValue>) -> ApiResult<T> {
    let raw = raw.ok_or_else(|| ApiError::new(INVALID_REQUEST, "missing params"))?;
    // Chỉ nêu loại lỗi, không chép `{e}`: thông báo của serde lặp lại giá trị sai kiểu, có thể
    // làm lộ `password` của `OpenParams`.
    serde_json::from_str(raw.get()).map_err(|e| {
        let field = missing_field(&e.to_string())
            .map(|f| format!(": {f}"))
            .unwrap_or_default();
        ApiError::new(
            INVALID_REQUEST,
            format!(
                "invalid params ({:?}{field}) at line {} column {}",
                e.classify(),
                e.line(),
                e.column()
            ),
        )
    })
}

/// Lấy `missing field `x`` / `unknown field `x`` từ thông báo serde. Chỉ nhận đúng hai dạng này
/// (chỉ chứa tên field của schema, không chứa giá trị người dùng); dạng khác trả `None`.
pub fn missing_field(msg: &str) -> Option<&str> {
    let rest = msg
        .strip_prefix("missing field `")
        .or_else(|| msg.strip_prefix("unknown field `"))?;
    // Tên field nằm tới dấu backtick kế tiếp; ký tự lạ thì bỏ để không lọt giá trị tuỳ ý.
    let name = &rest[..rest.find('`')?];
    name.chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '_')
        .then_some(name)
}

/// Thân chung của `s3b_call`: bọc `catch_unwind`, kiểm con trỏ, copy request, gọi `handler`,
/// trả buffer response cho Go. Trả 0 khi `out` chứa JSON response (cả khi lỗi nghiệp vụ); khác 0
/// khi tham số là con trỏ null hoặc có panic. Buffer trả về chỉ giải phóng bằng [`free`].
///
/// # Safety
/// `req_ptr` trỏ tới `req_len` byte đọc được; `out_ptr` và `out_len` trỏ tới ô ghi được.
pub unsafe fn call(
    req_ptr: *const u8,
    req_len: usize,
    out_ptr: *mut *mut u8,
    out_len: *mut usize,
    handler: fn(Vec<u8>) -> Vec<u8>,
) -> i32 {
    // `|| { ... }` là closure (hàm ẩn danh); `return` bên trong chỉ thoát closure, không thoát hàm ngoài.
    catch_unwind(|| {
        if req_ptr.is_null() || out_ptr.is_null() || out_len.is_null() {
            return ERR_ARG;
        }
        // SAFETY: caller đảm bảo `req_ptr` đọc được `req_len` byte trong suốt lời gọi; ta copy ngay
        // nên không giữ con trỏ của Go sau khi hàm trả về.
        let req = unsafe { slice::from_raw_parts(req_ptr, req_len) }.to_vec();
        // `Box<[u8]>` là mảng byte nằm trên heap có chủ sở hữu duy nhất (ownership).
        let out: Box<[u8]> = handler(req).into_boxed_slice();
        let len = out.len();
        // `into_raw` bỏ quyền sở hữu: Rust không tự giải phóng nữa, Go giữ tới khi `s3b_free(ptr, len)`.
        let ptr = Box::into_raw(out).cast::<u8>();
        // SAFETY: `out_ptr` và `out_len` không null và ghi được theo hợp đồng.
        unsafe {
            *out_ptr = ptr;
            *out_len = len;
        }
        OK
    })
    .unwrap_or(ERR_PANIC)
}

/// Thân chung của `s3b_free`: giải phóng buffer do [`call`] cấp.
///
/// # Safety
/// `ptr`/`len` đúng là cặp `out_ptr`/`out_len` mà `call` đã trả và chưa được giải phóng.
pub unsafe fn free(ptr: *mut u8, len: usize) {
    if ptr.is_null() {
        return;
    }
    let _ = catch_unwind(|| {
        // SAFETY: theo hợp đồng, `ptr` và `len` là của một `Box<[u8]>` do `call` tạo.
        drop(unsafe { Box::from_raw(ptr::slice_from_raw_parts_mut(ptr, len)) });
    });
}

#[cfg(test)]
#[path = "../tests/unit/lib.rs"]
mod tests;
