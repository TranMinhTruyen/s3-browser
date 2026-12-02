//! Chọn xử lý theo `method`; mọi kết quả (kể cả lỗi) thành một buffer JSON response.
//!
//! Vị trí trong luồng: `ffi::s3b_call` -> `call` (file này) -> `route` -> `file_io`.
//! Đồng bộ hoàn toàn (không async): mỗi method chỉ đọc/ghi một file nhỏ.

use crate::file_io;
use crate::protocol::{
    ApiError, ApiResult, INVALID_REQUEST, ReadFileParams, StatFilesParams, WriteFileParams,
};
use s3b_ffi::{Request, error_response, ok_response, parse_params};

/// Gọi đúng handler theo `req.method`. `?` đẩy lỗi nghiệp vụ lên `call`.
fn route(req: &Request<'_>) -> ApiResult<Vec<u8>> {
    let raw = req.params;
    match req.method.as_str() {
        "readFile" => {
            let p: ReadFileParams = parse_params(raw)?;
            Ok(ok_response(&file_io::read_file(p)?))
        }
        "writeFile" => {
            let p: WriteFileParams = parse_params(raw)?;
            Ok(ok_response(&file_io::write_file(p)?))
        }
        "statFiles" => {
            let p: StatFilesParams = parse_params(raw)?;
            Ok(ok_response(&file_io::stat_files(p)))
        }
        _ => Err(ApiError::new(INVALID_REQUEST, "unknown method")),
    }
}

/// Điểm vào của DLL: parse request, chạy `route`, đóng gói response (thành công hoặc lỗi).
pub fn call(req: Vec<u8>) -> Vec<u8> {
    match serde_json::from_slice::<Request>(&req) {
        Ok(r) => route(&r).unwrap_or_else(|e| error_response(&e)),
        Err(e) => error_response(&ApiError::new(
            INVALID_REQUEST,
            format!("invalid request: {e}"),
        )),
    }
}
