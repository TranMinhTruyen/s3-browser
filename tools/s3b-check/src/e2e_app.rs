//! App máy chủ cho `s3b-check e2e`: tool tự chép và mở app (thay cho `webServer` của Playwright),
//! để bỏ bước chép khi bản build không đổi và giữ app chạy giữa các lần chạy lại (`--keep`).
//! Chỉ tắt pid do chính tool ghi trong `frontend/e2e/.run/app/server.state`.

use std::collections::hash_map::DefaultHasher;
use std::fs::File;
use std::hash::Hasher;
use std::io::{Read, Write};
use std::net::{SocketAddr, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

/// Tên exe máy chủ chỉ dùng cho e2e (app thật của người dùng là S3Browser.exe).
pub const SERVER_EXE: &str = "S3Browser-server.exe";
const DLL_DIR: &str = "rust/target/x86_64-pc-windows-msvc/release";
const DLLS: [&str; 2] = ["s3b_db.dll", "s3b_file.dll"];
const HASH_FILE: &str = "build.hash";
const STATE_FILE: &str = "server.state";
const LOG_FILE: &str = "server.log";
const READY_TIMEOUT: Duration = Duration::from_secs(60);

/// App tool đã mở: pid, cổng, hash bản build lúc mở.
#[derive(Debug, Clone, PartialEq)]
pub struct State {
    pub pid: u32,
    pub port: u16,
    pub hash: String,
}

pub fn app_dir(root: &Path) -> PathBuf {
    root.join("frontend/e2e/.run/app")
}

/// Exe và DLL mà app máy chủ cần, theo thứ tự chép.
pub fn build_files(root: &Path) -> Vec<PathBuf> {
    let mut files = vec![root.join("build/bin").join(SERVER_EXE)];
    files.extend(DLLS.iter().map(|d| root.join(DLL_DIR).join(d)));
    files
}

/// File build còn thiếu, theo đường dẫn tương đối.
pub fn missing_build(root: &Path) -> Vec<String> {
    build_files(root)
        .iter()
        .filter(|p| !p.exists())
        .map(|p| p.strip_prefix(root).unwrap_or(p).display().to_string().replace('\\', "/"))
        .collect()
}

/// Hash nội dung exe và DLL (đổi một byte là chép lại).
pub fn build_hash(files: &[PathBuf]) -> Result<String, String> {
    let mut h = DefaultHasher::new();
    let mut buf = vec![0u8; 1 << 20];
    for f in files {
        let mut file = File::open(f).map_err(|e| format!("đọc {}: {e}", f.display()))?;
        h.write(f.file_name().map(|n| n.as_encoded_bytes()).unwrap_or_default());
        loop {
            let n = file.read(&mut buf).map_err(|e| format!("đọc {}: {e}", f.display()))?;
            if n == 0 {
                break;
            }
            h.write(&buf[..n]);
        }
    }
    Ok(format!("{:016x}", h.finish()))
}

/// Chép exe và DLL vào thư mục app khi hash khác lần chép trước; trả `true` nếu đã chép.
pub fn sync_build(dir: &Path, files: &[PathBuf], hash: &str) -> Result<bool, String> {
    let have = std::fs::read_to_string(dir.join(HASH_FILE)).unwrap_or_default();
    let complete = files.iter().all(|f| f.file_name().is_some_and(|n| dir.join(n).exists()));
    if have.trim() == hash && complete {
        return Ok(false);
    }
    if dir.exists() {
        std::fs::remove_dir_all(dir).map_err(|e| format!("xoá {}: {e}", dir.display()))?;
    }
    std::fs::create_dir_all(dir).map_err(|e| format!("tạo {}: {e}", dir.display()))?;
    for f in files {
        let name = f.file_name().ok_or_else(|| format!("không có tên file: {}", f.display()))?;
        std::fs::copy(f, dir.join(name)).map_err(|e| format!("chép {}: {e}", f.display()))?;
    }
    std::fs::write(dir.join(HASH_FILE), hash).map_err(|e| e.to_string())?;
    Ok(true)
}

/// Xoá dữ liệu app (profile, thiết lập, key nằm cạnh exe) để mỗi lần mở mới bắt đầu với app trống.
pub fn clean_data(dir: &Path) -> Result<(), String> {
    let keep: Vec<&str> = [SERVER_EXE, HASH_FILE].into_iter().chain(DLLS).collect();
    for entry in std::fs::read_dir(dir).map_err(|e| format!("đọc {}: {e}", dir.display()))? {
        let entry = entry.map_err(|e| e.to_string())?;
        let name = entry.file_name();
        if keep.iter().any(|k| name.as_encoded_bytes() == k.as_bytes()) {
            continue;
        }
        let path = entry.path();
        let res = if path.is_dir() { std::fs::remove_dir_all(&path) } else { std::fs::remove_file(&path) };
        res.map_err(|e| format!("xoá {}: {e}", path.display()))?;
    }
    Ok(())
}

pub fn read_state(dir: &Path) -> Option<State> {
    let text = std::fs::read_to_string(dir.join(STATE_FILE)).ok()?;
    let mut it = text.split_whitespace();
    Some(State { pid: it.next()?.parse().ok()?, port: it.next()?.parse().ok()?, hash: it.next()?.to_string() })
}

pub fn write_state(dir: &Path, s: &State) -> Result<(), String> {
    std::fs::write(dir.join(STATE_FILE), format!("{} {} {}", s.pid, s.port, s.hash)).map_err(|e| e.to_string())
}

pub fn clear_state(dir: &Path) {
    let _ = std::fs::remove_file(dir.join(STATE_FILE));
}

/// Pid còn sống và đúng là exe máy chủ của e2e (pid có thể đã bị hệ điều hành cấp lại cho app khác).
pub fn alive(pid: u32) -> bool {
    if cfg!(windows) {
        Command::new("tasklist")
            .args(["/FI", &format!("PID eq {pid}"), "/NH", "/FO", "CSV"])
            .output()
            .is_ok_and(|o| String::from_utf8_lossy(&o.stdout).to_lowercase().contains(&SERVER_EXE.to_lowercase()))
    } else {
        std::fs::read_to_string(format!("/proc/{pid}/cmdline")).is_ok_and(|c| c.contains(SERVER_EXE))
    }
}

/// Tắt cây tiến trình của pid tool đã mở, chờ tới khi tắt hẳn (tối đa 10 giây).
pub fn stop(pid: u32) {
    if cfg!(windows) {
        let _ = Command::new("taskkill")
            .args(["/PID", &pid.to_string(), "/T", "/F"])
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status();
    } else {
        let _ = Command::new("kill").arg(pid.to_string()).status();
    }
    let deadline = Instant::now() + Duration::from_secs(10);
    while alive(pid) && Instant::now() < deadline {
        std::thread::sleep(Duration::from_millis(200));
    }
}

/// Mở app tách khỏi tool (output ra `server.log`, không giữ stdout của tool), chờ trang chủ trả 200.
pub fn spawn(dir: &Path, port: u16) -> Result<u32, String> {
    let log = File::create(dir.join(LOG_FILE)).map_err(|e| e.to_string())?;
    let err = log.try_clone().map_err(|e| e.to_string())?;
    let mut cmd = Command::new(dir.join(SERVER_EXE));
    cmd.current_dir(dir).env("WAILS_SERVER_PORT", port.to_string()).stdin(Stdio::null()).stdout(log).stderr(err);
    detach(&mut cmd);
    let mut child = cmd.spawn().map_err(|e| format!("không mở được {SERVER_EXE}: {e}"))?;
    let pid = child.id();
    let deadline = Instant::now() + READY_TIMEOUT;
    loop {
        if let Some(status) = child.try_wait().map_err(|e| e.to_string())? {
            return Err(format!("app thoát sớm ({status}), xem {}", dir.join(LOG_FILE).display()));
        }
        if http_ok(port) {
            return Ok(pid);
        }
        if Instant::now() >= deadline {
            stop(pid);
            return Err(format!("app không trả trang ở cổng {port} sau {}s", READY_TIMEOUT.as_secs()));
        }
        std::thread::sleep(Duration::from_millis(250));
    }
}

/// Windows: tiến trình riêng, không console, không nhận Ctrl+C của tool, để app sống qua lần chạy (`--keep`).
#[cfg(windows)]
fn detach(cmd: &mut Command) {
    use std::os::windows::process::CommandExt;
    const DETACHED_PROCESS: u32 = 0x0000_0008;
    const CREATE_NEW_PROCESS_GROUP: u32 = 0x0000_0200;
    cmd.creation_flags(DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP);
}

#[cfg(not(windows))]
fn detach(cmd: &mut Command) {
    use std::os::unix::process::CommandExt;
    cmd.process_group(0);
}

/// Chờ cổng nhả sau khi tắt app (tiến trình có thể đã hết mà socket chưa đóng); trả `true` nếu đã nhả.
pub fn wait_port_free(port: u16, timeout: Duration) -> bool {
    let deadline = Instant::now() + timeout;
    while port_busy(port) {
        if Instant::now() >= deadline {
            return false;
        }
        std::thread::sleep(Duration::from_millis(200));
    }
    true
}

pub fn port_busy(port: u16) -> bool {
    TcpStream::connect_timeout(&SocketAddr::from(([127, 0, 0, 1], port)), Duration::from_millis(300)).is_ok()
}

fn http_ok(port: u16) -> bool {
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    let Ok(mut s) = TcpStream::connect_timeout(&addr, Duration::from_millis(500)) else { return false };
    let _ = s.set_read_timeout(Some(Duration::from_secs(2)));
    if s.write_all(b"GET / HTTP/1.0\r\nHost: 127.0.0.1\r\n\r\n").is_err() {
        return false;
    }
    let mut head = [0u8; 16];
    let n = s.read(&mut head).unwrap_or(0);
    let head = String::from_utf8_lossy(&head[..n]);
    head.starts_with("HTTP/1.") && head.get(9..12) == Some("200")
}

/// Tắt exe máy chủ e2e mồ côi theo tên (không phải app desktop của người dùng); chỉ Windows.
pub fn kill_orphans() -> bool {
    cfg!(windows)
        && Command::new("taskkill")
            .args(["/IM", SERVER_EXE, "/T", "/F"])
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
            .is_ok_and(|s| s.success())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmp(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("s3b-e2e-app-{name}"));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn copies_only_when_build_changes_and_cleans_data() {
        let base = tmp("sync");
        let src: Vec<PathBuf> = [SERVER_EXE, DLLS[0], DLLS[1]].iter().map(|n| base.join(n)).collect();
        for f in &src {
            std::fs::write(f, "v1").unwrap();
        }
        let dir = base.join("app");
        let h1 = build_hash(&src).unwrap();
        assert!(sync_build(&dir, &src, &h1).unwrap());
        assert!(!sync_build(&dir, &src, &h1).unwrap());
        std::fs::write(dir.join("profiles.json"), "{}").unwrap();
        std::fs::create_dir_all(dir.join("keys")).unwrap();
        clean_data(&dir).unwrap();
        let mut left: Vec<String> =
            std::fs::read_dir(&dir).unwrap().map(|e| e.unwrap().file_name().into_string().unwrap()).collect();
        left.sort();
        assert_eq!(left, vec![SERVER_EXE, HASH_FILE, DLLS[0], DLLS[1]]);
        std::fs::write(&src[1], "v2").unwrap();
        let h2 = build_hash(&src).unwrap();
        assert_ne!(h1, h2);
        assert!(sync_build(&dir, &src, &h2).unwrap());
        std::fs::remove_file(dir.join(DLLS[1])).unwrap();
        assert!(sync_build(&dir, &src, &h2).unwrap(), "file thiếu thì chép lại dù hash khớp");
    }

    #[test]
    fn state_round_trip_and_bad_state() {
        let dir = tmp("state");
        let s = State { pid: 42, port: 8299, hash: "abc".into() };
        write_state(&dir, &s).unwrap();
        assert_eq!(read_state(&dir), Some(s));
        std::fs::write(dir.join(STATE_FILE), "x 8299").unwrap();
        assert_eq!(read_state(&dir), None);
        clear_state(&dir);
        assert_eq!(read_state(&dir), None);
    }

    #[test]
    fn dead_or_foreign_pid_is_not_alive() {
        assert!(!alive(u32::MAX - 1));
        assert!(!alive(std::process::id()), "tiến trình test không phải exe máy chủ");
    }
}
