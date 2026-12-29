//! `--frames`: what each frame of a bench run cost.

use serde::Serialize;

/// Milliseconds since the first frame of the motion.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct FrameTimes {
    pub draw_start: f64,
    pub draw_end: f64,
    pub present_start: f64,
    pub present_end: f64,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TraceFrame {
    /// From the previous present to this one; 0 for the first frame.
    pub gap_ms: f64,
    pub draw_ms: f64,
    pub present_ms: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FrameTrace {
    /// Unix epoch of the first and last present, to cut the PresentMon rows.
    pub begin_ms: f64,
    pub end_ms: f64,
    pub view_width: f32,
    pub view_height: f32,
    pub center: String,
    pub visible_tables: usize,
    pub frames: Vec<TraceFrame>,
}

pub fn frame_trace(times: &[FrameTimes]) -> Vec<TraceFrame> {
    let mut previous = None;
    times
        .iter()
        .map(|frame| TraceFrame {
            gap_ms: previous
                .replace(frame.present_end)
                .map_or(0.0, |end| frame.present_end - end),
            draw_ms: frame.draw_end - frame.draw_start,
            present_ms: frame.present_end - frame.present_start,
        })
        .collect()
}
