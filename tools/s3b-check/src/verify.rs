//! `s3b-check verify`: các bước của agent verifier trong một lần gọi.
//! Pha 1: FE tĩnh (tsc/oxlint/biome/knip) song song với vitest + coverage. Pha 2: Rust (cargo) song song với Go.

use crate::checks::{self, Row, Status};
use crate::git::Scope;
use crate::jobs::{Job, Outcome, grep, run_lanes};
use crate::{flag_values, reject_unknown, temp_dir};
use serde_json::Value;
use std::path::{Path, PathBuf};
use std::time::Instant;

const TARGET: &str = "x86_64-pc-windows-msvc";
const VITEST_ERRORS: &[&str] = &["FAIL", "×", "Error:", "AssertionError", "Test Files", "Tests "];
const CONSOLE_NOISE: &[&str] = &["Warning:", "act(", "stderr |", "console.error", "console.warn"];
const THRESHOLD: f64 = 95.0;

struct Layers {
    rust: bool,
    go: bool,
    fe: bool,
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
    if let Some(bad) = only.iter().find(|l| !["rust", "go", "fe"].contains(&l.as_str())) {
        return Err(format!("--only không nhận lớp {bad} (rust, go, fe)"));
    }

    let scope = Scope::load()?;
    let changed = |pred: &dyn Fn(&str) -> bool| scope.files.iter().any(|f| pred(f));
    let pick = |name: &str, detected: bool| if only.is_empty() { detected } else { only.iter().any(|o| o == name) };
    let layers = Layers {
        rust: pick("rust", changed(&|f| f.starts_with("rust/"))),
        go: pick("go", changed(&|f| (f.ends_with(".go") && !f.starts_with("frontend/")) || f == "go.mod")),
        fe: pick("fe", changed(&|f| f.starts_with("frontend/") && !f.starts_with("frontend/dist/"))),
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
            lane.retain(|j| !matches!(j.label, "vitest" | "cargo test"));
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
        rows.push(checks::go_temp_tests(&scope));
        rows.push(checks::alias(&scope));
        rows.push(checks::message_codes(&scope));
    } else {
        rows.push(skip("Go (vet, build, lint, alias, message code)", "Go"));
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

    if layers.go {
        let mut lane = vec![
            Job::new("go vet", root, "go", &["vet", "./..."]),
            Job::new("go build", root, "go", &["build", "./..."]),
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
                "--coverage.reporter=json-summary".into(),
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
            vec![tests, console, coverage_row(cover, cov_dir)]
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
        _ => vec![base(if o.ok { Status::Pass } else { Status::Fail }, o.lines.clone())],
    }
}

fn coverage_row(cover: &[String], cov_dir: &Path) -> Row {
    let label = "FE coverage Branches/Lines ≥ 95%";
    if cover.is_empty() {
        return Row::new(label, Status::Skip("không có file FE production đổi".into()));
    }
    let summary: Value = std::fs::read_to_string(cov_dir.join("coverage-summary.json"))
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or(Value::Null);
    let Value::Object(map) = summary else {
        return Row::new(label, Status::Fail).note("không có coverage-summary.json (xem log vitest)");
    };
    let mut problems = Vec::new();
    let mut passed = Vec::new();
    for f in cover {
        let entry = map.iter().find(|(k, _)| k.replace('\\', "/").ends_with(&format!("/{f}"))).map(|(_, v)| v);
        let pct = |kind: &str| entry.and_then(|e| e[kind]["pct"].as_f64()).unwrap_or(0.0);
        let (b, l) = (pct("branches"), pct("lines"));
        let line = format!("{f}: B {b:.1}% / L {l:.1}%");
        if entry.is_none() || b < THRESHOLD || l < THRESHOLD {
            problems.push(if entry.is_none() { format!("{f}: không có trong báo cáo coverage") } else { line });
        } else {
            passed.push(line);
        }
    }
    let note = if problems.is_empty() {
        format!("{} file đạt", passed.len())
    } else {
        format!("{} file dưới ngưỡng", problems.len())
    };
    Row::from_problems(label, problems, Status::Fail).note(note)
}

fn print_report(scope: &Scope, l: &Layers, cover: &[String], rows: &[Row], log_dir: &Path, secs: f32, ok: bool) {
    let count = |p: &dyn Fn(&str) -> bool| scope.files.iter().filter(|f| p(f)).count();
    println!("## Kết quả s3b-check verify\n");
    println!(
        "- Phạm vi: {} file (rust {}, go {}, fe {}); lớp chạy: {}{}{}; coverage: {} file",
        scope.files.len(),
        count(&|f| f.starts_with("rust/")),
        count(&|f| f.ends_with(".go")),
        count(&|f| f.starts_with("frontend/")),
        if l.rust { "rust " } else { "" },
        if l.go { "go " } else { "" },
        if l.fe { "fe" } else { "" },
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
    println!("- Checklist verifier + bảng RG của plan; test cũ trong \"Test cũ phải pass nguyên trạng\" không bị đổi.");
    println!("- Tester chỉ thêm file test/helper/testdata.");
    println!("\nKết luận tool: {}", if ok { "ĐẠT" } else { "CÓ FAIL" });
}
