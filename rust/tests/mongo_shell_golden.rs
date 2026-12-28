//! RG-N2-01/RG-N2-03 (sprint-22): lệnh mongosh/JSON phải cho cùng document (kiểu số, thứ tự khoá),
//! cùng câu lỗi và vị trí như parser trước khi đổi sang dựng `Bson` trực tiếp. Không cần server.
//!
//! `tests/fixtures/mongo_shell_golden.json` được ghi bằng code cũ: mỗi ca gồm `input`, các lệnh
//! đọc được (document dạng canonical Extended JSON, đã qua `to_raw(1000)`) và lỗi (nếu có).
//! Ghi lại: `S3B_UPDATE_GOLDEN=1 cargo test --test mongo_shell_golden`. Lệch khi chạy bình thường
//! là hồi quy: sửa code, không sửa golden.
//!
//! Ngoại lệ đã duyệt (N3, R4): bốn ca tuỳ chọn trùng khoá lệnh (`create` của `createCollection`,
//! `pipeline` của `aggregate`; dòng 63, 92, 367, 368) sửa tay thành lỗi `unsupported option ...`
//! thay cho bỏ qua im lặng. 488 ca còn lại giữ nguyên kết quả của code cũ.

use mongodb::bson::{Bson, Document};
use s3b_db::drivers::mongodb::command::parse;
use serde_json::{Value, json};

const GOLDEN: &str = concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/tests/fixtures/mongo_shell_golden.json"
);

const HINT: &str = "(a command is a JSON document such as {\"find\": \"users\"} or a shell call such as db.users.find({}))";

fn run(input: &str) -> Value {
    let parsed = parse(input);
    let commands: Vec<Value> = parsed
        .commands
        .into_iter()
        .map(|mut c| {
            let raw = c.to_raw(1000).unwrap_or_else(|e| panic!("{input}: {e}"));
            // Chuyển theo cấu trúc: `Document::from_reader` hiểu khoá `$oid`... trong `$scope` là Extended JSON.
            let doc = Document::try_from(&*raw).unwrap_or_else(|e| panic!("{input}: {e}"));
            json!({
                "text": c.text,
                "kind": format!("{:?}", c.kind),
                "db": c.db,
                "doc": Bson::Document(doc).into_canonical_extjson().to_string(),
            })
        })
        .collect();
    let error = parsed
        .error
        .map(|e| json!({"text": e.text, "message": e.message}));
    json!({"input": input, "commands": commands, "error": error})
}

#[test]
fn rg_n2_01_commands_build_the_same_documents_and_errors_as_before() {
    let file = std::fs::read_to_string(GOLDEN).unwrap();
    let golden: Vec<Value> = serde_json::from_str(&file).unwrap();
    // Chặn golden bị cắt bớt làm test pass rỗng.
    assert!(golden.len() >= 200, "golden chỉ còn {} ca", golden.len());
    let actual: Vec<Value> = golden
        .iter()
        .map(|g| run(g["input"].as_str().unwrap()))
        .collect();
    if std::env::var("S3B_UPDATE_GOLDEN").is_ok_and(|v| v == "1") {
        let lines: Vec<String> = actual.iter().map(Value::to_string).collect();
        std::fs::write(GOLDEN, format!("[\n{}\n]\n", lines.join(",\n"))).unwrap();
        return;
    }
    let diff: Vec<String> = golden
        .iter()
        .zip(&actual)
        .filter(|(g, a)| g != a)
        .map(|(g, a)| format!("cũ: {g}\nmới: {a}"))
        .collect();
    assert!(
        diff.is_empty(),
        "{} ca lệch golden, 5 ca đầu:\n{}",
        diff.len(),
        diff[..diff.len().min(5)].join("\n")
    );
}

#[test]
fn rg_n2_03_commands_before_an_error_are_kept_and_the_position_is_right() {
    // (lệnh lỗi ở dòng 3, vị trí "line L column C" mong đợi)
    for (bad, position) in [
        // Lỗi cú pháp: tại chỗ thiếu giá trị.
        ("  db.c.find({a: })", "at line 3 column 17 "),
        // Sai đối số của hàm giá trị: tại `(` của hàm.
        ("  db.c.find({a: NumberInt('x')})", "at line 3 column 26 "),
        // Sai đối số của method: tại `(` của method.
        ("  db.c.find().limit(1.5)", "at line 3 column 20 "),
        // Giá trị chỉ sai khi đổi sang BSON: tại đầu lệnh.
        ("  db.c.find({_id: ObjectId('zz')})", "at line 3 column 3 "),
        ("  db.c.find({_id: {$oid: 'zz'}})", "at line 3 column 3 "),
        (
            "  db.c.find({d: NumberDecimal('abc')})",
            "at line 3 column 3 ",
        ),
        (r#"  {"find": }"#, "at line 3 column 12 "),
    ] {
        let parsed = parse(&format!(
            "{{\"ping\": 1}}\ndb.c.insertOne({{a: 1}});\n{bad}\ndb.c.drop()"
        ));
        let texts: Vec<_> = parsed.commands.iter().map(|c| c.text.as_str()).collect();
        assert_eq!(texts, [r#"{"ping": 1}"#, "db.c.insertOne({a: 1})"], "{bad}");
        let e = parsed.error.unwrap_or_else(|| panic!("không lỗi: {bad}"));
        assert!(
            e.message.starts_with("invalid command: "),
            "{bad}: {}",
            e.message
        );
        assert!(e.message.contains(position), "{bad}: {}", e.message);
        assert!(e.message.ends_with(HINT), "{bad}: {}", e.message);
    }
}
