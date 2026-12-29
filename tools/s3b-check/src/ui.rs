//! Crate UI Rust (egui, GPUI Kit) của `rust-ui`: crate Cargo ngoài `rust/` và `tools/s3b-check/`, ví dụ
//! `tools/erd-gpui-trial/`. Test của crate nằm dưới `<crate>/tests/` (việc của `rust-tester`).

use std::path::Path;

use crate::git::git;

/// Không phải crate UI: workspace DLL (`rust-native`) và chính tool này.
const NOT_UI: &[&str] = &["rust/", "tools/s3b-check/"];

/// File `.rs` thuộc crate UI (theo đường dẫn, không cần git; dùng được trong hook).
pub fn is_ui_rs(rel: &str) -> bool {
    rel.ends_with(".rs")
        && !NOT_UI.iter().any(|p| rel.starts_with(p))
        && !rel.split('/').any(|s| s == "target" || s == "node_modules")
}

/// File test của crate UI: `.rs` dưới một thư mục `tests/`.
pub fn is_ui_test(rel: &str) -> bool {
    is_ui_rs(rel) && rel.split('/').rev().skip(1).any(|s| s == "tests")
}

/// Thư mục crate UI (`a/b`), đã track hoặc chưa: nơi có `Cargo.toml` ngoài `rust/` và `tools/s3b-check/`.
pub fn crates(root: &Path) -> Result<Vec<String>, String> {
    let mut out = Vec::new();
    let tracked = git(root, &["ls-files", "--", "*Cargo.toml"])?;
    let untracked = git(root, &["ls-files", "--others", "--exclude-standard", "--", "*Cargo.toml"])?;
    for line in tracked.lines().chain(untracked.lines()) {
        if let Some(dir) = crate_dir(line.trim())
            && !out.contains(&dir)
        {
            out.push(dir);
        }
    }
    out.sort();
    Ok(out)
}

fn crate_dir(manifest: &str) -> Option<String> {
    let dir = manifest.strip_suffix("Cargo.toml")?.trim_end_matches('/');
    let probe = format!("{dir}/");
    let skip = dir.is_empty()
        || NOT_UI.iter().any(|p| probe.starts_with(p))
        || dir.split('/').any(|s| s == "target" || s == "node_modules");
    (!skip).then(|| dir.to_string())
}

/// Crate chứa file `rel` (crate lồng nhau: lấy crate sâu nhất).
pub fn crate_of<'a>(rel: &str, crates: &'a [String]) -> Option<&'a str> {
    crates.iter().map(String::as_str).filter(|c| rel.starts_with(&format!("{c}/"))).max_by_key(|c| c.len())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ui_paths() {
        assert!(is_ui_rs("tools/erd-gpui-trial/src/main.rs"));
        assert!(!is_ui_rs("rust/crates/core/src/a.rs"));
        assert!(!is_ui_rs("tools/s3b-check/src/main.rs"));
        assert!(!is_ui_rs("tools/erd-gpui-trial/target/debug/build/x.rs"));
        assert!(is_ui_test("tools/erd-gpui-trial/tests/layout.rs"));
        assert!(is_ui_test("tools/erd-gpui-trial/tests/unit/a.rs"));
        assert!(!is_ui_test("tools/erd-gpui-trial/src/tests.rs"));
        assert!(!is_ui_test("tools/erd-gpui-trial/src/view.rs"));
    }

    #[test]
    fn crate_dirs() {
        assert_eq!(crate_dir("tools/erd-gpui-trial/Cargo.toml").as_deref(), Some("tools/erd-gpui-trial"));
        assert_eq!(crate_dir("rust/Cargo.toml"), None);
        assert_eq!(crate_dir("rust/crates/s3b_ffi/Cargo.toml"), None);
        assert_eq!(crate_dir("tools/s3b-check/Cargo.toml"), None);
        assert_eq!(crate_dir("Cargo.toml"), None);
        let c = vec!["tools/a".to_string(), "tools/a/inner".to_string()];
        assert_eq!(crate_of("tools/a/inner/src/x.rs", &c), Some("tools/a/inner"));
        assert_eq!(crate_of("tools/a/src/x.rs", &c), Some("tools/a"));
        assert_eq!(crate_of("tools/ab/src/x.rs", &c), None);
    }
}
