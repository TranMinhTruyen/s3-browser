//! s3b-check: công cụ cho agent của S3Browser.
//! - `verify`: chạy song song build/lint/test/coverage (FE theo dòng đã đổi) và các kiểm tra tĩnh của verifier, in một bảng.
//! - `review-pack`: gom diff, symbol bị đổi, nơi gọi và convention cần đọc thành một file cho code-reviewer.
//! - `desktop`: mở bản desktop portable với cổng CDP của WebView2, chạy Playwright desktop, tắt đúng app đã mở.
//! - `hash`, `snapshot`: hash từng lớp và snapshot diff cho checkpoint, vòng review của orchestrator.
//! - `drop`: kéo thả file thật của Windows vào cửa sổ app (chỉ dời con trỏ, không bấm chuột).
//! - `guard`: hook PreToolUse ép luật TDD (agent code không sửa test, tester chỉ sửa test của lớp mình).
//! - `syntax`: hook PostToolUse báo lỗi cú pháp của file vừa ghi (Go, Rust, TS/JS) ngay cho agent.
//!
//! Output đầy đủ của từng lệnh ghi ra thư mục tạm; stdout chỉ in phần agent cần đọc.

mod checks;
mod desktop;
mod drop;
mod git;
mod guard;
mod jobs;
mod layers;
mod review;
mod syntax;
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
  s3b-check desktop --exe <exe> [--with <file>[,<file>]] [--e2e-dir <thư mục>] [--grep <mẫu>] [--port <n>] [--timeout <giây>] [--no-test]
      --exe         exe desktop portable vừa build, trong repo (dữ liệu nằm cạnh exe)
      --with        file trong repo chép kèm cạnh exe (ví dụ DLL)
      --e2e-dir     thư mục spec `*.desktop.spec.mts` trong repo (đặt E2E_DIR), ví dụ sprints/sprint-NN/verify/<slug>
      --grep        chỉ chạy test khớp mẫu (vòng sửa)
      --port        cổng CDP của WebView2 (mặc định 9300); --timeout giây chờ CDP (mặc định 30)
      --no-test     chỉ kiểm app mở được và có CDP
      Chạy frontend/node_modules/.bin/playwright test -c playwright.desktop.config.ts với E2E_CDP_URL,
      E2E_DESKTOP_PID, E2E_DESKTOP_PID_FILE; app chạy trong frontend/e2e/.run/desktop và bị tắt sau đó.
  s3b-check drop (--pid <n> | --pid-file <file>) --at <x>,<y> [--dpr <tỉ lệ>] --file <file> [--file <file>...]
      --at          điểm thả theo pixel CSS trong cửa sổ; --dpr = window.devicePixelRatio (mặc định 1)
  s3b-check hash
      in rust=<12 ký tự> go=… fe=… gotest=… fetest=… rusttest=… (diff chưa commit + file chưa track của từng lớp)
  s3b-check snapshot sprints/sprint-NN/logs/<slug>/review-<n>.diff
      ghi diff hiện tại (kể cả file chưa track, trừ sprints/, graphify-out/) cho vòng review
  s3b-check guard --role coder | --role tester --layer rust|go|fe
      hook PreToolUse (Edit|Write) trong frontmatter agent, đọc JSON từ stdin; exit 2 = chặn, lý do ra stderr
  s3b-check syntax
      hook PostToolUse (Edit|Write): kiểm cú pháp file vừa ghi (gofmt -e, parse Rust, biome); exit 2 = có lỗi, lỗi ra stderr
--base <ref> (với verify, review-pack, hash, snapshot): so với merge-base của <ref> và HEAD thay cho HEAD,
      dùng khi branch đã commit, ví dụ --base origin/SP-NN/release
Exit: 0 đạt, 1 có mục FAIL, 2 lỗi dùng tool.";

fn main() -> ExitCode {
    let mut args: Vec<String> = std::env::args().skip(1).collect();
    if matches!(args.first().map(String::as_str), Some("verify" | "review-pack" | "hash" | "snapshot")) {
        let set = take_base(&mut args).and_then(|b| b.map_or(Ok(()), |r| git::set_base(&r)));
        if let Err(e) = set {
            eprintln!("s3b-check: {e}\n\n{USAGE}");
            return ExitCode::from(2);
        }
    }
    let result = match args.first().map(String::as_str) {
        Some("verify") => verify::run(&args[1..]),
        Some("review-pack") => review::run(&args[1..]),
        Some("desktop") => desktop::run(&args[1..]),
        Some("drop") => drop::run(&args[1..]),
        Some("hash") => layers::run_hash(&args[1..]),
        Some("snapshot") => layers::run_snapshot(&args[1..]),
        Some("guard") => return guard::main(&args[1..]),
        Some("syntax") => return syntax::main(&args[1..]),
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

/// Gỡ `--base <ref>` khỏi tham số (cờ chung của các lệnh đọc diff), trả ref nếu có.
fn take_base(args: &mut Vec<String>) -> Result<Option<String>, String> {
    let Some(i) = args.iter().position(|a| a == "--base") else { return Ok(None) };
    let reference = args.get(i + 1).filter(|v| !v.starts_with("--")).cloned().ok_or("--base thiếu giá trị")?;
    args.drain(i..=i + 1);
    if args.iter().any(|a| a == "--base") {
        return Err("--base chỉ được đặt một lần".into());
    }
    Ok(Some(reference))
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

#[cfg(test)]
mod tests {
    use super::take_base;

    fn args(v: &[&str]) -> Vec<String> {
        v.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn base_flag_is_removed_from_args() {
        let mut a = args(&["verify", "--only", "fe", "--base", "origin/SP-22/release", "--skip-tests"]);
        assert_eq!(take_base(&mut a).unwrap().as_deref(), Some("origin/SP-22/release"));
        assert_eq!(a, args(&["verify", "--only", "fe", "--skip-tests"]));
    }

    #[test]
    fn base_flag_absent_or_bad() {
        let mut a = args(&["hash"]);
        assert_eq!(take_base(&mut a).unwrap(), None);
        assert!(take_base(&mut args(&["hash", "--base"])).is_err());
        assert!(take_base(&mut args(&["hash", "--base", "--only"])).is_err());
        assert!(take_base(&mut args(&["hash", "--base", "a", "--base", "b"])).is_err());
    }
}
