use gpui_kit::Hsla;

use super::{Point, Rect, graph::Edge, layout::row_center, selection::Selection};
use crate::theme::{UiSize, tokens::Palette};

#[derive(Debug, Clone, PartialEq)]
pub struct EdgeStyle {
    pub color: Hsla,
    pub width: f32,
    pub label_color: Hsla,
    pub show_label: bool,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct EdgeEnds {
    pub source: Point,
    pub target: Point,
}

pub fn edge_style(edge: &Edge, selection: Selection, palette: &Palette) -> EdgeStyle {
    let selected = selection == Selection::ForeignKey(edge.foreign_key);
    EdgeStyle {
        color: if selected {
            palette.accent
        } else {
            palette.line
        },
        width: if selected { 2.0 } else { 1.25 },
        label_color: if selected {
            palette.accent
        } else {
            palette.muted
        },
        show_label: selected && edge.label.is_some(),
    }
}

pub fn edge_ends(edge: &Edge, nodes: &[Rect], size: UiSize) -> EdgeEnds {
    let source = nodes[edge.source];
    let target = nodes[edge.target];
    EdgeEnds {
        source: Point {
            x: source.x + source.width,
            y: source.y + row_center(edge.source_column, size),
        },
        target: Point {
            x: target.x,
            y: target.y + row_center(edge.target_column, size),
        },
    }
}
