//! Đọc schema SQLite cho cây đối tượng và màn hình cấu trúc table.
//!
//! Vị trí trong luồng: `actor` gọi `schema_tree`/`table_info`/`table_exists` khi nhận lệnh
//! `schemaTree`, `tableInfo`, `tableRows`; dữ liệu lấy từ `sqlite_master` và các `pragma_*`
//! rồi đóng vào kiểu của `protocol`.

use super::actor::map_sqlx;
use crate::protocol::{
    ColumnInfo, ConstraintInfo, CountRowsResult, DbError, ForeignKeyInfo, IndexInfo, MetaColumn,
    MetaForeignKey, MetaSchema, MetaTable, NamedOn, SchemaMetadataResult, SchemaNode,
    SchemaTreeResult, TABLE_NOT_FOUND, TableInfoResult, TableStat, TableStatsResult,
};
use sqlparser::ast::{ColumnOption, Statement, TableConstraint};
use sqlparser::dialect::SQLiteDialect;
use sqlparser::parser::Parser;
use sqlx::AssertSqlSafe;
use sqlx::sqlite::SqliteConnection;
use std::collections::HashMap;
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::sync::atomic::{AtomicBool, Ordering};

/// Lỗi khi đọc schema: không thấy table, hoặc lỗi từ sqlx. `enum` là kiểu "một trong các biến thể".
pub enum SchemaError {
    NotFound,
    Sqlx(sqlx::Error),
}

impl SchemaError {
    /// Đổi sang `DbError` của protocol; `self` (không có `&`) nghĩa là hàm tiêu thụ chính giá trị này.
    /// `cancel` để lỗi do bị huỷ thành `cancelled` thay vì `sqlError`.
    pub fn into_db(self, cancel: &AtomicBool) -> DbError {
        match self {
            Self::NotFound => DbError::new(TABLE_NOT_FOUND, "table does not exist"),
            Self::Sqlx(e) => map_sqlx(e, cancel),
        }
    }
}

/// Cho phép dấu `?` tự đổi `sqlx::Error` thành `SchemaError` trong các hàm bên dưới.
impl From<sqlx::Error> for SchemaError {
    fn from(e: sqlx::Error) -> Self {
        Self::Sqlx(e)
    }
}

/// Đặt tên vào dấu `"` theo chuẩn SQL, `"` bên trong được nhân đôi.
pub fn quote_ident(name: &str) -> String {
    format!("\"{}\"", name.replace('"', "\"\""))
}

/// Cây đối tượng của database `main`; bỏ đối tượng nội bộ `sqlite_%`.
pub async fn schema_tree(conn: &mut SqliteConnection) -> Result<SchemaTreeResult, SchemaError> {
    let rows: Vec<(String, String, String)> = sqlx::query_as(
        "SELECT type, name, tbl_name FROM main.sqlite_master \
         WHERE name NOT LIKE 'sqlite\\_%' ESCAPE '\\' \
         AND type IN ('table', 'view', 'index', 'trigger') \
         ORDER BY name COLLATE NOCASE",
    )
    .persistent(false)
    .fetch_all(&mut *conn)
    .await?;

    let mut node = SchemaNode {
        name: "main".to_owned(),
        tables: Vec::new(),
        views: Vec::new(),
        indexes: Vec::new(),
        triggers: Vec::new(),
    };
    for (kind, name, table) in rows {
        match kind.as_str() {
            "table" => node.tables.push(name),
            "view" => node.views.push(name),
            "index" => node.indexes.push(NamedOn { name, table }),
            _ => node.triggers.push(NamedOn { name, table }),
        }
    }
    Ok(SchemaTreeResult {
        schemas: vec![node],
    })
}

/// Điều kiện bỏ đối tượng nội bộ `sqlite_%` (cùng điều kiện với `schema_tree`).
const USER_OBJECT: &str = "m.name NOT LIKE 'sqlite\\_%' ESCAPE '\\'";

/// Gom các dòng `(bảng, cột, kiểu, notnull, pk)` đã sắp theo `(bảng, cid)` thành từng bảng.
fn group_columns(rows: Vec<(String, String, String, i64, i64)>, view: bool) -> Vec<MetaTable> {
    let mut out: Vec<MetaTable> = Vec::new();
    for (table, name, ty, not_null, pk) in rows {
        // Các cột của một bảng nằm liền nhau; tên khác tên bảng cuối nghĩa là sang bảng mới.
        if out.last().is_none_or(|t| t.name != table) {
            out.push(MetaTable {
                name: table,
                view,
                columns: Vec::new(),
                foreign_keys: Vec::new(),
            });
        }
        if let Some(t) = out.last_mut() {
            t.columns.push(MetaColumn {
                name,
                ty,
                not_null: not_null != 0,
                pk,
            });
        }
    }
    out
}

/// Phần đầu DDL của virtual table trong `sqlite_schema.sql`.
const VIRTUAL_TABLE: &str = "CREATE VIRTUAL TABLE";

/// Các đối tượng thoả `cond` (điều kiện trên bí danh `m`), chỉ có tên: `columns` rỗng.
async fn bare_tables(
    conn: &mut SqliteConnection,
    cond: &str,
    view: bool,
) -> Result<Vec<MetaTable>, sqlx::Error> {
    let names: Vec<(String,)> = sqlx::query_as(AssertSqlSafe(format!(
        "SELECT m.name FROM main.sqlite_schema m WHERE {cond} AND {USER_OBJECT} ORDER BY m.name"
    )))
    .persistent(false)
    .fetch_all(&mut *conn)
    .await?;
    Ok(names
        .into_iter()
        .map(|(name,)| MetaTable {
            name,
            view,
            columns: Vec::new(),
            foreign_keys: Vec::new(),
        })
        .collect())
}

/// Metadata của database `main` trong vài truy vấn (không N+1): bảng, view, cột, khoá ngoại.
/// `schema` khác `main` thì rỗng. View hỏng (trỏ tới bảng đã xoá) hoặc virtual table thiếu module
/// làm truy vấn cột lỗi; khi đó (và chưa bị huỷ) đối tượng đó chỉ lấy tên, `columns` rỗng.
pub async fn schema_metadata(
    conn: &mut SqliteConnection,
    schema: Option<&str>,
    cancel: &AtomicBool,
) -> Result<SchemaMetadataResult, SchemaError> {
    let mut result = SchemaMetadataResult {
        schemas: Vec::new(),
        commands: None,
    };
    if schema.is_some_and(|s| s != "main") {
        return Ok(result);
    }

    // `table_xinfo` + `hidden <> 1` như `table_info`: giữ cột generated, bỏ cột ẩn của virtual table.
    // `extra`: điều kiện AND thêm vào (rỗng hoặc bắt đầu bằng ` AND`).
    let columns_sql = |kind: &str, extra: &str| {
        format!(
            "SELECT m.name, p.name, p.type, p.\"notnull\", p.pk FROM main.sqlite_schema m \
             JOIN pragma_table_xinfo(m.name) p \
             WHERE m.type = '{kind}' AND p.hidden <> 1 AND {USER_OBJECT}{extra} \
             ORDER BY m.name, p.cid"
        )
    };
    let mut tables = match sqlx::query_as(AssertSqlSafe(columns_sql("table", "")))
        .persistent(false)
        .fetch_all(&mut *conn)
        .await
    {
        Ok(rows) => group_columns(rows, false),
        Err(e) if cancel.load(Ordering::Relaxed) => return Err(e.into()),
        Err(_) => {
            // Virtual table thiếu module (vd. SpatiaLite) làm `pragma_table_xinfo` lỗi cả câu:
            // đọc cột của bảng thường, còn virtual table chỉ lấy tên.
            let mut tables = group_columns(
                sqlx::query_as(AssertSqlSafe(columns_sql(
                    "table",
                    &format!(" AND m.sql NOT LIKE '{VIRTUAL_TABLE}%'"),
                )))
                .persistent(false)
                .fetch_all(&mut *conn)
                .await?,
                false,
            );
            tables.extend(
                bare_tables(
                    conn,
                    &format!("m.type = 'table' AND m.sql LIKE '{VIRTUAL_TABLE}%'"),
                    false,
                )
                .await?,
            );
            tables
        }
    };
    // Sắp theo tên trước vòng FK (tìm nhị phân); đường lùi thêm virtual table sau bảng thường.
    tables.sort_by(|a, b| a.name.cmp(&b.name));

    let views = match sqlx::query_as(AssertSqlSafe(columns_sql("view", "")))
        .persistent(false)
        .fetch_all(&mut *conn)
        .await
    {
        Ok(rows) => group_columns(rows, true),
        Err(e) if cancel.load(Ordering::Relaxed) => return Err(e.into()),
        Err(_) => bare_tables(conn, "m.type = 'view'", true).await?,
    };

    // Khoá ngoại; mỗi FK nhiều cột là nhiều dòng cùng `id`, `seq` tăng dần.
    let fk_rows: Vec<(String, i64, String, String, Option<String>)> =
        sqlx::query_as(AssertSqlSafe(format!(
            "SELECT m.name, f.id, f.\"table\", f.\"from\", f.\"to\" FROM main.sqlite_schema m \
             JOIN pragma_foreign_key_list(m.name) f WHERE m.type = 'table' AND {USER_OBJECT} \
             ORDER BY m.name, f.id, f.seq"
        )))
        .persistent(false)
        .fetch_all(&mut *conn)
        .await?;
    // (bảng, id, bảng đích, cột nguồn, cột đích); `to` NULL được điền sau khi biết PK bảng đích.
    let mut fks: Vec<(usize, i64, MetaForeignKey)> = Vec::new();
    for (table, id, ref_table, from, to) in fk_rows {
        let Ok(ti) = tables.binary_search_by(|t| t.name.as_str().cmp(&table)) else {
            continue;
        };
        match fks.last_mut() {
            Some((t, i, fk)) if *t == ti && *i == id => {
                fk.columns.push(from);
                fk.ref_columns.extend(to);
            }
            _ => fks.push((
                ti,
                id,
                MetaForeignKey {
                    name: format!("fk_{table}_{id}"),
                    columns: vec![from],
                    ref_schema: "main".to_owned(),
                    ref_table,
                    ref_columns: to.into_iter().collect(),
                },
            )),
        }
    }
    // SQLite không phân biệt hoa thường ở tên nhưng pragma trả tên đích đúng như đã viết trong `REFERENCES`.
    let by_name: HashMap<String, usize> = tables
        .iter()
        .enumerate()
        .map(|(i, t)| (t.name.to_ascii_lowercase(), i))
        .collect();
    for (ti, _, mut fk) in fks {
        if let Some(&target) = by_name.get(&fk.ref_table.to_ascii_lowercase()) {
            let target = &tables[target];
            fk.ref_table.clone_from(&target.name);
            if fk.ref_columns.is_empty() {
                // FK trỏ PK ngầm: lấy cột PK của bảng đích theo thứ tự trong khoá.
                let mut pk: Vec<&MetaColumn> = target.columns.iter().filter(|c| c.pk > 0).collect();
                pk.sort_by_key(|c| c.pk);
                fk.ref_columns = pk.into_iter().map(|c| c.name.clone()).collect();
            } else {
                for column in &mut fk.ref_columns {
                    if let Some(real) =
                        (target.columns.iter()).find(|c| c.name.eq_ignore_ascii_case(column))
                    {
                        column.clone_from(&real.name);
                    }
                }
            }
        }
        tables[ti].foreign_keys.push(fk);
    }
    for t in &mut tables {
        t.foreign_keys.sort_by(|a, b| a.name.cmp(&b.name));
    }

    tables.extend(views);
    tables.sort_by(|a, b| a.name.cmp(&b.name));
    if !tables.is_empty() {
        result.schemas.push(MetaSchema {
            name: "main".to_owned(),
            tables,
        });
    }
    Ok(result)
}

/// Tìm table/view `table` trong `schema`: trả `(type, ddl)` hoặc `None` nếu không có.
/// `schema` được `quote_ident` vì không bind được tên schema bằng tham số `?`; tên table thì bind.
async fn find_table(
    conn: &mut SqliteConnection,
    schema: &str,
    table: &str,
) -> Result<Option<(String, Option<String>)>, sqlx::Error> {
    let sql = format!(
        "SELECT type, sql FROM {}.sqlite_master WHERE name = ?1 AND type IN ('table', 'view')",
        quote_ident(schema)
    );
    sqlx::query_as(AssertSqlSafe(sql))
        .bind(table)
        .persistent(false)
        .fetch_optional(&mut *conn)
        .await
}

/// `true` nếu table/view tồn tại (dùng trước `SELECT *` để báo `tableNotFound` rõ ràng).
pub async fn table_exists(
    conn: &mut SqliteConnection,
    schema: &str,
    table: &str,
) -> Result<bool, SchemaError> {
    Ok(find_table(conn, schema, table).await?.is_some())
}

/// Cấu trúc table/view: cột, index, khoá ngoại, ràng buộc và DDL. Lỗi `NotFound` nếu không có.
pub async fn table_info(
    conn: &mut SqliteConnection,
    schema: &str,
    table: &str,
) -> Result<TableInfoResult, SchemaError> {
    let (kind, ddl) = find_table(conn, schema, table)
        .await?
        .ok_or(SchemaError::NotFound)?;

    // hidden = 1 là cột ẩn của virtual table; 2/3 là cột generated vẫn hiển thị.
    let column_rows: Vec<(i64, String, String, i64, Option<String>, i64)> = sqlx::query_as(
        "SELECT cid, name, type, \"notnull\", dflt_value, pk \
         FROM pragma_table_xinfo(?1, ?2) WHERE hidden <> 1 ORDER BY cid",
    )
    .bind(table)
    .bind(schema)
    .persistent(false)
    .fetch_all(&mut *conn)
    .await?;
    let columns: Vec<ColumnInfo> = column_rows
        .into_iter()
        .map(|(cid, name, ty, not_null, default_value, pk)| ColumnInfo {
            cid,
            name,
            ty,
            not_null: not_null != 0,
            default_value,
            pk,
        })
        .collect();

    // View không có index, FK, constraint.
    let (indexes, foreign_keys) = if kind == "table" {
        (
            read_indexes(conn, schema, table).await?,
            read_foreign_keys(conn, schema, table).await?,
        )
    } else {
        (Vec::new(), Vec::new())
    };

    let mut constraints = Vec::new();
    let mut pk: Vec<&ColumnInfo> = columns.iter().filter(|c| c.pk > 0).collect();
    pk.sort_by_key(|c| c.pk);
    if !pk.is_empty() {
        constraints.push(ConstraintInfo {
            kind: "PRIMARY KEY",
            name: None,
            columns: pk.iter().map(|c| c.name.clone()).collect(),
            expression: None,
        });
    }
    for idx in indexes.iter().filter(|i| i.origin == "u") {
        constraints.push(ConstraintInfo {
            kind: "UNIQUE",
            name: None,
            columns: idx.columns.clone(),
            expression: None,
        });
    }
    if kind == "table"
        && let Some(ddl) = &ddl
    {
        constraints.extend(check_constraints(ddl));
    }

    Ok(TableInfoResult {
        columns,
        indexes,
        constraints,
        foreign_keys,
        ddl,
    })
}

/// Danh sách index của table kèm các cột khoá của từng index.
async fn read_indexes(
    conn: &mut SqliteConnection,
    schema: &str,
    table: &str,
) -> Result<Vec<IndexInfo>, sqlx::Error> {
    let list: Vec<(String, i64, String, i64)> = sqlx::query_as(
        "SELECT name, \"unique\", origin, partial FROM pragma_index_list(?1, ?2) ORDER BY seq",
    )
    .bind(table)
    .bind(schema)
    .persistent(false)
    .fetch_all(&mut *conn)
    .await?;

    let mut out = Vec::with_capacity(list.len());
    for (name, unique, origin, partial) in list {
        // key = 1: chỉ cột khoá (bỏ cột phụ của covering index); name NULL là biểu thức.
        let cols: Vec<(Option<String>,)> = sqlx::query_as(
            "SELECT name FROM pragma_index_xinfo(?1, ?2) WHERE \"key\" = 1 ORDER BY seqno",
        )
        .bind(&name)
        .bind(schema)
        .persistent(false)
        .fetch_all(&mut *conn)
        .await?;
        out.push(IndexInfo {
            columns: cols
                .into_iter()
                .map(|(c,)| c.unwrap_or_else(|| "(expression)".to_owned()))
                .collect(),
            name,
            unique: unique != 0,
            origin,
            partial: partial != 0,
        });
    }
    Ok(out)
}

/// Danh sách khoá ngoại của table; nhiều cột cùng `id` gom thành một khoá.
async fn read_foreign_keys(
    conn: &mut SqliteConnection,
    schema: &str,
    table: &str,
) -> Result<Vec<ForeignKeyInfo>, sqlx::Error> {
    let rows: Vec<(i64, String, String, Option<String>, String, String)> = sqlx::query_as(
        "SELECT id, \"table\", \"from\", \"to\", on_update, on_delete \
         FROM pragma_foreign_key_list(?1, ?2) ORDER BY id, seq",
    )
    .bind(table)
    .bind(schema)
    .persistent(false)
    .fetch_all(&mut *conn)
    .await?;

    // Mỗi FK nhiều cột là nhiều dòng liên tiếp cùng `id`.
    let mut out: Vec<ForeignKeyInfo> = Vec::new();
    for (id, ref_table, from, to, on_update, on_delete) in rows {
        match out.last_mut() {
            Some(fk) if fk.id == id => {
                fk.columns.push(from);
                fk.ref_columns.extend(to);
            }
            _ => out.push(ForeignKeyInfo {
                id,
                columns: vec![from],
                ref_table,
                ref_columns: to.into_iter().collect(),
                on_update,
                on_delete,
            }),
        }
    }
    Ok(out)
}

/// CHECK lấy từ DDL bằng `sqlparser`; không parse được thì trả rỗng (PK/UNIQUE vẫn lấy từ PRAGMA).
/// `pub(crate)`: chỉ dùng được trong crate này.
pub(crate) fn check_constraints(ddl: &str) -> Vec<ConstraintInfo> {
    // Parser ngoài: chặn panic để không làm chết actor của connection. `AssertUnwindSafe` báo compiler
    // rằng closure này an toàn khi panic (ta bỏ kết quả nếu panic).
    let parsed = catch_unwind(AssertUnwindSafe(|| {
        Parser::parse_sql(&SQLiteDialect {}, ddl)
    }));
    // Lớp ngoài: có panic hay không; lớp trong: parse thành công hay không.
    let Ok(Ok(statements)) = parsed else {
        return Vec::new();
    };
    let Some(Statement::CreateTable(create)) = statements.into_iter().next() else {
        return Vec::new();
    };

    let mut out = Vec::new();
    for column in &create.columns {
        for opt in &column.options {
            if let ColumnOption::Check(check) = &opt.option {
                out.push(ConstraintInfo {
                    kind: "CHECK",
                    name: opt
                        .name
                        .as_ref()
                        .or(check.name.as_ref())
                        .map(|n| n.value.clone()),
                    columns: vec![column.name.value.clone()],
                    expression: Some(check.expr.to_string()),
                });
            }
        }
    }
    for constraint in &create.constraints {
        if let TableConstraint::Check(check) = constraint {
            out.push(ConstraintInfo {
                kind: "CHECK",
                name: check.name.as_ref().map(|n| n.value.clone()),
                columns: Vec::new(),
                expression: Some(check.expr.to_string()),
            });
        }
    }
    out
}

/// Số dòng lấy từ `sqlite_stat1` (chỉ có sau `ANALYZE`); SQLite không cho dung lượng theo bảng.
pub async fn table_stats(
    conn: &mut SqliteConnection,
    schema: Option<&str>,
) -> Result<TableStatsResult, SchemaError> {
    let mut tables = Vec::new();
    if schema.is_some_and(|s| s != "main") {
        return Ok(TableStatsResult { tables });
    }
    let sql = format!(
        "SELECT m.name FROM sqlite_master m WHERE m.type = 'table' AND {USER_OBJECT} ORDER BY m.name"
    );
    let names: Vec<String> = sqlx::query_scalar(AssertSqlSafe(sql))
        .fetch_all(&mut *conn)
        .await?;
    let analyzed: Option<i64> =
        sqlx::query_scalar("SELECT 1 FROM sqlite_master WHERE name = 'sqlite_stat1'")
            .fetch_optional(&mut *conn)
            .await?;
    let mut counts: HashMap<String, i64> = HashMap::new();
    if analyzed.is_some() {
        // Số đầu của `stat` là số dòng của index; lấy lớn nhất vì partial index ít dòng hơn bảng.
        counts = sqlx::query_as::<_, (String, i64)>(
            "SELECT tbl, MAX(CAST(stat AS INTEGER)) FROM sqlite_stat1 GROUP BY tbl",
        )
        .fetch_all(conn)
        .await?
        .into_iter()
        .collect();
    }
    tables.extend(names.into_iter().map(|name| TableStat {
        schema: "main".to_owned(),
        rows: counts.get(&name).and_then(|&n| u64::try_from(n).ok()),
        name,
        bytes: None,
        comment: None,
    }));
    Ok(TableStatsResult { tables })
}

/// `COUNT(*)` của một table/view; không có thì `NotFound`.
pub async fn count_rows(
    conn: &mut SqliteConnection,
    schema: &str,
    table: &str,
) -> Result<CountRowsResult, SchemaError> {
    if !table_exists(conn, schema, table).await? {
        return Err(SchemaError::NotFound);
    }
    let sql = format!(
        "SELECT COUNT(*) FROM {}.{}",
        quote_ident(schema),
        quote_ident(table)
    );
    let count: i64 = sqlx::query_scalar(AssertSqlSafe(sql))
        .fetch_one(conn)
        .await?;
    Ok(CountRowsResult {
        count: u64::try_from(count).unwrap_or_default(),
    })
}

#[cfg(test)]
#[path = "../../../tests/unit/drivers/sqlite/schema.rs"]
mod tests;
