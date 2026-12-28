use super::*;
use crate::drivers::cancel_wait::CancelWait;
use std::sync::Arc;

/// `Held` không có stream (không cần server): đủ để thử các nhánh không đọc dòng.
fn held(stale: &StaleFlag) -> Held<'static> {
    Held {
        cursor_id: 9,
        stream: None,
        kinds: Vec::new(),
        cancel_safe: true,
        finished: false,
        eof: false,
        next_meta: None,
        pending_error: None,
        peeked: None,
        first_row_at: None,
        stale: stale.clone(),
        lost: StaleFlag::default(),
        user: false,
        reads: true,
    }
}

fn limits() -> Limits {
    Limits::new(10, 1 << 20)
}

fn is_stale(f: &StaleFlag) -> bool {
    f.load(Ordering::Acquire)
}

fn io_error() -> TdsError {
    TdsError::Io {
        kind: std::io::ErrorKind::ConnectionReset,
        message: "reset".to_owned(),
    }
}

// ---- db_error ----

#[test]
fn db_error_marks_the_connection_stale_for_every_non_server_error() {
    let errors = [
        io_error(),
        TdsError::Protocol("bad token".into()),
        TdsError::Tls("handshake".to_owned()),
        TdsError::Utf8,
        TdsError::Encoding("enc".into()),
    ];
    for e in errors {
        let stale = AtomicBool::new(false);
        let got = db_error(&e, &stale);
        assert_eq!(got.code, SQL_ERROR, "{e}");
        assert_eq!(got.message, error_text(&e));
        assert!(stale.load(Ordering::Acquire), "{e}");
    }
}

// ---- drive ----

#[tokio::test]
async fn drive_returns_a_ready_value_without_touching_stale() {
    let cancel = CancelSignal::new();
    let stale = AtomicBool::new(false);
    let r = drive(
        async { Ok::<_, TdsError>(7) },
        &CancelWait::app(&cancel),
        &stale,
    )
    .await;
    assert_eq!(r.unwrap(), 7);
    assert!(!stale.load(Ordering::Acquire));
}

#[tokio::test]
async fn drive_maps_a_ready_error_and_marks_stale() {
    let cancel = CancelSignal::new();
    let stale = AtomicBool::new(false);
    let r = drive(
        async { Err::<(), _>(io_error()) },
        &CancelWait::app(&cancel),
        &stale,
    )
    .await;
    let e = r.unwrap_err();
    assert_eq!(e.code, SQL_ERROR);
    assert!(e.message.contains("reset"));
    assert!(stale.load(Ordering::Acquire));
}

#[tokio::test]
async fn drive_reports_cancelled_when_an_error_comes_after_the_cancel() {
    // Huỷ = đóng TCP nên lỗi I/O đến sau tín hiệu huỷ phải thành `cancelled`, không phải lỗi SQL.
    let cancel = CancelSignal::new();
    cancel.cancel();
    let stale = AtomicBool::new(false);
    let r = drive(
        async { Err::<(), _>(io_error()) },
        &CancelWait::app(&cancel),
        &stale,
    )
    .await;
    assert_eq!(r.unwrap_err().code, CANCELLED);
    assert!(stale.load(Ordering::Acquire));
}

#[tokio::test]
async fn drive_drops_a_pending_future_when_already_cancelled() {
    let cancel = CancelSignal::new();
    cancel.cancel();
    let stale = AtomicBool::new(false);
    let r = drive(
        std::future::pending::<Result<(), TdsError>>(),
        &CancelWait::app(&cancel),
        &stale,
    )
    .await;
    assert_eq!(r.unwrap_err().code, CANCELLED);
    assert!(stale.load(Ordering::Acquire));
}

#[tokio::test]
async fn drive_stops_waiting_when_the_cancel_arrives_later() {
    let cancel = Arc::new(CancelSignal::new());
    let stale = Arc::new(AtomicBool::new(false));
    let waiter = {
        let (cancel, stale) = (cancel.clone(), stale.clone());
        tokio::spawn(async move {
            drive(
                std::future::pending::<Result<(), TdsError>>(),
                &CancelWait::app(&cancel),
                &stale,
            )
            .await
        })
    };
    // Cho task kịp chờ (không sleep thật): nhường vài lượt rồi mới huỷ.
    for _ in 0..5 {
        tokio::task::yield_now().await;
    }
    assert!(!waiter.is_finished());
    cancel.cancel();
    let e = waiter.await.unwrap().unwrap_err();
    assert_eq!(e.code, CANCELLED);
    assert!(stale.load(Ordering::Acquire));
}

// ---- Held ----

#[tokio::test]
async fn pending_error_is_reported_once_before_any_row() {
    let stale = StaleFlag::default();
    let mut h = held(&stale);
    h.pending_error = Some(DbError::new(
        SQL_ERROR,
        "Msg 8134, Level 16: divide by zero",
    ));
    let cancel = CancelSignal::new();
    let e = h
        .read_page(limits(), &CancelWait::app(&cancel))
        .await
        .err()
        .expect("phải lỗi");
    assert_eq!(e.code, SQL_ERROR);
    assert!(e.message.contains("8134"));
    assert!(h.pending_error.is_none(), "lỗi chỉ báo một lần");
    assert!(!is_stale(&stale), "lỗi server không làm connection hỏng");
    // Lần sau không còn lỗi: cursor đã `finished` nên trang rỗng và xong.
    h.finished = true;
    let page = h
        .read_page(limits(), &CancelWait::app(&cancel))
        .await
        .expect("hết lỗi");
    assert!(page.rows.is_empty());
    assert!(page.done);
}

#[tokio::test]
async fn a_finished_cursor_returns_an_empty_done_page() {
    let stale = StaleFlag::default();
    let mut h = held(&stale);
    h.finished = true;
    let page = h
        .read_page(limits(), &CancelWait::app(&CancelSignal::new()))
        .await
        .ok()
        .unwrap();
    assert!(page.rows.is_empty());
    assert!(page.done);
    assert!(!is_stale(&stale));
}

#[tokio::test]
async fn read_page_on_a_cancelled_request_is_cancelled_and_marks_stale() {
    let stale = StaleFlag::default();
    let mut h = held(&stale);
    let cancel = CancelSignal::new();
    cancel.cancel();
    let e = h
        .read_page(limits(), &CancelWait::app(&cancel))
        .await
        .err()
        .unwrap();
    assert_eq!(e.code, CANCELLED);
    assert!(
        is_stale(&stale),
        "stream đang dở giữa set nên phải bỏ connection"
    );
}

#[tokio::test]
async fn a_cursor_without_a_stream_gives_an_open_empty_page() {
    let stale = StaleFlag::default();
    let mut h = held(&stale);
    let page = h
        .read_page(limits(), &CancelWait::app(&CancelSignal::new()))
        .await
        .ok()
        .unwrap();
    assert!(page.rows.is_empty());
    assert!(!page.done);
    assert!(!is_stale(&stale));
}

#[tokio::test]
async fn cursor_trait_exposes_the_id_and_reads_pages() {
    let stale = StaleFlag::default();
    let mut h = held(&stale);
    assert_eq!(Cursor::id(&h), 9);
    h.finished = true;
    let cancel = CancelSignal::new();
    let page = Cursor::next_page(&mut h, limits(), &CancelWait::app(&cancel))
        .await
        .ok()
        .unwrap();
    assert!(page.done);
}

#[tokio::test]
async fn abandon_without_a_stream_does_nothing() {
    let stale = StaleFlag::default();
    held(&stale).abandon().await;
    assert!(!is_stale(&stale));
}

// ---- drop_if_cancelled ----

#[tokio::test]
async fn drop_if_cancelled_keeps_the_result_and_cursor_when_not_cancelled() {
    let stale = StaleFlag::default();
    let (res, kept) = drop_if_cancelled(Ok(5), Some(held(&stale)), &CancelSignal::new()).await;
    assert_eq!(res.unwrap(), 5);
    assert!(kept.is_some());
    assert!(!is_stale(&stale));
}

#[tokio::test]
async fn drop_if_cancelled_replaces_the_result_and_drops_the_cursor() {
    let stale = StaleFlag::default();
    let cancel = CancelSignal::new();
    cancel.cancel();
    let (res, kept) = drop_if_cancelled(Ok(5), Some(held(&stale)), &cancel).await;
    assert_eq!(res.unwrap_err().code, CANCELLED);
    assert!(kept.is_none());
    assert!(is_stale(&stale), "huỷ = bỏ connection");
}

#[tokio::test]
async fn drop_if_cancelled_without_a_cursor_passes_the_result_through() {
    let cancel = CancelSignal::new();
    cancel.cancel();
    let (res, kept) = drop_if_cancelled::<i32>(Ok(5), None, &cancel).await;
    assert_eq!(res.unwrap(), 5);
    assert!(kept.is_none());
    let (res, _) = drop_if_cancelled::<i32>(Err(DbError::new(SQL_ERROR, "x")), None, &cancel).await;
    assert_eq!(res.unwrap_err().code, SQL_ERROR);
}

// ---- fail ----

#[test]
fn fail_turns_a_cancel_into_a_step_and_other_errors_into_a_statement_error() {
    let mut out = Vec::new();
    let step = fail(&mut out, 2, "select 1", Instant::now(), cancelled());
    assert!(matches!(step, Step::Cancelled(ref e) if e.code == CANCELLED));
    assert!(out.is_empty(), "huỷ không ghi kết quả của câu");

    let step = fail(
        &mut out,
        2,
        "select 1/0",
        Instant::now(),
        DbError::new(SQL_ERROR, "Msg 8134"),
    );
    assert!(matches!(step, Step::Stop));
    assert_eq!(out.len(), 1);
    assert_eq!(out[0].index, 2);
    assert_eq!(out[0].sql, "select 1/0");
    assert_eq!(out[0].error.as_ref().unwrap().message, "Msg 8134");
}

// ---- split_counts (B13) ----

#[test]
fn split_counts_maps_rowcount_and_trancount() {
    assert_eq!(split_counts(Some(5), Some(0)), (Some(5), Some(false)));
    assert_eq!(split_counts(Some(1), Some(2)), (Some(1), Some(true)));
    assert_eq!(split_counts(None, None), (None, None));
    assert_eq!(split_counts(Some(3), None), (Some(3), None));
    assert_eq!(split_counts(None, Some(1)), (None, Some(true)));
    assert_eq!(split_counts(Some(0), Some(1)), (Some(0), Some(true)));
    // Biên: `i32::MAX` giữ nguyên khi nới sang i64; trancount âm không phải "trong transaction".
    assert_eq!(
        split_counts(Some(i32::MAX), Some(i32::MAX)),
        (Some(i64::from(i32::MAX)), Some(true))
    );
    assert_eq!(split_counts(Some(-1), Some(-1)), (Some(-1), Some(false)));
}

// ---- changes_session_state (B5) ----

#[test]
fn session_state_changing_batches_are_detected() {
    for sql in [
        "USE master",
        "use [shop]",
        "SET NOCOUNT ON",
        "set transaction isolation level snapshot",
        "SELECT * INTO #t FROM x",
        "create table ##g (a int)",
        "SELECT * FROM #temp",
        "EXEC sp_executesql N'select 1'",
        "exec SP_rename 'a', 'b'",
        "BEGIN TRAN",
        "begin transaction",
        "BEGIN
TRANSACTION t1",
        "SELECT 1; USE other",
        // B10
        "EXECUTE AS USER = 'x'",
        "exec as login='a'",
        "BEGIN DISTRIBUTED TRANSACTION",
    ] {
        assert!(changes_session_state(sql), "{sql}");
    }
}

/// Cách `statement` ghép `track_tx` với `opens_tran` (B9). Gọi `statement` cần server thật,
/// nên mô phỏng đúng hai dòng đó; phần có DB nằm ở `tests/mssql.rs`.
fn in_tx_after(start: bool, sql: &str) -> bool {
    let mut in_tx = start;
    track_tx(&mut in_tx, sql);
    in_tx |= opens_tran(sql);
    in_tx
}

#[test]
fn begin_tran_nested_in_try_block_sets_in_tx_and_commit_clears_it() {
    let try_tran = "BEGIN TRY BEGIN TRAN UPDATE t SET a=1 END TRY BEGIN CATCH END CATCH";
    assert!(opens_tran(try_tran));
    // `track_tx` một mình bỏ sót (chỉ xét đầu batch): đây là lỗi B9.
    let mut only_track = false;
    track_tx(&mut only_track, try_tran);
    assert!(!only_track);
    assert!(in_tx_after(false, try_tran));
    let try_select = "BEGIN TRY SELECT 1 END TRY BEGIN CATCH END CATCH";
    assert!(!opens_tran(try_select));
    assert!(!in_tx_after(false, try_select));
    // COMMIT sau đó thì thoát transaction.
    assert!(!in_tx_after(true, "COMMIT"));
    assert!(!in_tx_after(true, "ROLLBACK TRAN"));
    // Batch thường không làm mất trạng thái đang trong transaction.
    assert!(in_tx_after(true, "SELECT 1"));
}

#[test]
fn plain_batches_do_not_change_session_state() {
    for sql in [
        "SELECT 1",
        "select * from dbo.t where a = 1",
        "INSERT INTO t VALUES (1)",
        "SELECT used, settings, spx FROM t",
        // `BEGIN TRY` không mở transaction.
        "BEGIN TRY SELECT 1 END TRY BEGIN CATCH SELECT 2 END CATCH",
        // B10: `EXEC` không kèm `AS` và không phải `sp_`.
        "EXEC p",
        "",
    ] {
        assert!(!changes_session_state(sql), "{sql:?}");
    }
}

#[test]
fn cancel_safe_needs_a_read_start_and_no_write_keyword_anywhere_in_the_batch() {
    // B3: cách `statement` ghép hai hàm (`!in_tx` không xét ở đây).
    let safe = |sql: &str| cancel_safe(false, sql);
    assert!(safe("SELECT 1"));
    assert!(safe("select * from t"));
    // Bắt đầu bằng SELECT nhưng batch có ghi: chỉ `is_cancel_safe` thì nhận nhầm.
    assert!(is_cancel_safe("SELECT 1; UPDATE ##probe SET a = 2"));
    assert!(!safe("SELECT 1; UPDATE ##probe SET a = 2"));
    assert!(!safe("SELECT a INTO #x FROM t"));
    assert!(!safe("SELECT 1; EXEC p"));
    assert!(!safe("UPDATE t SET a = 1"));
}

// ---- hạn chờ sau huỷ theo người gọi (R16) ----

fn cancelled_signal() -> CancelSignal {
    let cancel = CancelSignal::new();
    cancel.cancel();
    cancel
}

#[tokio::test(start_paused = true)]
async fn a_user_batch_that_finishes_within_five_seconds_keeps_the_connection() {
    let cancel = cancelled_signal();
    let stale = AtomicBool::new(false);
    let fut = async {
        tokio::time::sleep(Duration::from_secs(4)).await;
        Ok::<_, TdsError>(4)
    };
    let r = drive(fut, &CancelWait::user(&cancel), &stale).await;
    assert_eq!(r.unwrap(), 4);
    assert!(!stale.load(Ordering::Acquire));
}

#[tokio::test(start_paused = true)]
async fn a_user_batch_is_abandoned_five_seconds_after_cancel() {
    let cancel = cancelled_signal();
    let stale = AtomicBool::new(false);
    let start = tokio::time::Instant::now();
    let r = drive(
        std::future::pending::<Result<(), TdsError>>(),
        &CancelWait::user(&cancel),
        &stale,
    )
    .await;
    assert_eq!(r.unwrap_err().code, CANCELLED);
    let waited = start.elapsed();
    assert!(
        waited >= Duration::from_secs(5) && waited < Duration::from_millis(5100),
        "{waited:?}"
    );
    assert!(stale.load(Ordering::Acquire));
}

#[tokio::test(start_paused = true)]
async fn a_server_error_after_cancel_is_cancelled_for_a_user_batch() {
    let cancel = cancelled_signal();
    let stale = AtomicBool::new(false);
    let fut = async { Err::<(), _>(io_error()) };
    let r = drive(fut, &CancelWait::user(&cancel), &stale).await;
    assert_eq!(r.unwrap_err().code, CANCELLED);
    assert!(stale.load(Ordering::Acquire));
}

// Huỷ rồi thì không hỏi được số dòng của câu cuối: câu đã xong vẫn phải được giữ (R16).
#[tokio::test]
async fn a_cancel_while_counting_rows_keeps_the_finished_statement() {
    let mut session = Session {
        client: None,
        config: Config::new(),
        in_tx: false,
        stale: StaleFlag::default(),
        lost: StaleFlag::default(),
        reset_notice: false,
        dirty: false,
    };
    let mut done = affected_statement(0, "insert t values (1)".to_owned(), 0, Instant::now());
    done.rows_affected = None;
    let mut res: DbResult<ExecuteResult> = Ok(ExecuteResult {
        statements: vec![done],
        wrote: true,
    });
    Driver::finish_execute(&mut session, &mut res, &cancelled_signal()).await;
    let result = res.expect("câu đã chạy xong không được thành lỗi của cả request");
    assert!(result.wrote);
    assert!(result.statements[0].error.is_none());
    assert_eq!(result.statements[0].rows_affected, None);
}

// ---- Q56: người dùng huỷ làm mất phiên thì báo một lần (R16) ----

/// `Session` không có connection; `stale`/`dirty` dựng tay để thử phần đánh dấu mà không cần server.
fn session_with(stale: bool, dirty: bool) -> Session {
    let session = Session {
        client: None,
        config: Config::new(),
        in_tx: false,
        stale: StaleFlag::default(),
        lost: StaleFlag::default(),
        reset_notice: false,
        dirty,
    };
    session.stale.store(stale, Ordering::Release);
    session
}

fn rows_result() -> DbResult<ExecuteResult> {
    let mut done = affected_statement(0, "select 1".to_owned(), 0, Instant::now());
    done.kind = "rows";
    done.rows_affected = None;
    Ok(ExecuteResult {
        statements: vec![done],
        wrote: false,
    })
}

fn uncounted_result() -> DbResult<ExecuteResult> {
    let mut done = affected_statement(0, "waitfor delay '1'".to_owned(), 0, Instant::now());
    done.rows_affected = None;
    Ok(ExecuteResult {
        statements: vec![done],
        wrote: false,
    })
}

/// `execute` không còn cursor: `run` gọi `finish_execute` rồi `after_command`.
async fn finish(session: &mut Session, mut res: DbResult<ExecuteResult>, cancel: &CancelSignal) {
    Driver::finish_execute(session, &mut res, cancel).await;
    Driver::after_command(session);
}

#[tokio::test]
async fn a_user_cancel_that_dropped_a_used_session_leaves_a_reset_notice() {
    let mut session = session_with(true, true);
    finish(&mut session, rows_result(), &cancelled_signal()).await;
    assert!(session.reset_notice, "không cần đếm số dòng");

    let mut session = session_with(true, true);
    finish(&mut session, uncounted_result(), &cancelled_signal()).await;
    assert!(session.reset_notice, "batch cần đếm số dòng");
}

#[tokio::test]
async fn a_drop_without_a_user_cancel_or_of_a_clean_session_is_silent() {
    let mut session = session_with(true, true);
    Driver::after_command(&mut session);
    assert!(!session.reset_notice, "app huỷ, lỗi mạng");

    let mut session = session_with(true, true);
    finish(&mut session, rows_result(), &CancelSignal::new()).await;
    assert!(!session.reset_notice, "execute không bị huỷ");

    let mut session = session_with(true, false);
    finish(&mut session, rows_result(), &cancelled_signal()).await;
    assert!(!session.reset_notice, "phiên sạch");
}

#[tokio::test]
async fn a_user_cancel_that_kept_the_connection_leaves_no_mark() {
    let mut session = session_with(false, true);
    finish(&mut session, rows_result(), &cancelled_signal()).await;
    assert!(!session.reset_notice);
    assert!(!session.lost.load(Ordering::Acquire));
    // Sau đó app huỷ một lệnh đọc làm bỏ connection: vẫn im lặng.
    session.stale.store(true, Ordering::Release);
    Driver::after_command(&mut session);
    assert!(!session.reset_notice);
}

#[test]
fn releasing_a_live_connection_clears_the_lost_mark() {
    let mut session = session_with(false, true);
    session.lost.store(true, Ordering::Release);
    Driver::after_command(&mut session);
    assert!(!session.lost.load(Ordering::Acquire));
    assert!(!session.reset_notice);
}

/// Cursor của `execute` (`user`) không có stream: chỉ xét dấu `lost`.
fn user_held(user: bool) -> Held<'static> {
    let mut h = held(&StaleFlag::default());
    h.user = user;
    h
}

#[tokio::test]
async fn a_cancelled_fetch_of_a_user_cursor_marks_the_session_lost() {
    let cancel = cancelled_signal();
    let mut h = user_held(true);
    let lost = h.lost.clone();
    let page = Cursor::next_page(&mut h, limits(), &CancelWait::user(&cancel)).await;
    assert!(page.is_ok());
    assert!(lost.load(Ordering::Acquire));
}

#[tokio::test(start_paused = true)]
async fn a_fetch_of_a_user_cursor_abandoned_after_the_deadline_marks_the_session_lost() {
    let cancel = cancelled_signal();
    let wait = CancelWait::user(&cancel);
    assert!(!wait.must_stop());
    tokio::time::advance(Duration::from_secs(6)).await;
    let mut h = user_held(true);
    let (lost, stale) = (h.lost.clone(), h.stale.clone());
    let e = Cursor::next_page(&mut h, limits(), &wait)
        .await
        .err()
        .unwrap();
    assert_eq!(e.code, CANCELLED);
    assert!(is_stale(&stale));
    assert!(lost.load(Ordering::Acquire));
}

#[tokio::test]
async fn an_app_cursor_or_an_uncancelled_fetch_does_not_mark_the_session_lost() {
    let cancel = cancelled_signal();
    let mut h = user_held(false);
    let lost = h.lost.clone();
    let e = Cursor::next_page(&mut h, limits(), &CancelWait::app(&cancel))
        .await
        .err()
        .unwrap();
    assert_eq!(e.code, CANCELLED);
    assert!(!lost.load(Ordering::Acquire));

    let cancel = CancelSignal::new();
    let mut h = user_held(true);
    let lost = h.lost.clone();
    assert!(
        Cursor::next_page(&mut h, limits(), &CancelWait::user(&cancel))
            .await
            .is_ok()
    );
    assert!(!lost.load(Ordering::Acquire));
}

#[tokio::test]
async fn settling_a_cancelled_cursor_marks_the_session_lost() {
    let cancel = cancelled_signal();
    for cancel_safe in [true, false] {
        let mut h = user_held(true);
        h.cancel_safe = cancel_safe;
        let lost = h.lost.clone();
        assert!(h.settle(&CancelWait::user(&cancel)).await);
        assert!(lost.load(Ordering::Acquire), "cancel_safe={cancel_safe}");
    }
}

#[tokio::test]
async fn settling_a_truncated_result_without_cancel_does_not_mark_the_session_lost() {
    let cancel = CancelSignal::new();
    for cancel_safe in [true, false] {
        let mut h = user_held(true);
        h.cancel_safe = cancel_safe;
        let lost = h.lost.clone();
        assert!(h.settle(&CancelWait::user(&cancel)).await);
        assert!(!lost.load(Ordering::Acquire), "cancel_safe={cancel_safe}");
    }
}

#[test]
fn the_set_of_an_update_does_not_change_session_state() {
    for sql in [
        "UPDATE t SET a = 1",
        "update t set a = 1, b = 2 where id = 3",
        "UPDATE t\nSET a = 1\nFROM t JOIN u ON u.id = t.id",
        "MERGE t USING s ON t.id = s.id WHEN MATCHED THEN UPDATE SET a = 1;",
        "UPDATE t SET a = 1; UPDATE u SET b = 2",
        "UPDATE t SET a = 1 UPDATE u SET b = 2",
    ] {
        assert!(!changes_session_state(sql), "{sql:?}");
    }
}

#[test]
fn a_set_outside_an_update_still_changes_session_state() {
    for sql in [
        "UPDATE t SET a = 1; SET NOCOUNT ON",
        "UPDATE t SET a = 1 SET NOCOUNT ON",
        "SET NOCOUNT ON; UPDATE t SET a = 1",
        "UPDATE STATISTICS t; SET NOCOUNT ON",
        "UPDATE STATISTICS t\nSET NOCOUNT ON",
        "UPDATE t SET a = 1; USE tempdb",
        "BEGIN TRAN; UPDATE t SET a = 1",
        "UPDATE #t SET a = 1",
    ] {
        assert!(changes_session_state(sql), "{sql:?}");
    }
}

#[test]
fn assigns_column_accepts_plain_and_compound_assignments_to_a_column() {
    for op in ["=", "+=", "-=", "*=", "/=", "%=", "&=", "^=", "|="] {
        for column in ["a", "t.a", "[a]", "dbo.t.[a]", "\"a\""] {
            for after_set in [format!(" {column} {op} 1"), format!("\n{column}{op}1")] {
                assert!(assigns_column(&after_set), "{after_set:?}");
            }
        }
    }
}

// Gán biến và `SET` của phiên đổi trạng thái kết nối: không được coi là `SET` của `UPDATE`.
#[test]
fn a_variable_or_session_option_after_set_is_not_a_column_assignment() {
    for after_set in [
        " @x = 1",
        " @x += 1",
        "@x=1",
        " NOCOUNT ON",
        " ANSI_NULLS, QUOTED_IDENTIFIER ON",
        " IDENTITY_INSERT dbo.t ON",
        " ROWCOUNT 10",
        "",
        " = 1",
    ] {
        assert!(!assigns_column(after_set), "{after_set:?}");
    }
    assert!(changes_session_state("SET @x = 1"));
    assert!(changes_session_state("UPDATE t SET a += 1; SET @x = 1"));
    assert!(!changes_session_state("UPDATE t SET t.[a] |= 1, b = 2"));
}

// ---- Tên cột có dấu cách trong `[...]`, `"..."` (N6 b8) ----

#[test]
fn the_set_of_a_quoted_column_name_with_spaces_does_not_change_session_state() {
    for sql in [
        "UPDATE t SET [First Name] = 'x'",
        "UPDATE t SET \"First Name\" = 1",
        "UPDATE t SET t.[First Name] += 1",
        "UPDATE t SET [dbo].[My Table].[First Name] = 1",
        "UPDATE t SET \"dbo\".\"My Table\".\"First Name\" -= 1",
        "UPDATE t SET [First Name]='x', [Last Name]='y'",
        "UPDATE t SET\n\t[Unit Price (VND)] *= 2 WHERE id = 1",
        "UPDATE t SET [Order-Id] = 1",
        "UPDATE t SET [a = b] = 1",
        "UPDATE t SET [say \"hi\" now] = 1",
        "UPDATE t SET \"a ] b\" = 1",
    ] {
        assert!(!changes_session_state(sql), "{sql:?}");
    }
}

#[test]
fn an_unclosed_quoted_column_name_is_not_an_assignment() {
    for after_set in [
        " [First Name = 'x'",
        " \"First Name = 1",
        " [a = 1",
        " \"a=1",
        " t.[a = 1",
        " [",
        " \"",
    ] {
        assert!(!assigns_column(after_set), "{after_set:?}");
    }
}

// Dấu ngoặc và dấu nháy không được làm lọt `SET` thật của phiên.
#[test]
fn a_session_set_next_to_quoted_column_names_still_changes_session_state() {
    for sql in [
        "SET @x = 1",
        "SET NOCOUNT ON",
        "UPDATE t SET [First Name] = 'x'; SET NOCOUNT ON",
        "UPDATE t SET \"First Name\" = 1 SET @x = 1",
        "SET IDENTITY_INSERT [My Table] ON",
        "SET IDENTITY_INSERT \"My Table\" ON",
        "SET @x = [First Name] FROM t",
    ] {
        assert!(changes_session_state(sql), "{sql:?}");
    }
}

// ---- `wrote` của batch không cuối (R16) ----

// `@@ROWCOUNT` chỉ là của câu cuối trong batch: 0 không có nghĩa cả batch không ghi gì.
#[test]
fn a_batch_counts_as_a_write_even_when_its_last_statement_changed_no_row() {
    let text = "UPDATE a SET v = 1; UPDATE b SET v = 1 WHERE 1 = 0";
    let mut done = affected_statement(0, text.to_owned(), 0, Instant::now());
    done.rows_affected = Some(0);
    let mut log = WriteLog::new(false);
    record(&mut log, text, false, Some(&done));
    assert!(log.wrote);

    // Batch lỗi thì vẫn không tính.
    let failed = statement_error(0, text, Instant::now(), "x".to_owned());
    let mut log = WriteLog::new(false);
    record(&mut log, text, false, Some(&failed));
    assert!(!log.wrote);
}
