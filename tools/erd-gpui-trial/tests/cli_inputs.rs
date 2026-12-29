//! U11 bước 6a và U12 bước 3 qua dòng lệnh: đầu vào hỏng → một dòng stderr, mã thoát 1.
//! Đầu vào đúng thì binary mở cửa sổ, nên đường đó kiểm bằng chạy thật.

mod common;

use std::io::{Read, Write};
use std::process::{Command, ExitStatus, Stdio};
use std::thread;
use std::time::{Duration, Instant};

use common::{run, scratch};
use erd_gpui_trial::erd::layout::node_size;
use erd_gpui_trial::schema::generate::generate;
use erd_gpui_trial::theme::UiSize;
use serde_json::{Value, json};

const LIMIT: Duration = Duration::from_secs(60);

#[track_caller]
fn assert_one_line_failure(status: ExitStatus, stderr: &str) {
    assert_eq!(status.code(), Some(1), "stderr: {stderr}");
    assert_eq!(stderr.trim().lines().count(), 1, "stderr: {stderr:?}");
    assert!(!stderr.contains("panicked"), "{stderr}");
}

fn run_with_stdin(args: &[&str], input: &[u8]) -> (ExitStatus, String) {
    let mut child = Command::new(env!("CARGO_BIN_EXE_erd-gpui-trial"))
        .args(args)
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .spawn()
        .expect("không chạy được binary");
    // Đóng stdin sau khi ghi; binary có thể thoát trước khi đọc hết.
    let _ = child.stdin.take().expect("stdin").write_all(input);
    let start = Instant::now();
    while child.try_wait().expect("try_wait").is_none() {
        if start.elapsed() > LIMIT {
            let _ = child.kill();
            let _ = child.wait();
            panic!("{args:?}: không thoát sau {LIMIT:?} (mở cửa sổ?)");
        }
        thread::sleep(Duration::from_millis(20));
    }
    let status = child.wait().expect("wait");
    let mut stderr = Vec::new();
    child
        .stderr
        .take()
        .expect("stderr")
        .read_to_end(&mut stderr)
        .expect("đọc stderr");
    (status, String::from_utf8_lossy(&stderr).into_owned())
}

#[test]
fn u12_b3_bad_stdin_exits_1_without_a_window() {
    let args = ["--schema-stdin", "public"];
    let broken: [&[u8]; 3] = [b"", b"{\"schemas\":", b"{\"schemas\":[]}\xff"];
    for input in broken {
        let (status, stderr) = run_with_stdin(&args, input);
        assert_one_line_failure(status, &stderr);
    }
}

/// File vị trí đúng cho `--tables 2`, chỉ `view` là tuỳ chọn.
fn positions(view: f64) -> Value {
    let schema = generate(2, 1);
    let tables: Vec<Value> = schema
        .tables
        .iter()
        .enumerate()
        .map(|(index, table)| {
            let extent = node_size(table.columns.len(), UiSize::Medium);
            let x = index as f32 * (extent.width + 40.0);
            json!({
                "name": table.name, "x": x, "y": 0.0,
                "width": extent.width, "height": extent.height,
            })
        })
        .collect();
    json!({
        "tables": tables,
        "center": schema.tables[0].name,
        "view": {"width": view, "height": view},
    })
}

#[test]
fn u11_b6a_a_bad_positions_file_exits_1() {
    let dir = scratch("cli_positions_bad");
    let broken = dir.join("broken.json");
    std::fs::write(&broken, b"{").expect("ghi file");
    let too_big = dir.join("too_big.json");
    std::fs::write(&too_big, positions(100_000.0).to_string()).expect("ghi file");
    for path in [dir.join("missing.json"), broken, too_big] {
        let path = path.to_str().expect("utf-8");
        let (status, stderr) = run(&["--tables", "2", "--positions", path]);
        assert_one_line_failure(status, &stderr);
    }
}
