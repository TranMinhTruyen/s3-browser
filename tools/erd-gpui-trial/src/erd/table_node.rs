use std::ops::Range;

use gpui_kit::Hsla;

use crate::{
    schema::Column,
    theme::{
        UiSize, rem,
        tokens::{Palette, mix},
    },
};

/// Below this zoom a node shows its header only.
pub const DETAIL_MIN_ZOOM: f32 = 0.3;

#[derive(Debug, Clone, PartialEq)]
pub struct NodeStyle {
    pub compact: bool,
    pub bg: Hsla,
    pub header_bg: Hsla,
    pub header_border: Hsla,
    pub border: Hsla,
    /// Canvas units; scales with zoom like the node itself.
    pub border_width: f32,
}

#[derive(Debug, Clone, PartialEq)]
pub struct ColumnView {
    pub key: &'static str,
    pub key_color: Hsla,
    pub name: String,
    pub name_weight: u16,
    pub type_color: Hsla,
}

pub fn node_style(zoom: f32, selected: bool, palette: &Palette) -> NodeStyle {
    let compact = zoom < DETAIL_MIN_ZOOM;
    let border_width = match (compact, selected) {
        (false, false) => 1.5,
        (false, true) => 3.0,
        (true, false) => 5.0,
        (true, true) => 14.0,
    };
    NodeStyle {
        compact,
        bg: palette.surface,
        header_bg: mix(palette.accent, palette.surface, 0.2),
        header_border: palette.line,
        border: if selected {
            palette.focus
        } else {
            palette.muted
        },
        border_width,
    }
}

/// Column rows inside the screen band `0..view_height`; `node_top` and
/// `view_height` are screen pixels.
pub fn visible_rows(
    node_top: f32,
    zoom: f32,
    view_height: f32,
    columns: usize,
    size: UiSize,
) -> Range<usize> {
    let height = rem(size, 1.5) * zoom;
    let first = node_top + rem(size, 2.0) * zoom;
    // `as usize` turns a negative row into 0.
    let start = ((-first / height).floor() as usize).min(columns);
    let end = (((view_height - first) / height).ceil() as usize).min(columns);
    start..end
}

/// Text layout is cached by font size, so nearby zoom levels share one quarter-pixel step.
pub fn quantize_font(size: f32) -> f32 {
    ((size * 4.0).round() / 4.0).max(0.25)
}

pub fn column_view(column: &Column, palette: &Palette) -> ColumnView {
    let key = match (column.is_pk, column.is_fk) {
        (true, _) => "PK",
        (false, true) => "FK",
        (false, false) => "",
    };
    let marker = if column.not_null { " *" } else { "" };
    ColumnView {
        key,
        key_color: if column.is_pk {
            palette.ink
        } else {
            palette.muted
        },
        name: format!("{}{marker}", column.name),
        name_weight: if column.is_pk { 600 } else { 400 },
        type_color: palette.muted,
    }
}
