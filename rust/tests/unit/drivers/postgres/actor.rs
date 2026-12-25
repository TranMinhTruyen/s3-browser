use super::*;
use crate::protocol::INVALID_REQUEST;
use futures_util::stream;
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

/// Cách server giả đáp một câu `Query`.
enum Reply {
    /// Chạy xong: `CommandComplete`.
    Done,
    /// `ErrorResponse` (57014).
    Fail,
    /// Đóng connection, không trả lời.
    Close,
}

/// Server giả nói giao thức PostgreSQL: test nhận được từng câu server đã đọc và quyết định lúc
/// nào, đáp thế nào, nên thứ tự huỷ / trả lời là cố định (không cần Docker, không đua).
struct FakePg {
    queries: tokio::sync::mpsc::UnboundedReceiver<String>,
    replies: std::sync::mpsc::Sender<Reply>,
}

impl FakePg {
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

fn serve(
    mut socket: std::net::TcpStream,
    queries: tokio::sync::mpsc::UnboundedSender<String>,
    replies: std::sync::mpsc::Receiver<Reply>,
) -> std::io::Result<()> {
    use std::io::{Read, Write};
    let read_body = |socket: &mut std::net::TcpStream| -> std::io::Result<Vec<u8>> {
        let mut len = [0u8; 4];
        socket.read_exact(&mut len)?;
        let mut body = vec![0u8; u32::from_be_bytes(len) as usize - 4];
        socket.read_exact(&mut body)?;
        Ok(body)
    };
    let ready = message(b'Z', b"I");
    // StartupMessage (không có byte loại) → AuthenticationOk + ReadyForQuery.
    read_body(&mut socket)?;
    socket.write_all(&[message(b'R', &0u32.to_be_bytes()), ready.clone()].concat())?;
    loop {
        let mut tag = [0u8; 1];
        socket.read_exact(&mut tag)?;
        let body = read_body(&mut socket)?;
        if tag[0] != b'Q' {
            return Ok(());
        }
        let sql = String::from_utf8_lossy(&body[..body.len() - 1]).into_owned();
        if queries.send(sql).is_err() {
            return Ok(());
        }
        let answer = match replies.recv() {
            Ok(Reply::Done) => message(b'C', b"ALTER TABLE\0"),
            Ok(Reply::Fail) => message(
                b'E',
                b"SERROR\0VERROR\0C57014\0Mcanceling statement due to user request\0\0",
            ),
            Ok(Reply::Close) | Err(_) => return Ok(()),
        };
        socket.write_all(&[answer, ready.clone()].concat())?;
    }
}

/// `PgActor` thật nối tới server giả.
async fn fake_actor() -> (PgActor, FakePg) {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let addr = listener.local_addr().unwrap();
    let (query_tx, queries) = tokio::sync::mpsc::unbounded_channel();
    let (replies, reply_rx) = std::sync::mpsc::channel();
    std::thread::spawn(move || {
        if let Ok((socket, _)) = listener.accept() {
            let _ = serve(socket, query_tx, reply_rx);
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
    (actor, FakePg { queries, replies })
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
