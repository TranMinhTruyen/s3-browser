use std::mem;

use super::{
    Extent, Point, Rect,
    layout::{TOLERANCE, bounds},
};

/// Width over height the packed rows aim for.
pub const BLOCK_ASPECT: f32 = 1.6;
pub const MAX_LAYER_HEIGHT: f32 = 2400.0;

/// Packs blocks into rows, tallest first; returns the top-left corners in input order.
pub fn shelf(blocks: &[Extent], gap: f32) -> Vec<Point> {
    let area: f32 = blocks
        .iter()
        .map(|block| (block.width + gap) * (block.height + gap))
        .sum();
    let widest = blocks.iter().map(|block| block.width).fold(0.0, f32::max);
    let row_width = widest.max((area * BLOCK_ASPECT).sqrt());
    let mut order: Vec<usize> = (0..blocks.len()).collect();
    // Stable: equal heights keep the input order.
    order.sort_by(|&a, &b| blocks[b].height.total_cmp(&blocks[a].height));
    let mut points = vec![Point { x: 0.0, y: 0.0 }; blocks.len()];
    let (mut x, mut y, mut row_height) = (0.0, 0.0, 0.0f32);
    for index in order {
        let block = blocks[index];
        if x > 0.0 && x + block.width > row_width + TOLERANCE {
            y += row_height + gap;
            x = 0.0;
            row_height = 0.0;
        }
        points[index] = Point { x, y };
        x += block.width + gap;
        row_height = row_height.max(block.height);
    }
    points
}

/// Breaks the layers of one connected group into columns when the group is too tall.
/// All tables must have the same width.
pub fn wrap_layers(nodes: &mut [Rect], row_gap: f32, layer_gap: f32) {
    let area: f32 = nodes
        .iter()
        .map(|node| (node.width + layer_gap) * (node.height + row_gap))
        .sum();
    let cap = MAX_LAYER_HEIGHT.max((area / BLOCK_ASPECT).sqrt());
    if bounds(nodes).is_none_or(|all| all.height <= cap) {
        return;
    }
    let mut x = 0.0;
    for column in columns(nodes, row_gap, cap) {
        let tables: f32 = column.iter().map(|&node| nodes[node].height).sum();
        let mut y = -(tables + row_gap * (column.len() - 1) as f32) / 2.0;
        for &node in &column {
            nodes[node].x = x;
            nodes[node].y = y;
            y += nodes[node].height + row_gap;
        }
        x += nodes[column[0]].width + layer_gap;
    }
}

/// Columns from left to right; a column holds tables of one layer only.
fn columns(nodes: &[Rect], row_gap: f32, cap: f32) -> Vec<Vec<usize>> {
    let mut order: Vec<usize> = (0..nodes.len()).collect();
    order.sort_by(|&a, &b| nodes[a].x.total_cmp(&nodes[b].x));
    let mut columns = Vec::new();
    let mut rest = &mut order[..];
    while let Some(&first) = rest.first() {
        let end = rest.partition_point(|&node| nodes[node].x - nodes[first].x <= TOLERANCE);
        let (layer, after) = rest.split_at_mut(end);
        layer.sort_by(|&a, &b| nodes[a].y.total_cmp(&nodes[b].y).then(a.cmp(&b)));
        let mut column = Vec::new();
        let mut height = 0.0;
        for &node in layer.iter() {
            let grown = height + row_gap + nodes[node].height;
            if column.is_empty() {
                height = nodes[node].height;
            } else if grown > cap {
                columns.push(mem::take(&mut column));
                height = nodes[node].height;
            } else {
                height = grown;
            }
            column.push(node);
        }
        columns.push(column);
        rest = after;
    }
    columns
}
