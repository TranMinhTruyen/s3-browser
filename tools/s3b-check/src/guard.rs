//! `guard`: hook `PreToolUse` (Edit|Write) trong frontmatter của agent code và tester, ép luật TDD ngay lúc sửa file:
//! agent code không sửa file test; tester chỉ sửa file test của lớp mình và log dưới `sprints/`.
//! Đọc JSON của hook từ stdin. Cho phép: exit 0, không in gì. Chặn: exit 2, lý do ra stderr (Claude Code đưa lại cho agent).
//! Đường dẫn test giống `testing.md` §TDD: agent code. File `.rs` khác dưới `rust/`: chỉ xét các dòng nối test (`#[cfg(test)]`, `#[path`, `mod tests;`).

use std::path::Path;
use std::process::ExitCode;

#[derive(Clone, Copy, PartialEq, Debug)]
enum Role {
    Coder,
    Tester,
}

#[derive(Clone, Copy, PartialEq, Debug)]
enum Layer {
    Rust,
    Go,
    Fe,
}

#[derive(PartialEq, Debug)]
enum Kind {
    /// File test của một lớp.
    Test(Layer),
    /// File nguồn Rust: có thể chứa dòng nối test ở cuối.
    RustSrc,
    /// Log, báo cáo của sprint.
    Sprint,
    Other,
}

pub fn main(args: &[String]) -> ExitCode {
    match run(args) {
        Ok(None) => ExitCode::SUCCESS,
        Ok(Some(reason)) => {
            eprintln!("s3b-check guard: {reason}");
            ExitCode::from(2)
        }
        Err(e) => {
            // Chặn khi không đọc được đầu vào: thà dừng một lần sửa còn hơn để lọt sửa test.
            eprintln!("s3b-check guard: {e} (chặn để an toàn; kiểm phiên bản s3b-check và Claude Code)");
            ExitCode::from(2)
        }
    }
}

fn run(args: &[String]) -> Result<Option<String>, String> {
    crate::reject_unknown(args, &["--role", "--layer"], &[])?;
    let role = match crate::flag_values(args, "--role")?.last().map(String::as_str) {
        Some("coder") => Role::Coder,
        Some("tester") => Role::Tester,
        _ => return Err("cần --role coder|tester".into()),
    };
    let layer = match crate::flag_values(args, "--layer")?.last().map(String::as_str) {
        Some("rust") => Some(Layer::Rust),
        Some("go") => Some(Layer::Go),
        Some("fe") => Some(Layer::Fe),
        None => None,
        Some(v) => return Err(format!("--layer lạ: {v}")),
    };
    if role == Role::Tester && layer.is_none() {
        return Err("tester cần --layer rust|go|fe".into());
    }
    let mut input = String::new();
    std::io::Read::read_to_string(&mut std::io::stdin(), &mut input).map_err(|e| format!("đọc stdin: {e}"))?;
    let v: serde_json::Value = serde_json::from_str(&input).map_err(|e| format!("JSON của hook lỗi: {e}"))?;
    let tool = v["tool_name"].as_str().unwrap_or_default();
    if tool != "Edit" && tool != "Write" {
        return Ok(None);
    }
    let ti = &v["tool_input"];
    let file = ti["file_path"].as_str().ok_or("thiếu tool_input.file_path")?;
    let cwd = v["cwd"].as_str().unwrap_or(".");
    let root = std::env::var("CLAUDE_PROJECT_DIR").ok().filter(|s| !s.is_empty()).unwrap_or_else(|| repo_root(cwd));
    let Some(rel) = relative(&root, cwd, file) else {
        return Ok(None); // ngoài repo: không thuộc luật TDD
    };
    let edit = match tool {
        "Edit" => Change::Edit {
            old: ti["old_string"].as_str().unwrap_or_default(),
            new: ti["new_string"].as_str().unwrap_or_default(),
        },
        _ => Change::Write {
            current: std::fs::read(Path::new(&root).join(&rel)).ok().map(|b| String::from_utf8_lossy(&b).into_owned()),
            new: ti["content"].as_str().unwrap_or_default(),
        },
    };
    Ok(decide(role, layer, &rel, &edit))
}

enum Change<'a> {
    Edit { old: &'a str, new: &'a str },
    Write { current: Option<String>, new: &'a str },
}

fn decide(role: Role, layer: Option<Layer>, rel: &str, change: &Change) -> Option<String> {
    let kind = classify(rel);
    match (role, &kind) {
        (Role::Coder, Kind::Test(_)) => Some(format!(
            "agent code không được sửa file test `{rel}` (testing.md §TDD: agent code). Test sai hoặc mâu thuẫn plan → ghi \"Test cần tester xem\" trong log."
        )),
        (Role::Coder, Kind::RustSrc) => {
            let (before, after) = change.split(true);
            (before != after).then(|| {
                format!("agent code không được thêm, sửa hay xoá dòng nối test (`#[cfg(test)]`, `#[path`, `mod tests;`) trong `{rel}`; đó là việc của rust-tester.")
            })
        }
        (Role::Coder, _) => None,
        (Role::Tester, Kind::Sprint) => None,
        (Role::Tester, Kind::Test(l)) if Some(*l) == layer => None,
        (Role::Tester, Kind::Test(_)) => {
            Some(format!("file test `{rel}` thuộc lớp khác; mỗi tester chỉ sửa test của lớp mình."))
        }
        (Role::Tester, Kind::RustSrc) if layer == Some(Layer::Rust) => {
            if let Change::Write { current: None, .. } = change {
                return Some(format!(
                    "tester không tạo file nguồn `{rel}`; unit test đặt ở `rust/tests/unit/` (rust.md §Lệnh), crate UI Rust ở `<crate>/tests/`."
                ));
            }
            let (before, after) = change.split(false);
            (before != after).then(|| {
                format!("trong `{rel}` tester chỉ được sửa các dòng nối test ở cuối file (`#[cfg(test)]`, `#[path`, `mod tests;`), không sửa code production.")
            })
        }
        (Role::Tester, _) => Some(format!(
            "tester không sửa code production `{rel}`. Code sai hay khó test → ghi \"Lỗi cho <agent code>\" hoặc \"Cần refactor để test được\" trong log."
        )),
    }
}

impl Change<'_> {
    /// Hai bên của thay đổi, chỉ giữ dòng nối test (`markers = true`) hoặc chỉ giữ dòng còn lại (`false`), bỏ dòng trống.
    fn split(&self, markers: bool) -> (Vec<String>, Vec<String>) {
        let pick = |s: &str| -> Vec<String> {
            s.lines().map(str::trim).filter(|l| !l.is_empty() && is_marker(l) == markers).map(String::from).collect()
        };
        match self {
            Change::Edit { old, new } => (pick(old), pick(new)),
            Change::Write { current, new } => (pick(current.as_deref().unwrap_or_default()), pick(new)),
        }
    }
}

fn is_marker(line: &str) -> bool {
    line.contains("#[cfg(test)]")
        || line.starts_with("#[path")
        || line.starts_with("mod tests;")
        || line.ends_with("mod tests;")
}

fn classify(rel: &str) -> Kind {
    let parts: Vec<&str> = rel.split('/').collect();
    if parts.first() == Some(&"sprints") {
        return Kind::Sprint;
    }
    if rel.starts_with("frontend/src/test/") {
        return Kind::Test(Layer::Fe);
    }
    if rel.ends_with("_test.go")
        || (parts.contains(&"testdata") && parts.first() != Some(&"frontend") && parts.first() != Some(&"rust"))
    {
        return Kind::Test(Layer::Go);
    }
    if crate::ui::is_ui_test(rel) {
        return Kind::Test(Layer::Rust);
    }
    if crate::ui::is_ui_rs(rel) {
        return Kind::RustSrc;
    }
    if parts.first() == Some(&"rust") {
        let in_tests =
            rel.starts_with("rust/tests/") || (parts.len() > 3 && parts[1] == "crates" && parts[3] == "tests");
        if in_tests {
            return Kind::Test(Layer::Rust);
        }
        if rel.ends_with(".rs") {
            return Kind::RustSrc;
        }
    }
    Kind::Other
}

fn repo_root(cwd: &str) -> String {
    crate::git::git(Path::new(cwd), &["rev-parse", "--show-toplevel"])
        .map(|s| s.trim().to_string())
        .unwrap_or_else(|_| cwd.to_string())
}

/// Đường dẫn trong repo dạng `a/b.ext`; `None` khi nằm ngoài repo.
fn relative(root: &str, cwd: &str, file: &str) -> Option<String> {
    let root = normalize(root);
    let f = file.replace('\\', "/");
    let abs = if is_absolute(&f) { normalize(&f) } else { normalize(&format!("{}/{}", normalize(cwd), f)) };
    let (a, r) = if cfg!(windows) { (abs.to_lowercase(), root.to_lowercase()) } else { (abs.clone(), root.clone()) };
    if a == r {
        return None;
    }
    let rest = a.strip_prefix(&format!("{r}/"))?;
    // Lấy lại đúng hoa thường từ `abs` (chỉ khác ở Windows).
    Some(abs[abs.len() - rest.len()..].to_string())
}

fn is_absolute(p: &str) -> bool {
    p.starts_with('/') || (p.len() > 1 && p.as_bytes()[1] == b':')
}

/// `\` → `/`, `/c/x` (Git Bash) → `c:/x`, bỏ `.` và xử lý `..` theo chữ, bỏ `/` cuối.
fn normalize(p: &str) -> String {
    let mut s = p.replace('\\', "/");
    let b = s.as_bytes();
    if cfg!(windows) && b.len() >= 3 && b[0] == b'/' && b[1].is_ascii_alphabetic() && b[2] == b'/' {
        s = format!("{}:{}", b[1] as char, &s[2..]);
    }
    if s.len() > 1 && s.as_bytes()[1] == b':' {
        s = format!("{}{}", s[..1].to_ascii_lowercase(), &s[1..]);
    }
    let lead = if s.starts_with('/') { "/" } else { "" };
    let mut out: Vec<&str> = Vec::new();
    for seg in s.split('/') {
        match seg {
            "" | "." => {}
            ".." => {
                out.pop();
            }
            x => out.push(x),
        }
    }
    format!("{lead}{}", out.join("/"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn edit<'a>(old: &'a str, new: &'a str) -> Change<'a> {
        Change::Edit { old, new }
    }

    #[test]
    fn classify_paths() {
        assert_eq!(classify("frontend/src/test/pages/A.test.tsx"), Kind::Test(Layer::Fe));
        assert_eq!(classify("internal/modules/s3/s3_test.go"), Kind::Test(Layer::Go));
        assert_eq!(classify("internal/modules/s3/testdata/a.xml"), Kind::Test(Layer::Go));
        assert_eq!(classify("rust/tests/unit/driver/pg.rs"), Kind::Test(Layer::Rust));
        assert_eq!(classify("rust/crates/core/tests/a.rs"), Kind::Test(Layer::Rust));
        assert_eq!(classify("tools/erd-gpui-trial/tests/layout.rs"), Kind::Test(Layer::Rust));
        assert_eq!(classify("tools/erd-gpui-trial/src/view.rs"), Kind::RustSrc);
        assert_eq!(classify("tools/s3b-check/src/guard.rs"), Kind::Other);
        assert_eq!(classify("rust/src/driver/pg.rs"), Kind::RustSrc);
        assert_eq!(classify("frontend/src/pages/A.tsx"), Kind::Other);
        assert_eq!(classify("frontend/e2e/desktop.fixtures.ts"), Kind::Other);
        assert_eq!(classify("sprints/sprint-23/logs/a/3-go-tester.md"), Kind::Sprint);
    }

    #[test]
    fn coder_blocked_on_tests_only() {
        let c = edit("a", "b");
        assert!(decide(Role::Coder, None, "frontend/src/test/A.test.tsx", &c).is_some());
        assert!(decide(Role::Coder, None, "internal/a/a_test.go", &c).is_some());
        assert!(decide(Role::Coder, None, "rust/tests/unit/a.rs", &c).is_some());
        assert!(decide(Role::Coder, None, "frontend/src/pages/A.tsx", &c).is_none());
        assert!(decide(Role::Coder, None, "sprints/sprint-23/logs/a/4-go-backend.md", &c).is_none());
    }

    #[test]
    fn rust_src_marker_lines() {
        let tail = "}\n\n#[cfg(test)]\n#[path = \"../../tests/unit/driver/pg.rs\"]\nmod tests;\n";
        // agent code sửa thân hàm, giữ nguyên dòng nối test: cho phép
        let ok = edit("fn a() {\n    1\n}\n\n#[cfg(test)]", "fn a() {\n    2\n}\n\n#[cfg(test)]");
        assert!(decide(Role::Coder, None, "rust/src/driver/pg.rs", &ok).is_none());
        // agent code xoá dòng nối test: chặn
        assert!(decide(Role::Coder, None, "rust/src/driver/pg.rs", &edit(tail, "}\n")).is_some());
        // tester thêm dòng nối test: cho phép
        assert!(decide(Role::Tester, Some(Layer::Rust), "rust/src/driver/pg.rs", &edit("}\n", tail)).is_none());
        // tester sửa code production cùng lúc: chặn
        assert!(
            decide(
                Role::Tester,
                Some(Layer::Rust),
                "rust/src/driver/pg.rs",
                &edit("    1\n}\n", "    2\n}\n#[cfg(test)]")
            )
            .is_some()
        );
        // tester ghi đè cả file chỉ thêm dòng nối test: cho phép; tạo file nguồn mới: chặn
        let w = Change::Write {
            current: Some("fn a() {}\n".into()),
            new: "fn a() {}\n#[cfg(test)] #[path = \"x.rs\"] mod tests;\n",
        };
        assert!(decide(Role::Tester, Some(Layer::Rust), "rust/src/a.rs", &w).is_none());
        let w = Change::Write { current: None, new: "#[cfg(test)] #[path = \"x.rs\"] mod tests;\n" };
        assert!(decide(Role::Tester, Some(Layer::Rust), "rust/src/b.rs", &w).is_some());
        // agent code tạo file nguồn mới không có dòng nối test: cho phép
        let w = Change::Write { current: None, new: "fn b() {}\n" };
        assert!(decide(Role::Coder, None, "rust/src/b.rs", &w).is_none());
    }

    #[test]
    fn tester_only_own_layer_and_sprints() {
        let c = edit("a", "b");
        assert!(decide(Role::Tester, Some(Layer::Fe), "frontend/src/test/A.test.tsx", &c).is_none());
        assert!(decide(Role::Tester, Some(Layer::Fe), "frontend/src/pages/A.tsx", &c).is_some());
        assert!(decide(Role::Tester, Some(Layer::Fe), "internal/a/a_test.go", &c).is_some());
        assert!(decide(Role::Tester, Some(Layer::Go), "internal/a/a_test.go", &c).is_none());
        assert!(decide(Role::Tester, Some(Layer::Go), "internal/a/a.go", &c).is_some());
        assert!(decide(Role::Tester, Some(Layer::Go), "sprints/sprint-23/logs/a/2-go-tester.md", &c).is_none());
        assert!(decide(Role::Tester, Some(Layer::Rust), "frontend/src/test/A.test.tsx", &c).is_some());
    }

    #[test]
    fn relative_paths() {
        assert_eq!(relative("/r/repo", "/r/repo", "/r/repo/frontend/src/a.ts").as_deref(), Some("frontend/src/a.ts"));
        assert_eq!(
            relative("/r/repo", "/r/repo/frontend", "src/test/a.test.ts").as_deref(),
            Some("frontend/src/test/a.test.ts")
        );
        assert_eq!(
            relative("/r/repo", "/r/repo/frontend", "../internal/a_test.go").as_deref(),
            Some("internal/a_test.go")
        );
        assert_eq!(relative("/r/repo", "/r/repo", "/tmp/out.txt"), None);
        assert_eq!(relative("/r/repo", "/r/repo", "/r/repo2/a.ts"), None);
        assert_eq!(
            relative("C:\\r\\repo", "C:\\r\\repo", "C:\\r\\repo\\internal\\a_test.go").as_deref(),
            Some("internal/a_test.go")
        );
        assert_eq!(relative("c:/r/repo", "c:/r/repo", "C:\\r\\repo\\a.go").as_deref(), Some("a.go"));
    }

    #[test]
    fn ui_crate_tests_belong_to_rust_tester() {
        let w = Change::Write { current: None, new: "#[test] fn a() {}\n" };
        assert!(decide(Role::Tester, Some(Layer::Rust), "tools/erd-gpui-trial/tests/layout.rs", &w).is_none());
        assert!(decide(Role::Coder, None, "tools/erd-gpui-trial/tests/layout.rs", &w).is_some());
        assert!(decide(Role::Tester, Some(Layer::Fe), "tools/erd-gpui-trial/tests/layout.rs", &w).is_some());
        let code = Change::Write { current: None, new: "fn view() {}\n" };
        assert!(decide(Role::Coder, None, "tools/erd-gpui-trial/src/view.rs", &code).is_none());
        assert!(decide(Role::Tester, Some(Layer::Rust), "tools/erd-gpui-trial/src/view.rs", &code).is_some());
    }
}
