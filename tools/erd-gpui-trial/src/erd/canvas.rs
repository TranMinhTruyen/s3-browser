use super::{Extent, Rect, edge::EdgeEnds, table_node::DETAIL_MIN_ZOOM};
use crate::theme::{UiSize, rem};

pub const MIN_ZOOM: f32 = 0.1;
pub const MAX_ZOOM: f32 = 2.0;
const ZOOM_STEP: f32 = 1.2;
/// How far an edge can bulge sideways past its two ends.
const EDGE_REACH: f32 = 20.0;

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
    zoom >= DETAIL_MIN_ZOOM
}

pub fn minimap_size(size: UiSize) -> Extent {
    Extent {
        width: rem(size, 176.0 / 16.0).round(),
        height: rem(size, 120.0 / 16.0).round(),
    }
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
