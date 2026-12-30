//! `--schema-stdin`: the native `schemaMetadata` output of the app.

use gpui_kit::SharedString;
use serde::Deserialize;

use super::{Column, FkAction, ForeignKey, Schema, Table};

#[derive(Deserialize)]
struct Metadata {
    schemas: Vec<MetaSchema>,
}

#[derive(Deserialize)]
struct MetaSchema {
    name: String,
    tables: Vec<MetaTable>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct MetaTable {
    name: String,
    #[serde(default)]
    view: bool,
    columns: Vec<MetaColumn>,
    #[serde(default)]
    foreign_keys: Vec<MetaForeignKey>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct MetaColumn {
    name: String,
    #[serde(rename = "type")]
    data_type: String,
    not_null: bool,
    /// 1-based position in the primary key, 0 when not part of it.
    #[serde(default)]
    pk: i64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct MetaForeignKey {
    name: String,
    columns: Vec<String>,
    #[serde(default)]
    ref_schema: String,
    ref_table: String,
    #[serde(default)]
    ref_columns: Vec<String>,
}

/// The tables of `schema`, views left out; empty when the metadata has no such schema.
/// `Err` is a one-line reason.
pub fn from_metadata(json: &str, schema: &str) -> Result<Schema, String> {
    let metadata: Metadata =
        serde_json::from_str(json).map_err(|error| format!("invalid schema metadata: {error}"))?;
    let mut result = Schema::default();
    let Some(found) = metadata.schemas.into_iter().find(|s| s.name == schema) else {
        return Ok(result);
    };
    for table in found.tables.into_iter().filter(|table| !table.view) {
        let columns = table
            .columns
            .into_iter()
            .map(|column| Column {
                is_fk: table
                    .foreign_keys
                    .iter()
                    .any(|fk| fk.columns.contains(&column.name)),
                is_pk: column.pk > 0,
                not_null: column.not_null,
                name: column.name.into(),
                data_type: column.data_type.into(),
            })
            .collect();
        let name = SharedString::from(table.name);
        for fk in table.foreign_keys {
            // A table of another schema is not drawn; the prefix keeps the edge off
            // a local table with the same name.
            let target_table = if fk.ref_schema.is_empty() || fk.ref_schema == schema {
                fk.ref_table
            } else {
                format!("{}.{}", fk.ref_schema, fk.ref_table)
            };
            result.foreign_keys.push(ForeignKey {
                name: fk.name.into(),
                source_table: name.clone(),
                source_columns: fk.columns.into_iter().map(Into::into).collect(),
                target_table: target_table.into(),
                target_columns: fk.ref_columns.into_iter().map(Into::into).collect(),
                on_delete: FkAction::NoAction,
                on_update: FkAction::NoAction,
            });
        }
        result.tables.push(Table { name, columns });
    }
    Ok(result)
}
