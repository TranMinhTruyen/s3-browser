//! `--positions`: the table rects and view size taken from the React ERD.

use std::collections::HashMap;

use serde::Deserialize;

use super::{
    Rect,
    layout::{bounds, node_size},
};
use crate::{schema::Schema, theme::UiSize};

#[derive(Debug, Clone, PartialEq)]
pub struct Positions {
    /// In `Schema::tables` order; the bounding box starts at (0, 0).
    pub rects: Vec<Rect>,
    /// Table the bench puts in the middle of the view.
    pub center: usize,
    pub view_width: f32,
    pub view_height: f32,
}

#[derive(Deserialize)]
struct Document {
    tables: Vec<Entry>,
    center: String,
    view: View,
}

#[derive(Deserialize)]
struct Entry {
    name: String,
    x: f32,
    y: f32,
    width: f32,
    height: f32,
}

#[derive(Deserialize)]
struct View {
    width: f32,
    height: f32,
}

/// `Err` is a one-line reason.
pub fn parse_positions(json: &str, schema: &Schema, size: UiSize) -> Result<Positions, String> {
    let document: Document =
        serde_json::from_str(json).map_err(|error| format!("invalid positions: {error}"))?;
    let index: HashMap<&str, usize> = schema
        .tables
        .iter()
        .enumerate()
        .map(|(i, table)| (table.name.as_str(), i))
        .collect();
    let find = |name: &str| {
        index
            .get(name)
            .copied()
            .ok_or_else(|| format!("positions: unknown table {name:?}"))
    };
    let mut found = vec![None; schema.tables.len()];
    for entry in &document.tables {
        let table = find(&entry.name)?;
        let rect = entry_rect(entry, schema.tables[table].columns.len(), size)?;
        if found[table].replace(rect).is_some() {
            return Err(format!("positions: duplicate table {:?}", entry.name));
        }
    }
    let mut rects = found
        .into_iter()
        .zip(&schema.tables)
        .map(|(rect, table)| {
            rect.ok_or_else(|| format!("positions: missing table {:?}", table.name))
        })
        .collect::<Result<Vec<Rect>, String>>()?;
    let center = find(&document.center)?;
    let View { width, height } = document.view;
    if !(width.is_finite() && height.is_finite() && width > 0.0 && height > 0.0) {
        return Err("positions: the view size must be positive".into());
    }
    if let Some(all) = bounds(&rects) {
        for rect in &mut rects {
            rect.x -= all.x;
            rect.y -= all.y;
        }
    }
    Ok(Positions {
        rects,
        center,
        view_width: width,
        view_height: height,
    })
}

/// The size comes from `node_size`; the file's size only proves both sides draw the same table.
fn entry_rect(entry: &Entry, columns: usize, size: UiSize) -> Result<Rect, String> {
    let extent = node_size(columns, size);
    let numbers = [entry.x, entry.y, entry.width, entry.height];
    // A JSON number too large for f32 becomes infinite.
    if !numbers.iter().all(|number| number.is_finite()) {
        return Err(format!(
            "positions: table {:?} has a non-finite number",
            entry.name
        ));
    }
    if (entry.width - extent.width).abs() > 1.0 || (entry.height - extent.height).abs() > 1.0 {
        return Err(format!(
            "positions: table {:?} is {}x{}, expected {}x{}",
            entry.name, entry.width, entry.height, extent.width, extent.height
        ));
    }
    Ok(Rect {
        x: entry.x,
        y: entry.y,
        width: extent.width,
        height: extent.height,
    })
}
