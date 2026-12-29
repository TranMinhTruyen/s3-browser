//! U11 bước 6a: `trace::frame_trace` và JSON của `--frames`.

mod common;

use common::scratch;
use erd_gpui_trial::bench::write_json;
use erd_gpui_trial::erd::trace::{FrameTimes, FrameTrace, TraceFrame, frame_trace};
use serde_json::Value;

fn times(draw_start: f64, draw_end: f64, present_start: f64, present_end: f64) -> FrameTimes {
    FrameTimes {
        draw_start,
        draw_end,
        present_start,
        present_end,
    }
}

#[track_caller]
fn assert_frame(got: &TraceFrame, gap: f64, draw: f64, present: f64) {
    for (name, got, wanted) in [
        ("gap_ms", got.gap_ms, gap),
        ("draw_ms", got.draw_ms, draw),
        ("present_ms", got.present_ms, present),
    ] {
        assert!((got - wanted).abs() < 1e-6, "{name}: {got}, mong {wanted}");
    }
}

fn three_frames() -> [FrameTimes; 3] {
    [
        times(0.0, 5.5, 6.0, 16.7),
        times(17.0, 20.25, 21.0, 33.4),
        times(40.0, 52.125, 53.0, 83.5),
    ]
}

#[test]
fn u11_b6a_gap_is_between_present_ends() {
    let frames = frame_trace(&three_frames());
    assert_eq!(frames.len(), 3);
    assert_frame(&frames[0], 0.0, 5.5, 10.7);
    assert_frame(&frames[1], 16.7, 3.25, 12.4);
    assert_frame(&frames[2], 50.1, 12.125, 30.5);
}

#[test]
fn u11_b6a_no_frame_and_one_frame() {
    assert!(frame_trace(&[]).is_empty());
    let one = frame_trace(&three_frames()[2..]);
    assert_eq!(one.len(), 1);
    assert_frame(&one[0], 0.0, 12.125, 30.5);
}

fn keys(value: &Value) -> Vec<&str> {
    value
        .as_object()
        .expect("object")
        .keys()
        .map(String::as_str)
        .collect()
}

#[test]
fn u11_b6a_frames_json_has_the_planned_keys_in_order() {
    let trace = FrameTrace {
        begin_ms: 1_767_000_000_123.25,
        end_ms: 1_767_000_010_456.5,
        view_width: 1500.0,
        view_height: 980.0,
        center: "đơn_hàng".to_string(),
        visible_tables: 5,
        frames: frame_trace(&three_frames()[..2]),
    };
    let path = scratch("trace_json").join("frames.json");
    write_json(&path, &trace).expect("ghi JSON");
    let text = std::fs::read_to_string(&path).expect("đọc JSON");
    let json: Value = serde_json::from_str(&text).expect("JSON");

    assert_eq!(
        keys(&json),
        [
            "beginMs",
            "endMs",
            "viewWidth",
            "viewHeight",
            "center",
            "visibleTables",
            "frames"
        ]
    );
    assert_eq!(json["beginMs"].as_f64(), Some(1_767_000_000_123.25));
    assert_eq!(json["endMs"].as_f64(), Some(1_767_000_010_456.5));
    assert_eq!(json["viewWidth"].as_f64(), Some(1500.0));
    assert_eq!(json["viewHeight"].as_f64(), Some(980.0));
    assert_eq!(json["center"], "đơn_hàng");
    assert_eq!(json["visibleTables"], 5);

    let frames = json["frames"].as_array().expect("mảng");
    assert_eq!(frames.len(), 2);
    for frame in frames {
        assert_eq!(keys(frame), ["gapMs", "drawMs", "presentMs"]);
    }
    let second = |key: &str| frames[1][key].as_f64().expect("số");
    assert!((second("gapMs") - 16.7).abs() < 1e-6);
    assert!((second("drawMs") - 3.25).abs() < 1e-6);
    assert!((second("presentMs") - 12.4).abs() < 1e-6);
}
