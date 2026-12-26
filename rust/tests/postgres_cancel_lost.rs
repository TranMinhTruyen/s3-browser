//! N1 (SP-22/user_bugs): yêu cầu huỷ PostgreSQL bị mất. `CancelRequest` đi qua một connection TCP
//! mới; nếu nối lỗi hoặc quá 5 giây thì bị bỏ im lặng, câu cũ vẫn chạy trên server và lệnh kế xếp
//! hàng sau nó. Driver phải: phát hiện connection chưa rảnh (gửi câu rỗng, có phản hồi mới là rảnh),
//! gửi lại yêu cầu huỷ, và báo `sqlError` thay vì treo khi quá hạn.
//!
//! Test dùng một proxy TCP: connection đầu tiên tới proxy (connection `open`) luôn được chuyển
//! tiếp; các connection sau (chính là các `CancelRequest`) theo kịch bản `Mode` đặt sẵn. Lệnh kế
//! bị treo là lỗi, nên mọi lời gọi có thể treo chạy qua `within` (giới hạn thời gian).
//!
//! Cần server thật (`s3b-test-postgres`); không có thì `skip_or_fail` (xem `pg_common`).

mod common;
mod pg_common;

use common::*;
use pg_common::*;
use serde_json::json;
use std::collections::VecDeque;
use std::io::{Read, Write};
use std::net::{Shutdown, SocketAddr, TcpListener, TcpStream};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, mpsc};
use std::time::{Duration, Instant};

static LOCK: Mutex<()> = Mutex::new(());

fn serial() -> MutexGuard<'static, ()> {
    LOCK.lock().unwrap_or_else(|e| e.into_inner())
}

/// Message của lỗi khi huỷ không thành công (hợp đồng Rust ↔ Go của plan).
const NOT_CANCELLED: &str = "the previous statement could not be cancelled and is still running on the server; try again or reconnect";

// ---- proxy ----

/// Cách proxy xử lý một connection (không phải connection đầu tiên).
#[derive(Clone, Copy)]
enum Mode {
    /// Chuyển tiếp tới server thật.
    Forward,
    /// Đóng ngay khi vừa nhận.
    Close,
    /// Nhận nhưng giữ im (không đọc, không đóng) tới khi `Proxy` bị drop.
    Hold,
    /// Như cổng publish của Docker lúc chậm: client gửi FIN thì đáp EOF ngay, còn `CancelRequest`
    /// chỉ tới server khi test gọi `Proxy::release`. Mỗi `Proxy` dùng được một lần.
    Delay,
}

struct ProxyState {
    accepted: AtomicUsize,
    script: Mutex<VecDeque<Mode>>,
    fallback: Mutex<Mode>,
    held: Mutex<Vec<TcpStream>>,
    released: Mutex<Option<mpsc::Receiver<()>>>,
}

struct Proxy {
    port: u16,
    state: Arc<ProxyState>,
    release: mpsc::Sender<()>,
}

impl Proxy {
    /// `script`: chế độ của các connection thứ 2, 3... theo thứ tự; hết thì dùng `fallback`.
    fn start(target_port: u16, script: &[Mode], fallback: Mode) -> Self {
        let listener = TcpListener::bind(("127.0.0.1", 0)).expect("bind proxy");
        let port = listener.local_addr().unwrap().port();
        let (release, released) = mpsc::channel();
        let state = Arc::new(ProxyState {
            accepted: AtomicUsize::new(0),
            script: Mutex::new(script.iter().copied().collect()),
            fallback: Mutex::new(fallback),
            held: Mutex::new(Vec::new()),
            released: Mutex::new(Some(released)),
        });
        let st = state.clone();
        let target = SocketAddr::from(([127, 0, 0, 1], target_port));
        std::thread::spawn(move || {
            for client in listener.incoming().flatten() {
                let n = st.accepted.fetch_add(1, Ordering::SeqCst);
                let mode = if n == 0 {
                    Mode::Forward
                } else {
                    let next = st.script.lock().unwrap().pop_front();
                    next.unwrap_or_else(|| *st.fallback.lock().unwrap())
                };
                match mode {
                    Mode::Close => drop(client),
                    Mode::Hold => st.held.lock().unwrap().push(client),
                    Mode::Forward => forward(client, target),
                    Mode::Delay => {
                        let released = st.released.lock().unwrap().take().unwrap();
                        delay(client, target, released);
                    }
                }
            }
        });
        Self {
            port,
            state,
            release,
        }
    }

    /// Cho `CancelRequest` đang bị giữ (`Mode::Delay`) đi tiếp tới server.
    fn release(&self) {
        self.release.send(()).expect("chưa có yêu cầu huỷ bị giữ");
    }

    fn set_fallback(&self, mode: Mode) {
        *self.state.fallback.lock().unwrap() = mode;
    }

    /// Số connection tới proxy sau connection `open` (mỗi lần gửi yêu cầu huỷ là một connection).
    fn cancel_attempts(&self) -> usize {
        self.state.accepted.load(Ordering::SeqCst).saturating_sub(1)
    }
}

impl Drop for Proxy {
    fn drop(&mut self) {
        self.state.held.lock().unwrap().clear();
    }
}

fn forward(client: TcpStream, target: SocketAddr) {
    let Ok(server) = TcpStream::connect(target) else {
        return;
    };
    let (Ok(mut c_read), Ok(mut s_read)) = (client.try_clone(), server.try_clone()) else {
        return;
    };
    let (mut c_write, mut s_write) = (client, server);
    // Một đầu đóng thì đóng chiều ghi phía còn lại (luồng kia giữ bản sao socket nên drop không đủ).
    std::thread::spawn(move || {
        let _ = std::io::copy(&mut c_read, &mut s_write);
        let _ = s_write.shutdown(Shutdown::Write);
    });
    std::thread::spawn(move || {
        let _ = std::io::copy(&mut s_read, &mut c_write);
        let _ = c_write.shutdown(Shutdown::Write);
    });
}

fn delay(mut client: TcpStream, target: SocketAddr, released: mpsc::Receiver<()>) {
    std::thread::spawn(move || {
        // `CancelRequest` không TLS dài đúng 16 byte.
        let mut request = [0u8; 16];
        if client.read_exact(&mut request).is_err() {
            return;
        }
        let Ok(mut watch) = client.try_clone() else {
            return;
        };
        std::thread::spawn(move || {
            if matches!(watch.read(&mut [0u8; 1]), Ok(0)) {
                let _ = watch.shutdown(Shutdown::Write);
            }
        });
        if released.recv().is_err() {
            return;
        }
        let Ok(mut server) = TcpStream::connect(target) else {
            return;
        };
        let _ = server.write_all(&request);
        let _ = std::io::copy(&mut server, &mut client);
        let _ = client.shutdown(Shutdown::Write);
    });
}

// ---- helper ----

/// Connection mở qua proxy. Khi test đang panic (lệnh bị treo) thì không `close` vì `close` cũng
/// sẽ treo theo actor bị kẹt.
struct Session(Option<Conn>);

impl Session {
    fn id(&self) -> u64 {
        self.0.as_ref().unwrap().id
    }
}

impl Drop for Session {
    fn drop(&mut self) {
        if std::thread::panicking() {
            std::mem::forget(self.0.take());
        }
    }
}

fn open_via(pg: &Server, proxy: &Proxy) -> Session {
    let r = call(
        "open",
        pg.params_with("disable", json!({"port": proxy.port})),
    );
    Session(Some(Conn {
        id: ok(&r)["connId"].as_u64().unwrap(),
    }))
}

/// Chạy `f` ở thread riêng; quá `secs` giây thì fail (lệnh kế bị treo sau huỷ).
fn within<T: Send + 'static>(secs: u64, what: &str, f: impl FnOnce() -> T + Send + 'static) -> T {
    let (tx, rx) = mpsc::channel();
    std::thread::spawn(move || {
        let _ = tx.send(f());
    });
    rx.recv_timeout(Duration::from_secs(secs))
        .unwrap_or_else(|_| panic!("{what}: quá {secs} giây, lệnh bị treo sau huỷ"))
}

/// Chờ kết quả của thread gọi lệnh tối đa `secs` giây (lệnh bị huỷ phải trả `cancelled` ngay).
fn join_within(
    t: std::thread::JoinHandle<serde_json::Value>,
    secs: u64,
    what: &str,
) -> serde_json::Value {
    within(secs, what, move || t.join().unwrap())
}

fn run(conn: u64, what: &str, secs: u64, sql: &str) -> serde_json::Value {
    let sql = sql.to_owned();
    within(secs, what, move || exec(conn, &sql))
}

fn run_page(conn: u64, what: &str, secs: u64, sql: &str, page: u64) -> serde_json::Value {
    let sql = sql.to_owned();
    within(secs, what, move || exec_page(conn, &sql, page, MAX_BYTES))
}

fn wait_for(what: &str, secs: u64, mut cond: impl FnMut() -> bool) {
    let deadline = Instant::now() + Duration::from_secs(secs);
    while !cond() {
        assert!(
            Instant::now() < deadline,
            "{what}: không đạt sau {secs} giây"
        );
        std::thread::sleep(Duration::from_millis(20));
    }
}

fn active_count(monitor: &Conn, marker: &str) -> serde_json::Value {
    monitor.first(&format!(
        "select count(*) from pg_stat_activity where state = 'active' \
         and pid <> pg_backend_pid() and query like '%{marker}%'"
    ))
}

/// (h) 20 câu ngắn liên tiếp: không câu nào bị yêu cầu huỷ muộn huỷ nhầm.
fn assert_no_stray_cancel(conn: u64) {
    for i in 0..20 {
        let r = run(
            conn,
            "câu ngắn sau phục hồi",
            30,
            "select pg_sleep(0.05), 1",
        );
        assert_eq!(r["ok"], true, "câu {i} bị huỷ nhầm: {r}");
        assert!(
            statements(&r)[0]["error"].is_null(),
            "câu {i} bị huỷ nhầm: {r}"
        );
    }
}

fn start_sleeper(
    c: &Session,
    secs: u32,
) -> (std::thread::JoinHandle<serde_json::Value>, u64, String) {
    let m = marker("lost");
    let id = next_id();
    let t = {
        let (conn, sql) = (c.id(), format!("select pg_sleep({secs}), '{m}'"));
        std::thread::spawn(move || {
            call_with_id(
                id,
                "execute",
                json!({"connId": conn, "sql": sql, "pageSize": 10, "maxPageBytes": MAX_BYTES}),
            )
        })
    };
    (t, id, m)
}

// ---- (a), (b): huỷ đầu bị mất, gửi lại thành công ----

fn lost_first_cancel_is_resent(test: &str, first: Mode) {
    let _g = serial();
    let Some(pg) = server(test) else {
        return;
    };
    let proxy = Proxy::start(pg.port, &[first, first], Mode::Forward);
    let c = open_via(&pg, &proxy);
    let monitor = pg.conn();
    let (t, id, m) = start_sleeper(&c, 60);
    wait_until_active(&monitor, &m);
    cancel(id);
    // 12 s chỉ là chốt chống treo: 5 s chờ server, cộng tối đa 5 s nếu yêu cầu huỷ bị giữ im.
    assert_cancelled_statement(&join_within(t, 12, "lệnh bị huỷ"));
    let started = Instant::now();
    let r = run(c.id(), "select 1 sau huỷ bị mất", 30, "select 1");
    assert_eq!(first_cell(&r), "1", "{r}");
    assert!(started.elapsed() < Duration::from_secs(30));
    assert!(proxy.cancel_attempts() >= 2, "phải gửi lại yêu cầu huỷ");
    assert_no_stray_cancel(c.id());
}

#[test]
fn a_lost_cancel_connection_closed_at_once_is_resent_and_the_next_command_runs() {
    lost_first_cancel_is_resent("lost_close", Mode::Close);
}

#[test]
fn a_lost_cancel_connection_held_silent_is_resent_and_the_next_command_runs() {
    lost_first_cancel_is_resent("lost_hold", Mode::Hold);
}

/// `execute` bị huỷ lúc đang chạy trả `ok`, câu đang chạy mang mã `cancelled`.
fn assert_cancelled_statement(r: &serde_json::Value) {
    assert_eq!(r["ok"], true, "{r}");
    assert_eq!(statements(r)[0]["error"]["code"], "cancelled", "{r}");
    assert_eq!(ok(r)["wrote"], false, "{r}");
}

// ---- (c), (d): mọi huỷ bị mất ----

/// Phiên có `temp table` và `SET`, câu `pg_sleep(25)` đã bị huỷ (huỷ không tới server).
struct Stuck {
    pg: Server,
    proxy: Proxy,
    c: Session,
    monitor: Conn,
    marker: String,
}

fn stuck(test: &str) -> Option<Stuck> {
    let pg = server(test)?;
    let proxy = Proxy::start(pg.port, &[], Mode::Close);
    let c = open_via(&pg, &proxy);
    let monitor = pg.conn();
    let r = run(
        c.id(),
        "chuẩn bị phiên",
        30,
        "set application_name = 'lost_x'",
    );
    assert!(statements(&r)[0]["error"].is_null(), "{r}");
    let r = run(
        c.id(),
        "chuẩn bị phiên",
        30,
        "create temp table s3b_lost_tmp as select 1 as a",
    );
    assert!(statements(&r)[0]["error"].is_null(), "{r}");
    let (t, id, m) = start_sleeper(&c, 25);
    wait_until_active(&monitor, &m);
    cancel(id);
    assert_cancelled_statement(&join_within(t, 7, "lệnh bị huỷ"));
    Some(Stuck {
        pg,
        proxy,
        c,
        monitor,
        marker: m,
    })
}

fn assert_session_intact(c: &Session) {
    let r = run(
        c.id(),
        "phiên còn nguyên",
        30,
        "select current_setting('application_name')",
    );
    assert_eq!(first_cell(&r), "lost_x", "{r}");
    let r = run(
        c.id(),
        "temp table còn",
        30,
        "select count(*) from s3b_lost_tmp",
    );
    assert_eq!(first_cell(&r), "1", "{r}");
}

#[test]
fn when_every_cancel_is_lost_the_next_command_fails_with_sql_error_before_the_old_one_ends() {
    let _g = serial();
    let Some(s) = stuck("lost_all") else {
        return;
    };
    let started = Instant::now();
    let r = run(s.c.id(), "lệnh kế khi huỷ bị mất", 20, "select 1");
    assert_eq!(err_code(&r), "sqlError", "{r}");
    assert_eq!(r["error"]["message"], NOT_CANCELLED, "{r}");
    assert!(started.elapsed() < Duration::from_secs(20));
    assert_eq!(
        active_count(&s.monitor, &s.marker),
        "1",
        "câu cũ phải còn chạy lúc lỗi được báo"
    );
    // Mở lại proxy: lệnh sau chạy được, phiên còn nguyên.
    s.proxy.set_fallback(Mode::Forward);
    assert_session_intact(&s.c);
    assert_no_stray_cancel(s.c.id());
    let _ = &s.pg;
}

#[test]
fn cancelling_the_waiting_next_command_returns_cancelled_at_once_and_a_later_one_runs() {
    let _g = serial();
    let Some(s) = stuck("lost_cancel_waiting") else {
        return;
    };
    let id2 = next_id();
    let conn = s.c.id();
    // stuck() đã tiêu các lần huỷ của lệnh cũ: mốc để nhận biết lần huỷ mới của lệnh kế.
    let baseline = s.proxy.cancel_attempts();
    let t2 = std::thread::spawn(move || {
        call_with_id(
            id2,
            "execute",
            json!({"connId": conn, "sql": "select 2", "pageSize": 10, "maxPageBytes": MAX_BYTES}),
        )
    });
    // Lệnh kế đã vào vòng phục hồi: có thêm yêu cầu huỷ sau mốc.
    wait_for("lệnh kế vào vòng phục hồi", 10, || {
        s.proxy.cancel_attempts() > baseline
    });
    cancel(id2);
    let (tx, rx) = mpsc::channel();
    std::thread::spawn(move || {
        let _ = tx.send(t2.join().unwrap());
    });
    let r = rx
        .recv_timeout(Duration::from_secs(3))
        .expect("lệnh bị huỷ phải trả cancelled ngay");
    assert_eq!(err_code(&r), "cancelled", "{r}");
    s.proxy.set_fallback(Mode::Forward);
    let r = run(s.c.id(), "lệnh sau", 30, "select 3");
    assert_eq!(first_cell(&r), "3", "{r}");
    assert_session_intact(&s.c);
}

// ---- (e), (f): bỏ cursor / cắt trang ----

/// Mỗi dòng > 8 KB để server flush ngay từng dòng (không thì cả câu chỉ tới client lúc kết thúc).
const SLOW_ROWS: &str = "select x, pg_sleep(1), repeat('x', 9000) from generate_series(1,100) x";

#[test]
fn abandoning_a_slow_cursor_whose_cancel_is_lost_still_runs_the_next_command() {
    let _g = serial();
    let Some(pg) = server("lost_abandon") else {
        return;
    };
    let proxy = Proxy::start(pg.port, &[Mode::Close, Mode::Close], Mode::Forward);
    let c = open_via(&pg, &proxy);
    let r = run_page(c.id(), "mở cursor chậm", 30, SLOW_ROWS, 1);
    assert_eq!(ok(&r)["statements"][0]["done"], false, "{r}");
    // Lệnh kế bỏ cursor: yêu cầu huỷ đầu mất, phải được gửi lại.
    let r = run(c.id(), "lệnh sau khi bỏ cursor", 30, "select 5");
    assert_eq!(first_cell(&r), "5", "{r}");
    assert!(proxy.cancel_attempts() >= 2, "phải gửi lại yêu cầu huỷ");
    assert_no_stray_cancel(c.id());
}

#[test]
fn a_script_with_a_slow_truncated_statement_still_returns_the_last_statement() {
    let _g = serial();
    let Some(pg) = server("lost_script") else {
        return;
    };
    let proxy = Proxy::start(pg.port, &[Mode::Close, Mode::Close], Mode::Forward);
    let c = open_via(&pg, &proxy);
    let r = run_page(
        c.id(),
        "script có câu chậm bị cắt trang",
        30,
        &format!("{SLOW_ROWS}; select 3"),
        1,
    );
    let st = statements(&r);
    assert_eq!(st.len(), 2, "{r}");
    assert_eq!(st[0]["truncated"], true, "{r}");
    assert_eq!(st[1]["rows"][0][0], "3", "{r}");
    assert_no_stray_cancel(c.id());
}

// ---- (g): commit bị khoá chặn ----

#[test]
fn a_commit_blocked_by_a_row_lock_is_cancelled_even_when_the_cancel_is_lost_and_changes_nothing() {
    let _g = serial();
    let Some(pg) = server("lost_commit") else {
        return;
    };
    let table = "s3b_lost_commit_t";
    let (locker, monitor) = (pg.conn(), pg.conn());
    for sql in [
        format!("DROP TABLE IF EXISTS public.{table}"),
        format!("CREATE TABLE public.{table} (id integer primary key, name text)"),
        format!("INSERT INTO public.{table} VALUES (1,'a')"),
    ] {
        let r = locker.exec(&sql);
        assert!(statements(&r)[0]["error"].is_null(), "{sql}: {r}");
    }
    let proxy = Proxy::start(pg.port, &[], Mode::Close);
    let c = open_via(&pg, &proxy);
    locker.exec("BEGIN");
    let r = locker.exec(&format!(
        "SELECT * FROM public.{table} WHERE id = 1 FOR UPDATE"
    ));
    assert!(statements(&r)[0]["error"].is_null(), "{r}");

    let id = next_id();
    let conn = c.id();
    let t = std::thread::spawn(move || {
        call_with_id(
            id,
            "commit",
            json!({
                "connId": conn, "schema": "public", "table": table,
                "columns": ["id", "name"],
                "updates": [{"original": ["1", "a"], "changes": {"name": "changed"}}]
            }),
        )
    });
    wait_until_active(&monitor, table);
    cancel(id);
    let (tx, rx) = mpsc::channel();
    std::thread::spawn(move || {
        let _ = tx.send(t.join().unwrap());
    });
    let r = rx
        .recv_timeout(Duration::from_secs(10))
        .expect("commit bị huỷ phải trả cancelled, không treo");
    assert_eq!(err_code(&r), "cancelled", "{r}");

    proxy.set_fallback(Mode::Forward);
    locker.exec("ROLLBACK");
    let r = run(
        c.id(),
        "đọc lại sau commit bị huỷ",
        30,
        &format!("select name from public.{table} where id = 1"),
    );
    assert_eq!(first_cell(&r), "a", "dữ liệu không được đổi: {r}");
    assert_no_stray_cancel(c.id());
    locker.exec(&format!("DROP TABLE IF EXISTS public.{table}"));
}

// ---- (i): yêu cầu huỷ còn trên đường (F-PGCANCEL) ----

#[test]
fn a_cancel_still_on_the_way_holds_back_the_next_command_and_does_not_hit_it() {
    let _g = serial();
    let Some(pg) = server("cancel_on_the_way") else {
        return;
    };
    let proxy = Proxy::start(pg.port, &[Mode::Delay], Mode::Forward);
    let c = open_via(&pg, &proxy);
    let monitor = pg.conn();
    let (first, id, m) = start_sleeper(&c, 60);
    wait_until_active(&monitor, &m);
    cancel(id);

    // Lệnh bị huỷ còn chờ server (tối đa 5 s), lệnh kế gửi ngay phải xếp sau nó.
    let next = marker("next");
    let (conn, sql) = (c.id(), format!("select 42, pg_sleep(2), '{next}'"));
    let t = std::thread::spawn(move || exec(conn, &sql));
    // Cho lệnh kế đủ thời gian tới server trong lúc yêu cầu huỷ còn bị giữ. 3 giây: dài hơn một
    // nhịp gửi lại huỷ (1 s), ngắn hơn hạn chờ server đóng connection huỷ (5 s).
    let deadline = Instant::now() + Duration::from_secs(3);
    let mut reached_early = false;
    while !reached_early && Instant::now() < deadline {
        reached_early = active_count(&monitor, &next) == "1";
        std::thread::sleep(Duration::from_millis(20));
    }
    assert!(
        !first.is_finished(),
        "lệnh bị huỷ trả kết quả khi server chưa nhận yêu cầu huỷ"
    );
    proxy.release();
    assert_cancelled_statement(&join_within(first, 4, "lệnh bị huỷ"));
    let r = join_within(t, 30, "lệnh kế");
    assert_eq!(first_cell(&r), "42", "lệnh kế bị huỷ nhầm: {r}");
    assert!(
        !reached_early,
        "lệnh kế tới server khi yêu cầu huỷ còn trên đường"
    );
}
