//! Actor của một connection PostgreSQL: nhận lệnh tuần tự, chạy từng câu SQL, giữ cursor (stream
//! dòng của câu cuối còn dữ liệu) giữa các lệnh `fetch`.
//!
//! Ngoài chạy SQL, actor còn đọc catalog (`schema`): danh sách database, cây đối tượng, cấu trúc
//! và dòng của table theo tên.
//!
//! Vị trí trong luồng: `postgres::open` dựng actor bằng `drivers::actor::spawn_actor`;
//! `dispatch::ask` gửi `Cmd` qua kênh `mpsc`; vòng `actor::run` nhận lệnh rồi gọi `impl Driver for
//! PgActor` ở file này, kết quả trả qua kênh `oneshot` trong `Job`. Chỉ actor này chạm vào `Client`
//! nên không cần khoá (giống `sqlite::actor`).
//!
//! Dòng kết quả không bị nạp hết vào RAM: `tokio-postgres` đọc dòng từ server vào một kênh có
//! giới hạn (khi đầy, nó ngừng đọc socket và TCP tự báo server chậm lại), nên cursor chỉ là
//! `RowStream` đang mở; mỗi trang lấy tiếp từ stream đó. Không cần `DECLARE CURSOR`.
//!
//! Huỷ: `s3b_cancel` gọi `PgInterrupt` (gửi `CancelRequest` của giao thức PostgreSQL), đồng thời
//! mọi lần chờ I/O ở đây nằm trong `tokio::select!` với `CancelSignal` nên actor trả `cancelled`
//! ngay, không chờ server. Yêu cầu huỷ có thể không tới server (không nối được, quá hạn): lệnh
//! kế tiếp kiểm bằng câu rỗng (`Session::ensure_idle`), gửi lại huỷ, và báo lỗi nếu câu cũ vẫn
//! chạy sau `RECOVER_TIMEOUT` thay vì treo.
//!
//! Khái niệm Rust xuất hiện ở đây:
//! - `Pin<Box<T>>`: một giá trị nằm cố định trên heap, cần cho future/stream không được di
//!   chuyển sau khi bắt đầu poll (`RowStream` thuộc loại này).
//! - `tokio::select!`: chờ nhiều future cùng lúc, cái nào xong trước thắng, các cái còn lại bị bỏ.
//! - `now_or_never`: poll một future đúng một lần; có kết quả sẵn thì lấy, chưa thì bỏ (đường
//!   nhanh khi dòng đã nằm sẵn trong buffer, tránh tốn công đăng ký chờ).

use super::schema;
use super::value::{Decoder, cell, decoder_for};
use super::{CancelGate, CancelTarget, error_text};
use crate::context::CancelSignal;
use crate::drivers::actor::{Driver, Methods, Running};
use crate::drivers::commit::{self, Param, Planned};
use crate::drivers::common::{
    Cursor, Limits, Page, PageBuilder, Peeked, affected_statement, cancelled, first_words,
    is_cancel_safe, millis_between, rows_statement, statement_error, track_tx,
};
use crate::drivers::foreign_key;
use crate::drivers::split_sql::{Dialect, split};
use crate::protocol::{
    CANCELLED, Column, CommitParams, CommitResult, CreateForeignKeyParams, CreateForeignKeyResult,
    DbError, DbResult, INTERNAL, ListDatabasesResult, SQL_ERROR, SchemaMetadataParams,
    SchemaMetadataResult, SchemaTreeResult, StatementResult, TABLE_NOT_FOUND, TableInfoResult,
    TableParams, TableRowsParams,
};
use futures_util::{FutureExt, Stream, StreamExt};
use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio::runtime::Handle;
use tokio::task::JoinHandle;
use tokio_postgres::error::SqlState;
use tokio_postgres::types::{FromSql, ToSql, Type};
use tokio_postgres::{Client, Row, RowStream, SimpleQueryMessage, SimpleQueryStream};

/// Đợi connection task tự thoát tối đa bao lâu khi đóng, quá hạn thì dừng cưỡng bức.
const CLOSE_TIMEOUT: Duration = Duration::from_secs(2);
/// Thời gian đọc bỏ nhanh phần còn lại của cursor trước khi quyết định huỷ câu phía server.
const QUICK_DRAIN: Duration = Duration::from_millis(50);
/// Đọc bỏ phần dòng còn lại của cursor bị bỏ tối đa bao lâu (câu không huỷ được, ví dụ DML
/// có `RETURNING`, vẫn chạy hết phía server).
const DRAIN_TIMEOUT: Duration = Duration::from_secs(30);
/// Sau khi gửi huỷ cho cursor bị bỏ, đọc bỏ tiếp tối đa bao lâu; chưa hết thì để lệnh kế tiếp
/// (`ensure_idle`) lo phần còn lại.
const CANCEL_DRAIN: Duration = Duration::from_secs(2);
/// `ensure_idle` chờ câu rỗng bao lâu thì gửi lại yêu cầu huỷ.
const IDLE_WAIT: Duration = Duration::from_secs(1);
/// `ensure_idle` bỏ cuộc (báo lỗi cho lệnh) sau bấy lâu.
const RECOVER_TIMEOUT: Duration = Duration::from_secs(10);
/// Chờ `ROLLBACK` của `commit` bị huỷ: câu cũ chưa dừng thì nó nằm trong hàng đợi connection.
const ROLLBACK_WAIT: Duration = Duration::from_secs(2);
/// Lỗi của lệnh khi câu cũ vẫn chạy trên server sau `RECOVER_TIMEOUT`.
const STILL_RUNNING: &str = "the previous statement could not be cancelled and is still running on the server; try again or reconnect";

/// Connection đang mở cùng những gì cần để huỷ câu đang chạy.
pub struct Session {
    client: Client,
    /// Nơi gửi `CancelRequest` (token, địa chỉ server, TLS) của connection này.
    cancel: CancelTarget,
    /// Người dùng đang trong transaction tự mở (`BEGIN`...): huỷ một câu trong đó làm cả
    /// transaction hỏng, nên khi bỏ cursor chỉ đọc bỏ chứ không huỷ.
    in_tx: bool,
    /// Các yêu cầu huỷ `PgInterrupt` đã gửi đi; actor chờ chúng xong trước lệnh kế tiếp.
    gate: Arc<CancelGate>,
}

impl Session {
    pub fn new(client: Client, cancel: CancelTarget, gate: Arc<CancelGate>) -> Self {
        Self {
            client,
            cancel,
            in_tx: false,
            gate,
        }
    }

    /// Chắc connection đã rảnh trước lệnh kế tiếp. Chỉ làm gì khi có yêu cầu huỷ đang nghi ngờ
    /// (`unsure`): gửi câu rỗng trên chính connection này, có phản hồi nghĩa là câu cũ đã dừng.
    /// Chưa có phản hồi thì cứ `IDLE_WAIT` gửi lại yêu cầu huỷ (yêu cầu trước có thể bị mất); quá
    /// `RECOVER_TIMEOUT` thì trả lỗi để lệnh không treo sau câu cũ. Request bị huỷ thì thôi chờ
    /// (lệnh tự trả `cancelled`), cờ bật lại vì chưa kiểm xong.
    async fn ensure_idle(&self, cancel: &CancelSignal) -> DbResult<()> {
        tokio::select! {
            biased;
            () = cancel.cancelled() => {
                self.gate.mark_unsure();
                Ok(())
            }
            res = self.wait_idle() => res,
        }
    }

    async fn wait_idle(&self) -> DbResult<()> {
        self.gate.settle().await;
        // Tắt cờ TRƯỚC khi gửi câu rỗng để một lần huỷ tới trong lúc chờ bật lại được nó.
        if !self.gate.take_unsure() {
            return Ok(());
        }
        let started = Instant::now();
        let mut probe = std::pin::pin!(self.client.simple_query(""));
        loop {
            if tokio::time::timeout(IDLE_WAIT, probe.as_mut())
                .await
                .is_ok()
            {
                // Kể cả lỗi của server (như `57014`): connection đã rảnh.
                self.gate.settle().await;
                return Ok(());
            }
            if self.client.is_closed() {
                // Để lệnh báo lỗi mất connection như cũ.
                return Ok(());
            }
            if started.elapsed() >= RECOVER_TIMEOUT {
                self.gate.mark_unsure();
                return Err(DbError::new(SQL_ERROR, STILL_RUNNING));
            }
            self.gate.send(&self.cancel, &Handle::current());
            self.gate.settle().await;
        }
    }
}

/// Nguồn dòng của một cursor.
enum Source {
    /// Đọc nhị phân: mọi cột nằm trong danh sách kiểu cho phép (`decoders` theo thứ tự cột).
    /// `RowStream` không `Unpin`, nên đặt vào `Pin<Box<..>>` để dùng được với `StreamExt::next`.
    Binary {
        stream: Pin<Box<RowStream>>,
        decoders: Vec<Decoder>,
    },
    /// Đọc text bằng simple query khi có cột ngoài danh sách kiểu.
    Simple { stream: Pin<Box<SimpleQueryStream>> },
}

/// Cursor đang mở của một câu có dòng.
pub struct Held {
    cursor_id: u64,
    source: Source,
    /// Huỷ phía server khi bỏ cursor còn dòng có an toàn không (xem `is_cancel_safe`).
    cancel_safe: bool,
    /// Stream đã đọc hết hoặc đã lỗi từ phía server: không còn gì để đọc bỏ.
    finished: bool,
    /// Dòng (hoặc lỗi) đã đọc trước khi trang đầy, dùng làm đầu trang sau.
    peeked: Option<Peeked>,
    /// Lúc nhận được phản hồi đầu tiên của stream (dòng đầu hoặc kết thúc), cho `firstRowMs`.
    first_row_at: Option<Instant>,
    cancel: CancelTarget,
    /// Để đánh dấu `unsure` khi huỷ cursor bị bỏ mà chưa chắc câu đã dừng.
    gate: Arc<CancelGate>,
}

/// Lý do `next_item` không trả được phần tử.
enum Fail {
    /// Request bị huỷ khi đang chờ; stream chưa đọc xong.
    Cancelled,
    /// Server báo lỗi (stream đã kết thúc); đã đổi sang `DbError`.
    Server(DbError),
}

/// Lỗi của `tokio-postgres` thành `DbError`: `cancelled` nếu request bị huỷ (server báo
/// "canceling statement" sau yêu cầu huỷ), ngược lại `sqlError` với thông báo của server.
fn db_error(e: &tokio_postgres::Error, cancel: &CancelSignal) -> DbError {
    if cancel.is_cancelled() {
        cancelled()
    } else {
        DbError::new(SQL_ERROR, error_text(e))
    }
}

/// Chờ `fut` nhưng thôi ngay khi request bị huỷ (trả `cancelled`).
pub(super) async fn or_cancel<T>(
    cancel: &CancelSignal,
    fut: impl Future<Output = Result<T, tokio_postgres::Error>>,
) -> DbResult<T> {
    tokio::select! {
        // `biased`: kiểm huỷ trước, để request đã huỷ không bị coi là thành công.
        biased;
        () = cancel.cancelled() => Err(cancelled()),
        r = fut => r.map_err(|e| db_error(&e, cancel)),
    }
}

/// Như `or_cancel` cho truy vấn chỉ đọc: gặp SQLSTATE 57014 (`query_canceled`) mà request này
/// chưa bị huỷ thì đó là `CancelRequest` của request trước tới muộn (PostgreSQL xử lý huỷ theo
/// backend chứ không theo câu lệnh), nên chạy lại đúng 1 lần. Không dùng cho SQL người dùng.
///
/// Lưu ý: 57014 cũng là lỗi của `statement_timeout`, nên truy vấn hết hạn có thể bị chạy lại và
/// thời gian chờ gấp đôi. Chấp nhận vì không phân biệt được hai trường hợp (thông báo của server
/// phụ thuộc `lc_messages`, không so theo chuỗi được).
pub(super) async fn or_cancel_retry<T, Fut>(
    cancel: &CancelSignal,
    mut make: impl FnMut() -> Fut,
) -> DbResult<T>
where
    Fut: Future<Output = Result<T, tokio_postgres::Error>>,
{
    let first = tokio::select! {
        biased;
        () = cancel.cancelled() => return Err(cancelled()),
        r = make() => r,
    };
    match first {
        Err(e) if e.code() == Some(&SqlState::QUERY_CANCELED) && !cancel.is_cancelled() => {
            or_cancel(cancel, make()).await
        }
        r => r.map_err(|e| db_error(&e, cancel)),
    }
}

/// Lấy phần tử kế tiếp của stream, thôi chờ nếu request bị huỷ.
async fn next_item<S, T>(stream: &mut S, cancel: &CancelSignal) -> Result<Option<T>, Fail>
where
    S: Stream<Item = Result<T, tokio_postgres::Error>> + Unpin,
{
    // Đường nhanh: dòng đã có trong buffer thì lấy luôn, không cần `select!`.
    let item = match stream.next().now_or_never() {
        Some(item) => item,
        None => tokio::select! {
            biased;
            () = cancel.cancelled() => return Err(Fail::Cancelled),
            item = stream.next() => item,
        },
    };
    item.transpose()
        .map_err(|e| Fail::Server(db_error(&e, cancel)))
}

/// Mượn nguyên byte của một ô (`Row::try_get` không có cách lấy byte thô khác): `accepts` luôn
/// đúng nên mọi kiểu đều đọc được, và `Option<Raw>` cho `None` khi ô là NULL.
struct Raw<'a>(&'a [u8]);

impl<'a> FromSql<'a> for Raw<'a> {
    fn from_sql(_: &Type, raw: &'a [u8]) -> Result<Self, Box<dyn std::error::Error + Sync + Send>> {
        Ok(Raw(raw))
    }

    fn accepts(_: &Type) -> bool {
        true
    }
}

/// Giải mã một dòng nhị phân thành các ô chuỗi (`None` = NULL).
fn decode_row(row: &Row, decoders: &[Decoder]) -> DbResult<Vec<Option<String>>> {
    let mut cells = Vec::with_capacity(decoders.len());
    for (i, &dec) in decoders.iter().enumerate() {
        let raw: Option<Raw<'_>> = row
            .try_get(i)
            .map_err(|e| DbError::internal(e.to_string()))?;
        cells.push(raw.map(|r| cell(dec, r.0)));
    }
    Ok(cells)
}

/// Cell của một dòng simple query (đã là text).
fn simple_row(row: &tokio_postgres::SimpleQueryRow) -> DbResult<Vec<Option<String>>> {
    (0..row.len())
        .map(|i| {
            row.try_get(i)
                .map(|v| v.map(str::to_owned))
                .map_err(|e| DbError::internal(e.to_string()))
        })
        .collect()
}

/// Đọc một dòng từ nguồn: `Ok(None)` là hết dòng. Dòng nhị phân được giải mã ngay ở đây.
/// Khi bật `bench-timing`, thời gian chờ dòng và thời gian giải mã được cộng vào `page`.
#[cfg_attr(not(feature = "bench-timing"), allow(unused_variables))]
async fn read_row(
    source: &mut Source,
    cancel: &CancelSignal,
    page: &mut PageBuilder,
) -> Result<Option<Vec<Option<String>>>, Fail> {
    match source {
        Source::Binary { stream, decoders } => {
            #[cfg(feature = "bench-timing")]
            let waited = Instant::now();
            let item = next_item(stream, cancel).await?;
            #[cfg(feature = "bench-timing")]
            page.add_read(waited.elapsed());
            let Some(row) = item else { return Ok(None) };
            #[cfg(feature = "bench-timing")]
            let converting = Instant::now();
            let cells = decode_row(&row, decoders).map_err(Fail::Server)?;
            #[cfg(feature = "bench-timing")]
            page.add_convert(converting.elapsed());
            Ok(Some(cells))
        }
        Source::Simple { stream } => loop {
            match next_item(stream, cancel).await? {
                // Bỏ qua mô tả cột và `CommandComplete`; chỉ dòng dữ liệu mới là kết quả.
                Some(SimpleQueryMessage::Row(r)) => {
                    return simple_row(&r).map(Some).map_err(Fail::Server);
                }
                Some(_) => {}
                None => return Ok(None),
            }
        },
    }
}

/// `Held` là cursor của driver: mỗi trang đọc tiếp từ stream đang mở.
impl Cursor for Held {
    fn id(&self) -> u64 {
        self.cursor_id
    }

    async fn next_page(&mut self, limits: Limits, cancel: &CancelSignal) -> DbResult<Page> {
        let mut page = PageBuilder::resume(limits, self.peeked.take())?;
        let mut done = self.finished;
        // Đọc cả khi trang đã đầy: dòng thừa đó là dòng đọc trước, cho biết stream đã hết chưa.
        while !done {
            if cancel.is_cancelled() {
                return Err(cancelled());
            }
            let row = read_row(&mut self.source, cancel, &mut page).await;
            self.first_row_at.get_or_insert_with(Instant::now);
            match row {
                Ok(Some(cells)) if page.is_full() => {
                    self.peeked = Some(Ok(cells));
                    break;
                }
                Ok(Some(cells)) => page.push(cells),
                Ok(None) => {
                    self.finished = true;
                    done = true;
                }
                Err(Fail::Cancelled) => return Err(cancelled()),
                Err(Fail::Server(e)) => {
                    // Lỗi giải mã phía ta (`internal`) thì stream còn dữ liệu, để `abandon` đọc
                    // bỏ; lỗi của server thì câu đã kết thúc.
                    self.finished = e.code != INTERNAL;
                    // Trang đã đầy thì trả trang trước, lỗi báo ở lần fetch sau.
                    if page.is_full() && e.code != CANCELLED {
                        self.peeked = Some(Err(e));
                        break;
                    }
                    return Err(e);
                }
            }
        }
        Ok(page.finish(done))
    }

    /// Bỏ cursor còn dòng: đọc bỏ phần còn lại để connection yên tĩnh trước khi nhận lệnh kế
    /// tiếp. Câu huỷ được (xem `is_cancel_safe`) mà chưa hết trong `QUICK_DRAIN` thì huỷ phía
    /// server rồi đọc tiếp tối đa `CANCEL_DRAIN`; chưa hết (huỷ có thể đã mất) thì đánh dấu
    /// `unsure` cho `ensure_idle` của lệnh kế tiếp. Đọc nhanh trước vì kết quả nhỏ đã nằm sẵn
    /// trong buffer: huỷ lúc đó là thừa, và yêu cầu huỷ tới server sau khi câu đã xong sẽ huỷ
    /// nhầm lệnh kế tiếp.
    async fn abandon(mut self) {
        if self.finished {
            return;
        }
        let Held {
            source,
            cancel: target,
            cancel_safe,
            gate,
            ..
        } = &mut self;
        let mut drain = std::pin::pin!(async {
            match source {
                Source::Binary { stream, .. } => while let Some(Ok(_)) = stream.next().await {},
                Source::Simple { stream } => while let Some(Ok(_)) = stream.next().await {},
            }
        });
        if *cancel_safe {
            if tokio::time::timeout(QUICK_DRAIN, drain.as_mut())
                .await
                .is_ok()
            {
                return;
            }
            target.send().await;
            if tokio::time::timeout(CANCEL_DRAIN, drain).await.is_err() {
                gate.mark_unsure();
            }
            return;
        }
        let _ = tokio::time::timeout(DRAIN_TIMEOUT, drain).await;
    }
}

/// State của actor PostgreSQL: connection (`Session`) và task nền của `tokio-postgres` (task đó mới
/// là thứ đọc/ghi socket).
pub struct PgActor {
    pub session: Session,
    pub conn_task: JoinHandle<()>,
}

/// PostgreSQL hỗ trợ đủ cả 4 lệnh không bắt buộc.
impl Driver for PgActor {
    type Cursor<'a> = Held;
    type RowsCursor<'a> = Held;

    const METHODS: Methods = Methods {
        table_rows: true,
        schema_tree: true,
        table_info: true,
        list_databases: true,
        commit: true,
        schema_metadata: true,
        create_foreign_key: true,
    };

    /// `CancelRequest` chạy trên connection riêng nên có thể tới server SAU khi câu bị huỷ đã
    /// xong và huỷ nhầm câu của lệnh này, hoặc không tới được (lệnh sẽ xếp hàng sau câu cũ).
    /// `Session::ensure_idle` chờ các yêu cầu huỷ đã gửi xong, kiểm bằng câu rỗng rằng câu cũ đã
    /// dừng (gửi lại huỷ khi cần) và trả lỗi nếu quá `RECOVER_TIMEOUT`. Phản hồi `cancelled` của
    /// request cũ đã trả từ trước, nên chỉ lệnh kế tiếp phải đợi. `run` gọi sau `set_running` để
    /// mọi `interrupt` của request trước chắc chắn đã đăng ký vào `gate`.
    /// Request bị huỷ khi đang chờ thì thôi chờ: lệnh bên dưới sẽ trả `cancelled` ngay
    /// (`or_cancel` kiểm huỷ trước), và `s3b_cancel`/Close không phải đợi tới `CANCEL_TIMEOUT`.
    async fn ready(&mut self, cancel: &CancelSignal) -> DbResult<()> {
        self.session.ensure_idle(cancel).await
    }

    async fn execute(
        &mut self,
        sql: &str,
        limits: Limits,
        cancel: &CancelSignal,
        cursor_id: u64,
        running: &Running,
    ) -> (DbResult<Vec<StatementResult>>, Option<Held>) {
        let (res, held) = execute(&mut self.session, sql, limits, cancel, cursor_id, false).await;
        // Gỡ `running` TRƯỚC khi kiểm cờ huỷ: từ đây `cancel` không gửi yêu cầu huỷ nữa.
        running.done();
        drop_if_cancelled(res, held, cancel).await
    }

    async fn table_rows(
        &mut self,
        p: &TableRowsParams,
        cancel: &CancelSignal,
        cursor_id: u64,
        running: &Running,
    ) -> (DbResult<StatementResult>, Option<Held>) {
        let (res, held) = table_rows(&mut self.session, p, cancel, cursor_id).await;
        running.done();
        drop_if_cancelled(res, held, cancel).await
    }

    async fn schema_tree(&mut self, cancel: &CancelSignal) -> DbResult<SchemaTreeResult> {
        schema::schema_tree(&self.session.client, cancel).await
    }

    async fn table_info(
        &mut self,
        p: &TableParams,
        cancel: &CancelSignal,
    ) -> DbResult<TableInfoResult> {
        schema::table_info(&self.session.client, cancel, &p.schema, &p.table).await
    }

    async fn schema_metadata(
        &mut self,
        p: &SchemaMetadataParams,
        cancel: &CancelSignal,
    ) -> DbResult<SchemaMetadataResult> {
        schema::schema_metadata(&self.session.client, cancel, p.schema.as_deref()).await
    }

    async fn list_databases(&mut self, cancel: &CancelSignal) -> DbResult<ListDatabasesResult> {
        schema::list_databases(&self.session.client, cancel).await
    }

    async fn commit(&mut self, p: &CommitParams, cancel: &CancelSignal) -> DbResult<CommitResult> {
        let info = schema::table_info(&self.session.client, cancel, &p.schema, &p.table).await?;
        let planned = commit::plan(
            commit::Dialect::Postgres,
            schema::quote_ident,
            p,
            &info.columns,
        )?;
        commit_planned(&mut self.session.client, &planned, cancel).await
    }

    async fn create_foreign_key(
        &mut self,
        p: &CreateForeignKeyParams,
        cancel: &CancelSignal,
    ) -> DbResult<CreateForeignKeyResult> {
        let sql = foreign_key::build_sql(commit::Dialect::Postgres, p, schema::quote_ident)?;
        if !p.dry_run {
            if cancel.is_cancelled() {
                return Err(cancelled());
            }
            // Không dùng `or_cancel` cho câu ghi: trả `cancelled` ngay thì `ALTER` vẫn có thể lấy
            // được khoá và chạy xong trước khi `CancelRequest` (connection riêng) tới server. Nên
            // sau khi huỷ vẫn chờ server trả lời: lỗi → `cancelled`, thành công → đã tạo thật.
            let mut run = std::pin::pin!(self.session.client.batch_execute(&sql));
            let done = tokio::select! {
                biased;
                done = &mut run => done,
                () = cancel.cancelled() => tokio::time::timeout(super::CANCEL_TIMEOUT, run)
                    .await
                    .map_err(|_| cancelled())?,
            };
            done.map_err(|e| db_error(&e, cancel))?;
        }
        Ok(CreateForeignKeyResult { sql })
    }

    async fn close(self) {
        shutdown(self.session, self.conn_task).await;
    }
}

/// Chạy `planned` trong một transaction: một câu lỗi hoặc không đúng 1 dòng thì rollback và báo
/// `failure`. Mọi tham số gửi dạng TEXT; câu đã `CAST($n AS <kiểu cột>)` nên server tự ép kiểu
/// (giá trị cột số nguyên dạng `2.0` đã đổi thành `2` ở `commit.rs`; kiểu có độ dài cắt chuỗi đã
/// bỏ độ dài ở `commit.rs`, quá dài là failure của câu).
/// Huỷ giữa chừng thì rollback rồi trả `cancelled`.
async fn commit_planned(
    client: &mut Client,
    planned: &[Planned],
    cancel: &CancelSignal,
) -> DbResult<CommitResult> {
    let total = planned.len();
    if total == 0 {
        return Ok(CommitResult::committed(0));
    }
    let tx = or_cancel(cancel, client.transaction()).await?;
    for p in planned {
        let step = match &p.error {
            Some(msg) => Err(DbError::new(SQL_ERROR, msg.clone())),
            None => run_planned(&tx, p, cancel).await,
        };
        let failure = match step {
            Ok(1) => continue,
            Ok(n) => p.failure(commit::row_count_message(n)),
            Err(e) if e.code == CANCELLED => {
                // Huỷ mất thì câu cũ còn chạy và `ROLLBACK` nằm trong hàng đợi connection: không
                // chờ nó, lệnh kế tiếp đi qua `ensure_idle`.
                let _ = tokio::time::timeout(ROLLBACK_WAIT, tx.rollback()).await;
                return Err(e);
            }
            Err(e) => p.failure(e.message),
        };
        let _ = tx.rollback().await;
        return Ok(CommitResult::rolled_back(total, failure));
    }
    or_cancel(cancel, tx.commit()).await?;
    Ok(CommitResult::committed(total))
}

/// Chạy một câu của `commit`, trả số dòng bị ảnh hưởng.
async fn run_planned(
    tx: &tokio_postgres::Transaction<'_>,
    p: &Planned,
    cancel: &CancelSignal,
) -> DbResult<u64> {
    let types = vec![Type::TEXT; p.params.len()];
    let stmt = or_cancel(cancel, tx.prepare_typed(&p.sql, &types)).await?;
    // Kế hoạch của PostgreSQL chỉ sinh `Text`/`Null` (nhị phân đi qua `\x..` + CAST).
    let values: Vec<Option<&str>> = p
        .params
        .iter()
        .map(|v| match v {
            Param::Text(s) => Some(s.as_str()),
            Param::Null | Param::Bytes(_) => None,
        })
        .collect();
    let refs: Vec<&(dyn ToSql + Sync)> = values.iter().map(|v| v as &(dyn ToSql + Sync)).collect();
    or_cancel(cancel, tx.execute(&stmt, &refs)).await
}

/// Đóng connection: thả `Client` (kênh yêu cầu đóng nên connection task gửi `Terminate` rồi
/// tự thoát), chờ một lúc rồi dừng cưỡng bức nếu chưa thoát.
async fn shutdown(session: Session, mut conn_task: JoinHandle<()>) {
    drop(session);
    if tokio::time::timeout(CLOSE_TIMEOUT, &mut conn_task)
        .await
        .is_err()
    {
        conn_task.abort();
    }
}

/// `SELECT * FROM <schema>.<table>` dùng chung đường đọc dòng và cursor với `execute`.
/// Kiểm table tồn tại trước để báo `tableNotFound`; tên được `quote_ident` nên không chèn được SQL.
async fn table_rows(
    session: &mut Session,
    p: &TableRowsParams,
    cancel: &CancelSignal,
    cursor_id: u64,
) -> (DbResult<StatementResult>, Option<Held>) {
    match schema::find_relation(&session.client, cancel, &p.schema, &p.table).await {
        Ok(Some(_)) => {}
        Ok(None) => {
            return (
                Err(DbError::new(TABLE_NOT_FOUND, "table does not exist")),
                None,
            );
        }
        Err(e) => return (Err(e), None),
    }
    let sql = format!(
        "SELECT * FROM {}.{}",
        schema::quote_ident(&p.schema),
        schema::quote_ident(&p.table)
    );
    let limits = Limits::new(p.page_size, p.max_page_bytes);
    let (res, held) = execute(session, &sql, limits, cancel, cursor_id, true).await;
    // Lấy câu đầu tiên; lỗi của câu đó thành lỗi cả request.
    let first = res.and_then(|statements| match statements.into_iter().next() {
        Some(s) => match s.error {
            Some(err) => Err(err),
            None => Ok(s),
        },
        None => Err(DbError::internal("no statement result")),
    });
    (first, held)
}

/// Xử lý race giữa `s3b_cancel` và lúc request vừa đọc xong trang: yêu cầu huỷ đã gửi đi sẽ
/// làm câu còn dòng của cursor lỗi ở lần `fetch` sau (hoặc bị bỏ lỡ). Cờ huỷ đã bật mà còn giữ
/// cursor thì bỏ cursor ngay và trả `cancelled`. Gọi SAU `set_running(id, 0)`.
async fn drop_if_cancelled<T>(
    res: DbResult<T>,
    held: Option<Held>,
    cancel: &CancelSignal,
) -> (DbResult<T>, Option<Held>) {
    match held {
        Some(held) if cancel.is_cancelled() => {
            held.abandon().await;
            (Err(cancelled()), None)
        }
        other => (res, other),
    }
}

/// Không tham số: `query_raw`/`execute_raw` nhận iterator có biết trước độ dài.
fn no_params() -> impl ExactSizeIterator<Item = &'static (dyn tokio_postgres::types::ToSql + Sync)>
{
    std::iter::empty()
}

/// Chạy lần lượt các câu trong `sql`, dừng ở câu lỗi đầu tiên (lỗi từng câu nằm trong
/// `StatementResult.error`, không làm hỏng cả request). Câu cuối có dòng còn dư thì trả cursor
/// để actor giữ; câu có dòng nhưng không phải câu cuối chỉ lấy trang đầu (`truncated`).
///
/// Mỗi câu `prepare` ngay trước khi chạy để thấy thay đổi schema của câu trước; kiểu cột từ đó
/// quyết định đọc nhị phân hay simple query. Lỗi cấp request (`Err`) chỉ dành cho huỷ.
/// `retry_read`: câu là truy vấn đọc do ta tự sinh (`tableRows`) nên `prepare` được thử lại
/// khi dính huỷ muộn (xem `or_cancel_retry`); SQL người dùng không bao giờ thử lại.
async fn execute(
    session: &mut Session,
    sql: &str,
    limits: Limits,
    cancel: &CancelSignal,
    cursor_id: u64,
    retry_read: bool,
) -> (DbResult<Vec<StatementResult>>, Option<Held>) {
    let ranges = split(Dialect::Postgres, sql);
    let last = ranges.len().saturating_sub(1);
    let mut out: Vec<StatementResult> = Vec::with_capacity(ranges.len());
    for (index, range) in ranges.into_iter().enumerate() {
        if cancel.is_cancelled() {
            return (Err(cancelled()), None);
        }
        let text = &sql[range];
        let start = Instant::now();

        // `tokio-postgres` không nói được giao thức COPY và sẽ đóng connection khi server mở
        // COPY, nên báo lỗi ngay thay vì để mất connection.
        if first_words(text).0.eq_ignore_ascii_case("copy") {
            out.push(statement_error(
                index,
                text,
                start,
                "COPY is not supported".to_owned(),
            ));
            return (Ok(out), None);
        }
        let prepared = if retry_read {
            or_cancel_retry(cancel, || session.client.prepare(text)).await
        } else {
            or_cancel(cancel, session.client.prepare(text)).await
        };
        let stmt = match prepared {
            Ok(stmt) => stmt,
            Err(e) if e.code == CANCELLED => return (Err(e), None),
            Err(e) => {
                out.push(statement_error(index, text, start, e.message));
                return (Ok(out), None);
            }
        };
        // Cancel an toàn hay không phụ thuộc trạng thái transaction TRƯỚC câu này.
        let cancel_safe = !session.in_tx && is_cancel_safe(text);
        track_tx(&mut session.in_tx, text);

        // Không có cột: INSERT/UPDATE/DDL... chạy rồi báo số dòng bị ảnh hưởng.
        if stmt.columns().is_empty() {
            match or_cancel(cancel, session.client.execute_raw(&stmt, no_params())).await {
                Ok(n) => out.push(affected_statement(
                    index,
                    text.to_owned(),
                    i64::try_from(n).unwrap_or(i64::MAX),
                    start,
                )),
                Err(e) if e.code == CANCELLED => return (Err(e), None),
                Err(e) => {
                    out.push(statement_error(index, text, start, e.message));
                    return (Ok(out), None);
                }
            }
            continue;
        }

        let columns: Vec<Column> = stmt
            .columns()
            .iter()
            .map(|c| Column {
                name: c.name().to_owned(),
                ty: c.type_().name().to_owned(),
            })
            .collect();
        // Mọi cột trong danh sách thì đọc nhị phân; chỉ một cột ngoài danh sách thì cả câu chạy
        // bằng simple query (Q31=A).
        let decoders: Option<Vec<Decoder>> = stmt
            .columns()
            .iter()
            .map(|c| decoder_for(c.type_()))
            .collect();
        let source = match decoders {
            Some(decoders) => or_cancel(cancel, session.client.query_raw(&stmt, no_params()))
                .await
                .map(|stream| Source::Binary {
                    stream: Box::pin(stream),
                    decoders,
                }),
            None => or_cancel(cancel, session.client.simple_query_raw(text))
                .await
                .map(|stream| Source::Simple {
                    stream: Box::pin(stream),
                }),
        };
        let source = match source {
            Ok(source) => source,
            Err(e) if e.code == CANCELLED => return (Err(e), None),
            Err(e) => {
                out.push(statement_error(index, text, start, e.message));
                return (Ok(out), None);
            }
        };
        let mut held = Held {
            cursor_id,
            source,
            cancel_safe,
            finished: false,
            peeked: None,
            first_row_at: None,
            cancel: session.cancel.clone(),
            gate: session.gate.clone(),
        };

        match held.next_page(limits, cancel).await {
            Ok(page) => {
                let done = page.done;
                let keep = index == last && !done;
                let mut res = rows_statement(
                    index,
                    text.to_owned(),
                    columns,
                    page,
                    keep.then_some(cursor_id),
                    start,
                );
                res.first_row_ms = held.first_row_at.map(|t| millis_between(start, t));
                out.push(res);
                if keep {
                    return (Ok(out), Some(held));
                }
                // Câu không phải cuối còn dòng (kết quả bị cắt): bỏ phần còn lại, rồi chắc
                // connection đã rảnh trước câu kế tiếp.
                held.abandon().await;
                if let Err(e) = session.ensure_idle(cancel).await {
                    out.push(statement_error(index, text, start, e.message));
                    return (Ok(out), None);
                }
            }
            Err(e) if e.code == CANCELLED => {
                held.abandon().await;
                return (Err(e), None);
            }
            Err(e) => {
                held.abandon().await;
                out.push(statement_error(index, text, start, e.message));
                return (Ok(out), None);
            }
        }
    }
    (Ok(out), None)
}

#[cfg(test)]
#[path = "../../../tests/unit/drivers/postgres/actor.rs"]
mod tests;
