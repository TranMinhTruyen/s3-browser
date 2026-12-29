//! U1 bước 2 (`cli::parse`, gọi thẳng và qua dòng lệnh) và lỗi ghi file của bước 5.

mod common;

use std::path::PathBuf;

use common::{run, scratch};
use erd_gpui_trial::cli::{Args, Bench, Scenario, USAGE, UiMode, UiSize, parse};

#[track_caller]
fn rejects(args: &[&str]) {
    let (status, stderr) = run(args);
    assert_eq!(
        status.code(),
        Some(2),
        "{args:?}: mã thoát; stderr: {stderr}"
    );
    assert!(
        stderr.contains("--tables"),
        "{args:?}: stderr phải là cách dùng, nhận: {stderr:?}"
    );
}

#[test]
fn zero_tables_is_usage_error() {
    rejects(&["--tables", "0"]);
}

#[test]
fn non_numeric_or_missing_table_count_is_usage_error() {
    rejects(&["--tables", "abc"]);
    rejects(&["--tables", "-5"]);
    rejects(&["--tables", ""]);
    rejects(&["--tables"]);
}

#[test]
fn unknown_theme_is_usage_error() {
    rejects(&["--theme", "blue"]);
}

#[test]
fn unknown_size_is_usage_error() {
    rejects(&["--size", "huge"]);
}

#[test]
fn non_numeric_seed_or_zoom_is_usage_error() {
    rejects(&["--seed", "abc"]);
    rejects(&["--zoom", "abc"]);
}

#[test]
fn bench_without_out_is_usage_error() {
    rejects(&["--bench", "pan"]);
    rejects(&["--tables", "2000", "--bench", "drag"]);
}

#[test]
fn unknown_bench_scenario_is_usage_error() {
    let out = scratch("cli_bench_scenario").join("bench.json");
    rejects(&["--bench", "spin", "--out", out.to_str().expect("utf-8")]);
    assert!(!out.exists());
}

#[test]
fn unknown_flag_is_usage_error() {
    rejects(&["--no-such-flag"]);
}

#[test]
fn emit_sql_with_zero_tables_writes_nothing() {
    let out = scratch("cli_emit_zero").join("s.sql");
    rejects(&["--emit-sql", out.to_str().expect("utf-8"), "--tables", "0"]);
    assert!(!out.exists());
}

#[test]
fn emit_sql_under_a_regular_file_exits_1() {
    let dir = scratch("cli_emit_under_file");
    let file = dir.join("plain");
    std::fs::write(&file, b"x").expect("ghi file");
    let out = file.join("s.sql");
    let (status, stderr) = run(&["--emit-sql", out.to_str().expect("utf-8"), "--tables", "10"]);
    assert_eq!(status.code(), Some(1), "stderr: {stderr}");
    assert!(!stderr.trim().is_empty());
    assert!(!stderr.contains("panicked"), "{stderr}");
}

#[test]
fn emit_sql_onto_a_directory_exits_1() {
    let dir = scratch("cli_emit_onto_dir");
    let (status, stderr) = run(&["--emit-sql", dir.to_str().expect("utf-8"), "--tables", "10"]);
    assert_eq!(status.code(), Some(1), "stderr: {stderr}");
    assert!(!stderr.trim().is_empty());
    assert!(!stderr.contains("panicked"), "{stderr}");
}

fn parsed(args: &[&str]) -> Result<Args, String> {
    let args: Vec<String> = args.iter().map(|a| a.to_string()).collect();
    parse(&args)
}

#[track_caller]
fn ok(args: &[&str]) -> Args {
    parsed(args).unwrap_or_else(|e| panic!("{args:?}: {e}"))
}

/// `Err` là một dòng lý do.
#[track_caller]
fn err(args: &[&str]) {
    match parsed(args) {
        Ok(got) => panic!("{args:?}: phải lỗi, nhận {got:?}"),
        Err(reason) => assert!(
            !reason.trim().is_empty() && !reason.trim_end().contains('\n'),
            "{args:?}: lý do phải là một dòng: {reason:?}"
        ),
    }
}

fn defaults() -> Args {
    Args {
        tables: 1000,
        seed: 1,
        theme: UiMode::Light,
        size: UiSize::Medium,
        zoom: None,
        bench: None,
        ready_file: None,
        emit_sql: None,
        positions: None,
        frames: None,
        schema_stdin: None,
    }
}

#[test]
fn parse_without_args_gives_every_default() {
    assert_eq!(ok(&[]), defaults());
}

#[test]
fn parse_reads_every_window_flag() {
    let got = ok(&[
        "--tables",
        "2000",
        "--seed",
        "7",
        "--theme",
        "dark",
        "--size",
        "large",
        "--zoom",
        "0.5",
        "--bench",
        "zoom",
        "--out",
        "b.json",
        "--ready-file",
        "r.json",
    ]);
    let wanted = Args {
        tables: 2000,
        seed: 7,
        theme: UiMode::Dark,
        size: UiSize::Large,
        zoom: Some(0.5),
        bench: Some(Bench {
            scenario: Scenario::Zoom,
            out: PathBuf::from("b.json"),
        }),
        ready_file: Some(PathBuf::from("r.json")),
        emit_sql: None,
        positions: None,
        frames: None,
        schema_stdin: None,
    };
    assert_eq!(got, wanted);
}

#[test]
fn parse_maps_each_choice_to_its_variant() {
    assert_eq!(ok(&["--theme", "light"]).theme, UiMode::Light);
    assert_eq!(ok(&["--size", "small"]).size, UiSize::Small);
    assert_eq!(ok(&["--size", "medium"]).size, UiSize::Medium);
    for (name, scenario) in [("pan", Scenario::Pan), ("drag", Scenario::Drag)] {
        let bench = ok(&["--bench", name, "--out", "o.json"]).bench;
        let out = PathBuf::from("o.json");
        assert_eq!(bench, Some(Bench { scenario, out }), "{name}");
    }
}

#[test]
fn parse_reads_emit_sql() {
    let wanted = Args {
        tables: 10,
        emit_sql: Some(PathBuf::from("s.sql")),
        ..defaults()
    };
    assert_eq!(ok(&["--emit-sql", "s.sql", "--tables", "10"]), wanted);
}

#[test]
fn parse_leaves_zoom_limits_to_the_view() {
    assert_eq!(ok(&["--zoom", "0.05"]).zoom, Some(0.05));
    assert_eq!(ok(&["--zoom", "5"]).zoom, Some(5.0));
}

#[test]
fn parse_rejects_out_without_bench() {
    err(&["--out", "b.json"]);
}

#[test]
fn parse_rejects_non_finite_zoom() {
    for zoom in ["nan", "NaN", "inf", "-inf"] {
        err(&["--zoom", zoom]);
    }
}

#[test]
fn parse_rejects_flag_without_value() {
    for flag in [
        "--tables",
        "--seed",
        "--theme",
        "--size",
        "--zoom",
        "--ready-file",
        "--emit-sql",
    ] {
        err(&[flag]);
        err(&["--tables", "10", flag]);
    }
    err(&["--out", "o.json", "--bench"]);
    err(&["--bench", "pan", "--out"]);
}

/// Mọi tổ hợp cờ có từ trước U11: field của cờ mới phải giữ `None` như `defaults()`.
#[test]
fn rg_u11_01_every_combination_of_old_flags_keeps_the_other_fields() {
    type Apply = fn(&mut Args);
    let groups: [(&[&str], Apply); 8] = [
        (&["--tables", "2000"], |a| a.tables = 2000),
        (&["--seed", "7"], |a| a.seed = 7),
        (&["--theme", "dark"], |a| a.theme = UiMode::Dark),
        (&["--size", "large"], |a| a.size = UiSize::Large),
        (&["--zoom", "0.5"], |a| a.zoom = Some(0.5)),
        (&["--bench", "pan", "--out", "o.json"], |a| {
            a.bench = Some(Bench {
                scenario: Scenario::Pan,
                out: PathBuf::from("o.json"),
            })
        }),
        (&["--ready-file", "r.json"], |a| {
            a.ready_file = Some(PathBuf::from("r.json"))
        }),
        (&["--emit-sql", "s.sql"], |a| {
            a.emit_sql = Some(PathBuf::from("s.sql"))
        }),
    ];
    for mask in 0..1u32 << groups.len() {
        let mut args = Vec::new();
        let mut wanted = defaults();
        for (bit, (flags, apply)) in groups.iter().enumerate() {
            if mask & (1 << bit) != 0 {
                args.extend_from_slice(flags);
                apply(&mut wanted);
            }
        }
        assert_eq!(ok(&args), wanted, "{args:?}");
    }
}

#[test]
fn rg_u12_01_no_args_and_emit_sql_alone_are_read_as_before() {
    assert_eq!(ok(&[]), defaults());
    let got = ok(&["--emit-sql", "s.sql"]);
    let mut wanted = defaults();
    wanted.emit_sql = Some(PathBuf::from("s.sql"));
    assert_eq!(got, wanted);
}

#[test]
fn usage_lists_every_flag() {
    for flag in [
        "--tables",
        "--seed",
        "--theme",
        "--size",
        "--zoom",
        "--bench",
        "--out",
        "--ready-file",
        "--emit-sql",
    ] {
        assert!(USAGE.contains(flag), "USAGE thiếu {flag}");
    }
}

#[test]
fn u11_b6a_positions_is_read_without_a_bench() {
    let mut wanted = defaults();
    wanted.positions = Some(PathBuf::from("a.json"));
    assert_eq!(ok(&["--positions", "a.json"]), wanted);
}

#[test]
fn u11_b6a_frames_is_read_with_a_bench() {
    let mut wanted = defaults();
    wanted.frames = Some(PathBuf::from("b.json"));
    wanted.bench = Some(Bench {
        scenario: Scenario::Pan,
        out: PathBuf::from("c.json"),
    });
    let got = ok(&["--frames", "b.json", "--bench", "pan", "--out", "c.json"]);
    assert_eq!(got, wanted);

    wanted.positions = Some(PathBuf::from("a.json"));
    let got = ok(&[
        "--bench",
        "pan",
        "--out",
        "c.json",
        "--positions",
        "a.json",
        "--frames",
        "b.json",
    ]);
    assert_eq!(got, wanted);
}

#[test]
fn u11_b6a_frames_without_a_bench_is_an_error() {
    err(&["--frames", "b.json"]);
    err(&["--frames", "b.json", "--ready-file", "r.json"]);
    err(&["--frames", "b.json", "--positions", "a.json"]);
    err(&["--frames", "b.json", "--out", "c.json"]);
    err(&["--frames", "b.json", "--bench", "pan"]);
}

#[test]
fn u11_b6a_new_path_flags_need_a_value() {
    for flag in ["--positions", "--frames"] {
        err(&[flag]);
        err(&["--bench", "pan", "--out", "c.json", flag]);
    }
}

#[test]
fn u11_b6a_usage_lists_both_flags() {
    for flag in ["--positions", "--frames"] {
        assert!(USAGE.contains(flag), "USAGE thiếu {flag}");
    }
}

/// Đúng dòng lệnh app dùng ở "Go ↔ bản thử".
#[test]
fn u12_b1_schema_stdin_is_read_with_the_app_command_line() {
    let mut wanted = defaults();
    wanted.schema_stdin = Some("public".to_string());
    wanted.theme = UiMode::Dark;
    let got = ok(&[
        "--schema-stdin",
        "public",
        "--theme",
        "dark",
        "--size",
        "medium",
    ]);
    assert_eq!(got, wanted);
}

#[test]
fn u12_b1_schema_name_is_kept_as_written() {
    for name in ["my schema", "Dữ liệu 日本 🚀", "Public", " padded "] {
        let got = ok(&["--schema-stdin", name]).schema_stdin;
        assert_eq!(got.as_deref(), Some(name));
    }
}

#[test]
fn u12_b1_schema_stdin_needs_a_value() {
    err(&["--schema-stdin"]);
    err(&["--theme", "dark", "--schema-stdin"]);
}

#[test]
fn u12_b1_schema_stdin_with_emit_sql_is_an_error() {
    err(&["--schema-stdin", "public", "--emit-sql", "s.sql"]);
    err(&["--emit-sql", "s.sql", "--schema-stdin", "public"]);
}

#[test]
fn u12_b1_usage_lists_schema_stdin() {
    assert!(
        USAGE.contains("--schema-stdin"),
        "USAGE thiếu --schema-stdin"
    );
}
