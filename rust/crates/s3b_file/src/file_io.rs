//! Đọc/ghi file trên đĩa cho `readFile`, `writeFile`, `statFiles`.
//!
//! Vị trí trong luồng: `dispatch` -> `file_io` (file này) -> `text` (giải mã/mã hoá).
//! Lỗi `message` chỉ là mô tả lỗi hệ điều hành, không bao giờ chứa nội dung file.

use crate::protocol::{
    ACCESS_DENIED, ApiError, ApiResult, ConflictReason, FILE_NOT_FOUND, FILE_TOO_LARGE, FileStat,
    IO_ERROR, MAX_READ_BYTES, NOT_A_FILE, ReadFileParams, ReadFileResult, StatFilesParams,
    StatFilesResult, WriteFileParams, WriteFileResult,
};
use crate::text::{self, Encoded};
use std::fs::{self, Metadata};
use std::io::{ErrorKind, Read};
use std::time::UNIX_EPOCH;

/// Đổi lỗi I/O thành mã lỗi ổn định.
fn io_error(e: &std::io::Error) -> ApiError {
    let code = match e.kind() {
        ErrorKind::NotFound => FILE_NOT_FOUND,
        ErrorKind::PermissionDenied => ACCESS_DENIED,
        _ => IO_ERROR,
    };
    ApiError::new(code, e.to_string())
}

/// Dấu hiệu phiên bản file: `"<mtime nanosecond kể từ UNIX epoch>:<kích thước>"`.
fn stamp(meta: &Metadata) -> String {
    let nanos = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map_or(0, |d| d.as_nanos());
    format!("{nanos}:{}", meta.len())
}

/// Đọc và giải mã file (tối đa 10 MiB).
pub fn read_file(p: ReadFileParams) -> ApiResult<ReadFileResult> {
    // Kiểm `metadata` trước `File::open`: Windows mở thư mục bằng `File::open` báo PermissionDenied.
    let meta = fs::metadata(&p.path).map_err(|e| io_error(&e))?;
    if !meta.is_file() {
        return Err(ApiError::new(NOT_A_FILE, "path is not a regular file"));
    }
    if meta.len() > MAX_READ_BYTES {
        return Err(ApiError::new(
            FILE_TOO_LARGE,
            format!("file is {} bytes, limit is {MAX_READ_BYTES}", meta.len()),
        ));
    }
    let mut bytes = Vec::with_capacity(meta.len() as usize);
    // `take` chặn file bị ghi thêm giữa `metadata` và lúc đọc.
    fs::File::open(&p.path)
        .and_then(|f| f.take(MAX_READ_BYTES + 1).read_to_end(&mut bytes))
        .map_err(|e| io_error(&e))?;
    if bytes.len() as u64 > MAX_READ_BYTES {
        return Err(ApiError::new(
            FILE_TOO_LARGE,
            format!("file is more than {MAX_READ_BYTES} bytes"),
        ));
    }
    let d = text::decode(&bytes, p.encoding.as_deref())?;
    Ok(ReadFileResult {
        content: d.content,
        encoding: d.encoding.name(),
        bom: d.bom,
        eol: d.eol,
        malformed: d.malformed,
        stamp: stamp(&meta),
    })
}

/// Mã hoá rồi ghi file. Không chạm đĩa khi `unmappable` hoặc `conflict`.
pub fn write_file(p: WriteFileParams) -> ApiResult<WriteFileResult> {
    let bytes = match text::encode(&p.content, &p.encoding, p.bom, p.eol)? {
        Encoded::Bytes(b) => b,
        Encoded::Unmappable { ch, line } => {
            return Ok(WriteFileResult::Unmappable {
                char: ch.to_string(),
                line,
            });
        }
    };
    let current = fs::metadata(&p.path);
    if let Ok(meta) = &current
        && !meta.is_file()
    {
        return Err(ApiError::new(NOT_A_FILE, "path is not a regular file"));
    }
    if !p.force
        && let Some(expected) = &p.expected_stamp
    {
        match &current {
            Err(e) if e.kind() == ErrorKind::NotFound => {
                return Ok(WriteFileResult::Conflict {
                    reason: ConflictReason::Deleted,
                });
            }
            Ok(meta) if stamp(meta) != *expected => {
                return Ok(WriteFileResult::Conflict {
                    reason: ConflictReason::Modified,
                });
            }
            _ => {}
        }
    }
    // Ghi thẳng, không qua file tạm rồi rename (D7).
    fs::write(&p.path, bytes).map_err(|e| io_error(&e))?;
    let meta = fs::metadata(&p.path).map_err(|e| io_error(&e))?;
    Ok(WriteFileResult::Saved {
        stamp: stamp(&meta),
    })
}

/// Cho mỗi đường dẫn biết có phải file thường đang tồn tại không, giữ nguyên thứ tự.
pub fn stat_files(p: StatFilesParams) -> StatFilesResult {
    let files = p
        .paths
        .into_iter()
        .map(|path| {
            let exists = fs::metadata(&path).is_ok_and(|m| m.is_file());
            FileStat { path, exists }
        })
        .collect();
    StatFilesResult { files }
}

#[cfg(test)]
#[path = "../tests/unit/file_io.rs"]
mod tests;
