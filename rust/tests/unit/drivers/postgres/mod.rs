use super::*;
use crate::protocol::TlsParams;
use std::io::Read;
use std::net::TcpListener;
use std::sync::Mutex;

/// Server giả: ghi lại mỗi lần nối là `ssl` (client gửi SSLRequest) hay `plain` (gửi thẳng
/// StartupMessage). SSLRequest được trả `N` (không hỗ trợ TLS), còn lại đóng socket ngay.
/// Thread chặn ở `accept` tới hết process; cổng tự chọn nên các test không đụng nhau.
fn fake_server() -> (u16, Arc<Mutex<Vec<&'static str>>>) {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let port = listener.local_addr().unwrap().port();
    let log = Arc::new(Mutex::new(Vec::new()));
    let seen = log.clone();
    std::thread::spawn(move || {
        for stream in listener.incoming() {
            let Ok(mut stream) = stream else { continue };
            let mut head = [0u8; 8];
            if stream.read_exact(&mut head).is_err() {
                continue;
            }
            // Mã SSLRequest 80877103 = 0x04d2162f nằm ở byte 4..8.
            if head[4..8] == [0x04, 0xd2, 0x16, 0x2f] {
                seen.lock().unwrap().push("ssl");
                let _ = std::io::Write::write_all(&mut stream, b"N");
            } else {
                seen.lock().unwrap().push("plain");
            }
        }
    });
    (port, log)
}

/// Cổng chắc chắn không có ai nghe: bind rồi nhả ngay.
fn closed_port() -> u16 {
    TcpListener::bind("127.0.0.1:0")
        .unwrap()
        .local_addr()
        .unwrap()
        .port()
}

fn config(port: u16) -> Config {
    let mut c = Config::new();
    c.host("127.0.0.1")
        .port(port)
        .user("u")
        .password("super-secret-pw")
        .connect_timeout(Duration::from_secs(5));
    c
}

fn tls_for(mode: TlsMode) -> Option<Arc<ClientConfig>> {
    crate::drivers::tls::client_config(&TlsParams {
        mode,
        ca_file: None,
    })
    .ok()
    .flatten()
}

/// Chỉ cho test: như `try_connect` nhưng bỏ cờ xác thực.
async fn connect(
    config: &Config,
    mode: TlsMode,
    tls: Option<&Arc<ClientConfig>>,
) -> DbResult<(Client, JoinHandle<()>, Option<Arc<ClientConfig>>)> {
    try_connect(config, mode, tls).await.map_err(|(e, _)| e)
}

/// Thứ tự các lần nối server giả thấy khi `connect` ở `mode`, kèm lỗi cuối.
async fn attempts(mode: TlsMode) -> (Vec<&'static str>, DbError) {
    let (port, log) = fake_server();
    let tls = tls_for(mode);
    let Err(err) = connect(&config(port), mode, tls.as_ref()).await else {
        panic!("server giả không bao giờ nối được");
    };
    let order = log.lock().unwrap().clone();
    (order, err)
}

fn params(json: serde_json::Value) -> OpenParams {
    serde_json::from_value(json).unwrap()
}

// ---- mở: kiểm dữ liệu đầu vào ----

#[tokio::test]
async fn open_requires_a_host() {
    for host in [serde_json::Value::Null, serde_json::json!("")] {
        let p = params(serde_json::json!({
            "driver": "postgres", "host": host, "username": "u"
        }));
        let err = open(p).await.err().unwrap();
        assert_eq!(err.code, INVALID_REQUEST);
        assert_eq!(err.message, "missing host");
    }
    let p = params(serde_json::json!({"driver": "postgres", "username": "u"}));
    assert_eq!(open(p).await.err().unwrap().code, INVALID_REQUEST);
}

#[tokio::test]
async fn open_requires_a_username() {
    for user in [serde_json::Value::Null, serde_json::json!("")] {
        let p = params(serde_json::json!({
            "driver": "postgres", "host": "127.0.0.1", "username": user
        }));
        let err = open(p).await.err().unwrap();
        assert_eq!(err.code, INVALID_REQUEST);
        assert_eq!(err.message, "missing username");
    }
}

#[tokio::test]
async fn open_with_unreadable_ca_file_fails_before_connecting() {
    // Cổng đóng: nếu code có nối thì lỗi sẽ là lỗi nối, không phải lỗi CA.
    let port = closed_port();
    for mode in ["verify-ca", "verify-full"] {
        let p = params(serde_json::json!({
            "driver": "postgres", "host": "127.0.0.1", "port": port, "username": "u",
            "password": "super-secret-pw",
            "tls": {"mode": mode, "caFile": "Z:/khong/ton/tai/ca.pem"}
        }));
        let err = open(p).await.err().unwrap();
        assert_eq!(err.code, OPEN_FAILED, "{mode}");
        assert!(!err.message.contains("super-secret-pw"));
    }
}

#[tokio::test]
async fn open_to_a_refused_port_is_open_failed_without_the_password() {
    let p = params(serde_json::json!({
        "driver": "postgres", "host": "127.0.0.1", "port": closed_port(),
        "username": "u", "password": "super-secret-pw"
    }));
    let err = open(p).await.err().unwrap();
    assert_eq!(err.code, OPEN_FAILED);
    assert!(!err.message.is_empty());
    assert!(!err.message.contains("super-secret-pw"), "{}", err.message);
}

#[tokio::test]
async fn open_to_a_server_that_hangs_up_is_open_failed() {
    let (port, log) = fake_server();
    let p = params(serde_json::json!({
        "driver": "postgres", "host": "127.0.0.1", "port": port,
        "username": "u", "password": "super-secret-pw", "database": "d"
    }));
    let err = open(p).await.err().unwrap();
    assert_eq!(err.code, OPEN_FAILED);
    assert!(!err.message.contains("super-secret-pw"));
    // `disable` (mặc định) chỉ nối thường, đúng một lần.
    assert_eq!(*log.lock().unwrap(), ["plain"]);
}

// ---- kết nối: thứ tự thử theo từng chế độ ----

#[tokio::test]
async fn disable_tries_only_plain() {
    let (order, err) = attempts(TlsMode::Disable).await;
    assert_eq!(order, ["plain"]);
    assert_eq!(err.code, OPEN_FAILED);
}

#[tokio::test]
async fn allow_tries_plain_then_tls() {
    let (order, err) = attempts(TlsMode::Allow).await;
    assert_eq!(order, ["plain", "ssl"]);
    // Trả lỗi của lần thử CUỐI (TLS), không phải lần thường.
    assert_eq!(err.code, OPEN_FAILED);
    assert!(err.message.contains("TLS"), "{}", err.message);
}

#[tokio::test]
async fn prefer_tries_tls_then_plain() {
    let (order, err) = attempts(TlsMode::Prefer).await;
    assert_eq!(order, ["ssl", "plain"]);
    // Lần cuối là nối thường nên lỗi không nhắc tới TLS.
    assert_eq!(err.code, OPEN_FAILED);
    assert!(!err.message.contains("TLS"), "{}", err.message);
}

#[tokio::test]
async fn require_and_verify_modes_try_only_tls() {
    for mode in [TlsMode::Require, TlsMode::VerifyCa, TlsMode::VerifyFull] {
        // `connect` chỉ xem có cấu hình TLS hay không; dùng config không kiểm cert cho cả ba
        // để khỏi cần CA thật (việc kiểm chứng chỉ do `drivers::tls` lo và test riêng).
        let (port, log) = fake_server();
        let tls = tls_for(TlsMode::Require);
        let err = connect(&config(port), mode, tls.as_ref())
            .await
            .err()
            .unwrap();
        assert_eq!(*log.lock().unwrap(), ["ssl"], "{mode:?}");
        assert!(err.message.contains("TLS"), "{mode:?}: {}", err.message);
    }
}

#[tokio::test]
async fn without_a_tls_config_only_plain_is_tried_whatever_the_mode() {
    let (port, log) = fake_server();
    let err = connect(&config(port), TlsMode::Prefer, None)
        .await
        .err()
        .unwrap();
    assert_eq!(err.code, OPEN_FAILED);
    assert_eq!(*log.lock().unwrap(), ["plain"]);
}

#[tokio::test]
async fn connect_errors_never_contain_the_password() {
    for mode in [
        TlsMode::Disable,
        TlsMode::Allow,
        TlsMode::Prefer,
        TlsMode::Require,
    ] {
        let (_, err) = attempts(mode).await;
        assert!(!err.message.contains("super-secret-pw"), "{mode:?}");
    }
}

// ---- error_text ----

#[tokio::test]
async fn error_text_chains_the_causes_of_a_connection_error() {
    let port = closed_port();
    let e = connect_plain(&config(port)).await.err().unwrap();
    let text = error_text(&e);
    // `Display` của tokio-postgres chỉ có phần chung; nguyên nhân thật phải được nối vào.
    assert!(text.starts_with(&e.to_string()), "{text}");
    assert!(text.contains(": "), "{text}");
    assert!(text.len() > e.to_string().len(), "{text}");
    assert!(!text.contains("super-secret-pw"));
}

#[test]
fn default_port_is_the_postgres_port() {
    assert_eq!(DEFAULT_PORT, 5432);
    assert_eq!(DRIVER, "postgres");
}

// ---- CancelGate ----

/// Task chờ tới khi `rx` nhận (hoặc bên gửi bị drop), mô phỏng một `send_cancel` chưa xong.
fn waiting_task() -> (tokio::sync::oneshot::Sender<()>, JoinHandle<()>) {
    let (tx, rx) = tokio::sync::oneshot::channel::<()>();
    (
        tx,
        tokio::spawn(async move {
            let _ = rx.await;
        }),
    )
}

/// `settle` chưa xong sau 1 giờ giả (giờ tạm dừng nên không ngủ thật).
async fn is_pending(gate: &Arc<CancelGate>) -> bool {
    tokio::time::timeout(Duration::from_secs(3600), gate.settle())
        .await
        .is_err()
}

fn tracked(gate: &CancelGate) -> usize {
    gate.sent.lock().unwrap().len()
}

#[tokio::test(start_paused = true)]
async fn settle_on_an_empty_gate_returns_immediately() {
    let gate = Arc::new(CancelGate::default());
    assert!(!is_pending(&gate).await);
    // Gọi lại vẫn trả ngay.
    gate.settle().await;
    assert_eq!(tracked(&gate), 0);
}

#[tokio::test(start_paused = true)]
async fn settle_returns_when_the_tracked_task_is_already_finished() {
    let gate = Arc::new(CancelGate::default());
    let done = tokio::spawn(async {});
    while !done.is_finished() {
        tokio::task::yield_now().await;
    }
    gate.track(done);
    assert!(!is_pending(&gate).await);
    assert_eq!(tracked(&gate), 0, "settle phải lấy hết danh sách");
}

#[tokio::test(start_paused = true)]
async fn track_drops_finished_tasks_and_keeps_running_ones() {
    let gate = Arc::new(CancelGate::default());
    let done = tokio::spawn(async {});
    while !done.is_finished() {
        tokio::task::yield_now().await;
    }
    gate.track(done);
    // `Shared` chỉ ghi nhận kết quả khi có ai poll nó: task đã xong mà chưa ai poll thì `peek()`
    // vẫn là `None` và `track` chưa dọn được. Poll nó tới xong (như `settle` làm) rồi mới kiểm.
    let first = gate.sent.lock().unwrap()[0].clone();
    first.await;
    let (tx_a, running) = waiting_task();
    gate.track(running);
    // Mục đã xong (đã được poll) bị bỏ khi thêm task mới; chỉ còn task đang chạy.
    assert_eq!(tracked(&gate), 1);
    let (tx_b, other) = waiting_task();
    gate.track(other);
    assert_eq!(tracked(&gate), 2);
    tx_a.send(()).unwrap();
    tx_b.send(()).unwrap();
    assert!(!is_pending(&gate).await);
}

#[tokio::test(start_paused = true)]
async fn settle_waits_for_a_running_task() {
    let gate = Arc::new(CancelGate::default());
    let (tx2, task2) = waiting_task();
    gate.track(task2);
    let waiter = tokio::spawn({
        let gate = gate.clone();
        async move { gate.settle().await }
    });
    tokio::task::yield_now().await;
    assert!(!waiter.is_finished());
    tx2.send(()).unwrap();
    waiter.await.unwrap();
}

#[tokio::test(start_paused = true)]
async fn settle_also_waits_for_a_task_registered_while_waiting() {
    let gate = Arc::new(CancelGate::default());
    let (tx_a, a) = waiting_task();
    gate.track(a);
    let waiter = tokio::spawn({
        let gate = gate.clone();
        async move { gate.settle().await }
    });
    // Cho waiter chạy tới chỗ chờ `a`.
    for _ in 0..3 {
        tokio::task::yield_now().await;
    }
    // `settle` chỉ clone (không lấy ra) nên `a` còn trong danh sách tới khi xong.
    assert_eq!(tracked(&gate), 1, "a vẫn đang được chờ");
    let (tx_b, b) = waiting_task();
    gate.track(b);
    tx_a.send(()).unwrap();
    for _ in 0..5 {
        tokio::task::yield_now().await;
    }
    assert!(
        !waiter.is_finished(),
        "b đăng ký trong lúc chờ nên phải được chờ nốt"
    );
    tx_b.send(()).unwrap();
    waiter.await.unwrap();
    assert_eq!(tracked(&gate), 0);
}

#[tokio::test(start_paused = true)]
async fn settle_survives_a_panicked_task_and_a_poisoned_lock() {
    let gate = Arc::new(CancelGate::default());
    gate.track(tokio::spawn(async { panic!("task gửi huỷ panic") }));
    gate.settle().await;
    // Poison khoá bằng một thread panic khi đang giữ nó: track/settle vẫn chạy.
    let g = gate.clone();
    let _ = std::thread::spawn(move || {
        let _held = g.sent.lock().unwrap();
        panic!("poison");
    })
    .join();
    let (tx, t) = waiting_task();
    gate.track(t);
    tx.send(()).unwrap();
    gate.settle().await;
}

// ---- resolve / race (Happy Eyeballs) ----

/// Cổng đóng ở một địa chỉ loopback IPv4.
fn closed_addr() -> SocketAddr {
    SocketAddr::from(([127, 0, 0, 1], closed_port()))
}

/// Listener còn sống (kernel vẫn nhận kết nối vào backlog dù không `accept`).
fn open_addr() -> (TcpListener, SocketAddr) {
    let l = TcpListener::bind("127.0.0.1:0").unwrap();
    let a = l.local_addr().unwrap();
    (l, a)
}

#[tokio::test]
async fn resolve_uses_ip_literals_without_lookup() {
    assert_eq!(
        resolve("127.0.0.1", 5433).await.unwrap(),
        vec![SocketAddr::from(([127, 0, 0, 1], 5433))]
    );
    let v6 = resolve("::1", 7).await.unwrap();
    assert_eq!(
        v6,
        vec![SocketAddr::new(
            IpAddr::V6(std::net::Ipv6Addr::LOCALHOST),
            7
        )]
    );
}

#[tokio::test]
async fn resolve_name_returns_an_address_with_the_port() {
    // Cổng phải có người nghe: tên ra nhiều địa chỉ thì `resolve` nối thử thật.
    let (_l, open) = open_addr();
    let a = resolve("localhost", open.port()).await.unwrap();
    assert!(!a.is_empty());
    assert!(
        a.iter()
            .all(|x| x.port() == open.port() && x.ip().is_loopback())
    );
}

#[tokio::test]
async fn resolve_name_puts_the_winner_first_and_keeps_the_original_order_of_the_rest() {
    // Chỉ 127.0.0.1 có người nghe nên nó là winner dù `localhost` ra `::1` trước.
    let (_l, open) = open_addr();
    let original: Vec<SocketAddr> = tokio::net::lookup_host(("localhost", open.port()))
        .await
        .unwrap()
        .collect();
    assert!(original.contains(&open), "localhost không ra 127.0.0.1");
    let got = resolve("localhost", open.port()).await.unwrap();
    assert_eq!(got[0], open);
    let mut expected = vec![open];
    expected.extend(original.iter().copied().filter(|a| *a != open));
    assert_eq!(got, expected);
    let unique: std::collections::HashSet<_> = got.iter().collect();
    assert_eq!(unique.len(), got.len(), "không được trùng: {got:?}");
}

#[tokio::test]
async fn resolve_unknown_name_is_open_failed() {
    let e = resolve("khong-ton-tai.invalid", 5432).await.unwrap_err();
    assert_eq!(e.code, OPEN_FAILED);
}

#[tokio::test]
async fn race_skips_a_closed_address_and_returns_the_open_one() {
    let (_l, open) = open_addr();
    let got = race(vec![closed_addr(), open]).await.unwrap();
    assert_eq!(got, open);
}

#[tokio::test]
async fn race_with_a_single_open_address_returns_it() {
    let (_l, open) = open_addr();
    assert_eq!(race(vec![open]).await.unwrap(), open);
}

#[tokio::test]
async fn race_fails_when_every_address_is_closed() {
    let r = race(vec![closed_addr(), closed_addr()]).await;
    assert!(r.is_err());
}

#[tokio::test]
async fn race_with_no_address_is_an_error() {
    assert!(race(Vec::new()).await.is_err());
}

#[tokio::test]
async fn race_does_not_wait_for_a_slow_first_address() {
    // 192.0.2.1 (TEST-NET-1) thường bị bỏ gói nên lần nối treo; địa chỉ sau phải thắng sau ~delay.
    // Mạng trả lỗi ngay (unreachable) thì địa chỉ sau thắng còn sớm hơn: ngưỡng trên vẫn đúng.
    let slow = SocketAddr::from(([192, 0, 2, 1], 5432));
    let (_l, open) = open_addr();
    let t0 = std::time::Instant::now();
    let got = race(vec![slow, open]).await.unwrap();
    let took = t0.elapsed();
    assert_eq!(got, open);
    assert!(took < Duration::from_secs(2), "{took:?}");
}

// ---- CancelGate: settle bị bỏ giữa chừng (B2) ----

/// Task ngủ `secs` giây (giờ tạm dừng nên không ngủ thật).
fn sleeping_task(secs: u64) -> JoinHandle<()> {
    tokio::spawn(tokio::time::sleep(Duration::from_secs(secs)))
}

#[tokio::test(start_paused = true)]
async fn a_dropped_settle_does_not_lose_the_tracked_task() {
    let gate = Arc::new(CancelGate::default());
    gate.track(sleeping_task(10));
    // Lần 1: bị drop sau 1 giây vì `timeout` hết hạn.
    assert!(
        tokio::time::timeout(Duration::from_secs(1), gate.settle())
            .await
            .is_err()
    );
    assert_eq!(tracked(&gate), 1, "task vẫn phải còn trong gate");
    // Lần 2: vẫn phải chờ task đó (tới giây 6 chưa xong) ...
    assert!(
        tokio::time::timeout(Duration::from_secs(5), gate.settle())
            .await
            .is_err()
    );
    assert_eq!(tracked(&gate), 1);
    // ... và xong khi task xong (giây 10 < 6 + 5).
    assert!(
        tokio::time::timeout(Duration::from_secs(5), gate.settle())
            .await
            .is_ok()
    );
    assert_eq!(tracked(&gate), 0);
}

#[tokio::test(start_paused = true)]
async fn settle_waits_for_a_task_that_a_dropped_settle_was_polling() {
    let gate = Arc::new(CancelGate::default());
    let (tx, t) = waiting_task();
    gate.track(t);
    // Poll `settle` vài lần rồi huỷ nó.
    let first = tokio::spawn({
        let gate = gate.clone();
        async move { gate.settle().await }
    });
    for _ in 0..3 {
        tokio::task::yield_now().await;
    }
    first.abort();
    let _ = first.await;
    let second = tokio::spawn({
        let gate = gate.clone();
        async move { gate.settle().await }
    });
    for _ in 0..3 {
        tokio::task::yield_now().await;
    }
    assert!(!second.is_finished(), "task chưa xong nên settle phải chờ");
    tx.send(()).unwrap();
    second.await.unwrap();
}

/// Mô phỏng đoạn `select!` của actor: gate đang chờ mà request bị huỷ thì thôi chờ ngay.
#[tokio::test(start_paused = true)]
async fn a_cancelled_request_stops_waiting_for_the_gate() {
    let gate = Arc::new(CancelGate::default());
    let (_tx, t) = waiting_task();
    gate.track(t);
    let cancel = crate::context::CancelSignal::new();
    cancel.cancel();
    let t0 = tokio::time::Instant::now();
    tokio::select! {
        biased;
        () = cancel.cancelled() => {}
        () = gate.settle() => panic!("settle không được xong khi task còn chạy"),
    }
    assert_eq!(t0.elapsed(), Duration::ZERO);
    assert_eq!(tracked(&gate), 1, "huỷ không làm mất task đang theo dõi");
}

/// Request chưa bị huỷ thì vẫn chờ gate (nhánh `settle` thắng khi task xong).
#[tokio::test(start_paused = true)]
async fn an_uncancelled_request_waits_for_the_gate() {
    let gate = Arc::new(CancelGate::default());
    gate.track(sleeping_task(3));
    let cancel = crate::context::CancelSignal::new();
    let t0 = tokio::time::Instant::now();
    tokio::select! {
        biased;
        () = cancel.cancelled() => panic!("chưa huỷ"),
        () = gate.settle() => {}
    }
    assert!(t0.elapsed() >= Duration::from_secs(3));
}

// ---- connect_any (B1) ----

/// Giá trị `KEY=value` trong `test-env/db/db.env`.
fn env_value(key: &str) -> Option<String> {
    let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../test-env/db/db.env");
    let text = std::fs::read_to_string(path).ok()?;
    text.lines()
        .find_map(|l| l.strip_prefix(&format!("{key}=")))
        .map(|v| v.trim().to_owned())
        .filter(|v| !v.is_empty())
}

/// `S3B_REQUIRE_DB=1` biến skip thành fail, ngược lại in `SKIP`.
fn skip(msg: &str) {
    assert!(
        !std::env::var("S3B_REQUIRE_DB").is_ok_and(|v| v == "1"),
        "{msg}"
    );
    eprintln!("{msg}");
}

/// Config tới PG test-env (host/port/mật khẩu thật); thiếu server thì `skip` và trả `None`.
fn real_config(test: &str) -> Option<Config> {
    let port = std::env::var("S3B_PG_PORT")
        .ok()
        .or_else(|| env_value("POSTGRES_PORT"))
        .and_then(|p| p.parse::<u16>().ok())
        .unwrap_or(10032);
    let password = std::env::var("S3B_PG_PASSWORD")
        .ok()
        .filter(|v| !v.is_empty())
        .or_else(|| env_value("DB_PASSWORD"));
    let reachable = std::net::TcpStream::connect_timeout(
        &SocketAddr::from(([127, 0, 0, 1], port)),
        Duration::from_millis(800),
    )
    .is_ok();
    let (Some(password), true) = (password, reachable) else {
        skip(&format!("SKIP {test}: chưa có server/mật khẩu PG test-env"));
        return None;
    };
    let mut c = Config::new();
    c.host("127.0.0.1")
        .port(port)
        .user("postgres")
        .password(password)
        .dbname("s3b")
        .connect_timeout(Duration::from_secs(5));
    Some(c)
}

/// Cổng của config.
fn port_of(c: &Config) -> u16 {
    c.get_ports()[0]
}

// Phân công địa chỉ loopback cho các test `connect_any` (chạy song song cùng tiến trình):
// - 127.0.0.1: server PG thật.
// - 127.0.0.2:<cổng PG>: `rogue_server` của test pg-layer-failure, bind tới hết tiến trình.
// - 127.0.0.4:<cổng PG>: luôn "chết" (không ai bind), cho test dead-first / first-ok.
// - 127.0.0.2:<cổng tạm> và 127.0.0.3:<cổng tạm>: test all-fail (cổng tạm khác cổng PG).
// - 127.0.0.3:<cổng PG>: listener của test auth-stop (phải không nhận kết nối nào).
// - 127.0.0.5:<cổng PG>: `rogue_server` của test auth-wins-over-earlier-failure.
// - 127.0.0.6:<cổng tạm>: server giả của test `try_connect` allow giữ lỗi xác thực.

/// Server giả trên listener đã bind: nhận TCP rồi gửi `reply` (nếu có) và đóng ngay.
/// `hostaddr` chỉ đổi IP, cổng vẫn là cổng của `Config`, nên server giả phải trùng cổng đó.
fn rogue_server(l: TcpListener, replies: &'static [Option<&'static [u8]>]) -> TcpListener {
    let l2 = l.try_clone().unwrap();
    std::thread::spawn(move || {
        // Mỗi kết nối nhận phản hồi kế tiếp trong `replies` (quay vòng).
        for (stream, reply) in l2.incoming().zip(replies.iter().cycle()) {
            let Ok(mut stream) = stream else { return };
            if let Some(r) = reply {
                let _ = std::io::Write::write_all(&mut stream, r);
            }
        }
    });
    l
}

#[tokio::test]
async fn connect_any_with_no_address_is_open_failed() {
    let e = connect_any(&config(1), &[], TlsMode::Disable, None)
        .await
        .err()
        .unwrap();
    assert_eq!(e.code, OPEN_FAILED);
    assert_eq!(e.message, "cannot resolve host");
}

#[tokio::test]
async fn connect_any_skips_a_dead_address_and_uses_the_real_server() {
    let Some(cfg) = real_config("connect_any_dead_first") else {
        return;
    };
    // 127.0.0.4 không có ai nghe ở cổng PG (Docker chỉ bind 127.0.0.1) nên bị từ chối ngay.
    let dead = SocketAddr::from(([127, 0, 0, 4], port_of(&cfg)));
    let real = SocketAddr::from(([127, 0, 0, 1], port_of(&cfg)));
    let (client, task, used_tls, addr) = connect_any(&cfg, &[dead, real], TlsMode::Disable, None)
        .await
        .unwrap();
    assert_eq!(addr, real);
    assert!(used_tls.is_none());
    assert!(!client.simple_query("select 1").await.unwrap().is_empty());
    drop(client);
    let _ = task.await;
}

#[tokio::test]
async fn connect_any_stops_at_the_first_address_that_works() {
    let Some(cfg) = real_config("connect_any_first_ok") else {
        return;
    };
    let real = SocketAddr::from(([127, 0, 0, 1], port_of(&cfg)));
    let dead = SocketAddr::from(([127, 0, 0, 4], port_of(&cfg)));
    let (_c, _t, _, addr) = connect_any(&cfg, &[real, dead], TlsMode::Disable, None)
        .await
        .unwrap();
    assert_eq!(addr, real);
}

#[tokio::test]
async fn connect_any_moves_on_after_a_pg_layer_failure() {
    let Some(cfg) = real_config("connect_any_pg_layer_failure") else {
        return;
    };
    let port = port_of(&cfg);
    let rogue = SocketAddr::from(([127, 0, 0, 2], port));
    let real = SocketAddr::from(([127, 0, 0, 1], port));
    // Một server giả: kết nối đầu đóng ngay, kết nối sau gửi rác thay vì phản hồi PG.
    let Ok(l) = TcpListener::bind(rogue) else {
        skip(&format!("SKIP connect_any: không bind được {rogue}"));
        return;
    };
    let _l = rogue_server(l, &[None, Some(b"garbage!")]);
    for what in ["đóng ngay", "gửi rác"] {
        let (client, task, _, addr) = connect_any(&cfg, &[rogue, real], TlsMode::Disable, None)
            .await
            .unwrap_or_else(|e| panic!("{what}: {e:?}"));
        assert_eq!(addr, real, "{what}");
        assert!(!client.simple_query("select 1").await.unwrap().is_empty());
        drop(client);
        let _ = task.await;
    }
}

#[tokio::test]
async fn connect_any_returns_the_first_address_error_when_every_address_fails() {
    // Địa chỉ đầu nhận TCP rồi đóng (lỗi tầng PG), địa chỉ cuối bị từ chối (lỗi TCP).
    let Ok(l) = TcpListener::bind("127.0.0.2:0") else {
        skip("SKIP connect_any_all_fail: không bind được 127.0.0.2");
        return;
    };
    let port = l.local_addr().unwrap().port();
    let _l = rogue_server(l, &[None]);
    let first = SocketAddr::from(([127, 0, 0, 2], port));
    let last = SocketAddr::from(([127, 0, 0, 3], port));
    let cfg = config(port);
    let both = connect_any(&cfg, &[first, last], TlsMode::Disable, None)
        .await
        .err()
        .unwrap();
    let only_last = connect_any(&cfg, &[last], TlsMode::Disable, None)
        .await
        .err()
        .unwrap();
    let only_first = connect_any(&cfg, &[first], TlsMode::Disable, None)
        .await
        .err()
        .unwrap();
    assert_eq!(both.code, OPEN_FAILED);
    // Server giả đóng kết nối ngay sau khi nhận TCP: tuỳ thời điểm client đã ghi startup packet
    // hay chưa mà lỗi là EOF sạch ("connection closed") hoặc reset/aborted ("error communicating
    // with the server: ... 10054/10053"). Hai lần nối riêng có thể rơi vào hai nhánh khác nhau
    // (đã gặp ~1/40 lần), nên chỉ yêu cầu cả hai thuộc nhóm lỗi tầng PG của server giả.
    let kind = |m: &str| m.split(':').next().unwrap_or_default().to_owned();
    let pg_layer = ["connection closed", "error communicating with the server"];
    assert!(
        pg_layer.contains(&kind(&both.message).as_str()),
        "phải là lỗi của địa chỉ đầu: {}",
        both.message
    );
    assert!(pg_layer.contains(&kind(&only_first.message).as_str()));
    assert_ne!(kind(&both.message), kind(&only_last.message));
    assert_ne!(both.message, only_last.message);
    assert!(!both.message.contains("super-secret-pw"));
}

// ---- connect_any dừng ở lỗi xác thực (P1) ----
// Dùng thêm 127.0.0.3:<cổng PG> (hostaddr chỉ đổi IP, cổng lấy từ Config nên phải trùng cổng PG);
// các test khác chỉ dùng 127.0.0.3 ở cổng tạm nên không đụng nhau.

#[tokio::test]
async fn connect_any_stops_at_an_authentication_error_and_skips_later_addresses() {
    let Some(mut cfg) = real_config("connect_any_auth_stop") else {
        return;
    };
    cfg.password("wrong-password-for-test");
    let port = port_of(&cfg);
    let real = SocketAddr::from(([127, 0, 0, 1], port));
    let later = SocketAddr::from(([127, 0, 0, 3], port));
    let Ok(l) = TcpListener::bind(later) else {
        skip(&format!(
            "SKIP connect_any_auth_stop: không bind được {later}"
        ));
        return;
    };
    // Kết nối tới listener đang nghe vẫn hoàn tất handshake TCP dù chưa `accept`, nên nếu
    // `connect_any` có thử `later` thì `accept` không chặn sẽ thấy nó (không phụ thuộc thời gian).
    l.set_nonblocking(true).unwrap();
    let e = connect_any(&cfg, &[real, later], TlsMode::Disable, None)
        .await
        .err()
        .unwrap();
    assert_eq!(e.code, OPEN_FAILED);
    assert!(
        e.message.contains("28P01") || e.message.to_lowercase().contains("password"),
        "phải là lỗi xác thực: {}",
        e.message
    );
    assert!(
        matches!(l.accept(), Err(ref x) if x.kind() == std::io::ErrorKind::WouldBlock),
        "địa chỉ sau không được thử"
    );
}

#[tokio::test]
async fn connect_any_auth_error_message_matches_a_single_address_attempt() {
    let Some(mut cfg) = real_config("connect_any_auth_same_message") else {
        return;
    };
    cfg.password("wrong-password-for-test");
    let port = port_of(&cfg);
    let real = SocketAddr::from(([127, 0, 0, 1], port));
    let dead = SocketAddr::from(([127, 0, 0, 4], port));
    let alone = connect_any(&cfg, &[real], TlsMode::Disable, None)
        .await
        .err()
        .unwrap();
    let with_more = connect_any(&cfg, &[real, dead], TlsMode::Disable, None)
        .await
        .err()
        .unwrap();
    assert_eq!(alone.message, with_more.message);
}

#[tokio::test]
async fn connect_any_auth_error_wins_over_an_earlier_pg_layer_failure() {
    let Some(mut cfg) = real_config("connect_any_auth_wins") else {
        return;
    };
    cfg.password("wrong-password-for-test");
    let port = port_of(&cfg);
    let rogue = SocketAddr::from(([127, 0, 0, 5], port));
    let real = SocketAddr::from(([127, 0, 0, 1], port));
    let Ok(l) = TcpListener::bind(rogue) else {
        skip(&format!(
            "SKIP connect_any_auth_wins: không bind được {rogue}"
        ));
        return;
    };
    let _l = rogue_server(l, &[None]);
    let e = connect_any(&cfg, &[rogue, real], TlsMode::Disable, None)
        .await
        .err()
        .unwrap();
    assert!(
        e.message.contains("28P01") || e.message.to_lowercase().contains("password"),
        "phải là lỗi xác thực của địa chỉ sau: {}",
        e.message
    );
    assert!(!e.message.contains("wrong-password-for-test"));
}

/// ErrorResponse `FATAL 28P01`: `E` + độ dài (gồm 4 byte độ dài) + các field + ` ` kết thúc.
fn error_28p01() -> Vec<u8> {
    let mut body = Vec::new();
    for f in ["SFATAL", "C28P01", "Mpassword authentication failed"] {
        body.extend_from_slice(f.as_bytes());
        body.push(0);
    }
    body.push(0);
    let mut out = vec![b'E'];
    out.extend_from_slice(&((body.len() + 4) as i32).to_be_bytes());
    out.extend(body);
    out
}

#[tokio::test]
async fn try_connect_allow_keeps_the_auth_error_when_the_tls_retry_is_refused() {
    let Ok(l) = TcpListener::bind("127.0.0.6:0") else {
        skip("SKIP try_connect_allow_auth: không bind được 127.0.0.6");
        return;
    };
    let port = l.local_addr().unwrap().port();
    // Đọc trọn gói đầu của client rồi mới trả lời, để đóng socket không gây RST làm mất phản hồi.
    // Gói SSLRequest (8 byte) -> `N`; gói StartupMessage -> ErrorResponse 28P01.
    std::thread::spawn(move || {
        for stream in l.incoming() {
            let Ok(mut stream) = stream else { return };
            let mut len = [0u8; 4];
            if stream.read_exact(&mut len).is_err() {
                continue;
            }
            let mut rest = vec![0u8; (i32::from_be_bytes(len) as usize).saturating_sub(4)];
            if stream.read_exact(&mut rest).is_err() {
                continue;
            }
            let reply = if rest == [0x04, 0xd2, 0x16, 0x2f] {
                b"N".to_vec()
            } else {
                error_28p01()
            };
            let _ = std::io::Write::write_all(&mut stream, &reply);
        }
    });
    let mut cfg = config(port);
    cfg.hostaddr("127.0.0.6".parse().unwrap());
    let tls = tls_for(TlsMode::Allow);
    assert!(tls.is_some());
    let Err((e, auth)) = try_connect(&cfg, TlsMode::Allow, tls.as_ref()).await else {
        panic!("server giả không bao giờ nối được");
    };
    assert!(auth, "lỗi trả về phải mang cờ xác thực: {}", e.message);
    // `error_text` in message của server, không in mã SQLSTATE.
    assert!(
        e.message.contains("password authentication failed"),
        "{}",
        e.message
    );
}

// ---- CancelTarget::send (F-PGCANCEL) ----

/// Proxy trên đường (cổng publish của Docker) đáp FIN bằng EOF ngay, nên `send` không được gửi
/// FIN và chỉ được xong khi chính server đóng connection huỷ.
#[tokio::test]
async fn cancel_send_sends_no_fin_and_returns_only_after_the_server_closes() {
    use tokio::io::{AsyncReadExt, AsyncWriteExt};

    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let server = tokio::spawn(async move {
        let (mut session, _) = listener.accept().await.unwrap();
        let len = session.read_u32().await.unwrap();
        let mut startup = vec![0; len as usize - 4];
        session.read_exact(&mut startup).await.unwrap();
        // AuthenticationOk, BackendKeyData(1, 2), ReadyForQuery.
        session
            .write_all(b"R\0\0\0\x08\0\0\0\0K\0\0\0\x0c\0\0\0\x01\0\0\0\x02Z\0\0\0\x05I")
            .await
            .unwrap();
        (session, listener)
    });
    let (client, _connection) = config(addr.port()).connect(NoTls).await.unwrap();
    let (_session, listener) = server.await.unwrap();
    let target = CancelTarget {
        token: client.cancel_token(),
        host: "127.0.0.1".to_owned(),
        addr,
        tls: None,
    };

    let send = tokio::spawn(async move { target.send().await });
    let (mut cancel, _) = listener.accept().await.unwrap();
    let mut request = [0u8; 16];
    cancel.read_exact(&mut request).await.unwrap();
    // Độ dài 16, mã CancelRequest 80877102.
    assert_eq!(request[..8], [0, 0, 0, 16, 0x04, 0xd2, 0x16, 0x2e]);
    // Chờ thật (I/O thật): có FIN thì `read` trả 0 byte ngay, không FIN thì hết giờ.
    let more = tokio::time::timeout(Duration::from_millis(500), cancel.read(&mut [0u8; 1])).await;
    assert!(more.is_err(), "không được gửi gì thêm, kể cả FIN: {more:?}");
    assert!(
        !send.is_finished(),
        "server chưa đóng thì send chưa được xong"
    );
    drop(cancel);
    tokio::time::timeout(Duration::from_secs(3), send)
        .await
        .expect("server đã đóng thì send phải xong")
        .unwrap();
}
