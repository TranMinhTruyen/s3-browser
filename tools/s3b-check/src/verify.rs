//! `s3b-check verify`: các bước của agent verifier trong một lần gọi.
//! Pha 1: FE tĩnh (tsc/oxlint/biome/knip) song song với vitest + coverage. Pha 2: Rust (cargo) song song với Go.
//! Coverage FE tính trên dòng đã đổi (file mới và file chỉ có trong --include: cả file).

use crate::checks::{self, Row, Status};
use crate::git::Scope;
use crate::jobs::{Job, Outcome, grep, run_lanes};
use crate::{flag_values, reject_unknown, temp_dir};
use serde_json::Value;
use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::time::Instant;

const TARGET: &str = "x86_64-pc-windows-msvc";
const VITEST_ERRORS: &[&str] = &["FAIL", "×", "Error:", "AssertionError", "Test Files", "Tests "];
const CONSOLE_NOISE: &[&str] = &["Warning:", "act(", "stderr |", "console.error", "console.warn"];
const GO_TEST_ERRORS: &[&str] = &["--- FAIL", "FAIL", "panic:", ".go:"];
const THRESHOLD: f64 = 95.0;

struct Layers {
    rust: bool,
    go: bool,
    fe: bool,
    /// Crate UI Rust (ngoài `rust/`) sẽ chạy fmt, clippy, test.
    ui: Vec<String>,
}

fn exe(dir: &Path, name: &str) -> PathBuf {
    dir.join("node_modules/.bin").join(if cfg!(windows) { format!("{name}.exe") } else { name.into() })
}

pub fn run(args: &[String]) -> Result<bool, String> {
    reject_unknown(args, &["--only", "--include"], &["--require-db", "--skip-tests"])?;
    let only = flag_values(args, "--only")?;
    let include = flag_values(args, "--include")?;
    let require_db = args.iter().any(|a| a == "--require-db");
    let skip_tests = args.iter().any(|a| a == "--skip-tests");
    if let Some(bad) = only.iter().find(|l| !["rust", "go", "fe", "ui"].contains(&l.as_str())) {
        return Err(format!("--only không nhận lớp {bad} (rust, go, fe, ui)"));
    }

    let scope = Scope::load()?;
    let changed = |pred: &dyn Fn(&str) -> bool| scope.files.iter().any(|f| pred(f));
    let pick = |name: &str, detected: bool| if only.is_empty() { detected } else { only.iter().any(|o| o == name) };
    let layers = Layers {
        rust: pick("rust", changed(&|f| f.starts_with("rust/"))),
        go: pick("go", changed(&|f| (f.ends_with(".go") && !f.starts_with("frontend/")) || f == "go.mod")),
        fe: pick("fe", changed(&|f| f.starts_with("frontend/") && !f.starts_with("frontend/dist/"))),
        ui: ui_crates(&scope, &only)?,
    };

    // File FE production cần coverage: đã đổi + --include (nhận cả `frontend/src/..` lẫn `src/..`)
    let mut cover: Vec<String> = scope.existing().filter(|f| checks::is_fe_prod(f)).cloned().collect();
    for f in include {
        let f = if f.starts_with("frontend/") { f } else { format!("frontend/{f}") };
        if !cover.contains(&f) {
            cover.push(f);
        }
    }

    let log_dir = temp_dir()?.join("verify");
    let _ = std::fs::remove_dir_all(&log_dir);
    std::fs::create_dir_all(&log_dir).map_err(|e| e.to_string())?;
    let cov_dir = log_dir.join("coverage");

    let start = Instant::now();
    // Hai pha: vitest nhạy với timeout nên không chạy cùng lúc cargo/go build (tranh CPU sinh timeout giả)
    let (mut fe, mut native) = build_lanes(&scope, &layers, &cover, &cov_dir, require_db);
    if skip_tests {
        // Agent code tự kiểm nhanh: chỉ build/lint/type-check, test để tester và verifier chạy
        for lane in fe.iter_mut().chain(native.iter_mut()) {
            lane.retain(|j| !(matches!(j.label, "vitest" | "go test") || j.label.starts_with("cargo test")));
        }
    }
    let mut outcomes = run_lanes(fe, &log_dir);
    outcomes.extend(run_lanes(native, &log_dir));

    let mut rows = Vec::new();
    let skip = |label: &str, layer: &str| Row::new(label, Status::Skip(format!("không đổi {layer}")));
    if layers.rust {
        rows.push(checks::rust_ffi(&scope));
        rows.push(checks::rust_tests(&scope));
    } else {
        rows.push(skip("FFI an toàn (catch_unwind, không unwrap)", "Rust"));
    }
    if layers.go {
        rows.push(checks::go_tests(&scope));
        rows.push(checks::alias(&scope));
        rows.push(checks::message_codes(&scope));
    } else {
        rows.push(skip("Go (vet, build, test, lint, alias, message code)", "Go"));
    }
    if layers.ui.is_empty() && scope.files.iter().any(|f| crate::ui::is_ui_rs(f)) {
        rows.push(skip("UI Rust (crate ngoài rust/)", "crate UI"));
    }
    if scope.files.iter().any(|f| checks::is_test_file(f)) {
        rows.push(checks::old_tests_changed(&scope));
    }
    rows.push(checks::i18n(&scope));
    if layers.fe {
        let prod: Vec<String> = scope.existing().filter(|f| checks::is_fe_prod(f)).cloned().collect();
        let (tests, console) = checks::fe_files(&scope, &prod);
        rows.push(tests);
        rows.push(console);
    } else {
        rows.push(skip("Frontend (tsc, lint, vitest, coverage)", "frontend"));
    }
    for o in &outcomes {
        rows.extend(outcome_rows(o, &scope, &cover, &cov_dir));
    }

    let ok = !rows.iter().any(|r| matches!(r.status, Status::Fail));
    print_report(&scope, &layers, &cover, &rows, &log_dir, start.elapsed().as_secs_f32(), ok);
    Ok(ok)
}

/// Crate UI cần chạy: crate có file đổi; `--only ui` mà không crate nào đổi thì chạy mọi crate.
fn ui_crates(scope: &Scope, only: &[String]) -> Result<Vec<String>, String> {
    let wanted = only.is_empty() || only.iter().any(|o| o == "ui");
    if !wanted {
        return Ok(Vec::new());
    }
    let all = crate::ui::crates(&scope.root)?;
    let mut hit: Vec<String> = all
        .iter()
        .filter(|c| scope.files.iter().any(|f| crate::ui::crate_of(f, &all) == Some(c.as_str())))
        .cloned()
        .collect();
    if hit.is_empty() && !only.is_empty() {
        hit = all;
    }
    Ok(hit)
}

fn build_lanes(
    scope: &Scope,
    layers: &Layers,
    cover: &[String],
    cov_dir: &Path,
    require_db: bool,
) -> (Vec<Vec<Job>>, Vec<Vec<Job>>) {
    let root = &scope.root;
    let mut native = Vec::new();
    let mut fe = Vec::new();

    if layers.rust {
        let dir = root.join("rust");
        let mut test = Job::new("cargo test", &dir, "cargo", &["test", "-q", "--target", TARGET]);
        test.errors = &["test result", "FAILED", "panicked", "error"];
        if require_db {
            test.env.push(("S3B_REQUIRE_DB", "1"));
        }
        native.push(vec![
            Job::new("cargo fmt", &dir, "cargo", &["fmt", "--check"]),
            Job::new(
                "cargo clippy",
                &dir,
                "cargo",
                &["clippy", "--target", TARGET, "--all-targets", "--", "-D", "warnings"],
            ),
            Job::new("cargo build (DLL)", &dir, "cargo", &["build", "--release", "--target", TARGET]),
            test,
        ]);
    }

    for c in &layers.ui {
        let dir = root.join(c);
        let label = |what: &str| -> &'static str { Box::leak(format!("{what} ({c})").into_boxed_str()) };
        let mut test = Job::new(label("cargo test"), &dir, "cargo", &["test", "--locked", "--release"]);
        test.errors = &["test result", "FAILED", "panicked", "error"];
        let mut fmt = Job::new(label("cargo fmt"), &dir, "cargo", &["fmt", "--", "--check"]);
        fmt.errors = &["Diff in", "error"];
        native.push(vec![
            fmt,
            Job::new(
                label("cargo clippy"),
                &dir,
                "cargo",
                &["clippy", "--locked", "--all-targets", "--", "-D", "warnings"],
            ),
            test,
        ]);
    }

    if layers.go {
        let mut lane = vec![
            Job::new("go vet", root, "go", &["vet", "./..."]),
            Job::new("go build", root, "go", &["build", "./..."]),
            go_test(root),
            Job::new("golangci-lint", root, "go", &["tool", "golangci-lint", "run", "./..."]),
        ];
        let sql = ["internal/pkg/db/queries/", "internal/pkg/db/schemas/"];
        if scope.files.iter().any(|f| sql.iter().any(|p| f.starts_with(p))) {
            lane.push(Job::new("sqlc diff", root, "go", &["tool", "sqlc", "diff"]));
        }
        native.push(lane);
    }

    if layers.fe {
        let dir = root.join("frontend");
        let rel = |f: &String| f.strip_prefix("frontend/").unwrap_or(f).to_string();
        let lintable: Vec<String> = scope
            .existing()
            .filter(|f| f.starts_with("frontend/") && !f.starts_with("frontend/bindings/"))
            .filter(|f| [".ts", ".tsx", ".js", ".jsx", ".mjs", ".json"].iter().any(|e| f.ends_with(e)))
            .map(rel)
            .collect();
        let mut lane = vec![Job::new("tsc", &dir, exe(&dir, "tsc"), &["--noEmit"])];
        let code: Vec<&str> = lintable.iter().filter(|f| !f.ends_with(".json")).map(String::as_str).collect();
        if !code.is_empty() {
            lane.push(Job::new("oxlint", &dir, exe(&dir, "oxlint"), &code));
        }
        if !lintable.is_empty() {
            let mut args = vec!["check", "--no-errors-on-unmatched", "--files-ignore-unknown=true"];
            args.extend(lintable.iter().map(String::as_str));
            lane.push(Job::new("biome", &dir, exe(&dir, "biome"), &args));
        }
        lane.push(Job::new("knip", &dir, exe(&dir, "knip"), &[]));
        fe.push(lane);

        // Luôn chạy toàn bộ test (hồi quy); coverage chỉ đo file trong phạm vi
        let mut args: Vec<String> = vec!["run".into()];
        if !cover.is_empty() {
            args.extend([
                "--coverage.enabled".into(),
                "--coverage.provider=v8".into(),
                "--coverage.reporter=json".into(),
                "--coverage.reportOnFailure".into(),
                format!("--coverage.reportsDirectory={}", cov_dir.display()),
            ]);
            args.extend(cover.iter().map(|f| format!("--coverage.include={}", rel(f))));
        }
        let mut vitest = Job::new("vitest", &dir, exe(&dir, "vitest"), &[]);
        vitest.args = args;
        vitest.errors = VITEST_ERRORS;
        fe.push(vec![vitest]);
    }
    (fe, native)
}

/// Một outcome thành một hoặc nhiều dòng bảng (vitest tách thêm console và coverage, knip lọc theo file đổi).
fn outcome_rows(o: &Outcome, scope: &Scope, cover: &[String], cov_dir: &Path) -> Vec<Row> {
    let base = |status: Status, details: Vec<String>| Row {
        details,
        secs: Some(o.secs),
        log: Some(o.log.display().to_string()),
        ..Row::new(o.label, status)
    };
    match o.label {
        "vitest" => {
            let summary: Vec<String> =
                grep(&o.text, &["Test Files", "Tests "], 4).iter().map(|l| l.trim().to_string()).collect();
            let tests = base(if o.ok { Status::Pass } else { Status::Fail }, o.lines.clone()).note(summary.join(" · "));
            let noise = grep(&o.text, CONSOLE_NOISE, 30);
            let console = Row::from_problems("console sạch khi chạy test", noise, Status::Fail);
            vec![tests, console, coverage_row(scope, cover, cov_dir)]
        }
        "knip" => {
            if o.ok {
                return vec![base(Status::Pass, vec![])];
            }
            let changed: Vec<&str> = scope.files.iter().filter_map(|f| f.strip_prefix("frontend/")).collect();
            let hits: Vec<String> = o
                .text
                .lines()
                .filter(|l| changed.iter().any(|f| l.contains(f)))
                .map(|l| l.trim().to_string())
                .collect();
            let others = o.text.lines().filter(|l| !l.trim().is_empty()).count() - hits.len();
            let note = format!("{others} dòng ở file không đổi (chỉ ghi chú)");
            vec![base(if hits.is_empty() { Status::Pass } else { Status::Fail }, hits).note(note)]
        }
        "go test" => {
            let ok_pkgs = o.text.lines().filter(|l| l.starts_with("ok ")).count();
            let fail_pkgs = o.text.lines().filter(|l| l.starts_with("FAIL\t")).count();
            let note = format!("{ok_pkgs} package đạt, {fail_pkgs} package FAIL");
            vec![base(if o.ok { Status::Pass } else { Status::Fail }, o.lines.clone()).note(note)]
        }
        _ => vec![base(if o.ok { Status::Pass } else { Status::Fail }, o.lines.clone())],
    }
}

/// `go test` toàn bộ module: hồi quy của mọi package, như `cargo test` và vitest.
fn go_test(root: &Path) -> Job {
    let mut job = Job::new("go test", root, "go", &["test", "-count=1", "./..."]);
    job.errors = GO_TEST_ERRORS;
    job
}

/// Phủ của một file trong `coverage-final.json` (định dạng istanbul): (đạt, tổng) của nhánh và dòng.
struct Cover {
    branches: (usize, usize),
    lines: (usize, usize),
    uncovered: Vec<usize>,
}

fn line_range(loc: &Value) -> Option<(usize, usize)> {
    let start = loc["start"]["line"].as_u64()? as usize;
    let end = loc["end"]["line"].as_u64().map_or(start, |e| e as usize);
    Some((start, end.max(start)))
}

/// `only = None`: cả file; ngược lại chỉ dòng và nhánh chạm các dòng đó.
/// Dòng tính như istanbul: số lần chạy lớn nhất của các statement bắt đầu ở dòng đó.
fn file_cover(entry: &Value, only: Option<&BTreeSet<usize>>) -> Cover {
    let touches = |(s, e): (usize, usize)| only.is_none_or(|set| set.range(s..=e).next().is_some());
    let mut lines: BTreeMap<usize, u64> = BTreeMap::new();
    if let (Some(map), Some(counts)) = (entry["statementMap"].as_object(), entry["s"].as_object()) {
        for (id, loc) in map {
            let Some(line) = loc["start"]["line"].as_u64().map(|l| l as usize) else { continue };
            if only.is_some_and(|set| !set.contains(&line)) {
                continue;
            }
            let count = counts.get(id).and_then(Value::as_u64).unwrap_or(0);
            let max = lines.entry(line).or_insert(0);
            *max = (*max).max(count);
        }
    }
    let uncovered: Vec<usize> = lines.iter().filter(|(_, c)| **c == 0).map(|(l, _)| *l).collect();
    let mut branches = (0, 0);
    if let (Some(map), Some(counts)) = (entry["branchMap"].as_object(), entry["b"].as_object()) {
        for (id, br) in map {
            // Nhánh không có vị trí riêng (vd else ngầm) lấy vị trí của cả câu lệnh
            let whole = line_range(&br["loc"]).or_else(|| br["line"].as_u64().map(|l| (l as usize, l as usize)));
            let hits = counts.get(id).and_then(Value::as_array);
            for (j, loc) in br["locations"].as_array().into_iter().flatten().enumerate() {
                let Some(range) = line_range(loc).or(whole) else { continue };
                if !touches(range) {
                    continue;
                }
                branches.1 += 1;
                if hits.and_then(|h| h.get(j)).and_then(Value::as_u64).unwrap_or(0) > 0 {
                    branches.0 += 1;
                }
            }
        }
    }
    Cover { branches, lines: (lines.len() - uncovered.len(), lines.len()), uncovered }
}

fn pct((hit, total): (usize, usize)) -> f64 {
    if total == 0 { 100.0 } else { hit as f64 * 100.0 / total as f64 }
}

/// `3, 4, 5, 9` → `3-5, 9`.
fn ranges(nums: &[usize]) -> String {
    let mut out: Vec<String> = Vec::new();
    let mut i = 0;
    while i < nums.len() {
        let mut j = i;
        while j + 1 < nums.len() && nums[j + 1] == nums[j] + 1 {
            j += 1;
        }
        out.push(if i == j { nums[i].to_string() } else { format!("{}-{}", nums[i], nums[j]) });
        i = j + 1;
    }
    out.join(", ")
}

/// Coverage FE: file đã đổi (tracked) tính trên dòng đổi; file mới và file chỉ có trong --include tính cả file.
fn coverage_row(scope: &Scope, cover: &[String], cov_dir: &Path) -> Row {
    let label = "FE coverage Branches/Lines ≥ 95% (dòng đổi)";
    if cover.is_empty() {
        return Row::new(label, Status::Skip("không có file FE production đổi".into()));
    }
    let report: Value = std::fs::read_to_string(cov_dir.join("coverage-final.json"))
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or(Value::Null);
    let Value::Object(map) = report else {
        return Row::new(label, Status::Fail).note("không có coverage-final.json (xem log vitest)");
    };
    let mut problems = Vec::new();
    let mut passed = 0;
    for f in cover {
        let Some(entry) = map.iter().find(|(k, _)| k.replace('\\', "/").ends_with(&format!("/{f}"))).map(|(_, v)| v)
        else {
            problems.push(format!("{f}: không có trong báo cáo coverage"));
            continue;
        };
        let changed = if scope.files.contains(f) { scope.changed_lines(f) } else { None };
        if changed.as_ref().is_some_and(BTreeSet::is_empty) {
            passed += 1; // chỉ xoá dòng
            continue;
        }
        let c = file_cover(entry, changed.as_ref());
        let (b, l) = (pct(c.branches), pct(c.lines));
        if b < THRESHOLD || l < THRESHOLD {
            let mode = if changed.is_some() { "dòng đổi" } else { "cả file" };
            let mut line = format!(
                "{f} ({mode}): B {b:.1}% ({}/{}) / L {l:.1}% ({}/{})",
                c.branches.0, c.branches.1, c.lines.0, c.lines.1
            );
            if !c.uncovered.is_empty() {
                line.push_str(&format!("; dòng chưa phủ: {}", ranges(&c.uncovered)));
            }
            problems.push(line);
        } else {
            passed += 1;
        }
    }
    let note = if problems.is_empty() {
        format!("{passed} file đạt")
    } else {
        format!("{} file dưới ngưỡng, {passed} file đạt", problems.len())
    };
    Row::from_problems(label, problems, Status::Fail).note(note)
}

fn print_report(scope: &Scope, l: &Layers, cover: &[String], rows: &[Row], log_dir: &Path, secs: f32, ok: bool) {
    let count = |p: &dyn Fn(&str) -> bool| scope.files.iter().filter(|f| p(f)).count();
    println!("## Kết quả s3b-check verify\n");
    println!(
        "- Phạm vi: {} file (rust {}, go {}, fe {}, ui {}); lớp chạy: {}{}{}{}; coverage: {} file",
        scope.files.len(),
        count(&|f| f.starts_with("rust/")),
        count(&|f| f.ends_with(".go")),
        count(&|f| f.starts_with("frontend/")),
        count(&|f| crate::ui::is_ui_rs(f)),
        if l.rust { "rust " } else { "" },
        if l.go { "go " } else { "" },
        if l.fe { "fe " } else { "" },
        if l.ui.is_empty() { String::new() } else { format!("ui ({})", l.ui.join(", ")) },
        cover.len()
    );
    println!("- Log đầy đủ: {}", log_dir.display());
    println!("- Thời gian: {secs:.0}s (các làn chạy song song)\n");
    println!("| Kiểm tra | Kết quả | Thời gian | Ghi chú |\n|---|---|---|---|");
    for r in rows {
        let status = match &r.status {
            Status::Pass => "PASS".to_string(),
            Status::Fail => "FAIL".to_string(),
            Status::Warn => "CẢNH BÁO".to_string(),
            Status::Skip(why) => format!("BỎ QUA ({why})"),
        };
        let secs = r.secs.map(|s| format!("{s:.0}s")).unwrap_or_default();
        println!("| {} | {status} | {secs} | {} |", r.label, r.note.replace('|', "/"));
    }
    let failed: Vec<&Row> =
        rows.iter().filter(|r| !r.details.is_empty() && !matches!(r.status, Status::Pass)).collect();
    if !failed.is_empty() {
        println!("\n### Chi tiết");
        for r in failed {
            let log = r.log.as_deref().map(|p| format!(" (log: {p})")).unwrap_or_default();
            println!("\n#### {}{log}\n```text", r.label);
            for d in &r.details {
                println!("{d}");
            }
            println!("```");
        }
    }
    println!("\n### Verifier tự kiểm (tool không làm)");
    println!("- Bindings khớp code Go: Phần B của skill wails3-bindings (khi lớp Go đổi).");
    println!(
        "- Checklist verifier + bảng RG của plan; dòng \"Test cũ không bị sửa\" khớp \"Test cũ được phép sửa theo plan\"."
    );
    println!("- Agent code không sửa file test; tester chỉ thêm/sửa file test/helper/testdata.");
    println!("\nKết luận tool: {}", if ok { "ĐẠT" } else { "CÓ FAIL" });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn entry() -> Value {
        // dòng 1: chạy; dòng 2: không chạy; dòng 3: 2 statement, một chạy; nhánh if ở dòng 2-4: then chạy, else không
        serde_json::json!({
            "statementMap": {
                "0": {"start": {"line": 1, "column": 0}, "end": {"line": 1, "column": 9}},
                "1": {"start": {"line": 2, "column": 0}, "end": {"line": 2, "column": 9}},
                "2": {"start": {"line": 3, "column": 0}, "end": {"line": 3, "column": 4}},
                "3": {"start": {"line": 3, "column": 5}, "end": {"line": 3, "column": 9}}
            },
            "s": {"0": 3, "1": 0, "2": 0, "3": 1},
            "branchMap": {
                "0": {"loc": {"start": {"line": 2}, "end": {"line": 4}}, "line": 2,
                      "locations": [{"start": {"line": 3}, "end": {"line": 3}}, {}]},
                "1": {"loc": {"start": {"line": 8}, "end": {"line": 8}}, "line": 8,
                      "locations": [{"start": {"line": 8}, "end": {"line": 8}}, {"start": {"line": 8}, "end": {"line": 8}}]}
            },
            "b": {"0": [2, 0], "1": [0, 0]}
        })
    }

    #[test]
    fn whole_file() {
        let c = file_cover(&entry(), None);
        assert_eq!(c.lines, (2, 3));
        assert_eq!(c.uncovered, vec![2]);
        assert_eq!(c.branches, (1, 4));
    }

    #[test]
    fn changed_lines_only() {
        let only: BTreeSet<usize> = [1, 3].into();
        let c = file_cover(&entry(), Some(&only));
        assert_eq!(c.lines, (2, 2));
        // dòng 3 chạm cả nhánh then (dòng 3) lẫn else ngầm (lấy loc 2-4); nhánh dòng 8 không tính
        assert_eq!(c.branches, (1, 2));
        let none: BTreeSet<usize> = [6].into();
        let c = file_cover(&entry(), Some(&none));
        assert_eq!((pct(c.lines), pct(c.branches)), (100.0, 100.0));
    }

    #[test]
    fn line_ranges() {
        assert_eq!(ranges(&[3, 4, 5, 9, 11, 12]), "3-5, 9, 11-12");
        assert_eq!(ranges(&[]), "");
    }
}
