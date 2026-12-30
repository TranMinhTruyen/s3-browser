use jellyflow_gpui_kit::{BackgroundPattern, CanvasAppearance, CanvasBackground, CanvasTheme};

use super::{Extent, Rect, edge::EdgeEnds};
use crate::theme::{UiMode, UiSize, rem, tokens::palette};

pub const MIN_ZOOM: f32 = 0.1;
pub const MAX_ZOOM: f32 = 2.0;
const ZOOM_STEP: f32 = 1.2;
pub const MINOR_GRID_MIN_ZOOM: f32 = 0.3;
/// How far an edge can bulge sideways past its two ends.
const EDGE_REACH: f32 = 20.0;
/// Smallest view frame on the minimap that is still easy to see, in pixels.
pub const LENS_MIN: Extent = Extent {
    width: 16.0,
    height: 10.0,
};
pub const LENS_INSET: f32 = 2.0;
/// From this many tables the minimap nodes are merged into far fewer shapes.
pub const MINIMAP_MERGE_MIN: usize = 300;

pub fn clamp_zoom(zoom: f32) -> f32 {
    zoom.clamp(MIN_ZOOM, MAX_ZOOM)
}

pub fn zoom_in(zoom: f32) -> f32 {
    clamp_zoom(zoom * ZOOM_STEP)
}

pub fn zoom_out(zoom: f32) -> f32 {
    clamp_zoom(zoom / ZOOM_STEP)
}

pub fn shows_minor_grid(zoom: f32) -> bool {
    zoom >= MINOR_GRID_MIN_ZOOM
}

pub fn minimap_size(size: UiSize) -> Extent {
    Extent {
        width: rem(size, 176.0 / 16.0).round(),
        height: rem(size, 120.0 / 16.0).round(),
    }
}

/// Extra minimap frame for a view `lens` too small to see, kept inside `panel`. `None` when
/// the frame of the kit is enough or nothing can be drawn.
pub fn lens_frame(lens: Rect, panel: Rect) -> Option<Rect> {
    let finite = [lens, panel]
        .iter()
        .flat_map(|r| [r.x, r.y, r.width, r.height])
        .all(f32::is_finite);
    let width = panel.width - 2.0 * LENS_INSET;
    let height = panel.height - 2.0 * LENS_INSET;
    let large = lens.width >= LENS_MIN.width && lens.height >= LENS_MIN.height;
    if !finite || width <= 0.0 || height <= 0.0 || large {
        return None;
    }
    // Start and length on one axis: same center, then moved just enough to fit.
    let axis = |start: f32, len: f32, min: f32, from: f32, room: f32| {
        let size = len.max(min).min(room);
        let at = (start + (len - size) / 2.0).clamp(from, from + room - size);
        (at, size)
    };
    let (x, width) = axis(
        lens.x,
        lens.width,
        LENS_MIN.width,
        panel.x + LENS_INSET,
        width,
    );
    let (y, height) = axis(
        lens.y,
        lens.height,
        LENS_MIN.height,
        panel.y + LENS_INSET,
        height,
    );
    Some(Rect {
        x,
        y,
        width,
        height,
    })
}

/// Rectangles without overlap covering the 1 px cells of `panel` that any of `rects` touches
/// once rounded, sorted by top then left.
pub fn merge_minimap(rects: &[Rect], panel: Rect) -> Vec<Rect> {
    let usable = |r: Rect| {
        [r.x, r.y, r.width, r.height]
            .into_iter()
            .all(f32::is_finite)
            && r.width > 0.0
            && r.height > 0.0
    };
    if !usable(panel) {
        return Vec::new();
    }
    let columns = panel.width.ceil() as usize;
    let mut cells = vec![false; columns * panel.height.ceil() as usize];
    let rows = cells.len() / columns;
    // A node keeps at least one cell, even one thinner than a pixel or on the far edge.
    let span = |start: f32, len: f32, room: usize| {
        let from = (start.round().max(0.0) as usize).min(room - 1);
        from..((start + len).round().max(0.0) as usize).clamp(from + 1, room)
    };
    for &r in rects {
        let inside = usable(r)
            && r.x < panel.x + panel.width
            && r.y < panel.y + panel.height
            && r.x + r.width > panel.x
            && r.y + r.height > panel.y;
        if !inside {
            continue;
        }
        let across = span(r.x - panel.x, r.width, columns);
        for row in span(r.y - panel.y, r.height, rows) {
            cells[row * columns..][across.clone()].fill(true);
        }
    }
    join_runs(&cells, columns, panel)
}

/// Each row is cut into runs of painted cells; a run with the same ends as one of the row
/// above extends that shape.
fn join_runs(cells: &[bool], columns: usize, panel: Rect) -> Vec<Rect> {
    let mut shapes: Vec<Rect> = Vec::new();
    // Start column, end column and shape of each run of the row above and of this row.
    let (mut above, mut current) = (Vec::new(), Vec::new());
    for (row, line) in cells.chunks(columns).enumerate() {
        let bottom = ((row + 1) as f32).min(panel.height);
        let mut end = 0;
        while let Some(skip) = line[end..].iter().position(|&painted| painted) {
            let start = end + skip;
            end = line[start..]
                .iter()
                .position(|&painted| !painted)
                .map_or(columns, |length| start + length);
            let joined = above.iter().find(|&&(a, b, _)| (a, b) == (start, end));
            let shape = match joined {
                Some(&(_, _, shape)) => {
                    let joined: &mut Rect = &mut shapes[shape];
                    joined.height = panel.y + bottom - joined.y;
                    shape
                }
                None => {
                    shapes.push(Rect {
                        x: panel.x + start as f32,
                        y: panel.y + row as f32,
                        width: (end as f32).min(panel.width) - start as f32,
                        height: bottom - row as f32,
                    });
                    shapes.len() - 1
                }
            };
            current.push((start, end, shape));
        }
        std::mem::swap(&mut above, &mut current);
        current.clear();
    }
    shapes
}

pub fn appearance(mode: UiMode) -> CanvasAppearance {
    let p = palette(mode);
    let mut theme = match mode {
        UiMode::Light => CanvasTheme::light(),
        UiMode::Dark => CanvasTheme::dark(),
    };
    theme.surface.background = p.page;
    theme.edges.structural = p.line;
    theme.edges.reference = p.line;
    theme.edges.flow = p.line;
    theme.edges.selected = p.accent;
    let mut appearance = CanvasAppearance::default()
        .with_theme(theme)
        // The two grids are painted by `grid_painter`: the built-in one respaces on zoom.
        .with_background(CanvasBackground::new(BackgroundPattern::None))
        .with_default_edge_labels(false);
    appearance.ui_scale = Some(1.0);
    appearance.lock_simplified_lod_size = true;
    // It redraws every edge each frame, and the React minimap has none.
    appearance.minimap_show_edges = false;
    appearance
}

pub fn visible_nodes(nodes: &[Rect], view: Rect) -> Vec<usize> {
    (0..nodes.len())
        .filter(|&index| touches(nodes[index], view))
        .collect()
}

pub fn visible_edges(edges: &[EdgeEnds], view: Rect) -> Vec<usize> {
    (0..edges.len())
        .filter(|&index| touches(edge_area(edges[index]), view))
        .collect()
}

fn edge_area(ends: EdgeEnds) -> Rect {
    let left = ends.source.x.min(ends.target.x) - EDGE_REACH;
    let right = ends.source.x.max(ends.target.x) + EDGE_REACH;
    let top = ends.source.y.min(ends.target.y);
    Rect {
        x: left,
        y: top,
        width: right - left,
        height: ends.source.y.max(ends.target.y) - top,
    }
}

fn touches(a: Rect, b: Rect) -> bool {
    a.x <= b.x + b.width && b.x <= a.x + a.width && a.y <= b.y + b.height && b.y <= a.y + a.height
}
