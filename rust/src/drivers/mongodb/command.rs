//! Đọc văn bản người dùng gõ thành các lệnh MongoDB (`runCommand`), dạng Extended JSON (Q24 = A).
//!
//! Vị trí trong luồng: `actor::execute` gọi `parse` với trường `sql` của request; mỗi lệnh thành
//! một `Command` rồi được chạy lần lượt bằng `Database::run_raw_command`/`run_raw_cursor_command`
//! của crate `mongodb`. Phần này thuần (không chạm mạng) nên test được riêng.
//!
//! Cú pháp: mỗi lệnh là một document JSON, phần tử đầu tiên là tên lệnh, ví dụ
//! `{"find": "users", "filter": {"age": {"$gt": 30}}}`, hoặc một lời gọi kiểu mongosh như
//! `db.users.find({age: {$gt: 30}}).limit(10)` (do `shell` dịch sang document lệnh). Nhiều lệnh
//! viết liền nhau (cách nhau bằng khoảng trắng, xuống dòng hoặc `;`) thì chạy lần lượt. Giá trị
//! đặc biệt viết theo Extended JSON (`{"$oid": "..."}`, `{"$date": "..."}`,
//! `{"$numberLong": "..."}`, `{"$numberDecimal": "..."}`...) và được đổi thành đúng kiểu BSON.
//! Khoá `"$db"` (tuỳ chọn, chuỗi) chọn database chạy lệnh thay cho database mặc định của
//! connection, ví dụ `{"listDatabases": 1, "$db": "admin"}`; nó bị gỡ khỏi lệnh trước khi gửi.
//!
//! Kiểu số ở đường JSON: số nguyên trơn vừa i32 là Int32 (kể cả số âm), vừa i64 là Int64, có `.`
//! hoặc mũ là Double, từ 2^63 tới 2^64-1 bị từ chối. Đường mongosh theo luật của mongosh (xem
//! `shell`). Giá trị có thẻ Extended JSON hoặc hàm (`NumberLong`...) giữ đúng kiểu ở cả hai đường.
//!
//! Khái niệm Rust xuất hiện ở đây:
//! - `serde_json::Deserializer` + `into_iter`: đọc *một chuỗi* giá trị JSON nối liền nhau từ cùng
//!   một văn bản; `byte_offset` cho biết giá trị vừa đọc kết thúc ở byte nào. Ở đường JSON, giá
//!   trị đọc thành `serde_json::Value` rồi `Bson::try_from` đổi sang BSON (hiểu Extended JSON);
//!   đường mongosh dựng thẳng BSON.
//! - `Document` của `bson` giữ thứ tự khoá như người dùng viết (tên lệnh phải đứng đầu).

use super::shell;
use mongodb::bson::{Bson, Document, RawDocumentBuf, extjson, oid};

/// Loại lệnh, quyết định cách chạy và dựng kết quả (suy ra từ tên lệnh).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    /// `find`: trả cursor, kích thước batch là `batchSize` ở cấp ngoài cùng.
    Find,
    /// `aggregate`, `listCollections`, `listIndexes`: trả cursor, kích thước batch là
    /// `cursor.batchSize`.
    Cursor,
    /// `insert`, `update`, `delete`: kết quả là số document bị ảnh hưởng (`n`).
    Write,
    /// Mọi lệnh khác (`ping`, `count`, `findAndModify`, `listDatabases`...): một dòng chứa cả
    /// document trả lời.
    Plain,
}

/// Một lệnh đã đọc xong.
#[derive(Debug, Clone, PartialEq)]
pub struct Command {
    /// Nội dung lệnh đã cắt khoảng trắng (đưa vào `StatementResult.sql`).
    pub text: String,
    pub kind: Kind,
    /// Database chạy lệnh nếu người dùng đặt `"$db"`; `None` thì dùng database mặc định.
    pub db: Option<String>,
    doc: Document,
}

/// Lệnh `Kind::Plain` chỉ đọc; tên ngoài danh sách coi là có ghi.
const READ_COMMANDS: [&str; 17] = [
    "ping",
    "hello",
    "isMaster",
    "ismaster",
    "buildInfo",
    "count",
    "distinct",
    "explain",
    "listDatabases",
    "dbStats",
    "collStats",
    "dataSize",
    "serverStatus",
    "connectionStatus",
    "hostInfo",
    "currentOp",
    "getParameter",
];

impl Command {
    /// Lệnh chạy xong thì có ghi dữ liệu/schema không.
    pub fn writes(&self) -> bool {
        match self.kind {
            Kind::Write => true,
            Kind::Find => false,
            // `aggregate` kết thúc bằng `$out`/`$merge` ghi kết quả vào collection.
            Kind::Cursor => self
                .doc
                .get_array("pipeline")
                .ok()
                .filter(|_| self.doc.contains_key("aggregate"))
                .and_then(|stages| stages.last()?.as_document())
                .is_some_and(|stage| stage.contains_key("$out") || stage.contains_key("$merge")),
            Kind::Plain => !self
                .doc
                .keys()
                .next()
                .is_some_and(|name| READ_COMMANDS.contains(&name.as_str())),
        }
    }
}

/// Lỗi cú pháp ở một lệnh.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParseError {
    /// Phần văn bản còn lại tính từ lệnh lỗi (đã cắt khoảng trắng), đưa vào `StatementResult.sql`.
    pub text: String,
    /// Mô tả lỗi kèm dòng/cột trong toàn văn bản.
    pub message: String,
}

/// Kết quả đọc cả văn bản: các lệnh đọc được trước chỗ lỗi (nếu có) và lỗi đầu tiên. Lệnh đứng
/// trước chỗ lỗi vẫn chạy (giống SQL: câu 1 chạy rồi câu 2 mới báo lỗi cú pháp), các lệnh sau lỗi
/// không chạy.
#[derive(Debug, Default, PartialEq)]
pub struct Parsed {
    pub commands: Vec<Command>,
    pub error: Option<ParseError>,
}

/// Gợi ý gắn vào mọi lỗi cú pháp, vì người quen mongosh hay gõ `db.users.find()`.
const HINT: &str = "a command is a JSON document such as {\"find\": \"users\"} or a shell call such as db.users.find({})";

/// `$code` kèm `$scope` không phải object: `bson` sẽ nhận `null` hoặc báo lỗi khó hiểu.
pub(super) const SCOPE_NOT_OBJECT: &str = "$scope must be an object";

/// Tách và đọc các lệnh trong `text`. Văn bản rỗng cho `Parsed` rỗng.
pub fn parse(text: &str) -> Parsed {
    let mut commands = Vec::new();
    let mut pos = 0;
    loop {
        // Bỏ khoảng trắng, chú thích và `;` giữa các lệnh.
        let rest = &text[pos..];
        let rest = &rest[shell::trivia(rest, true)..];
        pos = text.len() - rest.len();
        if rest.is_empty() {
            return Parsed {
                commands,
                error: None,
            };
        }
        // Mỗi vòng đọc đúng một lệnh từ chỗ `pos`; ký tự đầu quyết định đường đọc.
        let outcome = if rest.starts_with('{') {
            parse_json(text, pos, rest)
        } else if shell::is_call(rest) {
            parse_shell(text, pos, rest)
        } else {
            Err(invalid(
                text,
                pos,
                "expected a JSON document or a db.<collection>.<method>(...) call",
            ))
        };
        match outcome {
            Ok((command, used)) => {
                commands.push(command);
                pos += used;
            }
            Err(message) => {
                return Parsed {
                    commands,
                    error: Some(ParseError {
                        text: rest.trim().to_owned(),
                        message,
                    }),
                };
            }
        }
    }
}

/// Đọc một document JSON ở đầu `rest` (`rest` bắt đầu tại byte `pos` của `text`). Trả lệnh và số
/// byte đã dùng.
fn parse_json(text: &str, pos: usize, rest: &str) -> Result<(Command, usize), String> {
    let mut stream = serde_json::Deserializer::from_str(rest).into_iter::<serde_json::Value>();
    match stream.next() {
        Some(Ok(value)) => {
            let doc = to_document(value).map_err(|reason| invalid(text, pos, &reason))?;
            finish(text, pos, rest, doc, stream.byte_offset())
        }
        Some(Err(e)) => Err(syntax_message(text, pos, &e)),
        // `rest` bắt đầu bằng `{` nên luôn có giá trị hoặc lỗi.
        None => Err(invalid(text, pos, "empty command")),
    }
}

/// Dịch một lệnh `db.<collection>.<method>(...)` ở đầu `rest`.
fn parse_shell(text: &str, pos: usize, rest: &str) -> Result<(Command, usize), String> {
    let (doc, used) =
        shell::parse_one(rest).map_err(|e| invalid(text, pos + e.offset, &e.reason))?;
    finish(text, pos, rest, doc, used)
}

/// Dựng `Command` từ document đã đọc (`rest[..used]`), lỗi kèm vị trí đầu lệnh.
fn finish(
    text: &str,
    pos: usize,
    rest: &str,
    doc: Document,
    used: usize,
) -> Result<(Command, usize), String> {
    build(rest[..used].trim(), doc)
        .map(|c| (c, used))
        .map_err(|reason| invalid(text, pos, &reason))
}

/// Đổi giá trị Extended JSON (đường JSON) thành document BSON. `Bson::try_from` cho số nguyên
/// vừa i32 kiểu Int32 (kể cả số âm), vừa i64 kiểu Int64, còn lại Double.
fn to_document(value: serde_json::Value) -> Result<Document, String> {
    // `try_from` sẽ đổi số trong 2^63..2^64-1 thành Double; từ chối như trước nay.
    fn check(v: &serde_json::Value) -> Result<(), String> {
        match v {
            serde_json::Value::Number(n) if n.is_u64() && n.as_i64().is_none() => {
                Err(format!("cannot represent {n} as a 64-bit signed integer"))
            }
            serde_json::Value::Array(items) => items.iter().try_for_each(check),
            serde_json::Value::Object(map) => {
                if map.contains_key("$code") && map.get("$scope").is_some_and(|s| !s.is_object()) {
                    return Err(SCOPE_NOT_OBJECT.to_owned());
                }
                map.values().try_for_each(check)
            }
            _ => Ok(()),
        }
    }
    check(&value)?;
    match Bson::try_from(value) {
        Ok(Bson::Document(doc)) => Ok(doc),
        Ok(_) => Err("a command must be a document, not an extended JSON value".to_owned()),
        Err(e) => Err(extjson_error(&e)),
    }
}

/// Câu lỗi đổi Extended JSON. `bson` đọc chuỗi hex của ObjectId theo byte nên gặp chữ nhiều byte
/// thì in ra một ký tự không có trong chuỗi; lấy lại ký tự thật tại `index`.
pub(super) fn extjson_error(e: &extjson::de::Error) -> String {
    if let extjson::de::Error::InvalidObjectId(oid::Error::InvalidHexStringCharacter {
        index,
        hex,
        ..
    }) = e
        && let Some(c) = hex.get(*index..).and_then(|rest| rest.chars().next())
    {
        return format!(
            "invalid character '{c}' was found at index {index} in the provided hex string: \"{hex}\""
        );
    }
    e.to_string()
}

/// Dựng `Command` từ document đã đọc: gỡ `$db`, xác định tên lệnh và loại.
fn build(text: &str, mut doc: Document) -> Result<Command, String> {
    let db = match doc.remove("$db") {
        None => None,
        Some(Bson::String(name)) if !name.is_empty() => Some(name),
        Some(_) => return Err("\"$db\" must be a non-empty string".to_owned()),
    };
    let Some(name) = doc.keys().next() else {
        return Err("empty command".to_owned());
    };
    let kind = match name.as_str() {
        "find" => Kind::Find,
        "aggregate" | "listCollections" | "listIndexes" => Kind::Cursor,
        "insert" | "update" | "delete" => Kind::Write,
        _ => Kind::Plain,
    };
    Ok(Command {
        text: text.to_owned(),
        kind,
        db,
        doc,
    })
}

/// Dòng và cột (từ 1; cột đếm theo byte) của byte `byte` trong `text`. `byte` phải là ranh giới
/// ký tự.
fn line_col(text: &str, byte: usize) -> (usize, usize) {
    let before = &text[..byte];
    let line = before.matches('\n').count() + 1;
    let column = before.len() - before.rfind('\n').map_or(0, |i| i + 1) + 1;
    (line, column)
}

/// Thông báo lỗi đọc lệnh tại byte `byte` của `text`.
fn invalid(text: &str, byte: usize, reason: &str) -> String {
    let (line, column) = line_col(text, byte);
    format!("invalid command: {reason} at line {line} column {column} ({HINT})")
}

/// Thông báo lỗi cú pháp của `serde_json` với dòng/cột tính trong *toàn văn bản* (`serde_json`
/// chỉ biết phần văn bản bắt đầu từ lệnh đang đọc, tại byte `pos`).
fn syntax_message(text: &str, pos: usize, e: &serde_json::Error) -> String {
    let full = e.to_string();
    // `serde_json` luôn kết thúc thông báo bằng " at line N column M": bỏ đi để thay bằng vị trí
    // tuyệt đối.
    let reason = full
        .rsplit_once(" at line ")
        .map_or(full.as_str(), |(r, _)| r);
    let (base_line, base_col) = line_col(text, pos);
    let (line, column) = if e.line() <= 1 {
        (base_line, base_col + e.column().saturating_sub(1))
    } else {
        (base_line + e.line() - 1, e.column())
    };
    format!("invalid command: {reason} at line {line} column {column} ({HINT})")
}

impl Command {
    /// Document lệnh dạng BSON thô để gửi đi. Lệnh trả cursor mà người dùng chưa đặt kích thước
    /// batch thì thêm `page_size` (batch đầu của server mặc định chỉ 101 document nên một trang
    /// 10.000 dòng cần ~100 vòng `getMore`); người dùng đã đặt thì giữ nguyên.
    pub fn to_raw(&mut self, page_size: usize) -> Result<RawDocumentBuf, String> {
        let size = i64::try_from(page_size).unwrap_or(i64::MAX);
        match self.kind {
            Kind::Find => {
                if !self.doc.contains_key("batchSize") {
                    self.doc.insert("batchSize", size);
                }
            }
            Kind::Cursor => match self.doc.get_mut("cursor") {
                None => {
                    let mut cursor = Document::new();
                    cursor.insert("batchSize", size);
                    self.doc.insert("cursor", cursor);
                }
                Some(Bson::Document(cursor)) => {
                    if !cursor.contains_key("batchSize") {
                        cursor.insert("batchSize", size);
                    }
                }
                // `cursor` không phải document: để server báo lỗi đúng chỗ.
                Some(_) => {}
            },
            Kind::Write | Kind::Plain => {}
        }
        RawDocumentBuf::try_from(&self.doc).map_err(|e| format!("cannot encode command: {e}"))
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/drivers/mongodb/command.rs"]
mod tests;
