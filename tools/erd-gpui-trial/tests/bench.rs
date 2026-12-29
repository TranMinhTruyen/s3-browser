//! U4 bước 1: khoảng cách khung hình, tổng hợp số đo, JSON bench và ready.

use std::fmt::Debug;
use std::path::{Path, PathBuf};

use erd_gpui_trial::bench::{
    BENCH_FRAMES, BenchReport, FrameSummary, ReadyReport, frame_intervals, scenario_name,
    summarize, write_json,
};
use erd_gpui_trial::cli::Scenario;
use serde_json::{Map, Value};

fn assert_ms(got: f64, want: f64, what: &str) {
    assert!((got - want).abs() < 1e-9, "{what}: {got} != {want}");
}

fn assert_summary(frame_ms: &[f64], avg: f64, p95: f64, max: f64) {
    let summary = summarize(frame_ms).expect("dãy không rỗng");
    let n = frame_ms.len();
    assert_ms(summary.avg_ms, avg, &format!("avg, n = {n}"));
    assert_ms(summary.p95_ms, p95, &format!("p95, n = {n}"));
    assert_ms(summary.max_ms, max, &format!("max, n = {n}"));
}

#[test]
fn u4_b1_frame_intervals_are_differences_of_adjacent_times() {
    assert_eq!(BENCH_FRAMES, 600);
    assert!(frame_intervals(&[]).is_empty());
    assert!(frame_intervals(&[42.0]).is_empty());
    assert_eq!(frame_intervals(&[10.0, 26.5]), vec![16.5]);
    // Giữ thứ tự khung, không sắp lại; hai khung cùng thời điểm → 0.
    assert_eq!(
        frame_intervals(&[0.0, 30.0, 40.0, 40.0, 60.0]),
        vec![30.0, 10.0, 0.0, 20.0]
    );
}

#[test]
fn u4_b1_601_present_times_give_600_frames() {
    // Mốc thời gian lớn như đồng hồ tính từ lúc mở process.
    let times: Vec<f64> = (0..=BENCH_FRAMES)
        .map(|i| 1_000_000.0 + 16.5 * i as f64)
        .collect();
    let intervals = frame_intervals(&times);
    assert_eq!(times.len(), 601);
    assert_eq!(intervals.len(), BENCH_FRAMES);
    for interval in &intervals {
        assert_ms(*interval, 16.5, "khoảng đều");
    }
    assert_summary(&intervals, 16.5, 16.5, 16.5);
}

#[test]
fn u4_b1_one_slow_frame_in_600_moves_avg_and_max_but_not_p95() {
    let mut frames = vec![16.0; BENCH_FRAMES];
    frames[137] = 100.0;
    assert_summary(&frames, (599.0 * 16.0 + 100.0) / 600.0, 16.0, 100.0);
}

#[test]
fn u4_b1_p95_is_the_ceil_095_n_th_smallest_value() {
    // Dãy giảm dần: lấy theo vị trí mà không sắp sẽ ra sai.
    let down = |n: u32| -> Vec<f64> { (1..=n).rev().map(f64::from).collect() };
    assert_summary(&down(2), 1.5, 2.0, 2.0); // ceil(1,9) = 2
    assert_summary(&down(20), 10.5, 19.0, 20.0); // ceil(19) = 19
    assert_summary(&down(21), 11.0, 20.0, 21.0); // ceil(19,95) = 20
    assert_summary(&down(100), 50.5, 95.0, 100.0);
    assert_summary(&down(600), 300.5, 570.0, 600.0);
    assert_summary(&[30.0, 5.0, 100.0, 10.0, 5.0], 30.0, 100.0, 100.0);
}

#[test]
fn u4_b1_summarize_one_value_and_empty() {
    assert_summary(&[7.25], 7.25, 7.25, 7.25);
    assert!(!summarize(&[]).expect_err("rỗng phải lỗi").is_empty());
    // Không có hoặc chỉ một sự kiện hiển thị → không có số để ghi.
    assert!(summarize(&frame_intervals(&[])).is_err());
    assert!(summarize(&frame_intervals(&[5.0])).is_err());
}

#[test]
fn u4_b1_scenario_names() {
    assert_eq!(scenario_name(Scenario::Pan), "pan");
    assert_eq!(scenario_name(Scenario::Zoom), "zoom");
    assert_eq!(scenario_name(Scenario::Drag), "drag");
}

#[test]
fn u4_b1_reports_derive_the_contract_traits() {
    fn value<T: Debug + Clone + PartialEq>() {}
    fn number<T: Debug + Copy + PartialEq>() {}
    number::<FrameSummary>();
    number::<ReadyReport>();
    value::<BenchReport>();
}

/// Thư mục tạm của cargo cho integration test; mỗi test một tên file.
fn temp_file(name: &str) -> PathBuf {
    Path::new(env!("CARGO_TARGET_TMPDIR")).join(format!("u4-{}-{name}", std::process::id()))
}

fn read_object(path: &Path) -> Map<String, Value> {
    let text = std::fs::read_to_string(path).expect("đọc JSON");
    serde_json::from_str(&text).unwrap_or_else(|error| panic!("JSON hỏng ({error}): {text}"))
}

/// `serde_json` bật `preserve_order` nên thứ tự khoá là thứ tự trong file.
fn keys(object: &Map<String, Value>) -> Vec<&str> {
    object.keys().map(String::as_str).collect()
}

fn count(object: &Map<String, Value>, key: &str) -> u64 {
    object[key]
        .as_u64()
        .unwrap_or_else(|| panic!("{key} không phải số nguyên: {}", object[key]))
}

fn number(object: &Map<String, Value>, key: &str) -> f64 {
    object[key]
        .as_f64()
        .unwrap_or_else(|| panic!("{key} không phải số: {}", object[key]))
}

fn bench_report() -> BenchReport {
    BenchReport {
        tables: 2000,
        columns: 75000,
        scenario: scenario_name(Scenario::Pan).to_string(),
        zoom: 0.1,
        frames: 600,
        avg_ms: 16.7,
        p95_ms: 17.0,
        max_ms: 17.1,
        visible_tables: 449,
    }
}

#[test]
fn u4_b1_bench_json_has_the_keys_in_contract_order() {
    let path = temp_file("bench.json");
    write_json(&path, &bench_report()).expect("ghi bench");
    let object = read_object(&path);
    assert_eq!(
        keys(&object),
        [
            "tables",
            "columns",
            "scenario",
            "zoom",
            "frames",
            "avgMs",
            "p95Ms",
            "maxMs",
            "visibleTables"
        ]
    );
    assert_eq!(count(&object, "tables"), 2000);
    assert_eq!(count(&object, "columns"), 75000);
    assert_eq!(object["scenario"], "pan");
    let zoom = number(&object, "zoom");
    assert!((zoom - 0.1).abs() < 1e-6, "zoom {zoom}");
    assert_eq!(count(&object, "frames"), 600);
    assert_ms(number(&object, "avgMs"), 16.7, "avgMs");
    assert_ms(number(&object, "p95Ms"), 17.0, "p95Ms");
    assert_ms(number(&object, "maxMs"), 17.1, "maxMs");
    assert_eq!(count(&object, "visibleTables"), 449);
}

#[test]
fn u4_b1_ready_json_has_the_keys_in_contract_order() {
    let path = temp_file("ready.json");
    let report = ReadyReport {
        tables: 1000,
        columns: 37500,
        start_to_ready_ms: 812.5,
        layout_ms: 0.0,
    };
    write_json(&path, &report).expect("ghi ready");
    let object = read_object(&path);
    assert_eq!(
        keys(&object),
        ["tables", "columns", "startToReadyMs", "layoutMs"]
    );
    assert_eq!(count(&object, "tables"), 1000);
    assert_eq!(count(&object, "columns"), 37500);
    assert_ms(number(&object, "startToReadyMs"), 812.5, "startToReadyMs");
    assert_ms(number(&object, "layoutMs"), 0.0, "layoutMs");
}

#[test]
fn u4_b1_write_json_replaces_a_longer_old_file() {
    let path = temp_file("overwrite.json");
    std::fs::write(&path, "x".repeat(4096)).expect("tạo file cũ");
    write_json(&path, &bench_report()).expect("ghi đè");
    assert_eq!(count(&read_object(&path), "frames"), 600);
}

#[test]
fn u4_b1_write_json_reports_an_unwritable_path() {
    let missing = temp_file("missing-dir").join("out.json");
    let error = write_json(&missing, &bench_report()).expect_err("thư mục không có");
    assert!(!error.is_empty());
    assert!(!missing.exists());

    let directory = Path::new(env!("CARGO_TARGET_TMPDIR"));
    assert!(write_json(directory, &bench_report()).is_err());
}
