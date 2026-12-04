//! Lớp dùng chung của mọi driver: kiểu lệnh (`Cmd`/`Job`), chọn driver theo `open`, gửi lệnh
//! tới actor của connection và đóng connection.
//!
//! Vị trí trong luồng: `dispatch` chỉ gọi `open`/`close`/`request` ở file này; các hàm đó chọn
//! driver (`sqlite`...) rồi gửi `Cmd` qua kênh tới actor của connection. Phần code dùng chung
//! cho nhiều driver (trang kết quả, `hold`, dựng `StatementResult`) nằm ở `common`.
//!
//! Actor = một task chạy vòng lặp, là nơi *duy nhất* chạm vào connection; bên ngoài chỉ gửi
//! tin nhắn. Nhờ vậy không cần khoá quanh connection (giống mô hình goroutine + channel của Go).
//! `mpsc` là kênh nhiều-gửi-một-nhận (như `chan`); `oneshot` là kênh dùng đúng một lần để
//! trả kết quả cho người gửi lệnh.

/// Phần dùng chung: giới hạn trang, dựng kết quả, giữ cursor, hex.
pub mod common;
/// Đổi số ngày/micro giây/ticks sang chuỗi ngày giờ ISO.
pub mod datetime;
/// Trình điều khiển MongoDB.
pub mod mongodb;
/// Driver MySQL và MariaDB.
pub mod mysql;
/// Trình điều khiển PostgreSQL.
pub mod postgres;
/// Trình điều khiển Redis.
pub mod redis;
/// Tách một đoạn SQL thành từng câu (PostgreSQL, MySQL/MariaDB, SQL Server).
pub mod split_sql;
/// Trình điều khiển SQLite.
pub mod sqlite;
/// Trình điều khiển SQL Server.
pub mod sqlserver;
/// Cấu hình TLS (rustls) cho các driver mạng.
pub mod tls;

use crate::protocol::{
    CONN_NOT_FOUND, DbError, DbResult, Empty, ExecuteParams, ExecuteResult, FetchParams,
    FetchResult, INVALID_REQUEST, ListDatabasesResult, OpenParams, OpenResult, SchemaTreeResult,
    StatementResult, TableInfoResult, TableParams, TableRowsParams,
};
use crate::registry::{self, CancelSignal};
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
    /// Liệt kê database của server (PostgreSQL, MySQL/MariaDB, SQL Server).
    ListDatabases(Job<(), ListDatabasesResult>),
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
            Cmd::Close(_) => None,
        }
    }

    /// Driver có hỗ trợ lệnh này không (`None` = không rõ driver, coi là hỗ trợ như trước đây).
    /// Cây đối tượng, thông tin và dòng của table theo tên: SQLite, PostgreSQL, MySQL/MariaDB,
    /// SQL Server; `listDatabases`: PostgreSQL, MySQL/MariaDB, SQL Server; các lệnh còn lại: mọi driver.
    fn supported_by(&self, driver: Option<&str>) -> bool {
        match self {
            Cmd::TableRows(_) | Cmd::SchemaTree(_) | Cmd::TableInfo(_) => {
                matches!(
                    driver,
                    Some(
                        sqlite::DRIVER
                            | postgres::DRIVER
                            | mysql::DRIVER
                            | mysql::MARIADB
                            | sqlserver::DRIVER
                    )
                )
            }
            Cmd::ListDatabases(_) => {
                matches!(
                    driver,
                    Some(postgres::DRIVER | mysql::DRIVER | mysql::MARIADB | sqlserver::DRIVER)
                )
            }
            _ => true,
        }
    }

    /// Trả `cancelled` cho request chưa kịp chạy.
    pub fn reject_cancelled(self) {
        // Gán hàm vào biến để gọi lại `err()` ở từng nhánh (mỗi nhánh cần một `DbError` mới).
        let err = common::cancelled;
        match self {
            Cmd::Execute(j) => drop(j.reply.send(Err(err()))),
            Cmd::Fetch(j) => drop(j.reply.send(Err(err()))),
            Cmd::TableRows(j) => drop(j.reply.send(Err(err()))),
            Cmd::SchemaTree(j) => drop(j.reply.send(Err(err()))),
            Cmd::TableInfo(j) => drop(j.reply.send(Err(err()))),
            Cmd::ListDatabases(j) => drop(j.reply.send(Err(err()))),
            Cmd::Close(done) => drop(done.send(())),
        }
    }
}

/// Mở connection theo `p.driver`. Driver lạ là `invalidRequest`; driver mạng thiếu `host`
/// cũng vậy.
pub async fn open(p: OpenParams) -> DbResult<OpenResult> {
    match p.driver.as_str() {
        sqlite::DRIVER => sqlite::open(p).await,
        postgres::DRIVER => postgres::open(p).await,
        mysql::DRIVER | mysql::MARIADB => mysql::open(p).await,
        sqlserver::DRIVER => sqlserver::open(p).await,
        mongodb::DRIVER => mongodb::open(p).await,
        redis::DRIVER => redis::open(p).await,
        _ => Err(DbError::new(INVALID_REQUEST, "unknown driver")),
    }
}

/// Đóng connection (và cursor đang mở). Id không còn thì coi như đã đóng.
pub async fn close(conn_id: u64) -> DbResult<Empty> {
    // Ngắt câu đang chạy để lệnh đóng không phải chờ; gỡ khỏi registry trước khi actor đóng connection.
    if let Some(tx) = registry::global().remove_conn(conn_id, true) {
        let (reply, done) = oneshot::channel();
        if tx.send(Cmd::Close(reply)).await.is_ok() {
            let _ = done.await;
        }
    }
    Ok(Empty {})
}

/// Gửi một lệnh tới actor của `conn_id` rồi chờ kết quả; request được đăng ký để `s3b_cancel` huỷ được.
/// `wrap` bọc `Job` thành đúng biến thể `Cmd` (ví dụ `Cmd::Execute`); `impl FnOnce` là một hàm/closure
/// chỉ gọi được một lần. `guard` sống tới hết hàm nên request tự gỡ khỏi registry khi xong.
pub async fn request<P, R>(
    id: u64,
    conn_id: u64,
    params: P,
    wrap: impl FnOnce(Job<P, R>) -> Cmd,
) -> DbResult<R> {
    let reg = registry::global();
    let tx = reg
        .conn_tx(conn_id)
        .ok_or_else(|| DbError::new(CONN_NOT_FOUND, "connection is closed"))?;
    let guard = reg.begin_request(id, conn_id);
    // `close` có thể đã gỡ connection và huỷ request của nó giữa `conn_tx` và `begin_request`: request này
    // đăng ký sau vòng huỷ nên không bị huỷ. Kiểm lại để không chạy tiếp (guard tự gỡ khi return).
    if reg.conn_tx(conn_id).is_none() {
        return Err(DbError::new(CONN_NOT_FOUND, "connection is closed"));
    }
    let (reply, rx) = oneshot::channel();
    let cmd = wrap(Job {
        id,
        params,
        cancel: guard.flag.clone(),
        reply,
    });
    // Driver không hỗ trợ lệnh thì từ chối ngay, không gửi tới actor.
    if !cmd.supported_by(reg.conn_driver(conn_id)) {
        return Err(DbError::new(
            INVALID_REQUEST,
            "method not supported by driver",
        ));
    }
    tx.send(cmd)
        .await
        .map_err(|_| DbError::internal("connection actor stopped"))?;
    rx.await
        .map_err(|_| DbError::internal("connection actor stopped"))?
}
