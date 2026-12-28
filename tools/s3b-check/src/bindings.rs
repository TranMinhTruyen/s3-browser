//! `bindings`: gom skill `wails3-bindings` thành một lệnh.
//! - Mặc định (Phần A + B): `go build ./...`, nhớ bindings cũ trong bộ nhớ, sinh lại bằng lệnh cố định,
//!   so file thêm/xoá/sửa và export đổi, kiểm import `@wails/...`, chạy `tsc --noEmit`.
//! - `--check` (chỉ Phần B, không sinh): kiểm import và bindings cũ (file Go mới hơn file binding mới nhất).
//!   In đúng mẫu "## Wails bindings" của skill.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

use crate::jobs::{Captured, capture, grep};
use crate::{git::git, reject_unknown};

/// Lệnh sinh cố định (`docs/conventions/go.md` §Lệnh); Wails đổi cờ thì báo lỗi, không tự đổi.
const GENERATE: &[&str] = &["tool", "wails3", "generate", "bindings", "-f", "-tags=wailsgen", "-clean=true", "-ts"];
const GENERATE_TEXT: &str = "go tool wails3 generate bindings -f \"-tags=wailsgen\" -clean=true -ts";
/// Thư mục Go mà bindings sinh từ đó (bước 4 Phần B của skill).
const GO_SOURCES: &[&str] = &["main.go", "internal/handlers", "internal/modules", "models"];
const MAX_LINES: usize = 20;

pub fn run(args: &[String]) -> Result<bool, String> {
    reject_unknown(args, &[], &["--check", "--no-tsc"])?;
    let check_only = args.iter().any(|a| a == "--check");
    let tsc = !check_only && !args.iter().any(|a| a == "--no-tsc");
    let root = PathBuf::from(git(Path::new("."), &["rev-parse", "--show-toplevel"])?.trim());
    let dir = root.join("frontend/bindings");
    let mut out = Report::default();

    if check_only {
        out.generate = "KHÔNG CHẠY (chỉ kiểm tra)".into();
        out.stale = stale(&root, &dir);
    } else {
        let go = which("go");
        let build = capture(&go, &["build", "./..."], &root, Duration::from_secs(600));
        if !build.ok() {
            out.generate = "KHÔNG CHẠY (go build lỗi, sửa Go trước)".into();
            out.errors = error_lines(&build);
            out.print();
            return Ok(false);
        }
        let before = read_tree(&dir);
        let generated = capture(&go, GENERATE, &root, Duration::from_secs(600));
        if !generated.ok() {
            out.generate = "LỖI (cờ có thể đã đổi: chạy `go tool wails3 generate bindings -help`, báo người dùng, không tự đổi cờ)".into();
            out.errors = error_lines(&generated);
            out.print();
            return Ok(false);
        }
        out.generate = "THÀNH CÔNG".into();
        out.changes = if before.is_empty() {
            vec![("(chưa có bindings trước đó)".into(), "mới".into(), String::new())]
        } else {
            diff(&before, &read_tree(&dir))
        };
    }
    if dir.is_dir() {
        out.missing = missing_imports(&root, &dir);
    }
    out.tsc = if tsc { run_tsc(&root, &mut out.tsc_lines) } else { "BỎ QUA (--check hoặc --no-tsc)".into() };
    let ok = out.errors.is_empty() && out.missing.is_empty() && out.stale.is_empty() && !out.tsc.starts_with("FAIL");
    out.print();
    Ok(ok)
}

#[derive(Default)]
struct Report {
    generate: String,
    tsc: String,
    tsc_lines: Vec<String>,
    stale: Vec<String>,
    changes: Vec<(String, String, String)>,
    missing: Vec<String>,
    errors: Vec<String>,
}

impl Report {
    fn print(&self) {
        println!("## Wails bindings");
        println!("- Lệnh sinh: `{GENERATE_TEXT}`: {}", self.generate);
        for e in &self.errors {
            println!("  - {e}");
        }
        println!("- tsc --noEmit: {}", if self.tsc.is_empty() { "BỎ QUA (chưa tới bước này)" } else { &self.tsc });
        if self.stale.is_empty() {
            println!("- Bindings cũ: KHÔNG");
        } else {
            println!("- Bindings cũ: CÓ THỂ ({})", self.stale.join(", "));
        }
        if !self.changes.is_empty() {
            println!("\n### Binding thay đổi\n| File | Loại (mới/xoá/sửa) | Hàm / model thay đổi |\n|---|---|---|");
            for (f, kind, names) in &self.changes {
                println!("| {f} | {kind} | {} |", names.replace('|', "/"));
            }
        }
        if !self.missing.is_empty() || !self.tsc_lines.is_empty() {
            println!("\n### Chỗ frontend cần sửa");
            for m in self.missing.iter().chain(&self.tsc_lines) {
                println!("- {m}");
            }
        }
        let clean =
            self.changes.is_empty() && self.missing.is_empty() && self.stale.is_empty() && self.errors.is_empty();
        if clean && !self.tsc.starts_with("FAIL") {
            println!("\nBindings khớp, frontend không cần sửa.");
        }
    }
}

/// Đường dẫn lệnh; trên Windows thêm `.exe` để `Command` không phụ thuộc PATHEXT.
fn which(name: &str) -> PathBuf {
    PathBuf::from(if cfg!(windows) { format!("{name}.exe") } else { name.to_string() })
}

fn error_lines(c: &Captured) -> Vec<String> {
    if c.timed_out {
        return vec!["hết giờ".into()];
    }
    let mut lines = grep(&c.text, &["error", "Error", "ERROR", "flag provided but not defined", ".go:"], MAX_LINES);
    if lines.is_empty() {
        let all: Vec<&str> = c.text.lines().collect();
        lines = all[all.len().saturating_sub(8)..].iter().map(|l| l.to_string()).collect();
    }
    lines
}

/// Mọi file dưới `dir` (đường dẫn tương đối dạng `/`) → nội dung.
fn read_tree(dir: &Path) -> BTreeMap<String, String> {
    let mut out = BTreeMap::new();
    let mut stack = vec![dir.to_path_buf()];
    while let Some(d) = stack.pop() {
        let Ok(entries) = std::fs::read_dir(&d) else { continue };
        for e in entries.flatten() {
            let p = e.path();
            if p.is_dir() {
                stack.push(p);
            } else if let (Ok(rel), Ok(text)) = (p.strip_prefix(dir), std::fs::read_to_string(&p)) {
                out.insert(rel.to_string_lossy().replace('\\', "/"), text);
            }
        }
    }
    out
}

/// So hai cây bindings: file mới, xoá, sửa; với file sửa, liệt kê export thêm/bỏ/đổi.
fn diff(before: &BTreeMap<String, String>, after: &BTreeMap<String, String>) -> Vec<(String, String, String)> {
    let mut rows = Vec::new();
    for (f, new) in after {
        match before.get(f) {
            None => rows.push((f.clone(), "mới".into(), export_names(new).into_iter().collect::<Vec<_>>().join(", "))),
            Some(old) if old != new => rows.push((f.clone(), "sửa".into(), export_changes(old, new))),
            _ => {}
        }
    }
    for f in before.keys().filter(|f| !after.contains_key(*f)) {
        rows.push((f.clone(), "xoá".into(), export_names(&before[f]).into_iter().collect::<Vec<_>>().join(", ")));
    }
    rows
}

/// Tên sau `export function|class|enum|type|interface|const`.
fn export_names(text: &str) -> BTreeSet<String> {
    exports(text).into_keys().collect()
}

/// Tên export → dòng khai báo cùng các dòng thân của class/interface (field), để thấy đổi kiểu.
fn exports(text: &str) -> BTreeMap<String, String> {
    let mut out: BTreeMap<String, String> = BTreeMap::new();
    let mut current: Option<String> = None;
    for line in text.lines() {
        let t = line.trim();
        if let Some(name) = export_name(t) {
            out.insert(name.clone(), t.to_string());
            current = Some(name);
        } else if let Some(name) = &current {
            if t == "}" || t.is_empty() {
                current = None;
            } else if !t.starts_with("//") && !t.starts_with('*') && !t.starts_with("/*") {
                out.entry(name.clone()).or_default().push_str(&format!("\n{t}"));
            }
        }
    }
    out
}

fn export_name(line: &str) -> Option<String> {
    let rest = line.strip_prefix("export ")?;
    let rest = rest.strip_prefix("default ").unwrap_or(rest);
    let rest = rest.strip_prefix("async ").unwrap_or(rest);
    let kinds = ["function ", "class ", "enum ", "type ", "interface ", "const ", "let "];
    let rest = kinds.iter().find_map(|k| rest.strip_prefix(k))?;
    let name: String = rest.chars().take_while(|c| c.is_alphanumeric() || *c == '_' || *c == '$').collect();
    (!name.is_empty()).then_some(name)
}

fn export_changes(old: &str, new: &str) -> String {
    let (a, b) = (exports(old), exports(new));
    let mut parts = Vec::new();
    let added: Vec<&String> = b.keys().filter(|k| !a.contains_key(*k)).collect();
    let removed: Vec<&String> = a.keys().filter(|k| !b.contains_key(*k)).collect();
    let changed: Vec<&String> = b.keys().filter(|k| a.get(*k).is_some_and(|v| v != &b[*k])).collect();
    for (label, names) in [("thêm", added), ("bỏ", removed), ("đổi", changed)] {
        if !names.is_empty() {
            parts.push(format!("{label}: {}", names.iter().map(|s| s.as_str()).collect::<Vec<_>>().join(", ")));
        }
    }
    if parts.is_empty() { "chỉ đổi phần thân hoặc chú thích".into() } else { parts.join("; ") }
}

/// Số đường dẫn `@wails/...` hỏng tối đa in ra (mỗi đường dẫn một dòng, kèm số chỗ dùng).
const MAX_MISSING: usize = 15;

/// Import `@wails/...` trong `frontend/src` trỏ tới file/thư mục không có trong bindings, gộp theo đường dẫn.
fn missing_imports(root: &Path, bindings: &Path) -> Vec<String> {
    let mut by_spec: BTreeMap<String, Vec<String>> = BTreeMap::new();
    for (spec, at) in broken_imports(root, bindings) {
        by_spec.entry(spec).or_default().push(at);
    }
    let mut out: Vec<String> = by_spec
        .iter()
        .take(MAX_MISSING)
        .map(|(spec, at)| {
            let more = if at.len() > 1 { format!(" (+{} chỗ khác)", at.len() - 1) } else { String::new() };
            format!(
                "{}: import `@wails/{spec}` không có trong bindings{more}. Agent nên sửa: react-frontend | go-backend",
                at[0]
            )
        })
        .collect();
    if by_spec.len() > MAX_MISSING {
        out.push(format!("… còn {} đường dẫn `@wails/...` hỏng khác", by_spec.len() - MAX_MISSING));
    }
    out
}

/// (đường dẫn sau `@wails/`, link `[file:dòng](file#Ldòng)`) cho mỗi import hỏng, đã sắp xếp.
fn broken_imports(root: &Path, bindings: &Path) -> Vec<(String, String)> {
    let src = root.join("frontend/src");
    let mut out = Vec::new();
    let mut stack = vec![src.clone()];
    while let Some(d) = stack.pop() {
        let Ok(entries) = std::fs::read_dir(&d) else { continue };
        for e in entries.flatten() {
            let p = e.path();
            if p.is_dir() {
                stack.push(p);
                continue;
            }
            if !matches!(p.extension().and_then(|x| x.to_str()), Some("ts" | "tsx")) {
                continue;
            }
            let Ok(text) = std::fs::read_to_string(&p) else { continue };
            for (n, line) in text.lines().enumerate() {
                for spec in wails_specs(line) {
                    let base = bindings.join(&spec);
                    let found = ["ts", "d.ts", "js"].iter().any(|x| bindings.join(format!("{spec}.{x}")).exists())
                        || base.is_dir();
                    if !found {
                        let rel = p.strip_prefix(root).unwrap_or(&p).to_string_lossy().replace('\\', "/");
                        out.push((spec, format!("[{rel}:{}]({rel}#L{})", n + 1, n + 1)));
                    }
                }
            }
        }
    }
    out.sort();
    out
}

/// Đường dẫn sau `@wails/` trong `from '...'`, `import('...')`, `import '...'` (nháy đơn hoặc kép).
fn wails_specs(line: &str) -> Vec<String> {
    let mut out = Vec::new();
    for q in ['\'', '"'] {
        let pat = format!("{q}@wails/");
        let mut rest = line;
        while let Some(i) = rest.find(&pat) {
            let after = &rest[i + pat.len()..];
            let Some(end) = after.find(q) else { break };
            out.push(after[..end].to_string());
            rest = &after[end..];
        }
    }
    out
}

/// File Go nguồn mới hơn file binding mới nhất (so mtime file, không dùng mtime thư mục: pitfalls 2026-11-04).
fn stale(root: &Path, bindings: &Path) -> Vec<String> {
    let Some(newest) = newest_mtime(bindings) else { return vec!["chưa có frontend/bindings".into()] };
    let mut out = Vec::new();
    for s in GO_SOURCES {
        collect_newer(root, &root.join(s), newest, &mut out);
    }
    out.sort();
    out
}

fn newest_mtime(dir: &Path) -> Option<SystemTime> {
    let mut best = None;
    let mut stack = vec![dir.to_path_buf()];
    while let Some(d) = stack.pop() {
        for e in std::fs::read_dir(&d).ok()?.flatten() {
            let p = e.path();
            if p.is_dir() {
                stack.push(p);
            } else if let Ok(t) = e.metadata().and_then(|m| m.modified()) {
                best = Some(best.map_or(t, |b: SystemTime| b.max(t)));
            }
        }
    }
    best
}

fn collect_newer(root: &Path, p: &Path, than: SystemTime, out: &mut Vec<String>) {
    if p.is_dir() {
        for e in std::fs::read_dir(p).into_iter().flatten().flatten() {
            collect_newer(root, &e.path(), than, out);
        }
    } else if p.extension().is_some_and(|x| x == "go")
        && !p.to_string_lossy().ends_with("_test.go")
        && std::fs::metadata(p).and_then(|m| m.modified()).is_ok_and(|t| t > than)
    {
        out.push(p.strip_prefix(root).unwrap_or(p).to_string_lossy().replace('\\', "/"));
    }
}

/// `tsc --noEmit` trong `frontend/`; lỗi thành dòng link `file:dòng`.
fn run_tsc(root: &Path, lines: &mut Vec<String>) -> String {
    let bin = root.join("frontend/node_modules/.bin").join(if cfg!(windows) { "tsc.exe" } else { "tsc" });
    if !bin.exists() {
        return format!("BỎ QUA (không có {})", bin.display());
    }
    let c = capture(&bin, &["--noEmit", "--pretty", "false"], &root.join("frontend"), Duration::from_secs(600));
    if c.ok() {
        return "PASS".into();
    }
    for l in grep(&c.text, &["error TS"], MAX_LINES) {
        lines.push(tsc_link(&l));
    }
    if lines.is_empty() {
        lines.extend(error_lines(&c));
    }
    "FAIL".into()
}

/// `src/a.tsx(12,5): error TS2339: ...` → `[frontend/src/a.tsx:12](frontend/src/a.tsx#L12): error TS2339: ...`
fn tsc_link(line: &str) -> String {
    let Some((loc, msg)) = line.split_once("): ") else { return line.to_string() };
    let Some((file, pos)) = loc.split_once('(') else { return line.to_string() };
    let row = pos.split(',').next().unwrap_or("1");
    let file = format!("frontend/{}", file.trim().replace('\\', "/"));
    format!("[{file}:{row}]({file}#L{row}): {msg}")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exports_and_changes() {
        let old = "// gen\nexport function List(bucket: string): Promise<Item[]> {\n  return x;\n}\n\
                   export class Item {\n    \"name\": string;\n    \"size\": number;\n}\nexport function Gone() {}\n";
        let new = "export function List(bucket: string, prefix: string): Promise<Item[]> {\n  return x;\n}\n\
                   export class Item {\n    \"name\": string;\n    \"size\": string;\n}\nexport async function Added() {}\n";
        assert_eq!(export_names(old), ["Gone", "Item", "List"].map(String::from).into());
        assert_eq!(export_changes(old, new), "thêm: Added; bỏ: Gone; đổi: Item, List");
        assert_eq!(export_changes(old, &old.replace("// gen", "// gen 2")), "chỉ đổi phần thân hoặc chú thích");
    }

    #[test]
    fn diff_classifies_files() {
        let before: BTreeMap<String, String> = [("a.ts", "export const A = 1;"), ("b.ts", "export const B = 1;")]
            .map(|(k, v)| (k.into(), v.into()))
            .into();
        let after: BTreeMap<String, String> = [("a.ts", "export const A = 2;"), ("c.ts", "export type C = string;")]
            .map(|(k, v)| (k.into(), v.into()))
            .into();
        let rows = diff(&before, &after);
        assert_eq!(
            rows,
            vec![
                ("a.ts".into(), "sửa".into(), "đổi: A".into()),
                ("c.ts".into(), "mới".into(), "C".into()),
                ("b.ts".into(), "xoá".into(), "B".into()),
            ]
        );
    }

    #[test]
    fn finds_wails_import_specs() {
        assert_eq!(
            wails_specs("import { A } from '@wails/S3Browser/models/bucket'; const m = import(\"@wails/x/y\");"),
            vec!["S3Browser/models/bucket".to_string(), "x/y".to_string()]
        );
        assert!(wails_specs("import a from '@/wails/x'").is_empty());
    }

    #[test]
    fn missing_imports_and_stale_files() {
        let root = std::env::temp_dir().join("s3b-bindings-test");
        let _ = std::fs::remove_dir_all(&root);
        let b = root.join("frontend/bindings/S3Browser/models");
        std::fs::create_dir_all(&b).unwrap();
        std::fs::write(b.join("bucket.ts"), "export class Bucket {}").unwrap();
        std::fs::create_dir_all(root.join("frontend/src/pages")).unwrap();
        std::fs::write(
            root.join("frontend/src/pages/a.tsx"),
            "import { Bucket } from '@wails/S3Browser/models/bucket';\nimport { Gone } from '@wails/S3Browser/models/gone';\n",
        )
        .unwrap();
        std::fs::write(root.join("frontend/src/pages/b.ts"), "import { G } from \"@wails/S3Browser/models/gone\";\n")
            .unwrap();
        let missing = missing_imports(&root, &root.join("frontend/bindings"));
        assert_eq!(missing.len(), 1, "{missing:?}");
        assert!(missing[0].starts_with(
            "[frontend/src/pages/a.tsx:2](frontend/src/pages/a.tsx#L2): import `@wails/S3Browser/models/gone` không có trong bindings (+1 chỗ khác)"
        ));
        std::thread::sleep(std::time::Duration::from_millis(20));
        std::fs::create_dir_all(root.join("models")).unwrap();
        std::fs::write(root.join("models/bucket.go"), "package models").unwrap();
        std::fs::write(root.join("models/bucket_test.go"), "package models").unwrap();
        assert_eq!(stale(&root, &root.join("frontend/bindings")), vec!["models/bucket.go".to_string()]);
        assert_eq!(stale(&root, &root.join("nope")), vec!["chưa có frontend/bindings".to_string()]);
    }

    #[test]
    fn tsc_lines_become_links() {
        assert_eq!(
            tsc_link("src/pages/a.tsx(12,5): error TS2339: Property 'x' does not exist"),
            "[frontend/src/pages/a.tsx:12](frontend/src/pages/a.tsx#L12): error TS2339: Property 'x' does not exist"
        );
        assert_eq!(tsc_link("weird line"), "weird line");
    }
}
