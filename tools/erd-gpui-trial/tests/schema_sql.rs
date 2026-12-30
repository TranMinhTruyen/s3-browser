//! U1 bước 3–5: schema giả (`generate`) và DDL (`to_sql`), đọc lại bằng `parse` từ file của
//! `--emit-sql` hoặc từ schema dựng tay.

mod common;

use std::collections::{HashMap, HashSet};

use common::{run, scratch};
use erd_gpui_trial::schema::generate::generate;
use erd_gpui_trial::schema::sql::to_sql;
use erd_gpui_trial::schema::{
    Column as SchemaColumn, FkAction, ForeignKey, Schema, Table as SchemaTable,
};
use gpui_kit::SharedString;

#[derive(Debug, PartialEq, Clone)]
enum Tok {
    /// Định danh trong nháy kép, đã bỏ nhân đôi.
    Ident(String),
    /// Từ không nháy, viết hoa.
    Word(String),
    Punct(char),
    Literal,
}

fn tokenize(sql: &str) -> Vec<Tok> {
    let mut out = Vec::new();
    let mut chars = sql.chars().peekable();
    while let Some(c) = chars.next() {
        match c {
            '"' | '\'' => {
                let mut text = String::new();
                loop {
                    let n = chars.next().expect("nháy không đóng");
                    if n == c {
                        if chars.peek() != Some(&c) {
                            break;
                        }
                        chars.next();
                    }
                    text.push(n);
                }
                out.push(if c == '"' {
                    Tok::Ident(text)
                } else {
                    Tok::Literal
                });
            }
            '-' if chars.peek() == Some(&'-') => {
                for n in chars.by_ref() {
                    if n == '\n' {
                        break;
                    }
                }
            }
            c if c.is_whitespace() => {}
            c if c.is_alphanumeric() || c == '_' => {
                let mut word = c.to_string();
                while let Some(n) = chars.next_if(|n| n.is_alphanumeric() || *n == '_') {
                    word.push(n);
                }
                out.push(Tok::Word(word.to_uppercase()));
            }
            c => out.push(Tok::Punct(c)),
        }
    }
    out
}

#[derive(Debug, Default)]
struct Table {
    name: String,
    /// (tên, kiểu, not null)
    columns: Vec<(String, String, bool)>,
    /// PK và UNIQUE: (tên constraint nếu có, cột)
    keys: Vec<(Option<String>, Vec<String>)>,
}

#[derive(Debug)]
struct Fk {
    name: String,
    table: String,
    columns: Vec<String>,
    target: String,
    target_columns: Vec<String>,
    actions: Vec<(String, String)>,
}

#[derive(Debug, Default)]
struct Ddl {
    tables: Vec<Table>,
    fks: Vec<Fk>,
}

struct Cursor<'a> {
    toks: &'a [Tok],
    at: usize,
}

impl Cursor<'_> {
    fn peek(&self) -> Option<&Tok> {
        self.toks.get(self.at)
    }

    fn eat(&mut self, word: &str) -> bool {
        let hit = matches!(self.peek(), Some(Tok::Word(w)) if w == word);
        self.at += usize::from(hit);
        hit
    }

    fn punct(&mut self, p: char) -> bool {
        let hit = self.peek() == Some(&Tok::Punct(p));
        self.at += usize::from(hit);
        hit
    }

    fn expect(&mut self, word: &str) {
        assert!(self.eat(word), "thiếu {word}: {:?}", self.toks);
    }

    fn ident(&mut self) -> String {
        match self.toks.get(self.at) {
            Some(Tok::Ident(s)) => {
                self.at += 1;
                s.clone()
            }
            other => panic!(
                "định danh phải trong nháy kép, nhận {other:?}: {:?}",
                self.toks
            ),
        }
    }

    fn table_name(&mut self) -> String {
        assert_eq!(self.ident(), "erd_trial", "bảng phải ở schema erd_trial");
        assert!(
            self.punct('.'),
            "thiếu dấu chấm sau schema: {:?}",
            self.toks
        );
        self.ident()
    }

    fn column_list(&mut self) -> Vec<String> {
        assert!(self.punct('('), "thiếu danh sách cột: {:?}", self.toks);
        let mut cols = vec![self.ident()];
        while self.punct(',') {
            cols.push(self.ident());
        }
        assert!(self.punct(')'), "danh sách cột không đóng: {:?}", self.toks);
        cols
    }
}

fn depth_step(t: &Tok, depth: &mut i32) {
    match t {
        Tok::Punct('(') => *depth += 1,
        Tok::Punct(')') => *depth -= 1,
        _ => {}
    }
}

fn split_top(toks: &[Tok], sep: char) -> Vec<&[Tok]> {
    let mut depth = 0;
    let mut start = 0;
    let mut parts = Vec::new();
    for (i, t) in toks.iter().enumerate() {
        depth_step(t, &mut depth);
        if depth == 0 && *t == Tok::Punct(sep) {
            parts.push(&toks[start..i]);
            start = i + 1;
        }
    }
    parts.push(&toks[start..]);
    parts.retain(|p| !p.is_empty());
    parts
}

fn parse_item(item: &[Tok], table: &mut Table) {
    let mut c = Cursor { toks: item, at: 0 };
    let constraint = c.eat("CONSTRAINT").then(|| c.ident());
    if c.eat("PRIMARY") {
        c.expect("KEY");
        let cols = c.column_list();
        table.keys.push((constraint, cols));
        return;
    }
    if c.eat("UNIQUE") {
        let cols = c.column_list();
        table.keys.push((constraint, cols));
        return;
    }
    let name = c.ident();
    let stop = [
        "NOT",
        "NULL",
        "PRIMARY",
        "DEFAULT",
        "UNIQUE",
        "REFERENCES",
        "CONSTRAINT",
        "CHECK",
        "GENERATED",
        "COLLATE",
    ];
    let mut kind = String::new();
    while let Some(t) = c.peek() {
        match t {
            Tok::Word(w) if stop.contains(&w.as_str()) => break,
            Tok::Word(w) => {
                kind.push(' ');
                kind.push_str(w);
            }
            Tok::Ident(s) => {
                kind.push(' ');
                kind.push_str(s);
            }
            Tok::Punct(p) => kind.push(*p),
            Tok::Literal => {}
        }
        c.at += 1;
    }
    assert!(!kind.trim().is_empty(), "cột {name} không có kiểu");
    let mut not_null = false;
    while c.peek().is_some() {
        if c.eat("NOT") {
            c.expect("NULL");
            not_null = true;
        } else if c.eat("PRIMARY") {
            c.expect("KEY");
            not_null = true;
            table.keys.push((None, vec![name.clone()]));
        } else if c.eat("UNIQUE") {
            table.keys.push((None, vec![name.clone()]));
        } else {
            assert!(
                !c.eat("REFERENCES"),
                "FK phải khai báo bằng ALTER TABLE, không trong CREATE TABLE"
            );
            c.at += 1;
        }
    }
    table
        .columns
        .push((name, kind.trim().to_string(), not_null));
}

fn parse(sql: &str) -> Ddl {
    let toks = tokenize(sql);
    let mut ddl = Ddl::default();
    let mut altered = false;
    for stmt in split_top(&toks, ';') {
        let mut c = Cursor { toks: stmt, at: 0 };
        if c.eat("CREATE") {
            if !c.eat("TABLE") {
                continue;
            }
            assert!(!altered, "CREATE TABLE phải đứng trước mọi ALTER TABLE");
            if c.eat("IF") {
                c.expect("NOT");
                c.expect("EXISTS");
            }
            let mut table = Table {
                name: c.table_name(),
                ..Table::default()
            };
            assert!(c.punct('('), "CREATE TABLE thiếu '('");
            let mut depth = 1;
            let start = c.at;
            while depth > 0 {
                depth_step(c.peek().expect("CREATE TABLE không đóng ')'"), &mut depth);
                c.at += 1;
            }
            for item in split_top(&stmt[start..c.at - 1], ',') {
                parse_item(item, &mut table);
            }
            ddl.tables.push(table);
        } else if c.eat("ALTER") {
            c.expect("TABLE");
            c.eat("ONLY");
            altered = true;
            let name = c.table_name();
            for clause in split_top(&stmt[c.at..], ',') {
                let mut c = Cursor {
                    toks: clause,
                    at: 0,
                };
                c.expect("ADD");
                c.expect("CONSTRAINT");
                let constraint = c.ident();
                if !c.eat("FOREIGN") {
                    let table = ddl.tables.iter_mut().find(|t| t.name == name);
                    let mut item = vec![Tok::Word("CONSTRAINT".into()), Tok::Ident(constraint)];
                    item.extend_from_slice(&clause[c.at..]);
                    parse_item(&item, table.expect("ALTER bảng chưa CREATE"));
                    continue;
                }
                c.expect("KEY");
                let columns = c.column_list();
                c.expect("REFERENCES");
                let target = c.table_name();
                let target_columns = c.column_list();
                let mut actions = Vec::new();
                while c.eat("ON") {
                    let event = if c.eat("DELETE") {
                        "DELETE"
                    } else {
                        c.expect("UPDATE");
                        "UPDATE"
                    };
                    let action = if c.eat("CASCADE") {
                        "CASCADE"
                    } else if c.eat("RESTRICT") {
                        "RESTRICT"
                    } else if c.eat("NO") {
                        c.expect("ACTION");
                        "NO ACTION"
                    } else {
                        c.expect("SET");
                        if c.eat("NULL") {
                            "SET NULL"
                        } else {
                            c.expect("DEFAULT");
                            "SET DEFAULT"
                        }
                    };
                    actions.push((event.to_string(), action.to_string()));
                }
                ddl.fks.push(Fk {
                    name: constraint,
                    table: name.clone(),
                    columns,
                    target,
                    target_columns,
                    actions,
                });
            }
        }
    }
    ddl
}

fn emit(test: &str, tables: usize, seed: Option<u64>) -> String {
    let out = scratch(test).join("schema.sql");
    let tables = tables.to_string();
    let seed = seed.map(|s| s.to_string());
    let mut args = vec![
        "--emit-sql",
        out.to_str().expect("utf-8"),
        "--tables",
        &tables,
    ];
    if let Some(seed) = &seed {
        args.extend(["--seed", seed]);
    }
    let (status, stderr) = run(&args);
    assert_eq!(status.code(), Some(0), "{args:?}: {stderr}");
    std::fs::read_to_string(&out).expect("file .sql (UTF-8)")
}

fn columns(ddl: &Ddl) -> usize {
    ddl.tables.iter().map(|t| t.columns.len()).sum()
}

/// Postgres cắt định danh ở 63 byte.
fn pg_name(name: &str) -> &str {
    let mut end = name.len().min(63);
    while !name.is_char_boundary(end) {
        end -= 1;
    }
    &name[..end]
}

fn family(kind: &str) -> &str {
    match kind.split([' ', '(']).next().unwrap_or(kind) {
        "SMALLINT" | "INT2" | "INTEGER" | "INT" | "INT4" | "BIGINT" | "INT8" | "SERIAL"
        | "BIGSERIAL" | "SMALLSERIAL" => "int",
        "TEXT" | "VARCHAR" | "CHARACTER" => "text",
        _ => kind,
    }
}

/// Điều Postgres đòi để nạp được DDL.
fn check_loadable(ddl: &Ddl) {
    let mut relations = HashSet::new();
    let mut by_name = HashMap::new();
    for t in &ddl.tables {
        assert!(
            relations.insert(pg_name(&t.name)),
            "trùng tên bảng {}",
            t.name
        );
        by_name.insert(t.name.as_str(), t);
        let mut seen = HashSet::new();
        for (c, ..) in &t.columns {
            assert!(
                !c.is_empty() && seen.insert(pg_name(c)),
                "{}: trùng cột {c}",
                t.name
            );
        }
        for (_, cols) in &t.keys {
            for c in cols {
                assert!(
                    seen.contains(pg_name(c)),
                    "{}: khoá trên cột lạ {c}",
                    t.name
                );
            }
        }
    }
    for (name, _) in ddl.tables.iter().flat_map(|t| &t.keys) {
        if let Some(name) = name {
            assert!(
                relations.insert(pg_name(name)),
                "tên khoá {name} trùng relation"
            );
        }
    }
    let mut constraints = HashSet::new();
    for fk in &ddl.fks {
        assert!(
            constraints.insert((fk.table.as_str(), pg_name(&fk.name))),
            "{}: trùng constraint {}",
            fk.table,
            fk.name
        );
        let source = by_name.get(fk.table.as_str()).expect("bảng nguồn không có");
        let target = by_name
            .get(fk.target.as_str())
            .unwrap_or_else(|| panic!("{}: bảng đích {} không có", fk.name, fk.target));
        assert_eq!(fk.columns.len(), fk.target_columns.len(), "{}", fk.name);
        let kind = |t: &Table, col: &str| -> String {
            t.columns
                .iter()
                .find(|c| c.0 == col)
                .unwrap_or_else(|| panic!("{}: cột {col} không có ở {}", fk.name, t.name))
                .1
                .clone()
        };
        for (a, b) in fk.columns.iter().zip(&fk.target_columns) {
            let (a, b) = (kind(source, a), kind(target, b));
            assert_eq!(family(&a), family(&b), "{}: kiểu hai đầu FK", fk.name);
        }
        let wanted: HashSet<_> = fk.target_columns.iter().collect();
        assert!(
            target
                .keys
                .iter()
                .any(|(_, k)| k.iter().collect::<HashSet<_>>() == wanted),
            "{}: cột đích không phải PK/UNIQUE của {}",
            fk.name,
            fk.target
        );
        let events: HashSet<_> = fk.actions.iter().map(|a| &a.0).collect();
        assert_eq!(
            events.len(),
            fk.actions.len(),
            "{}: lặp ON DELETE/UPDATE",
            fk.name
        );
    }
}

/// Các dạng đặc biệt của U1 bước 4.
fn check_shapes(ddl: &Ddl) {
    assert!(
        ddl.fks.iter().any(|f| f.columns.len() > 1),
        "thiếu FK nhiều cột"
    );
    assert!(
        ddl.fks.iter().any(|f| f.table == f.target),
        "thiếu FK tự trỏ"
    );
    let related: HashSet<_> = ddl.fks.iter().flat_map(|f| [&f.table, &f.target]).collect();
    assert!(
        ddl.tables.iter().any(|t| !related.contains(&t.name)),
        "thiếu bảng không có quan hệ"
    );
    assert!(
        ddl.tables.iter().any(|t| t.columns.len() == 1),
        "thiếu bảng 1 cột"
    );
    assert!(
        ddl.tables.iter().any(|t| t.columns.len() == 200),
        "thiếu bảng 200 cột"
    );

    let names: Vec<&str> = ddl
        .tables
        .iter()
        .flat_map(|t| std::iter::once(&t.name).chain(t.columns.iter().map(|c| &c.0)))
        .map(String::as_str)
        .collect();
    assert!(
        names.iter().any(|n| n.chars().count() == 63),
        "thiếu tên 63 ký tự"
    );
    assert!(
        names.iter().all(|n| n.chars().count() <= 63),
        "tên dài quá 63 ký tự"
    );

    let has = |f: fn(char) -> bool| names.iter().any(|n| n.chars().any(f));
    let vietnamese = |c| matches!(c, 'đ' | 'Đ' | 'ơ' | 'ư' | '\u{1EA0}'..='\u{1EF9}');
    let kana = |c| matches!(c, '\u{3040}'..='\u{30FF}');
    assert!(has(vietnamese), "thiếu tên chữ Việt");
    assert!(has(kana), "thiếu tên chữ Nhật (kana)");
    assert!(
        names.iter().any(|n| {
            !n.chars().any(kana) && n.chars().any(|c| matches!(c, '\u{4E00}'..='\u{9FFF}'))
        }),
        "thiếu tên chữ Trung"
    );
    assert!(
        has(|c| matches!(c, '\u{0400}'..='\u{04FF}')),
        "thiếu tên chữ Nga"
    );
    assert!(
        has(|c| matches!(c, 'ä' | 'ö' | 'ü' | 'Ä' | 'Ö' | 'Ü' | 'ß')),
        "thiếu tên chữ Đức"
    );
}

fn check_size(test: &str, tables: usize, seed: u64, total_columns: usize) {
    let ddl = parse(&emit(test, tables, Some(seed)));
    assert_eq!(ddl.tables.len(), tables);
    assert_eq!(columns(&ddl), total_columns);
    // "khoảng 467 FK mỗi 1000 bảng": cho lệch 10%.
    let expected = 467 * tables / 1000;
    let slack = expected / 10;
    assert!(
        (expected - slack..=expected + slack).contains(&ddl.fks.len()),
        "số FK {} ngoài {expected} ± {slack}",
        ddl.fks.len()
    );
    check_loadable(&ddl);
    check_shapes(&ddl);
}

#[test]
fn schema_of_1000_tables() {
    check_size("sql_1000", 1000, 1, 36_500);
}

#[test]
fn schema_of_2000_tables() {
    check_size("sql_2000", 2000, 1, 75_000);
}

#[test]
fn another_seed_keeps_counts_and_shapes() {
    check_size("sql_1000_seed7", 1000, 7, 36_500);
}

#[test]
fn same_seed_gives_identical_file() {
    let a = emit("sql_same_a", 1000, Some(42));
    let b = emit("sql_same_b", 1000, Some(42));
    assert!(a == b, "cùng seed mà khác nội dung");
}

#[test]
fn different_seed_gives_different_schema() {
    let a = emit("sql_diff_a", 1000, Some(1));
    let b = emit("sql_diff_b", 1000, Some(2));
    assert!(a != b, "khác seed mà giống hệt");
}

#[test]
fn default_seed_is_1() {
    let a = emit("sql_default_seed", 1000, None);
    let b = emit("sql_seed_one", 1000, Some(1));
    assert!(a == b, "bỏ --seed phải giống --seed 1");
}

#[test]
fn very_small_schemas_are_valid() {
    for tables in [1, 2, 3, 10] {
        let ddl = parse(&emit(&format!("sql_small_{tables}"), tables, Some(1)));
        assert_eq!(ddl.tables.len(), tables);
        check_loadable(&ddl);
    }
}

const CREATE_SCHEMA: &str = r#"CREATE SCHEMA IF NOT EXISTS "erd_trial";"#;

fn column(name: &str, data_type: &str, not_null: bool, is_pk: bool) -> SchemaColumn {
    SchemaColumn {
        name: name.into(),
        data_type: data_type.into(),
        not_null,
        is_pk,
        is_fk: false,
    }
}

fn table(name: &str, columns: Vec<SchemaColumn>) -> SchemaTable {
    SchemaTable {
        name: name.into(),
        columns,
    }
}

fn names(list: &[&str]) -> Vec<SharedString> {
    list.iter().map(|&n| n.into()).collect()
}

fn foreign_key(name: &str, source: (&str, &[&str]), target: (&str, &[&str])) -> ForeignKey {
    ForeignKey {
        name: name.into(),
        source_table: source.0.into(),
        source_columns: names(source.1),
        target_table: target.0.into(),
        target_columns: names(target.1),
        on_delete: FkAction::NoAction,
        on_update: FkAction::NoAction,
    }
}

/// `to_sql`, kèm điều đúng với mọi schema: câu đầu tạo schema, mỗi FK một câu `ALTER TABLE`.
#[track_caller]
fn render(schema: &Schema) -> (String, Ddl) {
    let sql = to_sql(schema);
    assert!(
        tokenize(&sql).starts_with(&tokenize(CREATE_SCHEMA)),
        "câu đầu phải là {CREATE_SCHEMA}: {sql}"
    );
    let alter = Tok::Word("ALTER".into());
    let alters = tokenize(&sql).iter().filter(|t| **t == alter).count();
    assert_eq!(alters, schema.foreign_keys.len(), "{sql}");
    let ddl = parse(&sql);
    (sql, ddl)
}

#[test]
fn quotes_inside_names_are_doubled() {
    let parent = r#"bảng "cha""#;
    let child = r#"子"テーブル"#;
    let id = r#"mã "số""#;
    let link = r#"ref"id"#;
    let constraint = r#"fk "con""#;
    let schema = Schema {
        tables: vec![
            table(parent, vec![column(id, "bigint", true, true)]),
            table(child, vec![column(link, "bigint", false, false)]),
        ],
        foreign_keys: vec![foreign_key(constraint, (child, &[link]), (parent, &[id]))],
    };
    let (sql, ddl) = render(&schema);
    for name in [parent, child, id, link, constraint] {
        let quoted = format!("\"{}\"", name.replace('"', "\"\""));
        assert!(sql.contains(&quoted), "thiếu {quoted}: {sql}");
    }
    assert_eq!(ddl.tables.len(), 2);
    assert_eq!(ddl.tables[0].name, parent);
    assert_eq!(ddl.tables[0].columns[0].0, id);
    assert_eq!(ddl.tables[0].keys, vec![(None, vec![id.to_string()])]);
    assert_eq!(ddl.tables[1].name, child);
    assert_eq!(ddl.tables[1].columns[0].0, link);
    let fk = &ddl.fks[0];
    assert_eq!(fk.name, constraint);
    assert_eq!((fk.table.as_str(), fk.target.as_str()), (child, parent));
    assert_eq!(fk.columns, names(&[link]));
    assert_eq!(fk.target_columns, names(&[id]));
}

#[test]
fn composite_key_and_every_fk_action() {
    let actions = [
        (FkAction::NoAction, "NO ACTION"),
        (FkAction::Restrict, "RESTRICT"),
        (FkAction::Cascade, "CASCADE"),
        (FkAction::SetNull, "SET NULL"),
        (FkAction::SetDefault, "SET DEFAULT"),
    ];
    // Thứ tự cột của FK cố ý ngược thứ tự cột trong bảng và thứ tự chữ cái.
    let foreign_keys = (0..actions.len())
        .map(|i| ForeignKey {
            on_delete: actions[i].0,
            on_update: actions[(i + 1) % actions.len()].0,
            ..foreign_key(
                &format!("fk_{i}"),
                ("con", &["z_cha", "a_cha"]),
                ("cha", &["b", "a"]),
            )
        })
        .collect();
    let schema = Schema {
        tables: vec![
            table(
                "cha",
                vec![
                    column("a", "integer", true, true),
                    column("b", "character varying(40)", true, true),
                ],
            ),
            table(
                "con",
                vec![
                    column("a_cha", "integer", false, false),
                    column("z_cha", "character varying(40)", true, false),
                ],
            ),
        ],
        foreign_keys,
    };
    let (sql, ddl) = render(&schema);
    assert!(sql.contains("character varying(40)"), "kiểu ghi nguyên văn");
    check_loadable(&ddl);

    let parent = &ddl.tables[0];
    assert_eq!(parent.keys.len(), 1, "PK nhiều cột là một mục");
    let (key_name, key) = &parent.keys[0];
    assert_eq!(*key_name, None, "PK không đặt tên");
    assert_eq!(
        key.iter().map(String::as_str).collect::<HashSet<_>>(),
        HashSet::from(["a", "b"])
    );
    let not_null: Vec<bool> = ddl.tables[1].columns.iter().map(|c| c.2).collect();
    assert_eq!(not_null, [false, true]);

    assert_eq!(ddl.fks.len(), actions.len());
    for (i, fk) in ddl.fks.iter().enumerate() {
        assert_eq!(fk.name, format!("fk_{i}"));
        assert_eq!(fk.columns, names(&["z_cha", "a_cha"]));
        assert_eq!(fk.target_columns, names(&["b", "a"]));
        let mut got = fk.actions.clone();
        got.sort();
        let wanted = vec![
            ("DELETE".to_string(), actions[i].1.to_string()),
            (
                "UPDATE".to_string(),
                actions[(i + 1) % actions.len()].1.to_string(),
            ),
        ];
        assert_eq!(got, wanted, "fk_{i}");
    }
}

#[test]
fn table_without_pk_has_no_primary_key() {
    let schema = Schema {
        tables: vec![table(
            "nhật ký",
            vec![
                column("lúc", "timestamptz", true, false),
                column("nội dung", "text", false, false),
            ],
        )],
        foreign_keys: Vec::new(),
    };
    let (sql, ddl) = render(&schema);
    assert!(
        !tokenize(&sql).contains(&Tok::Word("PRIMARY".into())),
        "{sql}"
    );
    assert_eq!(ddl.tables[0].name, "nhật ký");
    assert_eq!(ddl.tables[0].columns.len(), 2);
    assert!(ddl.tables[0].keys.is_empty());
}

#[test]
fn empty_schema_only_creates_the_schema() {
    assert_eq!(
        tokenize(&to_sql(&Schema::default())),
        tokenize(CREATE_SCHEMA)
    );
}

#[test]
fn generated_flags_match_the_foreign_keys() {
    let schema = generate(1000, 1);
    let by_name: HashMap<&str, &SchemaTable> =
        schema.tables.iter().map(|t| (t.name.as_str(), t)).collect();

    let mut sources = HashSet::new();
    for fk in &schema.foreign_keys {
        assert!(!fk.name.contains('"'), "{}", fk.name);
        let source = by_name[fk.source_table.as_str()];
        for name in &fk.source_columns {
            assert!(
                source.columns.iter().any(|c| c.name == *name),
                "{}: cột nguồn {name} không có",
                fk.name
            );
            sources.insert((fk.source_table.as_str(), name.as_str()));
        }
        let mut primary: Vec<&str> = by_name[fk.target_table.as_str()]
            .columns
            .iter()
            .filter(|c| c.is_pk)
            .map(|c| c.name.as_str())
            .collect();
        let mut target: Vec<&str> = fk.target_columns.iter().map(|n| n.as_str()).collect();
        primary.sort_unstable();
        target.sort_unstable();
        assert_eq!(target, primary, "{}: cột đích phải là toàn bộ PK", fk.name);
    }

    for t in &schema.tables {
        assert!(!t.name.contains('"'), "{}", t.name);
        for c in &t.columns {
            assert!(!c.name.contains('"'), "{}.{}", t.name, c.name);
            assert!(
                !c.is_pk || c.not_null,
                "{}.{}: PK phải not null",
                t.name,
                c.name
            );
            assert_eq!(
                c.is_fk,
                sources.contains(&(t.name.as_str(), c.name.as_str())),
                "{}.{}: is_fk",
                t.name,
                c.name
            );
        }
    }

    let file = emit("sql_same_as_library", 1000, Some(1));
    assert!(
        file == to_sql(&schema),
        "--emit-sql khác to_sql(generate(..))"
    );
}
