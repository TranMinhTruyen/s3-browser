//! Dựng câu của lệnh `commit` (phần dùng chung, thuần: không chạm mạng hay database).
//!
//! Vị trí trong luồng: `impl Driver::commit` của từng driver đọc `table_info`, gọi `plan` ở đây để
//! có danh sách câu đã gắn tham số (đúng thứ tự: xoá -> sửa -> thêm), rồi tự chạy chúng trong một
//! transaction theo API của driver. Mọi giá trị người dùng đi qua tham số, không nối vào SQL;
//! tên bảng/cột đi qua `quote_ident` của driver.

use crate::protocol::{
    ColumnInfo, CommitFailure, CommitParams, CommitResult, DbError, DbResult, INVALID_REQUEST,
};
use std::borrow::Cow;
use std::collections::HashMap;

/// Dạng SQL của driver: kiểu placeholder và cú pháp `INSERT` không cột.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Dialect {
    Sqlite,
    Postgres,
    MySql,
    SqlServer,
}

/// Giá trị một tham số; luôn bind, không bao giờ nối vào SQL.
#[derive(Debug, PartialEq, Eq)]
pub enum Param {
    /// SQL Server không dùng (NULL viết thẳng vào câu, xem `Binder::bind`).
    Null,
    Text(String),
    /// Cột nhị phân (không dùng cho PostgreSQL: nó nhận `Text` dạng `\x..` rồi `CAST`).
    Bytes(Vec<u8>),
}

/// Một câu cần chạy cùng thông tin để báo lỗi.
#[derive(Debug, PartialEq, Eq)]
pub struct Planned {
    /// `update`, `insert` hoặc `delete`.
    pub kind: &'static str,
    /// Giá trị nhận diện dòng (xem `CommitFailure::key`).
    pub key: String,
    pub sql: String,
    pub params: Vec<Param>,
    /// Giá trị của thay đổi này không bind được (hex sai): chạy tới nó thì báo lỗi, không gửi SQL.
    pub error: Option<String>,
}

impl Planned {
    pub fn failure(&self, message: impl Into<String>) -> CommitFailure {
        CommitFailure {
            kind: self.kind,
            key: self.key.clone(),
            message: message.into(),
        }
    }
}

impl CommitResult {
    /// Đã ghi hết `total` câu.
    pub fn committed(total: usize) -> Self {
        Self {
            applied: total,
            total,
            transaction: true,
            failure: None,
        }
    }

    /// Một câu lỗi, transaction đã rollback nên không có gì được ghi.
    pub fn rolled_back(total: usize, failure: CommitFailure) -> Self {
        Self {
            applied: 0,
            total,
            transaction: true,
            failure: Some(failure),
        }
    }
}

/// Thông báo khi câu UPDATE/DELETE không ảnh hưởng đúng 1 dòng.
pub fn row_count_message(n: u64) -> String {
    format!("expected 1 row, matched {n}")
}

fn invalid(msg: impl Into<String>) -> DbError {
    DbError::new(INVALID_REQUEST, msg)
}

/// Cột nhị phân theo kiểu khai báo (`blob`, `binary`/`varbinary`, `bytea`, `image`).
fn is_binary(ty: &str) -> bool {
    let ty = ty.to_ascii_lowercase();
    ["blob", "binary", "bytea", "image"]
        .iter()
        .any(|k| ty.contains(k))
}

/// Cột số nguyên theo tên kiểu mà `schema::table_info` của dialect trả về (không phân biệt hoa
/// thường, khớp nguyên chuỗi). Tách theo dialect để tên kiểu của dialect này không khớp nhầm kiểu
/// cùng tên của dialect khác (ví dụ domain PostgreSQL tên `int` nền text).
fn is_integer(dialect: Dialect, ty: &str) -> bool {
    let names: &[&str] = match dialect {
        Dialect::SqlServer => &["tinyint", "smallint", "int", "bigint"],
        Dialect::Postgres => &["smallint", "integer", "bigint"],
        Dialect::Sqlite | Dialect::MySql => &[],
    };
    names.iter().any(|n| ty.eq_ignore_ascii_case(n))
}

/// `2.0` -> `2` (dạng `[+|-]` chữ số `.` toàn số 0); mọi dạng khác (`2.5`, `1e0`, ` 2.0`, `.0`, `abc`)
/// giữ nguyên để server báo lỗi như cũ. Chỉ bỏ phần lẻ toàn số 0 nên không mất giá trị.
fn integral_text(v: &str) -> &str {
    let Some((int, frac)) = v.split_once('.') else {
        return v;
    };
    let digits = int.strip_prefix(['+', '-']).unwrap_or(int);
    if !digits.is_empty()
        && digits.bytes().all(|b| b.is_ascii_digit())
        && frac.bytes().all(|b| b == b'0')
    {
        int
    } else {
        v
    }
}

/// Số dạng chuẩn: `i64` in lại giống hệt (loại `007`, `+5`, `-0`) hoặc `-?(0|[1-9]\d*).\d+` hữu hạn.
fn is_canonical_number(v: &str) -> bool {
    if v.parse::<i64>().is_ok_and(|n| n.to_string() == v) {
        return true;
    }
    let Some((int, frac)) = v.split_once('.') else {
        return false;
    };
    let digits = int.strip_prefix('-').unwrap_or(int);
    let int_ok = digits == "0"
        || (digits
            .bytes()
            .next()
            .is_some_and(|b| (b'1'..=b'9').contains(&b))
            && digits.bytes().all(|b| b.is_ascii_digit()));
    int_ok
        && !frac.is_empty()
        && frac.bytes().all(|b| b.is_ascii_digit())
        && v.parse::<f64>().is_ok_and(f64::is_finite)
}

/// Tên kiểu dùng trong `CAST` của PostgreSQL. Ép tường minh sang `character varying(n)`,
/// `character(n)`, `bit(n)`, `bit varying(n)` (kể cả mảng) cắt/đệm im lặng, còn gán ngầm thì server
/// báo `value too long`; nên bỏ độ dài để server áp luật gán của cột. `character(n)` thành `bpchar`
/// (không độ dài nghĩa là `character(1)`), `bit(n)` thành `bit varying`. Kiểu làm tròn
/// (numeric/time/timestamp/interval) giữ nguyên vì CAST và gán cho cùng kết quả.
fn pg_cast_type(ty: &str) -> Cow<'_, str> {
    let (base, arr) = ty.split_at(ty.find('[').unwrap_or(ty.len()));
    if !base.ends_with(')') {
        return Cow::Borrowed(ty);
    }
    let lower = base.to_ascii_lowercase();
    let name = if lower.starts_with("character varying(") {
        "character varying"
    } else if lower.starts_with("character(") {
        "bpchar"
    } else if lower.starts_with("bit varying(") || lower.starts_with("bit(") {
        "bit varying"
    } else {
        return Cow::Borrowed(ty);
    };
    Cow::Owned(format!("{name}{arr}"))
}

/// `0x0aff` -> byte; sai định dạng thì `None`.
fn decode_hex(s: &str) -> Option<Vec<u8>> {
    let digits = s.strip_prefix("0x").or_else(|| s.strip_prefix("0X"))?;
    if !digits.is_ascii() || digits.len() % 2 != 0 {
        return None;
    }
    digits
        .as_bytes()
        .chunks(2)
        .map(|pair| {
            let hi = char::from(pair[0]).to_digit(16)?;
            let lo = char::from(pair[1]).to_digit(16)?;
            u8::try_from(hi * 16 + lo).ok()
        })
        .collect()
}

/// Cắt còn tối đa `max` ký tự (kể cả dấu `…`), theo ranh giới ký tự.
fn clip(s: &str, max: usize) -> String {
    if s.chars().count() <= max {
        return s.to_owned();
    }
    let mut out: String = s.chars().take(max - 1).collect();
    out.push('…');
    out
}

/// `c=v, c=v` (NULL viết `NULL`); mỗi giá trị ≤ 50 ký tự, cả chuỗi ≤ 200.
fn key_text<'a>(pairs: impl Iterator<Item = (&'a str, Option<&'a str>)>) -> String {
    let joined = pairs
        .map(|(c, v)| {
            format!(
                "{c}={}",
                v.map_or_else(|| "NULL".to_owned(), |v| clip(v, 50))
            )
        })
        .collect::<Vec<_>>()
        .join(", ");
    clip(&joined, 200)
}

/// Gom tham số của một câu và sinh placeholder theo dialect.
struct Binder<'a> {
    dialect: Dialect,
    cols: &'a [&'a ColumnInfo],
    params: Vec<Param>,
    error: Option<String>,
}

impl<'a> Binder<'a> {
    fn new(dialect: Dialect, cols: &'a [&'a ColumnInfo]) -> Self {
        Self {
            dialect,
            cols,
            params: Vec::new(),
            error: None,
        }
    }

    /// Thêm tham số cho `v` của cột `i`, trả placeholder để chèn vào câu.
    ///
    /// SQL Server: NULL viết thẳng từ khoá `NULL` (tham số NULL của nó là NVARCHAR, server không ép
    /// ngầm sang varbinary/image). Cột số nguyên (SQL Server, PostgreSQL) nhận `2.0` thành `2`.
    fn bind(&mut self, i: usize, v: Option<&str>) -> String {
        let col = self.cols[i];
        let param = match v {
            None if self.dialect == Dialect::SqlServer => return "NULL".to_owned(),
            None => Param::Null,
            Some(v) if is_binary(&col.ty) => match decode_hex(v) {
                // PostgreSQL nhận text `\x..` rồi `CAST AS bytea`.
                Some(_) if self.dialect == Dialect::Postgres => {
                    Param::Text(format!("\\x{}", &v[2..]))
                }
                Some(bytes) => Param::Bytes(bytes),
                None => {
                    self.error.get_or_insert_with(|| {
                        format!("invalid hex value for column {}", col.name)
                    });
                    Param::Null
                }
            },
            // Cột SQLite không khai báo kiểu (affinity BLOB): `5 = '5'` sai nên ép số dạng chuẩn.
            // Đánh đổi: text `'5'` lưu trong cột không kiểu không khớp nữa.
            Some(v)
                if self.dialect == Dialect::Sqlite
                    && col.ty.trim().is_empty()
                    && is_canonical_number(v) =>
            {
                self.params.push(Param::Text(v.to_owned()));
                return "CAST(? AS NUMERIC)".to_owned();
            }
            Some(v) if is_integer(self.dialect, &col.ty) => {
                Param::Text(integral_text(v).to_owned())
            }
            Some(v) => Param::Text(v.to_owned()),
        };
        self.params.push(param);
        let n = self.params.len();
        match self.dialect {
            Dialect::Sqlite | Dialect::MySql => "?".to_owned(),
            Dialect::Postgres => format!("CAST(${n} AS {})", pg_cast_type(&col.ty)),
            Dialect::SqlServer => format!("@P{n}"),
        }
    }

    /// `col = <p> AND col IS NULL ...` theo giá trị gốc của các cột khoá.
    fn where_clause(
        &mut self,
        quote: fn(&str) -> String,
        keys: &[usize],
        original: &[Option<String>],
    ) -> String {
        let mut parts = Vec::with_capacity(keys.len());
        for &i in keys {
            let name = quote(&self.cols[i].name);
            match &original[i] {
                None => parts.push(format!("{name} IS NULL")),
                v => {
                    let ph = self.bind(i, v.as_deref());
                    parts.push(format!("{name} = {ph}"));
                }
            }
        }
        parts.join(" AND ")
    }

    fn finish(self, kind: &'static str, key: String, sql: String) -> Planned {
        Planned {
            kind,
            key,
            sql,
            params: self.params,
            error: self.error,
        }
    }
}

/// Dựng các câu của `p`: mọi xoá, rồi mọi sửa, rồi mọi thêm (xoá trước để giải phóng khoá UNIQUE).
/// `table_columns` là cột thật của bảng (`table_info`), `quote` là `quote_ident` của driver.
/// `invalidRequest` khi dữ liệu không khớp `columns` hoặc cột không có trong bảng.
pub fn plan(
    dialect: Dialect,
    quote: fn(&str) -> String,
    p: &CommitParams,
    table_columns: &[ColumnInfo],
) -> DbResult<Vec<Planned>> {
    if p.columns.is_empty() {
        return Err(invalid("columns must not be empty"));
    }
    let cols = p
        .columns
        .iter()
        .map(|c| {
            table_columns
                .iter()
                .find(|t| t.name == *c)
                .ok_or_else(|| invalid(format!("unknown column {c}")))
        })
        .collect::<DbResult<Vec<_>>>()?;
    let width = cols.len();
    let row_ok = |r: &[Option<String>]| r.len() == width;
    if !p.deletes.iter().all(|d| row_ok(&d.original))
        || !p.updates.iter().all(|u| row_ok(&u.original))
        || !p.inserts.iter().all(|r| row_ok(r))
    {
        return Err(invalid("row length does not match columns"));
    }
    let index: HashMap<&str, usize> = p
        .columns
        .iter()
        .enumerate()
        .map(|(i, c)| (c.as_str(), i))
        .collect();
    if p.updates
        .iter()
        .any(|u| u.changes.is_empty() || u.changes.keys().any(|c| !index.contains_key(c.as_str())))
    {
        return Err(invalid("update changes do not match columns"));
    }

    // Cột khoá: PK theo thứ tự `pk`; không có PK thì mọi cột (số dòng khớp được kiểm ở lúc chạy).
    let mut keys: Vec<usize> = (0..width).filter(|&i| cols[i].pk > 0).collect();
    keys.sort_by_key(|&i| cols[i].pk);
    if keys.is_empty() {
        keys = (0..width).collect();
    }
    let table = format!("{}.{}", quote(&p.schema), quote(&p.table));
    let key_of = |original: &[Option<String>]| {
        key_text(
            keys.iter()
                .map(|&i| (p.columns[i].as_str(), original[i].as_deref())),
        )
    };

    let mut out = Vec::with_capacity(p.deletes.len() + p.updates.len() + p.inserts.len());
    for d in &p.deletes {
        let mut b = Binder::new(dialect, &cols);
        let wh = b.where_clause(quote, &keys, &d.original);
        out.push(b.finish(
            "delete",
            key_of(&d.original),
            format!("DELETE FROM {table} WHERE {wh}"),
        ));
    }
    for u in &p.updates {
        let mut b = Binder::new(dialect, &cols);
        // Theo thứ tự `columns` để câu sinh ra ổn định.
        let sets = (0..width)
            .filter_map(|i| u.changes.get(&p.columns[i]).map(|v| (i, v)))
            .map(|(i, v)| {
                let ph = b.bind(i, v.as_deref());
                format!("{} = {ph}", quote(&cols[i].name))
            })
            .collect::<Vec<_>>()
            .join(", ");
        let wh = b.where_clause(quote, &keys, &u.original);
        out.push(b.finish(
            "update",
            key_of(&u.original),
            format!("UPDATE {table} SET {sets} WHERE {wh}"),
        ));
    }
    for row in &p.inserts {
        let mut b = Binder::new(dialect, &cols);
        let given: Vec<usize> = (0..width).filter(|&i| row[i].is_some()).collect();
        let (key, sql) = if given.is_empty() {
            let sql = match dialect {
                Dialect::MySql => format!("INSERT INTO {table} () VALUES ()"),
                _ => format!("INSERT INTO {table} DEFAULT VALUES"),
            };
            ("DEFAULT VALUES".to_owned(), sql)
        } else {
            let names = given
                .iter()
                .map(|&i| quote(&cols[i].name))
                .collect::<Vec<_>>()
                .join(", ");
            let values = given
                .iter()
                .map(|&i| b.bind(i, row[i].as_deref()))
                .collect::<Vec<_>>()
                .join(", ");
            let key = key_text(
                given
                    .iter()
                    .map(|&i| (p.columns[i].as_str(), row[i].as_deref())),
            );
            (
                key,
                format!("INSERT INTO {table} ({names}) VALUES ({values})"),
            )
        };
        out.push(b.finish("insert", key, sql));
    }
    Ok(out)
}

#[cfg(test)]
#[path = "../../tests/unit/drivers/commit.rs"]
mod tests;
