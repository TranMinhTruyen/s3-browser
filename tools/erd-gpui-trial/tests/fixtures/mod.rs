//! Schema, đồ thị và khung dựng tay cho test U3.
#![allow(dead_code)]

use erd_gpui_trial::erd::Rect;
use erd_gpui_trial::erd::graph::{Edge, Graph};
use erd_gpui_trial::schema::{Column, FkAction, ForeignKey, Schema, Table};

pub fn column(name: &str) -> Column {
    Column {
        name: name.to_string(),
        data_type: "bigint".to_string(),
        not_null: false,
        is_pk: false,
        is_fk: false,
    }
}

pub fn table(name: &str, columns: &[&str]) -> Table {
    Table {
        name: name.to_string(),
        columns: columns.iter().map(|name| column(name)).collect(),
    }
}

pub fn foreign_key(name: &str, source: (&str, &[&str]), target: (&str, &[&str])) -> ForeignKey {
    let owned = |names: &[&str]| names.iter().map(|n| n.to_string()).collect();
    ForeignKey {
        name: name.to_string(),
        source_table: source.0.to_string(),
        source_columns: owned(source.1),
        target_table: target.0.to_string(),
        target_columns: owned(target.1),
        on_delete: FkAction::NoAction,
        on_update: FkAction::NoAction,
    }
}

pub fn schema(tables: Vec<Table>, foreign_keys: Vec<ForeignKey>) -> Schema {
    Schema {
        tables,
        foreign_keys,
    }
}

pub fn edge(foreign_key: usize, source: usize, target: usize) -> Edge {
    Edge {
        foreign_key,
        source,
        target,
        source_column: Some(0),
        target_column: Some(0),
        label: Some(format!("fk_{foreign_key}")),
    }
}

/// `tables` bảng 3 cột, mỗi cặp `(nguồn, đích)` là một FK một cột.
pub fn graph(tables: usize, links: &[(usize, usize)]) -> Graph {
    Graph {
        column_counts: vec![3; tables],
        edges: links
            .iter()
            .enumerate()
            .map(|(index, &(source, target))| edge(index, source, target))
            .collect(),
    }
}

pub fn rect(x: f32, y: f32, width: f32, height: f32) -> Rect {
    Rect {
        x,
        y,
        width,
        height,
    }
}

/// Khung 100 x 100.
pub fn square(x: f32, y: f32) -> Rect {
    rect(x, y, 100.0, 100.0)
}
