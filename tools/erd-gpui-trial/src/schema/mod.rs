//! Schema giả dùng chung cho bản thử và (qua `--emit-sql`) ERD hiện tại.

pub mod generate;
pub mod metadata;
pub mod sql;

use gpui_kit::SharedString;

#[derive(Debug, Clone, PartialEq, Default)]
pub struct Schema {
    pub tables: Vec<Table>,
    pub foreign_keys: Vec<ForeignKey>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Table {
    pub name: SharedString,
    pub columns: Vec<Column>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Column {
    pub name: SharedString,
    pub data_type: SharedString,
    pub not_null: bool,
    pub is_pk: bool,
    pub is_fk: bool,
}

#[derive(Debug, Clone, PartialEq)]
pub struct ForeignKey {
    pub name: SharedString,
    pub source_table: SharedString,
    pub source_columns: Vec<SharedString>,
    pub target_table: SharedString,
    pub target_columns: Vec<SharedString>,
    pub on_delete: FkAction,
    pub on_update: FkAction,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FkAction {
    NoAction,
    Restrict,
    Cascade,
    SetNull,
    SetDefault,
}
