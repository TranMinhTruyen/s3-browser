//! `e2e`: chạy Playwright chế độ server (`frontend/playwright.config.ts`) với mặc định gọn và in một bảng theo case.
//! - Lệnh cố định (reporter JSON, không log debug), để quyền `s3b-check` trong `settings.json` không thành đường
//!   chạy lệnh tuỳ ý và agent không tự đặt lệnh chậm (timeout dài, `DEBUG=pw:api`, chạy lại cả bộ).
//! - Secret lấy từ `test-env/.env.e2e` (`E2E_*=...`, không commit), không bao giờ nằm trên dòng lệnh hay trong output.
//! - Có watchdog: quá `--global-timeout` + 90 giây thì tắt cây tiến trình Playwright.
//! - App máy chủ do tool tự mở (`e2e_app`): bỏ chép khi build không đổi, `--keep` giữ app cho lần chạy lại.

use std::fs::File;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::time::{Duration, Instant};

use serde_json::Value;

use crate::desktop::{inside_repo, playwright};
use crate::e2e_app::{self as app, SERVER_EXE, State};
use crate::{flag_usize, flag_values, git::git, reject_unknown, temp_dir};

/// Số dòng case tối đa trong bảng; case FAIL luôn được in trước.
const MAX_ROWS: usize = 40;
/// Giới hạn timeout mỗi test (giây): tăng timeout không sửa được case treo, chỉ làm mỗi lần chờ lâu hơn.
const MAX_TEST_TIMEOUT: usize = 120;
const DEFAULT_GLOBAL: usize = 900;
const MAX_GLOBAL: usize = 1800;
/// Số ký tự tối đa của một dòng lỗi hay dòng log trong bảng.
const CUT: usize = 160;

type Row = (String, bool, String);

pub fn run(args: &[String]) -> Result<bool, String> {
    reject_unknown(
        args,
        &["--e2e-dir", "--grep", "--max-failures", "--timeout", "--global-timeout"],
        &["--api-log", "--kill-stale", "--keep", "--stop"],
    )?;
    let has = |f: &str| args.iter().any(|a| a == f);
    let root = PathBuf::from(git(Path::new("."), &["rev-parse", "--show-toplevel"])?.trim());
    let root = root.canonicalize().map_err(|e| format!("gốc repo: {e}"))?;
    let dir = app::app_dir(&root);
    if has("--stop") {
        return Ok(stop_kept(&dir));
    }
    let grep_arg = flag_values(args, "--grep")?.pop();
    if (has("--api-log") || has("--keep")) && grep_arg.is_none() {
        return Err("--api-log và --keep chỉ dùng kèm --grep (vòng sửa một case)".into());
    }
    let run = Run {
        opts: Options::parse(args, grep_arg.is_some())?,
        grep: grep_arg,
        e2e_dir: flag_values(args, "--e2e-dir")?.pop().map(|d| inside_repo(&root, &d)).transpose()?,
        api_log: has("--api-log"),
        port: std::env::var("E2E_PORT").ok().and_then(|p| p.parse().ok()).unwrap_or(8299),
        env: std::fs::read_to_string(root.join("test-env/.env.e2e")).map(|t| parse_env(&t)).unwrap_or_default(),
        log_dir: temp_dir()?.join("e2e"),
    };
    let _ = std::fs::remove_dir_all(&run.log_dir);
    std::fs::create_dir_all(&run.log_dir).map_err(|e| e.to_string())?;

    let mut rows: Vec<Row> = Vec::new();
    let Some(state) = open_app(&root, &dir, run.port, has("--keep"), has("--kill-stale"), &mut rows) else {
        print_report(&run.log_dir, &rows, &Summary::default(), &[], false);
        return Ok(false);
    };
    let result = run.playwright(&root, &mut rows);
    close_app(&dir, &state, has("--keep"), &mut rows);
    let (finished, summary, cases) = result?;
    let ok = finished && rows.iter().all(|r| r.1) && summary.unexpected == 0 && summary.total() > 0;
    print_report(&run.log_dir, &rows, &summary, &cases, ok);
    Ok(ok)
}

/// Mở app (hoặc dùng lại app `--keep` đúng bản build); `None` khi không mở được, lý do nằm trong `rows`.
fn open_app(root: &Path, dir: &Path, port: u16, keep: bool, kill_stale: bool, rows: &mut Vec<Row>) -> Option<State> {
    let missing = app::missing_build(root);
    if !missing.is_empty() {
        rows.push((
            "Build".into(),
            false,
            format!("thiếu {}; chạy `bun run --cwd frontend e2e:build`", missing.join(", ")),
        ));
        return None;
    }
    let files = app::build_files(root);
    let hash = match app::build_hash(&files) {
        Ok(h) => h,
        Err(e) => {
            rows.push(("Build".into(), false, e));
            return None;
        }
    };
    let mut note = String::new();
    if let Some(old) = app::read_state(dir).filter(|s| app::alive(s.pid)) {
        if keep && old.hash == hash && old.port == port && app::port_busy(port) {
            rows.push(("App".into(), true, format!("dùng lại app đang giữ, pid {}", old.pid)));
            return Some(old);
        }
        app::stop(old.pid);
        app::wait_port_free(old.port, Duration::from_secs(10));
        note = format!(
            "đã tắt app cũ pid {} ({}); ",
            old.pid,
            if old.hash == hash { "không --keep" } else { "build đổi" }
        );
    }
    app::clear_state(dir);
    if app::port_busy(port) {
        let freed = kill_stale && app::kill_orphans() && {
            std::thread::sleep(Duration::from_secs(1));
            !app::port_busy(port)
        };
        if !freed {
            let hint = if kill_stale {
                "vẫn bận sau khi tắt"
            } else {
                "đang bận; chạy lại với --kill-stale nếu là"
            };
            rows.push(("Cổng app".into(), false, format!("{note}cổng {port} {hint} {SERVER_EXE} chạy ngầm")));
            return None;
        }
        note.push_str("đã tắt app mồ côi; ");
    }
    let start = Instant::now();
    let opened = app::sync_build(dir, &files, &hash).and_then(|copied| {
        app::clean_data(dir)?;
        note.push_str(if copied { "đã chép bản build mới" } else { "bỏ qua chép (build không đổi)" });
        app::spawn(dir, port)
    });
    match opened {
        Ok(pid) => {
            let state = State { pid, port, hash };
            if let Err(e) = app::write_state(dir, &state) {
                app::stop(pid);
                rows.push(("Mở app".into(), false, e));
                return None;
            }
            rows.push(("Mở app".into(), true, format!("pid {pid}, {:.0}s, {note}", start.elapsed().as_secs_f32())));
            Some(state)
        }
        Err(e) => {
            rows.push(("Mở app".into(), false, format!("{note}; {e}")));
            None
        }
    }
}

/// Không `--keep`: tắt đúng pid đã mở. `--keep`: để app chạy cho lần chạy lại sau.
fn close_app(dir: &Path, state: &State, keep: bool, rows: &mut Vec<Row>) {
    if keep {
        rows.push(("Giữ app".into(), true, format!("pid {}; tắt bằng `s3b-check e2e --stop`", state.pid)));
    } else {
        app::stop(state.pid);
        app::clear_state(dir);
        rows.push(("Tắt app".into(), !app::alive(state.pid), format!("pid {}", state.pid)));
    }
}

/// `--stop`: tắt app `--keep` theo pid trong file trạng thái (không tắt tiến trình nào khác).
fn stop_kept(dir: &Path) -> bool {
    match app::read_state(dir) {
        Some(s) if app::alive(s.pid) => {
            app::stop(s.pid);
            app::clear_state(dir);
            let ok = !app::alive(s.pid);
            println!("{} app pid {}", if ok { "Đã tắt" } else { "Không tắt được" }, s.pid);
            ok
        }
        _ => {
            app::clear_state(dir);
            println!("Không có app nào đang giữ");
            true
        }
    }
}

struct Run {
    opts: Options,
    grep: Option<String>,
    e2e_dir: Option<PathBuf>,
    api_log: bool,
    port: u16,
    env: Vec<(String, String)>,
    log_dir: PathBuf,
}

impl Run {
    /// Chạy Playwright (dùng lại app tool đã mở qua `E2E_REUSE=1`), đọc báo cáo JSON.
    fn playwright(&self, root: &Path, rows: &mut Vec<Row>) -> Result<(bool, Summary, Vec<Case>), String> {
        let start = Instant::now();
        let report = self.log_dir.join("report.json");
        let log = self.log_dir.join("test.txt");
        let mut cmd = Command::new(playwright(root));
        cmd.args(self.opts.cli_args(self.grep.as_deref()))
            .current_dir(root.join("frontend"))
            .envs(self.env.iter().filter(|(k, _)| std::env::var_os(k).is_none()).map(|(k, v)| (k, v)))
            .envs([("NO_COLOR", "1"), ("FORCE_COLOR", "0"), ("E2E_REUSE", "1")])
            .env("E2E_PORT", self.port.to_string())
            .env_remove("DEBUG")
            .stdin(Stdio::null())
            .stdout(File::create(&report).map_err(|e| e.to_string())?)
            .stderr(File::create(&log).map_err(|e| e.to_string())?);
        if let Some(d) = &self.e2e_dir {
            cmd.env("E2E_DIR", d);
        }
        if self.api_log {
            cmd.env("DEBUG", "pw:api");
        }
        let child =
            cmd.spawn().map_err(|e| format!("không chạy được Playwright ({}): {e}", playwright(root).display()))?;
        let deadline = Duration::from_secs(self.opts.global as u64 + 90);
        let finished = wait_or_kill(child, deadline)?;
        let env_note = if self.env.is_empty() {
            "không có test-env/.env.e2e".into()
        } else {
            format!("{} biến từ test-env/.env.e2e", self.env.len())
        };
        rows.push(("Env".into(), true, env_note));
        if !finished {
            rows.push(("Hết giờ".into(), false, format!("quá {}s, đã tắt Playwright", deadline.as_secs())));
        }
        let log_text = std::fs::read_to_string(&log).unwrap_or_default();
        let (summary, cases) =
            match std::fs::read_to_string(&report).ok().and_then(|t| serde_json::from_str::<Value>(&t).ok()) {
                Some(v) => parse_report(&v),
                None => {
                    let tail = tail_lines(&log_text, &["Error", "error"], 3).join(" / ");
                    rows.push(("Báo cáo".into(), false, format!("không đọc được JSON của Playwright. {tail}")));
                    (Summary::default(), Vec::new())
                }
            };
        rows.extend(summary.errors.iter().map(|e| ("Lỗi chạy".to_string(), false, e.clone())));
        if summary.total() == 0 && summary.errors.is_empty() && finished {
            rows.push(("Case".into(), false, "không có test nào chạy (sai --grep hay --e2e-dir?)".into()));
        }
        if self.api_log {
            rows.push(("pw:api (12 dòng cuối)".into(), true, tail_lines(&log_text, &["pw:api"], 12).join(" / ")));
        }
        Ok((finished, Summary { secs: start.elapsed().as_secs_f32(), ..summary }, cases))
    }
}

struct Options {
    max_failures: usize,
    timeout: Option<usize>,
    global: usize,
}

impl Options {
    /// `--max-failures` mặc định 1 khi có `--grep` (vòng sửa), 0 (chạy hết) khi chạy cả bộ.
    fn parse(args: &[String], has_grep: bool) -> Result<Self, String> {
        let max_failures = flag_usize(args, "--max-failures", usize::from(has_grep))?;
        let timeout = match flag_values(args, "--timeout")?.last() {
            Some(_) => Some(flag_usize(args, "--timeout", 0)?),
            None => None,
        };
        if let Some(t) = timeout
            && !(1..=MAX_TEST_TIMEOUT).contains(&t)
        {
            return Err(format!("--timeout phải từ 1 tới {MAX_TEST_TIMEOUT} giây"));
        }
        let global = flag_usize(args, "--global-timeout", DEFAULT_GLOBAL)?;
        if !(30..=MAX_GLOBAL).contains(&global) {
            return Err(format!("--global-timeout phải từ 30 tới {MAX_GLOBAL} giây"));
        }
        Ok(Self { max_failures, timeout, global })
    }

    fn cli_args(&self, grep_arg: Option<&str>) -> Vec<String> {
        let mut a: Vec<String> = ["test", "-c", "playwright.config.ts", "--reporter=json"].map(String::from).into();
        if let Some(g) = grep_arg {
            a.extend(["--grep".into(), g.to_string()]);
        }
        if self.max_failures > 0 {
            a.push(format!("--max-failures={}", self.max_failures));
        }
        if let Some(t) = self.timeout {
            a.push(format!("--timeout={}", t * 1000));
        }
        a.push(format!("--global-timeout={}", self.global * 1000));
        a
    }
}

/// Đọc `KEY=VALUE`; chỉ nhận key `E2E_*`, bỏ dòng trống, `#`, `export ` và dấu nháy bao ngoài.
fn parse_env(text: &str) -> Vec<(String, String)> {
    text.lines()
        .map(str::trim)
        .filter(|l| !l.is_empty() && !l.starts_with('#'))
        .filter_map(|l| {
            let l = l.strip_prefix("export ").unwrap_or(l);
            let (k, v) = l.split_once('=')?;
            let k = k.trim();
            let v = v.trim();
            let v = v
                .strip_prefix('"')
                .and_then(|s| s.strip_suffix('"'))
                .or_else(|| v.strip_prefix('\'').and_then(|s| s.strip_suffix('\'')))
                .unwrap_or(v);
            let valid =
                k.starts_with("E2E_") && k.chars().all(|c| c.is_ascii_uppercase() || c.is_ascii_digit() || c == '_');
            valid.then(|| (k.to_string(), v.to_string()))
        })
        .collect()
}

/// Chờ Playwright xong; quá hạn thì tắt cả cây tiến trình của nó.
fn wait_or_kill(mut child: Child, deadline: Duration) -> Result<bool, String> {
    let start = Instant::now();
    loop {
        if child.try_wait().map_err(|e| e.to_string())?.is_some() {
            return Ok(true);
        }
        if start.elapsed() >= deadline {
            if cfg!(windows) {
                let _ = Command::new("taskkill")
                    .args(["/PID", &child.id().to_string(), "/T", "/F"])
                    .stdout(Stdio::null())
                    .stderr(Stdio::null())
                    .status();
            }
            let _ = child.kill();
            let _ = child.wait();
            return Ok(false);
        }
        std::thread::sleep(Duration::from_millis(500));
    }
}

#[derive(Default)]
struct Summary {
    expected: u64,
    unexpected: u64,
    flaky: u64,
    skipped: u64,
    secs: f32,
    errors: Vec<String>,
}

impl Summary {
    fn total(&self) -> u64 {
        self.expected + self.unexpected + self.flaky + self.skipped
    }
}

#[derive(Debug, PartialEq)]
struct Case {
    title: String,
    status: &'static str,
    secs: f32,
    error: String,
    file: String,
}

/// Đọc báo cáo JSON của Playwright: thống kê, lỗi toàn cục và mỗi test một dòng.
fn parse_report(v: &Value) -> (Summary, Vec<Case>) {
    let stat = |k: &str| v["stats"][k].as_u64().unwrap_or(0);
    let errors = v["errors"]
        .as_array()
        .map(|a| a.iter().map(|e| first_line(e["message"].as_str().unwrap_or(""))).filter(|s| !s.is_empty()).collect())
        .unwrap_or_default();
    let summary = Summary {
        expected: stat("expected"),
        unexpected: stat("unexpected"),
        flaky: stat("flaky"),
        skipped: stat("skipped"),
        secs: 0.0,
        errors,
    };
    let mut cases = Vec::new();
    if let Some(suites) = v["suites"].as_array() {
        for s in suites {
            collect(s, &[], &mut cases);
        }
    }
    (summary, cases)
}

fn collect(suite: &Value, path: &[String], out: &mut Vec<Case>) {
    let mut path = path.to_vec();
    // Suite gốc là file: bỏ tên file khỏi tiêu đề, mã case nằm ở tên test.
    if suite["file"].as_str() != suite["title"].as_str()
        && let Some(t) = suite["title"].as_str().filter(|t| !t.is_empty())
    {
        path.push(t.to_string());
    }
    for spec in suite["specs"].as_array().into_iter().flatten() {
        let mut title = path.clone();
        title.push(spec["title"].as_str().unwrap_or("?").to_string());
        for test in spec["tests"].as_array().into_iter().flatten() {
            let results = test["results"].as_array().cloned().unwrap_or_default();
            let last = results.last().cloned().unwrap_or(Value::Null);
            let secs = results.iter().map(|r| r["duration"].as_f64().unwrap_or(0.0)).sum::<f64>() as f32 / 1000.0;
            let error = last["errors"]
                .as_array()
                .and_then(|e| e.first())
                .map(|e| first_line(e["message"].as_str().unwrap_or("")))
                .or_else(|| last["error"]["message"].as_str().map(first_line))
                .unwrap_or_default();
            let attachments = last["attachments"].as_array().cloned().unwrap_or_default();
            let pick = |name: &str| {
                attachments
                    .iter()
                    .find(|a| a["name"].as_str() == Some(name))
                    .and_then(|a| a["path"].as_str())
                    .map(String::from)
            };
            let status = match test["status"].as_str() {
                Some("expected") => "PASS",
                Some("unexpected") => "FAIL",
                Some("flaky") => "FLAKY",
                _ => "SKIP",
            };
            let file = if status == "PASS" {
                String::new()
            } else {
                pick("error-context").or_else(|| pick("screenshot")).unwrap_or_default()
            };
            out.push(Case { title: title.join(" › "), status, secs, error, file });
        }
    }
    for child in suite["suites"].as_array().into_iter().flatten() {
        collect(child, &path, out);
    }
}

/// Dòng đầu có chữ của thông báo lỗi, bỏ mã màu, cắt ngắn.
fn first_line(msg: &str) -> String {
    let clean = strip_ansi(msg);
    let line = clean.lines().map(str::trim).find(|l| !l.is_empty()).unwrap_or("");
    cut(line)
}

fn cut(s: &str) -> String {
    if s.chars().count() <= CUT { s.to_string() } else { format!("{}…", s.chars().take(CUT).collect::<String>()) }
}

fn strip_ansi(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut chars = s.chars();
    while let Some(c) = chars.next() {
        if c == '\u{1b}' {
            for c2 in chars.by_ref() {
                if c2.is_ascii_alphabetic() {
                    break;
                }
            }
        } else {
            out.push(c);
        }
    }
    out
}

/// `n` dòng cuối khớp một mẫu, đã cắt ngắn.
fn tail_lines(text: &str, patterns: &[&str], n: usize) -> Vec<String> {
    let hits: Vec<&str> = text.lines().filter(|l| patterns.iter().any(|p| l.contains(p))).collect();
    hits[hits.len().saturating_sub(n)..].iter().map(|l| cut(strip_ansi(l).trim())).collect()
}

fn print_report(log_dir: &Path, rows: &[(String, bool, String)], s: &Summary, cases: &[Case], ok: bool) {
    println!("## Kết quả s3b-check e2e\n");
    println!("- Log: {} (report.json, test.txt); trace và ảnh lỗi ở frontend/e2e/.run/results/", log_dir.display());
    println!(
        "- ĐẠT {}, KHÔNG ĐẠT {}, flaky {}, bỏ qua {}, {:.0}s\n",
        s.expected, s.unexpected, s.flaky, s.skipped, s.secs
    );
    if !rows.is_empty() {
        println!("| Bước | Kết quả | Ghi chú |\n|---|---|---|");
        for (label, pass, note) in rows {
            println!("| {label} | {} | {} |", if *pass { "PASS" } else { "FAIL" }, note.replace('|', "/"));
        }
        println!();
    }
    if !cases.is_empty() {
        let mut sorted: Vec<&Case> = cases.iter().filter(|c| c.status != "PASS").collect();
        sorted.extend(cases.iter().filter(|c| c.status == "PASS"));
        println!("| Case | Kết quả | Thời gian | Lỗi đầu | File lỗi |\n|---|---|---|---|---|");
        for c in sorted.iter().take(MAX_ROWS) {
            println!(
                "| {} | {} | {:.0}s | {} | {} |",
                c.title.replace('|', "/"),
                c.status,
                c.secs,
                c.error.replace('|', "/"),
                c.file
            );
        }
        if sorted.len() > MAX_ROWS {
            println!("\n… còn {} case PASS không in", sorted.len() - MAX_ROWS);
        }
    }
    println!("\nKết luận tool: {}", if ok { "ĐẠT" } else { "CÓ FAIL" });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn args(v: &[&str]) -> Vec<String> {
        v.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn defaults_depend_on_grep() {
        let full = Options::parse(&args(&[]), false).unwrap();
        assert_eq!(
            full.cli_args(None),
            args(&["test", "-c", "playwright.config.ts", "--reporter=json", "--global-timeout=900000"])
        );
        let one = Options::parse(&args(&["--grep", "VF-A-01"]), true).unwrap();
        assert_eq!(
            one.cli_args(Some("VF-A-01")),
            args(&[
                "test",
                "-c",
                "playwright.config.ts",
                "--reporter=json",
                "--grep",
                "VF-A-01",
                "--max-failures=1",
                "--global-timeout=900000"
            ])
        );
    }

    #[test]
    fn timeouts_are_capped() {
        assert!(Options::parse(&args(&["--timeout", "200"]), false).is_err());
        assert!(Options::parse(&args(&["--timeout", "0"]), false).is_err());
        assert!(Options::parse(&args(&["--global-timeout", "5000"]), false).is_err());
        let o = Options::parse(&args(&["--timeout", "90", "--max-failures", "3"]), false).unwrap();
        assert!(o.cli_args(None).contains(&"--timeout=90000".to_string()));
        assert!(o.cli_args(None).contains(&"--max-failures=3".to_string()));
    }

    #[test]
    fn env_file_keeps_only_e2e_keys() {
        let text = "# local\nE2E_S3_ENDPOINT=http://localhost:10010\nexport E2E_S3_ACCESS_KEY='ak'\n\
                    E2E_S3_SECRET_KEY=\"s=k\"\nPATH=/bad\ne2e_lower=x\nnot a line\n";
        assert_eq!(
            parse_env(text),
            vec![
                ("E2E_S3_ENDPOINT".into(), "http://localhost:10010".into()),
                ("E2E_S3_ACCESS_KEY".into(), "ak".into()),
                ("E2E_S3_SECRET_KEY".into(), "s=k".into()),
            ]
        );
    }

    #[test]
    fn report_rows_and_stats() {
        let v: Value = serde_json::from_str(
            r#"{"stats":{"expected":1,"unexpected":1,"flaky":0,"skipped":0},
                "errors":[{"message":"\u001b[31mError: Timed out waiting 60000ms from config.webServer.\u001b[39m\n  at x"}],
                "suites":[{"title":"s3.spec.ts","file":"s3.spec.ts","specs":[
                  {"title":"VF-A-01 tạo bucket","tests":[{"status":"expected","results":[{"duration":1500,"errors":[],"attachments":[]}]}]}
                ],"suites":[{"title":"upload","file":"s3.spec.ts","specs":[
                  {"title":"VF-A-02 kéo thả","tests":[{"status":"unexpected","results":[
                    {"duration":2000,"errors":[{"message":"\n\u001b[2mexpect(\u001b[22mlocator).toBeVisible() failed\nmore"}],
                     "attachments":[{"name":"screenshot","path":"/r/a.png"},{"name":"error-context","path":"/r/error-context.md"}]}]}]}
                ]}]}]}"#,
        )
        .unwrap();
        let (s, cases) = parse_report(&v);
        assert_eq!((s.expected, s.unexpected, s.total()), (1, 1, 2));
        assert_eq!(s.errors, vec!["Error: Timed out waiting 60000ms from config.webServer.".to_string()]);
        assert_eq!(
            cases[0],
            Case {
                title: "VF-A-01 tạo bucket".into(),
                status: "PASS",
                secs: 1.5,
                error: String::new(),
                file: String::new()
            }
        );
        assert_eq!(cases[1].title, "upload › VF-A-02 kéo thả");
        assert_eq!(cases[1].status, "FAIL");
        assert_eq!(cases[1].error, "expect(locator).toBeVisible() failed");
        assert_eq!(cases[1].file, "/r/error-context.md");
    }

    #[test]
    fn long_lines_are_cut() {
        let long = "x".repeat(400);
        assert_eq!(first_line(&long).chars().count(), CUT + 1);
        assert_eq!(tail_lines("pw:api a\nno\npw:api b\npw:api c", &["pw:api"], 2), vec!["pw:api b", "pw:api c"]);
    }
}
