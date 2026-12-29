//! `hash`: dấu vân tay từng lớp (rust, go, fe, ui) và test từng lớp (gotest, fetest, rusttest) của thay đổi chưa commit, cho checkpoint của orchestrator.
//! `snapshot`: ghi diff hiện tại (kể cả file chưa track, trừ `sprints/`, `graphify-out/`) cho vòng review.
//! Thay các vòng lặp bash trong `process.md`, để orchestrator chỉ gõ một lệnh ngắn.

use std::io::Write;
use std::path::Path;
use std::process::{Command, Stdio};

use crate::git::git;

/// Lớp → pathspec, giống `process.md` §Chạy lại theo lớp.
const LAYERS: &[(&str, &[&str])] = &[
    ("rust", &["rust"]),
    ("go", &["internal", "models", "main.go", "go.mod", "go.sum"]),
    ("fe", &["frontend"]),
    ("gotest", &["*_test.go"]),
    ("fetest", &["frontend/src/test"]),
    ("rusttest", &["rust/tests", "rust/crates/*/tests/*"]),
];
const SNAPSHOT_EXCLUDE: &[&str] = &[":(exclude)sprints", ":(exclude)graphify-out"];

fn root() -> Result<std::path::PathBuf, String> {
    Ok(git(Path::new("."), &["rev-parse", "--show-toplevel"])?.trim().into())
}

pub fn run_hash(args: &[String]) -> Result<bool, String> {
    crate::reject_unknown(args, &[], &[])?;
    println!("{}", hash_line(&root()?)?);
    Ok(true)
}

/// `rust=… go=… fe=… ui=… gotest=… fetest=… rusttest=…`; `ui` và phần crate UI của `rusttest` tính theo `ui::crates`.
fn hash_line(root: &Path) -> Result<String, String> {
    let crates = crate::ui::crates(root)?;
    let ui: Vec<&str> = crates.iter().map(String::as_str).collect();
    let ui_tests: Vec<String> = crates.iter().map(|c| format!("{c}/tests")).collect();
    let mut out = Vec::new();
    for (name, specs) in LAYERS {
        let mut specs = specs.to_vec();
        if *name == "rusttest" {
            specs.extend(ui_tests.iter().map(String::as_str));
        }
        out.push(format!("{name}={}", hash(root, &diff_text(root, &specs)?)?));
        if *name == "fe" {
            // Lớp ui (crate UI Rust): không có crate thì hash của diff rỗng, không phải của cả repo
            let text = if ui.is_empty() { String::new() } else { diff_text(root, &ui)? };
            out.push(format!("ui={}", hash(root, &text)?));
        }
    }
    Ok(out.join(" "))
}

pub fn run_snapshot(args: &[String]) -> Result<bool, String> {
    let [file] = args else {
        return Err("cách dùng: s3b-check snapshot sprints/sprint-NN/logs/<slug>/review-<n>.diff".into());
    };
    let norm = file.replace('\\', "/");
    if !norm.starts_with("sprints/") || norm.contains("..") || !norm.ends_with(".diff") {
        return Err(format!("snapshot chỉ ghi file .diff dưới sprints/: {file}"));
    }
    let root = root()?;
    let mut specs = vec!["."];
    specs.extend(SNAPSHOT_EXCLUDE);
    let text = diff_text(&root, &specs)?;
    let path = root.join(&norm);
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(|e| format!("tạo {}: {e}", dir.display()))?;
    }
    std::fs::write(&path, &text).map_err(|e| format!("ghi {}: {e}", path.display()))?;
    println!("{norm}: {} dòng", text.lines().count());
    Ok(true)
}

/// `git diff <mốc>` (mặc định HEAD) của pathspec cộng diff "file mới" của file chưa track (không cần `/dev/null`, chạy được trên Windows).
fn diff_text(root: &Path, specs: &[&str]) -> Result<String, String> {
    diff_text_from(root, crate::git::base(), specs)
}

fn diff_text_from(root: &Path, base: &str, specs: &[&str]) -> Result<String, String> {
    let mut args = vec!["diff", base, "--"];
    args.extend(specs);
    let mut text = git(root, &args)?;
    let mut ls = vec!["ls-files", "-o", "--exclude-standard", "-z", "--"];
    ls.extend(specs);
    let listed = git(root, &ls)?;
    // Thư mục build `target/` chưa gitignore (crate UI mới) không phải thay đổi code
    let mut files: Vec<&str> = listed.split('\0').filter(|f| !f.is_empty() && !crate::git::in_build_dir(f)).collect();
    files.sort_unstable();
    for f in files {
        let body = std::fs::read(root.join(f)).map(|b| String::from_utf8_lossy(&b).into_owned()).unwrap_or_default();
        let n = body.lines().count();
        text.push_str(&format!(
            "diff --git a/{f} b/{f}\nnew file mode 100644\n--- /dev/null\n+++ b/{f}\n@@ -0,0 +1,{n} @@\n"
        ));
        for line in body.lines() {
            text.push('+');
            text.push_str(line);
            text.push('\n');
        }
    }
    Ok(text)
}

/// 12 ký tự đầu của `git hash-object --stdin`.
fn hash(root: &Path, text: &str) -> Result<String, String> {
    let mut child = Command::new("git")
        .args(["hash-object", "--stdin"])
        .current_dir(root)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .map_err(|e| format!("không chạy được git: {e}"))?;
    child.stdin.take().ok_or("không mở được stdin của git")?.write_all(text.as_bytes()).map_err(|e| e.to_string())?;
    let out = child.wait_with_output().map_err(|e| e.to_string())?;
    if !out.status.success() {
        return Err("git hash-object lỗi".into());
    }
    Ok(String::from_utf8_lossy(&out.stdout).trim().chars().take(12).collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn repo(name: &str) -> std::path::PathBuf {
        let d = std::env::temp_dir().join(format!("s3b-layers-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(d.join("frontend/src")).unwrap();
        std::fs::create_dir_all(d.join("internal/a")).unwrap();
        std::fs::write(d.join("frontend/src/a.ts"), "export const a = 1;\n").unwrap();
        std::fs::write(d.join("internal/a/a.go"), "package a\n").unwrap();
        git(&d, &["init", "-q"]).unwrap();
        git(&d, &["add", "-A"]).unwrap();
        git(&d, &["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "init"]).unwrap();
        d
    }

    fn layer_hashes(d: &Path) -> Vec<String> {
        LAYERS.iter().map(|(_, s)| hash(d, &diff_text(d, s).unwrap()).unwrap()).collect()
    }

    #[test]
    fn hash_changes_only_for_touched_layer() {
        let d = repo("hash");
        let before = layer_hashes(&d);
        assert_eq!(before, layer_hashes(&d), "không đổi gì thì hash giữ nguyên");
        std::fs::write(d.join("frontend/src/a.ts"), "export const a = 2;\n").unwrap();
        let after = layer_hashes(&d);
        assert_ne!(before[2], after[2], "fe đổi");
        assert_eq!(before[0], after[0]);
        assert_eq!(before[1], after[1]);
        std::fs::write(d.join("internal/a/a_test.go"), "package a\n").unwrap();
        let after2 = layer_hashes(&d);
        assert_ne!(after[1], after2[1], "file Go mới chưa track làm đổi lớp go");
        assert_ne!(after[3], after2[3], "test Go mới làm đổi gotest");
        std::fs::write(d.join("internal/a/a_test.go"), "package a\n// x\n").unwrap();
        assert_ne!(after2[3], layer_hashes(&d)[3], "sửa test Go chưa track cũng đổi");
        let before_fe = layer_hashes(&d);
        std::fs::create_dir_all(d.join("frontend/src/test")).unwrap();
        std::fs::write(d.join("frontend/src/test/a.test.ts"), "test\n").unwrap();
        let after_fe = layer_hashes(&d);
        assert_ne!(before_fe[4], after_fe[4], "test FE mới làm đổi fetest");
        assert_eq!(before_fe[5], after_fe[5], "rusttest giữ nguyên");
        std::fs::create_dir_all(d.join("rust/crates/core/tests")).unwrap();
        std::fs::write(d.join("rust/crates/core/tests/a.rs"), "#[test] fn a() {}\n").unwrap();
        assert_ne!(after_fe[5], layer_hashes(&d)[5], "test Rust trong crate làm đổi rusttest");
    }

    #[test]
    fn snapshot_has_untracked_and_skips_sprints() {
        let d = repo("snap");
        std::fs::create_dir_all(d.join("sprints/s1")).unwrap();
        std::fs::write(d.join("sprints/s1/log.md"), "không vào diff\n").unwrap();
        std::fs::write(d.join("frontend/src/b.ts"), "export const b = 1;\n").unwrap();
        std::fs::write(d.join("internal/a/a.go"), "package a\n\nfunc F() {}\n").unwrap();
        let mut specs = vec!["."];
        specs.extend(SNAPSHOT_EXCLUDE);
        let t = diff_text(&d, &specs).unwrap();
        assert!(t.contains("+++ b/frontend/src/b.ts") && t.contains("+export const b = 1;"));
        assert!(t.contains("+func F() {}"));
        assert!(!t.contains("sprints/"));
    }

    #[test]
    fn base_keeps_committed_branch_changes() {
        let d = repo("base");
        git(&d, &["branch", "release"]).unwrap();
        std::fs::write(d.join("frontend/src/a.ts"), "export const a = 3;\n").unwrap();
        git(&d, &["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qam", "work"]).unwrap();
        let specs = ["frontend"];
        assert!(diff_text(&d, &specs).unwrap().is_empty(), "so với HEAD: đã commit nên rỗng");
        let base = crate::git::merge_base(&d, "release").unwrap();
        let t = diff_text_from(&d, &base, &specs).unwrap();
        assert!(t.contains("+export const a = 3;"), "so với merge-base vẫn thấy thay đổi đã commit");
    }

    #[test]
    fn ui_layer_tracks_ui_crate_only() {
        let d = repo("hash-ui");
        let field =
            |line: &str, k: &str| line.split(' ').find(|p| p.starts_with(&format!("{k}="))).unwrap().to_string();
        let empty = hash_line(&d).unwrap();
        std::fs::create_dir_all(d.join("tools/erd-gpui-trial/src")).unwrap();
        std::fs::write(d.join("tools/erd-gpui-trial/Cargo.toml"), "[package]\nname = \"t\"\n").unwrap();
        std::fs::write(d.join("tools/erd-gpui-trial/src/main.rs"), "fn main() {}\n").unwrap();
        let a = hash_line(&d).unwrap();
        assert_ne!(field(&empty, "ui"), field(&a, "ui"), "crate UI mới làm đổi ui");
        assert_eq!(field(&empty, "rust"), field(&a, "rust"), "rust giữ nguyên");
        std::fs::create_dir_all(d.join("tools/erd-gpui-trial/tests")).unwrap();
        std::fs::write(d.join("tools/erd-gpui-trial/tests/a.rs"), "#[test] fn a() {}\n").unwrap();
        let b = hash_line(&d).unwrap();
        assert_ne!(field(&a, "rusttest"), field(&b, "rusttest"), "test crate UI làm đổi rusttest");
        assert_eq!(field(&a, "fe"), field(&b, "fe"));
    }
}
