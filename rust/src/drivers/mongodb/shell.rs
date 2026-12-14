//! Dịch một lệnh kiểu mongosh (`db.users.find({age: {$gt: 30}}).sort({name: 1}).limit(10)`) thành
//! document lệnh `runCommand` dạng Extended JSON v2 canonical (`serde_json::Value`).
//!
//! Vị trí trong luồng: `command::parse` gọi `parse_one` khi lệnh bắt đầu bằng `db.`; document trả
//! về được `Bson::try_from` đổi thành BSON rồi đi tiếp như một lệnh JSON. File này thuần (không
//! chạm mạng) nên test được riêng.
//!
//! Literal đối số theo cú pháp JavaScript: khoá không nháy (`{a: 1}`), nháy đơn hoặc kép, dấu phẩy
//! cuối, chú thích `//` và `/* */`, regex `/p/i`, và các hàm `ObjectId`, `ISODate`, `NumberLong`...
//! Số theo luật của mongosh: giá trị nguyên vừa i32 (không phải `-0`) là Int32, còn lại là Double
//! (kể cả `3000000000`; muốn Int64 viết `NumberLong(...)`). Object người dùng viết dạng Extended
//! JSON (`{"$oid": "..."}`, `{$numberLong: "5"}`) giữ nguyên để `Bson::try_from` đổi kiểu; dán
//! document từ chế độ JSON thì số trơn cũng theo luật trên (Int64 lớn thành Double).
//!
//! Khái niệm Rust xuất hiện ở đây:
//! - Parser đệ quy xuống (recursive descent): mỗi hàm `value`/`object`/`array` đọc một mảnh cú
//!   pháp rồi tiến `pos`; độ sâu bị giới hạn để văn bản lồng sâu không làm tràn stack.
//! - `serde_json::Map` ở đây giữ thứ tự khoá như người dùng gõ (tên lệnh phải đứng đầu).

use mongodb::bson::DateTime;
use mongodb::bson::oid::ObjectId;
use serde_json::{Map, Value, json};

/// Độ sâu lồng tối đa, bằng giới hạn của `serde_json`.
const MAX_DEPTH: usize = 128;

/// Method của collection (`db.<c>.<method>`).
const COLLECTION_METHODS: [&str; 14] = [
    "find",
    "findOne",
    "aggregate",
    "countDocuments",
    "estimatedDocumentCount",
    "distinct",
    "insertOne",
    "insertMany",
    "updateOne",
    "updateMany",
    "replaceOne",
    "deleteOne",
    "deleteMany",
    "drop",
];
/// Method của database (`db.<method>`).
const DB_METHODS: [&str; 4] = [
    "runCommand",
    "getCollectionNames",
    "createCollection",
    "dropDatabase",
];
/// Method nối sau `find()`.
const CURSOR_METHODS: [&str; 5] = ["sort", "limit", "skip", "projection", "batchSize"];

/// Lỗi cú pháp: vị trí byte (tính từ đầu văn bản đưa vào `parse_one`) và lý do.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ShellError {
    pub offset: usize,
    pub reason: String,
}

type Res<T> = Result<T, ShellError>;

/// Lệnh bắt đầu bằng `db` rồi tới `.` (cho phép khoảng trắng giữa) thì là lệnh mongosh.
pub fn is_call(text: &str) -> bool {
    text.strip_prefix("db")
        .is_some_and(|r| r[trivia(r, false)..].starts_with('.'))
}

/// Độ dài phần đầu `s` gồm khoảng trắng, chú thích `//`, `/* */` và (nếu `semicolons`) dấu `;`.
/// Chú thích `/*` không đóng thì dừng tại nó. `command::parse` dùng để bỏ phần giữa các lệnh.
pub fn trivia(s: &str, semicolons: bool) -> usize {
    let mut rest = s;
    loop {
        rest = rest.trim_start_matches(|c: char| c.is_whitespace() || (semicolons && c == ';'));
        if rest.starts_with("//") {
            rest = rest.find('\n').map_or("", |i| &rest[i..]);
        } else if let Some(body) = rest.strip_prefix("/*") {
            match body.find("*/") {
                Some(i) => rest = &body[i + 2..],
                None => break,
            }
        } else {
            break;
        }
    }
    s.len() - rest.len()
}

/// Đọc một lệnh mongosh ở đầu `text` (đã qua `is_call`). Trả document lệnh `runCommand` và số
/// byte đã dùng (hết `)` cuối của chuỗi gọi).
pub fn parse_one(text: &str) -> Res<(Value, usize)> {
    let mut p = Parser {
        s: text,
        pos: "db".len(),
        depth: 0,
    };
    let command = p.command()?;
    Ok((command, p.pos))
}

/// Một lời gọi `name(args)`.
struct Call {
    name: String,
    /// Vị trí tên.
    at: usize,
    /// Vị trí dấu `(`: nơi báo lỗi đối số.
    paren: usize,
    args: Vec<Value>,
}

/// Một lời gọi nối sau `find()`; `dot` là vị trí dấu `.` trước nó.
struct Chain {
    call: Call,
    dot: usize,
}

struct Parser<'a> {
    s: &'a str,
    pos: usize,
    depth: usize,
}

impl<'a> Parser<'a> {
    fn err<T>(&self, offset: usize, reason: impl Into<String>) -> Res<T> {
        Err(ShellError {
            offset,
            reason: reason.into(),
        })
    }

    fn peek(&self) -> Option<char> {
        self.s[self.pos..].chars().next()
    }

    fn skip_ws(&mut self) {
        self.pos += trivia(&self.s[self.pos..], false);
    }

    /// Lỗi "gặp ký tự không mong đợi": hết văn bản thì báo tại cuối văn bản.
    fn unexpected<T>(&self, expected: &str) -> Res<T> {
        match self.peek() {
            None => self.err(
                self.s.len(),
                format!("unexpected end of input, expected {expected}"),
            ),
            Some(c) => self.err(self.pos, format!("unexpected '{c}', expected {expected}")),
        }
    }

    /// Ăn `c` (sau khoảng trắng) hoặc báo lỗi.
    fn eat(&mut self, c: char) -> Res<()> {
        self.skip_ws();
        if self.peek() == Some(c) {
            self.pos += c.len_utf8();
            Ok(())
        } else {
            self.unexpected(&format!("'{c}'"))
        }
    }

    /// Định danh `[A-Za-z_$][A-Za-z0-9_$]*` tại `pos`.
    fn ident(&mut self) -> Option<&'a str> {
        let rest = &self.s[self.pos..];
        let is_start = |c: char| c.is_ascii_alphabetic() || c == '_' || c == '$';
        if !rest.starts_with(is_start) {
            return None;
        }
        let len = rest
            .find(|c: char| !(is_start(c) || c.is_ascii_digit()))
            .unwrap_or(rest.len());
        self.pos += len;
        Some(&rest[..len])
    }

    // ---- lệnh ----

    /// `db.<tên>.<tên>...method(args)` + chuỗi `.sort(...)`...
    fn command(&mut self) -> Res<Value> {
        let mut coll: Vec<String> = Vec::new();
        let call = loop {
            self.eat('.')?;
            self.skip_ws();
            let at = self.pos;
            let Some(name) = self.ident() else {
                return self.unexpected("a collection or method name");
            };
            self.skip_ws();
            if self.peek() != Some('(') {
                coll.push(name.to_owned());
                continue;
            }
            // `db.getCollection("c")` thay cho `db.c`.
            // Chỉ ngay sau `db`: `db.x.getCollection('y')` không bỏ im lặng phần `x`.
            if name == "getCollection" && coll.is_empty() {
                let mut call = self.call(name, at)?;
                if let (1, Some(Value::String(c))) = (call.args.len(), call.args.pop()) {
                    coll = vec![c];
                    continue;
                }
                return self.err(call.paren, "getCollection: expected a collection name");
            }
            let known = if coll.is_empty() {
                DB_METHODS.contains(&name)
            } else {
                COLLECTION_METHODS.contains(&name)
            };
            if !known {
                return self.unsupported(name, at, coll.is_empty());
            }
            break self.call(name, at)?;
        };

        let mut chain = Vec::new();
        loop {
            let before = self.pos;
            self.skip_ws();
            let dot = self.pos;
            if self.peek() != Some('.') {
                self.pos = before;
                break;
            }
            self.pos += 1;
            self.skip_ws();
            let at = self.pos;
            let Some(name) = self.ident() else {
                return self.unexpected("a method name");
            };
            if call.name != "find" {
                return self.err(dot, format!(".{name}() is only supported after find()"));
            }
            if !CURSOR_METHODS.contains(&name) {
                return self.err(
                    at,
                    format!(
                        "unsupported method {name}; supported after find(): {}",
                        CURSOR_METHODS.join(", ")
                    ),
                );
            }
            self.skip_ws();
            chain.push(Chain {
                call: self.call(name, at)?,
                dot,
            });
        }
        translate((!coll.is_empty()).then(|| coll.join(".")), call, chain)
    }

    fn unsupported<T>(&self, name: &str, at: usize, db_level: bool) -> Res<T> {
        let hint = if db_level && COLLECTION_METHODS.contains(&name) {
            format!("{name} needs a collection: db.<collection>.{name}(...)")
        } else {
            format!(
                "unsupported method {name}; supported: {}",
                COLLECTION_METHODS.join(", ")
            )
        };
        self.err(at, hint)
    }

    /// Đọc `(arg, arg, ...)` (dấu `(` đang ở `pos` sau khoảng trắng).
    fn call(&mut self, name: &str, at: usize) -> Res<Call> {
        // Tự kiểm `(` để thiếu dấu (`.sort` cuối văn bản) báo lỗi thay vì vượt `pos` qua cuối chuỗi.
        self.skip_ws();
        let paren = self.pos;
        self.eat('(')?;
        let mut args = Vec::new();
        loop {
            self.skip_ws();
            if self.peek() == Some(')') {
                self.pos += 1;
                break;
            }
            args.push(self.value()?);
            self.skip_ws();
            match self.peek() {
                Some(',') => self.pos += 1,
                Some(')') => {}
                _ => return self.unexpected("',' or ')'"),
            }
        }
        Ok(Call {
            name: name.to_owned(),
            at,
            paren,
            args,
        })
    }

    // ---- literal ----

    fn value(&mut self) -> Res<Value> {
        self.skip_ws();
        if self.depth >= MAX_DEPTH {
            return self.err(self.pos, "recursion limit exceeded");
        }
        self.depth += 1;
        let v = self.value_inner();
        self.depth -= 1;
        v
    }

    fn value_inner(&mut self) -> Res<Value> {
        match self.peek() {
            Some('{') => self.object(),
            Some('[') => self.array(),
            Some(q @ ('\'' | '"')) => Ok(Value::String(self.string(q)?)),
            Some('/') => self.regex(),
            Some(c) if c.is_ascii_digit() || matches!(c, '-' | '+' | '.') => self.number(),
            Some(c) if c.is_ascii_alphabetic() || c == '_' || c == '$' => self.word(),
            _ => self.unexpected("a value"),
        }
    }

    fn object(&mut self) -> Res<Value> {
        self.pos += 1;
        let mut map = Map::new();
        loop {
            self.skip_ws();
            let key = match self.peek() {
                Some('}') => {
                    self.pos += 1;
                    plain_tag_numbers(&mut map);
                    return Ok(Value::Object(map));
                }
                Some(q @ ('\'' | '"')) => self.string(q)?,
                _ => match self.ident() {
                    Some(k) => k.to_owned(),
                    None => return self.unexpected("a property name or '}'"),
                },
            };
            self.eat(':')?;
            let v = self.value()?;
            map.insert(key, v);
            self.skip_ws();
            match self.peek() {
                Some(',') => self.pos += 1,
                Some('}') => {}
                _ => return self.unexpected("',' or '}'"),
            }
        }
    }

    fn array(&mut self) -> Res<Value> {
        self.pos += 1;
        let mut items = Vec::new();
        loop {
            self.skip_ws();
            if self.peek() == Some(']') {
                self.pos += 1;
                return Ok(Value::Array(items));
            }
            items.push(self.value()?);
            self.skip_ws();
            match self.peek() {
                Some(',') => self.pos += 1,
                Some(']') => {}
                _ => return self.unexpected("',' or ']'"),
            }
        }
    }

    /// Chuỗi nháy `quote`; `pos` đang ở dấu nháy mở.
    fn string(&mut self, quote: char) -> Res<String> {
        let open = self.pos;
        self.pos += 1;
        let mut out = String::new();
        loop {
            let Some(c) = self.peek() else {
                return self.err(open, "unterminated string");
            };
            let at = self.pos;
            self.pos += c.len_utf8();
            match c {
                c if c == quote => return Ok(out),
                '\\' => out.push(self.escape(at)?),
                c => out.push(c),
            }
        }
    }

    /// Ký tự sau dấu `\` (đã ăn); `at` là vị trí dấu `\`.
    fn escape(&mut self, at: usize) -> Res<char> {
        let Some(c) = self.peek() else {
            return self.err(at, "unterminated string");
        };
        self.pos += c.len_utf8();
        Ok(match c {
            '\\' | '\'' | '"' | '/' => c,
            'n' => '\n',
            'r' => '\r',
            't' => '\t',
            'b' => '\u{8}',
            'f' => '\u{c}',
            '0' => '\0',
            'u' => {
                let hi = self.hex4(at)?;
                // Cặp surrogate `😀` là một ký tự ngoài BMP.
                if (0xD800..0xDC00).contains(&hi) && self.s[self.pos..].starts_with("\\u") {
                    self.pos += 2;
                    let lo = self.hex4(at)?;
                    if (0xDC00..0xE000).contains(&lo) {
                        let cp = 0x10000 + ((hi - 0xD800) << 10) + (lo - 0xDC00);
                        return char::from_u32(cp)
                            .map_or_else(|| self.err(at, "invalid unicode escape"), Ok);
                    }
                    return self.err(at, "invalid unicode escape");
                }
                char::from_u32(hi).map_or_else(|| self.err(at, "invalid unicode escape"), Ok)?
            }
            _ => return self.err(at, format!("invalid escape '\\{c}'")),
        })
    }

    fn hex4(&mut self, at: usize) -> Res<u32> {
        // `from_str_radix` nhận cả dấu `+`, nên lọc chữ số hex trước.
        let digits = self
            .s
            .get(self.pos..self.pos + 4)
            .filter(|d| d.bytes().all(|b| b.is_ascii_hexdigit()));
        match digits.and_then(|d| u32::from_str_radix(d, 16).ok()) {
            Some(v) => {
                self.pos += 4;
                Ok(v)
            }
            None => self.err(at, "invalid unicode escape"),
        }
    }

    /// Regex `/pattern/flags` thành `$regularExpression`.
    fn regex(&mut self) -> Res<Value> {
        let open = self.pos;
        self.pos += 1;
        let start = self.pos;
        let mut in_class = false;
        loop {
            let Some(c) = self.peek() else {
                return self.err(open, "unterminated regular expression");
            };
            if c == '\n' {
                return self.err(open, "unterminated regular expression");
            }
            self.pos += c.len_utf8();
            match c {
                // Ký tự sau `\` là literal, kể cả `/`.
                '\\' => {
                    if let Some(n) = self.peek() {
                        self.pos += n.len_utf8();
                    }
                }
                '[' => in_class = true,
                ']' => in_class = false,
                '/' if !in_class => break,
                _ => {}
            }
        }
        let pattern = &self.s[start..self.pos - 1];
        let flags_start = self.pos;
        while self.peek().is_some_and(|c| c.is_ascii_alphabetic()) {
            self.pos += 1;
        }
        Ok(json!({"$regularExpression": {
            "pattern": pattern,
            "options": &self.s[flags_start..self.pos],
        }}))
    }

    /// Số theo luật mongosh (xem doc đầu file).
    fn number(&mut self) -> Res<Value> {
        let start = self.pos;
        let rest = &self.s[start..];
        let b = rest.as_bytes();
        let digits = |from: usize| b[from..].iter().take_while(|c| c.is_ascii_digit()).count();
        let mut i = usize::from(matches!(b[0], b'-' | b'+'));
        let int = digits(i);
        i += int;
        let mut frac = 0;
        if b.get(i) == Some(&b'.') {
            frac = digits(i + 1);
            i += 1 + frac;
        }
        if int + frac == 0 {
            return self.unexpected("a number");
        }
        if matches!(b.get(i), Some(b'e' | b'E')) {
            let mut j = i + 1;
            if matches!(b.get(j), Some(b'-' | b'+')) {
                j += 1;
            }
            let exp = digits(j);
            if exp == 0 {
                self.pos = start + j;
                return self.unexpected("exponent digits");
            }
            i = j + exp;
        }
        self.pos = start + i;
        match rest[..i].parse::<f64>() {
            Ok(v) if v.is_finite() => Ok(number(v)),
            _ => self.err(start, "number out of range"),
        }
    }

    /// `true`/`false`/`null`, hàm `Name(...)`, hoặc `new Name(...)`.
    fn word(&mut self) -> Res<Value> {
        let at = self.pos;
        let Some(mut name) = self.ident() else {
            return self.unexpected("a value");
        };
        match name {
            "true" => return Ok(Value::Bool(true)),
            "false" => return Ok(Value::Bool(false)),
            "null" => return Ok(Value::Null),
            _ => {}
        }
        self.skip_ws();
        if name == "new" {
            let at = self.pos;
            let Some(n) = self.ident() else {
                return self.unexpected("a constructor name");
            };
            name = n;
            self.skip_ws();
            if self.peek() != Some('(') {
                return self.err(at, format!("expected '(' after new {name}"));
            }
        }
        if self.peek() != Some('(') {
            return self.err(at, format!("unexpected identifier {name}"));
        }
        function(self.call(name, at)?)
    }
}

/// Số thành Extended JSON canonical: nguyên vừa i32 (trừ `-0`) là Int32, còn lại Double.
fn number(v: f64) -> Value {
    let int = v.fract() == 0.0
        && (f64::from(i32::MIN)..=f64::from(i32::MAX)).contains(&v)
        && !(v == 0.0 && v.is_sign_negative());
    if int {
        // Đã kiểm vừa i32 và không có phần lẻ.
        #[allow(clippy::cast_possible_truncation)]
        let i = v as i32;
        json!({"$numberInt": i.to_string()})
    } else {
        json!({"$numberDouble": format!("{v:?}")})
    }
}

/// Thẻ số `{"$numberX": "<chuỗi>"}` (một khoá): trả khoá và chuỗi bên trong.
fn number_tag(v: &Value) -> Option<(&str, &str)> {
    let o = v.as_object()?;
    let (k, s) = o.iter().next()?;
    (o.len() == 1 && matches!(k.as_str(), "$numberInt" | "$numberDouble" | "$numberLong"))
        .then(|| Some((k.as_str(), s.as_str()?)))?
}

/// Số đọc lại từ giá trị `number()` tạo ra (hoặc thẻ số do người dùng viết).
fn as_f64(v: &Value) -> Option<f64> {
    number_tag(v)?.1.parse().ok()
}

/// Số nguyên lớn nhất mà f64 biểu diễn chính xác và không nhập nhằng (2^53 - 1).
const MAX_SAFE_INTEGER: f64 = 9_007_199_254_740_991.0;

/// Đối số số nguyên: chuỗi số, thẻ `$numberInt`/`$numberLong` (parse thẳng, không qua f64),
/// hoặc `$numberDouble` nguyên trong ±2^53 (literal lớn hơn đã mất chính xác khi đọc, nên từ chối).
fn as_i64(v: &Value) -> Option<i64> {
    if let Some(s) = v.as_str() {
        return s.trim().parse().ok();
    }
    match number_tag(v)? {
        ("$numberDouble", s) => {
            let f: f64 = s.parse().ok()?;
            (f.fract() == 0.0 && f.abs() <= MAX_SAFE_INTEGER).then(|| {
                // Đã kiểm nguyên và trong ±2^53.
                #[allow(clippy::cast_possible_truncation)]
                let i = f as i64;
                i
            })
        }
        (_, s) => s.parse().ok(),
    }
}

/// Số trơn bên trong thẻ Extended JSON (`$minKey`, `$maxKey`, `$date`, `t`/`i` của `$timestamp`)
/// phải là số JSON, không phải `$numberInt`: `Bson::try_from` không nhận thẻ ở đó.
/// `$numberLong` giữ nguyên vì `$date` nhận dạng đó.
fn plain_tag_numbers(map: &mut Map<String, Value>) {
    fn plain(v: &mut Value) {
        if v.as_object()
            .is_some_and(|o| !o.contains_key("$numberLong"))
            && let Some(n) = as_i64(v)
        {
            *v = json!(n);
        }
    }
    if map.len() != 1 {
        return;
    }
    for (k, v) in map.iter_mut() {
        match k.as_str() {
            "$minKey" | "$maxKey" | "$date" => plain(v),
            "$timestamp" => {
                if let Some(o) = v.as_object_mut() {
                    o.iter_mut()
                        .filter(|(k, _)| matches!(k.as_str(), "t" | "i"))
                        .for_each(|(_, v)| plain(v));
                }
            }
            _ => {}
        }
    }
}

/// Hàm dựng giá trị (`ObjectId("...")`, `NumberLong(5)`...). Lỗi báo tại `(`.
fn function(mut call: Call) -> Res<Value> {
    let bad = |c: &Call, why: &str| -> Res<Value> {
        Err(ShellError {
            offset: c.paren,
            reason: format!("{}: {why}", c.name),
        })
    };
    let n = call.args.len();
    match call.name.as_str() {
        "ObjectId" => match call.args.pop() {
            None => Ok(json!({"$oid": ObjectId::new().to_hex()})),
            Some(Value::String(s)) if n == 1 => Ok(json!({"$oid": s})),
            _ => bad(&call, "expected an optional hex string"),
        },
        "ISODate" | "Date" => {
            let ms = match call.args.pop() {
                None => Some(DateTime::now().timestamp_millis()),
                Some(Value::String(s)) if n == 1 => parse_date(&s),
                _ => None,
            };
            match ms {
                Some(ms) => Ok(json!({"$date": {"$numberLong": ms.to_string()}})),
                None => bad(&call, "expected an optional RFC 3339 date string"),
            }
        }
        "NumberLong" | "Long" => match call.args.first().filter(|_| n == 1).and_then(as_i64) {
            Some(v) => Ok(json!({"$numberLong": v.to_string()})),
            None => bad(
                &call,
                "expected one integer (quote values beyond 2^53) or numeric string",
            ),
        },
        "NumberInt" | "Int32" => {
            match call
                .args
                .first()
                .filter(|_| n == 1)
                .and_then(as_i64)
                .and_then(|v| i32::try_from(v).ok())
            {
                Some(v) => Ok(json!({"$numberInt": v.to_string()})),
                None => bad(&call, "expected one 32-bit integer or numeric string"),
            }
        }
        "NumberDecimal" | "Decimal128" => match call.args.pop() {
            Some(Value::String(s)) if n == 1 => Ok(json!({"$numberDecimal": s})),
            _ => bad(&call, "expected one numeric string"),
        },
        "UUID" => match call.args.pop() {
            Some(Value::String(s)) if n == 1 => Ok(json!({"$uuid": s})),
            _ => bad(&call, "expected one UUID string"),
        },
        "Double" => {
            let v = match call.args.first().filter(|_| n == 1) {
                Some(Value::String(s)) => s.trim().parse::<f64>().ok(),
                Some(v) => as_f64(v),
                None => None,
            };
            match v.filter(|v| v.is_finite()) {
                Some(v) => Ok(json!({"$numberDouble": format!("{v:?}")})),
                None => bad(&call, "expected one number or numeric string"),
            }
        }
        _ => Err(ShellError {
            offset: call.at,
            reason: format!("unsupported function {}", call.name),
        }),
    }
}

/// Mili giây từ epoch của chuỗi RFC 3339 (hoặc ngày trần `YYYY-MM-DD`, tính là 00:00 UTC).
fn parse_date(s: &str) -> Option<i64> {
    let parsed = if s.len() == 10 {
        DateTime::parse_rfc3339_str(format!("{s}T00:00:00Z"))
    } else {
        DateTime::parse_rfc3339_str(s)
    };
    parsed.ok().map(DateTime::timestamp_millis)
}

// ---- dịch method ----

/// Kiểu đối số mong đợi.
#[derive(Clone, Copy)]
enum Want {
    Object,
    ObjectOrArray,
    Array,
    Text,
    /// Số nguyên Int32 hoặc Int64 (`$numberInt`/`$numberLong`).
    Integer,
}

impl Call {
    /// Số đối số trong `[min, max]`.
    fn arity(&self, min: usize, max: usize) -> Res<()> {
        let n = self.args.len();
        if (min..=max).contains(&n) {
            return Ok(());
        }
        let expected = if min == max {
            min.to_string()
        } else {
            format!("{min} to {max}")
        };
        self.fail(format!("expected {expected} arguments, got {n}"))
    }

    /// Đối số thứ `i` (nếu có) đúng kiểu.
    fn want(&self, i: usize, want: Want) -> Res<()> {
        let Some(v) = self.args.get(i) else {
            return Ok(());
        };
        // Literal số/hàm/regex sinh ra object thẻ Extended JSON; đó là giá trị, không phải document.
        let document = v.as_object().is_some_and(|o| {
            !(o.len() == 1
                && o.keys().next().is_some_and(|k| {
                    matches!(
                        k.as_str(),
                        "$oid"
                            | "$date"
                            | "$numberInt"
                            | "$numberLong"
                            | "$numberDouble"
                            | "$numberDecimal"
                            | "$regularExpression"
                            | "$uuid"
                            | "$binary"
                            | "$timestamp"
                            | "$symbol"
                            | "$code"
                            | "$minKey"
                            | "$maxKey"
                            | "$undefined"
                            | "$dbPointer"
                    )
                }))
        });
        let (ok, what) = match want {
            Want::Object => (document, "an object"),
            Want::ObjectOrArray => (document || v.is_array(), "an object or an array"),
            Want::Array => (v.is_array(), "an array"),
            Want::Text => (v.is_string(), "a string"),
            Want::Integer => (
                v.as_object().is_some_and(|o| {
                    o.len() == 1 && (o.contains_key("$numberInt") || o.contains_key("$numberLong"))
                }),
                "an integer",
            ),
        };
        if ok {
            Ok(())
        } else {
            self.fail(format!("argument {} must be {what}", i + 1))
        }
    }

    fn fail<T>(&self, why: String) -> Res<T> {
        Err(ShellError {
            offset: self.paren,
            reason: format!("{}: {why}", self.name),
        })
    }

    /// Lấy đối số `i`, hoặc `default` nếu không có.
    fn take_or(&mut self, i: usize, default: Value) -> Value {
        self.args.get_mut(i).map_or(default, std::mem::take)
    }

    /// Lấy đối số `i` nếu có.
    fn take(&mut self, i: usize) -> Option<Value> {
        self.args.get_mut(i).map(std::mem::take)
    }
}

fn into_map(v: Value) -> Map<String, Value> {
    match v {
        Value::Object(m) => m,
        _ => Map::new(),
    }
}

fn translate(coll: Option<String>, mut call: Call, chain: Vec<Chain>) -> Res<Value> {
    let c = coll.map(Value::String);
    let mut m = Map::new();
    // Sao tên ra để `call` vẫn mượn được mutable trong các nhánh.
    let name = call.name.clone();
    match (name.as_str(), c) {
        ("find", Some(c)) => return find(c, call, chain),
        ("findOne", Some(c)) => {
            call.arity(0, 2)?;
            call.want(0, Want::Object)?;
            call.want(1, Want::Object)?;
            m.insert("find".into(), c);
            m.insert("filter".into(), call.take_or(0, json!({})));
            if let Some(p) = call.take(1) {
                m.insert("projection".into(), p);
            }
            m.insert("limit".into(), json!(1));
            m.insert("singleBatch".into(), json!(true));
        }
        ("aggregate", Some(c)) => {
            call.arity(1, 2)?;
            call.want(0, Want::Array)?;
            call.want(1, Want::Object)?;
            m.insert("aggregate".into(), c);
            m.insert("pipeline".into(), call.take_or(0, Value::Null));
            m.insert("cursor".into(), json!({}));
            // Tuỳ chọn khác (`allowDiskUse`, `collation`...) đi thẳng vào lệnh; không ghi đè tên lệnh.
            for (k, v) in into_map(call.take(1).unwrap_or_default()) {
                if k != "aggregate" && k != "pipeline" {
                    m.insert(k, v);
                }
            }
        }
        ("countDocuments", Some(c)) => {
            call.arity(0, 1)?;
            call.want(0, Want::Object)?;
            m.insert("count".into(), c);
            m.insert("query".into(), call.take_or(0, json!({})));
        }
        ("estimatedDocumentCount", Some(c)) => {
            call.arity(0, 0)?;
            m.insert("count".into(), c);
        }
        ("distinct", Some(c)) => {
            call.arity(1, 2)?;
            call.want(0, Want::Text)?;
            call.want(1, Want::Object)?;
            m.insert("distinct".into(), c);
            m.insert("key".into(), call.take_or(0, Value::Null));
            m.insert("query".into(), call.take_or(1, json!({})));
        }
        ("insertOne", Some(c)) => {
            call.arity(1, 1)?;
            call.want(0, Want::Object)?;
            m.insert("insert".into(), c);
            m.insert(
                "documents".into(),
                Value::Array(vec![call.take_or(0, Value::Null)]),
            );
        }
        ("insertMany", Some(c)) => {
            call.arity(1, 1)?;
            call.want(0, Want::Array)?;
            m.insert("insert".into(), c);
            m.insert("documents".into(), call.take_or(0, Value::Null));
        }
        (name @ ("updateOne" | "updateMany" | "replaceOne"), Some(c)) => {
            call.arity(2, 3)?;
            call.want(0, Want::Object)?;
            call.want(
                1,
                if name == "replaceOne" {
                    Want::Object
                } else {
                    Want::ObjectOrArray
                },
            )?;
            call.want(2, Want::Object)?;
            // Lệnh `update` thô hiểu document không có toán tử là THAY THẾ (ghi đè cả document),
            // còn mongosh chặn ở client; luật theo khoá đầu như driver Node. Pipeline (mảng) bỏ qua.
            if let Some(Value::Object(u)) = call.args.get(1) {
                let operators = u.keys().next().is_some_and(|k| k.starts_with('$'));
                if name == "replaceOne" && operators {
                    return call
                        .fail("replacement document must not contain update operators".into());
                }
                if name != "replaceOne" && !operators {
                    return call
                        .fail("update document requires update operators such as $set".into());
                }
            }
            let mut spec = Map::new();
            spec.insert("q".into(), call.take_or(0, Value::Null));
            spec.insert("u".into(), call.take_or(1, Value::Null));
            spec.insert("multi".into(), Value::Bool(name == "updateMany"));
            // Khoá lạ báo lỗi: bỏ im lặng (vd `sort`) có thể sửa nhầm document.
            for (k, v) in into_map(call.take(2).unwrap_or_default()) {
                if !matches!(k.as_str(), "upsert" | "arrayFilters" | "collation" | "hint") {
                    return call.fail(format!(
                        "unsupported option {k}; supported: upsert, arrayFilters, collation, hint"
                    ));
                }
                spec.insert(k, v);
            }
            m.insert("update".into(), c);
            m.insert("updates".into(), Value::Array(vec![Value::Object(spec)]));
        }
        (name @ ("deleteOne" | "deleteMany"), Some(c)) => {
            call.arity(1, 1)?;
            call.want(0, Want::Object)?;
            let spec =
                json!({"q": call.take_or(0, Value::Null), "limit": i32::from(name == "deleteOne")});
            m.insert("delete".into(), c);
            m.insert("deletes".into(), Value::Array(vec![spec]));
        }
        ("drop", Some(c)) => {
            call.arity(0, 0)?;
            m.insert("drop".into(), c);
        }
        ("runCommand", None) => {
            call.arity(1, 1)?;
            call.want(0, Want::Object)?;
            return Ok(call.take_or(0, Value::Null));
        }
        ("getCollectionNames", None) => {
            call.arity(0, 0)?;
            m.insert("listCollections".into(), json!(1));
            m.insert("nameOnly".into(), json!(true));
        }
        ("createCollection", None) => {
            call.arity(1, 2)?;
            call.want(0, Want::Text)?;
            call.want(1, Want::Object)?;
            m.insert("create".into(), call.take_or(0, Value::Null));
            for (k, v) in into_map(call.take(1).unwrap_or_default()) {
                if k != "create" {
                    m.insert(k, v);
                }
            }
        }
        ("dropDatabase", None) => {
            call.arity(0, 0)?;
            m.insert("dropDatabase".into(), json!(1));
        }
        // `command` đã chặn method lạ và method sai cấp trước khi gọi vào đây.
        _ => {
            return Err(ShellError {
                offset: call.at,
                reason: format!("unsupported method {}", call.name),
            });
        }
    }
    Ok(Value::Object(m))
}

/// `find(filter?, projection?)` + `.sort/.limit/.skip/.projection/.batchSize` (mỗi cái tối đa một lần).
fn find(c: Value, mut call: Call, chain: Vec<Chain>) -> Res<Value> {
    call.arity(0, 2)?;
    call.want(0, Want::Object)?;
    call.want(1, Want::Object)?;
    let filter = call.take_or(0, json!({}));
    let mut projection = call.take(1);
    let (mut sort, mut limit, mut skip, mut batch_size) = (None, None, None, None);
    for Chain { mut call, dot } in chain {
        let slot = match call.name.as_str() {
            "sort" => {
                call.want(0, Want::Object)?;
                &mut sort
            }
            "projection" => {
                call.want(0, Want::Object)?;
                &mut projection
            }
            "limit" => {
                call.want(0, Want::Integer)?;
                &mut limit
            }
            "skip" => {
                call.want(0, Want::Integer)?;
                &mut skip
            }
            _ => {
                call.want(0, Want::Integer)?;
                &mut batch_size
            }
        };
        call.arity(1, 1)?;
        if slot.is_some() {
            return Err(ShellError {
                offset: dot,
                reason: format!("{}: specified twice", call.name),
            });
        }
        *slot = call.take(0);
    }
    let mut m = Map::new();
    m.insert("find".into(), c);
    m.insert("filter".into(), filter);
    for (k, v) in [
        ("projection", projection),
        ("sort", sort),
        ("limit", limit),
        ("skip", skip),
        ("batchSize", batch_size),
    ] {
        if let Some(v) = v {
            m.insert(k.into(), v);
        }
    }
    Ok(Value::Object(m))
}

#[cfg(test)]
#[path = "../../../tests/unit/drivers/mongodb/shell.rs"]
mod tests;
