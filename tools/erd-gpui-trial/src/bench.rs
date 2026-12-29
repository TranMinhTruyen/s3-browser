//! Số đo của bản thử: khoảng cách khung hình và JSON bench/ready.

use std::path::Path;

use serde::Serialize;

use crate::cli::Scenario;

pub const BENCH_FRAMES: usize = 600;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct FrameSummary {
    pub avg_ms: f64,
    pub p95_ms: f64,
    pub max_ms: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BenchReport {
    pub tables: usize,
    pub columns: usize,
    pub scenario: String,
    pub zoom: f32,
    pub frames: usize,
    pub avg_ms: f64,
    pub p95_ms: f64,
    pub max_ms: f64,
    pub visible_tables: usize,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReadyReport {
    pub tables: usize,
    pub columns: usize,
    pub start_to_ready_ms: f64,
    pub layout_ms: f64,
}

pub fn frame_intervals(present_ms: &[f64]) -> Vec<f64> {
    present_ms
        .windows(2)
        .map(|pair| pair[1] - pair[0])
        .collect()
}

pub fn summarize(frame_ms: &[f64]) -> Result<FrameSummary, String> {
    if frame_ms.is_empty() {
        return Err("no frame intervals to summarize".into());
    }
    let mut sorted = frame_ms.to_vec();
    sorted.sort_by(f64::total_cmp);
    let count = sorted.len();
    Ok(FrameSummary {
        avg_ms: sorted.iter().sum::<f64>() / count as f64,
        // ceil(0.95 * n) in integers, so no rounding error.
        p95_ms: sorted[(count * 95).div_ceil(100) - 1],
        max_ms: sorted[count - 1],
    })
}

pub fn scenario_name(scenario: Scenario) -> &'static str {
    match scenario {
        Scenario::Pan => "pan",
        Scenario::Zoom => "zoom",
        Scenario::Drag => "drag",
    }
}

pub fn write_json<T: Serialize>(path: &Path, value: &T) -> Result<(), String> {
    let json = serde_json::to_vec(value).map_err(|error| error.to_string())?;
    std::fs::write(path, json).map_err(|error| format!("cannot write {}: {error}", path.display()))
}
