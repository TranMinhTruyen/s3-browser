pub mod arrange;
pub mod canvas;
pub mod chrome;
pub mod edge;
pub mod graph;
pub mod layout;
pub mod pointer;
pub mod positions;
pub mod screen;
pub mod search;
pub mod selection;
pub mod table_node;
pub mod trace;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Point {
    pub x: f32,
    pub y: f32,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Extent {
    pub width: f32,
    pub height: f32,
}

/// `x`, `y` are the top-left corner.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Rect {
    pub x: f32,
    pub y: f32,
    pub width: f32,
    pub height: f32,
}
