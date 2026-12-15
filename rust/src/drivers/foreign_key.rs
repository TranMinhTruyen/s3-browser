//! Dựng câu `ALTER TABLE ... ADD CONSTRAINT ... FOREIGN KEY` của lệnh `createForeignKey` (phần dùng
//! chung, thuần: không chạm mạng hay database).
//!
//! Vị trí trong luồng: `impl Driver::create_foreign_key` của PostgreSQL, MySQL/MariaDB, SQL Server
//! gọi `build_sql` ở đây rồi (khi không phải `dryRun`) tự chạy đúng một câu theo API của driver.
//! `dryRun` và chạy thật dùng chung hàm này nên câu người dùng xem trước luôn là câu được chạy.

use crate::drivers::commit::Dialect;
use crate::protocol::{CreateForeignKeyParams, DbError, DbResult, INVALID_REQUEST};

/// Hành động `ON DELETE`/`ON UPDATE` mỗi dialect nhận; câu SQL chỉ ghép từ các hằng này,
/// không bao giờ ghép chuỗi của người gọi.
fn actions(dialect: Dialect) -> Option<&'static [&'static str]> {
    match dialect {
        Dialect::Postgres => Some(&[
            "NO ACTION",
            "RESTRICT",
            "CASCADE",
            "SET NULL",
            "SET DEFAULT",
        ]),
        Dialect::MySql => Some(&["NO ACTION", "RESTRICT", "CASCADE", "SET NULL"]),
        Dialect::SqlServer => Some(&["NO ACTION", "CASCADE", "SET NULL", "SET DEFAULT"]),
        // SQLite không thêm khoá ngoại bằng ALTER TABLE.
        Dialect::Sqlite => None,
    }
}

/// Đối chiếu `value` với danh sách của dialect, trả hằng `'static` tương ứng.
fn pick(list: &'static [&'static str], value: &str, what: &str) -> DbResult<&'static str> {
    list.iter()
        .find(|a| **a == value)
        .copied()
        .ok_or_else(|| DbError::new(INVALID_REQUEST, format!("invalid {what} action")))
}

/// Dựng câu thêm khoá ngoại. Mọi tên đi qua `quote` của driver; `name` rỗng sau `trim` hoặc hành
/// động ngoài danh sách của dialect là `invalidRequest`. Không kiểm kiểu cột (database báo lỗi).
pub fn build_sql(
    dialect: Dialect,
    p: &CreateForeignKeyParams,
    quote: fn(&str) -> String,
) -> DbResult<String> {
    let list =
        actions(dialect).ok_or_else(|| DbError::new(INVALID_REQUEST, "dialect not supported"))?;
    let name = p.name.trim();
    if name.is_empty() {
        return Err(DbError::new(
            INVALID_REQUEST,
            "constraint name must not be empty",
        ));
    }
    let on_delete = pick(list, &p.on_delete, "onDelete")?;
    let on_update = pick(list, &p.on_update, "onUpdate")?;
    Ok(format!(
        "ALTER TABLE {}.{} ADD CONSTRAINT {} FOREIGN KEY ({}) REFERENCES {}.{} ({}) \
         ON DELETE {on_delete} ON UPDATE {on_update}",
        quote(&p.schema),
        quote(&p.table),
        quote(name),
        quote(&p.column),
        quote(&p.ref_schema),
        quote(&p.ref_table),
        quote(&p.ref_column),
    ))
}

#[cfg(test)]
#[path = "../../tests/unit/drivers/foreign_key.rs"]
mod tests;
