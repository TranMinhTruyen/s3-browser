use super::*;

fn s(x: &str) -> Value {
    Value::BulkString(x.as_bytes().to_vec())
}

/// Map RESP3 từ các cặp (khoá, giá trị).
fn map(items: Vec<(&str, Value)>) -> Value {
    Value::Map(items.into_iter().map(|(k, v)| (s(k), v)).collect())
}

/// Mảng phẳng xen kẽ khoá/giá trị (RESP2).
fn flat(items: Vec<(&str, Value)>) -> Value {
    Value::Array(items.into_iter().flat_map(|(k, v)| [s(k), v]).collect())
}

/// Đối số: name, type, token, các cờ.
fn arg(name: &str, ty: &str, token: Option<&str>, flags: &[&str]) -> Value {
    let mut v = vec![("name", s(name)), ("type", s(ty))];
    if let Some(t) = token {
        v.push(("token", s(t)));
    }
    if !flags.is_empty() {
        v.push((
            "flags",
            Value::Set(
                flags
                    .iter()
                    .map(|f| Value::SimpleString((*f).into()))
                    .collect(),
            ),
        ));
    }
    map(v)
}

fn with(mut a: Value, key: &str, val: Value) -> Value {
    if let Value::Map(m) = &mut a {
        m.push((s(key), val));
    }
    a
}

fn key(name: &str) -> Value {
    with(arg(name, "key", None, &[]), "display_text", s(name))
}

fn arr(v: Vec<Value>) -> Value {
    Value::Array(v)
}

// ---- render_syntax ----

#[test]
fn render_plain_and_missing_display_text_uses_name() {
    let a = [key("key"), arg("fallback", "string", None, &[])];
    assert_eq!(render_syntax("GET", &a), "GET key fallback");
    assert_eq!(render_syntax("PING", &[]), "PING");
}

#[test]
fn render_set_like_command() {
    let nx_xx = with(
        arg("condition", "oneof", None, &["optional"]),
        "arguments",
        arr(vec![
            arg("nx", "pure-token", Some("NX"), &[]),
            arg("xx", "pure-token", Some("XX"), &[]),
        ]),
    );
    let get = arg("get", "pure-token", Some("GET"), &["optional"]);
    let expire = with(
        arg("expiration", "oneof", None, &["optional"]),
        "arguments",
        arr(vec![
            with(
                arg("seconds", "integer", Some("EX"), &[]),
                "display_text",
                s("seconds"),
            ),
            with(
                arg("ms", "integer", Some("PX"), &[]),
                "display_text",
                s("milliseconds"),
            ),
            arg("keepttl", "pure-token", Some("KEEPTTL"), &[]),
        ]),
    );
    let args = [
        key("key"),
        with(
            arg("value", "string", None, &[]),
            "display_text",
            s("value"),
        ),
        nx_xx,
        get,
        expire,
    ];
    assert_eq!(
        render_syntax("SET", &args),
        "SET key value [NX | XX] [GET] [EX seconds | PX milliseconds | KEEPTTL]"
    );
}

#[test]
fn render_required_oneof_is_wrapped_in_angle_brackets() {
    let side = || {
        with(
            arg("wherefrom", "oneof", None, &[]),
            "arguments",
            arr(vec![
                arg("left", "pure-token", Some("LEFT"), &[]),
                arg("right", "pure-token", Some("RIGHT"), &[]),
            ]),
        )
    };
    assert_eq!(
        render_syntax(
            "LMOVE",
            &[key("source"), key("destination"), side(), side()]
        ),
        "LMOVE source destination <LEFT | RIGHT> <LEFT | RIGHT>"
    );
}

#[test]
fn render_multiple_and_multiple_token() {
    let multi = with(
        arg("key", "key", None, &["multiple"]),
        "display_text",
        s("key"),
    );
    assert_eq!(render_syntax("DEL", &[multi]), "DEL key [key ...]");

    // multiple + token + multiple_token: `<token> <thân> [<token> <thân> ...]`
    let mt = with(
        arg(
            "f",
            "string",
            Some("FIELD"),
            &["multiple", "multiple_token"],
        ),
        "display_text",
        s("field"),
    );
    assert_eq!(render_syntax("X", &[mt]), "X FIELD field [FIELD field ...]");

    // token thường (không multiple): `<token> <thân>`
    let t = with(
        arg("c", "integer", Some("COUNT"), &["optional"]),
        "display_text",
        s("count"),
    );
    assert_eq!(render_syntax("SCAN", &[t]), "SCAN [COUNT count]");
}

#[test]
fn render_block_and_nested_arguments() {
    let pair = with(
        arg("data", "block", None, &["multiple"]),
        "arguments",
        arr(vec![
            with(
                arg("score", "double", None, &[]),
                "display_text",
                s("score"),
            ),
            with(
                arg("member", "string", None, &[]),
                "display_text",
                s("member"),
            ),
        ]),
    );
    assert_eq!(
        render_syntax("ZADD", &[key("key"), pair]),
        "ZADD key score member [score member ...]"
    );
}

#[test]
fn render_optional_oneof_with_token_or_multiple_keeps_brackets() {
    let inner = || {
        arr(vec![
            arg("a", "pure-token", Some("A"), &[]),
            arg("b", "pure-token", Some("B"), &[]),
        ])
    };
    let tok = with(
        arg("o", "oneof", Some("MODE"), &["optional"]),
        "arguments",
        inner(),
    );
    assert_eq!(render_syntax("C", &[tok]), "C [MODE <A | B>]");
    let mul = with(
        arg("o", "oneof", None, &["optional", "multiple"]),
        "arguments",
        inner(),
    );
    assert_eq!(render_syntax("C", &[mul]), "C [<A | B> [<A | B> ...]]");
}

#[test]
fn render_skips_malformed_and_empty_arguments() {
    // thiếu type, không phải map, oneof không con
    let bad = [
        s("junk"),
        map(vec![("name", s("x"))]),
        arg("empty", "oneof", None, &[]),
        key("ok"),
    ];
    assert_eq!(render_syntax("Z", &bad), "Z ok");
}

// ---- commands ----

fn doc(summary: &str, group: &str, args: Vec<Value>) -> Vec<(&'static str, Value)> {
    vec![
        ("summary", s(summary)),
        ("group", s(group)),
        ("arguments", arr(args)),
    ]
}

#[test]
fn commands_reads_resp3_map_with_set_flags_and_sorts() {
    let mut dep = doc("old", "g", vec![]);
    dep.push((
        "doc_flags",
        Value::Set(vec![Value::SimpleString("deprecated".into())]),
    ));
    let mut sys = doc("sys", "g", vec![]);
    sys.push(("doc_flags", Value::Array(vec![s("syscmd")])));
    let reply = map(vec![
        ("set", map(doc("Sets", "string", vec![key("key")]))),
        ("get", map(doc("Gets", "string", vec![key("key")]))),
        ("old", map(dep)),
        ("sys", map(sys)),
    ]);
    let c = commands(&reply).unwrap();
    let names: Vec<_> = c.iter().map(|x| x.name.as_str()).collect();
    assert_eq!(names, ["GET", "SET"]);
    assert_eq!(c[0].syntax, "GET key");
    assert_eq!(c[0].summary, "Gets");
    assert_eq!(c[0].group, "string");
}

#[test]
fn commands_reads_resp2_flat_array() {
    let reply = flat(vec![(
        "get",
        flat(doc(
            "Gets",
            "string",
            vec![flat(vec![
                ("name", s("key")),
                ("type", s("key")),
                ("display_text", s("key")),
            ])],
        )),
    )]);
    let c = commands(&reply).unwrap();
    assert_eq!(c.len(), 1);
    assert_eq!(c[0].syntax, "GET key");
}

#[test]
fn commands_expands_subcommands_both_key_styles() {
    let mut config = doc("container", "server", vec![]);
    config.push((
        "subcommands",
        map(vec![
            (
                "config|get",
                map(doc("Get cfg", "server", vec![key("parameter")])),
            ),
            ("set", map(doc("Set cfg", "server", vec![]))),
        ]),
    ));
    let reply = map(vec![("config", map(config))]);
    let c = commands(&reply).unwrap();
    let names: Vec<_> = c.iter().map(|x| x.name.as_str()).collect();
    assert_eq!(names, ["CONFIG", "CONFIG GET", "CONFIG SET"]);
    assert_eq!(c[1].syntax, "CONFIG GET parameter");
}

#[test]
fn commands_drops_deprecated_subcommand_only() {
    let mut dep = doc("x", "g", vec![]);
    dep.push(("doc_flags", Value::Set(vec![s("deprecated")])));
    let mut parent = doc("p", "g", vec![]);
    parent.push((
        "subcommands",
        map(vec![
            ("p|old", map(dep)),
            ("p|new", map(doc("n", "g", vec![]))),
        ]),
    ));
    let c = commands(&map(vec![("p", map(parent))])).unwrap();
    let names: Vec<_> = c.iter().map(|x| x.name.as_str()).collect();
    assert_eq!(names, ["P", "P NEW"]);
}

#[test]
fn commands_wrong_shape_is_none_and_bad_entries_dropped() {
    assert!(commands(&Value::Nil).is_none());
    assert!(commands(&Value::Int(1)).is_none());
    assert!(commands(&s("x")).is_none());
    // khoá không phải chuỗi, doc sai dạng: bỏ; còn lại hợp lệ
    let reply = Value::Map(vec![
        (Value::Int(1), map(doc("a", "g", vec![]))),
        (s("bad"), Value::Int(2)),
        (s("ok"), map(doc("a", "g", vec![]))),
    ]);
    let c = commands(&reply).unwrap();
    assert_eq!(c.len(), 1);
    assert_eq!(c[0].name, "OK");
    assert_eq!(commands(&Value::Array(vec![])).unwrap().len(), 0);
}

#[test]
fn commands_missing_summary_and_group_are_empty() {
    let c = commands(&map(vec![("ping", map(vec![]))])).unwrap();
    assert_eq!(
        (
            c[0].summary.as_str(),
            c[0].group.as_str(),
            c[0].syntax.as_str()
        ),
        ("", "", "PING")
    );
}
