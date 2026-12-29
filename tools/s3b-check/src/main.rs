//! s3b-check: công cụ cho agent của S3Browser.
//! - `verify`: chạy song song build/lint/test/coverage (FE theo dòng đã đổi) và các kiểm tra tĩnh của verifier, in một bảng.
//! - `review-pack`: gom diff, symbol bị đổi, nơi gọi và convention cần đọc thành một file cho code-reviewer.
//! - `e2e`: chạy Playwright chế độ server với mặc định gọn (secret từ `test-env/.env.e2e`), in bảng theo case.
//! - `bindings`: sinh Wails bindings, so khác biệt, kiểm import `@wails/...`, tsc (skill wails3-bindings).
//! - `env`: bật/tắt Docker test-env theo profile, chờ healthy, in bảng.
//! - `doctor`: kiểm công cụ và phiên bản một lần đầu sprint.
//! - `desktop`: mở bản desktop portable với cổng CDP của WebView2, chạy Playwright desktop, tắt đúng app đã mở.
//! - `hash`, `snapshot`: hash từng lớp và snapshot diff cho checkpoint, vòng review của orchestrator.
//! - `drop`: kéo thả file thật của Windows vào cửa sổ app (chỉ dời con trỏ, không bấm chuột).
//! - `guard`: hook PreToolUse ép luật TDD (agent code không sửa test, tester chỉ sửa test của lớp mình).
//! - `syntax`: hook PostToolUse báo lỗi cú pháp của file vừa ghi (Go, Rust, TS/JS) ngay cho agent.
//! - Crate UI Rust (egui, GPUI Kit, ngoài `rust/`): lớp `ui` của `verify`, `hash`; `guard` coi `<crate>/tests/` là test Rust.
//! - `recheck`: ghi file tín hiệu để extension `tools/vscode-ra-recheck` chạy lại flycheck của rust-analyzer.
//!
//! Output đầy đủ của từng lệnh ghi ra thư mục tạm; stdout chỉ in phần agent cần đọc.

mod bindings;
mod checks;
mod desktop;
mod doctor;
mod drop;
mod e2e;
mod e2e_app;
mod env;
mod git;
mod guard;
mod jobs;
mod layers;
mod recheck;
mod review;
mod syntax;
mod ui;
mod verify;

use std::process::ExitCode;

const USAGE: &str = "\
Cách dùng (chạy ở bất kỳ đâu trong repo):
  s3b-check verify [--only rust,go,fe,ui] [--include <file>[,<file>]] [--require-db] [--skip-tests]
      --only        chỉ chạy các lớp này (mặc định: lớp có file đổi); ui = crate UI Rust ngoài rust/ (có Cargo.toml)
      --include     thêm file FE vào --coverage.include (ngoài file production đã đổi; file không đổi tính cả file)
      --require-db  đặt S3B_REQUIRE_DB=1 cho cargo test (khi Docker test-env đang chạy)
      --skip-tests  bỏ cargo test, go test và vitest (agent code tự kiểm build/lint/type nhanh)
  s3b-check review-pack [--context <n>] [--max-callers <n>]
      --context     số dòng ngữ cảnh quanh hunk (mặc định 30)
      --max-callers số dòng nơi gọi tối đa mỗi symbol (mặc định 12)
  s3b-check e2e [--e2e-dir <thư mục>] [--grep <mẫu>] [--max-failures <n>] [--timeout <giây>] [--global-timeout <giây>] [--api-log] [--keep] [--kill-stale]
  s3b-check e2e --stop
      Chạy frontend/node_modules/.bin/playwright test -c playwright.config.ts --reporter=json (chế độ server), in bảng theo case
      --e2e-dir        thư mục spec trong repo (đặt E2E_DIR), ví dụ sprints/sprint-NN/verify/<slug>
      --grep           chỉ chạy case khớp mẫu; khi có, --max-failures mặc định 1 (cả bộ: 0 = chạy hết)
      --timeout        giây mỗi test (1-120; mặc định theo config, 60); --global-timeout giây cả lượt (30-1800, mặc định 900)
      --api-log        bật DEBUG=pw:api (chỉ kèm --grep), in 12 dòng cuối
      --keep           (kèm --grep) giữ app chạy sau lần chạy; lần sau dùng lại nếu build không đổi. --stop tắt app đó
      --kill-stale     cổng app bận vì S3Browser-server.exe còn chạy ngầm thì tắt nó trước
      App: tool tự chép exe+DLL vào frontend/e2e/.run/app (bỏ chép khi hash build không đổi), xoá dữ liệu app, mở app
      Secret: đọc E2E_*=... từ test-env/.env.e2e (không commit); biến đã có trong môi trường được giữ
  s3b-check bindings [--check] [--no-tsc]
      mặc định: go build ./..., sinh bindings (lệnh cố định của go.md), bảng file mới/xoá/sửa và export đổi,
      import @wails/... hỏng, tsc --noEmit. --check: không sinh, chỉ kiểm import và bindings cũ (file Go mới hơn)
  s3b-check env up --profile <s3,oidc,db,mssql> [--timeout <giây>] | env down [--profile ...] | env status [--profile ...]
      up: đã healthy thì bỏ qua, không thì chạy sh test-env/scripts/test-env.sh up (cert, up --wait, seed), in bảng
      down: docker compose down (giữ volume). --timeout mặc định 600 (lần đầu tải image lâu)
  s3b-check doctor [--no-docker]
      kiểm Go (so go.mod), golangci-lint, wails3, Rust + target msvc, bun, node_modules, Chromium của Playwright,
      Docker, graphify, s3b-check có cũ hơn mã nguồn; chạy song song, FAIL = sẽ hỏng giữa chừng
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
  s3b-check recheck
      ghi tools/vscode-ra-recheck/.signal để VS Code (có extension) chạy lại flycheck của rust-analyzer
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
        Some("e2e") => e2e::run(&args[1..]),
        Some("bindings") => bindings::run(&args[1..]),
        Some("env") => env::run(&args[1..]),
        Some("doctor") => doctor::run(&args[1..]),
        Some("desktop") => desktop::run(&args[1..]),
        Some("drop") => drop::run(&args[1..]),
        Some("hash") => layers::run_hash(&args[1..]),
        Some("snapshot") => layers::run_snapshot(&args[1..]),
        Some("recheck") => recheck::run(&args[1..]),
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
