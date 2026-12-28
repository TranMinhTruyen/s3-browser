//! `doctor`: kiểm công cụ một lần (orchestrator chạy đầu sprint và khi tiếp tục), để không chạy hỏng giữa chừng.
//! Các kiểm chạy song song, mỗi kiểm tối đa 60 giây. FAIL = thiếu hoặc sai phiên bản; WARN = nên xem, không chặn.

use std::path::{Path, PathBuf};
use std::time::Duration;

use crate::jobs::{Captured, capture};
use crate::{git::git, reject_unknown};

const TIMEOUT: Duration = Duration::from_secs(60);

#[derive(Debug, Clone, Copy, PartialEq)]
enum Level {
    Pass,
    Warn,
    Fail,
}

struct Check {
    name: &'static str,
    level: Level,
    note: String,
}

pub fn run(args: &[String]) -> Result<bool, String> {
    reject_unknown(args, &[], &["--no-docker"])?;
    let docker = !args.iter().any(|a| a == "--no-docker");
    let root = PathBuf::from(git(Path::new("."), &["rev-parse", "--show-toplevel"])?.trim());
    let want_go = std::fs::read_to_string(root.join("go.mod")).ok().and_then(|t| go_directive(&t));
    let checks: Vec<Check> = std::thread::scope(|s| {
        let r = &root;
        let w = want_go.as_deref();
        let mut handles = vec![
            s.spawn(move || check_go(r, w)),
            s.spawn(move || check_golangci(r, w)),
            s.spawn(move || check_wails(r)),
            s.spawn(move || check_rust(r)),
            s.spawn(move || check_bun(r)),
            s.spawn(move || check_node_bins(r)),
            s.spawn(move || check_chromium(r)),
            s.spawn(move || check_graphify(r)),
            s.spawn(move || check_s3b(r)),
        ];
        if docker {
            handles.push(s.spawn(move || check_docker(r)));
        }
        handles.into_iter().filter_map(|h| h.join().ok()).collect()
    });
    println!("## Kết quả s3b-check doctor\n\n| Công cụ | Kết quả | Ghi chú |\n|---|---|---|");
    for c in &checks {
        let l = match c.level {
            Level::Pass => "PASS",
            Level::Warn => "WARN",
            Level::Fail => "FAIL",
        };
        println!("| {} | {l} | {} |", c.name, c.note.replace('|', "/"));
    }
    let ok = checks.iter().all(|c| c.level != Level::Fail);
    println!("\nKết luận tool: {}", if ok { "ĐẠT" } else { "CÓ FAIL" });
    Ok(ok)
}

fn exe(name: &str) -> PathBuf {
    PathBuf::from(if cfg!(windows) { format!("{name}.exe") } else { name.to_string() })
}

fn first_line(c: &Captured) -> String {
    if c.timed_out {
        return format!("hết giờ sau {}s", TIMEOUT.as_secs());
    }
    let lines: Vec<&str> =
        c.text.lines().map(str::trim).filter(|l| !l.is_empty() && !l.starts_with("go: downloading")).collect();
    let pick = lines.iter().find(|l| l.to_lowercase().contains("version")).or(lines.last()).copied().unwrap_or("");
    pick.chars().take(140).collect()
}

fn simple(name: &'static str, c: &Captured, fix: &str) -> Check {
    if c.ok() {
        Check { name, level: Level::Pass, note: first_line(c) }
    } else {
        Check { name, level: Level::Fail, note: format!("{}; {fix}", first_line(c)) }
    }
}

/// `go 1.27` hoặc `go 1.27.1` trong go.mod.
fn go_directive(gomod: &str) -> Option<String> {
    gomod.lines().find_map(|l| l.strip_prefix("go ")).map(|v| v.trim().to_string())
}

/// Tách "1.27.1" thành (1, 27, 1); thiếu phần nào thì 0.
fn version_tuple(v: &str) -> (u32, u32, u32) {
    let mut it = v.trim_start_matches("go").split(['.', '-', ' ']).map(|p| p.parse::<u32>().unwrap_or(0));
    (it.next().unwrap_or(0), it.next().unwrap_or(0), it.next().unwrap_or(0))
}

/// Phiên bản Go đầu tiên dạng `goX.Y[.Z]` trong một chuỗi.
fn find_go_version(text: &str) -> Option<String> {
    text.split(|c: char| c.is_whitespace() || c == ',' || c == ')' || c == '(')
        .find(|w| w.starts_with("go1."))
        .map(|w| w.trim_start_matches("go").to_string())
}

fn check_go(root: &Path, want: Option<&str>) -> Check {
    let c = capture(&exe("go"), &["version"], root, TIMEOUT);
    if !c.ok() {
        return simple("Go", &c, "cài Go theo setup/setup-project.sh");
    }
    let have = find_go_version(&c.text).unwrap_or_default();
    match want {
        Some(w) if version_tuple(&have) < version_tuple(w) => {
            Check { name: "Go", level: Level::Fail, note: format!("go{have} < go{w} của go.mod; cập nhật Go") }
        }
        _ => Check { name: "Go", level: Level::Pass, note: format!("go{have}") },
    }
}

/// golangci-lint qua `go tool`: phiên bản Go dựng nó thấp hơn go.mod thì lint hỏng giữa chừng (sprint-22).
fn check_golangci(root: &Path, want: Option<&str>) -> Check {
    let c = capture(&exe("go"), &["tool", "golangci-lint", "version"], root, Duration::from_secs(180));
    if !c.ok() {
        return simple("golangci-lint", &c, "chạy `go mod download` rồi thử lại");
    }
    let built = c.text.split("built with").nth(1).and_then(find_go_version);
    match (built, want) {
        (Some(b), Some(w)) if version_tuple(&b) < version_tuple(w) => Check {
            name: "golangci-lint",
            level: Level::Fail,
            note: format!("dựng bằng go{b} < go{w}; chạy `go clean -cache` rồi `go tool golangci-lint version`"),
        },
        _ => Check { name: "golangci-lint", level: Level::Pass, note: first_line(&c) },
    }
}

fn check_wails(root: &Path) -> Check {
    simple(
        "wails3",
        &capture(&exe("go"), &["tool", "wails3", "version"], root, Duration::from_secs(180)),
        "chạy `go mod download`",
    )
}

fn check_rust(root: &Path) -> Check {
    let rustc = capture(&exe("rustc"), &["--version"], &root.join("rust"), TIMEOUT);
    if !rustc.ok() {
        return simple("Rust", &rustc, "cài rustup theo setup/setup-project.sh");
    }
    if !cfg!(windows) {
        return Check {
            name: "Rust",
            level: Level::Pass,
            note: format!("{} (không kiểm target msvc ngoài Windows)", first_line(&rustc)),
        };
    }
    let targets = capture(&exe("rustup"), &["target", "list", "--installed"], &root.join("rust"), TIMEOUT);
    if targets.text.contains("x86_64-pc-windows-msvc") {
        Check { name: "Rust", level: Level::Pass, note: format!("{}, target msvc có", first_line(&rustc)) }
    } else {
        Check {
            name: "Rust",
            level: Level::Fail,
            note: "thiếu target x86_64-pc-windows-msvc; chạy `rustup target add x86_64-pc-windows-msvc`".into(),
        }
    }
}

fn check_bun(root: &Path) -> Check {
    simple("bun", &capture(&exe("bun"), &["--version"], root, TIMEOUT), "cài bun theo setup/setup-project.sh")
}

fn check_node_bins(root: &Path) -> Check {
    let dir = root.join("frontend/node_modules/.bin");
    let missing: Vec<&str> = ["tsc", "biome", "vitest", "playwright", "oxlint"]
        .into_iter()
        .filter(|b| {
            !dir.join(b).exists() && !dir.join(format!("{b}.exe")).exists() && !dir.join(format!("{b}.cmd")).exists()
        })
        .collect();
    if missing.is_empty() {
        Check {
            name: "frontend/node_modules",
            level: Level::Pass,
            note: "tsc, biome, vitest, playwright, oxlint".into(),
        }
    } else {
        Check {
            name: "frontend/node_modules",
            level: Level::Fail,
            note: format!("thiếu {}; chạy `bun install --cwd frontend`", missing.join(", ")),
        }
    }
}

/// Chromium của Playwright đã tải chưa (sprint-22: Chromium không mở được sau 60 giây).
fn check_chromium(root: &Path) -> Check {
    let bin = root.join("frontend/node_modules/.bin").join(if cfg!(windows) { "playwright.exe" } else { "playwright" });
    if !bin.exists() {
        return Check {
            name: "Chromium (Playwright)",
            level: Level::Fail,
            note: "không có playwright trong node_modules".into(),
        };
    }
    let c = capture(&bin, &["install", "--dry-run", "chromium"], &root.join("frontend"), TIMEOUT);
    let dirs = install_locations(&c.text);
    match dirs.iter().find(|d| !Path::new(d).exists()) {
        _ if !c.ok() => simple("Chromium (Playwright)", &c, "chạy `bunx playwright install chromium` trong frontend/"),
        Some(d) => Check {
            name: "Chromium (Playwright)",
            level: Level::Fail,
            note: format!("chưa tải ({d}); chạy `bunx playwright install chromium` trong frontend/"),
        },
        None if dirs.is_empty() => {
            Check {
                name: "Chromium (Playwright)", level: Level::Warn, note: "không đọc được đường dẫn cài".into()
            }
        }
        None => Check { name: "Chromium (Playwright)", level: Level::Pass, note: "đã tải".into() },
    }
}

/// Dòng `Install location: <path>` của `playwright install --dry-run`.
fn install_locations(text: &str) -> Vec<String> {
    text.lines()
        .filter_map(|l| l.trim().strip_prefix("Install location:"))
        .map(|p| p.trim().to_string())
        .filter(|p| !p.is_empty())
        .collect()
}

fn check_docker(root: &Path) -> Check {
    let c = capture(&exe("docker"), &["info", "--format", "{{.ServerVersion}}"], root, TIMEOUT);
    if c.ok() {
        Check { name: "Docker", level: Level::Pass, note: format!("server {}", first_line(&c)) }
    } else {
        Check {
            name: "Docker",
            level: Level::Warn,
            note: "Docker chưa chạy; chỉ cần khi verify Playwright hay test DB (bật Docker Desktop)".into(),
        }
    }
}

fn check_graphify(root: &Path) -> Check {
    let c = capture(&exe("graphify"), &["--help"], root, TIMEOUT);
    if c.ok() {
        let graph = root.join("graphify-out/graph.json").exists();
        Check {
            name: "graphify",
            level: Level::Pass,
            note: if graph { "có graph".into() } else { "chưa có graph (investigator sẽ tạo)".into() },
        }
    } else {
        Check {
            name: "graphify",
            level: Level::Warn,
            note: "không có lệnh graphify; agent sẽ grep (chạy setup/setup-project.sh để cài)".into(),
        }
    }
}

/// s3b-check đang chạy có cũ hơn mã nguồn của nó không.
fn check_s3b(root: &Path) -> Check {
    let src = root.join("tools/s3b-check/src");
    let me = std::env::current_exe().ok().and_then(|p| std::fs::metadata(p).ok()).and_then(|m| m.modified().ok());
    let newest = std::fs::read_dir(&src)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|e| e.metadata().ok()?.modified().ok())
        .chain(std::fs::metadata(root.join("tools/s3b-check/Cargo.toml")).and_then(|m| m.modified()).ok())
        .max();
    match (me, newest) {
        (Some(m), Some(n)) if n > m => Check {
            name: "s3b-check",
            level: Level::Fail,
            note: "bản build cũ hơn mã nguồn; chạy `go tool wails3 task tools:s3b-check`".into(),
        },
        _ => Check { name: "s3b-check", level: Level::Pass, note: "khớp mã nguồn".into() },
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn go_versions() {
        assert_eq!(go_directive("module x\n\ngo 1.27\n"), Some("1.27".into()));
        assert!(version_tuple("1.26.4") < version_tuple("1.27"));
        assert!(version_tuple("1.27.0") >= version_tuple("1.27"));
        assert_eq!(find_go_version("go version go1.27.1 windows/amd64"), Some("1.27.1".into()));
        let lint = "golangci-lint has version 2.15.0 built with go1.26.3 from abc on 2026-11-01";
        assert_eq!(lint.split("built with").nth(1).and_then(find_go_version), Some("1.26.3".into()));
    }

    #[test]
    fn reads_install_location() {
        let text = "browser: chromium version 141.0\n  Install location:    C:\\Users\\a\\ms-playwright\\chromium-1194\n  Download url: https://x\n";
        assert_eq!(install_locations(text), vec!["C:\\Users\\a\\ms-playwright\\chromium-1194".to_string()]);
    }
}
