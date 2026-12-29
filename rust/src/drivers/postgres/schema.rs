//! Đọc catalog của PostgreSQL: danh sách database, cây đối tượng, cấu trúc và DDL của table.
//!
//! Vị trí trong luồng: `actor::run` nhận `Cmd::ListDatabases`/`SchemaTree`/`TableInfo`, gọi các
//! hàm ở đây trên `Client` của connection rồi trả kết quả qua kênh `oneshot` của `Job`.
//! Mọi truy vấn đi qua `or_cancel_retry` nên huỷ được (và thử lại 1 lần nếu dính yêu cầu huỷ
//! muộn của request trước); tên schema/table truyền bằng tham số `$1`, `$2` (không ghép chuỗi),
//! chỉ `quote_ident` dùng để dựng DDL và câu `SELECT *`.
//!
//! Khái niệm Rust: `row.try_get::<_, T>(i)` đọc cột `i` thành kiểu `T` (generic); `T` phải khớp
//! kiểu cột của PostgreSQL nên cột `name`/`"char"` được ép `::text` trong SQL.

use super::actor::or_cancel_retry;
use crate::context::CancelSignal;
use crate::protocol::{
    ColumnInfo, ConstraintInfo, CountRowsResult, DbError, DbResult, ForeignKeyInfo, IndexInfo,
    ListDatabasesResult, MetaColumn, MetaForeignKey, MetaSchema, MetaTable, NamedOn,
    SchemaMetadataResult, SchemaNode, SchemaTreeResult, TABLE_NOT_FOUND, TableInfoResult,
    TableStat, TableStatsResult,
};
use std::collections::HashMap;
use tokio_postgres::types::FromSql;
use tokio_postgres::{Client, Row};

/// Điều kiện bỏ schema hệ thống (alias `n` là `pg_namespace`).
const SYSTEM_FILTER: &str = "n.nspname NOT IN ('pg_catalog','information_schema') \
     AND n.nspname NOT LIKE 'pg\\_toast%' AND n.nspname NOT LIKE 'pg\\_temp\\_%'";

/// Bọc tên định danh trong `"`, nhân đôi `"` bên trong để không chèn được SQL.
pub(super) fn quote_ident(name: &str) -> String {
    format!("\"{}\"", name.replace('"', "\"\""))
}

/// Đọc cột `i` của dòng, lỗi kiểu thành `internal`.
fn get<'a, T: FromSql<'a>>(row: &'a Row, i: usize) -> DbResult<T> {
    row.try_get(i).map_err(|e| DbError::internal(e.to_string()))
}

/// Database của server cho người dùng chọn: bỏ template và database không cho nối.
pub async fn list_databases(
    client: &Client,
    cancel: &CancelSignal,
) -> DbResult<ListDatabasesResult> {
    let sql = "SELECT datname::text FROM pg_database \
               WHERE datallowconn AND NOT datistemplate ORDER BY datname";
    let rows = or_cancel_retry(cancel, || client.query(sql, &[])).await?;
    let databases = rows
        .iter()
        .map(|r| get::<String>(r, 0))
        .collect::<DbResult<_>>()?;
    Ok(ListDatabasesResult { databases })
}

/// Cây đối tượng: 4 truy vấn gom theo schema (không truy vấn theo từng bảng).
pub async fn schema_tree(client: &Client, cancel: &CancelSignal) -> DbResult<SchemaTreeResult> {
    let schema_sql =
        format!("SELECT n.nspname::text FROM pg_namespace n WHERE {SYSTEM_FILTER} ORDER BY 1");
    let rel_sql = format!(
        "SELECT n.nspname::text, c.relname::text, c.relkind::text FROM pg_class c \
         JOIN pg_namespace n ON n.oid = c.relnamespace \
         WHERE c.relkind IN ('r','p','f','v','m') AND {SYSTEM_FILTER} ORDER BY 1, 2"
    );
    let index_sql = format!(
        "SELECT n.nspname::text, i.relname::text, t.relname::text FROM pg_index x \
         JOIN pg_class i ON i.oid = x.indexrelid JOIN pg_class t ON t.oid = x.indrelid \
         JOIN pg_namespace n ON n.oid = i.relnamespace WHERE {SYSTEM_FILTER} ORDER BY 1, 2"
    );
    let trigger_sql = format!(
        "SELECT n.nspname::text, tg.tgname::text, c.relname::text FROM pg_trigger tg \
         JOIN pg_class c ON c.oid = tg.tgrelid JOIN pg_namespace n ON n.oid = c.relnamespace \
         WHERE NOT tg.tgisinternal AND {SYSTEM_FILTER} ORDER BY 1, 2"
    );

    let mut schemas: Vec<SchemaNode> = Vec::new();
    // Tên schema -> vị trí trong `schemas`, để gom đối tượng vào đúng schema.
    let mut pos: HashMap<String, usize> = HashMap::new();
    for row in &or_cancel_retry(cancel, || client.query(&schema_sql, &[])).await? {
        let name: String = get(row, 0)?;
        pos.insert(name.clone(), schemas.len());
        schemas.push(SchemaNode {
            name,
            tables: Vec::new(),
            views: Vec::new(),
            indexes: Vec::new(),
            triggers: Vec::new(),
        });
    }
    for row in &or_cancel_retry(cancel, || client.query(&rel_sql, &[])).await? {
        let Some(&i) = pos.get(get::<&str>(row, 0)?) else {
            continue;
        };
        let name: String = get(row, 1)?;
        match get::<&str>(row, 2)? {
            "v" | "m" => schemas[i].views.push(name),
            _ => schemas[i].tables.push(name),
        }
    }
    for (sql, is_index) in [(&index_sql, true), (&trigger_sql, false)] {
        for row in &or_cancel_retry(cancel, || client.query(sql, &[])).await? {
            let Some(&i) = pos.get(get::<&str>(row, 0)?) else {
                continue;
            };
            let item = NamedOn {
                name: get(row, 1)?,
                table: get(row, 2)?,
            };
            if is_index {
                schemas[i].indexes.push(item);
            } else {
                schemas[i].triggers.push(item);
            }
        }
    }
    Ok(SchemaTreeResult { schemas })
}

/// Metadata của cả database (hoặc một schema): 2 truy vấn catalog cho mọi bảng, không theo
/// từng bảng. Kết quả đã sắp theo schema, bảng, cột (`attnum`) và khoá ngoại (`conname`).
pub async fn schema_metadata(
    client: &Client,
    cancel: &CancelSignal,
    schema: Option<&str>,
) -> DbResult<SchemaMetadataResult> {
    // `$1::text IS NULL` = lấy mọi schema.
    let col_sql = format!(
        "SELECT n.nspname::text, c.relname::text, c.relkind::text, a.attname::text, \
         format_type(a.atttypid, a.atttypmod), a.attnotnull, \
         COALESCE(array_position(pk.conkey, a.attnum), 0)::int8 \
         FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace \
         JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped \
         LEFT JOIN pg_constraint pk ON pk.conrelid = c.oid AND pk.contype = 'p' \
         WHERE c.relkind IN ('r','p','v','m','f') AND {SYSTEM_FILTER} \
         AND ($1::text IS NULL OR n.nspname = $1) \
         ORDER BY n.nspname, c.relname, a.attnum"
    );
    let fk_sql = format!(
        "SELECT n.nspname::text, r.relname::text, c.conname::text, rn.nspname::text, \
         rc.relname::text, \
         ARRAY(SELECT a.attname::text \
               FROM unnest(c.conkey) WITH ORDINALITY u(attnum, ord) \
               JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = u.attnum \
               ORDER BY u.ord), \
         ARRAY(SELECT a.attname::text \
               FROM unnest(c.confkey) WITH ORDINALITY u(attnum, ord) \
               JOIN pg_attribute a ON a.attrelid = c.confrelid AND a.attnum = u.attnum \
               ORDER BY u.ord) \
         FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid \
         JOIN pg_namespace n ON n.oid = r.relnamespace \
         JOIN pg_class rc ON rc.oid = c.confrelid \
         JOIN pg_namespace rn ON rn.oid = rc.relnamespace \
         WHERE c.contype = 'f' AND {SYSTEM_FILTER} AND ($1::text IS NULL OR n.nspname = $1) \
         ORDER BY n.nspname, r.relname, c.conname"
    );

    let mut schemas: Vec<MetaSchema> = Vec::new();
    // (schema, bảng) -> (vị trí schema, vị trí bảng), để gắn khoá ngoại vào đúng bảng.
    let mut pos: HashMap<(String, String), (usize, usize)> = HashMap::new();
    let rows = or_cancel_retry(cancel, || async {
        client.query(&col_sql, &[&schema]).await
    })
    .await?;
    for row in &rows {
        let (schema_name, table): (&str, &str) = (get(row, 0)?, get(row, 1)?);
        if schemas.last().is_none_or(|s| s.name != schema_name) {
            schemas.push(MetaSchema {
                name: schema_name.to_owned(),
                tables: Vec::new(),
            });
        }
        let si = schemas.len() - 1;
        if schemas[si].tables.last().is_none_or(|t| t.name != table) {
            let view = matches!(get::<&str>(row, 2)?, "v" | "m");
            pos.insert(
                (schema_name.to_owned(), table.to_owned()),
                (si, schemas[si].tables.len()),
            );
            schemas[si].tables.push(MetaTable {
                name: table.to_owned(),
                view,
                columns: Vec::new(),
                foreign_keys: Vec::new(),
            });
        }
        if let Some(t) = schemas[si].tables.last_mut() {
            t.columns.push(MetaColumn {
                name: get(row, 3)?,
                ty: get(row, 4)?,
                not_null: get(row, 5)?,
                pk: get(row, 6)?,
            });
        }
    }
    drop(rows);

    let rows =
        or_cancel_retry(cancel, || async { client.query(&fk_sql, &[&schema]).await }).await?;
    for row in &rows {
        let key = (get::<String>(row, 0)?, get::<String>(row, 1)?);
        let Some(&(si, ti)) = pos.get(&key) else {
            continue;
        };
        schemas[si].tables[ti].foreign_keys.push(MetaForeignKey {
            name: get(row, 2)?,
            ref_schema: get(row, 3)?,
            ref_table: get(row, 4)?,
            columns: get(row, 5)?,
            ref_columns: get(row, 6)?,
        });
    }
    Ok(SchemaMetadataResult {
        schemas,
        commands: None,
    })
}

/// Relation tìm thấy trong catalog.
pub(super) struct Relation {
    oid: u32,
    /// `relkind`: `r`, `p`, `f`, `v` hoặc `m`.
    kind: String,
    /// `PARTITION BY ...` của bảng phân vùng.
    part_key: Option<String>,
    /// Câu SELECT của view/materialized view.
    view_def: Option<String>,
}

/// Tìm table/view theo schema và tên; `None` nếu không có.
pub(super) async fn find_relation(
    client: &Client,
    cancel: &CancelSignal,
    schema: &str,
    table: &str,
) -> DbResult<Option<Relation>> {
    let sql = "SELECT c.oid, c.relkind::text, \
               CASE WHEN c.relkind = 'p' THEN pg_get_partkeydef(c.oid) END, \
               CASE WHEN c.relkind IN ('v','m') THEN pg_get_viewdef(c.oid, true) END \
               FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace \
               WHERE n.nspname = $1 AND c.relname = $2 AND c.relkind IN ('r','p','f','v','m')";
    let rows = or_cancel_retry(cancel, || async {
        client.query(sql, &[&schema, &table]).await
    })
    .await?;
    rows.first()
        .map(|r| {
            Ok(Relation {
                oid: get(r, 0)?,
                kind: get(r, 1)?,
                part_key: get(r, 2)?,
                view_def: get(r, 3)?,
            })
        })
        .transpose()
}

/// Cột, index, ràng buộc, khoá ngoại và DDL của một table/view.
pub async fn table_info(
    client: &Client,
    cancel: &CancelSignal,
    schema: &str,
    table: &str,
) -> DbResult<TableInfoResult> {
    let Some(rel) = find_relation(client, cancel, schema, table).await? else {
        return Err(DbError::new(TABLE_NOT_FOUND, "table does not exist"));
    };
    let oid = &rel.oid;

    let col_sql = "SELECT (a.attnum - 1)::int8, a.attname::text, \
         format_type(a.atttypid, a.atttypmod), a.attnotnull, \
         pg_get_expr(d.adbin, d.adrelid), COALESCE(array_position(pk.conkey, a.attnum), 0)::int8 \
         FROM pg_attribute a \
         LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum \
         LEFT JOIN pg_constraint pk ON pk.conrelid = a.attrelid AND pk.contype = 'p' \
         WHERE a.attrelid = $1 AND a.attnum > 0 AND NOT a.attisdropped ORDER BY a.attnum";
    let mut columns = Vec::new();
    for r in &or_cancel_retry(cancel, || async { client.query(col_sql, &[oid]).await }).await? {
        columns.push(ColumnInfo {
            cid: get(r, 0)?,
            name: get(r, 1)?,
            ty: get(r, 2)?,
            not_null: get(r, 3)?,
            default_value: get(r, 4)?,
            pk: get(r, 5)?,
        });
    }

    let idx_sql = "SELECT i.relname::text, x.indisunique, \
         CASE WHEN x.indisprimary THEN 'pk' \
              WHEN EXISTS (SELECT 1 FROM pg_constraint k \
                           WHERE k.conindid = x.indexrelid AND k.contype = 'u') THEN 'u' \
              ELSE 'c' END, \
         x.indpred IS NOT NULL, \
         ARRAY(SELECT pg_get_indexdef(x.indexrelid, k, true) \
               FROM generate_series(1, x.indnkeyatts::int) k) \
         FROM pg_index x JOIN pg_class i ON i.oid = x.indexrelid \
         WHERE x.indrelid = $1 ORDER BY i.relname";
    let mut indexes = Vec::new();
    for r in &or_cancel_retry(cancel, || async { client.query(idx_sql, &[oid]).await }).await? {
        indexes.push(IndexInfo {
            name: get(r, 0)?,
            unique: get(r, 1)?,
            origin: get(r, 2)?,
            partial: get(r, 3)?,
            columns: get(r, 4)?,
        });
    }

    let con_sql = "SELECT c.contype::text, c.conname::text, \
         ARRAY(SELECT a.attname::text \
               FROM unnest(c.conkey) WITH ORDINALITY u(attnum, ord) \
               JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = u.attnum \
               ORDER BY u.ord), \
         CASE WHEN c.contype = 'c' THEN pg_get_expr(c.conbin, c.conrelid, true) END \
         FROM pg_constraint c WHERE c.conrelid = $1 AND c.contype IN ('p','u','c') \
         ORDER BY c.conname";
    let mut constraints = Vec::new();
    for r in &or_cancel_retry(cancel, || async { client.query(con_sql, &[oid]).await }).await? {
        let kind = match get::<&str>(r, 0)? {
            "p" => "PRIMARY KEY",
            "u" => "UNIQUE",
            _ => "CHECK",
        };
        constraints.push(ConstraintInfo {
            kind,
            name: Some(get(r, 1)?),
            columns: get(r, 2)?,
            expression: get(r, 3)?,
        });
    }

    let fk_sql = "SELECT ARRAY(SELECT a.attname::text \
               FROM unnest(c.conkey) WITH ORDINALITY u(attnum, ord) \
               JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = u.attnum \
               ORDER BY u.ord), \
         (CASE WHEN rc.relnamespace = r.relnamespace THEN rc.relname::text \
               ELSE rn.nspname::text || '.' || rc.relname::text END), \
         ARRAY(SELECT a.attname::text \
               FROM unnest(c.confkey) WITH ORDINALITY u(attnum, ord) \
               JOIN pg_attribute a ON a.attrelid = c.confrelid AND a.attnum = u.attnum \
               ORDER BY u.ord), \
         c.confupdtype::text, c.confdeltype::text \
         FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid \
         JOIN pg_class rc ON rc.oid = c.confrelid \
         JOIN pg_namespace rn ON rn.oid = rc.relnamespace \
         WHERE c.conrelid = $1 AND c.contype = 'f' ORDER BY c.conname";
    let mut foreign_keys = Vec::new();
    let fk_rows = or_cancel_retry(cancel, || async { client.query(fk_sql, &[oid]).await }).await?;
    for (n, r) in fk_rows.iter().enumerate() {
        foreign_keys.push(ForeignKeyInfo {
            id: i64::try_from(n).unwrap_or(i64::MAX),
            columns: get(r, 0)?,
            ref_table: get(r, 1)?,
            ref_columns: get(r, 2)?,
            on_update: fk_action(get(r, 3)?),
            on_delete: fk_action(get(r, 4)?),
        });
    }

    let ddl = build_ddl(client, cancel, schema, table, &rel, &columns).await?;
    Ok(TableInfoResult {
        columns,
        indexes,
        constraints,
        foreign_keys,
        ddl,
    })
}

/// Mã hành động của khoá ngoại (`confupdtype`/`confdeltype`) thành chữ SQL.
fn fk_action(code: &str) -> String {
    match code {
        "r" => "RESTRICT",
        "c" => "CASCADE",
        "n" => "SET NULL",
        "d" => "SET DEFAULT",
        _ => "NO ACTION",
    }
    .to_owned()
}

/// Chạy truy vấn một cột text theo `oid` của relation, trả danh sách chuỗi.
async fn texts(
    client: &Client,
    cancel: &CancelSignal,
    sql: &str,
    oid: &u32,
) -> DbResult<Vec<String>> {
    let rows = or_cancel_retry(cancel, || async { client.query(sql, &[oid]).await }).await?;
    rows.iter().map(|r| get(r, 0)).collect()
}

/// Dựng DDL: bảng thường/phân vùng kèm index và trigger, view, materialized view; foreign
/// table không có DDL (`None`).
async fn build_ddl(
    client: &Client,
    cancel: &CancelSignal,
    schema: &str,
    table: &str,
    rel: &Relation,
    columns: &[ColumnInfo],
) -> DbResult<Option<String>> {
    let full = format!("{}.{}", quote_ident(schema), quote_ident(table));
    match rel.kind.as_str() {
        "r" | "p" => {
            // Mỗi dòng là `"tên" <định nghĩa>`; khoá chính đứng trước, rồi theo tên.
            let constraints = texts(
                client,
                cancel,
                "SELECT quote_ident(conname) || ' ' || pg_get_constraintdef(oid, true) \
                 FROM pg_constraint WHERE conrelid = $1 AND contype IN ('p','u','c','f','x') \
                 ORDER BY contype <> 'p', conname",
                &rel.oid,
            )
            .await?;
            let mut ddl = String::with_capacity(256 + columns.len() * 48);
            ddl.push_str("CREATE TABLE ");
            ddl.push_str(&full);
            ddl.push_str(" (");
            let mut first = true;
            for c in columns {
                ddl.push_str(if first { "\n  " } else { ",\n  " });
                first = false;
                ddl.push_str(&quote_ident(&c.name));
                ddl.push(' ');
                ddl.push_str(&c.ty);
                if c.not_null {
                    ddl.push_str(" NOT NULL");
                }
                if let Some(d) = &c.default_value {
                    ddl.push_str(" DEFAULT ");
                    ddl.push_str(d);
                }
            }
            for c in &constraints {
                ddl.push_str(if first {
                    "\n  CONSTRAINT "
                } else {
                    ",\n  CONSTRAINT "
                });
                first = false;
                ddl.push_str(c);
            }
            ddl.push_str("\n)");
            if let Some(key) = &rel.part_key {
                ddl.push_str(" PARTITION BY ");
                ddl.push_str(key);
            }
            ddl.push(';');
            // Index không thuộc ràng buộc (ràng buộc đã nằm trong CREATE TABLE), rồi trigger.
            let extra = [
                "SELECT pg_get_indexdef(x.indexrelid) FROM pg_index x \
                 JOIN pg_class i ON i.oid = x.indexrelid WHERE x.indrelid = $1 \
                 AND NOT EXISTS (SELECT 1 FROM pg_constraint k \
                                 WHERE k.conindid = x.indexrelid AND k.contype IN ('p','u','x')) \
                 ORDER BY i.relname",
                "SELECT pg_get_triggerdef(oid, true) FROM pg_trigger \
                 WHERE tgrelid = $1 AND NOT tgisinternal ORDER BY tgname",
            ];
            for sql in extra {
                for stmt in texts(client, cancel, sql, &rel.oid).await? {
                    ddl.push('\n');
                    ddl.push_str(&stmt);
                    ddl.push(';');
                }
            }
            Ok(Some(ddl))
        }
        kind @ ("v" | "m") => {
            let head = if kind == "v" {
                "CREATE VIEW "
            } else {
                "CREATE MATERIALIZED VIEW "
            };
            let body = rel.view_def.as_deref().unwrap_or_default();
            let body = body.trim_end_matches(|c: char| c.is_whitespace() || c == ';');
            Ok(Some(format!("{head}{full} AS\n{body};")))
        }
        _ => Ok(None),
    }
}

/// Bảng thường, bảng phân mảnh và foreign table; một câu cho mọi bảng. `bytes` của bảng phân mảnh là
/// tổng cả cây (bản thân nó không chứa dữ liệu).
pub async fn table_stats(
    client: &Client,
    cancel: &CancelSignal,
    schema: Option<&str>,
) -> DbResult<TableStatsResult> {
    // PostgreSQL < 14 luôn ghi `reltuples` = 0 cho bảng phân mảnh, nên 0 ở 'p' là chưa biết.
    let sql = format!(
        "SELECT n.nspname, c.relname, \
         CASE WHEN c.reltuples > 0 OR (c.relkind <> 'p' AND c.reltuples = 0) THEN c.reltuples::int8 END, \
         CASE WHEN c.relkind = 'p' \
              THEN (SELECT sum(pg_total_relation_size(t.relid))::int8 FROM pg_partition_tree(c.oid) t) \
              ELSE pg_total_relation_size(c.oid) END, \
         obj_description(c.oid, 'pg_class') \
         FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace \
         WHERE c.relkind IN ('r','p','f') AND {SYSTEM_FILTER} \
           AND ($1::text IS NULL OR n.nspname = $1) \
         ORDER BY n.nspname, c.relname"
    );
    let rows = or_cancel_retry(cancel, || async { client.query(&sql, &[&schema]).await }).await?;
    let number = |v: Option<i64>| v.and_then(|n| u64::try_from(n).ok());
    let tables = rows
        .iter()
        .map(|r| {
            Ok(TableStat {
                schema: get(r, 0)?,
                name: get(r, 1)?,
                rows: number(get(r, 2)?),
                bytes: number(get(r, 3)?),
                comment: get(r, 4)?,
            })
        })
        .collect::<DbResult<_>>()?;
    Ok(TableStatsResult { tables })
}

/// `count(*)` của một table/view đã kiểm tồn tại.
pub async fn count_rows(
    client: &Client,
    cancel: &CancelSignal,
    schema: &str,
    table: &str,
) -> DbResult<CountRowsResult> {
    if find_relation(client, cancel, schema, table)
        .await?
        .is_none()
    {
        return Err(DbError::new(TABLE_NOT_FOUND, "table does not exist"));
    }
    let sql = format!(
        "SELECT count(*) FROM {}.{}",
        quote_ident(schema),
        quote_ident(table)
    );
    let rows = or_cancel_retry(cancel, || async { client.query(&sql, &[]).await }).await?;
    let count: i64 = match rows.first() {
        Some(r) => get(r, 0)?,
        None => return Err(DbError::internal("count returned no row")),
    };
    Ok(CountRowsResult {
        count: u64::try_from(count).unwrap_or_default(),
    })
}
