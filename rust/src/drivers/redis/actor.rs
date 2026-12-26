//! Actor của một connection Redis: nhận lệnh tuần tự, chạy từng lệnh Redis, giữ cursor (phần
//! reply còn dòng) giữa các lệnh `fetch`.
//!
//! Vị trí trong luồng: `redis::open` dựng actor bằng `drivers::actor::spawn_actor`; `dispatch::ask`
//! gửi `Cmd` qua kênh `mpsc`; vòng `actor::run` nhận lệnh rồi gọi `impl Driver for Session` ở file
//! này, kết quả trả qua kênh `oneshot` trong `Job`. Chỉ actor này dùng `Session` nên không cần
//! khoá (giống `mongodb::actor`).
//!
//! Một request `execute` có thể chứa nhiều lệnh (mỗi dòng một lệnh, xem `command`), chạy lần lượt
//! và dừng ở lệnh lỗi đầu tiên. Mỗi lệnh thành một `StatementResult` loại `rows` (Redis không có
//! "số dòng bị ảnh hưởng"; `SET` cho một dòng `OK`, `DEL` cho một dòng số key đã xoá). Reply nằm
//! trọn trong RAM (Redis gửi nguyên reply một lần), nên cursor chỉ là vị trí đọc dở trong reply
//! (`value::Reply`); chỉ lệnh cuối giữ cursor để `fetch` tiếp.
//!
//! Huỷ: Redis không dừng được lệnh đang chạy. Lệnh người dùng chạy bị huỷ còn được chờ reply
//! (`CancelWait`), lệnh app tự sinh thì không. Thôi chờ thì actor thả cả connection (đóng
//! TCP rồi server bỏ lệnh đang chờ như `BLPOP`) và nối lại ở lệnh kế tiếp. Hệ quả: trạng thái
//! gắn với connection mất đi (`MULTI`/`WATCH` dở, `CLIENT SETNAME`, `CLIENT REPLY`...); DB đang
//! chọn được nhớ nên không về DB 0. Lệnh nặng tự chạy tới khi xong trên server (Redis đơn luồng,
//! ví dụ `DEBUG SLEEP 30` vẫn chiếm server 30 giây) nên nối lại ngay sau đó có thể phải chờ.
//!
//! Khái niệm Rust xuất hiện ở đây:
//! - `tokio::select!`: chờ nhiều future cùng lúc, cái nào xong trước thì chạy nhánh của nó và các
//!   future còn lại bị thả (giống `select` của Go trên nhiều channel).
//! - `Option::take`: lấy giá trị ra khỏi `Option` và để lại `None` (dùng để thả connection).

use super::command::{self, Command};
use super::docs;
use super::value::{self, Reply};
use super::{Live, Target};
use crate::context::CancelSignal;
use crate::drivers::actor::{Driver, Methods, Running};
use crate::drivers::cancel_wait::{
    CancelWait, cancelled_statement, not_run_statement, settle_cancelled,
};
use crate::drivers::common::{
    Cursor, Limits, Page, PageBuilder, cancelled, elapsed_ms, rows_statement, statement_error,
};
use crate::protocol::{
    CANCELLED, DbError, DbResult, ExecuteResult, ListDatabasesResult, OPEN_FAILED, SQL_ERROR,
    SchemaMetadataParams, SchemaMetadataResult, StatementResult,
};
use redis::ErrorKind;
use std::time::Instant;

/// Connection đang mở cùng thông tin để nối lại.
pub struct Session {
    /// `None` sau khi bị thả (huỷ hoặc mất kết nối) và chưa nối lại.
    live: Option<Live>,
    /// Cách nối (gồm DB hiện tại và mode TLS/giao thức đã chọn lúc mở).
    target: Target,
}

impl Session {
    pub fn new(live: Live, target: Target) -> Self {
        Self {
            live: Some(live),
            target,
        }
    }

    /// Bảo đảm có connection dùng được, nối lại nếu vừa bị thả. Việc nối lại cũng có thể bị huỷ.
    async fn ensure_connected(&mut self, cancel: &CancelSignal) -> DbResult<&mut Live> {
        if self.live.is_none() {
            let live = tokio::select! {
                biased;
                () = cancel.cancelled() => return Err(cancelled()),
                r = tokio::time::timeout(super::CONNECT_TIMEOUT, self.target.connect()) => match r {
                    Ok(Ok(live)) => live,
                    Ok(Err(f)) => {
                        return Err(DbError::new(
                            OPEN_FAILED,
                            format!("reconnect failed: {}", f.message),
                        ));
                    }
                    Err(_) => {
                        return Err(DbError::new(OPEN_FAILED, "reconnect failed: timed out"));
                    }
                },
            };
            self.live = Some(live);
        }
        // `live` vừa được đặt ở trên nên luôn có; `ok_or_else` chỉ để không dùng `unwrap`.
        self.live
            .as_mut()
            .ok_or_else(|| DbError::internal("connection missing"))
    }

    /// Gửi một lệnh và chờ reply, tới khi xong hoặc `wait` thôi chờ (thả connection, xem đầu file).
    /// Lỗi của server (reply `-ERR ...`) là `sqlError`; lỗi mạng cũng là `sqlError` và connection
    /// bị thả để lệnh sau nối lại.
    async fn send(&mut self, args: &[Vec<u8>], wait: &CancelWait<'_>) -> DbResult<redis::Value> {
        let live = self.ensure_connected(wait.signal()).await?;
        let mut cmd = redis::Cmd::new();
        for arg in args {
            cmd.arg(arg.as_slice());
        }
        // `run` poll future một lần trước khi xem cờ huỷ, nên đã huỷ thì không đưa lệnh cho nó.
        let sent = if wait.is_cancelled() {
            None
        } else {
            wait.run(live.conn.send_packed_command(&cmd)).await
        };
        match sent {
            None => {
                self.live = None;
                Err(cancelled())
            }
            Some(Ok(redis::Value::ServerError(e))) => {
                Err(DbError::new(SQL_ERROR, value::server_error_text(&e)))
            }
            Some(Ok(reply)) => Ok(reply),
            Some(Err(e)) => {
                // Lỗi của server (khi crate gộp lỗi vào `Err`) thì connection còn dùng được.
                if !matches!(e.kind(), ErrorKind::Server(_)) {
                    self.live = None;
                }
                Err(DbError::new(SQL_ERROR, super::error_text(&e)))
            }
        }
    }
}

/// Số db khi `CONFIG GET databases` không dùng được (mặc định của Redis).
const DEFAULT_DATABASES: u32 = 16;
/// Số db tối đa trả về (cũng là giới hạn ô số db của profile), chặn server báo số vô lý.
const MAX_DATABASES: u32 = 65_536;

/// Lệnh chỉ đọc; tên ngoài danh sách coi là có ghi.
const READ_COMMANDS: [&str; 40] = [
    "get",
    "mget",
    "strlen",
    "exists",
    "type",
    "ttl",
    "pttl",
    "keys",
    "scan",
    "hget",
    "hmget",
    "hgetall",
    "hkeys",
    "hvals",
    "hlen",
    "hscan",
    "lrange",
    "llen",
    "lindex",
    "smembers",
    "scard",
    "sismember",
    "sscan",
    "zrange",
    "zscore",
    "zcard",
    "zscan",
    "xrange",
    "xlen",
    "info",
    "ping",
    "echo",
    "dbsize",
    "select",
    "config",
    "client",
    "command",
    "memory",
    "object",
    "time",
];

fn writes(args: &[Vec<u8>]) -> bool {
    args.first().is_some_and(|name| {
        !READ_COMMANDS
            .iter()
            .any(|read| name.eq_ignore_ascii_case(read.as_bytes()))
    })
}

/// Số db của server (`CONFIG GET databases`): trả `"0".."n-1"`. Lệnh lỗi (bị chặn trên server
/// quản lý, ACL) hay giá trị không phải số dương thì dùng 16, không báo lỗi; chỉ huỷ mới là lỗi.
async fn databases(session: &mut Session, cancel: &CancelSignal) -> DbResult<ListDatabasesResult> {
    let args = [b"CONFIG".to_vec(), b"GET".to_vec(), b"databases".to_vec()];
    let count = match session.send(&args, &CancelWait::app(cancel)).await {
        Ok(value) => database_count(&value),
        Err(e) if e.code == CANCELLED => return Err(e),
        Err(_) => None,
    };
    let count = count.unwrap_or(DEFAULT_DATABASES).min(MAX_DATABASES);
    Ok(ListDatabasesResult {
        databases: (0..count).map(|n| n.to_string()).collect(),
    })
}

/// Giá trị `databases` trong reply của `CONFIG GET`: mảng phẳng `[tên, giá trị]` (RESP2) hoặc
/// map (RESP3). `None` nếu thiếu hoặc không phải số dương.
fn database_count(value: &redis::Value) -> Option<u32> {
    let text = match value {
        redis::Value::Array(items) => items.get(1)?,
        redis::Value::Map(pairs) => &pairs.first()?.1,
        _ => return None,
    };
    let text = match text {
        redis::Value::BulkString(b) => std::str::from_utf8(b).ok()?,
        redis::Value::SimpleString(s) => s.as_str(),
        _ => return None,
    };
    text.parse::<u32>().ok().filter(|&n| n > 0)
}

/// Cursor đang mở của lệnh cuối: phần reply chưa đưa vào trang nào.
pub struct Held {
    id: u64,
    reply: Reply,
}

impl Held {
    /// Lấy dòng từ reply cho tới khi trang đầy hoặc hết dòng.
    fn fill(&mut self, builder: &mut PageBuilder) {
        fill(&mut self.reply, builder);
    }
}

/// Chuyển dòng của `reply` vào `builder` cho tới khi trang đầy (đủ `pageSize` hoặc `maxPageBytes`)
/// hoặc hết dòng.
fn fill(reply: &mut Reply, builder: &mut PageBuilder) {
    while !builder.is_full() {
        #[cfg(feature = "bench-timing")]
        let started = Instant::now();
        let Some(row) = reply.next_row() else { break };
        #[cfg(feature = "bench-timing")]
        builder.add_convert(started.elapsed());
        builder.push(row);
    }
}

impl Cursor for Held {
    fn id(&self) -> u64 {
        self.id
    }

    fn is_user(&self) -> bool {
        true
    }

    /// Đọc trang kế từ reply đã có trong RAM; không chờ mạng nên không cần kiểm huỷ.
    async fn next_page(&mut self, limits: Limits, _wait: &CancelWait<'_>) -> DbResult<Page> {
        let mut builder = PageBuilder::new(limits);
        self.fill(&mut builder);
        Ok(builder.finish(self.reply.is_done()))
    }
}

/// Redis chỉ hỗ trợ `execute`, `fetch`, `listDatabases` và `schemaMetadata`; các lệnh khác dùng mặc định của `Driver`
/// (`invalidRequest` "method not supported by driver").
impl Driver for Session {
    type Cursor<'a> = Held;
    type RowsCursor<'a> = Held;

    const METHODS: Methods = Methods {
        list_databases: true,
        schema_metadata: true,
        ..Methods::NONE
    };

    async fn execute(
        &mut self,
        sql: &str,
        limits: Limits,
        cancel: &CancelSignal,
        cursor_id: u64,
        running: &Running,
    ) -> (DbResult<ExecuteResult>, Option<Held>) {
        let Executed { res, wrote, held } = execute(self, sql, limits, cancel, cursor_id).await;
        // Gỡ `running` TRƯỚC khi kiểm cờ huỷ: từ đây `cancel` không còn tác dụng.
        running.done();
        let mut statements = match res {
            Ok(statements) => statements,
            Err(e) => return (Err(e), None),
        };
        let held = settle_cancelled(&mut statements, held, &CancelWait::user(cancel)).await;
        (Ok(ExecuteResult { statements, wrote }), held)
    }

    async fn list_databases(&mut self, cancel: &CancelSignal) -> DbResult<ListDatabasesResult> {
        databases(self, cancel).await
    }

    /// Danh sách lệnh của server (`COMMAND DOCS`, Redis >= 7). Lệnh lỗi (server cũ, bị chặn, mất
    /// mạng) không phải lỗi của request: trả `commands: None` để FE dùng danh sách cố định.
    async fn schema_metadata(
        &mut self,
        _p: &SchemaMetadataParams,
        cancel: &CancelSignal,
    ) -> DbResult<SchemaMetadataResult> {
        let args = [b"COMMAND".to_vec(), b"DOCS".to_vec()];
        let commands = match self.send(&args, &CancelWait::app(cancel)).await {
            Ok(reply) => docs::commands(&reply),
            Err(e) if e.code == CANCELLED => return Err(e),
            Err(_) => None,
        };
        Ok(SchemaMetadataResult {
            schemas: Vec::new(),
            commands,
        })
    }

    /// Thả connection (đóng TCP) rồi mới báo xong.
    async fn close(self) {
        drop(self);
    }
}

/// Kết quả của `execute`.
struct Executed {
    /// Kết quả từng lệnh; huỷ cũng nằm trong từng lệnh.
    res: DbResult<Vec<StatementResult>>,
    /// Có lệnh ghi đã chạy xong.
    wrote: bool,
    /// Cursor của lệnh cuối còn dòng để actor giữ.
    held: Option<Held>,
}

/// Chạy lần lượt các lệnh trong `sql`, dừng ở lệnh lỗi đầu tiên (lỗi từng lệnh nằm trong
/// `StatementResult.error`, không làm hỏng cả request). Lỗi cú pháp ở dòng thứ k thì k-1 lệnh
/// trước vẫn chạy. Đã huỷ thì các lệnh còn lại là `notRun`.
async fn execute(
    session: &mut Session,
    sql: &str,
    limits: Limits,
    cancel: &CancelSignal,
    cursor_id: u64,
) -> Executed {
    let parsed = command::parse(sql);
    let count = parsed.commands.len();
    let mut out: Vec<StatementResult> = Vec::with_capacity(count + 1);
    let mut wrote = false;
    let wait = CancelWait::user(cancel);
    for (index, cmd) in parsed.commands.into_iter().enumerate() {
        if wait.is_cancelled() {
            out.push(not_run_statement(index, &cmd.text));
            continue;
        }
        // Chỉ lệnh cuối (không có lỗi cú pháp theo sau) được giữ cursor.
        let keep = index + 1 == count && parsed.error.is_none();
        let start = Instant::now();
        let cursor = keep.then_some(cursor_id);
        let writes = writes(&cmd.args);
        match statement(session, cmd, index, limits, &wait, cursor, start).await {
            Ok((result, reply)) => {
                wrote |= writes;
                out.push(result);
                if let Some(reply) = reply {
                    return Executed {
                        res: Ok(out),
                        wrote,
                        held: Some(Held {
                            id: cursor_id,
                            reply,
                        }),
                    };
                }
            }
            Err((e, text)) => {
                if e.code == CANCELLED {
                    out.push(cancelled_statement(index, &text, start));
                    continue;
                }
                out.push(statement_error(index, &text, start, e.message));
                return Executed {
                    res: Ok(out),
                    wrote,
                    held: None,
                };
            }
        }
    }
    if let Some(e) = parsed.error
        && !wait.is_cancelled()
    {
        out.push(statement_error(count, &e.text, Instant::now(), e.message));
    }
    Executed {
        res: Ok(out),
        wrote,
        held: None,
    }
}

/// Chạy một lệnh. `cursor` là id cursor nếu lệnh được giữ cursor (lệnh cuối). `Ok` mang
/// `StatementResult` (trang đầu) và phần reply còn dòng (chỉ khi `cursor` là `Some` và reply chưa
/// hết); `Err` mang lỗi kèm nội dung lệnh để dựng câu lỗi.
async fn statement(
    session: &mut Session,
    cmd: Command,
    index: usize,
    limits: Limits,
    wait: &CancelWait<'_>,
    cursor: Option<u64>,
    start: Instant,
) -> Result<(StatementResult, Option<Reply>), (DbError, String)> {
    let selected = cmd.selected_db();
    let Command { text, args } = cmd;
    let mut builder = PageBuilder::new(limits);
    #[cfg(feature = "bench-timing")]
    let waited = Instant::now();
    let value = session
        .send(&args, wait)
        .await
        .map_err(|e| (e, text.clone()))?;
    #[cfg(feature = "bench-timing")]
    builder.add_read(waited.elapsed());
    let first_row_ms = elapsed_ms(start);

    // `SELECT n` thành công: nhớ DB để nối lại đúng chỗ.
    if let (Some(db), redis::Value::Okay) = (selected, &value) {
        session.target.db = db;
    }

    let mut reply = Reply::new(value);
    fill(&mut reply, &mut builder);
    let done = reply.is_done();
    let columns = std::mem::take(&mut reply.columns);
    // Còn dòng và được giữ cursor thì `rows_statement` ghi `cursorId`; không giữ thì ghi `truncated`.
    let cursor = cursor.filter(|_| !done);
    let mut result = rows_statement(index, text, columns, builder.finish(done), cursor, start);
    result.first_row_ms = Some(first_row_ms);
    Ok((result, cursor.map(|_| reply)))
}

#[cfg(test)]
#[path = "../../../tests/unit/drivers/redis/actor.rs"]
mod tests;
