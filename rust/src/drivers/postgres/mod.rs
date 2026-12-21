//! Driver PostgreSQL: mỗi connection là một actor tokio sở hữu `tokio_postgres::Client`.
//!
//! Vị trí trong luồng: `dispatch::open` gọi `open` ở file này; `dispatch::ask` gửi `Cmd` qua kênh
//! tới `drivers::actor::run` của connection, vòng đó gọi `impl Driver` ở `actor` rồi trả kết quả
//! ngược qua kênh (xem `drivers::actor` về mô hình actor). Dòng kết quả đọc nhị phân qua `value`/`array`, chỉ các
//! kiểu ngoài danh sách cho phép mới đọc bằng simple query (text).
//!
//! `open` nối TCP (và TLS theo `tls.mode`), spawn "connection task" của `tokio-postgres` (task
//! đó mới là thứ đọc/ghi socket; `Client` chỉ gửi yêu cầu cho nó qua kênh) rồi đăng ký
//! connection vào registry cùng một `PgInterrupt` để `s3b_cancel` huỷ được câu đang chạy.
//! Trước khi nối, `resolve` đổi tên host thành danh sách địa chỉ kiểu Happy Eyeballs (dò TCP so
//! le, địa chỉ nhận trước đứng đầu); `connect_any` thử từng địa chỉ, lỗi ở tầng nào cũng sang
//! địa chỉ kế, trừ khi server đã nhận kết nối mà từ chối xác thực (SQLSTATE nhóm `28`) thì dừng
//! và trả lỗi xác thực đó như libpq; hết địa chỉ mà không có lỗi xác thực thì trả lỗi của địa chỉ
//! đầu.
//! `CancelGate` giữ các yêu cầu huỷ đang bay để lệnh kế tiếp chờ chúng xong.
//!
//! Khái niệm Rust xuất hiện ở đây:
//! - `Arc<T>`: con trỏ đếm tham chiếu, nhiều chỗ cùng giữ một giá trị bất biến (như con trỏ
//!   dùng chung của Go nhưng có đếm tham chiếu thay vì GC). Ở đây dùng cho cấu hình TLS.
//! - `tokio::spawn`: chạy một future như một task độc lập (giống `go func()`); `JoinHandle`
//!   là cách chờ hoặc dừng task đó.
//! - `tokio::time::timeout`: bọc một future, quá hạn thì bỏ nó và trả `Err(Elapsed)`.
//! - IO kiểu poll (`DrainOnShutdown`): runtime gọi `poll_*` lặp lại, mỗi lần trả `Poll::Pending`
//!   ("chưa xong, đã đăng ký waker, gọi lại sau") hoặc `Poll::Ready(v)`; không có goroutine bị
//!   chặn như Go, runtime tự đánh thức. `Pin<&mut Self>` cam kết giá trị không bị di chuyển khi
//!   đang poll, `Context` mang waker, `ready!` như `?` cho `Poll` (Pending thì return luôn).
//! - `Mutex` poison: thread panic khi đang giữ khoá làm khoá "nhiễm độc", `lock()` trả `Err`;
//!   `PoisonError::into_inner` lấy lại dữ liệu để chạy tiếp (dữ liệu ở đây luôn hợp lệ).
//! - `JoinSet`: tập task con; drop nó là huỷ hết task còn lại (giống errgroup + huỷ ctx).
//! - `Shared`: bọc future thành bản clone được, nhiều chỗ cùng `.await` và nhận cùng kết quả;
//!   dùng để `settle` bị bỏ giữa chừng cũng không làm mất task đang theo dõi.

/// impl Driver (chạy câu SQL, cursor) của postgres.
pub(super) mod actor;
/// Đổi mảng nhị phân sang chuỗi `{...}`.
mod array;
/// Đọc catalog: danh sách database, cây đối tượng, cấu trúc table, DDL.
mod schema;
/// Đổi giá trị ô nhị phân sang chuỗi, danh sách kiểu đọc nhị phân.
mod value;

use crate::context::Interrupt;
use crate::drivers::actor::spawn_actor;
use crate::protocol::{
    DbError, DbResult, INVALID_REQUEST, OPEN_FAILED, OpenParams, OpenResult, TlsMode,
};
use futures_util::FutureExt;
use futures_util::future::{BoxFuture, Shared};
use rustls::ClientConfig;
use std::error::Error as _;
use std::io;
use std::net::{IpAddr, SocketAddr};
use std::pin::Pin;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, PoisonError};
use std::task::{Context, Poll};
use std::time::Duration;
use tokio::io::{AsyncRead, AsyncWrite, ReadBuf};
use tokio::net::TcpStream;
use tokio::runtime::Handle;
use tokio::task::{JoinHandle, JoinSet};
use tokio_postgres::config::SslMode;
use tokio_postgres::tls::MakeTlsConnect;
use tokio_postgres::{CancelToken, Client, Config, NoTls};
use tokio_postgres_rustls::MakeRustlsConnect;

/// Tên driver trong `open.driver`.
pub const DRIVER: &str = "postgres";

/// Tổng thời gian cho cả quá trình nối (gồm lần thử lại khi `allow`/`prefer`).
const CONNECT_TIMEOUT: Duration = Duration::from_secs(10);
/// Chờ tối đa bao lâu để gửi xong yêu cầu huỷ (một connection mới tới server).
const CANCEL_TIMEOUT: Duration = Duration::from_secs(5);
/// Cổng mặc định của PostgreSQL.
const DEFAULT_PORT: u16 = 5432;
/// Chờ bao lâu thì thử địa chỉ kế tiếp khi địa chỉ trước chưa nối xong (RFC 8305).
const HAPPY_EYEBALLS_DELAY: Duration = Duration::from_millis(100);

/// Mở connection: nối, spawn connection task, đăng ký registry rồi chạy actor.
pub async fn open(p: OpenParams) -> DbResult<OpenResult> {
    let Some(host) = p.host.as_deref().filter(|h| !h.is_empty()) else {
        return Err(DbError::new(INVALID_REQUEST, "missing host"));
    };
    let Some(user) = p.username.as_deref().filter(|u| !u.is_empty()) else {
        return Err(DbError::new(INVALID_REQUEST, "missing username"));
    };
    let tls = crate::drivers::tls::client_config(&p.tls)?;

    let port = p.port.unwrap_or(DEFAULT_PORT);
    let mut config = Config::new();
    config
        .host(host)
        .port(port)
        .user(user)
        .application_name("S3Browser")
        .connect_timeout(CONNECT_TIMEOUT);
    if let Some(password) = &p.password {
        config.password(password);
    }
    // Vắng hoặc rỗng thì PostgreSQL dùng tên đăng nhập làm tên database.
    if let Some(db) = p.database.as_deref().filter(|d| !d.is_empty()) {
        config.dbname(db);
    }

    // Resolve + nối chung một hạn chót. `connect_any` ghim từng địa chỉ bằng `hostaddr` (nối thẳng
    // vào IP đó), còn `host` vẫn dùng cho SNI và kiểm tra chứng chỉ (`verify-full`).
    let (client, conn_task, used_tls, addr) = tokio::time::timeout(CONNECT_TIMEOUT, async {
        let addrs = resolve(host, port).await?;
        connect_any(&config, &addrs, p.tls.mode, tls.as_ref()).await
    })
    .await
    .map_err(|_| DbError::new(OPEN_FAILED, "connection timed out"))??;

    let gate = Arc::new(CancelGate::default());
    let target = CancelTarget {
        token: client.cancel_token(),
        host: host.to_owned(),
        addr,
        tls: used_tls,
    };
    let interrupt = PgInterrupt {
        gate: gate.clone(),
        target: target.clone(),
        // `interrupt` được gọi từ thread của Go (không thuộc runtime), nên giữ `Handle` để spawn.
        handle: Handle::current(),
    };
    let state = actor::PgActor {
        session: actor::Session::new(client, target, gate),
        conn_task,
    };
    Ok(OpenResult {
        conn_id: spawn_actor(DRIVER, state, Arc::new(interrupt)),
    })
}

/// Danh sách địa chỉ socket để nối tới `host:port`, theo thứ tự nên thử.
///
/// Vì sao không để tokio-postgres tự resolve: `localhost` thường ra `[::1]` trước `127.0.0.1`;
/// server chỉ nghe IPv4 thì trên Windows lần nối `::1` bị từ chối nhưng phải mất ~2 s mới báo
/// lỗi, rồi mới thử tới `127.0.0.1`. Ở đây dò các địa chỉ so le (Happy Eyeballs): địa chỉ sau
/// bắt đầu sau `HAPPY_EYEBALLS_DELAY` nếu địa chỉ trước chưa xong; địa chỉ nối được đầu tiên
/// (winner) đứng đầu danh sách, các địa chỉ còn lại theo thứ tự gốc làm dự phòng cho `connect_any`
/// (winner nhận TCP chưa chắc qua được TLS). IP literal thì dùng luôn.
async fn resolve(host: &str, port: u16) -> DbResult<Vec<SocketAddr>> {
    if let Ok(ip) = host.parse::<IpAddr>() {
        return Ok(vec![SocketAddr::new(ip, port)]);
    }
    let addrs: Vec<SocketAddr> = tokio::net::lookup_host((host, port))
        .await
        .map_err(|e| DbError::new(OPEN_FAILED, format!("cannot resolve host: {e}")))?
        .collect();
    match addrs.as_slice() {
        [] => Err(DbError::new(OPEN_FAILED, "cannot resolve host")),
        // Một địa chỉ thì khỏi dò, để lần nối thật báo lỗi.
        [_] => Ok(addrs),
        _ => {
            let winner = race(addrs.clone()).await.map_err(|e| {
                DbError::new(OPEN_FAILED, format!("error connecting to server: {e}"))
            })?;
            let mut ordered = vec![winner];
            ordered.extend(addrs.into_iter().filter(|a| *a != winner));
            Ok(ordered)
        }
    }
}

/// Dò TCP các địa chỉ so le và trả địa chỉ thành công đầu tiên (socket dò được đóng ngay; các
/// lần thử còn lại bị huỷ khi `JoinSet` rơi). Tất cả lỗi thì trả lỗi của lần thử cuối.
///
/// Vì sao dò bằng socket riêng rồi nối lại bằng `hostaddr` thay vì dùng luôn socket thắng qua
/// `Config::connect_raw`: `connect_raw` bỏ mất keepalive và `connect_timeout` của `Config`, và
/// còn phải nối lại khi `prefer`/`allow` chuyển giữa TLS và không TLS. Đổi lại tốn thêm một
/// lần bắt tay TCP (rẻ trên localhost/LAN).
async fn race(addrs: Vec<SocketAddr>) -> io::Result<SocketAddr> {
    let mut next = addrs.into_iter();
    let mut tasks: JoinSet<io::Result<SocketAddr>> = JoinSet::new();
    let mut last = io::Error::other("no address");
    loop {
        if let Some(addr) = next.next() {
            tasks.spawn(async move { TcpStream::connect(addr).await.map(|_| addr) });
        } else if tasks.is_empty() {
            return Err(last);
        }
        // Chờ kết quả; hết `HAPPY_EYEBALLS_DELAY` mà chưa có thì vòng lặp thử địa chỉ kế.
        // Lần thử lỗi sớm cũng sang địa chỉ kế ngay, không chờ hết nhịp.
        if let Ok(Some(done)) = tokio::time::timeout(HAPPY_EYEBALLS_DELAY, tasks.join_next()).await
        {
            match done {
                Ok(Ok(addr)) => return Ok(addr),
                Ok(Err(e)) => last = e,
                Err(e) => last = io::Error::other(e),
            }
        }
    }
}

/// Thử lần lượt từng địa chỉ (như `connect_host` của tokio-postgres): lỗi ở tầng nào (TCP, TLS,
/// giao thức...) cũng sang địa chỉ kế, hết thì trả lỗi của địa chỉ đầu.
///
/// Ngoại lệ: server đã nhận kết nối mà từ chối xác thực (SQLSTATE nhóm `28`: sai mật khẩu, role
/// không tồn tại, `pg_hba` từ chối = `28000`) thì dừng và trả luôn lỗi đó, giống libpq. Thử
/// tiếp chỉ tốn thêm thời gian chờ địa chỉ dự phòng chết (`::1` trên Windows ~2 s mới báo
/// refused) mà không đổi được kết quả.
///
/// Mỗi vòng clone `Config` mới vì `Config::hostaddr` nối thêm địa chỉ chứ không thay thế. Trả
/// thêm địa chỉ đã nối được cho `CancelTarget`.
pub(super) async fn connect_any(
    config: &Config,
    addrs: &[SocketAddr],
    mode: TlsMode,
    tls: Option<&Arc<ClientConfig>>,
) -> DbResult<(
    Client,
    JoinHandle<()>,
    Option<Arc<ClientConfig>>,
    SocketAddr,
)> {
    // Giữ lỗi của địa chỉ ĐẦU: đó là winner của `race`, đã nhận TCP nên lỗi của nó (database không
    // tồn tại, TLS...) là lỗi thật của server. Địa chỉ dự phòng thường chỉ lỗi TCP (vd. `::1`
    // refused) và sẽ che mất lỗi thật nếu ghi đè.
    let mut first: Option<DbError> = None;
    for &addr in addrs {
        let mut config = config.clone();
        config.hostaddr(addr.ip());
        match try_connect(&config, mode, tls).await {
            Ok((client, task, used_tls)) => return Ok((client, task, used_tls, addr)),
            // Lỗi xác thực là kết luận chắc chắn (đã tới đúng server thật) nên ưu tiên hơn lỗi của
            // địa chỉ trước (thường chỉ là lỗi TCP/TLS).
            Err((e, true)) => return Err(e),
            Err((e, false)) => {
                first.get_or_insert(e);
            }
        }
    }
    Err(first.unwrap_or_else(|| DbError::new(OPEN_FAILED, "cannot resolve host")))
}

/// Thử nối theo thứ tự của libpq: `disable` chỉ thường, `allow` thường rồi TLS, `prefer` TLS
/// rồi thường, các mode còn lại chỉ TLS. Trả lỗi xác thực (SQLSTATE `28`) nếu có lần thử gặp,
/// ngược lại trả lỗi của lần thử cuối; cờ `bool` cho biết lỗi trả về là lỗi xác thực.
/// Kết quả: client, task của connection, và cấu hình TLS nếu lần nối thành công dùng TLS.
///
/// Vòng TLS ↔ không TLS của `prefer`/`allow` giữ nguyên: mỗi lần thử là một kết nối riêng và có
/// thể gặp rule `pg_hba` khác, nên lỗi xác thực ở lần đầu vẫn để lần sau thử tiếp.
async fn try_connect(
    config: &Config,
    mode: TlsMode,
    tls: Option<&Arc<ClientConfig>>,
) -> Result<(Client, JoinHandle<()>, Option<Arc<ClientConfig>>), (DbError, bool)> {
    let order: &[bool] = match (mode, tls) {
        (TlsMode::Allow, Some(_)) => &[false, true],
        (TlsMode::Prefer, Some(_)) => &[true, false],
        (_, Some(_)) => &[true],
        (_, None) => &[false],
    };
    let mut last = (DbError::new(OPEN_FAILED, "connection failed"), false);
    for &use_tls in order {
        let attempt = match (use_tls, tls) {
            (true, Some(cfg)) => connect_tls(config, cfg).await,
            _ => connect_plain(config).await,
        };
        match attempt {
            Ok((client, task)) => return Ok((client, task, tls.filter(|_| use_tls).cloned())),
            Err(e) => {
                // SQLSTATE `28xxx` = invalid_authorization_specification: `28P01` sai mật khẩu,
                // `28000` gồm cả `pg_hba` từ chối.
                let auth = e.code().is_some_and(|c| c.code().starts_with("28"));
                // Đã gặp lỗi xác thực thì lần thử sau không được ghi đè bằng lỗi thường (vd. ở
                // `allow`, lần thử TLS trả "server does not support TLS").
                if auth || !last.1 {
                    last = (DbError::new(OPEN_FAILED, error_text(&e)), auth);
                }
            }
        }
    }
    Err(last)
}

/// Nối không mã hoá. Task của connection chạy tới khi socket đóng; lỗi của nó sẽ hiện ra ở lần
/// gọi kế tiếp trên `Client`, nên bỏ qua kết quả ở đây.
async fn connect_plain(config: &Config) -> Result<(Client, JoinHandle<()>), tokio_postgres::Error> {
    let mut config = config.clone();
    config.ssl_mode(SslMode::Disable);
    let (client, connection) = config.connect(NoTls).await?;
    Ok((
        client,
        tokio::spawn(async move {
            let _ = connection.await;
        }),
    ))
}

/// Nối qua TLS (rustls). `MakeRustlsConnect` nhận `ClientConfig` theo giá trị nên copy từ `Arc`
/// (copy rẻ: bên trong toàn là `Arc`).
async fn connect_tls(
    config: &Config,
    tls: &Arc<ClientConfig>,
) -> Result<(Client, JoinHandle<()>), tokio_postgres::Error> {
    let mut config = config.clone();
    config.ssl_mode(SslMode::Require);
    let (client, connection) = config
        .connect(MakeRustlsConnect::new(ClientConfig::clone(tls)))
        .await?;
    Ok((
        client,
        tokio::spawn(async move {
            let _ = connection.await;
        }),
    ))
}

/// Nơi gửi `CancelRequest`: token của connection, địa chỉ server và kiểu TLS của connection
/// gốc (yêu cầu huỷ phải dùng cùng kiểu).
#[derive(Clone)]
pub(super) struct CancelTarget {
    token: CancelToken,
    /// Chỉ dùng cho SNI/kiểm tra chứng chỉ TLS.
    host: String,
    /// Địa chỉ đã nối thành công lúc `open`. Giữ lại vì `send` tự mở socket để bọc
    /// `DrainOnShutdown` (`cancel_query` cũ cũng dùng IP đã nối chứ không resolve lại).
    addr: SocketAddr,
    tls: Option<Arc<ClientConfig>>,
}

impl CancelTarget {
    /// Gửi yêu cầu huỷ câu đang chạy tới server (qua một connection riêng, theo giao thức của
    /// PostgreSQL) và chờ tới khi server đóng connection đó. Lỗi nối hoặc quá `CANCEL_TIMEOUT`
    /// bị bỏ im lặng (huỷ là best effort): người gọi tự phát hiện huỷ không tới và gửi lại
    /// (`Session::ensure_idle`).
    ///
    /// Tự mở socket (thay vì `CancelToken::cancel_query`) để chờ được EOF: `cancel_query` trả về
    /// ngay khi ghi xong, lúc server chưa chắc đã đọc yêu cầu, trong khi server chỉ đóng
    /// connection sau khi đã gửi tín hiệu huỷ cho backend (xem `DrainOnShutdown`).
    pub(super) async fn send(&self) {
        let request = async {
            let Ok(socket) = TcpStream::connect(self.addr).await else {
                return;
            };
            let _ = socket.set_nodelay(true);
            let stream = DrainOnShutdown {
                inner: socket,
                shut: false,
            };
            let _ = match &self.tls {
                Some(cfg) => {
                    let mut make = MakeRustlsConnect::new(ClientConfig::clone(cfg));
                    match MakeTlsConnect::<DrainOnShutdown>::make_tls_connect(&mut make, &self.host)
                    {
                        Ok(tls) => self.token.cancel_query_raw(stream, tls).await,
                        // `Infallible` không có giá trị nào nên `match` rỗng là đủ: nhánh lỗi
                        // không bao giờ xảy ra.
                        Err(never) => match never {},
                    }
                }
                None => self.token.cancel_query_raw(stream, NoTls).await,
            };
        };
        let _ = tokio::time::timeout(CANCEL_TIMEOUT, request).await;
    }
}

/// Socket mà `shutdown` (bước cuối của `cancel_query_raw`: gửi FIN sau khi ghi `CancelRequest`)
/// chỉ xong khi server đã đóng đầu bên kia (đọc tới EOF).
///
/// Vì sao: postmaster xử lý `CancelRequest` (gửi tín hiệu cho backend) rồi mới đóng socket, nên
/// EOF nghĩa là tín hiệu đã gửi. Không chờ thì lệnh kế tiếp có thể tới backend trước tín hiệu
/// và bị huỷ nhầm. Dữ liệu đọc được (nếu có, ví dụ `close_notify` của TLS) bị bỏ.
struct DrainOnShutdown {
    inner: TcpStream,
    /// Đã gửi FIN; các lần poll sau chỉ đọc tiếp.
    shut: bool,
}

impl AsyncRead for DrainOnShutdown {
    fn poll_read(
        mut self: Pin<&mut Self>,
        cx: &mut Context<'_>,
        buf: &mut ReadBuf<'_>,
    ) -> Poll<io::Result<()>> {
        Pin::new(&mut self.inner).poll_read(cx, buf)
    }
}

impl AsyncWrite for DrainOnShutdown {
    fn poll_write(
        mut self: Pin<&mut Self>,
        cx: &mut Context<'_>,
        buf: &[u8],
    ) -> Poll<io::Result<usize>> {
        Pin::new(&mut self.inner).poll_write(cx, buf)
    }

    fn poll_flush(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<io::Result<()>> {
        Pin::new(&mut self.inner).poll_flush(cx)
    }

    fn poll_shutdown(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<io::Result<()>> {
        if !self.shut {
            std::task::ready!(Pin::new(&mut self.inner).poll_shutdown(cx))?;
            self.shut = true;
        }
        let mut scratch = [0u8; 64];
        let mut buf = ReadBuf::new(&mut scratch);
        loop {
            match Pin::new(&mut self.inner).poll_read(cx, &mut buf) {
                Poll::Pending => return Poll::Pending,
                // EOF (không đọc thêm byte nào) hoặc lỗi: server đã đóng.
                Poll::Ready(Ok(())) if buf.filled().is_empty() => return Poll::Ready(Ok(())),
                Poll::Ready(Err(_)) => return Poll::Ready(Ok(())),
                Poll::Ready(Ok(())) => buf.clear(),
            }
        }
    }
}

/// Lỗi của `tokio-postgres` thành chuỗi: lỗi từ server thì lấy nguyên thông báo của server,
/// lỗi khác thì nối cả chuỗi nguyên nhân (`source`), vì `Display` của nó chỉ nói chung chung
/// ("error connecting to server"). Không chứa mật khẩu.
pub(super) fn error_text(e: &tokio_postgres::Error) -> String {
    if let Some(db) = e.as_db_error() {
        return db.message().to_owned();
    }
    let mut text = e.to_string();
    let mut source = e.source();
    while let Some(cause) = source {
        text.push_str(": ");
        text.push_str(&cause.to_string());
        source = cause.source();
    }
    text
}

/// Huỷ câu đang chạy khi `s3b_cancel` (hoặc `close`) gọi, từ thread bất kỳ của Go.
struct PgInterrupt {
    gate: Arc<CancelGate>,
    target: CancelTarget,
    handle: Handle,
}

/// `interrupt` không được chặn thread gọi nên chỉ spawn một task gửi yêu cầu rồi trả về ngay.
/// Đánh dấu `unsure` trước: lệnh kế tiếp phải chắc câu cũ đã dừng (xem `Session::ensure_idle`).
impl Interrupt for PgInterrupt {
    fn interrupt(&self) {
        self.gate.mark_unsure();
        self.gate.send(&self.target, &self.handle);
    }
}

/// Một task gửi huỷ có thể chờ từ nhiều nơi (`Shared` là future clone được, cùng một kết quả).
type SentCancel = Shared<BoxFuture<'static, ()>>;

/// Danh sách task đang gửi `CancelRequest`. PostgreSQL xử lý yêu cầu huỷ theo backend chứ không
/// theo câu lệnh: yêu cầu tới muộn (sau khi câu bị huỷ đã xong) sẽ huỷ nhầm câu kế tiếp trên
/// cùng connection. Actor gọi `settle` trước mỗi lệnh để chắc mọi yêu cầu huỷ đã tới server
/// (server đã gửi tín hiệu cho backend khi connection huỷ đóng) rồi mới gửi lệnh mới.
///
/// `settle` có thể bị bỏ giữa chừng (request đang chờ nó bị huỷ), nên danh sách giữ `Shared`
/// future: `settle` chờ trên bản clone, bị drop cũng không làm mất task đang theo dõi.
///
/// `unsure`: đã có yêu cầu huỷ mà chưa chắc câu cũ đã dừng (yêu cầu có thể bị mất vì không nối
/// được server). Lệnh kế tiếp kiểm bằng `Session::ensure_idle` và gửi lại khi cần.
#[derive(Default)]
pub(super) struct CancelGate {
    sent: Mutex<Vec<SentCancel>>,
    unsure: AtomicBool,
}

impl CancelGate {
    /// Spawn task gửi một yêu cầu huỷ tới `target` và ghi nhận nó (gọi từ thread bất kỳ, không chặn).
    pub(super) fn send(&self, target: &CancelTarget, handle: &Handle) {
        let target = target.clone();
        self.track(handle.spawn(async move { target.send().await }));
    }

    /// Báo chưa chắc câu cũ đã dừng.
    pub(super) fn mark_unsure(&self) {
        self.unsure.store(true, Ordering::SeqCst);
    }

    /// Lấy và tắt cờ `unsure`; trả giá trị cũ.
    pub(super) fn take_unsure(&self) -> bool {
        self.unsure.swap(false, Ordering::SeqCst)
    }

    /// Ghi nhận một task gửi huỷ.
    fn track(&self, task: JoinHandle<()>) {
        // Lỗi của task (panic) bị bỏ: huỷ là best effort.
        let done = async move {
            let _ = task.await;
        }
        .boxed()
        .shared();
        let mut sent = self.sent.lock().unwrap_or_else(PoisonError::into_inner);
        // `peek` có giá trị nghĩa là future đã chạy xong.
        sent.retain(|t| t.peek().is_none());
        sent.push(done);
    }

    /// Chờ mọi yêu cầu huỷ đã ghi nhận (mỗi cái bị chặn trên bởi `CANCEL_TIMEOUT`); cái mới đến
    /// trong lúc chờ cũng được chờ nốt. Drop `settle` giữa chừng không làm mất gì.
    pub(super) async fn settle(&self) {
        loop {
            let pending: Vec<SentCancel> = {
                let mut sent = self.sent.lock().unwrap_or_else(PoisonError::into_inner);
                sent.retain(|t| t.peek().is_none());
                sent.clone()
            };
            if pending.is_empty() {
                return;
            }
            for t in pending {
                t.await;
            }
        }
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/drivers/postgres/mod.rs"]
mod tests;
