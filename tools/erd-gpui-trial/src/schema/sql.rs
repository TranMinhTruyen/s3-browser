//! DDL PostgreSQL của một `Schema`.

use gpui_kit::SharedString;

use super::{FkAction, ForeignKey, Schema, Table};

const NAMESPACE: &str = "erd_trial";

pub fn to_sql(schema: &Schema) -> String {
    let mut sql = format!("CREATE SCHEMA IF NOT EXISTS {};\n", quote(NAMESPACE));
    // Mọi bảng trước, FK sau: FK trỏ được tới bảng khai báo phía dưới.
    sql.extend(schema.tables.iter().map(create_table));
    sql.extend(schema.foreign_keys.iter().map(add_foreign_key));
    sql
}

fn create_table(table: &Table) -> String {
    let mut items: Vec<String> = table
        .columns
        .iter()
        .map(|column| {
            let not_null = if column.not_null { " NOT NULL" } else { "" };
            format!("{} {}{not_null}", quote(&column.name), column.data_type)
        })
        .collect();
    let primary = table.columns.iter().filter(|column| column.is_pk);
    let primary = list(primary.map(|column| &column.name));
    if !primary.is_empty() {
        items.push(format!("PRIMARY KEY ({primary})"));
    }
    format!(
        "CREATE TABLE {} (\n    {}\n);\n",
        qualified(&table.name),
        items.join(",\n    ")
    )
}

fn add_foreign_key(key: &ForeignKey) -> String {
    format!(
        "ALTER TABLE {} ADD CONSTRAINT {} FOREIGN KEY ({}) REFERENCES {} ({}) ON DELETE {} ON UPDATE {};\n",
        qualified(&key.source_table),
        quote(&key.name),
        list(&key.source_columns),
        qualified(&key.target_table),
        list(&key.target_columns),
        action(key.on_delete),
        action(key.on_update),
    )
}

fn quote(name: &str) -> String {
    format!("\"{}\"", name.replace('"', "\"\""))
}

fn qualified(table: &str) -> String {
    format!("{}.{}", quote(NAMESPACE), quote(table))
}

fn list<'a>(names: impl IntoIterator<Item = &'a SharedString>) -> String {
    let quoted: Vec<String> = names.into_iter().map(|name| quote(name)).collect();
    quoted.join(", ")
}

fn action(action: FkAction) -> &'static str {
    match action {
        FkAction::NoAction => "NO ACTION",
        FkAction::Restrict => "RESTRICT",
        FkAction::Cascade => "CASCADE",
        FkAction::SetNull => "SET NULL",
        FkAction::SetDefault => "SET DEFAULT",
    }
}
