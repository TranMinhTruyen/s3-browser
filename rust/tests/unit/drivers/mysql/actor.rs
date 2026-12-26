use super::*;
use crate::drivers::cancel_wait::CancelWait;
use mysql_async::{DriverError, Opts, ServerError};
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering};
use tokio::runtime::Handle;

/// `Shared` không nối tới đâu cả: `drive` chỉ dùng cờ `broken` và `lost`.
fn shared() -> Shared {
    Shared {
        kill_opts: Opts::default(),
        thread_id: AtomicU32::new(1),
        seq: AtomicU64::new(0),
        busy: AtomicBool::new(false),
        broken: AtomicBool::new(false),
        lost: AtomicBool::new(false),
        handle: Handle::current(),
    }
}

fn server_error(code: u16, message: &str) -> mysql_async::Error {
    mysql_async::Error::Server(ServerError {
        code,
        state: "HY000".into(),
        message: message.into(),
    })
}

/// Lỗi "fatal" của thư viện (connection không dùng tiếp được).
fn fatal_error() -> mysql_async::Error {
    mysql_async::Error::Driver(DriverError::ConnectionClosed)
}

// ---- db_error ----

#[test]
fn db_error_is_sql_error_with_the_server_text_when_not_cancelled() {
    let cancel = CancelSignal::new();
    let e = db_error(
        &server_error(1064, "You have an error in your SQL syntax"),
        &cancel,
    );
    assert_eq!(e.code, SQL_ERROR);
    assert_eq!(
        e.message,
        "ERROR 1064 (HY000): You have an error in your SQL syntax"
    );
}

#[test]
fn db_error_is_cancelled_once_the_request_was_cancelled() {
    let cancel = CancelSignal::new();
    cancel.cancel();
    // Sau KILL QUERY server báo 1317 "Query execution was interrupted": thành `cancelled`.
    let e = db_error(
        &server_error(1317, "Query execution was interrupted"),
        &cancel,
    );
    assert_eq!(e.code, CANCELLED);
    assert_eq!(e.message, cancelled().message);
    assert!(!e.message.contains("1317"));
}

#[test]
fn db_error_of_a_driver_error_uses_its_display_text() {
    let cancel = CancelSignal::new();
    let e = db_error(&fatal_error(), &cancel);
    assert_eq!(e.code, SQL_ERROR);
    assert_eq!(e.message, fatal_error().to_string());
    assert!(!e.message.is_empty());
}

#[test]
fn db_error_of_an_io_error_has_a_single_prefix() {
    let cancel = CancelSignal::new();
    let io = mysql_async::Error::Io(mysql_async::IoError::Io(std::io::Error::other("reset")));
    let e = db_error(&io, &cancel);
    assert_eq!(e.message, "Input/output error: reset");
}

// ---- drive ----

#[tokio::test]
async fn drive_returns_a_ready_value_without_touching_the_flags() {
    let s = shared();
    let cancel = CancelSignal::new();
    let r = drive(
        async { Ok::<_, mysql_async::Error>(7) },
        &CancelWait::app(&cancel),
        &s,
    )
    .await;
    assert_eq!(r.unwrap(), 7);
    assert!(!s.is_broken());
}

#[tokio::test]
async fn drive_maps_a_server_error_without_marking_the_connection_broken() {
    let s = shared();
    let cancel = CancelSignal::new();
    let r = drive(
        async { Err::<(), _>(server_error(1146, "no table")) },
        &CancelWait::app(&cancel),
        &s,
    )
    .await;
    let e = r.unwrap_err();
    assert_eq!(e.code, SQL_ERROR);
    assert!(e.message.starts_with("ERROR 1146"), "{}", e.message);
    assert!(!s.is_broken(), "lỗi của server không làm hỏng connection");
}

#[tokio::test]
async fn drive_marks_the_connection_broken_on_a_fatal_error() {
    let s = shared();
    let cancel = CancelSignal::new();
    let e = drive(
        async { Err::<(), _>(fatal_error()) },
        &CancelWait::app(&cancel),
        &s,
    )
    .await
    .unwrap_err();
    assert_eq!(e.code, SQL_ERROR);
    assert!(s.is_broken());
}

#[tokio::test]
async fn drive_waits_for_a_future_that_needs_more_than_one_poll() {
    let s = shared();
    let cancel = CancelSignal::new();
    let r = drive(
        async {
            tokio::task::yield_now().await;
            Ok::<_, mysql_async::Error>("done")
        },
        &CancelWait::app(&cancel),
        &s,
    )
    .await;
    assert_eq!(r.unwrap(), "done");
}

#[tokio::test]
async fn drive_on_a_cancelled_request_still_lets_the_future_finish() {
    // Không thả future giữa chừng: huỷ xong thì chờ nó kết thúc rồi mới trả.
    let s = shared();
    let cancel = CancelSignal::new();
    cancel.cancel();
    let r = drive(
        async {
            tokio::task::yield_now().await;
            Ok::<_, mysql_async::Error>(1)
        },
        &CancelWait::app(&cancel),
        &s,
    )
    .await;
    assert_eq!(r.unwrap(), 1, "câu kịp xong thì giữ nguyên kết quả");
    assert!(!s.is_broken());
}

#[tokio::test]
async fn drive_turns_the_error_of_a_cancelled_request_into_cancelled() {
    let s = shared();
    let cancel = CancelSignal::new();
    cancel.cancel();
    let e = drive(
        async {
            tokio::task::yield_now().await;
            Err::<(), _>(server_error(1317, "Query execution was interrupted"))
        },
        &CancelWait::app(&cancel),
        &s,
    )
    .await
    .unwrap_err();
    assert_eq!(e.code, CANCELLED);
    assert!(
        !s.is_broken(),
        "server báo gọn thì connection còn dùng được"
    );
}

#[tokio::test(start_paused = true)]
async fn drive_gives_up_after_the_grace_period_and_marks_the_connection_broken() {
    let s = shared();
    let cancel = CancelSignal::new();
    cancel.cancel();
    // Future không bao giờ xong: đồng hồ ảo nhảy tới hết `CANCEL_GRACE`.
    let e = drive(
        std::future::pending::<mysql_async::Result<()>>(),
        &CancelWait::app(&cancel),
        &s,
    )
    .await
    .unwrap_err();
    assert_eq!(e.code, CANCELLED);
    assert!(s.is_broken());
}

#[tokio::test(start_paused = true)]
async fn drive_keeps_the_result_when_the_cancel_arrives_while_waiting() {
    let s = shared();
    let cancel = Arc::new(CancelSignal::new());
    let trigger = cancel.clone();
    let canceller = tokio::spawn(async move {
        tokio::time::sleep(Duration::from_secs(1)).await;
        trigger.cancel();
    });
    let fut = async {
        tokio::time::sleep(Duration::from_secs(3)).await;
        Ok::<_, mysql_async::Error>(5)
    };
    // Huỷ lúc giây 1, future xong ở giây 3 (< CANCEL_GRACE): kết quả được giữ.
    assert_eq!(drive(fut, &CancelWait::app(&cancel), &s).await.unwrap(), 5);
    canceller.await.unwrap();
    assert!(!s.is_broken());
}

// ---- shutdown ----

/// Giá trị `KEY=value` trong `test-env/db/db.env`.
fn env_value(key: &str) -> Option<String> {
    let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../test-env/db/db.env");
    let text = std::fs::read_to_string(path).ok()?;
    text.lines()
        .find_map(|l| l.strip_prefix(&format!("{key}=")))
        .map(|v| v.trim().to_owned())
        .filter(|v| !v.is_empty())
}

/// Opts tới server test (`port_key` = `MYSQL_PORT`/`MARIADB_PORT`); thiếu server thì
/// `S3B_REQUIRE_DB=1` fail, ngược lại in `SKIP` và trả `None`.
fn server_opts(port_key: &str, user_key: &str) -> Option<Opts> {
    let port = env_value(port_key).and_then(|p| p.parse::<u16>().ok());
    let password = std::env::var("S3B_MYSQL_PASSWORD")
        .ok()
        .filter(|v| !v.is_empty())
        .or_else(|| env_value("DB_PASSWORD"));
    let reachable = port.is_some_and(|p| {
        std::net::TcpStream::connect_timeout(
            &std::net::SocketAddr::from(([127, 0, 0, 1], p)),
            Duration::from_millis(800),
        )
        .is_ok()
    });
    let (Some(port), Some(password), true) = (port, password, reachable) else {
        let msg = format!("SKIP shutdown {port_key}: chưa có server/mật khẩu test-env");
        assert!(
            !std::env::var("S3B_REQUIRE_DB").is_ok_and(|v| v == "1"),
            "{msg}"
        );
        eprintln!("{msg}");
        return None;
    };
    Some(
        mysql_async::OptsBuilder::default()
            .ip_or_hostname("127.0.0.1")
            .tcp_port(port)
            .user(env_value(user_key).or_else(|| Some("root".into())))
            .pass(Some(password))
            .into(),
    )
}

/// Số connection server đã đếm là "đóng không đàng hoàng" (`Aborted_clients`): `disconnect`
/// gửi `COM_QUIT` nên không tăng, thả `Conn` thô (đóng socket) thì tăng.
async fn aborted_clients(monitor: &mut Conn) -> u64 {
    let (_, v): (String, String) = monitor
        .query_first("show global status like 'Aborted_clients'")
        .await
        .unwrap()
        .unwrap();
    v.parse().unwrap()
}

/// B4: connection đã `broken` thì `shutdown` vẫn phải `disconnect` (gửi `COM_QUIT`) chứ không
/// thả `Conn` thô, vì `Drop` của `mysql_async` khi `disconnected=false` spawn `cleanup_for_pool`
/// đọc bỏ không timeout. Quan sát phía server: thread biến mất mà không bị tính là aborted.
async fn shutdown_of_a_broken_connection_quits_cleanly(port_key: &str, user_key: &str) {
    let Some(opts) = server_opts(port_key, user_key) else {
        return;
    };
    let mut monitor = Conn::new(opts.clone()).await.unwrap();
    let victim = Conn::new(opts).await.unwrap();
    let tid = victim.id();
    let before = aborted_clients(&mut monitor).await;

    let shared = Arc::new(shared());
    shared.mark_broken();
    assert!(shared.is_broken());
    let started = Instant::now();
    shutdown(Session::new(victim, shared)).await;
    assert!(
        started.elapsed() < CLOSE_TIMEOUT,
        "shutdown phải xong trong hạn đóng"
    );

    // Thread phía server biến mất (thăm dò theo điều kiện, không ngủ cố định).
    let deadline = Instant::now() + Duration::from_secs(5);
    loop {
        let n: u64 = monitor
            .query_first(format!(
                "select count(*) from information_schema.processlist where id = {tid}"
            ))
            .await
            .unwrap()
            .unwrap();
        if n == 0 {
            break;
        }
        assert!(
            Instant::now() < deadline,
            "thread {tid} vẫn còn trên server"
        );
        tokio::task::yield_now().await;
    }
    assert_eq!(
        aborted_clients(&mut monitor).await,
        before,
        "shutdown phải gửi COM_QUIT (disconnect), không thả socket thô"
    );
    monitor.disconnect().await.unwrap();
}

#[tokio::test(flavor = "multi_thread")]
async fn shutdown_of_a_broken_mysql_connection_quits_cleanly() {
    shutdown_of_a_broken_connection_quits_cleanly("MYSQL_PORT", "MYSQL_USER").await;
}

#[tokio::test(flavor = "multi_thread")]
async fn shutdown_of_a_broken_mariadb_connection_quits_cleanly() {
    shutdown_of_a_broken_connection_quits_cleanly("MARIADB_PORT", "MARIADB_USER").await;
}

// ---- hàm nhỏ ----

#[test]
fn affected_saturates_instead_of_wrapping() {
    assert_eq!(affected(0), 0);
    assert_eq!(affected(5), 5);
    assert_eq!(affected(i64::MAX as u64), i64::MAX);
    assert_eq!(affected(u64::MAX), i64::MAX);
}

#[test]
fn broken_and_unsupported_errors_have_stable_codes() {
    // `unsupported()` đã bị xoá (4 lệnh metadata nay được hỗ trợ), chỉ còn `broken()`.
    let b = broken();
    assert_eq!(b.code, CONN_NOT_FOUND);
    assert!(b.message.contains("broken"));
}

#[test]
fn fail_records_a_statement_error_and_stops() {
    let mut out = Vec::new();
    let step = fail(
        &mut out,
        2,
        "select x",
        Instant::now(),
        DbError::new(SQL_ERROR, "boom"),
    );
    assert!(matches!(step, Step::Stop));
    assert_eq!(out.len(), 1);
    assert_eq!(out[0].index, 2);
    assert_eq!(out[0].sql, "select x");
    assert_eq!(out[0].error.as_ref().unwrap().message, "boom");
}

#[test]
fn fail_on_a_cancelled_error_returns_cancelled_without_a_statement() {
    let mut out = Vec::new();
    let step = fail(&mut out, 0, "select 1", Instant::now(), cancelled());
    assert!(matches!(step, Step::Cancelled(e) if e.code == CANCELLED));
    assert!(out.is_empty());
}

#[tokio::test]
async fn drop_if_cancelled_without_a_cursor_passes_the_result_through() {
    let cancel = CancelSignal::new();
    let (res, held) = drop_if_cancelled::<u8>(Ok(3), None, &cancel).await;
    assert_eq!(res.unwrap(), 3);
    assert!(held.is_none());
    cancel.cancel();
    // Đã huỷ nhưng không giữ cursor nào: kết quả không bị đổi.
    let (res, held) = drop_if_cancelled::<u8>(Ok(4), None, &cancel).await;
    assert_eq!(res.unwrap(), 4);
    assert!(held.is_none());
}

// ---- hạn chờ sau huỷ theo người gọi (R16) ----

fn cancelled_signal() -> CancelSignal {
    let cancel = CancelSignal::new();
    cancel.cancel();
    cancel
}

/// Future trả `value` sau `secs` giây (đồng hồ giả của `start_paused`).
async fn answers_after(secs: u64) -> mysql_async::Result<u64> {
    tokio::time::sleep(Duration::from_secs(secs)).await;
    Ok(secs)
}

#[tokio::test(start_paused = true)]
async fn a_user_statement_that_finishes_within_five_seconds_keeps_its_result() {
    let cancel = cancelled_signal();
    let s = shared();
    let r = drive(answers_after(4), &CancelWait::user(&cancel), &s).await;
    assert_eq!(r.unwrap(), 4);
    assert!(!s.broken.load(Ordering::Acquire));
}

#[tokio::test(start_paused = true)]
async fn a_user_statement_is_abandoned_five_seconds_after_cancel() {
    let cancel = cancelled_signal();
    let s = shared();
    let start = tokio::time::Instant::now();
    let r = drive(
        std::future::pending::<mysql_async::Result<()>>(),
        &CancelWait::user(&cancel),
        &s,
    )
    .await;
    assert_eq!(r.unwrap_err().code, CANCELLED);
    let waited = start.elapsed();
    assert!(
        waited >= Duration::from_secs(5) && waited < Duration::from_millis(5100),
        "{waited:?}"
    );
    assert!(s.broken.load(Ordering::Acquire));
}

#[tokio::test(start_paused = true)]
async fn an_app_command_still_waits_ten_seconds_after_cancel() {
    let cancel = cancelled_signal();
    let s = shared();
    let r = drive(answers_after(8), &CancelWait::app(&cancel), &s).await;
    assert_eq!(r.unwrap(), 8);
    assert!(!s.broken.load(Ordering::Acquire));
}

// ---- Q57: chỉ người dùng huỷ mới cho phép nối lại (`lost`) ----

/// `(broken, lost)` của connection.
fn flags(s: &Shared) -> (bool, bool) {
    (
        s.broken.load(Ordering::Acquire),
        s.lost.load(Ordering::Acquire),
    )
}

/// Future trả lỗi `e` sau `secs` giây (đồng hồ giả).
async fn fails_after(secs: u64, e: mysql_async::Error) -> mysql_async::Result<()> {
    tokio::time::sleep(Duration::from_secs(secs)).await;
    Err(e)
}

#[tokio::test(start_paused = true)]
async fn a_user_statement_abandoned_after_cancel_marks_the_session_lost() {
    let cancel = cancelled_signal();
    let s = shared();
    let r = drive(
        std::future::pending::<mysql_async::Result<()>>(),
        &CancelWait::user(&cancel),
        &s,
    )
    .await;
    assert_eq!(r.unwrap_err().code, CANCELLED);
    assert_eq!(flags(&s), (true, true));
}

#[tokio::test(start_paused = true)]
async fn a_fatal_error_after_a_user_cancel_marks_the_session_lost() {
    // Cả đường chờ và đường lỗi đã có sẵn lúc gọi.
    for secs in [1, 0] {
        let cancel = cancelled_signal();
        let s = shared();
        let r = if secs == 0 {
            let ready = std::future::ready(Err::<(), _>(fatal_error()));
            drive(ready, &CancelWait::user(&cancel), &s).await
        } else {
            drive(
                fails_after(secs, fatal_error()),
                &CancelWait::user(&cancel),
                &s,
            )
            .await
        };
        assert_eq!(r.unwrap_err().code, CANCELLED);
        assert_eq!(flags(&s), (true, true), "lỗi sau {secs} s");
    }
}

#[tokio::test(start_paused = true)]
async fn a_server_error_after_a_user_cancel_keeps_the_connection() {
    let cancel = cancelled_signal();
    let s = shared();
    let interrupted = server_error(1317, "Query execution was interrupted");
    let r = drive(fails_after(1, interrupted), &CancelWait::user(&cancel), &s).await;
    assert_eq!(r.unwrap_err().code, CANCELLED);
    assert_eq!(flags(&s), (false, false));
}

#[tokio::test(start_paused = true)]
async fn an_app_command_abandoned_after_cancel_is_broken_but_not_lost() {
    let cancel = cancelled_signal();
    let s = shared();
    let r = drive(
        std::future::pending::<mysql_async::Result<()>>(),
        &CancelWait::app(&cancel),
        &s,
    )
    .await;
    assert_eq!(r.unwrap_err().code, CANCELLED);
    assert_eq!(flags(&s), (true, false));

    let s = shared();
    let r = drive(fails_after(1, fatal_error()), &CancelWait::app(&cancel), &s).await;
    assert_eq!(r.unwrap_err().code, CANCELLED);
    assert_eq!(flags(&s), (true, false));
}

#[tokio::test(start_paused = true)]
async fn a_network_error_without_a_cancel_is_broken_but_not_lost() {
    let cancel = CancelSignal::new();
    let s = shared();
    let r = drive(
        fails_after(1, fatal_error()),
        &CancelWait::user(&cancel),
        &s,
    )
    .await;
    assert_eq!(r.unwrap_err().code, SQL_ERROR);
    assert_eq!(flags(&s), (true, false));
}

// ---- Q57: câu để lại trạng thái trong phiên ----

#[test]
fn statements_that_leave_state_in_the_session_are_recognised() {
    for sql in [
        "USE d",
        "use d",
        "SET x=1",
        "Set @x = 1",
        "begin",
        "START TRANSACTION",
        "XA START 'a'",
        "LOCK TABLES t READ",
        "FLUSH TABLES WITH READ LOCK",
        "PREPARE s FROM 'select 1'",
        "CALL p()",
        "CREATE TEMPORARY TABLE t(a int)",
        "create temporary table t(a int)",
        "CREATE OR REPLACE TEMPORARY TABLE t(a int)",
        "SELECT GET_LOCK('a',1)",
        "select get_lock('a', 1)",
        "SELECT @a := 1",
    ] {
        assert!(changes_session_state(sql), "{sql:?}");
    }
}

#[test]
fn statements_that_leave_no_state_in_the_session_are_not_counted() {
    for sql in [
        "SELECT 1",
        "select * from settings",
        "UPDATE t SET a=1",
        "INSERT INTO t VALUES (1)",
        "DELETE FROM t",
        "SHOW TABLES",
        "CREATE TABLE t(a int)",
    ] {
        assert!(!changes_session_state(sql), "{sql:?}");
    }
}
