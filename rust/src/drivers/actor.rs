//! Vòng lặp actor dùng chung của mọi driver (`run`) và hợp đồng mà mỗi driver phải cài (`Driver`).
//!
//! Vị trí trong luồng: Go -> `ffi::call` -> `dispatch::route` -> `dispatch::ask` -> kênh `mpsc` ->
//! `run<D>` (file này) -> `impl Driver for D` ở `drivers/<db>/actor.rs` -> `oneshot` trả kết quả.
//! `open` của từng driver gọi `spawn_actor` để dựng actor cho connection mới.
//!
//! Actor = một task chạy vòng lặp, là nơi *duy nhất* chạm vào connection; bên ngoài chỉ gửi tin
//! nhắn (giống mô hình goroutine + channel của Go) nên không cần khoá quanh connection.
//!
//! Ba khái niệm Rust xuất hiện ở đây:
//! - `trait Driver` giống `interface` của Go, nhưng `run<D: Driver>` là generic: compiler sinh sẵn
//!   một bản `run` riêng cho từng driver (đơn hình hoá), nên không có lời gọi gián tiếp (`dyn`) ở
//!   đường nóng, khác với interface động của Go.
//! - GAT (generic associated type) `type Cursor<'a>`: kiểu cursor có lifetime riêng. Driver mượn
//!   connection (SQLite, MySQL, SQL Server) trả cursor sống ngắn hơn `&mut self`; driver sở hữu
//!   (PostgreSQL, MongoDB, Redis) bỏ qua lifetime đó.
//! - `fn ... -> impl Future<Output = T> + Send`: hàm trả một future; `+ Send` bảo đảm future gửi
//!   được giữa các thread, cần vì `tokio::spawn` có thể chạy actor trên thread bất kỳ. Khi cài,
//!   viết `async fn` bình thường là đủ (compiler tự kiểm future có `Send` không).

use crate::context::{self, CancelSignal, Interrupt};
use crate::drivers::common::{Cursor, Limits, RegistryGuard, cursor_not_found, hold};
use crate::drivers::{Cmd, Job};
use crate::protocol::{
    CommitParams, CommitResult, CountRowsResult, CreateForeignKeyParams, CreateForeignKeyResult,
    DbError, DbResult, ExecuteResult, INVALID_REQUEST, ListDatabasesResult, SchemaMetadataParams,
    SchemaMetadataResult, SchemaTreeResult, StatementResult, TableInfoResult, TableParams,
    TableRowsParams, TableStatsResult,
};
use std::future::Future;
use std::sync::Arc;
use tokio::sync::mpsc;

/// Lệnh không bắt buộc mà driver hỗ trợ; là nguồn duy nhất cho cổng `Cmd::supported_by`
/// (`dispatch::ask` từ chối lệnh ngoài danh sách trước khi gửi tới actor). `execute`, `fetch`
/// và `close` luôn được hỗ trợ nên không có trong đây.
#[derive(Clone, Copy)]
pub struct Methods {
    pub table_rows: bool,
    pub schema_tree: bool,
    pub table_info: bool,
    pub list_databases: bool,
    pub commit: bool,
    pub schema_metadata: bool,
    pub create_foreign_key: bool,
    pub table_stats: bool,
    pub count_rows: bool,
}

impl Methods {
    /// Không hỗ trợ lệnh nào (mặc định của `Driver::METHODS`).
    pub const NONE: Self = Self {
        table_rows: false,
        schema_tree: false,
        table_info: false,
        list_databases: false,
        commit: false,
        schema_metadata: false,
        create_foreign_key: false,
        table_stats: false,
        count_rows: false,
    };
}

/// Đánh dấu request đang chạy trên connection `conn_id`; `done` gỡ dấu đó để `s3b_cancel` không
/// còn ngắt connection nữa. Driver gọi `done` ngay khi `execute`/`table_rows` chạy xong, TRƯỚC
/// khi kiểm cờ huỷ để bỏ cursor (xem hợp đồng ở `Driver::execute`).
pub struct Running(u64);

impl Running {
    /// Request đã chạy xong: từ đây `cancel` không còn tác dụng với connection này.
    pub fn done(&self) {
        context::global().set_running(self.0, 0);
    }
}

/// Lỗi cho `method` mà driver không hỗ trợ.
pub fn unsupported() -> DbError {
    DbError::new(INVALID_REQUEST, "method not supported by driver")
}

/// Hợp đồng của một driver: trạng thái của connection (kiểu cài trait) và cách chạy từng lệnh.
/// `run` lo phần chung (nhận lệnh, huỷ, cursor, `running`, đóng connection); driver chỉ viết
/// phần riêng của DB.
///
/// Thêm một lệnh mới có request: biến thể `Cmd` + field trong `Methods` + method ở đây (mặc định
/// `Err(unsupported())`) + nhánh trong `run` + `route` ở `dispatch` (xem `rust/README.md`).
pub trait Driver: Send + Sized + 'static {
    /// Cursor của `execute` (mượn `self` hoặc sở hữu connection tuỳ driver).
    type Cursor<'a>: Cursor
    where
        Self: 'a;
    /// Cursor của `table_rows` (thường cùng kiểu với `Cursor`; SQLite dùng kiểu riêng).
    type RowsCursor<'a>: Cursor
    where
        Self: 'a;

    /// Các lệnh không bắt buộc driver hỗ trợ.
    const METHODS: Methods = Methods::NONE;

    /// Việc cần chờ trước mỗi lệnh có request, sau khi đã đánh dấu `running` (PostgreSQL chờ các
    /// yêu cầu huỷ đã gửi xong và chắc connection đã rảnh). Trả lỗi thì lệnh nhận lỗi đó và không
    /// chạy. Mặc định không chờ gì.
    fn ready(&mut self, _cancel: &CancelSignal) -> impl Future<Output = DbResult<()>> + Send {
        async { Ok(()) }
    }

    /// Driver từ chối `execute` ngay (MySQL: connection đã hỏng) thì trả lỗi; `run` không tăng
    /// `cursorId` và không gọi `after_command`. Mặc định không từ chối.
    fn refuse_execute(&self) -> Option<DbError> {
        None
    }

    /// Chạy `sql` (một hoặc nhiều câu) và trả kết quả cùng cursor còn dòng (nếu có).
    ///
    /// Hợp đồng: trước khi trả, impl gọi `running.done()` rồi bỏ cursor nếu cờ huỷ đã bật
    /// (`drop_if_cancelled` hoặc `settle_cancelled`). Làm theo thứ tự đó vì `cancel` có thể chạy
    /// giữa lúc đọc xong trang và lúc `running` được gỡ, để lại cờ ngắt treo trong cursor còn mở.
    fn execute<'a>(
        &'a mut self,
        sql: &str,
        limits: Limits,
        cancel: &CancelSignal,
        cursor_id: u64,
        running: &Running,
    ) -> impl Future<Output = (DbResult<ExecuteResult>, Option<Self::Cursor<'a>>)> + Send;

    /// Chạy xong `execute` mà không có cursor để giữ: driver còn việc phải làm trước khi trả lời
    /// (SQL Server điền `rowsAffected` của batch cuối không có result set). `run` gọi trước khi gỡ
    /// `running`; `running` chỉ còn bật nếu `execute` chưa gọi `running.done()` (SQL Server nhánh
    /// count). Mặc định không làm gì. Tách khỏi `execute` vì cursor trả về của `execute` mượn `self`
    /// suốt lifetime `'a`, nên `execute` không dùng lại `self` được ở nhánh không có cursor.
    fn finish_execute(
        &mut self,
        _res: &mut DbResult<ExecuteResult>,
        _cancel: &CancelSignal,
    ) -> impl Future<Output = ()> + Send {
        async {}
    }

    /// Dòng của một table/collection theo tên (cùng hợp đồng `running`/huỷ như `execute`).
    fn table_rows<'a>(
        &'a mut self,
        _p: &TableRowsParams,
        _cancel: &CancelSignal,
        _cursor_id: u64,
        _running: &Running,
    ) -> impl Future<Output = (DbResult<StatementResult>, Option<Self::RowsCursor<'a>>)> + Send
    {
        async { (Err(unsupported()), None) }
    }

    /// Cây đối tượng của database.
    fn schema_tree(
        &mut self,
        _cancel: &CancelSignal,
    ) -> impl Future<Output = DbResult<SchemaTreeResult>> + Send {
        async { Err(unsupported()) }
    }

    /// Cấu trúc một table.
    fn table_info(
        &mut self,
        _p: &TableParams,
        _cancel: &CancelSignal,
    ) -> impl Future<Output = DbResult<TableInfoResult>> + Send {
        async { Err(unsupported()) }
    }

    /// Danh sách database của server.
    fn list_databases(
        &mut self,
        _cancel: &CancelSignal,
    ) -> impl Future<Output = DbResult<ListDatabasesResult>> + Send {
        async { Err(unsupported()) }
    }

    /// Ghi thay đổi của một table trong một transaction (rollback khi một câu lỗi).
    fn commit(
        &mut self,
        _p: &CommitParams,
        _cancel: &CancelSignal,
    ) -> impl Future<Output = DbResult<CommitResult>> + Send {
        async { Err(unsupported()) }
    }

    /// Schema, table/view, cột và khoá ngoại của cả database hoặc một schema.
    fn schema_metadata(
        &mut self,
        _p: &SchemaMetadataParams,
        _cancel: &CancelSignal,
    ) -> impl Future<Output = DbResult<SchemaMetadataResult>> + Send {
        async { Err(unsupported()) }
    }

    /// Thêm khoá ngoại: dựng câu bằng `foreign_key::build_sql`, `dryRun` thì trả ngay, ngược lại
    /// chạy đúng một câu rồi trả câu đó.
    fn create_foreign_key(
        &mut self,
        _p: &CreateForeignKeyParams,
        _cancel: &CancelSignal,
    ) -> impl Future<Output = DbResult<CreateForeignKeyResult>> + Send {
        async { Err(unsupported()) }
    }

    /// Số ước lượng của mọi bảng/collection, đọc từ catalog (không quét bảng).
    fn table_stats(
        &mut self,
        _p: &SchemaMetadataParams,
        _cancel: &CancelSignal,
    ) -> impl Future<Output = DbResult<TableStatsResult>> + Send {
        async { Err(unsupported()) }
    }

    /// Đếm chính xác số dòng của một bảng/collection; không có thì `tableNotFound`.
    fn count_rows(
        &mut self,
        _p: &TableParams,
        _cancel: &CancelSignal,
    ) -> impl Future<Output = DbResult<CountRowsResult>> + Send {
        async { Err(unsupported()) }
    }

    /// Sau mỗi lệnh có request (trừ `fetch`) khi không còn cursor nào mượn `self`
    /// (SQL Server bỏ connection đã `stale`). Mặc định không làm gì.
    fn after_command(&mut self) {}

    /// Đóng connection (gọi khi nhận `Close` hoặc kênh đóng).
    fn close(self) -> impl Future<Output = ()> + Send;
}

/// Vòng lặp của actor: nhận từng `Cmd` rồi chạy tới khi gặp `Close` hoặc kênh đóng.
/// Nhận `driver` và `rx` theo giá trị (move): actor là chủ sở hữu duy nhất của chúng.
pub async fn run<D: Driver>(id: u64, mut driver: D, mut rx: mpsc::Receiver<Cmd>) {
    // Tên bắt đầu bằng `_` vẫn giữ giá trị sống tới hết hàm để `Drop` chạy (gỡ conn khỏi registry)
    // kể cả khi hàm kết thúc bất thường.
    let _guard = RegistryGuard(id);
    let reg = context::global();
    let running = Running(id);
    let mut next_cursor = 0u64;
    // Lệnh đã lấy khỏi kênh trong `hold` nhưng chưa xử lý; xử lý ở vòng lặp kế tiếp.
    let mut pending: Option<Cmd> = None;
    loop {
        let cmd = match pending.take() {
            Some(cmd) => cmd,
            None => match rx.recv().await {
                Some(cmd) => cmd,
                None => break,
            },
        };
        // `Close` xử lý riêng vì nó kết thúc actor (`return`); các lệnh khác (`other`) đi tiếp.
        let cmd = match cmd {
            Cmd::Close(done) => {
                reg.remove_conn(id, false);
                driver.close().await;
                let _ = done.send(());
                return;
            }
            other => other,
        };
        // Đánh dấu đang chạy rồi mới kiểm cờ huỷ: `cancel` đặt cờ trước khi đọc `running`, nên
        // hoặc ta thấy cờ (request xếp hàng đã bị huỷ thì không chạy), hoặc nó thấy `running`
        // và ngắt đúng request này.
        if let Some((request_id, cancel)) = cmd.request() {
            reg.set_running(id, request_id);
            if cancel.is_cancelled() {
                reg.set_running(id, 0);
                cmd.reject_cancelled();
                continue;
            }
            if let Err(e) = driver.ready(cancel).await {
                running.done();
                cmd.reject(e);
                continue;
            }
        }
        match cmd {
            Cmd::Close(_) => {}
            Cmd::Execute(job) => {
                if let Some(e) = driver.refuse_execute() {
                    reg.set_running(id, 0);
                    let _ = job.reply.send(Err(e));
                    continue;
                }
                next_cursor += 1;
                let limits = Limits::new(job.params.page_size, job.params.max_page_bytes);
                let (mut res, held) = driver
                    .execute(&job.params.sql, limits, &job.cancel, next_cursor, &running)
                    .await;
                // Không có cursor thì khoản mượn `driver` của `held` đã hết, driver còn việc cuối
                // (xem `finish_execute`). `drop(held)` tường minh để compiler thấy khoản mượn kết
                // thúc trước lời gọi đó.
                let held = if held.is_none() {
                    drop(held);
                    driver.finish_execute(&mut res, &job.cancel).await;
                    None
                } else {
                    held
                };
                // Gỡ `running` TRƯỚC khi trả lời: từ đây `cancel` không còn tác dụng.
                running.done();
                reply(job, res);
                pending = hold_if_any(id, held, &mut rx).await;
                driver.after_command();
            }
            Cmd::Fetch(job) => {
                // Cursor còn mở được xử lý trong `hold`; tới đây nghĩa là không có.
                running.done();
                reply(job, Err(cursor_not_found()));
            }
            Cmd::TableRows(job) => {
                next_cursor += 1;
                let (res, held) = driver
                    .table_rows(&job.params, &job.cancel, next_cursor, &running)
                    .await;
                running.done();
                reply(job, res);
                pending = hold_if_any(id, held, &mut rx).await;
                driver.after_command();
            }
            Cmd::SchemaTree(job) => {
                let res = driver.schema_tree(&job.cancel).await;
                running.done();
                driver.after_command();
                reply(job, res);
            }
            Cmd::TableInfo(job) => {
                let res = driver.table_info(&job.params, &job.cancel).await;
                running.done();
                driver.after_command();
                reply(job, res);
            }
            Cmd::ListDatabases(job) => {
                let res = driver.list_databases(&job.cancel).await;
                running.done();
                driver.after_command();
                reply(job, res);
            }
            Cmd::Commit(job) => {
                let res = driver.commit(&job.params, &job.cancel).await;
                running.done();
                driver.after_command();
                reply(job, res);
            }
            Cmd::SchemaMetadata(job) => {
                let res = driver.schema_metadata(&job.params, &job.cancel).await;
                running.done();
                driver.after_command();
                reply(job, res);
            }
            Cmd::TableStats(job) => {
                let res = driver.table_stats(&job.params, &job.cancel).await;
                running.done();
                driver.after_command();
                reply(job, res);
            }
            Cmd::CountRows(job) => {
                let res = driver.count_rows(&job.params, &job.cancel).await;
                running.done();
                driver.after_command();
                reply(job, res);
            }
            Cmd::CreateForeignKey(job) => {
                let res = driver.create_foreign_key(&job.params, &job.cancel).await;
                running.done();
                driver.after_command();
                reply(job, res);
            }
        }
    }
    // Kênh đóng mà không có lệnh Close (registry bị gỡ): vẫn đóng connection cho sạch.
    driver.close().await;
}

/// Giữ cursor (nếu có) tới khi hết dòng hoặc có lệnh khác tới; lệnh đó trả về để `run` xử lý ở
/// vòng sau. Nhận `held` theo giá trị để khoản mượn `driver` của cursor kết thúc ngay khi hàm trả
/// về, kể cả khi `held` là `None` (compiler không bỏ qua việc drop `Option` của kiểu generic).
async fn hold_if_any<C: Cursor>(
    id: u64,
    held: Option<C>,
    rx: &mut mpsc::Receiver<Cmd>,
) -> Option<Cmd> {
    match held {
        Some(held) => hold(id, held, rx).await,
        None => None,
    }
}

/// Trả kết quả cho người chờ; người chờ đã bỏ đi (request bị huỷ) thì không sao.
fn reply<P, R>(job: Job<P, R>, res: DbResult<R>) {
    let _ = job.reply.send(res);
}

/// Dựng actor cho connection mới: cấp `connId`, đăng ký vào registry rồi chạy `run` thành task nền.
/// Trả `connId`. Thứ tự đăng ký trước khi spawn giữ nguyên như trước để `close`/`cancel` thấy ngay.
pub fn spawn_actor<D: Driver>(
    driver_name: &'static str,
    driver: D,
    interrupt: Arc<dyn Interrupt>,
) -> u64 {
    let reg = context::global();
    let id = reg.next_conn_id();
    let (tx, rx) = mpsc::channel(8);
    reg.add_conn(id, driver_name, tx, interrupt);
    tokio::spawn(run(id, driver, rx));
    id
}

#[cfg(test)]
#[path = "../../tests/unit/drivers/actor.rs"]
mod tests;
