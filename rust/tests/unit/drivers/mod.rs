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

fn create_foreign_key_cmd() -> Cmd {
    let p: crate::protocol::CreateForeignKeyParams = serde_json::from_value(json!({
        "connId": 1, "schema": "s", "table": "t", "column": "c", "refSchema": "s",
        "refTable": "r", "refColumn": "id", "name": "fk", "onDelete": "CASCADE",
        "onUpdate": "CASCADE"
    }))
    .unwrap();
    Cmd::CreateForeignKey(job(p))
}

// N21: chỉ ba họ SQL mạng hỗ trợ `createForeignKey`.
#[test]
fn create_foreign_key_is_supported_only_by_postgres_mysql_mariadb_and_sqlserver() {
    let cmd = create_foreign_key_cmd();
    assert_eq!(allowed(&cmd), ["postgres", "mysql", "mariadb", "sqlserver"]);
    assert!(!cmd.supported_by(Some("oracle")));
    assert!(!cmd.supported_by(None));
}

#[test]
fn create_foreign_key_exposes_its_request_id_and_cancel_flag_and_rejects_as_cancelled() {
    let cmd = create_foreign_key_cmd();
    let (id, _flag) = cmd.request().expect("lệnh có request id");
    assert_eq!(id, 1);
    // `reject_cancelled` trả `cancelled` cho người chờ.
    let p: crate::protocol::CreateForeignKeyParams = serde_json::from_value(json!({
        "connId": 1, "schema": "s", "table": "t", "column": "c", "refSchema": "s",
        "refTable": "r", "refColumn": "id", "name": "fk", "onDelete": "CASCADE",
        "onUpdate": "CASCADE"
    }))
    .unwrap();
    let (reply, mut rx) = oneshot::channel();
    let j = Job {
        id: 2,
        params: p,
        cancel: Arc::new(CancelSignal::new()),
        reply,
    };
    Cmd::CreateForeignKey(j).reject_cancelled();
    assert_eq!(rx.try_recv().unwrap().unwrap_err().code, "cancelled");
}

// RG-N21-01: bảng driver hỗ trợ của các lệnh cũ không đổi khi thêm `createForeignKey`.
#[test]
fn rg_n21_01_support_matrix_of_old_commands_is_unchanged() {
    let sql_family = ["sqlite", "postgres", "mysql", "mariadb", "sqlserver"];
    let net_sql = ["postgres", "mysql", "mariadb", "sqlserver"];
    assert_eq!(allowed(&table_info()), sql_family);
    assert_eq!(
        allowed(&table_rows()),
        [sql_family.as_slice(), &["mongodb"]].concat()
    );
    assert_eq!(
        allowed(&Cmd::SchemaTree(job(()))),
        [sql_family.as_slice(), &["mongodb"]].concat()
    );
    assert_eq!(
        allowed(&Cmd::ListDatabases(job(()))),
        [net_sql.as_slice(), &["mongodb", "redis"]].concat()
    );
    let m: crate::protocol::SchemaMetadataParams =
        serde_json::from_value(json!({"connId": 1})).unwrap();
    assert_eq!(allowed(&Cmd::SchemaMetadata(job(m))), ALL);
    let c: crate::protocol::CommitParams =
        serde_json::from_value(json!({"connId": 1, "schema": "s", "table": "t", "columns": []}))
            .unwrap();
    assert_eq!(
        allowed(&Cmd::Commit(job(c))),
        [
            "sqlite",
            "postgres",
            "mysql",
            "mariadb",
            "sqlserver",
            "mongodb"
        ]
    );
    let (tx, _rx) = oneshot::channel();
    assert_eq!(allowed(&Cmd::Close(tx)), ALL);
}

// N1: `reject` trả đúng lỗi cho từng loại `Cmd`; `reject_cancelled` là `reject(cancelled)`.
fn boom() -> crate::protocol::DbError {
    crate::protocol::DbError::new(crate::protocol::SQL_ERROR, "boom")
}

/// Gửi `cmd` (dựng từ job có kênh trả lời) qua `reject`, trả lỗi người chờ nhận được.
macro_rules! rejected {
    ($variant:path, $params:expr, $reject:expr) => {{
        let (reply, mut rx) = oneshot::channel();
        let cmd = $variant(Job {
            id: 9,
            params: $params,
            cancel: Arc::new(CancelSignal::new()),
            reply,
        });
        $reject(cmd);
        rx.try_recv()
            .expect("người chờ phải nhận được kết quả")
            .err()
            .expect("phải là lỗi")
    }};
}

macro_rules! for_each_cmd {
    ($check:ident) => {{
        fn p<T: serde::de::DeserializeOwned>(v: serde_json::Value) -> T {
            serde_json::from_value(v).unwrap()
        }
        $check!(Cmd::Execute, p(json!({"connId": 1, "sql": "s", "pageSize": 1, "maxPageBytes": 1})));
        $check!(Cmd::Fetch, p(json!({"connId": 1, "cursorId": 1, "pageSize": 1, "maxPageBytes": 1})));
        $check!(Cmd::TableRows, p(json!({"connId": 1, "schema": "s", "table": "t", "pageSize": 1, "maxPageBytes": 1})));
        $check!(Cmd::SchemaTree, ());
        $check!(Cmd::TableInfo, p(json!({"connId": 1, "schema": "s", "table": "t"})));
        $check!(Cmd::ListDatabases, ());
        $check!(Cmd::Commit, p(json!({"connId": 1, "schema": "s", "table": "t", "columns": []})));
        $check!(Cmd::SchemaMetadata, p(json!({"connId": 1})));
        $check!(
            Cmd::CreateForeignKey,
            p(json!({
                "connId": 1, "schema": "s", "table": "t", "column": "c", "refSchema": "s",
                "refTable": "r", "refColumn": "id", "name": "fk", "onDelete": "CASCADE",
                "onUpdate": "CASCADE"
            }))
        );
    }};
}

#[test]
fn reject_sends_the_given_error_to_the_waiter_of_every_command_kind() {
    macro_rules! check {
        ($variant:path, $params:expr) => {{
            let e = rejected!($variant, $params, |c: Cmd| c.reject(boom()));
            assert_eq!(
                (e.code, e.message.as_str()),
                (crate::protocol::SQL_ERROR, "boom")
            );
        }};
    }
    for_each_cmd!(check);
}

#[test]
fn reject_cancelled_still_sends_cancelled_for_every_command_kind() {
    macro_rules! check {
        ($variant:path, $params:expr) => {{
            let e = rejected!($variant, $params, |c: Cmd| c.reject_cancelled());
            assert_eq!(e.code, crate::protocol::CANCELLED);
        }};
    }
    for_each_cmd!(check);
}

#[test]
fn reject_of_close_completes_the_close_waiter() {
    let (tx, mut rx) = oneshot::channel();
    Cmd::Close(tx).reject(boom());
    assert!(rx.try_recv().is_ok());
}

// SP-23 N1: `tableStats`/`countRows` chỉ Redis không hỗ trợ.
#[test]
fn n1_methods_support_table_stats_and_count_rows_on_every_driver_but_redis() {
    for d in ALL {
        let m = methods_of(d);
        assert_eq!(m.table_stats, d != "redis", "{d} table_stats");
        assert_eq!(m.count_rows, d != "redis", "{d} count_rows");
    }
    const { assert!(!Methods::NONE.table_stats && !Methods::NONE.count_rows) };
}
