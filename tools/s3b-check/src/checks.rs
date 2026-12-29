//! Kiểm tra tĩnh của verifier (không cần chạy lệnh build): FFI Rust, file Go đổi có test,
//! test cũ bị sửa, alias.go, message code, i18n 7 ngôn ngữ, file test và console.* ở frontend.

use crate::git::Scope;
use serde_json::Value;
use std::collections::{BTreeMap, BTreeSet};

pub const LANGS: [&str; 7] = ["en", "vi", "ja", "zh-CN", "zh-TW", "ru", "de"];

pub enum Status {
    Pass,
    Fail,
    Warn,
    Skip(String),
}

pub struct Row {
    pub label: String,
    pub status: Status,
    pub note: String,
    pub details: Vec<String>,
    pub secs: Option<f32>,
    pub log: Option<String>,
}

impl Row {
    pub fn new(label: &str, status: Status) -> Self {
        Self { label: label.into(), status, note: String::new(), details: Vec::new(), secs: None, log: None }
    }

    /// Đạt khi `problems` rỗng, ngược lại `bad` (Fail hoặc Warn) kèm danh sách.
    pub fn from_problems(label: &str, problems: Vec<String>, bad: Status) -> Self {
        let status = if problems.is_empty() { Status::Pass } else { bad };
        Self { details: problems, ..Self::new(label, status) }
    }

    pub fn note(mut self, note: impl Into<String>) -> Self {
        self.note = note.into();
        self
    }
}

// ---------- Rust ----------

/// File Rust production đã đổi (bỏ test, example, target).
fn rust_prod(scope: &Scope) -> Vec<&String> {
    scope
        .existing()
        .filter(|f| f.starts_with("rust/") && f.ends_with(".rs"))
        .filter(|f| !["/tests/", "/examples/", "/target/"].iter().any(|p| f.contains(p)))
        .filter(|f| !f.starts_with("rust/tests/") && !f.starts_with("rust/examples/"))
        .collect()
}

/// Phần code trước `#[cfg(test)]` đầu tiên.
fn prod_part(text: &str) -> &str {
    text.find("#[cfg(test)]").map_or(text, |i| &text[..i])
}

/// Hàm `extern "C"` phải bọc `catch_unwind` (hoặc uỷ quyền cho `s3b_ffi::call`/`free`); không `unwrap()`/`expect(` ngoài test.
pub fn rust_ffi(scope: &Scope) -> Row {
    let mut problems = Vec::new();
    for f in rust_prod(scope) {
        let text = scope.read(f);
        let prod = prod_part(&text);
        for (i, line) in prod.lines().enumerate() {
            let t = line.trim_start();
            if !t.starts_with("//") && (t.contains(".unwrap()") || t.contains(".expect(")) {
                problems.push(format!("{f}:{}: unwrap/expect ngoài test: {}", i + 1, t.trim_end()));
            }
        }
        let mut rest = prod;
        while let Some(pos) = rest.find("extern \"C\" fn ") {
            let after = &rest[pos + 14..];
            let name: String = after.chars().take_while(|c| c.is_alphanumeric() || *c == '_').collect();
            let body = after.find('{').map(|b| block(&after[b..])).unwrap_or("");
            // Uỷ quyền cho `s3b_ffi::call`/`free` cũng đạt: crate đó đã bọc `catch_unwind`.
            let delegates = body.contains("s3b_ffi::call(") || body.contains("s3b_ffi::free(");
            if !body.contains("catch_unwind") && !delegates {
                let line = text[..text.len() - rest.len() + pos].lines().count();
                problems.push(format!("{f}:{line}: extern \"C\" fn {name} không bọc catch_unwind"));
            }
            rest = after;
        }
    }
    Row::from_problems("FFI an toàn (catch_unwind, không unwrap)", problems, Status::Fail)
}

/// Khối `{ ... }` bắt đầu ở đầu `s` (đếm ngoặc, đủ dùng cho thân hàm).
fn block(s: &str) -> &str {
    let mut depth = 0i32;
    for (i, c) in s.char_indices() {
        match c {
            '{' => depth += 1,
            '}' => {
                depth -= 1;
                if depth == 0 {
                    return &s[..=i];
                }
            }
            _ => {}
        }
    }
    s
}

/// File Rust production đã đổi mà không có `#[cfg(test)]`: có thể test nằm ở `rust/tests/*.rs`,
/// nên chỉ cảnh báo để verifier đối chiếu plan.
pub fn rust_tests(scope: &Scope) -> Row {
    let missing = rust_prod(scope)
        .into_iter()
        .filter(|f| !scope.read(f).contains("#[cfg(test)]"))
        .map(|f| format!("{f}: không có #[cfg(test)] (kiểm test ở rust/tests/*.rs hoặc lý do trong plan)"))
        .collect();
    Row::from_problems("File Rust đổi có test", missing, Status::Warn)
}

// ---------- Go ----------

/// File Go production đã đổi dưới `internal/` (bỏ code sinh sqlc) mà không có `<file>_test.go` cạnh nó.
/// Test có thể nằm ở file khác cùng package, nên chỉ cảnh báo để verifier đối chiếu plan.
pub fn go_tests(scope: &Scope) -> Row {
    let missing = scope
        .existing()
        .filter(|f| is_go_prod(f))
        .filter(|f| !scope.exists(&format!("{}_test.go", &f[..f.len() - 3])))
        .map(|f| {
            format!(
                "{f}: không có {}_test.go (test ở file khác cùng package, hoặc lý do trong plan)",
                &f[..f.len() - 3]
            )
        })
        .collect();
    Row::from_problems("File Go đổi có test", missing, Status::Warn)
}

fn is_go_prod(f: &str) -> bool {
    f.starts_with("internal/")
        && f.ends_with(".go")
        && !f.ends_with("_test.go")
        && !f.starts_with("internal/pkg/db/sqlc/")
}

// ---------- Test cũ ----------

/// File test (FE, Rust, Go).
pub fn is_test_file(f: &str) -> bool {
    f.starts_with("frontend/src/test/")
        || f.starts_with("rust/tests/")
        || (f.starts_with("rust/crates/") && f.contains("/tests/"))
        || f.ends_with("_test.go")
        || crate::ui::is_ui_test(f)
}

/// TDD: agent code không sửa test, tester chỉ sửa test cũ khi plan cho phép.
/// Liệt kê file test đã có ở mốc (`--base`, mặc định HEAD) bị xoá dòng hoặc bị xoá hẳn để verifier đối chiếu
/// "Test cũ được phép sửa theo plan"; thêm test mới không tính.
pub fn old_tests_changed(scope: &Scope) -> Row {
    let changed = scope
        .files
        .iter()
        .filter(|f| is_test_file(f) && !scope.is_untracked(f))
        .filter_map(|f| {
            if !scope.exists(f) {
                return Some(format!("{f}: bị xoá"));
            }
            let n = scope.removed_count(f);
            (n > 0).then(|| format!("{f}: sửa/xoá {n} dòng cũ"))
        })
        .collect();
    Row::from_problems("Test cũ không bị sửa (đối chiếu plan)", changed, Status::Warn)
}

/// Tên kiểu export được khai báo trên dòng (`type Foo struct`, hoặc `Foo struct` trong khối `type (...)`).
fn declared_type(line: &str) -> Option<String> {
    let t = line.trim();
    let t = t.strip_prefix("type ").unwrap_or(t);
    let name: String = t.chars().take_while(|c| c.is_alphanumeric() || *c == '_').collect();
    let rest = t[name.len()..].trim_start();
    let rest = if rest.starts_with('[') { rest.find(']').map_or("", |i| rest[i + 1..].trim_start()) } else { rest };
    let exported = name.chars().next().is_some_and(|c| c.is_ascii_uppercase());
    (exported && (rest.starts_with("struct") || rest.starts_with("interface"))).then_some(name)
}

/// Model mới trong `models/<miền>/` phải được tái xuất ở `models/alias.go`.
pub fn alias(scope: &Scope) -> Row {
    let alias = scope.read("models/alias.go");
    let mut problems = Vec::new();
    for f in scope.existing().filter(|f| f.starts_with("models/") && f.ends_with(".go") && *f != "models/alias.go") {
        for name in scope.added_lines(f).iter().filter_map(|l| declared_type(l)) {
            if !alias.contains(&format!("{name} = ")) {
                problems.push(format!("{f}: model {name} chưa tái xuất trong models/alias.go"));
            }
        }
    }
    Row::from_problems("alias.go", problems, Status::Fail)
}

/// Mã dạng `DBE001`, `S3S004`: 3 ký tự hoa/số (bắt đầu bằng chữ, kết thúc bằng loại E/S/W) + 3 chữ số.
fn is_message_code(s: &str) -> bool {
    let b = s.as_bytes();
    b.len() == 6
        && b[0].is_ascii_uppercase()
        && (b[1].is_ascii_uppercase() || b[1].is_ascii_digit())
        && b[2].is_ascii_uppercase()
        && b[3..].iter().all(u8::is_ascii_digit)
}

fn has_key(v: &Value, key: &str) -> bool {
    match v {
        Value::Object(m) => m.contains_key(key) || m.values().any(|c| has_key(c, key)),
        _ => false,
    }
}

/// Message code mới (`XXX000 = "XXX000"`) trong `internal/modules` phải có key ở ipcMessage.json của cả 7 ngôn ngữ.
pub fn message_codes(scope: &Scope) -> Row {
    let mut codes = BTreeSet::new();
    for f in scope.existing().filter(|f| f.starts_with("internal/modules/") && f.ends_with(".go")) {
        for l in scope.added_lines(f) {
            if let Some((k, v)) = l.split_once('=') {
                let (k, v) = (k.trim(), v.trim().trim_matches('"'));
                if k == v && is_message_code(k) {
                    codes.insert(k.to_string());
                }
            }
        }
    }
    if codes.is_empty() {
        return Row::new("Message code đủ 7 ngôn ngữ", Status::Pass).note("không có message code mới");
    }
    let mut problems = Vec::new();
    for lang in LANGS {
        let path = format!("frontend/src/locales/{lang}/messages/ipcMessage.json");
        let json: Value = serde_json::from_str(&scope.read(&path)).unwrap_or(Value::Null);
        for c in codes.iter().filter(|c| !has_key(&json, c)) {
            problems.push(format!("{path}: thiếu {c}"));
        }
    }
    let note = format!("mã mới: {}", codes.into_iter().collect::<Vec<_>>().join(", "));
    Row::from_problems("Message code đủ 7 ngôn ngữ", problems, Status::Fail).note(note)
}

// ---------- i18n ----------

/// Tên placeholder `{x}` / `{{x}}` (ICU `{n, plural, ...}` lấy phần trước dấu phẩy).
fn placeholders(s: &str) -> BTreeSet<String> {
    let mut out = BTreeSet::new();
    let mut rest = s;
    while let Some(i) = rest.find('{') {
        let after = rest[i..].trim_start_matches('{');
        let Some(end) = after.find('}') else { break };
        let name = after[..end].split(',').next().unwrap_or("").trim();
        if !name.is_empty() && !name.contains(' ') {
            out.insert(name.to_string());
        }
        rest = &after[end..];
    }
    out
}

/// Phẳng hoá JSON thành `a.b.c` → placeholder.
fn flatten(v: &Value, prefix: &str, out: &mut BTreeMap<String, BTreeSet<String>>) {
    match v {
        Value::Object(m) => {
            for (k, c) in m {
                let key = if prefix.is_empty() { k.clone() } else { format!("{prefix}.{k}") };
                flatten(c, &key, out);
            }
        }
        Value::String(s) => {
            out.insert(prefix.to_string(), placeholders(s));
        }
        _ => {
            out.insert(prefix.to_string(), BTreeSet::new());
        }
    }
}

fn load_flat(scope: &Scope, path: &str) -> Result<BTreeMap<String, BTreeSet<String>>, String> {
    if !scope.exists(path) {
        return Err(format!("{path}: thiếu file"));
    }
    let v: Value = serde_json::from_str(&scope.read(path)).map_err(|e| format!("{path}: JSON lỗi: {e}"))?;
    let mut out = BTreeMap::new();
    flatten(&v, "", &mut out);
    Ok(out)
}

/// File locale đã đổi: 6 ngôn ngữ còn lại có đúng tập key và placeholder như `en`, và được đăng ký trong `resource.ts`.
pub fn i18n(scope: &Scope) -> Row {
    let label = "i18n đủ 7 ngôn ngữ (key + placeholder)";
    let rels: BTreeSet<&str> = scope
        .files
        .iter()
        .filter_map(|f| f.strip_prefix("frontend/src/locales/"))
        .filter(|r| r.ends_with(".json"))
        .filter_map(|r| r.split_once('/').map(|(_, rel)| rel))
        .collect();
    if rels.is_empty() {
        return Row::new(label, Status::Skip("không đổi file locale".into()));
    }
    let mut problems = Vec::new();
    for rel in &rels {
        let en = match load_flat(scope, &format!("frontend/src/locales/en/{rel}")) {
            Ok(m) => m,
            Err(e) => {
                problems.push(e);
                continue;
            }
        };
        for lang in LANGS {
            let resource = scope.read(&format!("frontend/src/locales/{lang}/resource.ts"));
            if !resource.contains(&format!("@/locales/{lang}/{rel}")) {
                problems.push(format!("{lang}/resource.ts: chưa import {rel}"));
            }
            if lang == "en" {
                continue;
            }
            let other = match load_flat(scope, &format!("frontend/src/locales/{lang}/{rel}")) {
                Ok(m) => m,
                Err(e) => {
                    problems.push(e);
                    continue;
                }
            };
            for (k, ph) in &en {
                match other.get(k) {
                    None => problems.push(format!("{lang}/{rel}: thiếu key {k}")),
                    Some(p) if p != ph => problems.push(format!("{lang}/{rel}: {k} placeholder {p:?} ≠ en {ph:?}")),
                    _ => {}
                }
            }
            for k in other.keys().filter(|k| !en.contains_key(*k)) {
                problems.push(format!("{lang}/{rel}: thừa key {k}"));
            }
        }
    }
    Row::from_problems(label, problems, Status::Fail).note(format!("{} file locale", rels.len()))
}

// ---------- Frontend ----------

/// File FE production tính coverage (trừ test, locale, bindings, main.tsx, .d.ts).
pub fn is_fe_prod(f: &str) -> bool {
    f.starts_with("frontend/src/")
        && (f.ends_with(".ts") || f.ends_with(".tsx"))
        && !f.ends_with(".d.ts")
        && !f.starts_with("frontend/src/test/")
        && !f.starts_with("frontend/src/locales/")
        && f != "frontend/src/main.tsx"
}

/// Mỗi file production đã đổi có test theo cây `src/test/`, và không còn `console.*`.
pub fn fe_files(scope: &Scope, prod: &[String]) -> (Row, Row) {
    let mut no_test = Vec::new();
    let mut console = Vec::new();
    for f in prod {
        let rel = &f["frontend/src/".len()..];
        let stem = rel.rsplit_once('.').map_or(rel, |(s, _)| s);
        let has_test = ["tsx", "ts"].iter().any(|e| scope.exists(&format!("frontend/src/test/{stem}.test.{e}")));
        if !has_test {
            no_test.push(format!("{f}: thiếu src/test/{stem}.test.tsx|ts (hoặc lý do trong \"Không test được\")"));
        }
        for (i, line) in scope.read(f).lines().enumerate() {
            let t = line.trim_start();
            if !t.starts_with("//")
                && ["log", "warn", "error", "debug"].iter().any(|m| t.contains(&format!("console.{m}(")))
            {
                console.push(format!("{f}:{}: {}", i + 1, t.trim_end()));
            }
        }
    }
    (
        Row::from_problems("File FE đổi có test", no_test, Status::Fail),
        Row::from_problems("Không console.* trong code production", console, Status::Fail),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn placeholder_forms() {
        let p = placeholders("Hi {name}, {{count}} items, {n, plural, one {x}}");
        assert!(p.contains("name") && p.contains("count") && p.contains("n"));
    }

    #[test]
    fn message_code_shape() {
        assert!(is_message_code("DBE001") && is_message_code("S3S004") && is_message_code("CME001"));
        assert!(!is_message_code("DB001X") && !is_message_code("Foo") && !is_message_code("s3s001"));
    }

    #[test]
    fn declared_types() {
        assert_eq!(declared_type("type Foo struct {").as_deref(), Some("Foo"));
        assert_eq!(declared_type("\tBar struct {").as_deref(), Some("Bar"));
        assert_eq!(declared_type("type Out[T any] struct {").as_deref(), Some("Out"));
        assert_eq!(declared_type("type foo struct {"), None);
        assert_eq!(declared_type("Name string `json:\"name\"`"), None);
    }

    #[test]
    fn go_and_test_files() {
        assert!(is_go_prod("internal/modules/s3/list.go"));
        assert!(!is_go_prod("internal/modules/s3/list_test.go"));
        assert!(!is_go_prod("internal/pkg/db/sqlc/query.sql.go"));
        assert!(!is_go_prod("models/s3/object.go"));
        assert!(is_test_file("frontend/src/test/pages/a.test.tsx"));
        assert!(is_test_file("rust/crates/s3b_db/tests/mongo.rs"));
        assert!(is_test_file("internal/modules/s3/list_test.go"));
        assert!(!is_test_file("rust/crates/s3b_db/src/lib.rs"));
    }

    #[test]
    fn block_matches_braces() {
        assert_eq!(block("{ a { b } c } tail"), "{ a { b } c }");
    }
}
