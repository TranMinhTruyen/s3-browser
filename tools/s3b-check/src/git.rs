//! Phạm vi thay đổi của working tree, lấy từ git.

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::OnceLock;

static BASE: OnceLock<String> = OnceLock::new();

/// Mốc so sánh của mọi diff: commit đặt bằng `--base`, mặc định `HEAD`.
pub fn base() -> &'static str {
    BASE.get().map_or("HEAD", String::as_str)
}

/// `--base <ref>`: so với merge-base của ref và HEAD (branch đã commit vẫn có phạm vi để kiểm).
pub fn set_base(reference: &str) -> Result<(), String> {
    let top = git(Path::new("."), &["rev-parse", "--show-toplevel"])?;
    let sha = merge_base(Path::new(top.trim()), reference)?;
    BASE.set(sha).map_err(|_| "--base chỉ được đặt một lần".to_string())
}

/// Commit chung gần nhất của `reference` và HEAD.
pub fn merge_base(root: &Path, reference: &str) -> Result<String, String> {
    Ok(git(root, &["merge-base", reference, "HEAD"])?.trim().to_string())
}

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

/// File nằm trong thư mục build `target/` (crate UI mới có thể chưa gitignore nó).
pub fn in_build_dir(f: &str) -> bool {
    f.split('/').any(|s| s == "target")
}

pub struct Scope {
    pub root: PathBuf,
    /// File đã đổi so với mốc `base()` (staged + unstaged, kể cả file bị xoá) và file untracked, dạng `a/b.ext`.
    pub files: BTreeSet<String>,
    untracked: BTreeSet<String>,
}

impl Scope {
    pub fn load() -> Result<Self, String> {
        let top = git(Path::new("."), &["rev-parse", "--show-toplevel"])?;
        let root = PathBuf::from(top.trim());
        let mut files: BTreeSet<String> = lines(&git(&root, &["diff", base(), "--name-only"])?).collect();
        let untracked: BTreeSet<String> =
            lines(&git(&root, &["ls-files", "--others", "--exclude-standard"])?).filter(|f| !in_build_dir(f)).collect();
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

    /// Dòng được thêm vào file: cả file nếu untracked, ngược lại dòng `+` của `git diff <mốc>`.
    pub fn added_lines(&self, f: &str) -> Vec<String> {
        if self.is_untracked(f) {
            return self.read(f).lines().map(String::from).collect();
        }
        git(&self.root, &["diff", base(), "-U0", "--", f])
            .unwrap_or_default()
            .lines()
            .filter(|l| l.starts_with('+') && !l.starts_with("+++"))
            .map(|l| l[1..].to_string())
            .collect()
    }

    /// Số dòng (từ 1) được thêm/sửa so với mốc, lấy từ tiêu đề hunk của `git diff <mốc> -U0`.
    /// `None` khi file untracked: cả file là mới.
    pub fn changed_lines(&self, f: &str) -> Option<BTreeSet<usize>> {
        if self.is_untracked(f) {
            return None;
        }
        Some(hunk_lines(&git(&self.root, &["diff", base(), "-U0", "--", f]).unwrap_or_default()))
    }

    /// Dòng bị xoá (dòng `-`) của file so với mốc; file bị xoá hẳn tính mọi dòng cũ.
    pub fn removed_count(&self, f: &str) -> usize {
        git(&self.root, &["diff", base(), "-U0", "--", f])
            .unwrap_or_default()
            .lines()
            .filter(|l| l.starts_with('-') && !l.starts_with("---"))
            .count()
    }
}

/// Dòng phía mới của mọi hunk `@@ -a,b +c,d @@` (`d` mặc định 1; `d = 0` là hunk chỉ xoá).
pub fn hunk_lines(diff: &str) -> BTreeSet<usize> {
    let mut out = BTreeSet::new();
    for l in diff.lines().filter(|l| l.starts_with("@@")) {
        let Some(new) = l.split_whitespace().find(|p| p.starts_with('+')) else { continue };
        let mut it = new[1..].splitn(2, ',');
        let start: usize = it.next().and_then(|s| s.parse().ok()).unwrap_or(0);
        let count: usize = it.next().map_or(Some(1), |s| s.parse().ok()).unwrap_or(0);
        out.extend(start..start + count);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::hunk_lines;

    #[test]
    fn hunk_ranges() {
        let diff = "diff --git a/x b/x\n@@ -3,0 +4,2 @@ fn a\n+x\n+y\n@@ -10 +12 @@\n-a\n+b\n@@ -20,3 +23,0 @@\n-c";
        assert_eq!(hunk_lines(diff).into_iter().collect::<Vec<_>>(), vec![4, 5, 12]);
    }
}
