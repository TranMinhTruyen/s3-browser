use super::selection::Selection;
use crate::schema::Schema;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ListRow {
    TableGroup { count: usize },
    Table(usize),
    ForeignKeyGroup { count: usize },
    ForeignKey(usize),
}

impl ListRow {
    pub fn selection(self) -> Option<Selection> {
        match self {
            ListRow::Table(index) => Some(Selection::Table(index)),
            ListRow::ForeignKey(index) => Some(Selection::ForeignKey(index)),
            ListRow::TableGroup { .. } | ListRow::ForeignKeyGroup { .. } => None,
        }
    }
}

/// Names lowercased once, so a keystroke only scans them.
#[derive(Debug, Clone)]
pub struct SearchIndex {
    tables: Vec<String>,
    foreign_keys: Vec<String>,
}

impl SearchIndex {
    pub fn new(schema: &Schema) -> Self {
        SearchIndex {
            tables: schema
                .tables
                .iter()
                .map(|t| t.name.to_lowercase())
                .collect(),
            foreign_keys: schema
                .foreign_keys
                .iter()
                .map(|k| k.name.to_lowercase())
                .collect(),
        }
    }

    pub fn search(&self, query: &str) -> Vec<ListRow> {
        let query = query.trim().to_lowercase();
        let tables = matches(&self.tables, &query);
        let foreign_keys = matches(&self.foreign_keys, &query);
        let mut rows = Vec::with_capacity(tables.len() + foreign_keys.len() + 2);
        rows.push(ListRow::TableGroup {
            count: tables.len(),
        });
        rows.extend(tables.into_iter().map(ListRow::Table));
        rows.push(ListRow::ForeignKeyGroup {
            count: foreign_keys.len(),
        });
        rows.extend(foreign_keys.into_iter().map(ListRow::ForeignKey));
        rows
    }
}

fn matches(names: &[String], query: &str) -> Vec<usize> {
    (0..names.len())
        .filter(|&index| names[index].contains(query))
        .collect()
}
