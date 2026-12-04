//! Phạm vi thay đổi của working tree, lấy từ git.

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};
use std::process::Command;

/// Chạy git (tắt quote path để giữ nguyên tên file Unicode), trả stdout.
pub fn git(root: &Path, args: &[&str]) -> Result<String, String> {
    let out = Command::new("git")
        .args(["-c", "core.quotepath=off"])
        .args(args)
        .current_dir(root)
        .output()
        .map_err(|e| format!("không chạy được git: {e}"))?;
    if !out.status.success() {
        return Err(format!("git {}: {}", args.join(" "), String::from_utf8_lossy(&out.stderr).trim()));
    }
    Ok(String::from_utf8_lossy(&out.stdout).into_owned())
}

fn lines(s: &str) -> impl Iterator<Item = String> + '_ {
    s.lines().map(str::trim).filter(|l| !l.is_empty()).map(String::from)
}

pub struct Scope {
    pub root: PathBuf,
    /// File đã đổi so với HEAD (staged + unstaged, kể cả file bị xoá) và file untracked, dạng `a/b.ext`.
    pub files: BTreeSet<String>,
    untracked: BTreeSet<String>,
}

impl Scope {
    pub fn load() -> Result<Self, String> {
        let top = git(Path::new("."), &["rev-parse", "--show-toplevel"])?;
        let root = PathBuf::from(top.trim());
        let mut files: BTreeSet<String> = lines(&git(&root, &["diff", "HEAD", "--name-only"])?).collect();
        let untracked: BTreeSet<String> =
            lines(&git(&root, &["ls-files", "--others", "--exclude-standard"])?).collect();
        files.extend(untracked.iter().cloned());
        Ok(Self { root, files, untracked })
    }

    pub fn exists(&self, f: &str) -> bool {
        self.root.join(f).is_file()
    }

    /// File đã đổi còn tồn tại trên đĩa.
    pub fn existing(&self) -> impl Iterator<Item = &String> {
        self.files.iter().filter(|f| self.exists(f))
    }

    pub fn is_untracked(&self, f: &str) -> bool {
        self.untracked.contains(f)
    }

    pub fn read(&self, f: &str) -> String {
        std::fs::read(self.root.join(f)).map(|b| String::from_utf8_lossy(&b).into_owned()).unwrap_or_default()
    }

    /// Dòng được thêm vào file: cả file nếu untracked, ngược lại dòng `+` của `git diff HEAD`.
    pub fn added_lines(&self, f: &str) -> Vec<String> {
        if self.is_untracked(f) {
            return self.read(f).lines().map(String::from).collect();
        }
        git(&self.root, &["diff", "HEAD", "-U0", "--", f])
            .unwrap_or_default()
            .lines()
            .filter(|l| l.starts_with('+') && !l.starts_with("+++"))
            .map(|l| l[1..].to_string())
            .collect()
    }
}
