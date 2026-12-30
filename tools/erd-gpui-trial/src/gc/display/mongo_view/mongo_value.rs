//! Giá trị Extended JSON của document MongoDB, theo `mongoValue.ts`.

use serde_json::{Map, Value, json};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BsonType {
    String,
    Boolean,
    Null,
    Array,
    Document,
    Int32,
    Int64,
    Double,
    Decimal128,
    ObjectId,
    Date,
    Binary,
    Timestamp,
    Regex,
    Code,
    Symbol,
    MinKey,
    MaxKey,
    Undefined,
    DBPointer,
}

impl BsonType {
    pub fn name(self) -> &'static str {
        match self {
            Self::String => "String",
            Self::Boolean => "Boolean",
            Self::Null => "Null",
            Self::Array => "Array",
            Self::Document => "Document",
            Self::Int32 => "Int32",
            Self::Int64 => "Int64",
            Self::Double => "Double",
            Self::Decimal128 => "Decimal128",
            Self::ObjectId => "ObjectId",
            Self::Date => "Date",
            Self::Binary => "Binary",
            Self::Timestamp => "Timestamp",
            Self::Regex => "Regex",
            Self::Code => "Code",
            Self::Symbol => "Symbol",
            Self::MinKey => "MinKey",
            Self::MaxKey => "MaxKey",
            Self::Undefined => "Undefined",
            Self::DBPointer => "DBPointer",
        }
    }
}

pub const EDITABLE: [BsonType; 8] = [
    BsonType::String,
    BsonType::Int32,
    BsonType::Int64,
    BsonType::Double,
    BsonType::Decimal128,
    BsonType::Boolean,
    BsonType::Date,
    BsonType::ObjectId,
];

pub const ADD_TYPES: [BsonType; 11] = [
    BsonType::String,
    BsonType::Int32,
    BsonType::Int64,
    BsonType::Double,
    BsonType::Decimal128,
    BsonType::Boolean,
    BsonType::Date,
    BsonType::ObjectId,
    BsonType::Null,
    BsonType::Document,
    BsonType::Array,
];

pub const NO_VALUE_TYPES: [BsonType; 3] = [BsonType::Null, BsonType::Document, BsonType::Array];

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum MongoEditError {
    Value { value: String, kind: BsonType },
    Name,
    Exists { name: String },
}

#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub enum PathPart {
    Key(String),
    Index(usize),
}

pub type Path = Vec<PathPart>;

/// Đường dẫn dạng JSON như bên React, nơi mọi đoạn (cả chỉ số mảng) là chuỗi.
pub fn path_json(path: &[PathPart]) -> String {
    let parts = path.iter().map(|part| match part {
        PathPart::Key(key) => Value::from(key.as_str()),
        PathPart::Index(index) => Value::from(index.to_string()),
    });
    Value::Array(parts.collect()).to_string()
}

const MAX_ISO_MS: i64 = 253_402_300_799_999;
const DAY_MS: i64 = 86_400_000;

fn tag(key: &str) -> Option<BsonType> {
    Some(match key {
        "$numberInt" => BsonType::Int32,
        "$numberLong" => BsonType::Int64,
        "$numberDouble" => BsonType::Double,
        "$numberDecimal" => BsonType::Decimal128,
        "$oid" => BsonType::ObjectId,
        "$date" => BsonType::Date,
        "$binary" => BsonType::Binary,
        "$timestamp" => BsonType::Timestamp,
        "$regularExpression" => BsonType::Regex,
        "$code" => BsonType::Code,
        "$symbol" => BsonType::Symbol,
        "$minKey" => BsonType::MinKey,
        "$maxKey" => BsonType::MaxKey,
        "$undefined" => BsonType::Undefined,
        "$dbPointer" => BsonType::DBPointer,
        _ => return None,
    })
}

fn object_type(map: &Map<String, Value>) -> BsonType {
    let keys = map.len();
    if keys == 2 && map.contains_key("$code") && map.contains_key("$scope") {
        return BsonType::Code;
    }
    let single = map.keys().next().filter(|_| keys == 1);
    single
        .and_then(|key| tag(key))
        .unwrap_or(BsonType::Document)
}

pub fn bson_type(value: &Value) -> BsonType {
    match value {
        Value::Null => BsonType::Null,
        Value::Bool(_) => BsonType::Boolean,
        Value::String(_) => BsonType::String,
        Value::Array(_) => BsonType::Array,
        Value::Object(map) => object_type(map),
        Value::Number(n) => {
            let float = n.as_f64().unwrap_or_default();
            if float.fract() != 0.0 {
                BsonType::Double
            } else if (f64::from(i32::MIN)..=f64::from(i32::MAX)).contains(&float) {
                BsonType::Int32
            } else {
                BsonType::Int64
            }
        }
    }
}

/// Chuỗi của một giá trị như `String(x)` bên JS.
fn plain(value: &Value) -> String {
    match value {
        Value::String(text) => text.clone(),
        other => other.to_string(),
    }
}

fn date_ms(value: &Value) -> Option<i64> {
    match value.get("$date")? {
        Value::Object(map) => map.get("$numberLong")?.as_str()?.parse().ok(),
        Value::String(text) => parse_iso(text),
        Value::Number(n) => n.as_i64(),
        _ => None,
    }
}

fn in_iso_range(ms: i64) -> bool {
    (0..=MAX_ISO_MS).contains(&ms)
}

/// Số ngày kể từ 1970-01-01 (thuật toán lịch của Howard Hinnant).
fn days_from_civil(year: i64, month: i64, day: i64) -> i64 {
    let year = if month <= 2 { year - 1 } else { year };
    let era = year.div_euclid(400);
    let yoe = year - era * 400;
    let doy = (153 * ((month + 9) % 12) + 2) / 5 + day - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe - 719_468
}

fn civil_from_days(days: i64) -> (i64, i64, i64) {
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    (yoe + era * 400 + i64::from(month <= 2), month, day)
}

fn iso(ms: i64) -> String {
    let (year, month, day) = civil_from_days(ms.div_euclid(DAY_MS));
    let rest = ms.rem_euclid(DAY_MS);
    format!(
        "{year:04}-{month:02}-{day:02}T{:02}:{:02}:{:02}.{:03}Z",
        rest / 3_600_000,
        rest / 60_000 % 60,
        rest / 1000 % 60,
        rest % 1000
    )
}

fn digits(text: &str, len: usize) -> Option<i64> {
    let valid = text.len() == len && text.bytes().all(|b| b.is_ascii_digit());
    valid.then(|| text.parse().ok())?
}

/// Đuôi múi giờ (`Z`, `±HH:MM` hoặc trống = UTC), đổi ra mili giây lệch.
fn split_zone(time: &str) -> Option<(&str, i64)> {
    if let Some(rest) = time.strip_suffix(['Z', 'z']) {
        return Some((rest, 0));
    }
    let Some(at) = time.rfind(['+', '-']) else {
        return Some((time, 0));
    };
    let (hour, minute) = time[at + 1..].split_once(':')?;
    let hour = digits(hour, 2).filter(|h| *h < 24)?;
    let minute = digits(minute, 2).filter(|m| *m < 60)?;
    let offset = (hour * 60 + minute) * 60_000;
    let sign = if time[at..].starts_with('-') { -1 } else { 1 };
    Some((&time[..at], sign * offset))
}

fn parse_time(time: &str) -> Option<i64> {
    let (clock, offset) = split_zone(time)?;
    let (clock, fraction) = clock.split_once('.').unwrap_or((clock, "0"));
    if fraction.is_empty() || !fraction.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let millis = digits(&format!("{fraction:0<3.3}"), 3)?;
    let mut parts = clock.split(':');
    let hour = digits(parts.next()?, 2).filter(|h| *h < 24)?;
    let minute = digits(parts.next()?, 2).filter(|m| *m < 60)?;
    let second = match parts.next() {
        Some(text) => digits(text, 2).filter(|s| *s < 60)?,
        None => 0,
    };
    let ms = ((hour * 60 + minute) * 60 + second) * 1000 + millis;
    parts.next().is_none().then_some(ms - offset)
}

/// Chỉ nhận ISO 8601; giờ không ghi múi được coi là UTC.
fn parse_iso(text: &str) -> Option<i64> {
    let (date, time) = match text.split_once(['T', 't', ' ']) {
        Some((date, time)) => (date, Some(time)),
        None => (text, None),
    };
    let mut parts = date.split('-');
    let year = digits(parts.next()?, 4)?;
    let month = digits(parts.next()?, 2)?;
    let day = digits(parts.next()?, 2)?;
    let days = days_from_civil(year, month, day);
    // Đổi ngược lại để loại ngày không có thật như 30/02.
    if parts.next().is_some() || civil_from_days(days) != (year, month, day) {
        return None;
    }
    let time = match time {
        Some(time) => parse_time(time)?,
        None => 0,
    };
    Some(days * DAY_MS + time)
}

/// Chuỗi hiện trong ô; `None` khi giá trị là null.
pub fn display_value(
    value: &Value,
    summary_document: &dyn Fn(usize) -> String,
    summary_array: &dyn Fn(usize) -> String,
) -> Option<String> {
    let first = || value.as_object().and_then(|map| map.values().next());
    Some(match bson_type(value) {
        BsonType::Null => return None,
        BsonType::Int32 | BsonType::Int64 | BsonType::Double | BsonType::Decimal128
            if value.is_object() =>
        {
            plain(first()?)
        }
        BsonType::ObjectId => plain(first()?),
        BsonType::Date => match date_ms(value) {
            Some(ms) if in_iso_range(ms) => iso(ms),
            Some(ms) => ms.to_string(),
            None => value.to_string(),
        },
        BsonType::Document => summary_document(value.as_object().map_or(0, Map::len)),
        BsonType::Array => summary_array(value.as_array().map_or(0, Vec::len)),
        _ => plain(value),
    })
}

fn is_integer(text: &str) -> bool {
    let body = text.strip_prefix(['+', '-']).unwrap_or(text);
    !body.is_empty() && body.bytes().all(|b| b.is_ascii_digit())
}

fn is_float(text: &str) -> bool {
    let body = text.strip_prefix(['+', '-']).unwrap_or(text);
    let (mantissa, exponent) = match body.split_once(['e', 'E']) {
        Some((mantissa, exponent)) => (mantissa, Some(exponent)),
        None => (body, None),
    };
    let (whole, fraction) = mantissa.split_once('.').unwrap_or((mantissa, ""));
    let all_digits = |s: &str| s.bytes().all(|b| b.is_ascii_digit());
    let mantissa_ok = all_digits(whole) && all_digits(fraction) && whole.len() + fraction.len() > 0;
    mantissa_ok && exponent.is_none_or(is_integer)
}

/// `String(Number(x))` của JS: dạng mũ khi |x| < 1e-6 hoặc >= 1e21.
fn js_number(value: f64) -> String {
    if value == 0.0 {
        return "0".to_owned();
    }
    if (1e-6..1e21).contains(&value.abs()) {
        return value.to_string();
    }
    let text = format!("{value:e}");
    match text.split_once('e') {
        Some((mantissa, exponent)) if !exponent.starts_with('-') => {
            format!("{mantissa}e+{exponent}")
        }
        _ => text,
    }
}

fn parse_double(text: &str) -> Option<String> {
    if matches!(text, "NaN" | "Infinity" | "-Infinity") {
        return Some(text.to_owned());
    }
    let value: f64 = text.parse().ok().filter(|_| is_float(text))?;
    let mut out = value.is_finite().then(|| js_number(value))?;
    if is_integer(&out) {
        out.push_str(".0");
    }
    Some(out)
}

fn parse_integer(text: &str, min: i64, max: i64) -> Option<String> {
    let value: i128 = text.parse().ok().filter(|_| is_integer(text))?;
    (i128::from(min)..=i128::from(max))
        .contains(&value)
        .then(|| value.to_string())
}

/// Chữ người dùng gõ thành giá trị Extended JSON; `None` khi sai kiểu.
pub fn parse_input(text: &str, kind: BsonType) -> Option<Value> {
    if kind == BsonType::String {
        return Some(Value::from(text));
    }
    let text = text.trim();
    Some(match kind {
        BsonType::Int32 => {
            json!({ "$numberInt": parse_integer(text, i32::MIN.into(), i32::MAX.into())? })
        }
        BsonType::Int64 => json!({ "$numberLong": parse_integer(text, i64::MIN, i64::MAX)? }),
        BsonType::Double => json!({ "$numberDouble": parse_double(text)? }),
        BsonType::Decimal128 if matches!(text, "NaN" | "Infinity" | "-Infinity") => {
            json!({ "$numberDecimal": text })
        }
        BsonType::Decimal128 if is_float(text) => json!({ "$numberDecimal": text }),
        BsonType::Boolean if text.eq_ignore_ascii_case("true") => Value::Bool(true),
        BsonType::Boolean if text.eq_ignore_ascii_case("false") => Value::Bool(false),
        BsonType::Date => json!({ "$date": { "$numberLong": parse_iso(text)?.to_string() } }),
        BsonType::ObjectId if text.len() == 24 && text.bytes().all(|b| b.is_ascii_hexdigit()) => {
            json!({ "$oid": text.to_ascii_lowercase() })
        }
        _ => return None,
    })
}

/// Số ghi dạng tag, in nguyên chữ số server trả thay vì cả object.
fn raw_number(map: &Map<String, Value>) -> Option<&str> {
    let (key, value) = map.iter().next().filter(|_| map.len() == 1)?;
    let text = value.as_str()?;
    match key.as_str() {
        "$numberInt" | "$numberLong" => is_integer(text).then_some(text),
        "$numberDouble" => is_float(text).then_some(text),
        _ => None,
    }
}

fn relaxed_date(map: &Map<String, Value>) -> Option<Value> {
    if map.len() != 1 || !map.contains_key("$date") {
        return None;
    }
    let ms = date_ms(&json!({ "$date": map.get("$date")? }))?;
    Some(if in_iso_range(ms) {
        Value::from(iso(ms))
    } else {
        Value::from(ms)
    })
}

fn print(value: &Value, indent: usize, out: &mut String) {
    match value {
        Value::Array(items) if !items.is_empty() => {
            out.push('[');
            for (i, item) in items.iter().enumerate() {
                out.push_str(if i == 0 { "\n" } else { ",\n" });
                pad(out, indent + 1);
                print(item, indent + 1, out);
            }
            out.push('\n');
            pad(out, indent);
            out.push(']');
        }
        Value::Object(map) if !map.is_empty() => {
            if let Some(number) = raw_number(map) {
                out.push_str(number);
            } else if let Some(date) = relaxed_date(map) {
                out.push_str("{\n");
                pad(out, indent + 1);
                out.push_str(&format!("\"$date\": {date}\n"));
                pad(out, indent);
                out.push('}');
            } else {
                print_object(map, indent, out);
            }
        }
        other => out.push_str(&other.to_string()),
    }
}

fn pad(out: &mut String, depth: usize) {
    out.extend(std::iter::repeat_n("  ", depth));
}

fn print_object(map: &Map<String, Value>, indent: usize, out: &mut String) {
    out.push('{');
    for (i, (key, item)) in map.iter().enumerate() {
        out.push_str(if i == 0 { "\n" } else { ",\n" });
        pad(out, indent + 1);
        out.push_str(&Value::from(key.as_str()).to_string());
        out.push_str(": ");
        print(item, indent + 1, out);
    }
    out.push('\n');
    pad(out, indent);
    out.push('}');
}

/// JSON thụt 2 dấu cách ở dạng relaxed; chuỗi không phải JSON giữ nguyên.
pub fn format_relaxed(raw: &str) -> String {
    let Ok(value) = serde_json::from_str::<Value>(raw) else {
        return raw.to_owned();
    };
    let mut out = String::with_capacity(raw.len() * 2);
    print(&value, 0, &mut out);
    out
}

fn child<'a>(value: &'a Value, part: &PathPart) -> Option<&'a Value> {
    match (value, part) {
        (Value::Object(map), PathPart::Key(key)) => map.get(key),
        (Value::Array(items), PathPart::Index(index)) => items.get(*index),
        (Value::Array(items), PathPart::Key(key)) => items.get(key.parse::<usize>().ok()?),
        _ => None,
    }
}

pub fn get_at<'a>(value: &'a Value, path: &[PathPart]) -> Option<&'a Value> {
    path.iter().try_fold(value, child)
}

fn set_into(target: &mut Value, path: &[PathPart], next: Value) {
    let Some((part, rest)) = path.split_first() else {
        *target = next;
        return;
    };
    match (target, part) {
        (Value::Array(items), PathPart::Index(index)) => {
            if *index >= items.len() {
                items.resize(*index + 1, Value::Null);
            }
            set_into(&mut items[*index], rest, next);
        }
        (target, part) => {
            if !target.is_object() {
                *target = Value::Object(Map::new());
            }
            let key = match part {
                PathPart::Key(key) => key.clone(),
                PathPart::Index(index) => index.to_string(),
            };
            if let Value::Object(map) = target {
                set_into(map.entry(key).or_insert(Value::Null), rest, next);
            }
        }
    }
}

pub fn set_at(value: &Value, path: &[PathPart], next: Value) -> Value {
    let mut out = value.clone();
    set_into(&mut out, path, next);
    out
}

fn child_mut<'a>(value: &'a mut Value, part: &PathPart) -> Option<&'a mut Value> {
    match (value, part) {
        (Value::Object(map), PathPart::Key(key)) => map.get_mut(key),
        (Value::Array(items), PathPart::Index(index)) => items.get_mut(*index),
        _ => None,
    }
}

/// Chỉ xoá khoá của object; gốc, chỉ số mảng và đường dẫn thiếu để nguyên.
pub fn remove_at(value: &Value, path: &[PathPart]) -> Value {
    let mut out = value.clone();
    if let Some((PathPart::Key(key), parent)) = path.split_last() {
        let target = parent.iter().try_fold(&mut out, child_mut);
        if let Some(Value::Object(map)) = target {
            map.shift_remove(key);
        }
    }
    out
}

pub fn same_value(a: &Value, b: &Value) -> bool {
    // So chuỗi như `JSON.stringify`: `Value ==` bỏ qua thứ tự khoá.
    a.to_string().as_str() == b.to_string().as_str()
}
