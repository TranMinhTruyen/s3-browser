//! `--ready-file` and `--bench` runs, timed by the present events of the journal.

use std::{
    path::PathBuf,
    process,
    time::{Instant, SystemTime, UNIX_EPOCH},
};

use gpui_kit::profiler::journal::{
    ForegroundJournalCollector, ForegroundJournalEntry, IntervalBoundary, PresentedFrame,
};
use gpui_kit::{App, Context, Window};
use jellyflow::{CanvasPoint, NodeId, ViewDelta};
use jellyflow_gpui_kit::jellyflow;

use super::Screen;
use crate::{
    bench::{
        BENCH_FRAMES, BenchReport, ReadyReport, frame_intervals, scenario_name, summarize,
        write_json,
    },
    cli::{Bench, Scenario},
    erd::{
        Point, Rect,
        canvas::{clamp_zoom, visible_nodes},
        layout::bounds,
        selection::Focus,
        trace::{FrameTimes, FrameTrace, frame_trace},
    },
};

/// Frame callbacks without any present before the run is given up.
const MAX_IDLE_FRAMES: usize = 600;
const PAN_STEP: f32 = 8.0;
const DRAG_REACH: f32 = 200.0;
/// Frames of one there-and-back motion.
const PERIOD: usize = 200;

pub struct Measure {
    /// When the process started.
    pub started: Instant,
    pub ready_file: Option<PathBuf>,
    pub bench: Option<Bench>,
    /// Trace of the bench run, one entry per frame.
    pub frames: Option<PathBuf>,
}

struct Run {
    measure: Measure,
    journal: ForegroundJournalCollector,
    presented: Vec<PresentedFrame>,
    idle_frames: usize,
    motion: Option<Motion>,
}

/// State of the bench scenario, fixed when its first frame starts.
#[derive(Clone, Copy)]
struct Motion {
    zoom: f32,
    visible_tables: usize,
    dragged: (NodeId, CanvasPoint),
    frame: usize,
    /// Table put in the middle of the view.
    center: usize,
    /// The same moment on both clocks, to give frame instants as Unix time.
    clock: (Instant, SystemTime),
}

pub fn fail(reason: &str) -> ! {
    eprintln!("{reason}");
    process::exit(1);
}

fn middle(rect: Rect) -> Point {
    Point {
        x: rect.x + rect.width / 2.0,
        y: rect.y + rect.height / 2.0,
    }
}

/// The table nearest the middle of the diagram, so every run and zoom level
/// measures the same place.
fn middle_table(rects: &[Rect]) -> usize {
    let Some(all) = bounds(rects).map(middle) else {
        fail("the diagram has no tables");
    };
    let distance = |table: &usize| {
        let at = middle(rects[*table]);
        (at.x - all.x).hypot(at.y - all.y)
    };
    let Some(table) = (0..rects.len()).min_by(|a, b| distance(a).total_cmp(&distance(b))) else {
        fail("the diagram has no tables");
    };
    table
}

/// 0 to 1 and back over `PERIOD` frames.
fn wave(frame: usize) -> f32 {
    let half = (PERIOD / 2) as f32;
    1.0 - ((frame % PERIOD) as f32 - half).abs() / half
}

impl Screen {
    /// Starts the requested run, once the fitted diagram is about to be drawn.
    pub(super) fn start_measure(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let Some(measure) = self.measure.take() else {
            return;
        };
        if measure.ready_file.is_none() && measure.bench.is_none() {
            return;
        }
        // An inactive window defers drawing.
        window.activate_window();
        let run = Run {
            measure,
            journal: cx.foreground_journal().collector(),
            presented: Vec::new(),
            idle_frames: 0,
            motion: None,
        };
        cx.notify();
        Self::next_measured_frame(run, window, cx);
    }

    fn next_measured_frame(run: Run, window: &mut Window, cx: &mut Context<Self>) {
        cx.on_next_frame(window, move |screen, window, cx| {
            screen.measured_frame(run, window, cx)
        });
    }

    fn measured_frame(&mut self, mut run: Run, window: &mut Window, cx: &mut Context<Self>) {
        let before = run.presented.len();
        for entry in run.journal.collect_unseen().entries {
            match entry {
                // Only presents of a newly drawn frame; repeats of an old scene are events.
                ForegroundJournalEntry::Boundary(IntervalBoundary::Presented(frame)) => {
                    run.presented.push(frame)
                }
                ForegroundJournalEntry::Discontinuity { .. } => {
                    fail("the frame journal lost events")
                }
                _ => {}
            }
        }
        run.idle_frames = if run.presented.len() == before {
            run.idle_frames + 1
        } else {
            0
        };
        if run.idle_frames > MAX_IDLE_FRAMES {
            fail("the journal has no present events");
        }

        if run.motion.is_none() {
            let Some(first) = run.presented.first() else {
                return Self::next_measured_frame(run, window, cx);
            };
            let ready = first.presentation.present_end;
            let ready = ready.duration_since(run.measure.started).as_secs_f64() * 1000.0;
            self.write_ready(&run.measure, ready);
            if run.measure.bench.is_none() {
                return;
            }
            run.presented.clear();
            run.motion = Some(self.start_motion(window, cx));
        } else if run.presented.len() > BENCH_FRAMES {
            run.presented.truncate(BENCH_FRAMES + 1);
            self.finish_bench(&run, cx);
            return;
        }

        if let (Some(bench), Some(motion)) = (&run.measure.bench, &mut run.motion) {
            self.step(bench.scenario, motion, window, cx);
            motion.frame += 1;
        }
        Self::next_measured_frame(run, window, cx);
    }

    fn counts(&self) -> (usize, usize) {
        let columns = self.schema.tables.iter().map(|t| t.columns.len()).sum();
        (self.schema.tables.len(), columns)
    }

    fn write_ready(&self, measure: &Measure, start_to_ready_ms: f64) {
        let Some(path) = &measure.ready_file else {
            return;
        };
        let (tables, columns) = self.counts();
        let report = ReadyReport {
            tables,
            columns,
            start_to_ready_ms,
            layout_ms: self.layout_ms,
        };
        if let Err(error) = write_json(path, &report) {
            fail(&error);
        }
    }

    /// Puts the measured table in the middle of the view.
    fn start_motion(&self, window: &mut Window, cx: &mut Context<Self>) -> Motion {
        let Some(diagram) = &self.diagram else {
            fail("no diagram to measure");
        };
        let rects: Vec<_> = (0..diagram.nodes.len())
            .map(|table| self.node_rect(table, cx))
            .collect();
        let table = self
            .positions
            .as_ref()
            .map_or_else(|| middle_table(&rects), |given| given.center);
        let zoom = diagram.canvas.read(cx).viewport().zoom;
        let center = middle(rects[table]);
        self.move_to(Focus { center, zoom }, None, window, cx);
        let Some(view) = diagram.canvas.read(cx).visible_canvas_rect() else {
            fail("the diagram has no visible area");
        };
        let view = Rect {
            x: view.origin.x,
            y: view.origin.y,
            width: view.size.width,
            height: view.size.height,
        };
        let from = CanvasPoint {
            x: rects[table].x,
            y: rects[table].y,
        };
        Motion {
            zoom,
            visible_tables: visible_nodes(&rects, view).len(),
            dragged: (diagram.nodes[table], from),
            frame: 0,
            center: table,
            clock: (Instant::now(), SystemTime::now()),
        }
    }

    fn step(
        &self,
        scenario: Scenario,
        motion: &Motion,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        let Some(diagram) = &self.diagram else {
            return;
        };
        match scenario {
            Scenario::Pan => {
                let x = if (motion.frame / (PERIOD / 2)).is_multiple_of(2) {
                    -PAN_STEP
                } else {
                    PAN_STEP
                };
                diagram.canvas.update(cx, |canvas, cx| {
                    canvas.pan_by(ViewDelta { x, y: x / 2.0 }, None, window, cx)
                });
            }
            Scenario::Zoom => {
                let zoom = clamp_zoom(motion.zoom * (1.0 + 0.5 * wave(motion.frame + 1)));
                diagram
                    .canvas
                    .update(cx, |canvas, cx| canvas.set_zoom(zoom, None, window, cx));
            }
            Scenario::Drag => {
                let (node, from) = motion.dragged;
                // The same distance on screen at every zoom.
                let shift = DRAG_REACH * wave(motion.frame + 1) / motion.zoom;
                let to = CanvasPoint {
                    x: from.x + shift,
                    y: from.y,
                };
                diagram.store.update(cx, |store, cx| {
                    if store.move_nodes([(node, to)]).is_err() {
                        fail("cannot move the table");
                    }
                    cx.notify();
                });
            }
        }
        cx.notify();
    }

    fn finish_bench(&self, run: &Run, cx: &mut Context<Self>) {
        let (Some(bench), Some(motion)) = (&run.measure.bench, run.motion) else {
            return;
        };
        let presents: Vec<f64> = run
            .presented
            .iter()
            .map(|frame| {
                let end = frame.presentation.present_end;
                end.duration_since(run.measure.started).as_secs_f64() * 1000.0
            })
            .collect();
        let intervals = frame_intervals(&presents);
        let summary = summarize(&intervals).unwrap_or_else(|error| fail(&error));
        let (tables, columns) = self.counts();
        let report = BenchReport {
            tables,
            columns,
            scenario: scenario_name(bench.scenario).to_string(),
            zoom: motion.zoom,
            frames: intervals.len(),
            avg_ms: summary.avg_ms,
            p95_ms: summary.p95_ms,
            max_ms: summary.max_ms,
            visible_tables: motion.visible_tables,
        };
        if let Err(error) = write_json(&bench.out, &report) {
            fail(&error);
        }
        if let Some(path) = &run.measure.frames
            && let Err(error) = write_json(path, &self.trace(&run.presented, motion, cx))
        {
            fail(&error);
        }
        cx.quit();
    }

    fn trace(&self, presented: &[PresentedFrame], motion: Motion, cx: &App) -> FrameTrace {
        let (Some(diagram), Some(first), Some(last)) =
            (&self.diagram, presented.first(), presented.last())
        else {
            fail("no frames to trace");
        };
        let base = first.frame.draw_start;
        let since = |at: Instant| at.duration_since(base).as_secs_f64() * 1000.0;
        let times: Vec<FrameTimes> = presented
            .iter()
            .map(|p| FrameTimes {
                draw_start: since(p.frame.draw_start),
                draw_end: since(p.frame.draw_end),
                present_start: since(p.presentation.present_start),
                present_end: since(p.presentation.present_end),
            })
            .collect();
        let epoch_ms = |at: Instant| {
            let (instant, system) = motion.clock;
            let time = system + at.duration_since(instant);
            time.duration_since(UNIX_EPOCH)
                .unwrap_or_default()
                .as_secs_f64()
                * 1000.0
        };
        let view = diagram.canvas.read(cx).viewport_size();
        FrameTrace {
            begin_ms: epoch_ms(first.presentation.present_end),
            end_ms: epoch_ms(last.presentation.present_end),
            view_width: view.width,
            view_height: view.height,
            center: self.schema.tables[motion.center].name.clone(),
            visible_tables: motion.visible_tables,
            frames: frame_trace(&times),
        }
    }
}
