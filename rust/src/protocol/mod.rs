//! Kiểu JSON trao đổi với Go (field camelCase) và mã lỗi ổn định.
//!
//! Vị trí trong luồng: `dispatch` parse `params` của request thành các kiểu `*Params` ở đây,
//! driver trả các kiểu `*Result`, rồi `ok_response`/`error_response` đóng gói thành JSON.
//!
//! Khái niệm Rust: `#[derive(Deserialize)]`/`#[derive(Serialize)]` (thư viện serde) tự sinh code
//! đọc/ghi JSON cho struct, giống `json` tag của Go. `rename_all = "camelCase"` đổi tên field
//! `conn_id` (snake_case của Rust) thành `connId` trong JSON.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

// Phần dùng chung với `s3b_file.dll` nằm ở crate `s3b_ffi`; đổi tên lại để đường dẫn cũ không đổi.
pub use s3b_ffi::{
    ApiError as DbError, ApiResult as DbResult, INTERNAL, INVALID_REQUEST, Request, error_response,
    ok_response,
};

// Mã lỗi ổn định trả cho Go; Go map sang message `DBE<NNN>`.
pub const OPEN_FAILED: &str = "openFailed";
pub const NOT_A_DATABASE: &str = "notADatabase";
pub const CONN_NOT_FOUND: &str = "connNotFound";
pub const CURSOR_NOT_FOUND: &str = "cursorNotFound";
pub const SQL_ERROR: &str = "sqlError";
pub const TABLE_NOT_FOUND: &str = "tableNotFound";
pub const CANCELLED: &str = "cancelled";
/// Câu của script chưa được gửi đi vì script bị huỷ.
pub const NOT_RUN: &str = "notRun";
pub const READ_ONLY: &str = "readOnly";

// ---- Tham số ----

/// Chế độ TLS của `open` cho driver mạng (theo `sslmode` của libpq); SQLite bỏ qua.
/// `kebab-case` biến `VerifyCa` thành `"verify-ca"` trong JSON; giá trị lạ làm parse lỗi
/// (`invalidRequest`). `Default` cho `Disable` để vắng `tls` nghĩa là không mã hoá.
#[derive(Deserialize, Debug, Default, Clone, Copy, PartialEq, Eq, Hash)]
#[serde(rename_all = "kebab-case")]
pub enum TlsMode {
    /// Không TLS.
    #[default]
    Disable,
    /// Thử không TLS trước, server bắt buộc TLS thì nối TLS (không kiểm cert).
    Allow,
    /// Thử TLS trước, không được thì nối thường (không kiểm cert).
    Prefer,
    /// Bắt buộc TLS, không kiểm cert.
    Require,
    /// Bắt buộc TLS, kiểm chuỗi CA nhưng không kiểm hostname.
    VerifyCa,
    /// Bắt buộc TLS, kiểm chuỗi CA và hostname.
    VerifyFull,
}

/// Cấu hình TLS trong `open`: `{"mode": "...", "caFile": "..."}`.
#[derive(Deserialize, Debug, Default, Clone, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct TlsParams {
    /// Chế độ TLS; vắng thì `disable`.
    #[serde(default)]
    pub mode: TlsMode,
    /// File PEM chứa CA tin cậy; vắng thì dùng kho chứng chỉ của Windows.
    #[serde(default)]
    pub ca_file: Option<String>,
}

/// Params của `open`: mở một file database (SQLite) hoặc kết nối tới server (driver mạng).
/// Mọi field ngoài `driver` đều tuỳ chọn (`default`) vì mỗi driver dùng một tập khác nhau; không
/// derive `Debug` để mật khẩu không vô tình bị in ra log.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenParams {
    /// Loại database: `sqlite`, `postgres`, `mysql`, `mariadb`, `sqlserver`, `mongodb`, `redis`.
    pub driver: String,
    /// Đường dẫn file database (chỉ SQLite).
    #[serde(default)]
    pub path: Option<String>,
    /// Mở chỉ đọc (chỉ SQLite); vắng trong JSON thì là `false`.
    #[serde(default)]
    pub read_only: bool,
    /// Địa chỉ server (driver mạng).
    #[serde(default)]
    pub host: Option<String>,
    /// Cổng server; vắng thì driver dùng cổng mặc định của nó.
    #[serde(default)]
    pub port: Option<u16>,
    /// Tên database mặc định (Redis: số DB).
    #[serde(default)]
    pub database: Option<String>,
    /// Tên đăng nhập.
    #[serde(default)]
    pub username: Option<String>,
    /// Mật khẩu; chỉ nằm trong RAM, không được ghi vào log hay message lỗi.
    #[serde(default)]
    pub password: Option<String>,
    /// Cấu hình TLS cho driver mạng.
    #[serde(default)]
    pub tls: TlsParams,
}

/// Params chỉ cần `connId` (`close`, `schemaTree`).
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnParams {
    pub conn_id: u64,
}

/// Params của `execute`: chạy một hoặc nhiều câu SQL.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExecuteParams {
    pub conn_id: u64,
    pub sql: String,
    /// Số dòng tối đa mỗi trang.
    pub page_size: usize,
    /// Dừng đọc trang khi tổng byte chuỗi vượt mức này (luôn có ít nhất 1 dòng).
    pub max_page_bytes: usize,
}

/// Params của `fetch`: lấy trang tiếp theo của một cursor đang mở.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FetchParams {
    pub conn_id: u64,
    pub cursor_id: u64,
    pub page_size: usize,
    pub max_page_bytes: usize,
}

/// Params của `tableInfo`: chỉ ra một table/view theo schema và tên.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TableParams {
    pub conn_id: u64,
    pub schema: String,
    pub table: String,
}

/// Params của `tableRows`: đọc dòng của một table/view theo trang.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TableRowsParams {
    pub conn_id: u64,
    pub schema: String,
    pub table: String,
    pub page_size: usize,
    pub max_page_bytes: usize,
}

/// Một dòng cần sửa của `commit`. `original` và `changes` theo `columns` của request.
#[derive(Deserialize)]
pub struct RowUpdate {
    /// Giá trị gốc từng cột (theo thứ tự `columns`); `None` = NULL.
    pub original: Vec<Option<String>>,
    /// Cột bị sửa -> giá trị mới (`None` = NULL).
    pub changes: HashMap<String, Option<String>>,
}

/// Một dòng cần xoá của `commit`.
#[derive(Deserialize)]
pub struct RowDelete {
    pub original: Vec<Option<String>>,
}

/// Params của `commit`: ghi các thay đổi của tab Data xuống một table trong một transaction.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CommitParams {
    pub conn_id: u64,
    pub schema: String,
    pub table: String,
    /// Cột mà `original`, `inserts` tham chiếu (theo thứ tự).
    pub columns: Vec<String>,
    #[serde(default)]
    pub updates: Vec<RowUpdate>,
    /// Dòng mới theo thứ tự thêm; `None` = NULL (cột dùng DEFAULT của DB).
    #[serde(default)]
    pub inserts: Vec<Vec<Option<String>>>,
    #[serde(default)]
    pub deletes: Vec<RowDelete>,
}

/// Params của `schemaMetadata`: `schema` `None` = cả database.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SchemaMetadataParams {
    pub conn_id: u64,
    #[serde(default)]
    pub schema: Option<String>,
}

/// Params của `createForeignKey`: thêm khoá ngoại `table.column` -> `refTable.refColumn`.
/// `dryRun` true: chỉ dựng câu, không gửi tới database.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateForeignKeyParams {
    pub conn_id: u64,
    pub schema: String,
    pub table: String,
    pub column: String,
    pub ref_schema: String,
    pub ref_table: String,
    pub ref_column: String,
    pub name: String,
    pub on_delete: String,
    pub on_update: String,
    #[serde(default)]
    pub dry_run: bool,
}

// ---- Kết quả ----

/// Kết quả `createForeignKey`: câu đã dựng (và đã chạy khi không phải `dryRun`).
#[derive(Serialize, Debug, PartialEq, Eq)]
pub struct CreateForeignKeyResult {
    pub sql: String,
}

/// Kết quả `open`: id connection để dùng cho các request sau.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenResult {
    pub conn_id: u64,
}

/// Kết quả rỗng `{}` (ví dụ `close`).
#[derive(Serialize)]
pub struct Empty {}

/// Một cột của kết quả.
#[derive(Serialize)]
pub struct Column {
    pub name: String,
    /// Kiểu khai báo của cột; đặt tên `ty` vì `type` là từ khoá Rust, JSON vẫn là `type`.
    #[serde(rename = "type")]
    pub ty: String,
}

/// Kết quả của một câu SQL trong `execute`. Field `Option` là `None` thì không xuất hiện
/// trong JSON (`skip_serializing_if`), nên chỉ có field hợp với `kind`.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StatementResult {
    /// Thứ tự câu trong request (từ 0).
    pub index: usize,
    /// Nội dung câu đã cắt khoảng trắng.
    pub sql: String,
    /// `rows` hoặc `affected`.
    pub kind: &'static str,
    /// Cột kết quả (chỉ khi `kind = rows`).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub columns: Option<Vec<Column>>,
    /// Trang dòng đầu tiên; mỗi ô là chuỗi, `None` = NULL.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rows: Option<Vec<Vec<Option<String>>>>,
    /// Có khi còn dòng và actor đang giữ cursor để `fetch` tiếp.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cursor_id: Option<u64>,
    /// `true` khi đã hết dòng.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub done: Option<bool>,
    /// `true` khi còn dòng nhưng bị bỏ vì không phải câu cuối (không giữ cursor).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub truncated: Option<bool>,
    /// Số dòng bị thay đổi (chỉ khi `kind = affected`).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rows_affected: Option<i64>,
    /// Thời gian chạy câu, mili giây.
    pub elapsed_ms: u64,
    /// Từ lúc gửi câu tới khi có dòng đầu (server + mạng), mili giây; chỉ driver mạng điền.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub first_row_ms: Option<u64>,
    /// Chỉ khi bật feature `bench-timing`: tổng thời gian chờ driver trả dòng kế tiếp.
    #[cfg(feature = "bench-timing")]
    #[serde(skip_serializing_if = "Option::is_none")]
    pub read_ms: Option<u64>,
    /// Chỉ khi bật feature `bench-timing`: tổng thời gian đổi ô sang chuỗi và dựng trang.
    #[cfg(feature = "bench-timing")]
    #[serde(skip_serializing_if = "Option::is_none")]
    pub convert_ms: Option<u64>,
    /// Lỗi của riêng câu này; các câu sau không chạy.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<DbError>,
}

/// Kết quả `execute`: một phần tử cho mỗi câu đã chạy.
#[derive(Serialize)]
pub struct ExecuteResult {
    pub statements: Vec<StatementResult>,
    /// Script đã ghi (và commit) gì đó, kể cả khi bị huỷ sau đó.
    pub wrote: bool,
}

/// Kết quả `fetch`: trang dòng tiếp theo; `done` khi cursor hết dòng.
#[derive(Serialize)]
pub struct FetchResult {
    pub rows: Vec<Vec<Option<String>>>,
    pub done: bool,
}

/// Thay đổi làm `commit` dừng.
#[derive(Serialize, Debug, PartialEq, Eq)]
pub struct CommitFailure {
    /// `update`, `insert`, `delete` hoặc `cancelled`.
    pub kind: &'static str,
    /// Giá trị nhận diện dòng (cột khoá hoặc cột đã nhập), ≤ 200 ký tự.
    pub key: String,
    pub message: String,
}

/// Kết quả `commit`. Có `failure` thì transaction đã rollback (`applied` = 0).
#[derive(Serialize, Debug, PartialEq, Eq)]
pub struct CommitResult {
    pub applied: usize,
    pub total: usize,
    /// `false` chỉ với MongoDB standalone (không có transaction).
    pub transaction: bool,
    pub failure: Option<CommitFailure>,
}

/// Index hoặc trigger kèm tên table mà nó thuộc về.
#[derive(Serialize)]
pub struct NamedOn {
    pub name: String,
    pub table: String,
}

/// Một schema (SQLite chỉ có `main`) và các đối tượng bên trong, cho cây đối tượng.
#[derive(Serialize)]
pub struct SchemaNode {
    pub name: String,
    pub tables: Vec<String>,
    pub views: Vec<String>,
    pub indexes: Vec<NamedOn>,
    pub triggers: Vec<NamedOn>,
}

/// Kết quả `listDatabases`: tên các database của server (đã sắp theo tên).
#[derive(Serialize)]
pub struct ListDatabasesResult {
    pub databases: Vec<String>,
}

/// Kết quả `schemaTree`.
#[derive(Serialize)]
pub struct SchemaTreeResult {
    pub schemas: Vec<SchemaNode>,
}

/// Một cột trong `schemaMetadata`.
#[derive(Serialize, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MetaColumn {
    pub name: String,
    #[serde(rename = "type")]
    pub ty: String,
    pub not_null: bool,
    /// Vị trí trong khoá chính (1-based), 0 nếu không thuộc khoá chính.
    pub pk: i64,
}

/// Một khoá ngoại trong `schemaMetadata`; `columns` và `ref_columns` cùng thứ tự cặp cột.
#[derive(Serialize, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MetaForeignKey {
    pub name: String,
    pub columns: Vec<String>,
    pub ref_schema: String,
    pub ref_table: String,
    pub ref_columns: Vec<String>,
}

/// Một table/view trong `schemaMetadata`.
#[derive(Serialize, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MetaTable {
    pub name: String,
    pub view: bool,
    pub columns: Vec<MetaColumn>,
    pub foreign_keys: Vec<MetaForeignKey>,
}

/// Một schema có ít nhất một table/view.
#[derive(Serialize, Debug, PartialEq, Eq)]
pub struct MetaSchema {
    pub name: String,
    pub tables: Vec<MetaTable>,
}

/// Một lệnh Redis (từ `COMMAND DOCS`).
#[derive(Serialize, Debug, PartialEq, Eq)]
pub struct CommandDoc {
    pub name: String,
    pub syntax: String,
    pub summary: String,
    pub group: String,
}

/// Kết quả `schemaMetadata`. `commands` chỉ Redis (`None` -> `null`).
#[derive(Serialize, Debug, PartialEq, Eq)]
pub struct SchemaMetadataResult {
    pub schemas: Vec<MetaSchema>,
    pub commands: Option<Vec<CommandDoc>>,
}

/// Kết quả `tableStats` (params giống `schemaMetadata`), sắp theo schema rồi tên bảng.
#[derive(Serialize)]
pub struct TableStatsResult {
    pub tables: Vec<TableStat>,
}

/// Số ước lượng của một bảng/collection, lấy từ catalog; `None` = server không cho biết.
#[derive(Serialize)]
pub struct TableStat {
    pub schema: String,
    pub name: String,
    pub rows: Option<u64>,
    pub bytes: Option<u64>,
    pub comment: Option<String>,
}

/// Kết quả `countRows` (params giống `tableInfo`): số dòng đếm chính xác.
#[derive(Serialize)]
pub struct CountRowsResult {
    pub count: u64,
}

/// Thông tin chi tiết một cột của table (lấy từ `pragma_table_xinfo`).
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ColumnInfo {
    pub cid: i64,
    pub name: String,
    #[serde(rename = "type")]
    pub ty: String,
    pub not_null: bool,
    pub default_value: Option<String>,
    /// Vị trí trong khoá chính (1-based), 0 nếu không thuộc khoá chính.
    pub pk: i64,
}

/// Thông tin một index; `origin` là `c` (CREATE INDEX), `u` (UNIQUE) hoặc `pk`.
#[derive(Serialize)]
pub struct IndexInfo {
    pub name: String,
    pub unique: bool,
    pub origin: String,
    pub partial: bool,
    pub columns: Vec<String>,
}

/// Một ràng buộc: PRIMARY KEY, UNIQUE hoặc CHECK.
#[derive(Serialize)]
pub struct ConstraintInfo {
    pub kind: &'static str,
    pub name: Option<String>,
    pub columns: Vec<String>,
    pub expression: Option<String>,
}

/// Một khoá ngoại; khoá nhiều cột gom vào cùng `id`.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ForeignKeyInfo {
    pub id: i64,
    pub columns: Vec<String>,
    pub ref_table: String,
    pub ref_columns: Vec<String>,
    pub on_update: String,
    pub on_delete: String,
}

/// Kết quả `tableInfo`: cấu trúc đầy đủ của table/view.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TableInfoResult {
    pub columns: Vec<ColumnInfo>,
    pub indexes: Vec<IndexInfo>,
    pub constraints: Vec<ConstraintInfo>,
    pub foreign_keys: Vec<ForeignKeyInfo>,
    pub ddl: Option<String>,
}

#[cfg(test)]
#[path = "../../tests/unit/protocol/mod.rs"]
mod tests;
