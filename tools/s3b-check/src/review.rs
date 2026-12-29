//! `s3b-check review-pack`: gom ngữ cảnh vòng 1 của code-reviewer vào một file
//! (phạm vi, convention cần đọc, diff có ngữ cảnh, file mới, symbol bị đổi và nơi gọi).

use crate::git::{Scope, git};
use crate::{flag_usize, reject_unknown, temp_dir};
use std::collections::BTreeMap;

const SKIP_PREFIX: &[&str] =
    &["sprints/", "memory/", "graphify-out/", "frontend/bindings/", "internal/pkg/db/sqlc/", ".claude/"];
const SKIP_SUFFIX: &[&str] = &[".lock", "go.sum", "package-lock.json"];
/// Pathspec tìm nơi gọi: chỉ file code, bỏ code sinh và thư mục không review.
const GREP_PATHS: &[&str] = &[
    "*.go",
    "*.rs",
    "*.ts",
    "*.tsx",
    ":(exclude)sprints",
    ":(exclude)memory",
    ":(exclude)graphify-out",
    ":(exclude)frontend/bindings",
    ":(exclude)internal/pkg/db/sqlc",
];
const MAX_SYMBOLS: usize = 40;
const MAX_NEW_FILE_LINES: usize = 800;

fn reviewable(f: &str) -> bool {
    !SKIP_PREFIX.iter().any(|p| f.starts_with(p)) && !SKIP_SUFFIX.iter().any(|s| f.ends_with(s))
}

/// File đầu ra chia mục, nhớ dòng bắt đầu của từng mục để reviewer `Read` theo offset.
#[derive(Default)]
struct Doc {
    lines: Vec<String>,
    toc: Vec<(String, usize, usize)>,
}

impl Doc {
    fn section(&mut self, title: &str, body: Vec<String>) {
        let start = self.lines.len() + 1;
        self.lines.push(format!("## {title}"));
        let count = body.len();
        self.lines.extend(body);
        self.lines.push(String::new());
        self.toc.push((title.to_string(), start, count + 2));
    }
}

pub fn run(args: &[String]) -> Result<bool, String> {
    reject_unknown(args, &["--context", "--max-callers"], &[])?;
    let context = flag_usize(args, "--context", 30)?;
    let max_callers = flag_usize(args, "--max-callers", 12)?;
    let scope = Scope::load()?;
    let files: Vec<&String> = scope.files.iter().filter(|f| reviewable(f)).collect();
    if files.is_empty() {
        println!("Không có file cần review (đã bỏ sprints/, memory/, graphify-out/, code sinh tự động, lock file).");
        return Ok(true);
    }
    let tracked: Vec<&str> = files.iter().filter(|f| !scope.is_untracked(f)).map(|f| f.as_str()).collect();
    let untracked: Vec<&str> = files.iter().filter(|f| scope.is_untracked(f)).map(|f| f.as_str()).collect();
    let mut doc = Doc::default();

    // 1. Phạm vi
    let mut scope_lines: Vec<String> = Vec::new();
    if !tracked.is_empty() {
        let numstat = git(&scope.root, &[&["diff", crate::git::base(), "--numstat", "--"][..], &tracked].concat())?;
        for l in numstat.lines() {
            let mut p = l.split('\t');
            let (add, del, f) = (p.next().unwrap_or(""), p.next().unwrap_or(""), p.next().unwrap_or(""));
            let state = if scope.exists(f) { "" } else { " (đã xoá)" };
            scope_lines.push(format!("- {f}: +{add} -{del}{state}"));
        }
    }
    for f in &untracked {
        scope_lines.push(format!("- {f}: mới, {} dòng", scope.read(f).lines().count()));
    }
    doc.section("1. Phạm vi", scope_lines);

    // 2. Convention theo lớp bị chạm
    let mut conv = Vec::new();
    let touches = |p: &dyn Fn(&str) -> bool| files.iter().any(|f| p(f));
    if touches(&|f| f.ends_with(".go")) {
        conv.push("- docs/conventions/go.md".to_string());
    }
    if touches(&|f| f.starts_with("rust/")) {
        conv.push("- docs/conventions/rust.md".to_string());
    }
    if touches(&|f| f.starts_with("frontend/")) {
        conv.push("- docs/conventions/frontend.md".to_string());
    }
    if touches(&crate::ui::is_ui_rs) {
        conv.push("- docs/conventions/frontend-ui.md (crate UI Rust)".to_string());
    }
    conv.push("- docs/conventions/testing.md".to_string());
    doc.section("2. Convention cần đọc", conv);

    // 3. Diff có ngữ cảnh; đồng thời lấy symbol từ dòng đổi và tiêu đề hunk
    let mut symbols: BTreeMap<String, Vec<String>> = BTreeMap::new();
    let mut add_symbol = |name: String, file: &str| {
        let defs = symbols.entry(name).or_default();
        if !defs.iter().any(|d| d == file) {
            defs.push(file.to_string());
        }
    };
    if !tracked.is_empty() {
        let ctx = format!("-U{context}");
        let diff = git(&scope.root, &[&["diff", crate::git::base(), ctx.as_str(), "--"][..], &tracked].concat())?;
        let mut current = String::new();
        for l in diff.lines() {
            if let Some(rest) = l.strip_prefix("+++ b/") {
                current = rest.to_string();
            } else if l.starts_with("+++") || l.starts_with("---") {
                continue;
            } else if let Some(hunk) = l.strip_prefix("@@") {
                let header = hunk.split_once("@@").map_or("", |(_, h)| h.strip_prefix(' ').unwrap_or(h));
                if let Some(s) = symbol(header, ext(&current)) {
                    add_symbol(s, &current);
                }
            } else if let Some(s) =
                l.strip_prefix('+').or_else(|| l.strip_prefix('-')).and_then(|body| symbol(body, ext(&current)))
            {
                add_symbol(s, &current);
            }
        }
        let mut body = vec!["```diff".to_string()];
        body.extend(diff.lines().map(String::from));
        body.push("```".into());
        doc.section(&format!("3. Diff (git diff {})", crate::git::base()), body);
    }

    // 4. File mới: toàn bộ nội dung có số dòng
    if !untracked.is_empty() {
        let mut body = Vec::new();
        for f in &untracked {
            let text = scope.read(f);
            if text.contains('\0') {
                body.push(format!("### {f} (file nhị phân, bỏ qua)"));
                continue;
            }
            for l in text.lines() {
                if let Some(s) = symbol(l, ext(f)) {
                    add_symbol(s, f);
                }
            }
            body.push(format!("### {f}"));
            body.push("```".into());
            for (i, l) in text.lines().take(MAX_NEW_FILE_LINES).enumerate() {
                body.push(format!("{:>5}  {l}", i + 1));
            }
            let total = text.lines().count();
            if total > MAX_NEW_FILE_LINES {
                body.push(format!("… còn {} dòng, Read file để xem tiếp", total - MAX_NEW_FILE_LINES));
            }
            body.push("```".into());
        }
        doc.section("4. File mới (untracked)", body);
    }

    // 5. Nơi gọi của symbol bị đổi (git grep song song)
    let names: Vec<(&String, &Vec<String>)> = symbols.iter().take(MAX_SYMBOLS).collect();
    let results: Vec<Vec<String>> = std::thread::scope(|s| {
        let handles: Vec<_> = names
            .iter()
            .map(|(name, _)| {
                let root = &scope.root;
                s.spawn(move || {
                    let args = [&["grep", "-n", "-w", "-F", "--untracked", "-e", name.as_str(), "--"][..], GREP_PATHS]
                        .concat();
                    // git grep trả exit 1 khi không có kết quả
                    git(root, &args).unwrap_or_default().lines().map(|l| l.chars().take(220).collect()).collect()
                })
            })
            .collect();
        handles.into_iter().map(|h| h.join().unwrap_or_default()).collect()
    });
    let mut callers = Vec::new();
    for ((name, defs), hits) in names.iter().zip(results) {
        callers.push(format!("### {name} — đổi ở {} — {} kết quả", defs.join(", "), hits.len()));
        callers.extend(hits.iter().take(max_callers).cloned());
        if hits.len() > max_callers {
            callers.push(format!("… còn {} kết quả (git grep -n -w {name})", hits.len() - max_callers));
        }
    }
    if symbols.len() > MAX_SYMBOLS {
        callers.push(format!("… bỏ {} symbol (giới hạn {MAX_SYMBOLS})", symbols.len() - MAX_SYMBOLS));
    }
    doc.section("5. Symbol bị đổi và nơi gọi", callers);

    let path = temp_dir()?.join("review-pack.md");
    std::fs::write(&path, doc.lines.join("\n")).map_err(|e| format!("ghi {}: {e}", path.display()))?;
    println!("## s3b-check review-pack\n");
    println!("- File: {}", path.display());
    println!(
        "- {} dòng; {} file trong phạm vi; {} symbol",
        doc.lines.len(),
        files.len(),
        symbols.len().min(MAX_SYMBOLS)
    );
    println!("\n| Mục | offset | limit |\n|---|---|---|");
    for (title, start, count) in &doc.toc {
        println!("| {title} | {start} | {count} |");
    }
    Ok(true)
}

fn ext(f: &str) -> &str {
    f.rsplit_once('.').map_or("", |(_, e)| e)
}

fn strip_all<'a>(mut t: &'a str, prefixes: &[&str]) -> &'a str {
    while let Some(rest) = prefixes.iter().find_map(|p| t.strip_prefix(p)) {
        t = rest;
    }
    t
}

fn ident(s: &str) -> Option<String> {
    let id: String = s.chars().take_while(|c| c.is_alphanumeric() || *c == '_' || *c == '$').collect();
    (id.len() >= 3).then_some(id)
}

/// Tên symbol được khai báo trên dòng: hàm/method Go, `fn` Rust, hàm/class/type TS và `const` cấp module.
fn symbol(line: &str, ext: &str) -> Option<String> {
    let top_level = !line.starts_with([' ', '\t']);
    let t = line.trim();
    match ext {
        "go" => {
            let t = t.strip_prefix("func ")?;
            let t = if t.starts_with('(') { t[t.find(')')? + 1..].trim_start() } else { t };
            ident(t)
        }
        "rs" => {
            let t =
                strip_all(t, &["pub(crate) ", "pub(super) ", "pub ", "const ", "async ", "unsafe ", "extern \"C\" "]);
            ident(t.strip_prefix("fn ")?)
        }
        "ts" | "tsx" => {
            let t = strip_all(t, &["export ", "default ", "async ", "declare "]);
            if let Some(r) = t.strip_prefix("function ") {
                return ident(r);
            }
            let kws: &[&str] =
                if top_level { &["class ", "interface ", "type ", "enum ", "const ", "let "] } else { &[] };
            kws.iter().find_map(|k| t.strip_prefix(k)).and_then(ident)
        }
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::symbol;

    #[test]
    fn symbols_by_language() {
        assert_eq!(symbol("func (m *Module) ListObjects(ctx context.Context) {", "go").as_deref(), Some("ListObjects"));
        assert_eq!(symbol("func newClient() {", "go").as_deref(), Some("newClient"));
        assert_eq!(symbol("pub unsafe extern \"C\" fn s3b_call(p: *const u8) {", "rs").as_deref(), Some("s3b_call"));
        assert_eq!(symbol("    pub(crate) async fn fetch_rows(", "rs").as_deref(), Some("fetch_rows"));
        assert_eq!(symbol("export const useTabStore = create(", "tsx").as_deref(), Some("useTabStore"));
        assert_eq!(symbol("export default function BucketPage() {", "tsx").as_deref(), Some("BucketPage"));
        assert_eq!(symbol("  const onClick = useCallback(", "tsx"), None);
        assert_eq!(symbol("x := 1", "go"), None);
    }
}
