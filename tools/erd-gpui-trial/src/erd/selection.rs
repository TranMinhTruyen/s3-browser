use super::{Extent, Point, Rect, canvas::clamp_zoom, layout::bounds, table_node::DETAIL_MIN_ZOOM};

/// Margin around the two tables of a foreign key.
const KEY_MARGIN: f32 = 1.0 / 22.0;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum Selection {
    #[default]
    None,
    Table(usize),
    ForeignKey(usize),
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Focus {
    pub center: Point,
    pub zoom: f32,
}

pub fn fit(target: Rect, viewport: Extent, margin: f32, max_zoom: f32) -> Focus {
    let usable = 1.0 - 2.0 * margin;
    let zoom = (viewport.width * usable / target.width)
        .min(viewport.height * usable / target.height)
        .min(max_zoom);
    Focus {
        center: center(target),
        zoom: clamp_zoom(zoom),
    }
}

pub fn focus_table(node: Rect, zoom: f32) -> Focus {
    Focus {
        center: center(node),
        zoom: zoom.max(DETAIL_MIN_ZOOM),
    }
}

pub fn focus_foreign_key(source: Rect, target: Rect, viewport: Extent, zoom: f32) -> Focus {
    let both = bounds(&[source, target]).unwrap_or(source);
    fit(both, viewport, KEY_MARGIN, zoom.max(1.0))
}

fn center(rect: Rect) -> Point {
    Point {
        x: rect.x + rect.width / 2.0,
        y: rect.y + rect.height / 2.0,
    }
}
