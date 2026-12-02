//! Kiểu JSON trao đổi với Go (field camelCase) và mã lỗi của `s3b_file`.
//!
//! Vị trí trong luồng: `dispatch` parse `params` thành các kiểu `*Params` ở đây, `file_io` trả
//! các kiểu `*Result`. Hợp đồng chi tiết nằm ở plan sprint-20 mục 11.4.1.
//!
//! Khái niệm Rust: `#[derive(Deserialize)]`/`#[derive(Serialize)]` (serde) tự sinh code đọc/ghi
//! JSON, giống `json` tag của Go; `rename_all = "camelCase"` đổi `expected_stamp` thành `expectedStamp`.

use serde::{Deserialize, Serialize};

pub use s3b_ffi::{ApiError, ApiResult, INTERNAL, INVALID_REQUEST};

// Mã lỗi ổn định trả cho Go; Go map sang message `DBE<NNN>`.
pub const FILE_NOT_FOUND: &str = "fileNotFound";
pub const ACCESS_DENIED: &str = "accessDenied";
pub const NOT_A_FILE: &str = "notAFile";
pub const FILE_TOO_LARGE: &str = "fileTooLarge";
pub const IO_ERROR: &str = "ioError";

/// Kích thước file tối đa `readFile` chịu đọc (10 MiB).
pub const MAX_READ_BYTES: u64 = 10 * 1024 * 1024;

/// Kiểu xuống dòng của file: `lf` hoặc `crlf`.
#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Eol {
    Lf,
    Crlf,
}

/// Params của `readFile`; `encoding` vắng nghĩa là tự dò.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReadFileParams {
    pub path: String,
    #[serde(default)]
    pub encoding: Option<String>,
}

/// Kết quả `readFile`: `content` đã bỏ BOM và đổi mọi xuống dòng về `\n`.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReadFileResult {
    pub content: String,
    pub encoding: &'static str,
    pub bom: bool,
    pub eol: Eol,
    /// Có byte không giải mã được (đã thay bằng U+FFFD).
    pub malformed: bool,
    /// Chuỗi mờ `"<mtime nanos>:<size>"`; Go/FE chỉ lưu và gửi lại.
    pub stamp: String,
}

/// Params của `writeFile`; `expected_stamp` vắng thì không kiểm xung đột, `force` bỏ qua kiểm.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WriteFileParams {
    pub path: String,
    pub content: String,
    pub encoding: String,
    pub bom: bool,
    pub eol: Eol,
    #[serde(default)]
    pub expected_stamp: Option<String>,
    #[serde(default)]
    pub force: bool,
}

/// Lý do xung đột khi ghi.
#[derive(Serialize, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ConflictReason {
    Modified,
    Deleted,
}

/// Kết quả `writeFile`; `status` là thẻ phân biệt ba dạng.
#[derive(Serialize, Debug, PartialEq, Eq)]
#[serde(tag = "status", rename_all = "camelCase")]
pub enum WriteFileResult {
    Saved { stamp: String },
    Conflict { reason: ConflictReason },
    Unmappable { char: String, line: usize },
}

/// Params của `statFiles`.
#[derive(Deserialize)]
pub struct StatFilesParams {
    pub paths: Vec<String>,
}

/// Một phần tử của `statFiles`.
#[derive(Serialize)]
pub struct FileStat {
    pub path: String,
    pub exists: bool,
}

/// Kết quả `statFiles`, cùng thứ tự với params.
#[derive(Serialize)]
pub struct StatFilesResult {
    pub files: Vec<FileStat>,
}
