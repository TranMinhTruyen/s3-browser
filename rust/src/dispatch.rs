//! Chọn xử lý theo `method`; mọi kết quả (kể cả lỗi) thành một buffer JSON response.
//!
//! Vị trí trong luồng: `ffi::call` -> `dispatch` -> `route` (file này) -> `open`/`close`/`ask`
//! (cũng ở file này) -> `drivers::actor::run` của connection.
//! Mỗi `method` parse `params` thành kiểu riêng trong `protocol`, gọi driver, rồi đóng gói
//! kết quả thành `{"ok":true,...}` hoặc `{"ok":false,"error":...}`.

use crate::context;
use crate::drivers::{Cmd, Job, mongodb, mysql, postgres, redis, sqlite, sqlserver};
use crate::protocol::{
    CONN_NOT_FOUND, CommitParams, ConnParams, CreateForeignKeyParams, DbError, DbResult, Empty,
    ExecuteParams, FetchParams, INVALID_REQUEST, OpenParams, OpenResult, Request,
    SchemaMetadataParams, TableParams, TableRowsParams, error_response, ok_response,
};
use s3b_ffi::parse_params;
use tokio::sync::oneshot;
// Unit test cũ (`rust/tests/unit/dispatch.rs`) gọi `missing_field` qua `use super::*`.
#[cfg(test)]
use s3b_ffi::missing_field;
#[cfg(test)]
use serde_json::value::RawValue;

/// Mở connection theo `p.driver`. Driver lạ là `invalidRequest`; driver mạng thiếu `host`
/// cũng vậy.
async fn open(p: OpenParams) -> DbResult<OpenResult> {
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
async fn close(conn_id: u64) -> DbResult<Empty> {
    // Ngắt câu đang chạy để lệnh đóng không phải chờ; gỡ khỏi registry trước khi actor đóng connection.
    if let Some(tx) = context::global().remove_conn(conn_id, true) {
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
async fn ask<P, R>(
    id: u64,
    conn_id: u64,
    params: P,
    wrap: impl FnOnce(Job<P, R>) -> Cmd,
) -> DbResult<R> {
    let reg = context::global();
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
    // Driver không hỗ trợ lệnh thì từ chối ngay, không gửi tới actor (cursor đang giữ không bị bỏ).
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

/// Gọi đúng handler theo `req.method`. `async fn` trả về một future: chỉ chạy khi được `.await`
/// (tokio lập lịch, tương tự goroutine). `&Request<'_>` mượn request, không copy.
/// Mỗi nhánh dùng `?` để đẩy lỗi nghiệp vụ lên `dispatch`.
async fn route(req: &Request<'_>) -> DbResult<Vec<u8>> {
    let id = req.id;
    let raw = req.params;
    match req.method.as_str() {
        "open" => Ok(ok_response(&open(parse_params::<OpenParams>(raw)?).await?)),
        "close" => {
            let p: ConnParams = parse_params(raw)?;
            Ok(ok_response(&close(p.conn_id).await?))
        }
        "execute" => {
            let p: ExecuteParams = parse_params(raw)?;
            let conn_id = p.conn_id;
            let r = ask(id, conn_id, p, Cmd::Execute).await?;
            Ok(ok_response(&r))
        }
        "fetch" => {
            let p: FetchParams = parse_params(raw)?;
            let conn_id = p.conn_id;
            let r = ask(id, conn_id, p, Cmd::Fetch).await?;
            Ok(ok_response(&r))
        }
        "schemaTree" => {
            let p: ConnParams = parse_params(raw)?;
            let r = ask(id, p.conn_id, (), Cmd::SchemaTree).await?;
            Ok(ok_response(&r))
        }
        "listDatabases" => {
            let p: ConnParams = parse_params(raw)?;
            let r = ask(id, p.conn_id, (), Cmd::ListDatabases).await?;
            Ok(ok_response(&r))
        }
        "tableInfo" => {
            let p: TableParams = parse_params(raw)?;
            let conn_id = p.conn_id;
            let r = ask(id, conn_id, p, Cmd::TableInfo).await?;
            Ok(ok_response(&r))
        }
        "commit" => {
            let p: CommitParams = parse_params(raw)?;
            let conn_id = p.conn_id;
            let r = ask(id, conn_id, p, Cmd::Commit).await?;
            Ok(ok_response(&r))
        }
        "schemaMetadata" => {
            let p: SchemaMetadataParams = parse_params(raw)?;
            let conn_id = p.conn_id;
            let r = ask(id, conn_id, p, Cmd::SchemaMetadata).await?;
            Ok(ok_response(&r))
        }
        "tableStats" => {
            let p: SchemaMetadataParams = parse_params(raw)?;
            let conn_id = p.conn_id;
            let r = ask(id, conn_id, p, Cmd::TableStats).await?;
            Ok(ok_response(&r))
        }
        "countRows" => {
            let p: TableParams = parse_params(raw)?;
            let conn_id = p.conn_id;
            let r = ask(id, conn_id, p, Cmd::CountRows).await?;
            Ok(ok_response(&r))
        }
        "createForeignKey" => {
            let p: CreateForeignKeyParams = parse_params(raw)?;
            let conn_id = p.conn_id;
            let r = ask(id, conn_id, p, Cmd::CreateForeignKey).await?;
            Ok(ok_response(&r))
        }
        "tableRows" => {
            let p: TableRowsParams = parse_params(raw)?;
            let conn_id = p.conn_id;
            let r = ask(id, conn_id, p, Cmd::TableRows).await?;
            Ok(ok_response(&r))
        }
        // Chỉ bản debug: để test thấy panic trong task tokio thành `internal`.
        #[cfg(debug_assertions)]
        "__panic" => panic!("test panic in task"),
        _ => Err(DbError::new(INVALID_REQUEST, "unknown method")),
    }
}

/// Xử lý một request JSON, luôn trả response JSON hợp lệ (JSON sai cũng thành lỗi `invalidRequest`).
pub async fn dispatch(req: &[u8]) -> Vec<u8> {
    let result = match serde_json::from_slice::<Request>(req) {
        Ok(req) => route(&req).await,
        Err(e) => Err(DbError::new(
            INVALID_REQUEST,
            format!("invalid request: {e}"),
        )),
    };
    result.unwrap_or_else(|e| error_response(&e))
}

#[cfg(test)]
#[path = "../tests/unit/dispatch.rs"]
mod tests;
