//! Lớp dùng chung của mọi driver: kiểu lệnh (`Cmd`/`Job`) và cổng `supported_by` chọn lệnh nào
//! driver nào được nhận.
//!
//! Vị trí trong luồng: `dispatch` (`open`/`close`/`ask`) gửi `Cmd` qua kênh `mpsc` tới actor của
//! connection; `actor::run` nhận lệnh rồi gọi `impl Driver` của từng database (`sqlite`...). Phần
//! code dùng chung cho nhiều driver (trang kết quả, `hold`, dựng `StatementResult`) nằm ở `common`.
//!
//! Actor = một task chạy vòng lặp, là nơi *duy nhất* chạm vào connection; bên ngoài chỉ gửi
//! tin nhắn. Nhờ vậy không cần khoá quanh connection (giống mô hình goroutine + channel của Go).
//! `mpsc` là kênh nhiều-gửi-một-nhận (như `chan`); `oneshot` là kênh dùng đúng một lần để
//! trả kết quả cho người gửi lệnh.

/// Vòng lặp actor chung và hợp đồng `Driver` của từng database.
pub mod actor;
/// Huỷ request: chờ server bao lâu và kết quả của script bị huỷ giữa chừng.
pub mod cancel_wait;
/// Dựng câu INSERT/UPDATE/DELETE của lệnh `commit`.
pub mod commit;
/// Phần dùng chung: giới hạn trang, dựng kết quả, giữ cursor, hex.
pub mod common;
/// Đổi số ngày/micro giây/ticks sang chuỗi ngày giờ ISO.
pub mod datetime;
/// Dựng câu thêm khoá ngoại của lệnh `createForeignKey`.
pub mod foreign_key;
/// Trình điều khiển MongoDB.
pub mod mongodb;
/// Driver MySQL và MariaDB.
pub mod mysql;
/// Trình điều khiển PostgreSQL.
pub mod postgres;
/// Trình điều khiển Redis.
pub mod redis;
/// Tách một đoạn SQL thành từng câu (PostgreSQL, MySQL/MariaDB, SQL Server, MongoDB, Redis).
pub mod split_sql;
/// Trình điều khiển SQLite.
pub mod sqlite;
/// Trình điều khiển SQL Server.
pub mod sqlserver;
/// Cấu hình TLS (rustls) cho các driver mạng.
pub mod tls;

use crate::context::CancelSignal;
use crate::protocol::{
    CommitParams, CommitResult, CountRowsResult, CreateForeignKeyParams, CreateForeignKeyResult,
    DbError, DbResult, ExecuteParams, ExecuteResult, FetchParams, FetchResult, ListDatabasesResult,
    SchemaMetadataParams, SchemaMetadataResult, SchemaTreeResult, StatementResult, TableInfoResult,
    TableParams, TableRowsParams, TableStatsResult,
};
use actor::{Driver, Methods};
use std::sync::Arc;
use tokio::sync::oneshot;

/// Đầu gửi của kênh `oneshot` để actor trả `DbResult<T>` cho người chờ.
pub type Reply<T> = oneshot::Sender<DbResult<T>>;

/// Một lệnh gửi tới actor: tham số, tín hiệu huỷ của request và kênh trả kết quả.
/// `P` là kiểu params, `R` là kiểu kết quả (generic, tương tự type parameter của Go).
pub struct Job<P, R> {
    /// Id request (cùng id với `s3b_cancel`).
    pub id: u64,
    pub params: P,
    /// Tín hiệu huỷ dùng chung với registry; actor kiểm trong lúc chạy.
    pub cancel: Arc<CancelSignal>,
    pub reply: Reply<R>,
}

/// Các lệnh actor hiểu. `enum` của Rust mang theo dữ liệu riêng cho từng biến thể.
/// Mỗi biến thể ứng với một `method` của `dispatch`, trừ `Close` do `close` gửi.
pub enum Cmd {
    Execute(Job<ExecuteParams, ExecuteResult>),
    Fetch(Job<FetchParams, FetchResult>),
    TableRows(Job<TableRowsParams, StatementResult>),
    SchemaTree(Job<(), SchemaTreeResult>),
    TableInfo(Job<TableParams, TableInfoResult>),
    /// Liệt kê database của server (PostgreSQL, MySQL/MariaDB, SQL Server, MongoDB, Redis).
    ListDatabases(Job<(), ListDatabasesResult>),
    /// Ghi thay đổi của tab Data xuống một table trong một transaction.
    Commit(Job<CommitParams, CommitResult>),
    /// Schema, table/view, cột và khoá ngoại của cả database hoặc một schema (gợi ý editor, ERD).
    SchemaMetadata(Job<SchemaMetadataParams, SchemaMetadataResult>),
    /// Thêm khoá ngoại (PostgreSQL, MySQL/MariaDB, SQL Server); `dryRun` chỉ dựng câu.
    CreateForeignKey(Job<CreateForeignKeyParams, CreateForeignKeyResult>),
    /// Số dòng ước lượng, dung lượng và ghi chú của mọi bảng/collection (mọi driver trừ Redis).
    TableStats(Job<SchemaMetadataParams, TableStatsResult>),
    /// Đếm chính xác số dòng của một bảng/collection (mọi driver trừ Redis).
    CountRows(Job<TableParams, CountRowsResult>),
    /// Đóng connection; actor báo xong qua kênh này.
    Close(oneshot::Sender<()>),
}

impl Cmd {
    /// Id request và tín hiệu huỷ của lệnh (`Close` không có).
    pub fn request(&self) -> Option<(u64, &CancelSignal)> {
        match self {
            Cmd::Execute(j) => Some((j.id, j.cancel.as_ref())),
            Cmd::Fetch(j) => Some((j.id, j.cancel.as_ref())),
            Cmd::TableRows(j) => Some((j.id, j.cancel.as_ref())),
            Cmd::SchemaTree(j) => Some((j.id, j.cancel.as_ref())),
            Cmd::TableInfo(j) => Some((j.id, j.cancel.as_ref())),
            Cmd::ListDatabases(j) => Some((j.id, j.cancel.as_ref())),
            Cmd::Commit(j) => Some((j.id, j.cancel.as_ref())),
            Cmd::SchemaMetadata(j) => Some((j.id, j.cancel.as_ref())),
            Cmd::CreateForeignKey(j) => Some((j.id, j.cancel.as_ref())),
            Cmd::TableStats(j) => Some((j.id, j.cancel.as_ref())),
            Cmd::CountRows(j) => Some((j.id, j.cancel.as_ref())),
            Cmd::Close(_) => None,
        }
    }

    /// Driver có hỗ trợ lệnh này không, theo `Driver::METHODS` của driver đó (xem `methods_of`).
    /// `None` (connection đã đóng) và tên lạ không hỗ trợ lệnh nào trong 9 lệnh có điều kiện
    /// (`tableRows`, `schemaTree`, `tableInfo`, `listDatabases`, `commit`, `schemaMetadata`, `createForeignKey`,
    /// `tableStats`, `countRows`); các lệnh còn lại: mọi driver.
    pub fn supported_by(&self, driver: Option<&str>) -> bool {
        let m = driver.map_or(Methods::NONE, methods_of);
        match self {
            Cmd::TableRows(_) => m.table_rows,
            Cmd::SchemaTree(_) => m.schema_tree,
            Cmd::TableInfo(_) => m.table_info,
            Cmd::ListDatabases(_) => m.list_databases,
            Cmd::Commit(_) => m.commit,
            Cmd::SchemaMetadata(_) => m.schema_metadata,
            Cmd::CreateForeignKey(_) => m.create_foreign_key,
            Cmd::TableStats(_) => m.table_stats,
            Cmd::CountRows(_) => m.count_rows,
            _ => true,
        }
    }

    /// Trả `cancelled` cho request chưa kịp chạy.
    pub fn reject_cancelled(self) {
        self.reject(common::cancelled());
    }

    /// Trả lỗi `e` cho request chưa kịp chạy (`Close` chỉ báo xong).
    pub fn reject(self, e: DbError) {
        match self {
            Cmd::Execute(j) => drop(j.reply.send(Err(e))),
            Cmd::Fetch(j) => drop(j.reply.send(Err(e))),
            Cmd::TableRows(j) => drop(j.reply.send(Err(e))),
            Cmd::SchemaTree(j) => drop(j.reply.send(Err(e))),
            Cmd::TableInfo(j) => drop(j.reply.send(Err(e))),
            Cmd::ListDatabases(j) => drop(j.reply.send(Err(e))),
            Cmd::Commit(j) => drop(j.reply.send(Err(e))),
            Cmd::SchemaMetadata(j) => drop(j.reply.send(Err(e))),
            Cmd::CreateForeignKey(j) => drop(j.reply.send(Err(e))),
            Cmd::TableStats(j) => drop(j.reply.send(Err(e))),
            Cmd::CountRows(j) => drop(j.reply.send(Err(e))),
            Cmd::Close(done) => drop(done.send(())),
        }
    }
}

/// Danh sách lệnh của driver theo tên `open.driver` (MySQL và MariaDB dùng chung code).
fn methods_of(driver: &str) -> Methods {
    match driver {
        sqlite::DRIVER => <sqlite::actor::Session as Driver>::METHODS,
        postgres::DRIVER => <postgres::actor::PgActor as Driver>::METHODS,
        mysql::DRIVER | mysql::MARIADB => <mysql::actor::Session as Driver>::METHODS,
        sqlserver::DRIVER => <sqlserver::actor::Session as Driver>::METHODS,
        mongodb::DRIVER => <mongodb::actor::Session as Driver>::METHODS,
        redis::DRIVER => <redis::actor::Session as Driver>::METHODS,
        _ => Methods::NONE,
    }
}

#[cfg(test)]
#[path = "../../tests/unit/drivers/mod.rs"]
mod tests;
