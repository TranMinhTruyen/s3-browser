use std::collections::HashMap;

use gpui_kit::SharedString;

use crate::schema::{ForeignKey, Schema, Table};

#[derive(Debug, Clone, PartialEq)]
pub struct Graph {
    pub column_counts: Vec<usize>,
    pub edges: Vec<Edge>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Edge {
    pub foreign_key: usize,
    pub source: usize,
    pub target: usize,
    pub source_column: Option<usize>,
    pub target_column: Option<usize>,
    /// Set on the first column pair only.
    pub label: Option<SharedString>,
}

pub fn build_graph(schema: &Schema) -> Graph {
    let tables: HashMap<&str, usize> = schema
        .tables
        .iter()
        .enumerate()
        .map(|(index, table)| (table.name.as_str(), index))
        .collect();
    let mut edges = Vec::new();
    for (index, key) in schema.foreign_keys.iter().enumerate() {
        let source = tables.get(key.source_table.as_str());
        let target = tables.get(key.target_table.as_str());
        if let (Some(&source), Some(&target)) = (source, target) {
            push_edges(&mut edges, schema, key, (index, source, target));
        }
    }
    Graph {
        column_counts: schema.tables.iter().map(|t| t.columns.len()).collect(),
        edges,
    }
}

fn push_edges(
    edges: &mut Vec<Edge>,
    schema: &Schema,
    key: &ForeignKey,
    (foreign_key, source, target): (usize, usize, usize),
) {
    let pairs = key.source_columns.iter().zip(&key.target_columns);
    for (pair, (from, to)) in pairs.enumerate() {
        edges.push(Edge {
            foreign_key,
            source,
            target,
            source_column: column_index(&schema.tables[source], from),
            target_column: column_index(&schema.tables[target], to),
            label: (pair == 0).then(|| key.name.clone()),
        });
    }
}

fn column_index(table: &Table, name: &str) -> Option<usize> {
    table.columns.iter().position(|column| column.name == name)
}
