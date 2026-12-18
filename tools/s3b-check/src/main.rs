//! s3b-check: công cụ cho agent của S3Browser.
//! - `verify`: chạy song song build/lint/test/coverage (FE theo dòng đã đổi) và các kiểm tra tĩnh của verifier, in một bảng.
//! - `review-pack`: gom diff, symbol bị đổi, nơi gọi và convention cần đọc thành một file cho code-reviewer.
//!
//! Output đầy đủ của từng lệnh ghi ra thư mục tạm; stdout chỉ in phần agent cần đọc.

mod checks;
mod git;
mod jobs;
mod review;
mod verify;

use std::process::ExitCode;

const USAGE: &str = "\
Cách dùng (chạy ở bất kỳ đâu trong repo):
  s3b-check verify [--only rust,go,fe] [--include <file>[,<file>]] [--require-db] [--skip-tests]
      --only        chỉ chạy các lớp này (mặc định: lớp có file đổi)
      --include     thêm file FE vào --coverage.include (ngoài file production đã đổi; file không đổi tính cả file)
      --require-db  đặt S3B_REQUIRE_DB=1 cho cargo test (khi Docker test-env đang chạy)
      --skip-tests  bỏ cargo test, go test và vitest (agent code tự kiểm build/lint/type nhanh)
  s3b-check review-pack [--context <n>] [--max-callers <n>]
      --context     số dòng ngữ cảnh quanh hunk (mặc định 30)
      --max-callers số dòng nơi gọi tối đa mỗi symbol (mặc định 12)
Exit: 0 đạt, 1 có mục FAIL, 2 lỗi dùng tool.";

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let result = match args.first().map(String::as_str) {
        Some("verify") => verify::run(&args[1..]),
        Some("review-pack") => review::run(&args[1..]),
        _ => {
            eprintln!("{USAGE}");
            return ExitCode::from(2);
        }
    };
    match result {
        Ok(true) => ExitCode::SUCCESS,
        Ok(false) => ExitCode::from(1),
        Err(e) => {
            eprintln!("s3b-check: {e}\n\n{USAGE}");
            ExitCode::from(2)
        }
    }
}

/// Đọc cờ dạng `--name value`; value có thể là danh sách cách nhau bằng dấu phẩy, cờ được lặp lại.
pub fn flag_values(args: &[String], name: &str) -> Result<Vec<String>, String> {
    let mut out = Vec::new();
    let mut it = args.iter();
    while let Some(a) = it.next() {
        if a == name {
            let v = it.next().ok_or_else(|| format!("{name} thiếu giá trị"))?;
            out.extend(v.split(',').map(str::trim).filter(|s| !s.is_empty()).map(String::from));
        }
    }
    Ok(out)
}

/// Đọc cờ số; không có thì trả `default`.
pub fn flag_usize(args: &[String], name: &str, default: usize) -> Result<usize, String> {
    match flag_values(args, name)?.last() {
        Some(v) => v.parse().map_err(|_| format!("{name} phải là số: {v}")),
        None => Ok(default),
    }
}

/// Báo cờ lạ để agent gõ sai không bị chạy âm thầm với cấu hình mặc định.
pub fn reject_unknown(args: &[String], known_value: &[&str], known_bool: &[&str]) -> Result<(), String> {
    let mut it = args.iter();
    while let Some(a) = it.next() {
        if known_value.contains(&a.as_str()) {
            it.next();
        } else if !known_bool.contains(&a.as_str()) {
            return Err(format!("tham số lạ: {a}"));
        }
    }
    Ok(())
}

/// Thư mục tạm của tool (ngoài repo, theo luật không ghi output vào `sprints/`).
pub fn temp_dir() -> Result<std::path::PathBuf, String> {
    let dir = std::env::temp_dir().join("s3b-check");
    std::fs::create_dir_all(&dir).map_err(|e| format!("tạo {}: {e}", dir.display()))?;
    Ok(dir)
}
