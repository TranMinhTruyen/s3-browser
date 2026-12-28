//! `desktop`: mở bản desktop portable của S3Browser (dữ liệu trống) với cổng CDP của WebView2,
//! chạy Playwright với `frontend/playwright.desktop.config.ts` (gắn vào app qua CDP), rồi tắt đúng tiến trình đã mở.
//! Exe, file kèm và thư mục test phải nằm trong repo; lệnh test cố định, để quyền `s3b-check` trong
//! `settings.json` không thành đường chạy lệnh tuỳ ý.

use std::fs::File;
use std::io::{Read, Write};
use std::net::{SocketAddr, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::time::{Duration, Instant};

use crate::{flag_usize, flag_values, git::git, jobs::grep, reject_unknown, temp_dir};

/// Mẫu dòng kết quả Playwright đưa vào báo cáo.
const TEST_LINES: &[&str] = &["passed", "failed", "flaky", "skipped", "✘", "Error:", "error:", "Timeout"];

pub fn run(args: &[String]) -> Result<bool, String> {
    reject_unknown(args, &["--exe", "--with", "--port", "--timeout", "--e2e-dir", "--grep"], &["--no-test"])?;
    let exe = flag_values(args, "--exe")?.pop().ok_or("thiếu --exe <exe desktop portable vừa build>")?;
    let with = flag_values(args, "--with")?;
    let port = flag_usize(args, "--port", 9300)?;
    let timeout = Duration::from_secs(flag_usize(args, "--timeout", 30)? as u64);
    let e2e_dir = flag_values(args, "--e2e-dir")?.pop();
    let grep_arg = flag_values(args, "--grep")?.pop();
    let no_test = args.iter().any(|a| a == "--no-test");
    let root = PathBuf::from(git(Path::new("."), &["rev-parse", "--show-toplevel"])?.trim());
    let root = root.canonicalize().map_err(|e| format!("gốc repo: {e}"))?;
    let dir = root.join("frontend/e2e/.run/desktop");
    let exe = inside_repo(&root, &exe)?;
    let with = with.iter().map(|w| inside_repo(&root, w)).collect::<Result<Vec<_>, _>>()?;
    let e2e_dir = e2e_dir.map(|d| inside_repo(&root, &d)).transpose()?;
    let exe_name = exe.file_name().and_then(|n| n.to_str()).ok_or("--exe không có tên file")?.to_string();

    let mut rows: Vec<(String, bool, f32, String)> = Vec::new();
    let log_dir = temp_dir()?.join("desktop");
    let _ = std::fs::remove_dir_all(&log_dir);
    std::fs::create_dir_all(&log_dir).map_err(|e| e.to_string())?;

    // Không đụng app thật của người dùng: một số app chỉ cho chạy một bản.
    if is_running(&exe_name)? {
        rows.push((
            "Mở app".into(),
            false,
            0.0,
            format!("{exe_name} đang chạy; hãy tắt app rồi chạy lại (tool không tắt hộ)"),
        ));
        print_report(&dir, &log_dir, &rows, false);
        return Ok(false);
    }

    let start = Instant::now();
    let app_exe = prepare(&dir, &exe, &with)?;
    let mut app = App::spawn(&app_exe, &dir, port, &log_dir)?;
    let pid_file = dir.join("app.pid");
    std::fs::write(&pid_file, app.pid().to_string()).map_err(|e| format!("ghi {}: {e}", pid_file.display()))?;
    rows.push((
        "Mở app".into(),
        true,
        start.elapsed().as_secs_f32(),
        format!("pid {}, {}", app.pid(), app_exe.display()),
    ));

    let start = Instant::now();
    let ready = wait_cdp(port as u16, timeout, &mut app.child);
    let ready_ok = ready.is_ok();
    rows.push((
        "CDP sẵn sàng".into(),
        ready_ok,
        start.elapsed().as_secs_f32(),
        ready.err().unwrap_or_else(|| format!("http://127.0.0.1:{port}")),
    ));

    let mut test_ok = true;
    if no_test {
        rows.push(("Test".into(), true, 0.0, "--no-test: chỉ kiểm app mở được".into()));
    } else if ready_ok {
        let start = Instant::now();
        let env = TestEnv { port, pid: app.pid(), pid_file: &pid_file, e2e_dir: e2e_dir.as_deref() };
        let (ok, note) = run_tests(&root, &env, grep_arg.as_deref(), &log_dir);
        test_ok = ok;
        rows.push(("Test".into(), ok, start.elapsed().as_secs_f32(), note));
    }

    let start = Instant::now();
    let stopped = app.stop();
    rows.push((
        "Tắt app".into(),
        stopped.is_ok(),
        start.elapsed().as_secs_f32(),
        stopped.err().unwrap_or_else(|| "đã tắt đúng pid tool mở".into()),
    ));
    let _ = std::fs::remove_file(&pid_file);

    let ok = rows.iter().all(|r| r.1) && test_ok;
    print_report(&dir, &log_dir, &rows, ok);
    Ok(ok)
}

/// Đường dẫn (tương đối với gốc repo hoặc tuyệt đối) phải có thật và nằm trong repo.
pub fn inside_repo(root: &Path, p: &str) -> Result<PathBuf, String> {
    let raw = PathBuf::from(p);
    let full = if raw.is_absolute() { raw } else { root.join(raw) };
    let full = full.canonicalize().map_err(|e| format!("{p}: {e}"))?;
    if full.starts_with(root) { Ok(full) } else { Err(format!("{p} nằm ngoài repo")) }
}

/// Chép exe và file kèm vào `<dir>/app` (xoá bản trước) để app chạy portable với dữ liệu trống.
fn prepare(dir: &Path, exe: &Path, with: &[PathBuf]) -> Result<PathBuf, String> {
    let app_dir = dir.join("app");
    if app_dir.exists() {
        std::fs::remove_dir_all(&app_dir).map_err(|e| format!("xoá {}: {e}", app_dir.display()))?;
    }
    std::fs::create_dir_all(&app_dir).map_err(|e| format!("tạo {}: {e}", app_dir.display()))?;
    let mut target = None;
    for src in std::iter::once(exe.to_path_buf()).chain(with.iter().cloned()) {
        let name = src.file_name().ok_or_else(|| format!("đường dẫn không có tên file: {}", src.display()))?;
        let dst = app_dir.join(name);
        std::fs::copy(&src, &dst).map_err(|e| format!("chép {}: {e}", src.display()))?;
        target.get_or_insert(dst);
    }
    target.ok_or_else(|| "không có exe".into())
}

struct App {
    child: Child,
    stopped: bool,
}

impl App {
    fn spawn(exe: &Path, dir: &Path, port: usize, log_dir: &Path) -> Result<Self, String> {
        let log = File::create(log_dir.join("app.txt")).map_err(|e| e.to_string())?;
        let err = log.try_clone().map_err(|e| e.to_string())?;
        let child = Command::new(exe)
            .current_dir(exe.parent().unwrap_or(dir))
            .env("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS", format!("--remote-debugging-port={port}"))
            .env("WEBVIEW2_USER_DATA_FOLDER", dir.join("webview2"))
            .stdin(Stdio::null())
            .stdout(log)
            .stderr(err)
            .spawn()
            .map_err(|e| format!("không mở được {}: {e}", exe.display()))?;
        Ok(Self { child, stopped: false })
    }

    fn pid(&self) -> u32 {
        self.child.id()
    }

    /// Chỉ tắt cây tiến trình của đúng pid tool đã mở (WebView2 chạy tiến trình con).
    fn stop(&mut self) -> Result<(), String> {
        self.stopped = true;
        if self.child.try_wait().map_err(|e| e.to_string())?.is_some() {
            return Ok(());
        }
        if cfg!(windows) {
            let _ = Command::new("taskkill")
                .args(["/PID", &self.pid().to_string(), "/T", "/F"])
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .status();
        }
        let _ = self.child.kill();
        self.child.wait().map(|_| ()).map_err(|e| format!("chờ app tắt: {e}"))
    }
}

impl Drop for App {
    /// Lỗi giữa chừng vẫn tắt app.
    fn drop(&mut self) {
        if !self.stopped {
            let _ = self.stop();
        }
    }
}

fn is_running(exe_name: &str) -> Result<bool, String> {
    let out = if cfg!(windows) {
        Command::new("tasklist").args(["/FI", &format!("IMAGENAME eq {exe_name}"), "/NH", "/FO", "CSV"]).output()
    } else {
        Command::new("pgrep").args(["-x", exe_name]).output()
    }
    .map_err(|e| format!("không kiểm được tiến trình đang chạy: {e}"))?;
    let text = String::from_utf8_lossy(&out.stdout).to_lowercase();
    Ok(if cfg!(windows) { text.contains(&format!("\"{}\"", exe_name.to_lowercase())) } else { out.status.success() })
}

/// Chờ `GET /json/version` trả 200; app thoát sớm hoặc hết giờ → lỗi.
fn wait_cdp(port: u16, timeout: Duration, child: &mut Child) -> Result<(), String> {
    let deadline = Instant::now() + timeout;
    loop {
        if let Some(status) = child.try_wait().map_err(|e| e.to_string())? {
            return Err(format!("app thoát sớm ({status}), xem log app.txt"));
        }
        if http_ok(port, "/json/version") {
            return Ok(());
        }
        if Instant::now() >= deadline {
            return Err(format!("không có CDP ở cổng {port} sau {}s; app có bật WebView2 không?", timeout.as_secs()));
        }
        std::thread::sleep(Duration::from_millis(250));
    }
}

fn http_ok(port: u16, path: &str) -> bool {
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    let Ok(mut s) = TcpStream::connect_timeout(&addr, Duration::from_millis(500)) else { return false };
    let _ = s.set_read_timeout(Some(Duration::from_secs(2)));
    if s.write_all(format!("GET {path} HTTP/1.0\r\nHost: 127.0.0.1\r\n\r\n").as_bytes()).is_err() {
        return false;
    }
    let mut head = [0u8; 16];
    let n = s.read(&mut head).unwrap_or(0);
    let head = String::from_utf8_lossy(&head[..n]);
    head.starts_with("HTTP/1.") && head.get(9..12) == Some("200")
}

struct TestEnv<'a> {
    port: usize,
    pid: u32,
    pid_file: &'a Path,
    e2e_dir: Option<&'a Path>,
}

/// Lệnh test cố định: Playwright của `frontend/` với config desktop.
pub fn playwright(root: &Path) -> PathBuf {
    let bin = if cfg!(windows) { "playwright.exe" } else { "playwright" };
    root.join("frontend/node_modules/.bin").join(bin)
}

/// Chạy Playwright trong `frontend/` với `E2E_CDP_URL`, `E2E_DESKTOP_PID(_FILE)`, `E2E_DIR`; output vào log.
fn run_tests(root: &Path, t: &TestEnv, grep_arg: Option<&str>, log_dir: &Path) -> (bool, String) {
    let log = log_dir.join("test.txt");
    let mut args = vec!["test".to_string(), "-c".into(), "playwright.desktop.config.ts".into()];
    if let Some(g) = grep_arg {
        args.extend(["--grep".into(), g.to_string()]);
    }
    let program = playwright(root);
    let status = File::create(&log).map_err(|e| e.to_string()).and_then(|f| {
        let err = f.try_clone().map_err(|e| e.to_string())?;
        let mut cmd = Command::new(&program);
        if let Some(d) = t.e2e_dir {
            cmd.env("E2E_DIR", d);
        }
        cmd.args(&args)
            .current_dir(root.join("frontend"))
            .env("E2E_CDP_URL", format!("http://127.0.0.1:{}", t.port))
            .env("E2E_DESKTOP_PID", t.pid.to_string())
            .env("E2E_DESKTOP_PID_FILE", t.pid_file)
            .envs([("NO_COLOR", "1"), ("FORCE_COLOR", "0"), ("CI", "1")])
            .stdin(Stdio::null())
            .stdout(f)
            .stderr(err)
            .status()
            .map_err(|e| format!("không chạy được {}: {e}", program.display()))
    });
    let text = std::fs::read(&log).map(|b| String::from_utf8_lossy(&b).into_owned()).unwrap_or_default();
    let lines = grep(&text, TEST_LINES, 12).join(" / ");
    match status {
        Err(e) => (false, e),
        Ok(s) if s.success() => (true, if lines.is_empty() { "exit=0".into() } else { lines }),
        Ok(s) => (false, format!("exit={} {lines}", s.code().unwrap_or(-1))),
    }
}

fn print_report(dir: &Path, log_dir: &Path, rows: &[(String, bool, f32, String)], ok: bool) {
    println!("## Kết quả s3b-check desktop\n");
    println!("- Thư mục app: {}", dir.join("app").display());
    println!("- Log: {} (app.txt, test.txt)\n", log_dir.display());
    println!("| Bước | Kết quả | Thời gian | Ghi chú |\n|---|---|---|---|");
    for (label, pass, secs, note) in rows {
        let status = if *pass { "PASS" } else { "FAIL" };
        println!("| {label} | {status} | {secs:.0}s | {} |", note.replace('|', "/"));
    }
    println!("\nKết luận tool: {}", if ok { "ĐẠT" } else { "CÓ FAIL" });
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::TcpListener;

    #[test]
    fn paths_must_stay_inside_repo() {
        let base = std::env::temp_dir().join("s3b-desktop-test");
        let root = base.join("repo");
        std::fs::create_dir_all(root.join("build")).unwrap();
        std::fs::write(root.join("build/app.exe"), "x").unwrap();
        std::fs::write(base.join("outside.exe"), "x").unwrap();
        let root = root.canonicalize().unwrap();
        assert!(inside_repo(&root, "build/app.exe").is_ok());
        assert!(inside_repo(&root, "../outside.exe").unwrap_err().contains("ngoài repo"));
        assert!(inside_repo(&root, base.join("outside.exe").to_str().unwrap()).is_err());
        assert!(inside_repo(&root, "build/missing.exe").is_err());
    }

    #[test]
    fn http_ok_only_on_200() {
        let l = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = l.local_addr().unwrap().port();
        let h = std::thread::spawn(move || {
            for reply in ["HTTP/1.1 404 Not Found\r\n\r\n", "HTTP/1.1 200 OK\r\n\r\n{}"] {
                let (mut c, _) = l.accept().unwrap();
                let mut buf = [0u8; 256];
                let _ = c.read(&mut buf);
                c.write_all(reply.as_bytes()).unwrap();
            }
        });
        assert!(!http_ok(port, "/json/version"));
        assert!(http_ok(port, "/json/version"));
        h.join().unwrap();
    }

    #[test]
    fn closed_port_is_not_ready() {
        let port = TcpListener::bind("127.0.0.1:0").unwrap().local_addr().unwrap().port();
        assert!(!http_ok(port, "/json/version"));
    }
}
