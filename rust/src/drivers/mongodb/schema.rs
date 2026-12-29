//! Đọc catalog của MongoDB: danh sách database, cây collection/view của một database và kiểm
//! collection có tồn tại không.
//!
//! Vị trí trong luồng: `actor::run` nhận `Cmd::ListDatabases`/`SchemaTree`/`TableRows`, gọi các
//! hàm ở đây trên `Session` của connection rồi trả kết quả qua kênh `oneshot` của `Job`. Mọi
//! lệnh chạy qua `drive` nên huỷ được giữa chừng (xem `actor`).
//!
//! Khái niệm Rust: `let ... else` thoát sớm khi mẫu không khớp; `filter_map` vừa lọc vừa đổi
//! phần tử (trả `None` là bỏ).

use super::actor::{Session, bad_reply, drive};
use crate::context::CancelSignal;
use crate::drivers::cancel_wait::CancelWait;
use crate::drivers::common::cancelled;
use crate::protocol::{
    CANCELLED, CountRowsResult, DbError, DbResult, ListDatabasesResult, MetaSchema, MetaTable,
    SQL_ERROR, SchemaMetadataResult, SchemaNode, SchemaTreeResult, TABLE_NOT_FOUND, TableStat,
    TableStatsResult,
};
use futures_util::{StreamExt, TryStreamExt};
use mongodb::bson::raw::RawBsonRef;
use mongodb::bson::{Bson, Document, RawDocumentBuf, doc};
use mongodb::{Client, Database};

/// Database của server mà người dùng được phép thấy, sắp theo tên.
pub async fn list_databases(
    session: &Session,
    cancel: &CancelSignal,
) -> DbResult<ListDatabasesResult> {
    let cmd = doc! { "listDatabases": 1, "nameOnly": true, "authorizedDatabases": true };
    let reply = drive(
        session.client.database(super::ADMIN_DB).run_command(cmd),
        &CancelWait::app(cancel),
    )
    .await?;
    let mut databases: Vec<String> = match reply.get("databases") {
        Some(Bson::Array(items)) => items
            .iter()
            .filter_map(|d| match d {
                Bson::Document(d) => d.get_str("name").ok().map(str::to_owned),
                _ => None,
            })
            .collect(),
        _ => Vec::new(),
    };
    databases.sort_unstable();
    Ok(ListDatabasesResult { databases })
}

/// Cây đối tượng của database của connection: một `SchemaNode` có collection (`tables`) và view
/// (`views`); không có index/trigger. Bỏ collection hệ thống `system.*`.
pub async fn schema_tree(session: &Session, cancel: &CancelSignal) -> DbResult<SchemaTreeResult> {
    let node = database_node(&session.client, &session.db, cancel).await?;
    Ok(SchemaTreeResult {
        schemas: vec![node],
    })
}

/// Collection và view của `database`, sắp theo tên.
async fn database_node(
    client: &Client,
    database: &str,
    cancel: &CancelSignal,
) -> DbResult<SchemaNode> {
    let raw = RawDocumentBuf::try_from(&doc! { "listCollections": 1, "nameOnly": true })
        .map_err(|e| DbError::internal(e.to_string()))?;
    let db = client.database(database);
    let mut cursor = drive(
        db.run_raw_cursor_command(raw).batch(),
        &CancelWait::app(cancel),
    )
    .await?;

    let mut node = SchemaNode {
        name: database.to_owned(),
        tables: Vec::new(),
        views: Vec::new(),
        indexes: Vec::new(),
        triggers: Vec::new(),
    };
    // Mỗi phần tử của stream là một batch thô; `getMore` do crate tự gửi khi `next()`.
    loop {
        let next = tokio::select! {
            biased;
            () = cancel.cancelled() => return Err(cancelled()),
            next = cursor.next() => next,
        };
        let Some(batch) = next else { break };
        let batch = batch.map_err(|e| DbError::new(SQL_ERROR, super::error_text(&e)))?;
        let docs = batch.doc_slices().map_err(|_| bad_reply())?;
        for item in docs {
            let Ok(RawBsonRef::Document(d)) = item else {
                return Err(bad_reply());
            };
            let Ok(name) = d.get_str("name") else {
                continue;
            };
            if name.starts_with("system.") {
                continue;
            }
            // `collection` và `timeseries` đều là nơi chứa document.
            if d.get_str("type") == Ok("view") {
                node.views.push(name.to_owned());
            } else {
                node.tables.push(name.to_owned());
            }
        }
    }
    node.tables.sort_unstable();
    node.views.sort_unstable();
    Ok(node)
}

/// Metadata của database của connection: một schema tên = database, mỗi collection/view là một
/// "table" không có cột và khoá ngoại; database trống thì `schemas` rỗng.
pub async fn schema_metadata(
    session: &Session,
    cancel: &CancelSignal,
) -> DbResult<SchemaMetadataResult> {
    let SchemaTreeResult { schemas } = schema_tree(session, cancel).await?;
    let mut tables: Vec<MetaTable> = Vec::new();
    for node in schemas {
        for (names, view) in [(node.tables, false), (node.views, true)] {
            tables.extend(names.into_iter().map(|name| MetaTable {
                name,
                view,
                columns: Vec::new(),
                foreign_keys: Vec::new(),
            }));
        }
    }
    tables.sort_unstable_by(|a, b| a.name.cmp(&b.name));
    let schemas = if tables.is_empty() {
        Vec::new()
    } else {
        vec![MetaSchema {
            name: session.db.clone(),
            tables,
        }]
    };
    Ok(SchemaMetadataResult {
        schemas,
        commands: None,
    })
}

/// `database` có collection/view tên `name` không (một lệnh `listCollections` có lọc theo tên;
/// kết quả tối đa một phần tử nên nằm gọn trong `firstBatch`).
pub async fn collection_exists(
    client: &Client,
    database: &str,
    name: &str,
    cancel: &CancelSignal,
) -> DbResult<bool> {
    let cmd = doc! { "listCollections": 1, "nameOnly": true, "filter": { "name": name } };
    let wait = CancelWait::app(cancel);
    let reply: Document = drive(client.database(database).run_command(cmd), &wait).await?;
    let found = reply
        .get_document("cursor")
        .and_then(|c| c.get_array("firstBatch"))
        .is_ok_and(|batch| !batch.is_empty());
    Ok(found)
}

/// Số `collStats` chạy cùng lúc.
const STATS_CONCURRENCY: usize = 8;

/// `collStats` của mọi collection (không tính view) trong `schema`, mặc định database của connection.
pub async fn table_stats(
    session: &Session,
    cancel: &CancelSignal,
    schema: Option<&str>,
) -> DbResult<TableStatsResult> {
    let database = schema.unwrap_or(&session.db);
    let node = database_node(&session.client, database, cancel).await?;
    let db = session.client.database(database);
    let tables = futures_util::stream::iter(node.tables)
        .map(|name| collection_stat(&db, name, cancel))
        .buffered(STATS_CONCURRENCY)
        .try_collect()
        .await?;
    Ok(TableStatsResult { tables })
}

/// Một collection không đọc được thống kê (thiếu quyền...) thì để trống số, chỉ huỷ mới là lỗi.
async fn collection_stat(
    db: &Database,
    name: String,
    cancel: &CancelSignal,
) -> DbResult<TableStat> {
    let cmd = doc! { "collStats": &name };
    let reply = match drive(db.run_command(cmd), &CancelWait::app(cancel)).await {
        Ok(reply) => reply,
        Err(e) if e.code == CANCELLED => return Err(e),
        Err(_) => Document::new(),
    };
    Ok(TableStat {
        schema: db.name().to_owned(),
        name,
        rows: number(&reply, "count"),
        bytes: number(&reply, "size"),
        comment: None,
    })
}

/// Số không âm trong reply; server trả `int32`, `int64` hoặc `double` tuỳ độ lớn.
fn number(reply: &Document, key: &str) -> Option<u64> {
    match reply.get(key)? {
        Bson::Int32(n) => u64::try_from(*n).ok(),
        Bson::Int64(n) => u64::try_from(*n).ok(),
        Bson::Double(n) => Some(*n as u64),
        _ => None,
    }
}

/// Đếm bằng aggregate `$count` (chính xác, khác `count` đọc metadata).
pub async fn count_rows(
    client: &Client,
    database: &str,
    name: &str,
    cancel: &CancelSignal,
) -> DbResult<CountRowsResult> {
    if !collection_exists(client, database, name, cancel).await? {
        return Err(DbError::new(TABLE_NOT_FOUND, "table does not exist"));
    }
    let cmd = doc! { "aggregate": name, "pipeline": [{ "$count": "n" }], "cursor": {} };
    let wait = CancelWait::app(cancel);
    let reply = drive(client.database(database).run_command(cmd), &wait).await?;
    let batch = reply
        .get_document("cursor")
        .and_then(|c| c.get_array("firstBatch"))
        .map_err(|_| bad_reply())?;
    // `$count` không trả document nào khi collection rỗng.
    let count = match batch.first() {
        Some(Bson::Document(d)) => number(d, "n").ok_or_else(bad_reply)?,
        _ => 0,
    };
    Ok(CountRowsResult { count })
}

#[cfg(test)]
#[path = "../../../tests/unit/drivers/mongodb/schema.rs"]
mod tests;
