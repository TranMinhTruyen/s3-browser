//! `commit` của MongoDB: ghi thay đổi của tab Data (mỗi dòng là một document) xuống một collection.
//!
//! Vị trí trong luồng: `impl Driver::commit` ở `actor` gọi `run`. FE gửi cột duy nhất `document`
//! với chuỗi Extended JSON canonical của cả document (`{"$numberInt":"5"}`...), đọc bằng
//! `serde_json` -> `JsonDoc` (giữ đúng kiểu Int32/Int64/Double/Date, đã kiểm bằng round-trip qua
//! `ejson`). Mỗi dòng đổi thành một lệnh `delete`/`update`/`insert` (xoá -> sửa -> thêm); sửa là
//! thay cả document theo `_id`.
//!
//! Object chỉ là giá trị kiểu khi khoá **đầu** là khoá thẻ; khoá thẻ đứng sau khoá thường là tên
//! trường. Không đọc thẳng `Document`: `bson` gặp khoá thẻ giữa object thì bỏ mất các khoá đã đọc,
//! Lưu sẽ xoá dữ liệu.
//!
//! Transaction chỉ có trên replica set và mongos (hỏi `hello` mỗi lần commit); standalone chạy
//! lần lượt, dừng ở lỗi đầu tiên và không rollback được: `CommitResult.transaction = false`,
//! `applied` là số lệnh đã ghi.

use super::actor::{Session, drive};
use super::ejson::document_to_string;
use super::error_text;
use super::shell::is_tag_key;
use crate::context::CancelSignal;
use crate::drivers::cancel_wait::CancelWait;
use crate::drivers::common::cancelled;
use crate::protocol::{
    CANCELLED, CommitFailure, CommitParams, CommitResult, DbError, DbResult, INVALID_REQUEST,
    SQL_ERROR,
};
use mongodb::bson::{Bson, Document, JavaScriptCodeWithScope, RawDocumentBuf, doc};
use mongodb::{ClientSession, Database};
use serde::de::value::MapAccessDeserializer;
use serde::de::{
    self, Deserialize, DeserializeSeed, Deserializer, IntoDeserializer, MapAccess, SeqAccess,
    Unexpected, Visitor,
};
use std::fmt;

const KEY_MAX: usize = 200;

/// Một lệnh cần chạy. `cmd` lỗi (JSON sai, thiếu `_id`) thì báo ở lúc chạy tới nó, không gửi gì.
struct Op {
    kind: &'static str,
    key: String,
    cmd: Result<Document, String>,
}

fn invalid(msg: &str) -> DbError {
    DbError::new(INVALID_REQUEST, msg)
}

/// Giá trị Extended JSON đọc theo luật "khoá đầu quyết định" (xem đầu file).
struct JsonValue(Bson);

/// Như `JsonValue`, nhưng phải là document.
struct JsonDoc(Document);

struct JsonVisitor;

/// Trả lại khoá đầu đã đọc rồi tới phần còn lại, để `bson` đọc object thẻ từ đầu.
struct TagMap<A> {
    first: Option<String>,
    rest: A,
}

impl<'de> Deserialize<'de> for JsonValue {
    fn deserialize<D: Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        d.deserialize_any(JsonVisitor).map(Self)
    }
}

impl<'de> Deserialize<'de> for JsonDoc {
    fn deserialize<D: Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        match d.deserialize_map(JsonVisitor)? {
            Bson::Document(doc) => Ok(Self(doc)),
            other => {
                let msg = format!("expected document, found extended JSON data type: {other}");
                Err(de::Error::invalid_type(Unexpected::Map, &msg.as_str()))
            }
        }
    }
}

impl<'de> Visitor<'de> for JsonVisitor {
    type Value = Bson;

    fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
        f.write_str("a Bson")
    }

    fn visit_bool<E>(self, v: bool) -> Result<Bson, E> {
        Ok(Bson::Boolean(v))
    }

    fn visit_i64<E>(self, v: i64) -> Result<Bson, E> {
        Ok(Bson::Int64(v))
    }

    /// `serde_json` đưa mọi số nguyên không âm vào đây: giữ luật Int32/Int64 của `bson`.
    fn visit_u64<E: de::Error>(self, v: u64) -> Result<Bson, E> {
        Bson::deserialize(v.into_deserializer())
    }

    fn visit_f64<E>(self, v: f64) -> Result<Bson, E> {
        Ok(Bson::Double(v))
    }

    fn visit_str<E>(self, v: &str) -> Result<Bson, E> {
        Ok(Bson::String(v.to_owned()))
    }

    fn visit_string<E>(self, v: String) -> Result<Bson, E> {
        Ok(Bson::String(v))
    }

    fn visit_unit<E>(self) -> Result<Bson, E> {
        Ok(Bson::Null)
    }

    fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> Result<Bson, A::Error> {
        let mut items = Vec::new();
        while let Some(JsonValue(item)) = seq.next_element()? {
            items.push(item);
        }
        Ok(Bson::Array(items))
    }

    fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> Result<Bson, A::Error> {
        let mut next = map.next_key::<String>()?;
        match next.as_deref() {
            Some("$code") => {
                let code: String = map.next_value()?;
                let Some(key) = map.next_key::<String>()? else {
                    return Ok(Bson::JavaScriptCode(code));
                };
                if key != "$scope" {
                    return Err(de::Error::unknown_field(&key, &["$scope"]));
                }
                let JsonDoc(scope) = map.next_value()?;
                Ok(Bson::JavaScriptCodeWithScope(JavaScriptCodeWithScope {
                    code,
                    scope,
                }))
            }
            Some("$scope") => {
                let JsonDoc(scope) = map.next_value()?;
                let Some(key) = map.next_key::<String>()? else {
                    return Err(de::Error::missing_field("$code"));
                };
                if key != "$code" {
                    return Err(de::Error::unknown_field(&key, &["$code"]));
                }
                let code = map.next_value()?;
                Ok(Bson::JavaScriptCodeWithScope(JavaScriptCodeWithScope {
                    code,
                    scope,
                }))
            }
            Some(key) if is_tag_key(key) => {
                let tag = TagMap {
                    first: next,
                    rest: map,
                };
                Bson::deserialize(MapAccessDeserializer::new(tag))
            }
            _ => {
                let mut doc = Document::new();
                while let Some(key) = next {
                    let JsonValue(value) = map.next_value()?;
                    doc.insert(key, value);
                    next = map.next_key()?;
                }
                Ok(Bson::Document(doc))
            }
        }
    }
}

impl<'de, A: MapAccess<'de>> MapAccess<'de> for TagMap<A> {
    type Error = A::Error;

    fn next_key_seed<K: DeserializeSeed<'de>>(
        &mut self,
        seed: K,
    ) -> Result<Option<K::Value>, A::Error> {
        match self.first.take() {
            Some(key) => seed.deserialize(key.into_deserializer()).map(Some),
            None => self.rest.next_key_seed(seed),
        }
    }

    fn next_value_seed<V: DeserializeSeed<'de>>(&mut self, seed: V) -> Result<V::Value, A::Error> {
        self.rest.next_value_seed(seed)
    }
}

fn parse_doc(s: &str) -> Result<Document, String> {
    serde_json::from_str::<JsonDoc>(s)
        .map(|d| d.0)
        .map_err(|e| format!("invalid JSON: {e}"))
}

/// `_id` của document gốc (chuỗi canonical của dòng).
fn id_of(original: &[Option<String>]) -> Result<Bson, String> {
    let text = original[0].as_deref().ok_or("document has no _id")?;
    parse_doc(text)?
        .remove("_id")
        .ok_or_else(|| "document has no _id".to_owned())
}

/// `_id=<ejson gọn>`, tối đa `KEY_MAX` ký tự.
fn key_of(id: Option<&Bson>) -> String {
    let Some(id) = id else {
        return "{}".to_owned();
    };
    let text = RawDocumentBuf::try_from(&doc! { "_id": id.clone() })
        .ok()
        .and_then(|raw| document_to_string(&raw).ok())
        // `{"_id":<giá trị>}` -> `<giá trị>`.
        .and_then(|s| {
            s.strip_prefix("{\"_id\":")
                .and_then(|s| s.strip_suffix('}'))
                .map(str::to_owned)
        })
        .unwrap_or_else(|| "?".to_owned());
    let key = format!("_id={text}");
    match key.char_indices().nth(KEY_MAX) {
        Some((cut, _)) => format!("{}…", &key[..cut]),
        None => key,
    }
}

/// Dựng các lệnh theo thứ tự xoá -> sửa -> thêm.
fn plan(coll: &str, p: &CommitParams) -> Vec<Op> {
    let mut ops = Vec::with_capacity(p.deletes.len() + p.updates.len() + p.inserts.len());
    for d in &p.deletes {
        let id = id_of(&d.original);
        ops.push(Op {
            kind: "delete",
            key: key_of(id.as_ref().ok()),
            cmd: id
                .map(|id| doc! { "delete": coll, "deletes": [{ "q": { "_id": id }, "limit": 1 }] }),
        });
    }
    for u in &p.updates {
        let id = id_of(&u.original);
        let key = key_of(id.as_ref().ok());
        let cmd = id.and_then(|id| {
            let new = u
                .changes
                .get("document")
                .and_then(Option::as_deref)
                .ok_or("missing new document")?;
            Ok(doc! { "update": coll, "updates": [{
                "q": { "_id": id }, "u": parse_doc(new)?, "multi": false, "upsert": false,
            }] })
        });
        ops.push(Op {
            kind: "update",
            key,
            cmd,
        });
    }
    for row in &p.inserts {
        // Ô trống = document rỗng (server gán `_id`).
        let new = match row[0].as_deref() {
            None | Some("") => Ok(Document::new()),
            Some(s) => parse_doc(s),
        };
        ops.push(Op {
            kind: "insert",
            key: key_of(new.as_ref().ok().and_then(|d| d.get("_id"))),
            cmd: new.map(|d| doc! { "insert": coll, "documents": [d] }),
        });
    }
    ops
}

/// Chạy một lệnh ghi: `Ok(Err(message))` là lệnh thất bại (đưa vào `failure`), `Err` chỉ khi huỷ.
async fn run_op(
    db: &Database,
    cmd: Document,
    session: Option<&mut ClientSession>,
    wait: &CancelWait<'_>,
) -> DbResult<Result<(), String>> {
    let reply = match session {
        Some(s) => drive(db.run_command(cmd).session(s), wait).await,
        None => drive(db.run_command(cmd), wait).await,
    };
    let reply = match reply {
        Ok(r) => r,
        Err(e) if e.code == CANCELLED => return Err(e),
        Err(e) => return Ok(Err(e.message)),
    };
    // Lệnh ghi vẫn `ok: 1` khi có `writeErrors`.
    if let Some(Bson::Array(errors)) = reply.get("writeErrors")
        && let Some(Bson::Document(e)) = errors.first()
    {
        let message = e.get_str("errmsg").unwrap_or("unknown error");
        return Ok(Err(message.to_owned()));
    }
    let n = match reply.get("n") {
        Some(Bson::Int32(n)) => i64::from(*n),
        Some(Bson::Int64(n)) => *n,
        _ => 0,
    };
    Ok(if n == 1 {
        Ok(())
    } else {
        Err(format!("expected 1 document, matched {n}"))
    })
}

/// Server hỗ trợ transaction không: replica set (`setName`) hoặc mongos (`msg = isdbgrid`).
async fn supports_transaction(session: &Session, cancel: &CancelSignal) -> DbResult<bool> {
    let hello = drive(
        session
            .client
            .database("admin")
            .run_command(doc! { "hello": 1 }),
        &CancelWait::app(cancel),
    )
    .await?;
    Ok(matches!(hello.get("setName"), Some(Bson::String(_)))
        || hello.get_str("msg") == Ok("isdbgrid"))
}

/// Ghi `p` xuống collection `p.table` của database `p.schema`.
pub(super) async fn run(
    session: &Session,
    p: &CommitParams,
    cancel: &CancelSignal,
) -> DbResult<CommitResult> {
    if p.columns != ["document"] {
        return Err(invalid("columns must be [\"document\"]"));
    }
    let bad_row = p.deletes.iter().any(|d| d.original.len() != 1)
        || p.updates.iter().any(|u| u.original.len() != 1)
        || p.inserts.iter().any(|r| r.len() != 1);
    if bad_row {
        return Err(invalid("row length does not match columns"));
    }
    let ops = plan(&p.table, p);
    let total = ops.len();
    if total == 0 {
        return Ok(CommitResult::committed(0));
    }
    let db = session.client.database(&p.schema);
    let failure = |op: &Op, message: String| CommitFailure {
        kind: op.kind,
        key: op.key.clone(),
        message,
    };

    if !supports_transaction(session, cancel).await? {
        // Standalone: không rollback được, dừng ở lỗi đầu tiên. Mỗi lệnh ghi thật ngay nên huỷ
        // xong vẫn chờ server trả lời.
        let wait = CancelWait::user(cancel);
        for (applied, op) in ops.iter().enumerate() {
            let outcome = match &op.cmd {
                _ if wait.is_cancelled() => Err(cancelled()),
                Ok(cmd) => run_op(&db, cmd.clone(), None, &wait).await,
                Err(m) => Ok(Err(m.clone())),
            };
            let failed = match outcome {
                Ok(Ok(())) => continue,
                Ok(Err(message)) => failure(op, message),
                // Đã ghi một phần: phải báo số đã ghi.
                Err(_) if applied > 0 => CommitFailure {
                    kind: CANCELLED,
                    key: String::new(),
                    message: String::new(),
                },
                Err(e) => return Err(e),
            };
            return Ok(CommitResult {
                applied,
                total,
                transaction: false,
                failure: Some(failed),
            });
        }
        return Ok(CommitResult {
            applied: total,
            total,
            transaction: false,
            failure: None,
        });
    }

    let sql_err = |e: mongodb::error::Error| DbError::new(SQL_ERROR, error_text(&e));
    let mut s = session.client.start_session().await.map_err(sql_err)?;
    s.start_transaction().await.map_err(sql_err)?;
    let wait = CancelWait::app(cancel);
    for op in &ops {
        let outcome = match &op.cmd {
            Ok(cmd) => run_op(&db, cmd.clone(), Some(&mut s), &wait).await,
            Err(m) => Ok(Err(m.clone())),
        };
        // Huỷ hoặc lệnh lỗi: bỏ transaction (lỗi của abort không còn ý nghĩa).
        let result = match outcome {
            Ok(Ok(())) => continue,
            Ok(Err(message)) => Ok(CommitResult::rolled_back(total, failure(op, message))),
            Err(e) => Err(e),
        };
        let _ = s.abort_transaction().await;
        return result;
    }
    // Huỷ trước `COMMIT`: `drive` không gửi, thả `s` là transaction bị abort.
    drive(s.commit_transaction(), &CancelWait::user(cancel)).await?;
    Ok(CommitResult::committed(total))
}

#[cfg(test)]
#[path = "../../../tests/unit/drivers/mongodb/commit.rs"]
mod tests;
