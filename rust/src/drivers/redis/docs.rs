//! Đọc reply của `COMMAND DOCS` thành danh sách lệnh kèm cú pháp, cho gợi ý trong editor Redis.
//!
//! Vị trí trong luồng: `actor` (`schema_metadata`) gửi `COMMAND DOCS` rồi đưa reply thô cho
//! `commands` ở đây; file này thuần (không chạm mạng) nên test được bằng `redis::Value` dựng tay.
//!
//! Reply là map `tên lệnh -> doc`; RESP3 trả `Value::Map`, RESP2 trả mảng phẳng xen kẽ khoá/giá
//! trị. Danh sách cờ có thể là `Value::Array` hoặc `Value::Set`. Chỗ nào sai dạng thì bỏ qua phần
//! tử đó (server khác phiên bản có thể thêm khoá mới), không báo lỗi.
//!
//! Khái niệm Rust: `Value` là enum `redis::Value`; `match`/`let ... else` bóc từng biến thể, trả
//! `None` (dấu `?` trên `Option`) khi gặp dạng không mong đợi. `&'a Value` mượn thẳng từ reply nên
//! không sao chép dữ liệu.

use crate::protocol::CommandDoc;
use redis::Value;

/// Cặp khoá/giá trị mượn từ reply.
type Pairs<'a> = Vec<(&'a Value, &'a Value)>;

/// Các cặp của một map RESP3 hoặc mảng phẳng RESP2; `None` nếu không phải hai dạng đó.
fn pairs(v: &Value) -> Option<Pairs<'_>> {
    match v {
        Value::Map(m) => Some(m.iter().map(|(k, v)| (k, v)).collect()),
        Value::Array(a) => Some(a.as_chunks::<2>().0.iter().map(|[k, v]| (k, v)).collect()),
        _ => None,
    }
}

/// Chuỗi của `BulkString`/`SimpleString` (UTF-8); dạng khác là `None`.
fn text(v: &Value) -> Option<&str> {
    match v {
        Value::BulkString(b) => std::str::from_utf8(b).ok(),
        Value::SimpleString(s) => Some(s),
        _ => None,
    }
}

/// Giá trị của khoá `key` trong `pairs`.
fn field<'a>(pairs: &[(&'a Value, &'a Value)], key: &str) -> Option<&'a Value> {
    pairs
        .iter()
        .find(|(k, _)| text(k) == Some(key))
        .map(|(_, v)| *v)
}

/// Chuỗi của khoá `key`.
fn field_text<'a>(pairs: &[(&'a Value, &'a Value)], key: &str) -> Option<&'a str> {
    field(pairs, key).and_then(text)
}

/// Phần tử của danh sách (`Array` hoặc `Set`); dạng khác coi như rỗng.
fn list(v: Option<&Value>) -> &[Value] {
    match v {
        Some(Value::Array(a) | Value::Set(a)) => a,
        _ => &[],
    }
}

/// Danh sách cờ của khoá `key` có chứa `flag` không.
fn has_flag(pairs: &[(&Value, &Value)], key: &str, flag: &str) -> bool {
    list(field(pairs, key))
        .iter()
        .any(|v| text(v) == Some(flag))
}

/// Danh sách lệnh và lệnh con của reply `COMMAND DOCS`, sắp theo tên; bỏ lệnh `deprecated` và
/// `syscmd`. Reply không phải map/mảng thì `None`.
pub fn commands(reply: &Value) -> Option<Vec<CommandDoc>> {
    let mut out = Vec::new();
    for (key, doc) in pairs(reply)? {
        if let Some(name) = text(key) {
            push_command(&mut out, name.replace('|', " ").to_uppercase(), doc);
        }
    }
    out.sort_unstable_by(|a, b| a.name.cmp(&b.name));
    Some(out)
}

/// Thêm lệnh `name` (đã viết hoa) và các lệnh con của nó vào `out`.
fn push_command(out: &mut Vec<CommandDoc>, name: String, doc: &Value) {
    let Some(doc) = pairs(doc) else { return };
    if has_flag(&doc, "doc_flags", "deprecated") || has_flag(&doc, "doc_flags", "syscmd") {
        return;
    }
    // Lệnh con: `config|get` thay `|` bằng dấu cách; tên không có `|` thì ghép sau tên cha.
    if let Some(subs) = field(&doc, "subcommands").and_then(pairs) {
        for (key, sub) in subs {
            let Some(key) = text(key) else { continue };
            let sub_name = if key.contains('|') {
                key.replace('|', " ")
            } else {
                format!("{name} {key}")
            };
            push_command(out, sub_name.to_uppercase(), sub);
        }
    }
    out.push(CommandDoc {
        syntax: render_syntax(&name, list(field(&doc, "arguments"))),
        summary: field_text(&doc, "summary").unwrap_or_default().to_owned(),
        group: field_text(&doc, "group").unwrap_or_default().to_owned(),
        name,
    });
}

/// Cú pháp một lệnh: `name` rồi từng đối số cách nhau một dấu cách, ví dụ `DEL key [key ...]`.
pub fn render_syntax(name: &str, arguments: &[Value]) -> String {
    let mut out = name.to_owned();
    for arg in arguments {
        if let Some(s) = render_arg(arg) {
            out.push(' ');
            out.push_str(&s);
        }
    }
    out
}

/// Cú pháp của một đối số; `None` nếu không đọc được hoặc rỗng.
fn render_arg(arg: &Value) -> Option<String> {
    let p = pairs(arg)?;
    let name = field_text(&p, "name").unwrap_or_default();
    let ty = field_text(&p, "type")?;
    let token = field_text(&p, "token");
    let optional = has_flag(&p, "flags", "optional");
    let multiple = has_flag(&p, "flags", "multiple");
    // `multiple_token` chỉ có nghĩa khi đối số có token để lặp lại.
    let multiple_token = has_flag(&p, "flags", "multiple_token") && token.is_some();

    let children = || {
        list(field(&p, "arguments"))
            .iter()
            .filter_map(render_arg)
            .collect::<Vec<_>>()
    };
    let mut body = match ty {
        "pure-token" => token.unwrap_or(name).to_owned(),
        "oneof" => children().join(" | "),
        "block" => children().join(" "),
        _ => field_text(&p, "display_text").unwrap_or(name).to_owned(),
    };
    if body.is_empty() {
        return None;
    }
    if ty == "oneof" && (token.is_some() || multiple || !optional) {
        body = format!("<{body}>");
    }
    if multiple && !multiple_token {
        body = format!("{body} [{body} ...]");
    }
    // Token của `pure-token` đã là thân, không ghép thêm.
    let token = token.filter(|_| ty != "pure-token");
    let mut s = match token {
        Some(t) => format!("{t} {body}"),
        None => body.clone(),
    };
    if let (true, Some(t)) = (multiple && multiple_token, token) {
        s.push_str(&format!(" [{t} {body} ...]"));
    }
    Some(if optional { format!("[{s}]") } else { s })
}

#[cfg(test)]
#[path = "../../../tests/unit/drivers/redis/docs.rs"]
mod tests;
