use super::*;
use crate::context::CancelSignal;
use crate::protocol::{TableParams, TableRowsParams};
use serde_json::json;
use tokio::sync::oneshot;

fn job<P, R>(params: P) -> Job<P, R> {
    let (reply, _rx) = oneshot::channel();
    Job {
        id: 1,
        params,
        cancel: Arc::new(CancelSignal::new()),
        reply,
    }
}

fn table_rows() -> Cmd {
    let p: TableRowsParams = serde_json::from_value(
        json!({"connId": 1, "schema": "s", "table": "t", "pageSize": 1, "maxPageBytes": 1}),
    )
    .unwrap();
    Cmd::TableRows(job(p))
}

fn table_info() -> Cmd {
    let p: TableParams =
        serde_json::from_value(json!({"connId": 1, "schema": "s", "table": "t"})).unwrap();
    Cmd::TableInfo(job(p))
}

const ALL: [&str; 7] = [
    "sqlite",
    "postgres",
    "mysql",
    "mariadb",
    "sqlserver",
    "mongodb",
    "redis",
];

fn allowed(cmd: &Cmd) -> Vec<&'static str> {
    ALL.into_iter()
        .filter(|d| cmd.supported_by(Some(d)))
        .collect()
}

#[test]
fn table_rows_and_schema_tree_are_supported_by_sql_drivers_and_mongodb() {
    let want = [
        "sqlite",
        "postgres",
        "mysql",
        "mariadb",
        "sqlserver",
        "mongodb",
    ];
    assert_eq!(allowed(&table_rows()), want);
    assert_eq!(allowed(&Cmd::SchemaTree(job(()))), want);
}

#[test]
fn table_info_is_supported_by_sql_drivers_but_not_mongodb_or_redis() {
    assert_eq!(
        allowed(&table_info()),
        ["sqlite", "postgres", "mysql", "mariadb", "sqlserver"]
    );
}

#[test]
fn list_databases_is_supported_by_server_drivers_mongodb_and_redis_not_sqlite() {
    assert_eq!(
        allowed(&Cmd::ListDatabases(job(()))),
        [
            "postgres",
            "mysql",
            "mariadb",
            "sqlserver",
            "mongodb",
            "redis"
        ]
    );
}

#[test]
fn commands_not_gated_by_driver_are_supported_by_every_driver() {
    let (tx, _rx) = oneshot::channel();
    assert_eq!(allowed(&Cmd::Close(tx)), ALL);
}

#[test]
fn schema_metadata_is_supported_by_all_seven_drivers() {
    let p: crate::protocol::SchemaMetadataParams =
        serde_json::from_value(json!({"connId": 1})).unwrap();
    assert_eq!(allowed(&Cmd::SchemaMetadata(job(p))), ALL);
}

#[test]
fn schema_metadata_gate_rejects_unknown_driver_and_closed_connection() {
    let p: crate::protocol::SchemaMetadataParams =
        serde_json::from_value(json!({"connId": 1})).unwrap();
    let cmd = Cmd::SchemaMetadata(job(p));
    assert!(!cmd.supported_by(Some("oracle")));
    assert!(!cmd.supported_by(None));
}
