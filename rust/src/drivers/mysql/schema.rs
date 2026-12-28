//! Đọc catalog của MySQL/MariaDB: danh sách database, cây đối tượng, cấu trúc và DDL của table.
//!
//! Vị trí trong luồng: `actor::run` nhận `Cmd::ListDatabases`/`SchemaTree`/`TableInfo`/`TableRows`,
//! gọi các hàm ở đây trên `Conn` của connection rồi trả kết quả qua kênh `oneshot` của `Job`.
//! Mọi truy vấn chạy qua `drive` (không thả future giữa chừng, xem `actor`) và bật cờ `busy`
//! bằng `Shared::begin` để `s3b_cancel` gửi được `KILL QUERY`. Tên schema/table truyền bằng
//! tham số `?` (không ghép chuỗi); chỉ `quote_ident` dùng cho `SHOW CREATE` và `SELECT *`.
//!
//! Khái niệm Rust: kiểu trả về của `query`/`exec` là generic `Vec<T>`; `T` là tuple có số phần
//! tử bằng số cột và mỗi phần tử tự đổi từ ô (`Option<String>` cho cột có thể NULL). Ô của
//! `information_schema` luôn đọc được thành chuỗi/số nên không cần `CAST` trong SQL.

use super::Shared;
use super::actor::{broken, drive};
use crate::context::CancelSignal;
use crate::drivers::cancel_wait::CancelWait;
use crate::protocol::{
    ColumnInfo, ConstraintInfo, CountRowsResult, DbError, DbResult, ForeignKeyInfo, IndexInfo,
    ListDatabasesResult, MetaColumn, MetaForeignKey, MetaSchema, MetaTable, NamedOn, SQL_ERROR,
    SchemaMetadataResult, SchemaNode, SchemaTreeResult, TABLE_NOT_FOUND, TableInfoResult,
    TableStat, TableStatsResult,
};
use mysql_async::prelude::{FromRow, Queryable};
use mysql_async::{Conn, Params, Row};
use std::collections::HashMap;

/// Bọc tên định danh trong backtick, nhân đôi backtick bên trong để không chèn được SQL.
pub(super) fn quote_ident(name: &str) -> String {
    format!("`{}`", name.replace('`', "``"))
}

/// Chạy câu không tham số (giao thức text), trả mọi dòng.
async fn query<T: FromRow + Send + 'static>(
    conn: &mut Conn,
    shared: &Shared,
    cancel: &CancelSignal,
    sql: &str,
) -> DbResult<Vec<T>> {
    if shared.is_broken() {
        return Err(broken());
    }
    // `_op` giữ cờ `busy` bật tới hết hàm để huỷ được câu đang chạy.
    let _op = shared.begin(cancel)?;
    drive(conn.query(sql), &CancelWait::app(cancel), shared).await
}

/// Chạy câu có tham số `?` (thường là cặp (schema, table), hoặc chỉ `(schema,)`), trả mọi dòng.
async fn exec<T: FromRow + Send + 'static, P: Into<Params> + Send>(
    conn: &mut Conn,
    shared: &Shared,
    cancel: &CancelSignal,
    sql: &str,
    key: P,
) -> DbResult<Vec<T>> {
    exec_wait(conn, shared, &CancelWait::app(cancel), sql, key).await
}

/// `exec` với chính sách chờ huỷ do người gọi chọn.
async fn exec_wait<T: FromRow + Send + 'static, P: Into<Params> + Send>(
    conn: &mut Conn,
    shared: &Shared,
    wait: &CancelWait<'_>,
    sql: &str,
    key: P,
) -> DbResult<Vec<T>> {
    if shared.is_broken() {
        return Err(broken());
    }
    let _op = shared.begin(wait.signal())?;
    drive(conn.exec(sql, key), wait, shared).await
}

/// Database của server cho người dùng chọn, sắp theo tên.
pub async fn list_databases(
    conn: &mut Conn,
    shared: &Shared,
    cancel: &CancelSignal,
) -> DbResult<ListDatabasesResult> {
    let mut databases: Vec<String> = query(conn, shared, cancel, "SHOW DATABASES").await?;
    databases.sort_unstable();
    Ok(ListDatabasesResult { databases })
}

/// Cây đối tượng của database hiện tại: một `SchemaNode`, 3 truy vấn gom (không theo từng bảng).
pub async fn schema_tree(
    conn: &mut Conn,
    shared: &Shared,
    cancel: &CancelSignal,
) -> DbResult<SchemaTreeResult> {
    let current: Vec<Option<String>> = query(conn, shared, cancel, "SELECT DATABASE()").await?;
    let mut node = SchemaNode {
        name: current.into_iter().next().flatten().unwrap_or_default(),
        tables: Vec::new(),
        views: Vec::new(),
        indexes: Vec::new(),
        triggers: Vec::new(),
    };
    // Chưa chọn database nào: cây rỗng.
    if node.name.is_empty() {
        return Ok(SchemaTreeResult {
            schemas: vec![node],
        });
    }

    let rels: Vec<(String, String)> = query(
        conn,
        shared,
        cancel,
        "SELECT TABLE_NAME, TABLE_TYPE FROM information_schema.TABLES \
         WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME",
    )
    .await?;
    for (name, ty) in rels {
        match ty.as_str() {
            "VIEW" | "SYSTEM VIEW" => node.views.push(name),
            // `SYSTEM VERSIONED` là bảng có phiên bản theo thời gian của MariaDB.
            "BASE TABLE" | "SYSTEM VERSIONED" => node.tables.push(name),
            _ => {}
        }
    }
    let indexes: Vec<(String, String)> = query(
        conn,
        shared,
        cancel,
        "SELECT DISTINCT INDEX_NAME, TABLE_NAME FROM information_schema.STATISTICS \
         WHERE TABLE_SCHEMA = DATABASE() ORDER BY INDEX_NAME, TABLE_NAME",
    )
    .await?;
    node.indexes = indexes
        .into_iter()
        .map(|(name, table)| NamedOn { name, table })
        .collect();
    let triggers: Vec<(String, String)> = query(
        conn,
        shared,
        cancel,
        "SELECT TRIGGER_NAME, EVENT_OBJECT_TABLE FROM information_schema.TRIGGERS \
         WHERE TRIGGER_SCHEMA = DATABASE() ORDER BY TRIGGER_NAME",
    )
    .await?;
    node.triggers = triggers
        .into_iter()
        .map(|(name, table)| NamedOn { name, table })
        .collect();
    Ok(SchemaTreeResult {
        schemas: vec![node],
    })
}

/// Một dòng `KEY_COLUMN_USAGE` của `schema_metadata`: (bảng, tên ràng buộc, cột, vị trí trong khoá,
/// schema/bảng/cột được tham chiếu; ba phần sau chỉ có ở khoá ngoại).
type MetaKeyUsage = (
    String,
    String,
    String,
    i64,
    Option<String>,
    Option<String>,
    Option<String>,
);

/// Metadata của một database (`schema` None = database hiện tại): 3 truy vấn `information_schema`
/// cho mọi bảng (bảng, cột, khoá; không theo từng bảng). Một `MetaSchema` tên = database; không có
/// bảng thì rỗng.
pub async fn schema_metadata(
    conn: &mut Conn,
    shared: &Shared,
    cancel: &CancelSignal,
    schema: Option<&str>,
) -> DbResult<SchemaMetadataResult> {
    let name = match schema {
        Some(s) => s.to_owned(),
        None => {
            let current: Vec<Option<String>> =
                query(conn, shared, cancel, "SELECT DATABASE()").await?;
            current.into_iter().next().flatten().unwrap_or_default()
        }
    };
    let mut result = SchemaMetadataResult {
        schemas: Vec::new(),
        commands: None,
    };
    if name.is_empty() {
        return Ok(result);
    }

    // Ba truy vấn tách rời, mỗi câu chỉ đọc một view `information_schema` lọc theo `TABLE_SCHEMA`:
    // join các view này với nhau buộc server dựng lại metadata theo từng bảng (chậm hàng chục giây).
    // `ORDER BY BINARY`: collation của information_schema không phân biệt hoa thường, nên hai bảng
    // `a` và `A` sẽ xen kẽ cột; so sánh nhị phân giữ cột của mỗi bảng liền nhau.
    let rels: Vec<(String, String)> = exec(
        conn,
        shared,
        cancel,
        "SELECT TABLE_NAME, TABLE_TYPE FROM information_schema.TABLES \
         WHERE TABLE_SCHEMA = ? ORDER BY BINARY TABLE_NAME",
        (name.as_str(),),
    )
    .await?;
    let mut pos: HashMap<String, usize> = HashMap::with_capacity(rels.len());
    let mut tables: Vec<MetaTable> = Vec::with_capacity(rels.len());
    for (table, kind) in rels {
        pos.insert(table.clone(), tables.len());
        tables.push(MetaTable {
            name: table,
            view: matches!(kind.as_str(), "VIEW" | "SYSTEM VIEW"),
            columns: Vec::new(),
            foreign_keys: Vec::new(),
        });
    }

    let col_rows: Vec<(String, String, String, String)> = exec(
        conn,
        shared,
        cancel,
        "SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE \
         FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? \
         ORDER BY BINARY TABLE_NAME, ORDINAL_POSITION",
        (name.as_str(),),
    )
    .await?;
    for (table, column, ty, nullable) in col_rows {
        if let Some(&ti) = pos.get(&table) {
            tables[ti].columns.push(MetaColumn {
                name: column,
                ty,
                not_null: nullable == "NO",
                pk: 0,
            });
        }
    }

    // Khoá chính (`REFERENCED_*` NULL) và khoá ngoại cùng một câu; chỉ hai loại này, không đọc UNIQUE.
    let key_rows: Vec<MetaKeyUsage> = exec(
        conn,
        shared,
        cancel,
        "SELECT TABLE_NAME, CONSTRAINT_NAME, COLUMN_NAME, ORDINAL_POSITION, \
         REFERENCED_TABLE_SCHEMA, REFERENCED_TABLE_NAME, REFERENCED_COLUMN_NAME \
         FROM information_schema.KEY_COLUMN_USAGE \
         WHERE TABLE_SCHEMA = ? AND (CONSTRAINT_NAME = 'PRIMARY' OR REFERENCED_TABLE_NAME IS NOT NULL) \
         ORDER BY BINARY TABLE_NAME, BINARY CONSTRAINT_NAME, ORDINAL_POSITION",
        (name.as_str(),),
    )
    .await?;
    for (table, constraint, column, ordinal, ref_schema, ref_table, ref_column) in key_rows {
        let Some(&ti) = pos.get(&table) else {
            continue;
        };
        let (Some(ref_schema), Some(ref_table), Some(ref_column)) =
            (ref_schema, ref_table, ref_column)
        else {
            // Dòng khoá chính: vị trí trong khoá (1-based) của cột.
            if let Some(c) = tables[ti].columns.iter_mut().find(|c| c.name == column) {
                c.pk = ordinal;
            }
            continue;
        };
        // Mỗi FK nhiều cột là nhiều dòng liền nhau cùng (bảng, tên ràng buộc).
        let fks = &mut tables[ti].foreign_keys;
        match fks.last_mut() {
            Some(fk) if fk.name == constraint => {
                fk.columns.push(column);
                fk.ref_columns.push(ref_column);
            }
            _ => fks.push(MetaForeignKey {
                name: constraint,
                columns: vec![column],
                ref_schema,
                ref_table,
                ref_columns: vec![ref_column],
            }),
        }
    }

    if !tables.is_empty() {
        result.schemas.push(MetaSchema { name, tables });
    }
    Ok(result)
}

/// `TABLE_TYPE` của table/view (`BASE TABLE`, `VIEW`...); `None` nếu không tồn tại.
pub(super) async fn table_kind(
    conn: &mut Conn,
    shared: &Shared,
    wait: &CancelWait<'_>,
    schema: &str,
    table: &str,
) -> DbResult<Option<String>> {
    let rows: Vec<String> = exec_wait(
        conn,
        shared,
        wait,
        "SELECT TABLE_TYPE FROM information_schema.TABLES \
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?",
        (schema, table),
    )
    .await?;
    Ok(rows.into_iter().next())
}

/// Một dòng `KEY_COLUMN_USAGE`: (tên ràng buộc, cột, vị trí trong khoá, schema/table/cột được
/// tham chiếu; ba phần sau chỉ có ở khoá ngoại).
type KeyUsage = (
    String,
    String,
    i64,
    Option<String>,
    Option<String>,
    Option<String>,
);

/// Cột, index, ràng buộc, khoá ngoại và DDL của một table/view.
pub async fn table_info(
    conn: &mut Conn,
    shared: &Shared,
    cancel: &CancelSignal,
    schema: &str,
    table: &str,
) -> DbResult<TableInfoResult> {
    let Some(kind) = table_kind(conn, shared, &CancelWait::app(cancel), schema, table).await?
    else {
        return Err(DbError::new(TABLE_NOT_FOUND, "table does not exist"));
    };
    let key = (schema, table);

    // Khoá chính, khoá duy nhất và khoá ngoại cùng nằm trong một truy vấn, dùng cho cả 3 phần dưới.
    let usage: Vec<KeyUsage> = exec(
        conn,
        shared,
        cancel,
        "SELECT CONSTRAINT_NAME, COLUMN_NAME, ORDINAL_POSITION, REFERENCED_TABLE_SCHEMA, \
         REFERENCED_TABLE_NAME, REFERENCED_COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE \
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? ORDER BY CONSTRAINT_NAME, ORDINAL_POSITION",
        key,
    )
    .await?;

    // Cột -> vị trí trong khoá chính (1-based).
    let pk_pos: HashMap<&str, i64> = usage
        .iter()
        .filter(|u| u.0 == "PRIMARY")
        .map(|u| (u.1.as_str(), u.2))
        .collect();
    let col_rows: Vec<(i64, String, String, String, Option<String>)> = exec(
        conn,
        shared,
        cancel,
        "SELECT ORDINAL_POSITION, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT \
         FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? \
         ORDER BY ORDINAL_POSITION",
        key,
    )
    .await?;
    let columns: Vec<ColumnInfo> = col_rows
        .into_iter()
        .map(|(pos, name, ty, nullable, default_value)| ColumnInfo {
            cid: pos - 1,
            pk: pk_pos.get(name.as_str()).copied().unwrap_or(0),
            name,
            ty,
            not_null: nullable == "NO",
            default_value,
        })
        .collect();

    let idx_rows: Vec<(String, i64, Option<String>)> = exec(
        conn,
        shared,
        cancel,
        "SELECT INDEX_NAME, NON_UNIQUE, COLUMN_NAME FROM information_schema.STATISTICS \
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? ORDER BY INDEX_NAME, SEQ_IN_INDEX",
        key,
    )
    .await?;
    let mut indexes: Vec<IndexInfo> = Vec::new();
    for (name, non_unique, column) in idx_rows {
        // Dòng đã sắp theo tên index nên các cột của một index đứng liền nhau.
        if indexes.last().is_none_or(|i| i.name != name) {
            let origin = if name == "PRIMARY" {
                "pk"
            } else if non_unique == 0 {
                "u"
            } else {
                "c"
            };
            indexes.push(IndexInfo {
                unique: non_unique == 0,
                origin: origin.to_owned(),
                partial: false,
                columns: Vec::new(),
                name,
            });
        }
        // Phần tử index kiểu biểu thức (MySQL 8) không có tên cột: bỏ qua.
        if let (Some(last), Some(column)) = (indexes.last_mut(), column) {
            last.columns.push(column);
        }
    }

    // `CHECK_CONSTRAINTS` nối theo schema + tên ràng buộc; PRIMARY KEY/UNIQUE không có dòng ở đó.
    // MariaDB (major >= 10) chỉ giữ tên CHECK duy nhất trong từng bảng nên phải nối thêm TABLE_NAME;
    // MySQL 8 không có cột này (lỗi 1054) nhưng tên CHECK duy nhất trong cả schema.
    let check_table = if conn.server_version().0 >= 10 {
        " AND cc.TABLE_NAME = tc.TABLE_NAME"
    } else {
        ""
    };
    let sql = format!(
        "SELECT tc.CONSTRAINT_NAME, tc.CONSTRAINT_TYPE, cc.CHECK_CLAUSE \
         FROM information_schema.TABLE_CONSTRAINTS tc \
         LEFT JOIN information_schema.CHECK_CONSTRAINTS cc \
           ON cc.CONSTRAINT_SCHEMA = tc.CONSTRAINT_SCHEMA AND cc.CONSTRAINT_NAME = tc.CONSTRAINT_NAME{check_table} \
         WHERE tc.TABLE_SCHEMA = ? AND tc.TABLE_NAME = ? \
           AND tc.CONSTRAINT_TYPE IN ('PRIMARY KEY', 'UNIQUE', 'CHECK') \
         ORDER BY tc.CONSTRAINT_NAME"
    );
    let con_rows: Vec<(String, String, Option<String>)> =
        exec(conn, shared, cancel, &sql, key).await?;
    let constraints = con_rows
        .into_iter()
        .map(|(name, ty, expression)| {
            let (kind, expression) = match ty.as_str() {
                "PRIMARY KEY" => ("PRIMARY KEY", None),
                "UNIQUE" => ("UNIQUE", None),
                _ => ("CHECK", expression),
            };
            // Cột của khoá; `CHECK` và khoá ngoại trùng tên không có/không tính cột ở đây.
            let columns = usage
                .iter()
                .filter(|u| kind != "CHECK" && u.0 == name && u.4.is_none())
                .map(|u| u.1.clone())
                .collect();
            ConstraintInfo {
                kind,
                name: Some(name),
                columns,
                expression,
            }
        })
        .collect();

    let rules: Vec<(String, String, String)> = exec(
        conn,
        shared,
        cancel,
        "SELECT CONSTRAINT_NAME, UPDATE_RULE, DELETE_RULE \
         FROM information_schema.REFERENTIAL_CONSTRAINTS \
         WHERE CONSTRAINT_SCHEMA = ? AND TABLE_NAME = ?",
        key,
    )
    .await?;
    let rules: HashMap<&str, (&str, &str)> = rules
        .iter()
        .map(|(n, u, d)| (n.as_str(), (u.as_str(), d.as_str())))
        .collect();
    let mut foreign_keys: Vec<ForeignKeyInfo> = Vec::new();
    let mut last_name = "";
    for (name, column, _, ref_schema, ref_table, ref_column) in &usage {
        let (Some(ref_table), Some(ref_column)) = (ref_table, ref_column) else {
            continue;
        };
        // Dòng đã sắp theo tên ràng buộc rồi vị trí cột: khoá nhiều cột đứng liền nhau.
        if name != last_name {
            last_name = name;
            let (on_update, on_delete) = rules
                .get(name.as_str())
                .copied()
                .unwrap_or(("NO ACTION", "NO ACTION"));
            // Chỉ ghi tiền tố schema khi tham chiếu sang schema khác (như PostgreSQL).
            let ref_table = match ref_schema.as_deref() {
                Some(s) if s != schema => format!("{s}.{ref_table}"),
                _ => ref_table.clone(),
            };
            foreign_keys.push(ForeignKeyInfo {
                id: i64::try_from(foreign_keys.len()).unwrap_or(i64::MAX),
                columns: Vec::new(),
                ref_table,
                ref_columns: Vec::new(),
                on_update: on_update.to_owned(),
                on_delete: on_delete.to_owned(),
            });
        }
        if let Some(fk) = foreign_keys.last_mut() {
            fk.columns.push(column.clone());
            fk.ref_columns.push(ref_column.clone());
        }
    }

    let object = if matches!(kind.as_str(), "VIEW" | "SYSTEM VIEW") {
        "VIEW"
    } else {
        "TABLE"
    };
    let show = format!(
        "SHOW CREATE {object} {}.{}",
        quote_ident(schema),
        quote_ident(table)
    );
    // Cột thứ 2 là câu `CREATE ...` (cột đầu là tên).
    // Thiếu quyền `SHOW VIEW` chỉ làm mất DDL, không làm hỏng cả `tableInfo`.
    // Lỗi fatal đã đánh dấu connection hỏng (`is_broken`) nên phải báo ra, cũng như huỷ.
    let ddl_rows: Vec<Row> = match query(conn, shared, cancel, &show).await {
        Ok(rows) => rows,
        Err(e) if e.code == SQL_ERROR && !shared.is_broken() => Vec::new(),
        Err(e) => return Err(e),
    };
    let ddl = ddl_rows
        .into_iter()
        .next()
        .and_then(|mut r| r.take_opt::<String, _>(1))
        .and_then(Result::ok);

    Ok(TableInfoResult {
        columns,
        indexes,
        constraints,
        foreign_keys,
        ddl,
    })
}

/// Dòng của `table_stats`: (schema, tên, số dòng, dung lượng, ghi chú).
type StatRow = (String, String, Option<u64>, Option<u64>, Option<String>);

/// Một câu cho mọi bảng của `schema` (mặc định database đang dùng).
/// Chờ huỷ như câu của người dùng: quá hạn thì lệnh sau nối lại, không báo connection hỏng.
pub async fn table_stats(
    conn: &mut Conn,
    shared: &Shared,
    cancel: &CancelSignal,
    schema: Option<&str>,
) -> DbResult<TableStatsResult> {
    // `BINARY` để thứ tự tên không phụ thuộc collation của information_schema.
    let sql = "SELECT TABLE_SCHEMA, TABLE_NAME, TABLE_ROWS, DATA_LENGTH + INDEX_LENGTH, \
               NULLIF(TABLE_COMMENT, '') FROM information_schema.TABLES \
               WHERE TABLE_SCHEMA = COALESCE(?, DATABASE()) \
                 AND TABLE_TYPE IN ('BASE TABLE', 'SYSTEM VERSIONED') \
               ORDER BY BINARY TABLE_NAME";
    let wait = CancelWait::user(cancel);
    let rows: Vec<StatRow> = exec_wait(conn, shared, &wait, sql, (schema,)).await?;
    let tables = rows
        .into_iter()
        .map(|(schema, name, rows, bytes, comment)| TableStat {
            schema,
            name,
            rows,
            bytes,
            comment,
        })
        .collect();
    Ok(TableStatsResult { tables })
}

/// `COUNT(*)` của một table/view đã kiểm tồn tại; chờ huỷ như `table_stats`.
pub async fn count_rows(
    conn: &mut Conn,
    shared: &Shared,
    cancel: &CancelSignal,
    schema: &str,
    table: &str,
) -> DbResult<CountRowsResult> {
    let wait = CancelWait::user(cancel);
    if table_kind(conn, shared, &wait, schema, table)
        .await?
        .is_none()
    {
        return Err(DbError::new(TABLE_NOT_FOUND, "table does not exist"));
    }
    let sql = format!(
        "SELECT COUNT(*) FROM {}.{}",
        quote_ident(schema),
        quote_ident(table)
    );
    let _op = shared.begin(cancel)?;
    let count: Option<u64> = drive(conn.query_first(sql), &wait, shared).await?;
    count
        .map(|count| CountRowsResult { count })
        .ok_or_else(|| DbError::internal("count returned no row"))
}

#[cfg(test)]
#[path = "../../../tests/unit/drivers/mysql/schema.rs"]
mod tests;
