//! Đọc catalog của SQL Server: danh sách database, cây đối tượng, cấu trúc và DDL của table/view.
//!
//! Vị trí trong luồng: `actor::run` nhận `Cmd::ListDatabases`/`SchemaTree`/`TableInfo`/`TableRows`,
//! gọi các hàm ở đây trên `Conn` của connection rồi trả kết quả qua kênh `oneshot` của `Job`.
//! Mọi truy vấn chạy qua `drive` nên huỷ được (huỷ = bỏ connection như `execute`, xem `actor`).
//! Tên schema/table đi vào truy vấn bằng tham số `@P1`, `@P2` (không ghép chuỗi); chỉ
//! `quote_ident` dùng để dựng câu `SELECT *`. Cột số được `CAST ... AS int` trong SQL để đọc một
//! kiểu duy nhất `i32` (SQL Server trả `tinyint`, `smallint`, `bit` bằng các kiểu Rust khác nhau).
//!
//! Khái niệm Rust: `row.try_get::<T, _>(i)` đọc ô `i` thành `T`; sai kiểu thì trả `Err` (khác
//! `row.get` sẽ panic), `Ok(None)` khi ô NULL. `&str` mượn thẳng từ `Row` nên không cấp phát.

use super::Conn;
use super::actor::drive;
use crate::context::CancelSignal;
use crate::drivers::cancel_wait::CancelWait;
use crate::protocol::{
    ColumnInfo, ConstraintInfo, CountRowsResult, DbError, DbResult, ForeignKeyInfo, IndexInfo,
    ListDatabasesResult, MetaColumn, MetaForeignKey, MetaSchema, MetaTable, NamedOn,
    SchemaMetadataResult, SchemaNode, SchemaTreeResult, TABLE_NOT_FOUND, TableInfoResult,
    TableStat, TableStatsResult,
};
use std::collections::{BTreeMap, HashMap};
use std::sync::atomic::AtomicBool;
use tiberius::FromSql;
use tiberius::{Row, ToSql};

/// Bọc tên định danh trong `[` `]`, nhân đôi `]` bên trong để không chèn được SQL.
pub(super) fn quote_ident(name: &str) -> String {
    format!("[{}]", name.replace(']', "]]"))
}

/// Chạy một truy vấn có tham số và trả mọi dòng của result set đầu.
async fn rows(
    client: &mut Conn,
    cancel: &CancelSignal,
    stale: &AtomicBool,
    sql: &str,
    params: &[&dyn ToSql],
) -> DbResult<Vec<Row>> {
    let stream = drive(client.query(sql, params), &CancelWait::app(cancel), stale).await?;
    drive(stream.into_first_result(), &CancelWait::app(cancel), stale).await
}

/// Ô `i` của dòng thành `T`; lỗi kiểu thành `internal`, ô NULL là `None`.
fn get<'a, T: FromSql<'a>>(row: &'a Row, i: usize) -> DbResult<Option<T>> {
    row.try_get(i).map_err(|e| DbError::internal(e.to_string()))
}

/// Ô chuỗi `i` (NULL thành chuỗi rỗng).
fn text(row: &Row, i: usize) -> DbResult<String> {
    Ok(get::<&str>(row, i)?.unwrap_or_default().to_owned())
}

/// Ô số nguyên `i` (đã `CAST ... AS int` trong SQL; NULL thành 0).
fn int(row: &Row, i: usize) -> DbResult<i32> {
    Ok(get::<i32>(row, i)?.unwrap_or_default())
}

/// Database người dùng có quyền vào, sắp theo tên.
pub async fn list_databases(
    client: &mut Conn,
    cancel: &CancelSignal,
    stale: &AtomicBool,
) -> DbResult<ListDatabasesResult> {
    let sql = "SELECT name FROM sys.databases WHERE HAS_DBACCESS(name) = 1 ORDER BY name";
    let databases = rows(client, cancel, stale, sql, &[])
        .await?
        .iter()
        .map(|r| text(r, 0))
        .collect::<DbResult<_>>()?;
    Ok(ListDatabasesResult { databases })
}

/// Điều kiện đối tượng người dùng: bảng/view không phải của hệ thống (alias `o` là `sys.objects`).
const USER_OBJECT: &str = "o.type IN ('U', 'V') AND o.is_ms_shipped = 0";

/// Cây đối tượng của database hiện tại: 3 truy vấn gom (không truy vấn theo từng bảng). Mỗi
/// schema có bảng/view là một node, cộng `dbo` luôn có.
pub async fn schema_tree(
    client: &mut Conn,
    cancel: &CancelSignal,
    stale: &AtomicBool,
) -> DbResult<SchemaTreeResult> {
    let node = |name: &str| SchemaNode {
        name: name.to_owned(),
        tables: Vec::new(),
        views: Vec::new(),
        indexes: Vec::new(),
        triggers: Vec::new(),
    };
    // `BTreeMap` giữ node theo thứ tự tên schema.
    let mut schemas: BTreeMap<String, SchemaNode> = BTreeMap::new();
    schemas.insert("dbo".to_owned(), node("dbo"));

    let rel_sql = format!(
        "SELECT s.name, o.name, o.type FROM sys.objects o \
         JOIN sys.schemas s ON s.schema_id = o.schema_id \
         WHERE {USER_OBJECT} AND s.name NOT IN ('sys', 'INFORMATION_SCHEMA') ORDER BY s.name, o.name"
    );
    for r in &rows(client, cancel, stale, &rel_sql, &[]).await? {
        let schema = text(r, 0)?;
        let name = text(r, 1)?;
        let n = schemas
            .entry(schema.clone())
            .or_insert_with(|| node(&schema));
        // `type` là `char(2)`: `U ` (table) hoặc `V ` (view).
        if text(r, 2)?.trim_end() == "V" {
            n.views.push(name);
        } else {
            n.tables.push(name);
        }
    }

    let index_sql = format!(
        "SELECT s.name, i.name, o.name FROM sys.indexes i \
         JOIN sys.objects o ON o.object_id = i.object_id \
         JOIN sys.schemas s ON s.schema_id = o.schema_id \
         WHERE i.name IS NOT NULL AND i.is_hypothetical = 0 AND {USER_OBJECT} ORDER BY s.name, i.name"
    );
    let trigger_sql = "SELECT s.name, t.name, o.name FROM sys.triggers t \
         JOIN sys.objects o ON o.object_id = t.parent_id \
         JOIN sys.schemas s ON s.schema_id = o.schema_id \
         WHERE t.parent_class = 1 AND t.is_ms_shipped = 0 ORDER BY s.name, t.name";
    for (sql, is_index) in [(index_sql.as_str(), true), (trigger_sql, false)] {
        for r in &rows(client, cancel, stale, sql, &[]).await? {
            let Some(n) = schemas.get_mut(&text(r, 0)?) else {
                continue;
            };
            let item = NamedOn {
                name: text(r, 1)?,
                table: text(r, 2)?,
            };
            if is_index {
                n.indexes.push(item);
            } else {
                n.triggers.push(item);
            }
        }
    }
    Ok(SchemaTreeResult {
        schemas: schemas.into_values().collect(),
    })
}

/// Table/view tìm thấy: `object_id` và có phải view không.
pub(super) struct Object {
    id: i32,
    is_view: bool,
}

/// Tìm table/view theo schema và tên; `None` nếu không có.
pub(super) async fn find_object(
    client: &mut Conn,
    cancel: &CancelSignal,
    stale: &AtomicBool,
    schema: &str,
    table: &str,
) -> DbResult<Option<Object>> {
    let sql = "SELECT CAST(o.object_id AS int), o.type FROM sys.objects o \
               JOIN sys.schemas s ON s.schema_id = o.schema_id \
               WHERE s.name = @P1 AND o.name = @P2 AND o.type IN ('U', 'V')";
    let found = rows(client, cancel, stale, sql, &[&schema, &table]).await?;
    found
        .first()
        .map(|r| {
            Ok(Object {
                id: int(r, 0)?,
                is_view: text(r, 1)?.trim_end() == "V",
            })
        })
        .transpose()
}

/// Biểu thức SQL cho kiểu cột (alias `c` là `sys.columns`, `t` là `sys.types`): tên kiểu kèm độ
/// dài/độ chính xác, ví dụ `nvarchar(50)`, `decimal(10,2)`, `varbinary(max)`. `max_length` của
/// `nchar`/`nvarchar` tính bằng byte nên chia 2. Là macro (không phải `const`) vì `concat!` của
/// `COLUMNS_SQL` chỉ nhận literal; dùng chung để truy vấn `schema_metadata` không lệch nhau.
macro_rules! column_type_sql {
    () => {
        "CASE WHEN t.name IN ('nvarchar', 'nchar') THEN t.name + '(' + \
              IIF(c.max_length = -1, 'max', CAST(c.max_length / 2 AS varchar(10))) + ')' \
          WHEN t.name IN ('varchar', 'char', 'varbinary', 'binary') THEN t.name + '(' + \
              IIF(c.max_length = -1, 'max', CAST(c.max_length AS varchar(10))) + ')' \
          WHEN t.name IN ('decimal', 'numeric') THEN t.name + '(' + \
              CAST(c.precision AS varchar(10)) + ',' + CAST(c.scale AS varchar(10)) + ')' \
          WHEN t.name IN ('datetime2', 'datetimeoffset', 'time') THEN t.name + '(' + \
              CAST(c.scale AS varchar(10)) + ')' \
          ELSE t.name END"
    };
}

/// Truy vấn cột của một object (`@P1` = `object_id`) kèm kiểu, NULL, default, vị trí PK.
const COLUMNS_SQL: &str = concat!(
    "SELECT CAST(c.column_id AS int), c.name, ",
    column_type_sql!(),
    ", CAST(c.is_nullable AS int), dc.definition, CAST(ISNULL(ic.key_ordinal, 0) AS int) \
     FROM sys.columns c JOIN sys.types t ON t.user_type_id = c.user_type_id \
     LEFT JOIN sys.default_constraints dc \
          ON dc.parent_object_id = c.object_id AND dc.parent_column_id = c.column_id \
     LEFT JOIN sys.indexes pk ON pk.object_id = c.object_id AND pk.is_primary_key = 1 \
     LEFT JOIN sys.index_columns ic ON ic.object_id = pk.object_id AND ic.index_id = pk.index_id \
          AND ic.column_id = c.column_id AND ic.key_ordinal > 0 \
     WHERE c.object_id = @P1 ORDER BY c.column_id"
);

/// Điều kiện schema người dùng (alias `s` là `sys.schemas`): bỏ `sys`, `INFORMATION_SCHEMA`,
/// `guest` và schema của role cố định (`schema_id >= 16384`).
const USER_SCHEMA: &str = "s.name NOT IN ('sys', 'INFORMATION_SCHEMA', 'guest') \
     AND s.schema_id < 16384";

/// Metadata của database hiện tại (hoặc một schema): 2 truy vấn catalog cho mọi bảng/view, không
/// theo từng bảng. Kết quả sắp theo schema, bảng, cột (`column_id`) và khoá ngoại.
pub async fn schema_metadata(
    client: &mut Conn,
    cancel: &CancelSignal,
    stale: &AtomicBool,
    schema: Option<&str>,
) -> DbResult<SchemaMetadataResult> {
    // `@P1 IS NULL` = lấy mọi schema.
    let col_sql = format!(
        "SELECT s.name, o.name, o.type, c.name, {}, CAST(c.is_nullable AS int), \
         CAST(ISNULL(ic.key_ordinal, 0) AS int) \
         FROM sys.objects o JOIN sys.schemas s ON s.schema_id = o.schema_id \
         JOIN sys.columns c ON c.object_id = o.object_id \
         JOIN sys.types t ON t.user_type_id = c.user_type_id \
         LEFT JOIN sys.indexes pk ON pk.object_id = c.object_id AND pk.is_primary_key = 1 \
         LEFT JOIN sys.index_columns ic ON ic.object_id = pk.object_id \
              AND ic.index_id = pk.index_id AND ic.column_id = c.column_id AND ic.key_ordinal > 0 \
         WHERE {USER_OBJECT} AND {USER_SCHEMA} AND (@P1 IS NULL OR s.name = @P1) \
         ORDER BY s.name, o.name, c.column_id",
        column_type_sql!()
    );
    let fk_sql = format!(
        "SELECT s.name, o.name, fk.name, rs.name, ro.name, c.name, rc.name \
         FROM sys.foreign_keys fk JOIN sys.objects o ON o.object_id = fk.parent_object_id \
         JOIN sys.schemas s ON s.schema_id = o.schema_id \
         JOIN sys.foreign_key_columns fkc ON fkc.constraint_object_id = fk.object_id \
         JOIN sys.columns c ON c.object_id = fkc.parent_object_id \
              AND c.column_id = fkc.parent_column_id \
         JOIN sys.objects ro ON ro.object_id = fk.referenced_object_id \
         JOIN sys.schemas rs ON rs.schema_id = ro.schema_id \
         JOIN sys.columns rc ON rc.object_id = fkc.referenced_object_id \
              AND rc.column_id = fkc.referenced_column_id \
         WHERE {USER_OBJECT} AND {USER_SCHEMA} AND (@P1 IS NULL OR s.name = @P1) \
         ORDER BY s.name, o.name, fk.name, fkc.constraint_column_id"
    );
    let params: &[&dyn ToSql] = &[&schema];

    let mut schemas: Vec<MetaSchema> = Vec::new();
    // (schema, bảng) -> (vị trí schema, vị trí bảng), để gắn khoá ngoại vào đúng bảng.
    let mut pos: HashMap<(String, String), (usize, usize)> = HashMap::new();
    for r in &rows(client, cancel, stale, &col_sql, params).await? {
        let (schema_name, table) = (text(r, 0)?, text(r, 1)?);
        if schemas.last().is_none_or(|s| s.name != schema_name) {
            schemas.push(MetaSchema {
                name: schema_name.clone(),
                tables: Vec::new(),
            });
        }
        let si = schemas.len() - 1;
        if schemas[si].tables.last().is_none_or(|t| t.name != table) {
            // `type` là `char(2)`: `U ` (table) hoặc `V ` (view).
            let view = text(r, 2)?.trim_end() == "V";
            pos.insert((schema_name, table.clone()), (si, schemas[si].tables.len()));
            schemas[si].tables.push(MetaTable {
                name: table,
                view,
                columns: Vec::new(),
                foreign_keys: Vec::new(),
            });
        }
        if let Some(t) = schemas[si].tables.last_mut() {
            t.columns.push(MetaColumn {
                name: text(r, 3)?,
                ty: text(r, 4)?,
                not_null: int(r, 5)? == 0,
                pk: i64::from(int(r, 6)?),
            });
        }
    }

    for r in &rows(client, cancel, stale, &fk_sql, params).await? {
        let Some(&(si, ti)) = pos.get(&(text(r, 0)?, text(r, 1)?)) else {
            continue;
        };
        let (name, column, ref_column) = (text(r, 2)?, text(r, 5)?, text(r, 6)?);
        let fks = &mut schemas[si].tables[ti].foreign_keys;
        // Mỗi FK nhiều cột là nhiều dòng liền nhau cùng tên (đã `ORDER BY` tên rồi thứ tự cột).
        match fks.last_mut() {
            Some(fk) if fk.name == name => {
                fk.columns.push(column);
                fk.ref_columns.push(ref_column);
            }
            _ => fks.push(MetaForeignKey {
                name,
                columns: vec![column],
                ref_schema: text(r, 3)?,
                ref_table: text(r, 4)?,
                ref_columns: vec![ref_column],
            }),
        }
    }
    Ok(SchemaMetadataResult {
        schemas,
        commands: None,
    })
}

/// Cột, index, ràng buộc, khoá ngoại và DDL (chỉ view) của một table/view.
pub async fn table_info(
    client: &mut Conn,
    cancel: &CancelSignal,
    stale: &AtomicBool,
    schema: &str,
    table: &str,
) -> DbResult<TableInfoResult> {
    let Some(obj) = find_object(client, cancel, stale, schema, table).await? else {
        return Err(DbError::new(TABLE_NOT_FOUND, "table does not exist"));
    };
    let id = obj.id;
    let p: &[&dyn ToSql] = &[&id];

    let mut columns = Vec::new();
    for r in &rows(client, cancel, stale, COLUMNS_SQL, p).await? {
        columns.push(ColumnInfo {
            cid: i64::from(int(r, 0)?) - 1,
            name: text(r, 1)?,
            ty: text(r, 2)?,
            not_null: int(r, 3)? == 0,
            default_value: get::<&str>(r, 4)?.map(str::to_owned),
            pk: i64::from(int(r, 5)?),
        });
    }

    // Cột khoá (không gồm cột INCLUDE) theo thứ tự trong index; các dòng của một index đứng liền
    // nhau nhờ `ORDER BY`.
    let idx_sql = "SELECT i.name, CAST(i.is_unique AS int), CAST(i.is_primary_key AS int), \
         CAST(i.has_filter AS int), c.name FROM sys.indexes i \
         JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id \
         JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id \
         WHERE i.object_id = @P1 AND i.name IS NOT NULL AND i.is_hypothetical = 0 \
           AND ic.is_included_column = 0 \
         ORDER BY i.name, ic.key_ordinal, ic.index_column_id";
    let mut indexes: Vec<IndexInfo> = Vec::new();
    for r in &rows(client, cancel, stale, idx_sql, p).await? {
        let name = text(r, 0)?;
        if indexes.last().is_none_or(|i| i.name != name) {
            let origin = if int(r, 2)? != 0 {
                "pk"
            } else if int(r, 1)? != 0 {
                "u"
            } else {
                "c"
            };
            indexes.push(IndexInfo {
                unique: int(r, 1)? != 0,
                origin: origin.to_owned(),
                partial: int(r, 3)? != 0,
                columns: Vec::new(),
                name,
            });
        }
        if let Some(last) = indexes.last_mut() {
            last.columns.push(text(r, 4)?);
        }
    }

    // PRIMARY KEY/UNIQUE lấy cột từ index của ràng buộc (`unique_index_id`).
    let key_sql = "SELECT kc.name, kc.type, c.name FROM sys.key_constraints kc \
         JOIN sys.index_columns ic ON ic.object_id = kc.parent_object_id \
              AND ic.index_id = kc.unique_index_id \
         JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id \
         WHERE kc.parent_object_id = @P1 AND ic.is_included_column = 0 \
         ORDER BY kc.name, ic.key_ordinal";
    let mut constraints: Vec<ConstraintInfo> = Vec::new();
    for r in &rows(client, cancel, stale, key_sql, p).await? {
        let name = text(r, 0)?;
        if constraints
            .last()
            .is_none_or(|c| c.name.as_deref() != Some(&name))
        {
            let kind = if text(r, 1)?.trim_end() == "PK" {
                "PRIMARY KEY"
            } else {
                "UNIQUE"
            };
            constraints.push(ConstraintInfo {
                kind,
                name: Some(name),
                columns: Vec::new(),
                expression: None,
            });
        }
        if let Some(last) = constraints.last_mut() {
            last.columns.push(text(r, 2)?);
        }
    }
    let check_sql = "SELECT name, definition FROM sys.check_constraints \
                     WHERE parent_object_id = @P1 ORDER BY name";
    for r in &rows(client, cancel, stale, check_sql, p).await? {
        constraints.push(ConstraintInfo {
            kind: "CHECK",
            name: Some(text(r, 0)?),
            columns: Vec::new(),
            expression: get::<&str>(r, 1)?.map(str::to_owned),
        });
    }

    // Mỗi dòng là một cặp cột của khoá ngoại; khoá nhiều cột đứng liền nhau theo
    // `constraint_column_id`.
    let fk_sql = "SELECT fk.name, pc.name, rs.name, rt.name, rc.name, \
         fk.update_referential_action_desc, fk.delete_referential_action_desc \
         FROM sys.foreign_keys fk \
         JOIN sys.foreign_key_columns fkc ON fkc.constraint_object_id = fk.object_id \
         JOIN sys.columns pc ON pc.object_id = fkc.parent_object_id \
              AND pc.column_id = fkc.parent_column_id \
         JOIN sys.tables rt ON rt.object_id = fkc.referenced_object_id \
         JOIN sys.schemas rs ON rs.schema_id = rt.schema_id \
         JOIN sys.columns rc ON rc.object_id = fkc.referenced_object_id \
              AND rc.column_id = fkc.referenced_column_id \
         WHERE fk.parent_object_id = @P1 ORDER BY fk.name, fkc.constraint_column_id";
    let mut foreign_keys: Vec<ForeignKeyInfo> = Vec::new();
    let mut last_name = String::new();
    for r in &rows(client, cancel, stale, fk_sql, p).await? {
        let name = text(r, 0)?;
        if foreign_keys.is_empty() || name != last_name {
            // Chỉ ghi tiền tố schema khi tham chiếu sang schema khác (như PostgreSQL).
            let ref_schema = text(r, 2)?;
            let ref_table = text(r, 3)?;
            foreign_keys.push(ForeignKeyInfo {
                id: i64::try_from(foreign_keys.len()).unwrap_or(i64::MAX),
                columns: Vec::new(),
                ref_table: if ref_schema == schema {
                    ref_table
                } else {
                    format!("{ref_schema}.{ref_table}")
                },
                ref_columns: Vec::new(),
                // `NO_ACTION`, `SET_NULL`... thành chữ SQL có khoảng trắng.
                on_update: text(r, 5)?.replace('_', " "),
                on_delete: text(r, 6)?.replace('_', " "),
            });
            last_name = name;
        }
        if let Some(fk) = foreign_keys.last_mut() {
            fk.columns.push(text(r, 1)?);
            fk.ref_columns.push(text(r, 4)?);
        }
    }

    // SQL Server không có lệnh trả DDL của bảng; view lấy câu `CREATE VIEW` đã lưu.
    let ddl = if obj.is_view {
        let r = rows(client, cancel, stale, "SELECT OBJECT_DEFINITION(@P1)", p).await?;
        match r.first() {
            Some(row) => get::<&str>(row, 0)?.map(str::to_owned),
            None => None,
        }
    } else {
        None
    };

    Ok(TableInfoResult {
        columns,
        indexes,
        constraints,
        foreign_keys,
        ddl,
    })
}

/// Một câu cho mọi bảng người dùng. `rows` chỉ cộng heap/clustered index để không nhân theo số
/// index; `bytes` cộng mọi allocation unit (dữ liệu, index, LOB).
pub async fn table_stats(
    client: &mut Conn,
    cancel: &CancelSignal,
    stale: &AtomicBool,
    schema: Option<&str>,
) -> DbResult<TableStatsResult> {
    let sql = format!(
        "SELECT s.name, o.name, \
         (SELECT SUM(p.rows) FROM sys.partitions p \
          WHERE p.object_id = o.object_id AND p.index_id IN (0, 1)), \
         (SELECT SUM(a.total_pages) * 8192 FROM sys.partitions p \
          JOIN sys.allocation_units a ON (a.type IN (1, 3) AND a.container_id = p.hobt_id) \
            OR (a.type = 2 AND a.container_id = p.partition_id) \
          WHERE p.object_id = o.object_id), \
         CAST(e.value AS nvarchar(4000)) \
         FROM sys.objects o JOIN sys.schemas s ON s.schema_id = o.schema_id \
         LEFT JOIN sys.extended_properties e ON e.class = 1 AND e.major_id = o.object_id \
           AND e.minor_id = 0 AND e.name = 'MS_Description' \
         WHERE o.type = 'U' AND o.is_ms_shipped = 0 AND {USER_SCHEMA} \
           AND (@P1 IS NULL OR s.name = @P1) \
         ORDER BY s.name, o.name"
    );
    let number = |v: Option<i64>| v.and_then(|n| u64::try_from(n).ok());
    let tables = rows(client, cancel, stale, &sql, &[&schema])
        .await?
        .iter()
        .map(|r| {
            Ok(TableStat {
                schema: text(r, 0)?,
                name: text(r, 1)?,
                rows: number(get(r, 2)?),
                bytes: number(get(r, 3)?),
                comment: get::<&str>(r, 4)?.map(str::to_owned),
            })
        })
        .collect::<DbResult<_>>()?;
    Ok(TableStatsResult { tables })
}

/// `COUNT_BIG(*)` của một table/view đã kiểm tồn tại.
pub async fn count_rows(
    client: &mut Conn,
    cancel: &CancelSignal,
    stale: &AtomicBool,
    schema: &str,
    table: &str,
) -> DbResult<CountRowsResult> {
    if find_object(client, cancel, stale, schema, table)
        .await?
        .is_none()
    {
        return Err(DbError::new(TABLE_NOT_FOUND, "table does not exist"));
    }
    let sql = format!(
        "SELECT COUNT_BIG(*) FROM {}.{}",
        quote_ident(schema),
        quote_ident(table)
    );
    let found = rows(client, cancel, stale, &sql, &[]).await?;
    let count: Option<i64> = match found.first() {
        Some(r) => get(r, 0)?,
        None => None,
    };
    count
        .and_then(|n| u64::try_from(n).ok())
        .map(|count| CountRowsResult { count })
        .ok_or_else(|| DbError::internal("count returned no row"))
}

#[cfg(test)]
#[path = "../../../tests/unit/drivers/sqlserver/schema.rs"]
mod tests;
