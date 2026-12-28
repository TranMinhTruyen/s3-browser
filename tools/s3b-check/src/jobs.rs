//! Chạy lệnh theo làn song song, output ghi thẳng ra file log, chỉ giữ dòng lỗi.

use std::fs::File;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::Instant;

pub struct Job {
    pub label: &'static str,
    pub dir: PathBuf,
    pub program: PathBuf,
    pub args: Vec<String>,
    pub env: Vec<(&'static str, &'static str)>,
    /// Chuỗi con đánh dấu dòng lỗi cần đưa vào báo cáo khi lệnh fail.
    pub errors: &'static [&'static str],
}

impl Job {
    pub fn new(label: &'static str, dir: &Path, program: impl Into<PathBuf>, args: &[&str]) -> Self {
        Self {
            label,
            dir: dir.to_path_buf(),
            program: program.into(),
            args: args.iter().map(|s| s.to_string()).collect(),
            env: Vec::new(),
            errors: &["error", "Error", "ERROR", "FAIL", "panicked", "warning:"],
        }
    }
}

pub struct Outcome {
    pub label: &'static str,
    pub ok: bool,
    pub secs: f32,
    pub log: PathBuf,
    /// Toàn bộ output đã bỏ mã màu (để hậu xử lý như vitest, knip).
    pub text: String,
    /// Dòng lỗi (tối đa 40) khi fail; rỗng khi đạt.
    pub lines: Vec<String>,
}

const MAX_LINES: usize = 40;

fn run(job: &Job, log_dir: &Path) -> Outcome {
    let log = log_dir.join(format!("{}.txt", job.label.replace([' ', '/', '(', ')'], "_")));
    let start = Instant::now();
    let status = File::create(&log).map_err(|e| e.to_string()).and_then(|file| {
        let err = file.try_clone().map_err(|e| e.to_string())?;
        Command::new(&job.program)
            .args(&job.args)
            .current_dir(&job.dir)
            .envs(job.env.iter().copied())
            .envs([("NO_COLOR", "1"), ("FORCE_COLOR", "0"), ("CARGO_TERM_COLOR", "never"), ("CI", "1")])
            .stdin(Stdio::null())
            .stdout(file)
            .stderr(err)
            .status()
            .map_err(|e| format!("không chạy được {}: {e}", job.program.display()))
    });
    let secs = start.elapsed().as_secs_f32();
    let text = strip_ansi(&std::fs::read(&log).map(|b| String::from_utf8_lossy(&b).into_owned()).unwrap_or_default());
    let (ok, lines) = match status {
        Err(e) => (false, vec![e]),
        Ok(s) if s.success() => (true, Vec::new()),
        Ok(s) => {
            let mut hits = grep(&text, job.errors, MAX_LINES);
            if hits.is_empty() {
                // Không dòng nào khớp mẫu: lấy phần cuối để vẫn thấy lý do
                let all: Vec<&str> = text.lines().collect();
                hits = all[all.len().saturating_sub(20)..].iter().map(|l| l.to_string()).collect();
            }
            hits.insert(0, format!("exit={}", s.code().unwrap_or(-1)));
            (false, hits)
        }
    };
    Outcome { label: job.label, ok, secs, log, text, lines }
}

/// Mỗi làn chạy tuần tự bên trong, các làn chạy song song. Kết quả giữ đúng thứ tự khai báo.
pub fn run_lanes(lanes: Vec<Vec<Job>>, log_dir: &Path) -> Vec<Outcome> {
    std::thread::scope(|s| {
        let handles: Vec<_> = lanes
            .iter()
            .map(|lane| s.spawn(move || lane.iter().map(|j| run(j, log_dir)).collect::<Vec<_>>()))
            .collect();
        handles.into_iter().flat_map(|h| h.join().unwrap_or_default()).collect()
    })
}

/// Dòng chứa một trong các mẫu, tối đa `max` dòng, bỏ dòng trùng liên tiếp.
pub fn grep(text: &str, patterns: &[&str], max: usize) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for l in text.lines().filter(|l| patterns.iter().any(|p| l.contains(p))) {
        let l = l.trim_end();
        if out.last().is_some_and(|p| p == l) {
            continue;
        }
        if out.len() == max {
            out.push("… (còn nữa, xem log)".into());
            break;
        }
        out.push(l.to_string());
    }
    out
}

pub fn strip_ansi(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut chars = s.chars();
    while let Some(c) = chars.next() {
        if c == '\u{1b}' {
            // Bỏ chuỗi CSI: ESC [ ... <chữ cái>
            for c2 in chars.by_ref() {
                if c2.is_ascii_alphabetic() {
                    break;
                }
            }
        } else if c != '\r' {
            out.push(c);
        }
    }
    out
}

/// Kết quả một lệnh chạy có giới hạn thời gian.
pub struct Captured {
    /// Mã thoát; `None` khi không chạy được hoặc hết giờ.
    pub code: Option<i32>,
    /// stdout + stderr đã bỏ mã màu.
    pub text: String,
    pub timed_out: bool,
}

impl Captured {
    pub fn ok(&self) -> bool {
        self.code == Some(0)
    }
}

/// Chạy lệnh, output ra file tạm (tránh nghẽn pipe), quá `timeout` thì tắt cây tiến trình.
pub fn capture(program: &Path, args: &[&str], dir: &Path, timeout: std::time::Duration) -> Captured {
    let log = std::env::temp_dir().join(format!(
        "s3b-check-capture-{}-{:?}.txt",
        std::process::id(),
        std::thread::current().id()
    ));
    let spawned = File::create(&log).and_then(|f| {
        let err = f.try_clone()?;
        Command::new(program)
            .args(args)
            .current_dir(dir)
            .envs([("NO_COLOR", "1"), ("FORCE_COLOR", "0")])
            .stdin(Stdio::null())
            .stdout(f)
            .stderr(err)
            .spawn()
    });
    let mut child = match spawned {
        Ok(c) => c,
        Err(e) => {
            return Captured {
                code: None,
                text: format!("không chạy được {}: {e}", program.display()),
                timed_out: false,
            };
        }
    };
    let start = Instant::now();
    let (code, timed_out) = loop {
        match child.try_wait() {
            Ok(Some(st)) => break (st.code(), false),
            Ok(None) if start.elapsed() >= timeout => {
                if cfg!(windows) {
                    let _ = Command::new("taskkill")
                        .args(["/PID", &child.id().to_string(), "/T", "/F"])
                        .stdout(Stdio::null())
                        .stderr(Stdio::null())
                        .status();
                }
                let _ = child.kill();
                let _ = child.wait();
                break (None, true);
            }
            Ok(None) => std::thread::sleep(std::time::Duration::from_millis(100)),
            Err(_) => break (None, false),
        }
    };
    let text = strip_ansi(&std::fs::read(&log).map(|b| String::from_utf8_lossy(&b).into_owned()).unwrap_or_default());
    let _ = std::fs::remove_file(&log);
    Captured { code, text, timed_out }
}
