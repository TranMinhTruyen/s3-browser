//! N8 (SP-21): lệnh kiểu mongosh (`db.<collection>.<method>(...)`) chạy qua `execute` với server
//! thật của `test-env/` (`s3b-test-mongo`). Mỗi test mở connection vào một database tạm riêng
//! (tham số `database`) để `db.` trỏ đúng; database bị xoá khi `Conn` quản lý nó bị drop. Không có
//! server thì in `SKIP` (hoặc fail khi `S3B_REQUIRE_DB=1`).

mod common;
mod mongo_common;

use common::*;
use mongo_common::*;
use serde_json::{Value, json};

fn st(r: &Value, i: usize) -> &Value {
    &statements(r)[i]
}

/// Connection mà `db.` là database tạm; trả cả `Conn` giữ việc dọn dẹp.
fn open_scratch(s: &Server, prefix: &str) -> (Conn, Conn, String) {
    let owner = s.conn();
    let db = owner.scratch_db(prefix);
    let c = s.conn_with("disable", json!({"database": db}));
    (owner, c, db)
}

fn i(n: i64) -> Value {
    json!({"$numberInt": n.to_string()})
}

mongo! {
    fn insert_find_sort_limit_skip_and_projection(s: &Server) {
        let (_owner, c, _db) = open_scratch(s, "sh_find");
        let r = c.exec("db.c.insertOne({_id: 1, a: 1, b: 'x'})");
        assert_eq!(st(&r, 0)["rowsAffected"], 1, "{r}");
        let r = c.exec("db.c.insertMany([{_id: 2, a: 2}, {_id: 3, a: 3}, {_id: 4, a: 3}])");
        assert_eq!(st(&r, 0)["rowsAffected"], 3, "{r}");

        // Document đúng một dòng và `a` là Int32 canonical.
        let docs = c.docs("db.c.find({a: 1})");
        assert_eq!(docs, [json!({"_id": i(1), "a": i(1), "b": "x"})]);

        let ids = |text: &str| -> Vec<i64> { c.docs(text).iter().map(|d| int_of(&d["_id"])).collect() };
        assert_eq!(ids("db.c.find({}).sort({_id: -1}).limit(2)"), [4, 3]);
        assert_eq!(ids("db.c.find().sort({_id: 1}).skip(1).limit(2)"), [2, 3]);
        assert_eq!(ids("db.c.find({a: {$gt: 1}}, {_id: 1}).sort({_id: 1})"), [2, 3, 4]);
        assert_eq!(c.docs("db.c.find({_id: 1}, {a: 1})")[0], json!({"_id": i(1), "a": i(1)}));
        assert_eq!(c.docs("db.c.find({_id: 1}).projection({b: 1})")[0], json!({"_id": i(1), "b": "x"}));
        assert_eq!(ids("db.c.find().sort({_id: 1}).batchSize(2)"), [1, 2, 3, 4]);
    }

    fn find_one_count_distinct_and_estimated_count(s: &Server) {
        let (_owner, c, _db) = open_scratch(s, "sh_misc");
        c.exec("db.c.insertMany([{_id: 1, t: 'a'}, {_id: 2, t: 'b'}, {_id: 3, t: 'a'}])");
        let one = c.docs("db.c.findOne({t: 'b'})");
        assert_eq!(one, [json!({"_id": i(2), "t": "b"})]);
        assert!(c.docs("db.c.findOne({t: 'zzz'})").is_empty());
        assert_eq!(int_of(&c.doc("db.c.countDocuments({t: 'a'})")["n"]), 2);
        assert_eq!(int_of(&c.doc("db.c.countDocuments()")["n"]), 3);
        assert_eq!(int_of(&c.doc("db.c.estimatedDocumentCount()")["n"]), 3);
        let d = c.doc("db.c.distinct('t')");
        let mut values: Vec<_> = d["values"].as_array().unwrap().iter().map(|v| v.as_str().unwrap().to_owned()).collect();
        values.sort();
        assert_eq!(values, ["a", "b"]);
        let d = c.doc("db.c.distinct('_id', {t: 'a'})");
        assert_eq!(d["values"].as_array().unwrap().len(), 2);
    }

    fn update_upsert_replace_and_delete(s: &Server) {
        let (_owner, c, _db) = open_scratch(s, "sh_upd");
        c.exec("db.c.insertMany([{_id: 1, g: 1, n: 0}, {_id: 2, g: 1, n: 0}, {_id: 3, g: 2, n: 0}])");
        let r = c.exec("db.c.updateOne({g: 1}, {$inc: {n: 1}})");
        assert_eq!(st(&r, 0)["rowsAffected"], 1, "{r}");
        let r = c.exec("db.c.updateMany({g: 1}, {$set: {m: true}})");
        assert_eq!(st(&r, 0)["rowsAffected"], 2, "{r}");
        // Upsert tạo mới (n=1 theo `rowsAffected`: upserted được tính).
        let r = c.exec("db.c.updateOne({_id: 9}, {$set: {u: 1}}, {upsert: true})");
        assert_eq!(st(&r, 0)["rowsAffected"], 1, "{r}");
        assert_eq!(c.docs("db.c.find({_id: 9})")[0], json!({"_id": i(9), "u": i(1)}));
        let r = c.exec("db.c.replaceOne({_id: 3}, {_id: 3, replaced: true})");
        assert_eq!(st(&r, 0)["rowsAffected"], 1, "{r}");
        assert_eq!(c.docs("db.c.find({_id: 3})")[0], json!({"_id": i(3), "replaced": true}));
        let r = c.exec("db.c.deleteOne({g: 1})");
        assert_eq!(st(&r, 0)["rowsAffected"], 1, "{r}");
        let r = c.exec("db.c.deleteMany({})");
        assert_eq!(st(&r, 0)["rowsAffected"], 3, "{r}");
        assert!(c.docs("db.c.find()").is_empty());
    }

    fn aggregate_runs_a_pipeline_and_drop_removes_the_collection(s: &Server) {
        let (_owner, c, _db) = open_scratch(s, "sh_agg");
        c.exec("db.c.insertMany([{_id: 1, g: 'a', v: 1}, {_id: 2, g: 'a', v: 2}, {_id: 3, g: 'b', v: 5}])");
        let docs = c.docs("db.c.aggregate([{$group: {_id: '$g', total: {$sum: '$v'}}}, {$sort: {_id: 1}}])");
        assert_eq!(docs, [json!({"_id": "a", "total": i(3)}), json!({"_id": "b", "total": i(5)})]);
        let docs = c.docs("db.c.aggregate([{$match: {v: {$gte: 2}}}], {allowDiskUse: true})");
        assert_eq!(docs.len(), 2);
        let r = c.exec("db.c.drop()");
        assert_eq!(st(&r, 0)["kind"], "rows", "{r}");
        let names: Vec<String> = c.docs("db.getCollectionNames()").iter().map(|d| d["name"].as_str().unwrap().to_owned()).collect();
        assert!(!names.contains(&"c".to_owned()), "{names:?}");
    }

    fn number_types_follow_the_mongosh_rule_and_the_json_rule(s: &Server) {
        let (_owner, c, _db) = open_scratch(s, "sh_num");
        c.exec("db.c.insertOne({_id: 1, n: -7, m: 3000000000, p: 7.0, f: 1.5, z: -0, l: NumberLong(3000000000), e: 1e3})");
        let d = c.doc("db.c.find({_id: 1})");
        assert_eq!(d["n"], i(-7), "{d}");
        assert_eq!(d["p"], i(7), "{d}");
        assert_eq!(d["e"], i(1000), "{d}");
        assert_eq!(d["f"], json!({"$numberDouble": "1.5"}), "{d}");
        // mongosh: 3000000000 vượt Int32 nên là Double.
        let m = d["m"]["$numberDouble"].as_str().unwrap_or_else(|| panic!("m không phải Double: {d}"));
        assert_eq!(m.parse::<f64>().unwrap(), 3_000_000_000.0);
        assert_eq!(d["l"], json!({"$numberLong": "3000000000"}), "{d}");
        assert_eq!(d["z"]["$numberDouble"].as_str().unwrap().parse::<f64>().unwrap().to_bits(), (-0.0_f64).to_bits());
    }

    fn typed_literals_round_trip(s: &Server) {
        let (_owner, c, _db) = open_scratch(s, "sh_types");
        c.exec(
            "db.c.insertOne({_id: ObjectId('507f1f77bcf86cd799439011'), at: ISODate('2024-01-02T03:04:05.678Z'), \
             d: NumberDecimal('1.50'), u: UUID('123e4567-e89b-12d3-a456-426614174000'), re: /^a/i, \
             when: new Date('2024-01-02T03:04:05.678Z'), s: 'tiếng Việt 😀'})",
        );
        let d = c.doc("db.c.find()");
        assert_eq!(d["_id"], json!({"$oid": "507f1f77bcf86cd799439011"}));
        assert_eq!(d["at"], json!({"$date": {"$numberLong": "1704164645678"}}));
        assert_eq!(d["when"], d["at"]);
        assert_eq!(d["d"], json!({"$numberDecimal": "1.50"}));
        assert_eq!(d["u"], json!({"$binary": {"base64": "Ej5FZ+ibEtOkVkJmFBdAAA==", "subType": "04"}}));
        assert_eq!(d["re"], json!({"$regularExpression": {"pattern": "^a", "options": "i"}}));
        assert_eq!(d["s"], "tiếng Việt 😀");
        // Lọc theo regex và ObjectId của chính literal.
        assert_eq!(c.docs("db.c.find({re: /^a/i, _id: ObjectId('507f1f77bcf86cd799439011')})").len(), 1);
    }

    fn json_and_shell_commands_mix_and_each_gets_its_own_statement(s: &Server) {
        let (_owner, c, _db) = open_scratch(s, "sh_mix");
        let r = c.exec("db.c.insertOne({_id: 1}); {\"count\": \"c\"}\n// note\ndb.c.find()");
        let all = statements(&r);
        assert_eq!(all.len(), 3, "{r}");
        assert_eq!(all[0]["sql"], "db.c.insertOne({_id: 1})");
        assert_eq!(all[1]["sql"], "{\"count\": \"c\"}");
        assert_eq!(all[2]["sql"], "db.c.find()");
        assert_eq!(all[2]["rows"].as_array().unwrap().len(), 1);
    }

    fn shell_syntax_error_runs_the_commands_before_it_and_reports_line_and_column(s: &Server) {
        let (_owner, c, _db) = open_scratch(s, "sh_err");
        let r = c.exec("db.c.insertOne({_id: 1})\n\ndb.c.fooBar({})");
        let all = statements(&r);
        assert_eq!(all.len(), 2, "{r}");
        assert_eq!(all[0]["rowsAffected"], 1);
        let msg = all[1]["error"]["message"].as_str().unwrap();
        assert!(msg.starts_with("invalid command: unsupported method fooBar"), "{msg}");
        assert!(msg.contains(" at line 3 column 6 "), "{msg}");
        // Lệnh trước lỗi thật sự đã chạy.
        assert_eq!(c.docs("db.c.find()").len(), 1);
    }

    fn json_path_negative_integer_is_int32_through_execute(s: &Server) {
        // N20 (Q47) qua `execute`: `-7` là Int32; `3000000000` ở đường JSON là Int64.
        let (_owner, c, _db) = open_scratch(s, "sh_n20");
        c.exec(r#"{"insert": "c", "documents": [{"_id": 1, "n": -7, "e": 3000000000}]}"#);
        let d = c.doc(r#"{"find": "c"}"#);
        assert_eq!(d["n"], i(-7), "{d}");
        assert_eq!(d["e"], json!({"$numberLong": "3000000000"}), "{d}");
    }

    /// RG-N20-02: giá trị hỗn hợp qua đường JSON giữ đúng kiểu.
    fn rg_n20_02_json_insert_keeps_each_numeric_and_date_type(s: &Server) {
        let (_owner, c, _db) = open_scratch(s, "sh_rg20");
        let ins = r#"{"insert": "c", "documents": [{"_id": 1, "p": 7, "d": 1.5, "l": {"$numberLong": "5"}, "at": {"$date": "2024-01-02T03:04:05.678Z"}}]}"#;
        let r = c.exec(ins);
        assert_eq!(st(&r, 0)["rowsAffected"], 1, "{r}");
        let d = c.doc(r#"{"find": "c", "filter": {"_id": 1}}"#);
        assert_eq!(d["p"], i(7));
        assert_eq!(d["d"], json!({"$numberDouble": "1.5"}));
        assert_eq!(d["l"], json!({"$numberLong": "5"}));
        assert_eq!(d["at"], json!({"$date": {"$numberLong": "1704164645678"}}));
    }

    /// RG-N8-02: lệnh JSON `find` trên collection lớn vẫn phân trang 10.000 dòng một cột.
    fn rg_n8_02_json_find_pages_through_25000_documents(s: &Server) {
        let (_owner, c, db) = open_scratch(s, "sh_rg8");
        c.seed(&db, "c", 25_000, 0);
        let r = c.exec_page(r#"{"find": "c", "sort": {"_id": 1}}"#, 10_000, MAX_BYTES);
        let x = st(&r, 0);
        assert_eq!(x["kind"], "rows");
        assert_eq!(x["rows"].as_array().unwrap().len(), 10_000);
        assert_eq!(x["columns"].as_array().unwrap().len(), 1);
        let pages = walk(&c, x, 10_000, MAX_BYTES);
        let sizes: Vec<usize> = pages.iter().map(Vec::len).collect();
        assert_eq!(sizes, [10_000, 10_000, 5_000]);
        let flat: Vec<i64> = pages.concat();
        assert_eq!(flat, (0..25_000).collect::<Vec<i64>>());
    }

    /// B1: `updateOne` thiếu toán tử bị chặn ở client, document giữ nguyên.
    fn b1_update_without_operators_is_rejected_and_the_document_is_untouched(s: &Server) {
        let (_owner, c, _db) = open_scratch(s, "sh_b1");
        c.exec("db.c.insertOne({_id: 1, a: 1, keep: 1})");
        let r = c.exec("db.c.updateOne({_id: 1}, {name: 'x'})");
        let msg = st(&r, 0)["error"]["message"].as_str().unwrap_or_else(|| panic!("{r}"));
        assert!(msg.starts_with("invalid command: updateOne: "), "{msg}");
        assert!(msg.contains("requires update operators"), "{msg}");
        let r = c.exec("db.c.replaceOne({_id: 1}, {$set: {z: 1}})");
        assert!(st(&r, 0)["error"]["message"].as_str().unwrap().contains("must not contain update operators"), "{r}");
        assert_eq!(c.docs("db.c.find({_id: 1})"), [json!({"_id": i(1), "a": i(1), "keep": i(1)})]);
    }

    /// B2: `.sort` thiếu `(` không làm chết actor; connection vẫn chạy lệnh sau đó.
    fn b2_missing_paren_does_not_kill_the_connection(s: &Server) {
        let (_owner, c, _db) = open_scratch(s, "sh_b2");
        for text in ["db.c.find().sort", "db.c.find().sort é", "db.c.find().limit;"] {
            let r = c.exec(text);
            let msg = st(&r, 0)["error"]["message"].as_str().unwrap_or_else(|| panic!("{text}: {r}"));
            assert!(msg.starts_with("invalid command: "), "{text}: {msg}");
            assert!(!msg.contains("connection actor stopped"), "{text}: {msg}");
            let p = c.exec(r#"{"ping": 1}"#);
            assert!(st(&p, 0).get("error").is_none_or(Value::is_null), "{text}: {p}");
        }
    }

    fn shell_find_pages_like_the_json_command(s: &Server) {
        let (_owner, c, db) = open_scratch(s, "sh_page");
        c.seed(&db, "c", 2_500, 0);
        let r = c.exec_page("db.c.find({}).sort({_id: 1})", 1_000, MAX_BYTES);
        let pages = walk(&c, st(&r, 0), 1_000, MAX_BYTES);
        let sizes: Vec<usize> = pages.iter().map(Vec::len).collect();
        assert_eq!(sizes, [1_000, 1_000, 500]);
    }
}
