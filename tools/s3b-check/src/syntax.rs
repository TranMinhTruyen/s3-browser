//! `syntax`: hook `PostToolUse` (Edit|Write) trong frontmatter của agent code và tester: kiểm cú pháp
//! đúng file vừa ghi, để agent sửa ngay ở lượt sau thay vì dồn lỗi tới lần biên dịch hay `verify`.
//! Go: `gofmt -e`; Rust: parse bằng `syn`; TS/JS: `biome check` chỉ phần parse (`frontend/node_modules`).
//! Lỗi cú pháp: exit 2, lỗi ra stderr (Claude Code đưa lại cho agent). File khác, thiếu công cụ, lỗi đầu vào:
//! exit 0 (hook sau khi ghi không chặn được gì, nên không làm phiền agent khi chính hook có vấn đề).

use std::path::{Path, PathBuf};
use std::process::{Command, ExitCode};

const MAX_LINES: usize = 20;

pub fn main(args: &[String]) -> ExitCode {
    match run(args) {
        Ok(Some(errors)) => {
            eprintln!("s3b-check syntax: lỗi cú pháp, sửa trước khi làm tiếp:\n{errors}");
            ExitCode::from(2)
        }
        Ok(None) => ExitCode::SUCCESS,
        Err(e) => {
            eprintln!("s3b-check syntax: bỏ qua ({e})");
            ExitCode::SUCCESS
        }
    }
}

fn run(args: &[String]) -> Result<Option<String>, String> {
    crate::reject_unknown(args, &[], &[])?;
    let mut input = String::new();
    std::io::Read::read_to_string(&mut std::io::stdin(), &mut input).map_err(|e| format!("đọc stdin: {e}"))?;
    let Some(path) = edited_file(&input)? else { return Ok(None) };
    check(&path)
}

/// File vừa được Edit/Write (đường dẫn tuyệt đối); `None` với tool khác.
fn edited_file(input: &str) -> Result<Option<PathBuf>, String> {
    let v: serde_json::Value = serde_json::from_str(input).map_err(|e| format!("JSON của hook lỗi: {e}"))?;
    if !matches!(v["tool_name"].as_str(), Some("Edit" | "Write" | "MultiEdit")) {
        return Ok(None);
    }
    let file = v["tool_input"]["file_path"].as_str().ok_or("thiếu tool_input.file_path")?;
    let p = PathBuf::from(file);
    Ok(Some(if p.is_absolute() { p } else { Path::new(v["cwd"].as_str().unwrap_or(".")).join(p) }))
}

/// Lỗi cú pháp của file (đã gộp, tối đa `MAX_LINES` dòng); `None` khi đúng hoặc không kiểm loại file này.
pub fn check(path: &Path) -> Result<Option<String>, String> {
    let ext = path.extension().and_then(|e| e.to_str()).unwrap_or_default();
    match ext {
        "rs" => Ok(rust(path)),
        "go" => go(path),
        "ts" | "tsx" | "mts" | "cts" | "js" | "jsx" | "mjs" | "cjs" => biome(path),
        _ => Ok(None),
    }
}

fn rust(path: &Path) -> Option<String> {
    let src = std::fs::read_to_string(path).ok()?;
    let err = syn::parse_file(&src).err()?;
    let at = err.span().start();
    Some(format!("{}:{}:{}: {err}", path.display(), at.line, at.column + 1))
}

fn go(path: &Path) -> Result<Option<String>, String> {
    let out = match Command::new("gofmt").arg("-e").arg(path).output() {
        Ok(o) => o,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Err("không thấy gofmt trong PATH".into()),
        Err(e) => return Err(format!("chạy gofmt: {e}")),
    };
    Ok((!out.status.success()).then(|| first_lines(&String::from_utf8_lossy(&out.stderr))))
}

fn biome(path: &Path) -> Result<Option<String>, String> {
    let Some((exe, dir)) = find_biome(path) else {
        return Err("không thấy frontend/node_modules/.bin/biome".into());
    };
    let out = Command::new(&exe)
        .args([
            "check",
            "--formatter-enabled=false",
            "--linter-enabled=false",
            "--no-errors-on-unmatched",
            "--colors=off",
        ])
        .arg(path)
        .current_dir(&dir)
        .output()
        .map_err(|e| format!("chạy biome: {e}"))?;
    if out.status.success() {
        return Ok(None);
    }
    let text = format!("{}{}", String::from_utf8_lossy(&out.stdout), String::from_utf8_lossy(&out.stderr));
    let errors = parse_diagnostics(&text);
    Ok((!errors.is_empty()).then(|| first_lines(&errors)))
}

/// Chỉ giữ chẩn đoán `parse` của biome (dòng `<file>:<dòng>:<cột> parse ━━━` và dòng `×` ngay sau);
/// bỏ phần assist (sắp import) vì đó không phải lỗi cú pháp.
fn parse_diagnostics(text: &str) -> String {
    let mut out = Vec::new();
    let mut lines = text.lines();
    while let Some(l) = lines.next() {
        let Some(head) = l.split_once(" parse ").map(|(h, _)| h.trim()) else { continue };
        if !head.contains(':') {
            continue;
        }
        let msg = lines.by_ref().map(str::trim).find(|m| m.starts_with('×')).unwrap_or("×");
        out.push(format!("{head}: {}", msg.trim_start_matches('×').trim()));
    }
    out.join("\n")
}

/// `biome` của `frontend/` (hoặc thư mục `node_modules` gần nhất phía trên file) và thư mục để chạy nó.
fn find_biome(path: &Path) -> Option<(PathBuf, PathBuf)> {
    let name = if cfg!(windows) { "biome.exe" } else { "biome" };
    for dir in path.ancestors().skip(1) {
        for base in [dir.to_path_buf(), dir.join("frontend")] {
            let exe = base.join("node_modules").join(".bin").join(name);
            if exe.is_file() {
                return Some((exe, base));
            }
        }
    }
    None
}

fn first_lines(text: &str) -> String {
    let lines: Vec<&str> = text.lines().filter(|l| !l.trim().is_empty()).collect();
    let mut out = lines.iter().take(MAX_LINES).copied().collect::<Vec<_>>().join("\n");
    if lines.len() > MAX_LINES {
        out.push_str(&format!("\n... (+{} dòng)", lines.len() - MAX_LINES));
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp(name: &str, body: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("s3b-syntax-{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        let p = d.join(name);
        std::fs::write(&p, body).unwrap();
        p
    }

    #[test]
    fn rust_ok_and_broken() {
        let ok = temp(
            "ok.rs",
            "fn a(x: &str) -> usize {\n    if let Some(c) = x.chars().next() && c.is_alphabetic() { 1 } else { 0 }\n}\n",
        );
        assert_eq!(check(&ok).unwrap(), None);
        let bad = temp("bad.rs", "fn a() {\n    let x = ;\n}\n");
        let msg = check(&bad).unwrap().expect("phải báo lỗi");
        assert!(msg.contains("bad.rs:2:"), "{msg}");
    }

    #[test]
    fn go_ok_and_broken() {
        if Command::new("gofmt").arg("-h").output().is_err() {
            return; // máy không có Go
        }
        let ok = temp("ok.go", "package a\n\nfunc F() int { return 1 }\n");
        assert_eq!(check(&ok).unwrap(), None);
        let bad = temp("bad.go", "package a\n\nfunc F() int { return 1\n");
        assert!(check(&bad).unwrap().is_some());
    }

    #[test]
    fn other_files_are_skipped() {
        let md = temp("a.md", "# không phải code {");
        assert_eq!(check(&md).unwrap(), None);
    }

    #[test]
    fn hook_input() {
        let edit = r#"{"tool_name":"Edit","cwd":"/r","tool_input":{"file_path":"src/a.rs"}}"#;
        assert_eq!(edited_file(edit).unwrap(), Some(PathBuf::from("/r/src/a.rs")));
        let read = r#"{"tool_name":"Read","tool_input":{"file_path":"/r/a.rs"}}"#;
        assert_eq!(edited_file(read).unwrap(), None);
        assert!(edited_file("không phải json").is_err());
    }

    #[test]
    fn biome_parse_lines_only() {
        let out = "src/bad.ts:1:29 parse ━━━━━━\n\n  × expected `,` but instead found `=>`\n  > 1 │ x\nsrc/a.ts organizeImports ━━━\n  × The imports are not sorted.\n";
        assert_eq!(parse_diagnostics(out), "src/bad.ts:1:29: expected `,` but instead found `=>`");
        assert_eq!(parse_diagnostics("src/a.ts assist/source/organizeImports ━━━\n  × not sorted"), "");
    }

    #[test]
    fn long_output_is_cut() {
        let text = (0..30).map(|i| format!("dòng {i}")).collect::<Vec<_>>().join("\n");
        let out = first_lines(&text);
        assert_eq!(out.lines().count(), MAX_LINES + 1);
        assert!(out.ends_with("(+10 dòng)"));
    }
}
