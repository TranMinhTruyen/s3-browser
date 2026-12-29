//! Helper dùng chung cho test tích hợp: gọi thật qua 4 hàm FFI và dựng file DB tạm.
#![allow(dead_code)]

use s3b_db::ffi::{s3b_call, s3b_cancel, s3b_free, s3b_init};
use serde_json::{Value, json};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::{ptr, slice};

static NEXT_ID: AtomicU64 = AtomicU64::new(1);
static NEXT_DIR: AtomicU64 = AtomicU64::new(1);

pub const PAGE: u64 = 500;
pub const MAX_BYTES: u64 = 16 * 1024 * 1024;

/// Không có DB/cert để chạy test DB: `S3B_REQUIRE_DB=1` (CI) thì fail, ngược lại in `SKIP` rồi bỏ qua.
/// cargo test không có skip thật nên bên gọi tự `return`/trả `None` sau khi gọi hàm này.
pub fn skip_or_fail(msg: &str) {
    if std::env::var("S3B_REQUIRE_DB").is_ok_and(|v| v == "1") {
        panic!("{msg}");
    }
    eprintln!("{msg}");
}

pub fn init() {
    assert_eq!(s3b_init(), 0);
}

pub fn next_id() -> u64 {
    NEXT_ID.fetch_add(1, Ordering::Relaxed)
}

/// Gọi `s3b_call` với bytes thô, trả JSON response đã parse; buffer giải phóng bằng `s3b_free`.
pub fn call_raw(req: &[u8]) -> Value {
    init();
    let mut out: *mut u8 = ptr::null_mut();
    let mut len = 0usize;
    // SAFETY: req đọc được `req.len()` byte; out và len là ô ghi được.
    let rc = unsafe { s3b_call(req.as_ptr(), req.len(), &mut out, &mut len) };
    assert_eq!(rc, 0);
    assert!(!out.is_null());
    // SAFETY: (out, len) vừa do s3b_call cấp, chưa free.
    let v = serde_json::from_slice(unsafe { slice::from_raw_parts(out, len) }).unwrap();
    // SAFETY: đúng cặp con trỏ/độ dài của s3b_call.
    unsafe { s3b_free(out, len) };
    v
}

pub fn call_with_id(id: u64, method: &str, params: Value) -> Value {
    let req = json!({"id": id, "method": method, "params": params});
    call_raw(req.to_string().as_bytes())
}

pub fn call(method: &str, params: Value) -> Value {
    call_with_id(next_id(), method, params)
}

pub fn cancel(id: u64) {
    s3b_cancel(id);
}

/// Response phải `ok: true`; trả `result`.
pub fn ok(resp: &Value) -> &Value {
    assert_eq!(resp["ok"], true, "{resp}");
    &resp["result"]
}

/// Response phải `ok: false`; trả mã lỗi.
pub fn err_code(resp: &Value) -> &str {
    assert_eq!(resp["ok"], false, "{resp}");
    assert!(resp["error"]["message"].is_string(), "{resp}");
    resp["error"]["code"].as_str().unwrap()
}

/// Thư mục tạm, tự xoá khi drop.
pub struct TempDir(PathBuf);

impl TempDir {
    pub fn new() -> Self {
        let p = std::env::temp_dir().join(format!(
            "s3b_db_test_{}_{}",
            std::process::id(),
            NEXT_DIR.fetch_add(1, Ordering::Relaxed)
        ));
        std::fs::create_dir_all(&p).unwrap();
        Self(p)
    }

    pub fn path(&self) -> &Path {
        &self.0
    }

    pub fn file(&self, name: &str) -> String {
        self.0.join(name).to_string_lossy().into_owned()
    }
}

impl Drop for TempDir {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

/// Một DB SQLite tạm đã mở (file 0 byte là DB rỗng hợp lệ); đóng và xoá khi drop.
pub struct Db {
    pub dir: TempDir,
    pub path: String,
    pub conn: u64,
}

impl Db {
    pub fn new() -> Self {
        let dir = TempDir::new();
        let path = dir.file("t.db");
        std::fs::File::create(&path).unwrap();
        let conn = open(&path, false);
        Self { dir, path, conn }
    }

    pub fn exec(&self, sql: &str) -> Value {
        exec(self.conn, sql)
    }

    /// Mở thêm một connection cùng file.
    pub fn open_more(&self) -> u64 {
        open(&self.path, false)
    }
}

impl Drop for Db {
    fn drop(&mut self) {
        call("close", json!({"connId": self.conn}));
    }
}

pub fn open(path: &str, read_only: bool) -> u64 {
    let r = call(
        "open",
        json!({"driver": "sqlite", "path": path, "readOnly": read_only}),
    );
    ok(&r)["connId"].as_u64().unwrap()
}

pub fn exec_page(conn: u64, sql: &str, page: u64, max_bytes: u64) -> Value {
    call(
        "execute",
        json!({"connId": conn, "sql": sql, "pageSize": page, "maxPageBytes": max_bytes}),
    )
}

pub fn exec(conn: u64, sql: &str) -> Value {
    exec_page(conn, sql, PAGE, MAX_BYTES)
}

pub fn fetch_page(conn: u64, cursor: u64, page: u64, max_bytes: u64) -> Value {
    call(
        "fetch",
        json!({"connId": conn, "cursorId": cursor, "pageSize": page, "maxPageBytes": max_bytes}),
    )
}

pub fn fetch(conn: u64, cursor: u64) -> Value {
    fetch_page(conn, cursor, PAGE, MAX_BYTES)
}

/// `statements` của một response execute thành công.
pub fn statements(resp: &Value) -> &Vec<Value> {
    ok(resp)["statements"].as_array().unwrap()
}

/// SQL sinh `n` dòng 1..=n.
pub fn series(n: u64) -> String {
    format!(
        "WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM c WHERE x<{n}) SELECT x FROM c"
    )
}

pub const INFINITE: &str =
    "WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM c) SELECT count(*) FROM c";

/// Chuyển tiếp TCP từ `127.0.0.2:<cổng tự chọn>` tới `127.0.0.1:target_port`. Chứng chỉ server test
/// chỉ có `localhost`, `127.0.0.1`, `::1` và tên service nên `127.0.0.2` là host "không có trong
/// SAN" (Docker chỉ publish cổng ở 127.0.0.1 nên không nối thẳng tới 127.0.0.2 được). Trả
/// `(host, cổng)`, `None` nếu máy không bind được 127.0.0.2. Thread chuyển tiếp chạy tới hết tiến
/// trình test.
pub fn host_outside_the_certificate(target_port: u16) -> Option<(String, u16)> {
    use std::net::{SocketAddr, TcpListener, TcpStream};
    let listener = TcpListener::bind(("127.0.0.2", 0)).ok()?;
    let port = listener.local_addr().ok()?.port();
    let target = SocketAddr::from(([127, 0, 0, 1], target_port));
    std::thread::spawn(move || {
        for client in listener.incoming().flatten() {
            let Ok(server) = TcpStream::connect(target) else {
                continue;
            };
            let (Ok(mut c_read), Ok(mut s_read)) = (client.try_clone(), server.try_clone()) else {
                continue;
            };
            let (mut c_write, mut s_write) = (client, server);
            std::thread::spawn(move || {
                let _ = std::io::copy(&mut c_read, &mut s_write);
            });
            std::thread::spawn(move || {
                let _ = std::io::copy(&mut s_read, &mut c_write);
            });
        }
    });
    Some(("127.0.0.2".to_owned(), port))
}

/// Proxy chặn được dòng byte server → client giữa chừng, xem `valve_proxy`.
pub struct ValveProxy {
    pub port: u16,
    budget: std::sync::Arc<std::sync::atomic::AtomicI64>,
}

impl ValveProxy {
    /// Cho thêm `bytes` byte từ server đi qua rồi giữ phần còn lại.
    pub fn close_after(&self, bytes: i64) {
        self.budget.store(bytes, Ordering::SeqCst);
    }

    pub fn open(&self) {
        self.budget.store(i64::MAX, Ordering::SeqCst);
    }
}

/// Chuyển tiếp TCP như `hold_reply_proxy` nhưng giữ được trả lời không gắn với lệnh nào của client
/// (`fetch` chỉ đọc tiếp stream). Ban đầu mở; hạn mức dùng chung cho mọi connection qua proxy.
pub fn valve_proxy(target_port: u16) -> ValveProxy {
    let budget = std::sync::Arc::new(std::sync::atomic::AtomicI64::new(i64::MAX));
    let shared = budget.clone();
    let port = gated_proxy(target_port, move |_| shared.clone());
    ValveProxy { port, budget }
}

/// Như `valve_proxy` nhưng van chỉ chặn connection đầu tiên (connection của test). Connection thứ
/// hai không bao giờ nhận được byte nào (`KILL QUERY` do `s3b_cancel` gửi bị mất trên mạng), các
/// connection sau đó (driver nối thêm) đi thẳng.
pub fn lost_second_connection_proxy(target_port: u16) -> ValveProxy {
    use std::sync::Arc;
    use std::sync::atomic::AtomicI64;
    let budget = Arc::new(AtomicI64::new(i64::MAX));
    let first = budget.clone();
    let port = gated_proxy(target_port, move |index| match index {
        0 => first.clone(),
        1 => Arc::new(AtomicI64::new(0)),
        _ => Arc::new(AtomicI64::new(i64::MAX)),
    });
    ValveProxy { port, budget }
}

/// Proxy chặn byte server → client theo hạn mức mà `budget_of(thứ tự connection)` trả về.
fn gated_proxy(
    target_port: u16,
    mut budget_of: impl FnMut(usize) -> std::sync::Arc<std::sync::atomic::AtomicI64> + Send + 'static,
) -> u16 {
    use std::io::{Read, Write};
    use std::net::{TcpListener, TcpStream};

    let listener = TcpListener::bind(("127.0.0.1", 0)).unwrap();
    let port = listener.local_addr().unwrap().port();
    std::thread::spawn(move || {
        for (index, client) in listener.incoming().flatten().enumerate() {
            let Ok(server) = TcpStream::connect(("127.0.0.1", target_port)) else {
                continue;
            };
            let (Ok(mut c_read), Ok(mut s_read)) = (client.try_clone(), server.try_clone()) else {
                continue;
            };
            let (mut c_write, mut s_write) = (client, server);
            std::thread::spawn(move || {
                let _ = std::io::copy(&mut c_read, &mut s_write);
                let _ = s_write.shutdown(std::net::Shutdown::Both);
            });
            let budget = budget_of(index);
            std::thread::spawn(move || {
                let mut buf = vec![0u8; 64 * 1024];
                'read: while let Ok(n @ 1..) = s_read.read(&mut buf) {
                    let mut sent = 0;
                    while sent < n {
                        let allowed = budget.load(Ordering::SeqCst);
                        if allowed <= 0 {
                            std::thread::sleep(std::time::Duration::from_millis(5));
                            continue;
                        }
                        let k = (n - sent).min(usize::try_from(allowed).unwrap_or(usize::MAX));
                        if c_write.write_all(&buf[sent..sent + k]).is_err() {
                            break 'read;
                        }
                        budget.fetch_sub(k as i64, Ordering::SeqCst);
                        sent += k;
                    }
                }
                let _ = c_write.shutdown(std::net::Shutdown::Both);
            });
        }
    });
    port
}

/// Proxy giữ trả lời của server, xem `hold_reply_proxy`.
pub struct HoldProxy {
    pub port: u16,
    /// Nhận một tín hiệu khi trả lời của lệnh chứa `needle` đã về tới proxy và đang bị giữ.
    pub held: std::sync::mpsc::Receiver<()>,
    /// Gửi (hoặc drop) để thả trả lời đang giữ.
    pub release: std::sync::mpsc::Sender<()>,
}

/// Chuyển tiếp TCP `127.0.0.1:<cổng tự chọn>` tới `127.0.0.1:target_port`. Lệnh đầu tiên của client
/// chứa `needle` vẫn tới server và chạy thật, nhưng trả lời bị giữ tới khi `release`: huỷ được đúng
/// lúc chờ trả lời mà không phụ thuộc tốc độ máy.
pub fn hold_reply_proxy(target_port: u16, needle: Vec<u8>) -> HoldProxy {
    hold_reply_proxy_cutting(target_port, needle, false)
}

fn hold_reply_proxy_cutting(target_port: u16, needle: Vec<u8>, cut: bool) -> HoldProxy {
    use std::io::{Read, Write};
    use std::net::{TcpListener, TcpStream};
    use std::sync::atomic::AtomicBool;
    use std::sync::{Arc, Mutex, mpsc};

    let listener = TcpListener::bind(("127.0.0.1", 0)).unwrap();
    let port = listener.local_addr().unwrap().port();
    let (held_tx, held) = mpsc::channel();
    let (release, release_rx) = mpsc::channel::<()>();
    let release_rx = Arc::new(Mutex::new(release_rx));
    let used = Arc::new(AtomicBool::new(false));
    std::thread::spawn(move || {
        for client in listener.incoming().flatten() {
            let Ok(server) = TcpStream::connect(("127.0.0.1", target_port)) else {
                continue;
            };
            let (Ok(mut c_read), Ok(mut s_read)) = (client.try_clone(), server.try_clone()) else {
                continue;
            };
            let (mut c_write, mut s_write) = (client, server);
            let armed = Arc::new(AtomicBool::new(false));
            let (arm, used, needle) = (armed.clone(), used.clone(), needle.clone());
            std::thread::spawn(move || {
                let mut buf = vec![0u8; 64 * 1024];
                while let Ok(n @ 1..) = c_read.read(&mut buf) {
                    if buf[..n].windows(needle.len()).any(|w| w == needle)
                        && !used.swap(true, Ordering::SeqCst)
                    {
                        arm.store(true, Ordering::SeqCst);
                    }
                    if s_write.write_all(&buf[..n]).is_err() {
                        break;
                    }
                }
                let _ = s_write.shutdown(std::net::Shutdown::Both);
            });
            let (held_tx, release_rx) = (held_tx.clone(), release_rx.clone());
            std::thread::spawn(move || {
                let mut buf = vec![0u8; 64 * 1024];
                while let Ok(n @ 1..) = s_read.read(&mut buf) {
                    if armed.swap(false, Ordering::SeqCst) {
                        if cut {
                            let _ = s_read.shutdown(std::net::Shutdown::Both);
                            break;
                        }
                        let _ = held_tx.send(());
                        let _ = release_rx.lock().map(|rx| rx.recv());
                    }
                    if c_write.write_all(&buf[..n]).is_err() {
                        break;
                    }
                }
                let _ = c_write.shutdown(std::net::Shutdown::Both);
            });
        }
    });
    HoldProxy {
        port,
        held,
        release,
    }
}

// ---- `tableStats` / `countRows` (SP-23 N1) ----

/// Chạy `sql`, mọi câu phải không lỗi.
pub fn run_ok(conn: u64, sql: &str) -> Value {
    let r = exec(conn, sql);
    for st in statements(&r) {
        assert!(st["error"].is_null(), "{sql}: {r}");
    }
    r
}

/// Response thô của `tableStats` (`schema` None = `null`).
pub fn table_stats(conn: u64, schema: Option<&str>) -> Value {
    call("tableStats", json!({"connId": conn, "schema": schema}))
}

/// `result.tables` của một response `tableStats` thành công.
pub fn tables_of(r: &Value) -> Vec<Value> {
    ok(r)["tables"]
        .as_array()
        .unwrap_or_else(|| panic!("thiếu `tables`: {r}"))
        .clone()
}

pub fn table_names(rows: &[Value]) -> Vec<String> {
    rows.iter()
        .map(|t| t["name"].as_str().unwrap().to_owned())
        .collect()
}

/// Dòng thống kê của bảng `name`; dòng phải có đủ 5 field của hợp đồng.
pub fn stat_of<'a>(rows: &'a [Value], name: &str) -> &'a Value {
    let t = rows
        .iter()
        .find(|t| t["name"] == name)
        .unwrap_or_else(|| panic!("không thấy bảng {name}: {rows:?}"));
    for field in ["schema", "name", "rows", "bytes", "comment"] {
        assert!(t.get(field).is_some(), "thiếu field {field}: {t}");
    }
    t
}

pub fn count_rows(conn: u64, schema: &str, table: &str) -> Value {
    call(
        "countRows",
        json!({"connId": conn, "schema": schema, "table": table}),
    )
}

/// `result.count` của `countRows` thành công.
pub fn count_of(r: &Value) -> u64 {
    ok(r)["count"]
        .as_u64()
        .unwrap_or_else(|| panic!("thiếu `count`: {r}"))
}

/// Gọi `method` ở thread riêng với `id` biết trước.
pub fn call_in_thread(
    id: u64,
    method: &'static str,
    params: Value,
) -> std::thread::JoinHandle<Value> {
    std::thread::spawn(move || call_with_id(id, method, params))
}

/// Chờ thread gọi lệnh xong tối đa `secs` giây (lệnh bị huỷ không được treo).
pub fn join_call(t: std::thread::JoinHandle<Value>, secs: u64) -> Value {
    let deadline = std::time::Instant::now() + std::time::Duration::from_secs(secs);
    while !t.is_finished() {
        assert!(
            std::time::Instant::now() < deadline,
            "lệnh treo quá {secs} s"
        );
        std::thread::sleep(std::time::Duration::from_millis(5));
    }
    t.join().unwrap()
}

/// Server đã chạy lệnh nhưng trả lời bị proxy giữ: huỷ, server không còn gì để dừng nên driver phải
/// tự trả sau khi quá hạn chờ huỷ. Trả response của lệnh bị huỷ rồi mới thả proxy.
pub fn cancel_while_reply_held(proxy: &HoldProxy, method: &'static str, params: Value) -> Value {
    let id = next_id();
    let t = call_in_thread(id, method, params);
    let deadline = std::time::Instant::now() + std::time::Duration::from_secs(10);
    while proxy
        .held
        .recv_timeout(std::time::Duration::from_millis(5))
        .is_err()
    {
        assert!(
            !t.is_finished(),
            "{method} trả về trước khi bị giữ: {:?}",
            t.join()
        );
        assert!(
            std::time::Instant::now() < deadline,
            "{method} chưa tới server"
        );
    }
    cancel(id);
    let r = join_call(t, 20);
    let _ = proxy.release.send(());
    r
}

/// Các lệnh đọc cũ của DB SQL trên bảng `table(id, name)` có 2 dòng (RG-N1-01).
pub fn assert_old_read_commands(conn: u64, schema: &str, table: &str) {
    let r = call("schemaTree", json!({"connId": conn}));
    assert!(ok(&r).to_string().contains(table), "schemaTree: {r}");
    let r = call("schemaMetadata", json!({"connId": conn, "schema": schema}));
    assert!(ok(&r).to_string().contains(table), "schemaMetadata: {r}");
    let r = call(
        "tableInfo",
        json!({"connId": conn, "schema": schema, "table": table}),
    );
    assert!(ok(&r).to_string().contains("name"), "tableInfo: {r}");
    let r = call(
        "tableRows",
        json!({"connId": conn, "schema": schema, "table": table,
               "pageSize": 10, "maxPageBytes": MAX_BYTES}),
    );
    assert_eq!(ok(&r)["rows"].as_array().map(Vec::len), Some(2), "{r}");
    assert_eq!(ok(&r)["done"], true, "{r}");
}

/// Proxy như `hold_reply_proxy` nhưng khi trả lời của lệnh chứa `needle` về tới thì cắt cả hai
/// chiều (mất kết nối giữa lệnh). Các connection mở sau đó đi thẳng.
pub fn cut_reply_proxy(target_port: u16, needle: Vec<u8>) -> u16 {
    hold_reply_proxy_cutting(target_port, needle, true).port
}

/// Lệnh mất kết nối giữa chừng: lỗi rõ (không phải `cancelled`/`tableNotFound`).
pub fn assert_lost(r: &Value) {
    assert_eq!(r["ok"], false, "{r}");
    let code = err_code(r);
    assert!(code != "cancelled" && code != "tableNotFound", "{r}");
    assert!(!r["error"]["message"].as_str().unwrap().is_empty(), "{r}");
}

/// Lệnh sau khi mất kết nối: connection chết đã bị bỏ (`connNotFound`) hoặc đã nối lại và đếm đúng.
pub fn assert_dropped_or_reconnected(r: &Value, count: u64) {
    if r["ok"] == true {
        assert_eq!(count_of(r), count, "{r}");
    } else {
        assert_eq!(err_code(r), "connNotFound", "{r}");
    }
}
