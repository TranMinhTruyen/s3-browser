use super::*;
use crate::drivers::{Cmd, Job};
use crate::protocol::{
    ExecuteParams, ExecuteResult, FetchParams, FetchResult, INVALID_REQUEST, TableRowsParams,
};
use futures_util::stream;
use serde_json::{Value, json};
use std::net::TcpListener;

/// Một `tokio_postgres::Error` thật (kiểu này không tự dựng được): nối tới server giả đóng
/// socket ngay khi nhận, nên lỗi ra rất nhanh và không cần Docker.
async fn real_error() -> tokio_postgres::Error {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let port = listener.local_addr().unwrap().port();
    std::thread::spawn(move || {
        // Nhận một connection rồi đóng ngay.
        drop(listener.accept());
    });
    let mut config = tokio_postgres::Config::new();
    config
        .host("127.0.0.1")
        .port(port)
        .user("u")
        .password("super-secret-pw")
        .connect_timeout(Duration::from_secs(5));
    config
        .connect(tokio_postgres::NoTls)
        .await
        .err()
        .expect("server giả đóng socket nên phải lỗi")
}

type Item = Result<i32, tokio_postgres::Error>;

// ---- COPY ----

#[test]
fn copy_is_detected_even_after_comments_and_in_scripts() {
    let first_of = |sql: &str| -> Vec<String> {
        split(Dialect::Postgres, sql)
            .into_iter()
            .map(|r| first_words(&sql[r]).0.to_ascii_lowercase())
            .collect()
    };
    assert_eq!(first_of("COPY t TO STDOUT"), ["copy"]);
    assert_eq!(first_of("copy t from stdin"), ["copy"]);
    assert_eq!(first_of("-- c\ncopy t to stdout"), ["copy"]);
    assert_eq!(first_of("/* c */ Copy (select 1) to stdout"), ["copy"]);
    assert_eq!(first_of("select 1; copy t to stdout"), ["select", "copy"]);
    // Không nhầm với câu chỉ chứa chữ `copy`.
    assert_eq!(first_of("select 'copy'"), ["select"]);
    assert_eq!(first_of("select * from copy_t"), ["select"]);
    assert_eq!(first_of("create table copy_t (a int)"), ["create"]);
}

// ---- hàm nhỏ ----

#[test]
fn no_params_is_an_empty_exact_size_iterator() {
    let it = no_params();
    assert_eq!(it.len(), 0);
    assert_eq!(it.count(), 0);
}

#[test]
fn raw_borrows_the_bytes_for_every_type() {
    for ty in [Type::INT4, Type::MONEY, Type::TEXT, Type::RECORD] {
        assert!(Raw::accepts(&ty), "{ty}");
    }
    let bytes = [1u8, 2, 3];
    let raw = Raw::from_sql(&Type::INT4, &bytes).ok().unwrap();
    assert_eq!(raw.0, &bytes);
    // NULL không do `Raw` xử lý: `Option<Raw>` cho `None`.
    let null = <Option<Raw<'_>> as FromSql>::from_sql_null(&Type::INT4);
    assert!(null.ok().unwrap().is_none());
}

// ---- db_error ----

#[tokio::test]
async fn db_error_is_sql_error_with_the_server_text() {
    let e = real_error().await;
    let cancel = CancelSignal::new();
    let mapped = db_error(&e, &cancel);
    assert_eq!(mapped.code, SQL_ERROR);
    assert_eq!(mapped.message, error_text(&e));
    assert!(!mapped.message.is_empty());
    // Thông báo lỗi không được chứa mật khẩu.
    assert!(!mapped.message.contains("super-secret-pw"));
}

#[tokio::test]
async fn db_error_after_cancel_is_cancelled() {
    let e = real_error().await;
    let cancel = CancelSignal::new();
    cancel.cancel();
    let mapped = db_error(&e, &cancel);
    assert_eq!(mapped.code, CANCELLED);
}

// ---- or_cancel ----

#[tokio::test]
async fn or_cancel_returns_the_value_when_not_cancelled() {
    let cancel = CancelSignal::new();
    let r = or_cancel(&cancel, async { Ok::<_, tokio_postgres::Error>(5) }).await;
    assert_eq!(r.ok(), Some(5));
}

#[tokio::test]
async fn or_cancel_maps_errors_to_sql_error() {
    let e = real_error().await;
    let text = error_text(&e);
    let cancel = CancelSignal::new();
    let r = or_cancel(&cancel, async { Err::<i32, _>(e) }).await;
    let err = r.err().unwrap();
    assert_eq!(err.code, SQL_ERROR);
    assert_eq!(err.message, text);
}

#[tokio::test]
async fn or_cancel_prefers_cancellation_even_when_the_future_is_ready() {
    let cancel = CancelSignal::new();
    cancel.cancel();
    let r = or_cancel(&cancel, async { Ok::<_, tokio_postgres::Error>(5) }).await;
    assert_eq!(r.err().unwrap().code, CANCELLED);
}

#[tokio::test]
async fn or_cancel_stops_waiting_when_cancelled_later() {
    let cancel = CancelSignal::new();
    let never = std::future::pending::<Item>();
    let (r, ()) = tokio::join!(or_cancel(&cancel, never), async {
        tokio::task::yield_now().await;
        cancel.cancel();
    });
    assert_eq!(r.err().unwrap().code, CANCELLED);
}

// ---- next_item ----

#[tokio::test]
async fn next_item_yields_items_then_none() {
    let cancel = CancelSignal::new();
    let mut s = stream::iter(vec![Ok(1), Ok(2)] as Vec<Item>);
    assert!(matches!(next_item(&mut s, &cancel).await, Ok(Some(1))));
    assert!(matches!(next_item(&mut s, &cancel).await, Ok(Some(2))));
    assert!(matches!(next_item(&mut s, &cancel).await, Ok(None)));
}

#[tokio::test]
async fn next_item_reports_server_errors() {
    let e = real_error().await;
    let text = error_text(&e);
    let cancel = CancelSignal::new();
    let mut s = stream::iter(vec![Err(e)] as Vec<Item>);
    match next_item(&mut s, &cancel).await {
        Err(Fail::Server(err)) => {
            assert_eq!(err.code, SQL_ERROR);
            assert_eq!(err.message, text);
        }
        _ => panic!("phải là lỗi của server"),
    }
}

#[tokio::test]
async fn next_item_turns_server_errors_into_cancelled_after_cancel() {
    // Server báo "canceling statement" sau yêu cầu huỷ: người dùng thấy `cancelled`.
    let e = real_error().await;
    let cancel = CancelSignal::new();
    cancel.cancel();
    let mut s = stream::iter(vec![Err(e)] as Vec<Item>);
    match next_item(&mut s, &cancel).await {
        Err(Fail::Server(err)) => assert_eq!(err.code, CANCELLED),
        _ => panic!("phải là lỗi cancelled"),
    }
}

#[tokio::test]
async fn next_item_fast_path_ignores_a_cancel_flag_when_a_row_is_buffered() {
    // Dòng đã nằm sẵn trong buffer thì lấy luôn; vòng `next_page` mới là nơi kiểm cờ huỷ.
    let cancel = CancelSignal::new();
    cancel.cancel();
    let mut s = stream::iter(vec![Ok(7)] as Vec<Item>);
    assert!(matches!(next_item(&mut s, &cancel).await, Ok(Some(7))));
}

#[tokio::test]
async fn next_item_stops_waiting_when_cancelled() {
    let cancel = CancelSignal::new();
    let mut s = stream::pending::<Item>();
    let (r, ()) = tokio::join!(next_item(&mut s, &cancel), async {
        tokio::task::yield_now().await;
        cancel.cancel();
    });
    assert!(matches!(r, Err(Fail::Cancelled)));
}

#[tokio::test]
async fn next_item_returns_cancelled_at_once_when_already_cancelled_and_idle() {
    let cancel = CancelSignal::new();
    cancel.cancel();
    let mut s = stream::pending::<Item>();
    assert!(matches!(
        next_item(&mut s, &cancel).await,
        Err(Fail::Cancelled)
    ));
}

// ---- drop_if_cancelled ----

#[tokio::test]
async fn drop_if_cancelled_without_a_cursor_keeps_the_result() {
    let cancel = CancelSignal::new();
    let (res, held) = drop_if_cancelled(Ok(3), None, &cancel).await;
    assert_eq!(res.ok(), Some(3));
    assert!(held.is_none());
    // Cờ huỷ bật mà không có cursor thì kết quả giữ nguyên (không có gì để bỏ).
    cancel.cancel();
    let (res, held) = drop_if_cancelled(Ok(4), None, &cancel).await;
    assert_eq!(res.ok(), Some(4));
    assert!(held.is_none());
    let (res, _) = drop_if_cancelled::<i32>(
        Err(DbError::new(
            INVALID_REQUEST,
            "method not supported by driver",
        )),
        None,
        &cancel,
    )
    .await;
    assert_eq!(res.err().unwrap().code, INVALID_REQUEST);
}

// ---- create_foreign_key: huỷ ----

/// Câu mà `fk_params` dựng ra.
const FK_SQL: &str = r#"ALTER TABLE "s"."c" ADD CONSTRAINT "fk" FOREIGN KEY ("pid") REFERENCES "s"."p" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION"#;

fn fk_params() -> CreateForeignKeyParams {
    serde_json::from_value(serde_json::json!({
        "connId": 1, "schema": "s", "table": "c", "column": "pid", "refSchema": "s",
        "refTable": "p", "refColumn": "id", "name": "fk",
        "onDelete": "NO ACTION", "onUpdate": "NO ACTION"
    }))
    .unwrap()
}

/// Cách server giả đáp một câu nó vừa nhận.
enum Reply {
    /// Gửi một dòng dữ liệu; câu vẫn đang chạy, chờ lệnh kế của test.
    Row(&'static str),
    /// Chạy xong: `CommandComplete` (bước `prepare`: mô tả câu).
    Done,
    /// `ErrorResponse` (57014).
    Fail,
    /// Đóng connection, không trả lời.
    Close,
    /// Một dòng của câu tìm bảng (`schema::find_relation`): table thường (`relkind` = `r`).
    Relation,
}

/// Server giả nói giao thức PostgreSQL: test nhận được từng câu server đã đọc và quyết định lúc
/// nào, đáp thế nào, nên thứ tự huỷ / trả lời là cố định (không cần Docker, không đua).
struct FakePg {
    queries: tokio::sync::mpsc::UnboundedReceiver<String>,
    replies: std::sync::mpsc::Sender<Reply>,
    /// Mỗi `CancelRequest` server nhận được.
    cancels: tokio::sync::mpsc::UnboundedReceiver<()>,
}

impl FakePg {
    async fn cancel_request(&mut self) {
        within(self.cancels.recv())
            .await
            .expect("server giả đã đóng");
    }

    /// Không có `CancelRequest` nào; chờ ngắn cho byte đang trên socket.
    async fn assert_no_cancel_request(&mut self) {
        let got = tokio::time::timeout(Duration::from_millis(200), self.cancels.recv()).await;
        assert!(got.is_err(), "đã gửi huỷ phía server");
    }

    /// Câu kế tiếp server đọc được.
    async fn query(&mut self) -> String {
        within(self.queries.recv())
            .await
            .expect("server giả đã đóng")
    }

    fn reply(&self, reply: Reply) {
        self.replies.send(reply).unwrap();
    }
}

/// Chặn treo khi code sai (giới hạn thời gian, không phải sleep).
async fn within<T>(fut: impl Future<Output = T>) -> T {
    tokio::time::timeout(Duration::from_secs(10), fut)
        .await
        .expect("treo")
}

/// Gói tin backend: 1 byte loại, 4 byte độ dài (tính cả chính nó), phần thân.
fn message(tag: u8, body: &[u8]) -> Vec<u8> {
    let mut out = vec![tag];
    out.extend_from_slice(&(body.len() as u32 + 4).to_be_bytes());
    out.extend_from_slice(body);
    out
}

fn read_body(socket: &mut std::net::TcpStream) -> std::io::Result<Vec<u8>> {
    use std::io::Read;
    let mut len = [0u8; 4];
    socket.read_exact(&mut len)?;
    let mut body = vec![0u8; u32::from_be_bytes(len) as usize - 4];
    socket.read_exact(&mut body)?;
    Ok(body)
}

fn ready_for_query() -> Vec<u8> {
    message(b'Z', b"I")
}

fn server_error() -> Vec<u8> {
    message(
        b'E',
        b"SERROR\0VERROR\0C57014\0Mcanceling statement due to user request\0\0",
    )
}

/// Câu có cột kết quả (server giả chỉ cần phân biệt đủ cho các câu của test).
fn returns_rows(sql: &str) -> bool {
    ["select", "with", "explain"]
        .iter()
        .any(|w| sql.starts_with(w))
        || sql.contains("returning")
        // Câu của `tableRows`.
        || sql.starts_with("SELECT * FROM")
}

/// Câu tìm bảng của `tableRows`: hai tham số text, bốn cột (`oid`, `relkind`, hai cột NULL được).
const FIND_RELATION: &str = "SELECT c.oid";

fn relation_description() -> Vec<u8> {
    let mut body = 4i16.to_be_bytes().to_vec();
    for (name, oid) in [("oid", 26u32), ("kind", 25), ("key", 25), ("def", 25)] {
        body.extend_from_slice(name.as_bytes());
        body.push(0);
        body.extend_from_slice(&0i32.to_be_bytes());
        body.extend_from_slice(&0i16.to_be_bytes());
        body.extend_from_slice(&oid.to_be_bytes());
        body.extend_from_slice(&(-1i16).to_be_bytes());
        body.extend_from_slice(&(-1i32).to_be_bytes());
        body.extend_from_slice(&0i16.to_be_bytes());
    }
    message(b'T', &body)
}

fn relation_row() -> Vec<u8> {
    let body = [
        &4i16.to_be_bytes()[..],
        &4i32.to_be_bytes(),
        &1u32.to_be_bytes(),
        &1i32.to_be_bytes(),
        b"r",
        &(-1i32).to_be_bytes(),
        &(-1i32).to_be_bytes(),
    ]
    .concat();
    message(b'D', &body)
}

/// Một cột `v`: `text` (đọc nhị phân), riêng câu chứa `geom` trả `point` (ngoài danh sách kiểu nên
/// driver đọc bằng simple query).
fn row_description(sql: &str) -> Vec<u8> {
    let oid: u32 = if sql.contains("geom") { 600 } else { 25 };
    let body = [
        &1i16.to_be_bytes()[..],
        b"v\0",
        &0i32.to_be_bytes(),
        &0i16.to_be_bytes(),
        &oid.to_be_bytes(),
        &(-1i16).to_be_bytes(),
        &(-1i32).to_be_bytes(),
        &0i16.to_be_bytes(),
    ]
    .concat();
    message(b'T', &body)
}

fn data_row(value: &str) -> Vec<u8> {
    let body = [
        &1i16.to_be_bytes()[..],
        &(value.len() as i32).to_be_bytes(),
        value.as_bytes(),
    ]
    .concat();
    message(b'D', &body)
}

fn command_complete(sql: &str, rows: usize) -> Vec<u8> {
    let tag = match sql.split_whitespace().next().unwrap_or_default() {
        "" => return message(b'I', b""),
        "update" => "UPDATE 1".to_owned(),
        "insert" => "INSERT 0 1".to_owned(),
        "select" | "with" => format!("SELECT {rows}"),
        "begin" => "BEGIN".to_owned(),
        "commit" | "COMMIT" => "COMMIT".to_owned(),
        "ROLLBACK" => "ROLLBACK".to_owned(),
        _ => "ALTER TABLE".to_owned(),
    };
    message(b'C', format!("{tag}\0").as_bytes())
}

/// Đáp câu đang chạy theo lệnh của test; `header` đi trước dòng đầu hoặc trước lúc kết thúc.
/// Trả `false` khi phải đóng connection.
fn answer(
    socket: &mut std::net::TcpStream,
    replies: &std::sync::mpsc::Receiver<Reply>,
    sql: &str,
    header: Vec<u8>,
) -> std::io::Result<bool> {
    use std::io::Write;
    let mut header = Some(header);
    let mut rows = 0;
    loop {
        let reply = replies.recv();
        let mut out = header.take().unwrap_or_default();
        let finished = match reply {
            Ok(Reply::Row(value)) => {
                rows += 1;
                out.extend(data_row(value));
                false
            }
            Ok(Reply::Done) => {
                out.extend(command_complete(sql, rows));
                out.extend(ready_for_query());
                true
            }
            Ok(Reply::Fail) => {
                out.extend(server_error());
                out.extend(ready_for_query());
                true
            }
            Ok(Reply::Relation) => {
                rows += 1;
                out.extend(relation_row());
                false
            }
            Ok(Reply::Close) | Err(_) => return Ok(false),
        };
        socket.write_all(&out)?;
        if finished {
            return Ok(true);
        }
    }
}

/// Câu của giao thức mở rộng được báo cho test là `prepare: <sql>` / `execute: <sql>`; câu simple
/// query được báo nguyên văn.
fn serve(
    mut socket: std::net::TcpStream,
    queries: tokio::sync::mpsc::UnboundedSender<String>,
    replies: std::sync::mpsc::Receiver<Reply>,
) -> std::io::Result<()> {
    use std::io::{Read, Write};
    let cstr = |bytes: &[u8]| {
        let end = bytes.iter().position(|&b| b == 0).unwrap_or(bytes.len());
        String::from_utf8_lossy(&bytes[..end]).into_owned()
    };
    // StartupMessage (không có byte loại) → AuthenticationOk + ReadyForQuery.
    read_body(&mut socket)?;
    socket.write_all(&[message(b'R', &0u32.to_be_bytes()), ready_for_query()].concat())?;
    let mut statements = std::collections::HashMap::<String, String>::new();
    let (mut parsed, mut bound, mut execute) = (None::<(String, u16)>, String::new(), false);
    let mut close = false;
    loop {
        let mut tag = [0u8; 1];
        socket.read_exact(&mut tag)?;
        let body = read_body(&mut socket)?;
        match tag[0] {
            b'Q' => {
                let sql = cstr(&body);
                let header = if returns_rows(&sql) && sql.contains("geom") {
                    row_description(&sql)
                } else {
                    Vec::new()
                };
                if queries.send(sql.clone()).is_err()
                    || !answer(&mut socket, &replies, &sql, header)?
                {
                    return Ok(());
                }
            }
            b'P' => {
                let name = cstr(&body);
                let rest = &body[name.len() + 1..];
                let sql = cstr(rest);
                let n = &rest[sql.len() + 1..];
                parsed = Some((sql.clone(), u16::from_be_bytes([n[0], n[1]])));
                statements.insert(name, sql);
            }
            b'B' => {
                let portal = cstr(&body);
                let name = cstr(&body[portal.len() + 1..]);
                bound = statements.get(&name).cloned().unwrap_or_default();
            }
            b'D' => {}
            b'E' => execute = true,
            b'C' => close = true,
            b'S' => {
                if let Some((sql, params)) = parsed.take() {
                    if queries.send(format!("prepare: {sql}")).is_err() {
                        return Ok(());
                    }
                    let out = match replies.recv() {
                        Ok(Reply::Done) => {
                            let relation = sql.starts_with(FIND_RELATION);
                            let params = if relation { 2 } else { params };
                            let mut types = params.to_be_bytes().to_vec();
                            for _ in 0..params {
                                types.extend(25u32.to_be_bytes());
                            }
                            let columns = if relation {
                                relation_description()
                            } else if returns_rows(&sql) {
                                row_description(&sql)
                            } else {
                                message(b'n', b"")
                            };
                            [message(b'1', b""), message(b't', &types), columns].concat()
                        }
                        Ok(Reply::Fail) => server_error(),
                        _ => return Ok(()),
                    };
                    socket.write_all(&[out, ready_for_query()].concat())?;
                } else if std::mem::take(&mut execute) {
                    let header = message(b'2', b"");
                    if queries.send(format!("execute: {bound}")).is_err()
                        || !answer(&mut socket, &replies, &bound, header)?
                    {
                        return Ok(());
                    }
                } else if std::mem::take(&mut close) {
                    // Đóng prepared statement (lúc `Statement` bị drop): test không cần biết.
                    socket.write_all(&[message(b'3', b""), ready_for_query()].concat())?;
                }
            }
            _ => return Ok(()),
        }
    }
}

/// `PgActor` thật nối tới server giả.
async fn fake_actor() -> (PgActor, FakePg) {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let addr = listener.local_addr().unwrap();
    let (query_tx, queries) = tokio::sync::mpsc::unbounded_channel();
    let (replies, reply_rx) = std::sync::mpsc::channel();
    let (cancel_tx, cancels) = tokio::sync::mpsc::unbounded_channel();
    std::thread::spawn(move || {
        let Ok((socket, _)) = listener.accept() else {
            return;
        };
        std::thread::spawn(move || {
            let _ = serve(socket, query_tx, reply_rx);
        });
        // Các connection sau là `CancelRequest` (16 byte): đọc rồi đóng để bên gửi không chờ.
        for mut cancel in listener.incoming().flatten() {
            if std::io::Read::read_exact(&mut cancel, &mut [0u8; 16]).is_ok() {
                let _ = cancel_tx.send(());
            }
        }
    });
    let mut config = tokio_postgres::Config::new();
    config
        .host("127.0.0.1")
        .port(addr.port())
        .user("u")
        .ssl_mode(tokio_postgres::config::SslMode::Disable);
    let (client, connection) = within(config.connect(tokio_postgres::NoTls))
        .await
        .expect("nối server giả");
    let conn_task = tokio::spawn(async move {
        let _ = connection.await;
    });
    let target = CancelTarget {
        token: client.cancel_token(),
        host: "127.0.0.1".to_owned(),
        addr,
        tls: None,
    };
    let actor = PgActor {
        session: Session::new(client, target, Arc::default()),
        conn_task,
    };
    let server = FakePg {
        queries,
        replies,
        cancels,
    };
    (actor, server)
}

/// Connection còn dùng được: câu mới tới server và nhận đúng phản hồi của nó.
async fn assert_usable(pg: &PgActor, server: &mut FakePg) {
    let next = within(pg.session.client.batch_execute("select 'next'"));
    let (done, ()) = tokio::join!(next, async {
        // Câu đầu tiên server đọc từ đây phải là câu này: không có câu nào bị gửi thừa trước nó.
        assert_eq!(server.query().await, "select 'next'");
        server.reply(Reply::Done);
    });
    assert!(done.is_ok(), "connection không dùng lại được");
}

#[tokio::test]
async fn create_foreign_key_already_cancelled_sends_nothing() {
    let (mut pg, mut server) = fake_actor().await;
    let cancel = CancelSignal::new();
    cancel.cancel();
    let r = within(pg.create_foreign_key(&fk_params(), &cancel)).await;
    assert_eq!(r.err().unwrap().code, CANCELLED);
    assert_usable(&pg, &mut server).await;
}

#[tokio::test]
async fn create_foreign_key_cancelled_late_but_done_by_the_server_is_ok() {
    let (mut pg, mut server) = fake_actor().await;
    let cancel = CancelSignal::new();
    let params = fk_params();
    {
        let mut run = std::pin::pin!(pg.create_foreign_key(&params, &cancel));
        assert!(run.as_mut().now_or_never().is_none());
        assert_eq!(server.query().await, FK_SQL);
        cancel.cancel();
        // Đã huỷ nhưng server chưa trả lời: chưa biết đã tạo hay chưa nên chưa được kết luận.
        assert!(
            run.as_mut().now_or_never().is_none(),
            "trả kết quả trước khi server trả lời"
        );
        server.reply(Reply::Done);
        let r = within(run).await;
        assert_eq!(r.expect("server đã tạo xong").sql, FK_SQL);
    }
    assert_usable(&pg, &mut server).await;
}

#[tokio::test]
async fn create_foreign_key_cancelled_in_flight_is_cancelled_only_after_the_server_replies() {
    let (mut pg, mut server) = fake_actor().await;
    let cancel = CancelSignal::new();
    let params = fk_params();
    {
        let mut run = std::pin::pin!(pg.create_foreign_key(&params, &cancel));
        assert!(run.as_mut().now_or_never().is_none());
        assert_eq!(server.query().await, FK_SQL);
        cancel.cancel();
        assert!(
            run.as_mut().now_or_never().is_none(),
            "trả `cancelled` trước khi server trả lời: `ALTER` vẫn có thể chạy xong"
        );
        server.reply(Reply::Fail);
        assert_eq!(within(run).await.err().unwrap().code, CANCELLED);
    }
    assert_usable(&pg, &mut server).await;
}

#[tokio::test]
async fn create_foreign_key_gives_up_after_cancel_timeout_without_a_reply() {
    let (mut pg, mut server) = fake_actor().await;
    let cancel = CancelSignal::new();
    let params = fk_params();
    {
        let mut run = std::pin::pin!(pg.create_foreign_key(&params, &cancel));
        assert!(run.as_mut().now_or_never().is_none());
        assert_eq!(server.query().await, FK_SQL);
        // Đồng hồ giả: tự nhảy tới hạn chờ kế tiếp, không sleep thật.
        tokio::time::pause();
        cancel.cancel();
        let started = tokio::time::Instant::now();
        let r = tokio::time::timeout(Duration::from_secs(60), run)
            .await
            .expect("treo: không có hạn chờ sau khi huỷ");
        let waited = started.elapsed();
        tokio::time::resume();
        assert_eq!(r.err().unwrap().code, CANCELLED);
        let limit = super::super::CANCEL_TIMEOUT;
        assert!(
            waited >= limit && waited < limit + Duration::from_secs(1),
            "chờ {waited:?}"
        );
    }
    // Phản hồi tới muộn của câu đã bỏ không được lẫn sang câu kế tiếp.
    server.reply(Reply::Fail);
    assert_usable(&pg, &mut server).await;
}

#[tokio::test]
async fn create_foreign_key_connection_lost_mid_statement_is_sql_error() {
    let (mut pg, mut server) = fake_actor().await;
    let cancel = CancelSignal::new();
    let params = fk_params();
    let run = within(pg.create_foreign_key(&params, &cancel));
    let (r, ()) = tokio::join!(run, async {
        assert_eq!(server.query().await, FK_SQL);
        server.reply(Reply::Close);
    });
    assert_eq!(r.err().unwrap().code, SQL_ERROR);
}

// ---- commit: huỷ ----

const COMMIT_UPDATE: &str = "update t set a = 1";

fn planned(sql: &str) -> Planned {
    Planned {
        kind: "update",
        key: "1".to_owned(),
        sql: sql.to_owned(),
        params: Vec::new(),
        error: None,
    }
}

/// Câu kế tiếp server đọc được trong lúc `run` chạy; `run` xong trước là sai.
async fn query_while<T>(
    run: &mut (impl Future<Output = T> + Unpin),
    server: &mut FakePg,
) -> String {
    tokio::select! {
        biased;
        q = server.query() => q,
        _ = run => panic!("kết thúc khi server chưa nhận đủ các câu"),
    }
}

/// Chạy `commit_planned` (một thay đổi) tới lúc server nhận `COMMIT` mà chưa trả lời.
async fn until_committing<T>(run: &mut (impl Future<Output = T> + Unpin), server: &mut FakePg) {
    for event in [
        "START TRANSACTION".to_owned(),
        format!("prepare: {COMMIT_UPDATE}"),
        format!("execute: {COMMIT_UPDATE}"),
    ] {
        assert_eq!(query_while(run, server).await, event);
        server.reply(Reply::Done);
    }
    assert_eq!(query_while(run, server).await, "COMMIT");
}

#[tokio::test]
async fn commit_cancelled_while_committing_but_done_by_the_server_is_ok() {
    let (mut pg, mut server) = fake_actor().await;
    let cancel = CancelSignal::new();
    let changes = [planned(COMMIT_UPDATE)];
    {
        let mut run = std::pin::pin!(commit_planned(&mut pg.session.client, &changes, &cancel));
        until_committing(&mut run, &mut server).await;
        cancel.cancel();
        assert!(
            run.as_mut().now_or_never().is_none(),
            "trả kết quả trước khi server trả lời `COMMIT`"
        );
        server.reply(Reply::Done);
        let r = within(run)
            .await
            .expect("server đã commit nên phải là `ok`");
        assert_eq!((r.applied, r.total), (1, 1));
        assert!(r.failure.is_none());
    }
    assert_usable(&pg, &mut server).await;
}

#[tokio::test]
async fn commit_cancelled_while_committing_is_cancelled_only_after_the_server_replies() {
    let (mut pg, mut server) = fake_actor().await;
    let cancel = CancelSignal::new();
    let changes = [planned(COMMIT_UPDATE)];
    {
        let mut run = std::pin::pin!(commit_planned(&mut pg.session.client, &changes, &cancel));
        until_committing(&mut run, &mut server).await;
        cancel.cancel();
        assert!(
            run.as_mut().now_or_never().is_none(),
            "trả `cancelled` trước khi server trả lời: `COMMIT` vẫn có thể thành công"
        );
        server.reply(Reply::Fail);
        assert_eq!(within(run).await.err().unwrap().code, CANCELLED);
    }
    assert_usable(&pg, &mut server).await;
}

#[tokio::test]
async fn commit_gives_up_after_cancel_timeout_without_a_reply() {
    let (mut pg, mut server) = fake_actor().await;
    let cancel = CancelSignal::new();
    let changes = [planned(COMMIT_UPDATE)];
    let mut run = std::pin::pin!(commit_planned(&mut pg.session.client, &changes, &cancel));
    until_committing(&mut run, &mut server).await;
    tokio::time::pause();
    cancel.cancel();
    let started = tokio::time::Instant::now();
    let r = tokio::time::timeout(Duration::from_secs(60), run)
        .await
        .expect("treo: không có hạn chờ sau khi huỷ");
    let waited = started.elapsed();
    tokio::time::resume();
    assert_eq!(r.err().unwrap().code, CANCELLED);
    let limit = super::super::CANCEL_TIMEOUT;
    assert!(
        waited >= limit && waited < limit + Duration::from_secs(1),
        "chờ {waited:?}"
    );
}

#[tokio::test]
async fn commit_rejected_by_the_server_without_cancel_is_sql_error() {
    let (mut pg, mut server) = fake_actor().await;
    let cancel = CancelSignal::new();
    let changes = [planned(COMMIT_UPDATE)];
    {
        let mut run = std::pin::pin!(commit_planned(&mut pg.session.client, &changes, &cancel));
        until_committing(&mut run, &mut server).await;
        server.reply(Reply::Fail);
        assert_eq!(within(run).await.err().unwrap().code, SQL_ERROR);
    }
    assert_usable(&pg, &mut server).await;
}

#[tokio::test]
async fn commit_cancelled_during_a_change_rolls_back_and_never_commits() {
    let (mut pg, mut server) = fake_actor().await;
    let cancel = CancelSignal::new();
    let changes = [planned(COMMIT_UPDATE), planned("update t set a = 2")];
    {
        let mut run = std::pin::pin!(commit_planned(&mut pg.session.client, &changes, &cancel));
        for event in [
            "START TRANSACTION".to_owned(),
            format!("prepare: {COMMIT_UPDATE}"),
        ] {
            assert_eq!(query_while(&mut run, &mut server).await, event);
            server.reply(Reply::Done);
        }
        assert_eq!(
            query_while(&mut run, &mut server).await,
            format!("execute: {COMMIT_UPDATE}")
        );
        cancel.cancel();
        let early = run.as_mut().now_or_never();
        server.reply(Reply::Done);
        let (r, ()) = match early {
            Some(r) => (r, {
                assert_eq!(server.query().await, "ROLLBACK");
                server.reply(Reply::Done);
            }),
            None => tokio::join!(within(run), async {
                assert_eq!(server.query().await, "ROLLBACK");
                server.reply(Reply::Done);
            }),
        };
        assert_eq!(r.err().unwrap().code, CANCELLED);
    }
    assert_usable(&pg, &mut server).await;
}

// ---- execute: huỷ ----

type Response = tokio::sync::oneshot::Receiver<DbResult<ExecuteResult>>;

/// `PgActor` thật chạy trong vòng actor thật, nối server giả.
async fn fake_run() -> (tokio::sync::mpsc::Sender<Cmd>, FakePg) {
    let (pg, server) = fake_actor().await;
    let (actor, rx) = tokio::sync::mpsc::channel(8);
    let id = crate::context::global().next_conn_id();
    tokio::spawn(crate::drivers::actor::run(id, pg, rx));
    (actor, server)
}

async fn send(
    actor: &tokio::sync::mpsc::Sender<Cmd>,
    sql: &str,
    page_size: usize,
) -> (Arc<CancelSignal>, Response) {
    let cancel = Arc::new(CancelSignal::new());
    let (reply, response) = tokio::sync::oneshot::channel();
    let params = ExecuteParams {
        conn_id: 1,
        sql: sql.to_owned(),
        page_size,
        max_page_bytes: 1 << 20,
    };
    let job = Job {
        id: 1,
        params,
        cancel: cancel.clone(),
        reply,
    };
    let sent = actor.send(Cmd::Execute(job)).await;
    assert!(sent.is_ok(), "actor đã dừng");
    (cancel, response)
}

async fn result(response: Response) -> DbResult<Vec<StatementResult>> {
    within(response)
        .await
        .expect("actor không trả lời")
        .map(|r| r.statements)
}

/// Kết quả `ok` của request một câu.
async fn only(response: Response) -> StatementResult {
    let mut statements = result(response)
        .await
        .expect("server đã làm xong nên phải là `ok`");
    assert_eq!(statements.len(), 1);
    let statement = statements.remove(0);
    assert!(statement.error.is_none(), "{:?}", statement.error);
    statement
}

fn cells(statement: &StatementResult) -> Vec<Vec<Option<&str>>> {
    statement
        .rows
        .iter()
        .flatten()
        .map(|row| row.iter().map(Option::as_deref).collect())
        .collect()
}

async fn step(server: &mut FakePg, event: &str) {
    assert_eq!(server.query().await, event);
    server.reply(Reply::Done);
}

/// Đáp `prepare`, rồi chờ server nhận `execute` của `sql` mà chưa trả lời.
async fn until_running(server: &mut FakePg, sql: &str) {
    step(server, &format!("prepare: {sql}")).await;
    assert_eq!(server.query().await, format!("execute: {sql}"));
}

/// Server chưa được trả lời gì thêm thì chưa được có kết quả. Đồng hồ giả: chạy hết việc đang sẵn
/// rồi mới nhảy tới hạn, không sleep thật.
async fn assert_pending<T>(response: &mut tokio::sync::oneshot::Receiver<T>) {
    tokio::time::pause();
    let early = tokio::time::timeout(Duration::from_secs(1), response).await;
    tokio::time::resume();
    assert!(early.is_err(), "trả kết quả trước khi server trả lời");
}

/// Như `assert_pending` khi server vừa gửi dòng: byte đang trên socket thật nên đồng hồ giả sẽ nhảy
/// trước khi chúng tới. Code đúng không bao giờ trả lời ở đây, nên hạn ngắn không làm test chập chờn.
async fn assert_pending_after_rows<T>(response: &mut tokio::sync::oneshot::Receiver<T>) {
    let early = tokio::time::timeout(Duration::from_millis(200), response).await;
    assert!(early.is_err(), "trả kết quả khi câu chưa kết thúc");
}

/// Request phải trả lời mà không cần server trả lời thêm và không chờ hết hạn huỷ.
async fn at_once<T>(mut response: tokio::sync::oneshot::Receiver<T>) -> T {
    tokio::time::pause();
    let early = tokio::time::timeout(Duration::from_secs(1), &mut response).await;
    tokio::time::resume();
    early.expect("phải trả ngay").expect("actor không trả lời")
}

/// Hạn chờ server sau khi huỷ lệnh SQL người dùng chạy (plan R16: `CANCEL_WAIT`).
const USER_WAIT: Duration = Duration::from_secs(5);

/// JSON `result` (hợp đồng Rust ↔ Go) của request mà câu đã bắt đầu: phải là `ok`.
fn json_of(r: DbResult<ExecuteResult>) -> Value {
    let r = r.unwrap_or_else(|e| {
        panic!(
            "câu đã bắt đầu thì request phải `ok`, được lỗi `{}`",
            e.code
        )
    });
    serde_json::to_value(r).unwrap()
}

async fn body(response: Response) -> Value {
    json_of(within(response).await.expect("actor không trả lời"))
}

/// Mã lỗi từng câu theo thứ tự; `""` = câu không lỗi.
fn codes(body: &Value) -> Vec<&str> {
    body["statements"]
        .as_array()
        .expect("thiếu `statements`")
        .iter()
        .map(|s| s["error"]["code"].as_str().unwrap_or_default())
        .collect()
}

/// Huỷ rồi chờ bằng đồng hồ giả: kết quả và khoảng thời gian (giả) kể từ lúc huỷ.
async fn cancel_and_wait<T>(
    cancel: &CancelSignal,
    response: tokio::sync::oneshot::Receiver<T>,
) -> (T, Duration) {
    tokio::time::pause();
    cancel.cancel();
    let started = tokio::time::Instant::now();
    let r = tokio::time::timeout(Duration::from_secs(60), response)
        .await
        .expect("treo: không có hạn chờ sau khi huỷ")
        .expect("actor không trả lời");
    let waited = started.elapsed();
    tokio::time::resume();
    (r, waited)
}

/// Connection còn dùng được và không còn câu nào bị gửi thêm: trước câu mới chỉ cho phép câu rỗng
/// dò trạng thái.
async fn assert_next_command(actor: &tokio::sync::mpsc::Sender<Cmd>, server: &mut FakePg) {
    let (_cancel, response) = send(actor, "select 'next'", 10).await;
    let mut event = server.query().await;
    while event.is_empty() {
        server.reply(Reply::Done);
        event = server.query().await;
    }
    assert_eq!(event, "prepare: select 'next'");
    server.reply(Reply::Done);
    step(server, "execute: select 'next'").await;
    only(response).await;
}

/// Chạy trọn một câu không có dòng (không huỷ).
async fn run_whole(actor: &tokio::sync::mpsc::Sender<Cmd>, server: &mut FakePg, sql: &str) {
    let (_cancel, response) = send(actor, sql, 10).await;
    until_running(server, sql).await;
    server.reply(Reply::Done);
    only(response).await;
}

/// Huỷ lúc server đang chạy câu ghi, sau đó server báo đã xong (gửi `rows` rồi `CommandComplete`).
async fn cancelled_but_done(
    actor: &tokio::sync::mpsc::Sender<Cmd>,
    server: &mut FakePg,
    sql: &str,
    rows: &[&'static str],
) -> StatementResult {
    let (cancel, mut response) = send(actor, sql, 10).await;
    until_running(server, sql).await;
    cancel.cancel();
    assert_pending(&mut response).await;
    for &row in rows {
        server.reply(Reply::Row(row));
    }
    server.reply(Reply::Done);
    only(response).await
}

#[tokio::test]
async fn write_cancelled_in_flight_but_done_by_the_server_is_ok() {
    let (actor, mut server) = fake_run().await;
    let st = cancelled_but_done(&actor, &mut server, "update t set a = 1", &[]).await;
    assert_eq!(st.rows_affected, Some(1));
    assert_next_command(&actor, &mut server).await;
}

#[tokio::test]
async fn write_cancelled_in_flight_is_cancelled_only_after_the_server_replies() {
    let (actor, mut server) = fake_run().await;
    let (cancel, mut response) = send(&actor, "update t set a = 1", 10).await;
    until_running(&mut server, "update t set a = 1").await;
    cancel.cancel();
    assert_pending(&mut response).await;
    server.reply(Reply::Fail);
    let b = body(response).await;
    assert_eq!(codes(&b), [CANCELLED]);
    assert_eq!(b["wrote"], json!(false), "{b}");
    assert_next_command(&actor, &mut server).await;
}

#[tokio::test]
async fn write_gives_up_after_cancel_timeout_without_a_reply() {
    let (actor, mut server) = fake_run().await;
    let (cancel, response) = send(&actor, "update t set a = 1", 10).await;
    until_running(&mut server, "update t set a = 1").await;
    let (r, waited) = cancel_and_wait(&cancel, response).await;
    let b = json_of(r);
    assert_eq!(codes(&b), [CANCELLED]);
    assert_eq!(b["wrote"], json!(false), "{b}");
    assert!(
        waited >= USER_WAIT && waited < USER_WAIT + Duration::from_secs(1),
        "chờ {waited:?}"
    );
    // Phản hồi tới muộn của câu đã bỏ không được lẫn sang câu kế tiếp.
    server.reply(Reply::Fail);
    assert_next_command(&actor, &mut server).await;
}

#[tokio::test]
async fn write_rejected_by_the_server_without_cancel_is_a_statement_error() {
    let (actor, mut server) = fake_run().await;
    let (_cancel, response) = send(&actor, "update t set a = 1", 10).await;
    until_running(&mut server, "update t set a = 1").await;
    server.reply(Reply::Fail);
    let statements = result(response)
        .await
        .expect("lỗi của câu, không của request");
    assert_eq!(statements[0].error.as_ref().unwrap().code, SQL_ERROR);
    assert_next_command(&actor, &mut server).await;
}

#[tokio::test]
async fn write_already_cancelled_sends_nothing() {
    let (actor, mut server) = fake_run().await;
    let (cancel, response) = send(&actor, "update t set a = 1", 10).await;
    // Runtime một luồng: actor chưa chạy trước `await` kế tiếp, nên thấy cờ huỷ ngay từ đầu.
    cancel.cancel();
    assert_eq!(result(response).await.err().unwrap().code, CANCELLED);
    assert_next_command(&actor, &mut server).await;
}

#[tokio::test]
async fn write_cancelled_during_prepare_is_cancelled_at_once_and_never_runs() {
    let (actor, mut server) = fake_run().await;
    let (cancel, response) = send(&actor, "update t set a = 1", 10).await;
    assert_eq!(server.query().await, "prepare: update t set a = 1");
    cancel.cancel();
    let b = json_of(at_once(response).await);
    assert_eq!(codes(&b), [CANCELLED]);
    assert_eq!(b["wrote"], json!(false), "{b}");
    server.reply(Reply::Done);
    assert_next_command(&actor, &mut server).await;
}

const RETURNING: &str = "insert into t values (1) returning a";

#[tokio::test]
async fn returning_cancelled_before_the_first_row_but_done_by_the_server_is_ok() {
    let (actor, mut server) = fake_run().await;
    let st = cancelled_but_done(&actor, &mut server, RETURNING, &["1"]).await;
    assert_eq!(cells(&st), [[Some("1")]]);
    assert_next_command(&actor, &mut server).await;
}

#[tokio::test]
async fn returning_cancelled_in_flight_is_cancelled_only_after_the_server_replies() {
    let (actor, mut server) = fake_run().await;
    let (cancel, mut response) = send(&actor, RETURNING, 10).await;
    until_running(&mut server, RETURNING).await;
    cancel.cancel();
    assert_pending(&mut response).await;
    server.reply(Reply::Fail);
    let b = body(response).await;
    assert_eq!(codes(&b), [CANCELLED]);
    assert_eq!(b["wrote"], json!(false), "{b}");
    assert_next_command(&actor, &mut server).await;
}

#[tokio::test]
async fn returning_cancelled_after_the_first_row_but_done_by_the_server_is_ok() {
    let (actor, mut server) = fake_run().await;
    let (cancel, mut response) = send(&actor, RETURNING, 10).await;
    until_running(&mut server, RETURNING).await;
    server.reply(Reply::Row("1"));
    assert_pending_after_rows(&mut response).await;
    cancel.cancel();
    assert_pending(&mut response).await;
    server.reply(Reply::Done);
    assert_eq!(cells(&only(response).await), [[Some("1")]]);
    assert_next_command(&actor, &mut server).await;
}

#[tokio::test]
async fn returning_gives_up_after_cancel_timeout_when_the_rows_stop_coming() {
    let (actor, mut server) = fake_run().await;
    let (cancel, mut response) = send(&actor, RETURNING, 10).await;
    until_running(&mut server, RETURNING).await;
    server.reply(Reply::Row("1"));
    assert_pending_after_rows(&mut response).await;
    let (r, waited) = cancel_and_wait(&cancel, response).await;
    let b = json_of(r);
    assert_eq!(codes(&b), [CANCELLED]);
    assert_eq!(b["wrote"], json!(false), "{b}");
    assert!(
        waited >= USER_WAIT && waited < USER_WAIT + Duration::from_secs(1),
        "chờ {waited:?}"
    );
    server.reply(Reply::Fail);
    assert_next_command(&actor, &mut server).await;
}

#[tokio::test]
async fn returning_more_than_a_page_cancelled_but_done_by_the_server_is_ok() {
    let (actor, mut server) = fake_run().await;
    let (cancel, mut response) = send(&actor, RETURNING, 2).await;
    until_running(&mut server, RETURNING).await;
    cancel.cancel();
    assert_pending(&mut response).await;
    for row in ["1", "2", "3"] {
        server.reply(Reply::Row(row));
    }
    assert_pending_after_rows(&mut response).await;
    server.reply(Reply::Done);
    assert_eq!(cells(&only(response).await), [[Some("1")], [Some("2")]]);
}

#[tokio::test]
async fn returning_more_than_a_page_cancelled_and_failed_by_the_server_is_cancelled() {
    let (actor, mut server) = fake_run().await;
    let (cancel, mut response) = send(&actor, RETURNING, 2).await;
    until_running(&mut server, RETURNING).await;
    cancel.cancel();
    assert_pending(&mut response).await;
    for row in ["1", "2", "3"] {
        server.reply(Reply::Row(row));
    }
    // Đủ một trang chưa phải là đã ghi: server còn có thể báo lỗi và hoàn tác.
    assert_pending_after_rows(&mut response).await;
    server.reply(Reply::Fail);
    let b = body(response).await;
    assert_eq!(codes(&b), [CANCELLED]);
    assert_eq!(b["wrote"], json!(false), "{b}");
    assert_next_command(&actor, &mut server).await;
}

#[tokio::test]
async fn writable_cte_cancelled_in_flight_but_done_by_the_server_is_ok() {
    let (actor, mut server) = fake_run().await;
    let sql = "with x as (insert into t values (1) returning a) select a from x";
    let st = cancelled_but_done(&actor, &mut server, sql, &["1"]).await;
    assert_eq!(cells(&st), [[Some("1")]]);
}

#[tokio::test]
async fn explain_analyze_of_a_write_cancelled_in_flight_but_done_by_the_server_is_ok() {
    let (actor, mut server) = fake_run().await;
    let sql = "explain analyze update t set a = 1";
    let st = cancelled_but_done(&actor, &mut server, sql, &["Update on t"]).await;
    assert_eq!(cells(&st), [[Some("Update on t")]]);
}

#[tokio::test]
async fn returning_read_as_text_cancelled_in_flight_but_done_by_the_server_is_ok() {
    let (actor, mut server) = fake_run().await;
    let sql = "insert into t values (1) returning geom";
    let (cancel, mut response) = send(&actor, sql, 10).await;
    step(&mut server, &format!("prepare: {sql}")).await;
    // Cột ngoài danh sách kiểu: câu chạy bằng simple query.
    assert_eq!(server.query().await, sql);
    cancel.cancel();
    assert_pending(&mut response).await;
    server.reply(Reply::Row("(1,2)"));
    server.reply(Reply::Done);
    assert_eq!(cells(&only(response).await), [[Some("(1,2)")]]);
}

#[tokio::test]
async fn write_inside_a_transaction_cancelled_in_flight_but_done_by_the_server_is_ok() {
    let (actor, mut server) = fake_run().await;
    run_whole(&actor, &mut server, "begin").await;
    let st = cancelled_but_done(&actor, &mut server, "update t set a = 1", &[]).await;
    assert_eq!(st.rows_affected, Some(1));
}

#[tokio::test]
async fn typed_commit_cancelled_in_flight_but_done_by_the_server_is_ok() {
    let (actor, mut server) = fake_run().await;
    run_whole(&actor, &mut server, "begin").await;
    cancelled_but_done(&actor, &mut server, "commit", &[]).await;
}

#[tokio::test]
async fn script_cancelled_in_a_write_waits_for_it_and_sends_no_further_statement() {
    let (actor, mut server) = fake_run().await;
    let (cancel, mut response) = send(&actor, "update a set x = 1; update b set x = 1", 10).await;
    until_running(&mut server, "update a set x = 1").await;
    cancel.cancel();
    assert_pending(&mut response).await;
    server.reply(Reply::Done);
    tokio::select! {
        biased;
        q = server.query() => panic!("đã huỷ mà vẫn gửi: {q}"),
        b = body(response) => {
            assert_eq!(codes(&b), ["", NOT_RUN_CODE]);
            assert_eq!(b["statements"][0]["rowsAffected"], json!(1), "{b}");
            assert_eq!(b["wrote"], json!(true), "{b}");
        }
    }
    assert_next_command(&actor, &mut server).await;
}

// ---- execute: câu đọc người dùng chạy cũng chờ server xác nhận (tối đa `USER_WAIT`) ----

/// Mã lỗi của câu chưa chạy (hợp đồng Rust ↔ Go).
const NOT_RUN_CODE: &str = "notRun";

const SELECTS: [&str; 2] = ["select a from t", "with x as (select 1) select * from x"];

#[tokio::test]
async fn select_cancelled_in_flight_but_done_by_the_server_is_ok() {
    for sql in SELECTS {
        let (actor, mut server) = fake_run().await;
        let st = cancelled_but_done(&actor, &mut server, sql, &["1"]).await;
        assert_eq!(cells(&st), [[Some("1")]], "{sql}");
        assert_eq!(st.done, Some(true), "{sql}");
        assert_next_command(&actor, &mut server).await;
    }
}

#[tokio::test]
async fn select_cancelled_in_flight_and_failed_by_the_server_is_a_cancelled_statement() {
    for sql in SELECTS {
        let (actor, mut server) = fake_run().await;
        let (cancel, mut response) = send(&actor, sql, 10).await;
        until_running(&mut server, sql).await;
        cancel.cancel();
        assert_pending(&mut response).await;
        server.reply(Reply::Fail);
        let b = body(response).await;
        assert_eq!(codes(&b), [CANCELLED], "{sql}");
        assert_eq!(b["wrote"], json!(false), "{b}");
        assert_next_command(&actor, &mut server).await;
    }
}

#[tokio::test]
async fn select_gives_up_after_cancel_timeout_without_a_reply() {
    for in_tx in [false, true] {
        let (actor, mut server) = fake_run().await;
        if in_tx {
            run_whole(&actor, &mut server, "begin").await;
        }
        let (cancel, response) = send(&actor, "select a from t", 10).await;
        until_running(&mut server, "select a from t").await;
        let (r, waited) = cancel_and_wait(&cancel, response).await;
        assert_eq!(codes(&json_of(r)), [CANCELLED]);
        assert!(
            waited >= USER_WAIT && waited < USER_WAIT + Duration::from_secs(1),
            "in_tx={in_tx}: chờ {waited:?}"
        );
    }
}

#[tokio::test]
async fn select_gives_up_after_cancel_timeout_when_the_rows_stop_coming() {
    let (actor, mut server) = fake_run().await;
    let (cancel, mut response) = send(&actor, "select a from t", 10).await;
    until_running(&mut server, "select a from t").await;
    server.reply(Reply::Row("1"));
    assert_pending_after_rows(&mut response).await;
    let (r, waited) = cancel_and_wait(&cancel, response).await;
    assert_eq!(codes(&json_of(r)), [CANCELLED]);
    // Sau hạn còn bỏ cursor: tối đa `QUICK_DRAIN` + `CANCEL_DRAIN`.
    assert!(
        waited >= USER_WAIT && waited < USER_WAIT + Duration::from_secs(3),
        "chờ {waited:?}"
    );
}

/// Một hạn chung cho cả request, tính từ lúc thấy huỷ: dòng tới ở giây thứ 4 không gia hạn thêm.
#[tokio::test]
async fn cancel_deadline_is_not_restarted_by_a_late_row() {
    let (actor, mut server) = fake_run().await;
    let (cancel, mut response) = send(&actor, "select a from t", 10).await;
    until_running(&mut server, "select a from t").await;
    tokio::time::pause();
    cancel.cancel();
    let started = tokio::time::Instant::now();
    let early = tokio::time::timeout(Duration::from_secs(4), &mut response).await;
    assert!(early.is_err(), "bỏ cuộc trước hạn");
    tokio::time::resume();
    server.reply(Reply::Row("1"));
    assert_pending_after_rows(&mut response).await;
    tokio::time::pause();
    let r = tokio::time::timeout(Duration::from_secs(60), response)
        .await
        .expect("treo")
        .expect("actor không trả lời");
    let waited = started.elapsed();
    tokio::time::resume();
    assert_eq!(codes(&json_of(r)), [CANCELLED]);
    assert!(waited < Duration::from_secs(8), "chờ {waited:?}");
}

/// Câu cuối đã đủ trang đầu lúc bị huỷ: trả trang đó, không giữ cursor, đánh dấu bị cắt.
#[tokio::test]
async fn last_select_cancelled_with_a_full_first_page_returns_it_without_a_cursor() {
    let (actor, mut server) = fake_run().await;
    let (cancel, mut response) = send(&actor, "select a from t", 2).await;
    until_running(&mut server, "select a from t").await;
    cancel.cancel();
    assert_pending(&mut response).await;
    for row in ["1", "2", "3"] {
        server.reply(Reply::Row(row));
    }
    let b = body(response).await;
    assert_eq!(codes(&b), [""]);
    let st = &b["statements"][0];
    assert_eq!(st["rows"], json!([["1"], ["2"]]), "{b}");
    assert_eq!(st["done"], json!(false), "{b}");
    assert_eq!(st["truncated"], json!(true), "{b}");
    assert!(st.get("cursorId").is_none(), "{b}");
    server.reply(Reply::Done);
    assert_next_command(&actor, &mut server).await;
}

#[tokio::test]
async fn returning_more_than_a_page_cancelled_but_done_has_no_cursor_and_wrote() {
    let (actor, mut server) = fake_run().await;
    let (cancel, mut response) = send(&actor, RETURNING, 2).await;
    until_running(&mut server, RETURNING).await;
    cancel.cancel();
    assert_pending(&mut response).await;
    for row in ["1", "2", "3"] {
        server.reply(Reply::Row(row));
    }
    server.reply(Reply::Done);
    let b = body(response).await;
    let st = &b["statements"][0];
    assert_eq!(st["rows"], json!([["1"], ["2"]]), "{b}");
    assert_eq!(st["truncated"], json!(true), "{b}");
    assert!(st.get("cursorId").is_none(), "{b}");
    assert_eq!(b["wrote"], json!(true), "{b}");
}

// ---- execute: script bị huỷ, `wrote` ----

/// Đáp một câu đi qua `prepare` + `execute`: các dòng `rows` rồi `CommandComplete`.
async fn serve_statement(server: &mut FakePg, sql: &str, rows: &[&'static str]) {
    until_running(server, sql).await;
    for &row in rows {
        server.reply(Reply::Row(row));
    }
    server.reply(Reply::Done);
}

/// Chạy script, đáp trọn các câu `done`, huỷ lúc server đang chạy `running` rồi server báo lỗi.
async fn cancelled_script(
    actor: &tokio::sync::mpsc::Sender<Cmd>,
    server: &mut FakePg,
    sql: &str,
    done: &[&str],
    running: &str,
) -> Value {
    let (cancel, mut response) = send(actor, sql, 10).await;
    for statement in done {
        let rows: &[&'static str] = if statement.starts_with("select") {
            &["1"]
        } else {
            &[]
        };
        serve_statement(server, statement, rows).await;
    }
    until_running(server, running).await;
    cancel.cancel();
    assert_pending(&mut response).await;
    server.reply(Reply::Fail);
    body(response).await
}

#[tokio::test]
async fn script_cancelled_at_the_third_of_five_statements_reports_every_statement() {
    let (actor, mut server) = fake_run().await;
    let b = cancelled_script(
        &actor,
        &mut server,
        "insert into t values (1); select a from t; update t set a = 1; delete from t; select 1",
        &["insert into t values (1)", "select a from t"],
        "update t set a = 1",
    )
    .await;
    assert_eq!(
        codes(&b),
        ["", "", CANCELLED, NOT_RUN_CODE, NOT_RUN_CODE],
        "{b}"
    );
    assert_eq!(b["wrote"], json!(true), "{b}");
    assert_eq!(b["statements"][1]["rows"], json!([["1"]]), "{b}");
    let cut = &b["statements"][2];
    assert_eq!(cut["sql"], json!("update t set a = 1"));
    assert_eq!(cut["kind"], json!("affected"));
    assert_eq!(cut["error"], json!({ "code": CANCELLED, "message": "" }));
    assert!(cut.get("rowsAffected").is_none(), "{b}");
    assert_eq!(
        b["statements"][3],
        json!({
            "index": 3, "sql": "delete from t", "kind": "affected", "elapsedMs": 0,
            "error": { "code": NOT_RUN_CODE, "message": "" }
        })
    );
    assert_eq!(b["statements"][4]["index"], json!(4));
    assert_eq!(b["statements"][4]["sql"], json!("select 1"));
    // Không câu nào sau câu bị huỷ được gửi đi.
    assert_next_command(&actor, &mut server).await;
}

#[tokio::test]
async fn script_cancelled_inside_an_uncommitted_transaction_did_not_write() {
    let (actor, mut server) = fake_run().await;
    let (cancel, mut response) = send(
        &actor,
        "begin; insert into t values (1); update t set a = 1; commit",
        10,
    )
    .await;
    serve_statement(&mut server, "begin", &[]).await;
    serve_statement(&mut server, "insert into t values (1)", &[]).await;
    until_running(&mut server, "update t set a = 1").await;
    cancel.cancel();
    assert_pending(&mut response).await;
    server.reply(Reply::Fail);
    let b = body(response).await;
    assert_eq!(codes(&b), ["", "", CANCELLED, NOT_RUN_CODE], "{b}");
    assert_eq!(b["wrote"], json!(false), "{b}");
    assert_next_command(&actor, &mut server).await;
}

#[tokio::test]
async fn script_cancelled_after_a_commit_reports_that_it_wrote() {
    let (actor, mut server) = fake_run().await;
    let b = cancelled_script(
        &actor,
        &mut server,
        "begin; insert into t values (1); commit; delete from t",
        &["begin", "insert into t values (1)", "commit"],
        "delete from t",
    )
    .await;
    assert_eq!(codes(&b), ["", "", "", CANCELLED], "{b}");
    assert_eq!(b["wrote"], json!(true), "{b}");
}

#[tokio::test]
async fn script_cancelled_while_preparing_a_later_statement_keeps_the_committed_write() {
    let (actor, mut server) = fake_run().await;
    let (cancel, response) = send(
        &actor,
        "insert into t values (1); delete from t; select 1",
        10,
    )
    .await;
    serve_statement(&mut server, "insert into t values (1)", &[]).await;
    assert_eq!(server.query().await, "prepare: delete from t");
    cancel.cancel();
    let b = json_of(at_once(response).await);
    assert_eq!(codes(&b), ["", CANCELLED, NOT_RUN_CODE], "{b}");
    assert_eq!(b["wrote"], json!(true), "{b}");
    server.reply(Reply::Done);
    assert_next_command(&actor, &mut server).await;
}

#[tokio::test]
async fn wrote_is_true_only_for_a_write_the_server_confirmed() {
    let (actor, mut server) = fake_run().await;
    for (sql, rows, wrote) in [
        ("update t set a = 1", &[][..], true),
        ("select a from t", &["1"][..], false),
    ] {
        let (_cancel, response) = send(&actor, sql, 10).await;
        serve_statement(&mut server, sql, rows).await;
        let b = body(response).await;
        assert_eq!(b["wrote"], json!(wrote), "{sql}: {b}");
    }
}

// ---- hồi quy R16 (N5) ----

/// RG-N5-01: script không bị huỷ, câu 2 lỗi thì dừng ở đó, không có câu `notRun`.
#[tokio::test]
async fn script_with_an_error_and_no_cancel_stops_there_without_not_run() {
    let (actor, mut server) = fake_run().await;
    let (_cancel, response) = send(
        &actor,
        "insert into t values (1); select a from missing; delete from t",
        10,
    )
    .await;
    serve_statement(&mut server, "insert into t values (1)", &[]).await;
    assert_eq!(server.query().await, "prepare: select a from missing");
    server.reply(Reply::Fail);
    let b = body(response).await;
    assert_eq!(codes(&b), ["", SQL_ERROR], "{b}");
    assert_next_command(&actor, &mut server).await;
}

/// RG-N5-03: huỷ một câu rồi chạy câu khác: đúng kết quả, không treo.
#[tokio::test]
async fn connection_is_usable_after_a_cancelled_statement() {
    for sql in ["update t set a = 1", "select a from t"] {
        let (actor, mut server) = fake_run().await;
        let (cancel, response) = send(&actor, sql, 10).await;
        until_running(&mut server, sql).await;
        cancel.cancel();
        server.reply(Reply::Fail);
        // Hình dạng phản hồi của request bị huỷ do test khác kiểm; ở đây chỉ cần có phản hồi.
        let _ = within(response).await.expect("actor không trả lời");
        assert_next_command(&actor, &mut server).await;
    }
}

// ---- cursor: `tableRows` (của app) và cursor do `execute` mở ----

const TABLE_SQL: &str = r#"SELECT * FROM "s"."t""#;

/// Gửi `tableRows` rồi đáp câu tìm bảng; dừng lúc server nhận câu đọc dữ liệu.
async fn table_rows_until_running(
    actor: &tokio::sync::mpsc::Sender<Cmd>,
    server: &mut FakePg,
    page_size: usize,
) -> (
    Arc<CancelSignal>,
    tokio::sync::oneshot::Receiver<DbResult<StatementResult>>,
) {
    let cancel = Arc::new(CancelSignal::new());
    let (reply, response) = tokio::sync::oneshot::channel();
    let job = Job {
        id: 1,
        params: TableRowsParams {
            conn_id: 1,
            schema: "s".to_owned(),
            table: "t".to_owned(),
            page_size,
            max_page_bytes: 1 << 20,
        },
        cancel: cancel.clone(),
        reply,
    };
    assert!(actor.send(Cmd::TableRows(job)).await.is_ok());
    let find = server.query().await;
    assert!(find.starts_with("prepare: SELECT c.oid"), "{find}");
    server.reply(Reply::Done);
    let find = server.query().await;
    assert!(find.starts_with("execute: SELECT c.oid"), "{find}");
    server.reply(Reply::Relation);
    server.reply(Reply::Done);
    until_running(server, TABLE_SQL).await;
    (cancel, response)
}

async fn fetch(
    actor: &tokio::sync::mpsc::Sender<Cmd>,
    cursor_id: u64,
) -> (
    Arc<CancelSignal>,
    tokio::sync::oneshot::Receiver<DbResult<FetchResult>>,
) {
    let cancel = Arc::new(CancelSignal::new());
    let (reply, response) = tokio::sync::oneshot::channel();
    let job = Job {
        id: 2,
        params: FetchParams {
            conn_id: 1,
            cursor_id,
            page_size: 1,
            max_page_bytes: 1 << 20,
        },
        cancel: cancel.clone(),
        reply,
    };
    assert!(actor.send(Cmd::Fetch(job)).await.is_ok());
    (cancel, response)
}

/// `execute` một câu còn dòng với trang một dòng: trả cursor đang mở.
async fn open_cursor(
    actor: &tokio::sync::mpsc::Sender<Cmd>,
    server: &mut FakePg,
    sql: &str,
) -> u64 {
    let (_cancel, response) = send(actor, sql, 1).await;
    until_running(server, sql).await;
    server.reply(Reply::Row("1"));
    server.reply(Reply::Row("2"));
    only(response).await.cursor_id.expect("phải còn cursor")
}

#[tokio::test]
async fn table_rows_cancelled_in_flight_is_cancelled_at_once() {
    let (actor, mut server) = fake_run().await;
    let (cancel, response) = table_rows_until_running(&actor, &mut server, 10).await;
    cancel.cancel();
    assert_eq!(at_once(response).await.err().unwrap().code, CANCELLED);
}

/// RG-N5-02: `fetch` cursor của app bị huỷ trả `cancelled` mà không chờ server.
#[tokio::test]
async fn cancelled_fetch_of_a_table_rows_cursor_is_cancelled_without_waiting() {
    let (actor, mut server) = fake_run().await;
    let (_cancel, response) = table_rows_until_running(&actor, &mut server, 1).await;
    server.reply(Reply::Row("1"));
    server.reply(Reply::Row("2"));
    let first = within(response).await.expect("actor không trả lời");
    let cursor_id = first
        .expect("trang đầu")
        .cursor_id
        .expect("phải còn cursor");
    let (cancel, mut response) = fetch(&actor, cursor_id).await;
    assert_pending_after_rows(&mut response).await;
    cancel.cancel();
    assert_eq!(at_once(response).await.err().unwrap().code, CANCELLED);
}

#[tokio::test]
async fn cancelled_fetch_of_an_execute_cursor_returns_the_page_that_arrived() {
    let (actor, mut server) = fake_run().await;
    let cursor_id = open_cursor(&actor, &mut server, "select a from t").await;
    let (cancel, mut response) = fetch(&actor, cursor_id).await;
    assert_pending_after_rows(&mut response).await;
    cancel.cancel();
    assert_pending(&mut response).await;
    server.reply(Reply::Row("3"));
    // Server dừng câu đã huỷ: bỏ cursor đọc bỏ được tới hết, lệnh kế không phải thăm dò.
    server.reply(Reply::Done);
    let page = within(response)
        .await
        .expect("actor không trả lời")
        .unwrap_or_else(|e| panic!("trang đã tới thì phải `ok`, được `{}`", e.code));
    assert_eq!(page.rows, [[Some("2".to_owned())]]);
    assert!(!page.done);
    // Cursor đã bỏ.
    let (_cancel, response) = fetch(&actor, cursor_id).await;
    let again = within(response).await.expect("actor không trả lời");
    assert_eq!(again.err().unwrap().code, "cursorNotFound");
}

#[tokio::test]
async fn cancelled_fetch_of_an_execute_cursor_gives_up_after_cancel_timeout() {
    let (actor, mut server) = fake_run().await;
    let cursor_id = open_cursor(&actor, &mut server, "select a from t").await;
    let (cancel, mut response) = fetch(&actor, cursor_id).await;
    assert_pending_after_rows(&mut response).await;
    let (r, waited) = cancel_and_wait(&cancel, response).await;
    assert_eq!(r.err().unwrap().code, CANCELLED);
    assert!(
        waited >= USER_WAIT && waited < USER_WAIT + Duration::from_secs(3),
        "chờ {waited:?}"
    );
}

#[tokio::test]
async fn cancelled_fetch_of_a_returning_cursor_that_then_fails_is_cancelled() {
    let (actor, mut server) = fake_run().await;
    let cursor_id = open_cursor(&actor, &mut server, RETURNING).await;
    let (cancel, mut response) = fetch(&actor, cursor_id).await;
    assert_pending_after_rows(&mut response).await;
    cancel.cancel();
    assert_pending(&mut response).await;
    server.reply(Reply::Row("3"));
    // Đủ trang nhưng câu ghi chưa kết thúc: còn có thể bị hoàn tác.
    assert_pending_after_rows(&mut response).await;
    server.reply(Reply::Fail);
    let r = within(response).await.expect("actor không trả lời");
    assert_eq!(r.err().unwrap().code, CANCELLED);
}

// ---- câu đọc trong transaction: không huỷ phía server, chờ tối đa `USER_WAIT` rồi trả ----

/// Chờ phản hồi bằng đồng hồ giả: kết quả và khoảng thời gian kể từ `started` (lúc huỷ).
async fn reply_since<T>(
    response: tokio::sync::oneshot::Receiver<T>,
    started: tokio::time::Instant,
) -> (T, Duration) {
    tokio::time::pause();
    let r = tokio::time::timeout(Duration::from_secs(60), response)
        .await
        .expect("treo: không có hạn chờ sau khi huỷ")
        .expect("actor không trả lời");
    let waited = started.elapsed();
    tokio::time::resume();
    (r, waited)
}

fn assert_waited_the_cancel_timeout(waited: Duration) {
    assert!(
        waited >= USER_WAIT && waited < Duration::from_secs(7),
        "chờ {waited:?}"
    );
}

/// N5 b13: trang về sau khi huỷ rồi dòng ngừng đổ; không được giữ request tới 30 s đọc bỏ.
#[tokio::test]
async fn cancelled_fetch_inside_a_transaction_returns_the_page_after_cancel_timeout() {
    let (actor, mut server) = fake_run().await;
    run_whole(&actor, &mut server, "begin").await;
    let cursor_id = open_cursor(&actor, &mut server, "select a from t").await;
    let (cancel, mut response) = fetch(&actor, cursor_id).await;
    assert_pending_after_rows(&mut response).await;
    cancel.cancel();
    let started = tokio::time::Instant::now();
    assert_pending(&mut response).await;
    server.reply(Reply::Row("3"));
    assert_pending_after_rows(&mut response).await;
    let (r, waited) = reply_since(response, started).await;
    let page = r.unwrap_or_else(|e| panic!("trang đã tới thì phải `ok`, được `{}`", e.code));
    assert_eq!(page.rows, [[Some("2".to_owned())]]);
    assert!(!page.done);
    assert_waited_the_cancel_timeout(waited);
    // Huỷ phía server sẽ làm hỏng transaction của người dùng.
    server.assert_no_cancel_request().await;

    // Câu cũ chưa dừng: lệnh kế phải dừng nó rồi mới chạy.
    let (_cancel, response) = send(&actor, "select 'next'", 10).await;
    server.cancel_request().await;
    server.reply(Reply::Fail);
    let mut event = server.query().await;
    while event.is_empty() {
        server.reply(Reply::Done);
        event = server.query().await;
    }
    assert_eq!(event, "prepare: select 'next'");
    server.reply(Reply::Done);
    step(&mut server, "execute: select 'next'").await;
    only(response).await;
    // Cursor đã bỏ.
    let (_cancel, response) = fetch(&actor, cursor_id).await;
    let again = within(response).await.expect("actor không trả lời");
    assert_eq!(again.err().unwrap().code, "cursorNotFound");
}

/// N5 b13, cùng `settle`: câu đọc không phải cuối script đang được đọc bỏ lúc huỷ.
#[tokio::test]
async fn cancelling_while_a_middle_select_is_drained_in_a_transaction_gives_up_in_time() {
    let (actor, mut server) = fake_run().await;
    run_whole(&actor, &mut server, "begin").await;
    let (cancel, mut response) = send(&actor, "select a from t; update t set a = 1", 1).await;
    until_running(&mut server, "select a from t").await;
    server.reply(Reply::Row("1"));
    server.reply(Reply::Row("2"));
    assert_pending_after_rows(&mut response).await;
    let (r, waited) = cancel_and_wait(&cancel, response).await;
    let b = json_of(r);
    assert_eq!(codes(&b), ["", NOT_RUN_CODE], "{b}");
    assert_eq!(b["statements"][0]["rows"], json!([["1"]]), "{b}");
    assert_waited_the_cancel_timeout(waited);
    server.assert_no_cancel_request().await;
}

/// Hồi quy N5 b13: ngoài transaction phần còn lại vẫn bị huỷ phía server và trang trả nhanh.
#[tokio::test]
async fn cancelled_fetch_outside_a_transaction_still_cancels_the_rest_on_the_server() {
    let (actor, mut server) = fake_run().await;
    let cursor_id = open_cursor(&actor, &mut server, "select a from t").await;
    let (cancel, mut response) = fetch(&actor, cursor_id).await;
    assert_pending_after_rows(&mut response).await;
    cancel.cancel();
    let started = tokio::time::Instant::now();
    assert_pending(&mut response).await;
    server.reply(Reply::Row("3"));
    server.cancel_request().await;
    server.reply(Reply::Fail);
    let page = within(response)
        .await
        .expect("actor không trả lời")
        .unwrap_or_else(|e| panic!("trang đã tới thì phải `ok`, được `{}`", e.code));
    assert_eq!(page.rows, [[Some("2".to_owned())]]);
    assert!(!page.done);
    let waited = started.elapsed();
    assert!(waited < USER_WAIT, "chờ {waited:?}");
    assert_next_command(&actor, &mut server).await;
}

/// Hồi quy N5 b13: câu ghi (`RETURNING`) chưa kết thúc khi quá hạn vẫn là `cancelled`, trong và
/// ngoài transaction.
#[tokio::test]
async fn cancelled_fetch_of_a_returning_cursor_that_keeps_running_is_cancelled() {
    for in_tx in [false, true] {
        let (actor, mut server) = fake_run().await;
        if in_tx {
            run_whole(&actor, &mut server, "begin").await;
        }
        let cursor_id = open_cursor(&actor, &mut server, RETURNING).await;
        let (cancel, mut response) = fetch(&actor, cursor_id).await;
        assert_pending_after_rows(&mut response).await;
        cancel.cancel();
        let started = tokio::time::Instant::now();
        assert_pending(&mut response).await;
        server.reply(Reply::Row("3"));
        assert_pending_after_rows(&mut response).await;
        let (r, waited) = reply_since(response, started).await;
        assert_eq!(r.err().unwrap().code, CANCELLED, "in_tx={in_tx}");
        assert_waited_the_cancel_timeout(waited);
    }
}
