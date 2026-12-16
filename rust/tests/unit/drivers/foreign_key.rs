//! Test của `drivers::foreign_key::build_sql` (N21): dựng câu thuần, không chạm database.

use super::*;
use serde_json::json;

fn pg(s: &str) -> String {
    format!("\"{}\"", s.replace('"', "\"\""))
}

fn my(s: &str) -> String {
    format!("`{}`", s.replace('`', "``"))
}

fn ms(s: &str) -> String {
    format!("[{}]", s.replace(']', "]]"))
}

/// Quote giả để kiểm từng tên đều đi qua `quote` và đúng vị trí.
fn tag(s: &str) -> String {
    format!("<{s}>")
}

fn params(over: serde_json::Value) -> CreateForeignKeyParams {
    let mut base = json!({
        "connId": 1, "schema": "public", "table": "orders", "column": "user_id",
        "refSchema": "ref_s", "refTable": "users", "refColumn": "id",
        "name": "fk_orders_user_id", "onDelete": "NO ACTION", "onUpdate": "CASCADE"
    });
    for (k, v) in over.as_object().unwrap() {
        base[k] = v.clone();
    }
    serde_json::from_value(base).unwrap()
}

fn code<T: std::fmt::Debug>(r: DbResult<T>) -> &'static str {
    r.unwrap_err().code
}

#[test]
fn postgres_sql_matches_the_contract_example() {
    let p = params(json!({"refSchema": "public"}));
    assert_eq!(
        build_sql(Dialect::Postgres, &p, pg).unwrap(),
        "ALTER TABLE \"public\".\"orders\" ADD CONSTRAINT \"fk_orders_user_id\" FOREIGN KEY (\"user_id\") \
         REFERENCES \"public\".\"users\" (\"id\") ON DELETE NO ACTION ON UPDATE CASCADE"
    );
}

#[test]
fn mysql_sql_uses_backticks() {
    let p = params(json!({"schema": "s3b", "refSchema": "s3b"}));
    assert_eq!(
        build_sql(Dialect::MySql, &p, my).unwrap(),
        "ALTER TABLE `s3b`.`orders` ADD CONSTRAINT `fk_orders_user_id` FOREIGN KEY (`user_id`) \
         REFERENCES `s3b`.`users` (`id`) ON DELETE NO ACTION ON UPDATE CASCADE"
    );
}

#[test]
fn sqlserver_sql_uses_brackets() {
    let p = params(json!({"schema": "dbo", "refSchema": "dbo", "onDelete": "SET NULL"}));
    assert_eq!(
        build_sql(Dialect::SqlServer, &p, ms).unwrap(),
        "ALTER TABLE [dbo].[orders] ADD CONSTRAINT [fk_orders_user_id] FOREIGN KEY ([user_id]) \
         REFERENCES [dbo].[users] ([id]) ON DELETE SET NULL ON UPDATE CASCADE"
    );
}

#[test]
fn every_identifier_goes_through_quote_in_the_right_slot() {
    let p = params(json!({}));
    assert_eq!(
        build_sql(Dialect::Postgres, &p, tag).unwrap(),
        "ALTER TABLE <public>.<orders> ADD CONSTRAINT <fk_orders_user_id> FOREIGN KEY (<user_id>) \
         REFERENCES <ref_s>.<users> (<id>) ON DELETE NO ACTION ON UPDATE CASCADE"
    );
}

#[test]
fn quote_characters_dots_and_spaces_in_names_are_escaped_per_dialect() {
    let p = params(json!({
        "schema": "s\"1", "table": "o.t x", "column": "c\"d", "refSchema": "r s",
        "refTable": "t.u", "refColumn": "i\"d", "name": "fk \"a.b\""
    }));
    let sql = build_sql(Dialect::Postgres, &p, pg).unwrap();
    assert_eq!(
        sql,
        "ALTER TABLE \"s\"\"1\".\"o.t x\" ADD CONSTRAINT \"fk \"\"a.b\"\"\" FOREIGN KEY (\"c\"\"d\") \
         REFERENCES \"r s\".\"t.u\" (\"i\"\"d\") ON DELETE NO ACTION ON UPDATE CASCADE"
    );

    let p = params(json!({
        "schema": "s`1", "table": "o.t x", "column": "c`d", "refSchema": "r s",
        "refTable": "t.u", "refColumn": "i`d", "name": "fk `a`"
    }));
    assert_eq!(
        build_sql(Dialect::MySql, &p, my).unwrap(),
        "ALTER TABLE `s``1`.`o.t x` ADD CONSTRAINT `fk ``a``` FOREIGN KEY (`c``d`) \
         REFERENCES `r s`.`t.u` (`i``d`) ON DELETE NO ACTION ON UPDATE CASCADE"
    );

    let p = params(json!({
        "schema": "s]1", "table": "o.t x", "column": "c]d", "refSchema": "r s",
        "refTable": "t.u", "refColumn": "i]d", "name": "fk [a]"
    }));
    assert_eq!(
        build_sql(Dialect::SqlServer, &p, ms).unwrap(),
        "ALTER TABLE [s]]1].[o.t x] ADD CONSTRAINT [fk [a]]] FOREIGN KEY ([c]]d]) \
         REFERENCES [r s].[t.u] ([i]]d]) ON DELETE NO ACTION ON UPDATE CASCADE"
    );
}

#[test]
fn name_is_trimmed_but_inner_spaces_are_kept() {
    let p = params(json!({"name": "  fk a  "}));
    let sql = build_sql(Dialect::Postgres, &p, pg).unwrap();
    assert!(sql.contains("ADD CONSTRAINT \"fk a\" FOREIGN"), "{sql}");
}

#[test]
fn every_valid_action_is_accepted_per_dialect() {
    let all: [(Dialect, &[&str]); 3] = [
        (
            Dialect::Postgres,
            &[
                "NO ACTION",
                "RESTRICT",
                "CASCADE",
                "SET NULL",
                "SET DEFAULT",
            ],
        ),
        (
            Dialect::MySql,
            &["NO ACTION", "RESTRICT", "CASCADE", "SET NULL"],
        ),
        (
            Dialect::SqlServer,
            &["NO ACTION", "CASCADE", "SET NULL", "SET DEFAULT"],
        ),
    ];
    for (dialect, list) in all {
        for a in list {
            let p = params(json!({"onDelete": a, "onUpdate": a}));
            let sql = build_sql(dialect, &p, tag).unwrap();
            assert!(
                sql.ends_with(&format!("ON DELETE {a} ON UPDATE {a}")),
                "{dialect:?} {sql}"
            );
        }
    }
}

#[test]
fn actions_outside_the_dialect_list_are_invalid_request() {
    let cases: [(Dialect, &str); 9] = [
        (Dialect::MySql, "SET DEFAULT"),
        (Dialect::SqlServer, "RESTRICT"),
        (Dialect::Postgres, "no action"),
        (Dialect::Postgres, "Cascade"),
        (Dialect::Postgres, "cascade"),
        (Dialect::Postgres, ""),
        (Dialect::Postgres, " CASCADE"),
        (Dialect::Postgres, "CASCADE "),
        (Dialect::Postgres, "CASCADE; DROP TABLE users; --"),
    ];
    for (dialect, action) in cases {
        for key in ["onDelete", "onUpdate"] {
            let p = params(json!({ key: action }));
            let r = build_sql(dialect, &p, tag);
            assert_eq!(code(r), INVALID_REQUEST, "{dialect:?} {key} {action:?}");
        }
    }
}

#[test]
fn injected_action_never_reaches_the_sql_and_error_does_not_echo_it() {
    let p = params(json!({"onDelete": "CASCADE; DROP TABLE users"}));
    let e = build_sql(Dialect::Postgres, &p, tag).unwrap_err();
    assert_eq!(e.code, INVALID_REQUEST);
    assert!(!e.message.contains("DROP"), "{}", e.message);
}

#[test]
fn empty_or_blank_name_is_invalid_request() {
    for name in ["", " ", "   ", "\t", "\n \t"] {
        for dialect in [Dialect::Postgres, Dialect::MySql, Dialect::SqlServer] {
            let p = params(json!({ "name": name }));
            assert_eq!(
                code(build_sql(dialect, &p, tag)),
                INVALID_REQUEST,
                "{name:?}"
            );
        }
    }
}

#[test]
fn sqlite_dialect_is_invalid_request() {
    let p = params(json!({}));
    assert_eq!(code(build_sql(Dialect::Sqlite, &p, pg)), INVALID_REQUEST);
}

#[test]
fn missing_actions_fail_at_parse_and_dry_run_defaults_to_false() {
    let base = json!({
        "connId": 1, "schema": "s", "table": "t", "column": "c", "refSchema": "s",
        "refTable": "r", "refColumn": "id", "name": "fk"
    });
    let r: Result<CreateForeignKeyParams, _> = serde_json::from_value(base.clone());
    assert!(r.is_err(), "thiếu onDelete/onUpdate phải lỗi");
    let mut ok = base;
    ok["onDelete"] = json!("CASCADE");
    ok["onUpdate"] = json!("CASCADE");
    let p: CreateForeignKeyParams = serde_json::from_value(ok).unwrap();
    assert!(!p.dry_run);
}
