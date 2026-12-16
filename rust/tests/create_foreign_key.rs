//! N21: lệnh `createForeignKey` qua `s3b_call` với server thật (PostgreSQL, MySQL, MariaDB, SQL
//! Server) và các driver bị từ chối (SQLite, MongoDB, Redis). Bảng tên riêng (`s3b_fk_*`) trong
//! schema mặc định của từng server, xoá khi kết thúc kể cả khi assert fail. Không có server thì
//! `skip_or_fail`.
//!
//! Mọi test giữ một khoá chung: DDL trên cùng catalog chạy song song dễ deadlock (SQL Server 1205)
//! và ALTER TABLE chờ khoá của test khác.

mod common;
mod mongo_common;
mod mssql_common;
mod my_common;
mod pg_common;
mod redis_common;

use common::*;
use serde_json::{Value, json};
use std::any::Any;
use std::sync::mpsc;
use std::sync::{Mutex, MutexGuard};
use std::thread;
use std::time::Duration;

static LOCK: Mutex<()> = Mutex::new(());

fn serial() -> MutexGuard<'static, ()> {
    LOCK.lock().unwrap_or_else(|e| e.into_inner())
}

fn q_pg(s: &str) -> String {
    format!("\"{}\"", s.replace('"', "\"\""))
}
fn q_my(s: &str) -> String {
    format!("`{}`", s.replace('`', "``"))
}
fn q_ms(s: &str) -> String {
    format!("[{}]", s.replace(']', "]]"))
}

/// Một server đang dùng được cùng hai connection (`id` chạy lệnh, `holder` giữ khoá).
struct Spec {
    name: &'static str,
    schema: &'static str,
    q: fn(&str) -> String,
    id: u64,
    holder: u64,
    /// Giữ connection sống tới hết test (đóng khi drop).
    _keep: Box<dyn Any>,
    /// Câu mở transaction và khoá bảng `{t}` ở `holder`.
    lock: fn(&str) -> String,
    unlock: &'static str,
    /// Câu đếm số câu có `{m}` trong text đang chạy ở server (không tính session của câu đếm).
    active: fn(&str) -> String,
}

impl Spec {
    fn sql(&self, sql: &str) -> Value {
        exec(self.id, sql)
    }

    fn must(&self, sql: &str) {
        let r = self.sql(sql);
        let st = &statements(&r)[0];
        assert!(st["error"].is_null(), "{}: {sql}: {st}", self.name);
    }

    fn scalar(&self, sql: &str) -> String {
        let r = self.sql(sql);
        let st = &ok(&r)["statements"][0];
        assert_eq!(st["kind"], "rows", "{}: {sql}: {st}", self.name);
        st["rows"][0][0].as_str().unwrap().to_owned()
    }
}

/// Mọi server dùng được lúc này (server vắng thì `skip_or_fail` đã in/fail).
fn specs(test: &str) -> Vec<Spec> {
    let mut out = Vec::new();
    if let Some(s) = pg_common::server(test) {
        let (c, h) = (s.conn(), s.conn());
        out.push(Spec {
            name: "postgres",
            schema: "public",
            q: q_pg,
            id: c.id,
            holder: h.id,
            _keep: Box::new((c, h)),
            lock: |t| format!("BEGIN; LOCK TABLE public.{t} IN ACCESS EXCLUSIVE MODE"),
            unlock: "ROLLBACK",
            active: |m| {
                format!(
                    "select count(*) from pg_stat_activity where state = 'active' \
                     and pid <> pg_backend_pid() and query like '%{m}%'"
                )
            },
        });
    }
    for (flavor, name) in [
        (my_common::Flavor::MySql, "mysql"),
        (my_common::Flavor::MariaDb, "mariadb"),
    ] {
        if let Some(s) = my_common::server(flavor, test) {
            let (c, h) = (s.conn(), s.conn());
            out.push(Spec {
                name,
                schema: "s3b",
                q: q_my,
                id: c.id,
                holder: h.id,
                _keep: Box::new((c, h)),
                // Giữ khoá metadata của bảng: ALTER TABLE phải chờ.
                lock: |t| format!("START TRANSACTION; SELECT * FROM s3b.{t} FOR UPDATE"),
                unlock: "ROLLBACK",
                active: |m| {
                    format!(
                        "select count(*) from information_schema.processlist \
                         where command = 'Query' and id <> connection_id() and info like '%{m}%'"
                    )
                },
            });
        }
    }
    if let Some(s) = mssql_common::server(test) {
        let (c, h) = (s.conn(), s.conn());
        out.push(Spec {
            name: "sqlserver",
            schema: "dbo",
            q: q_ms,
            id: c.id,
            holder: h.id,
            _keep: Box::new((c, h)),
            lock: |t| format!("BEGIN TRANSACTION; UPDATE dbo.{t} SET txt = txt WHERE id = 1"),
            unlock: "IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION",
            active: |m| {
                format!(
                    "SELECT CAST(COUNT(*) AS int) FROM sys.dm_exec_requests r \
                     CROSS APPLY sys.dm_exec_sql_text(r.sql_handle) t \
                     WHERE r.session_id <> @@SPID AND t.text LIKE '%{m}%'"
                )
            },
        });
    }
    out
}

/// Cặp bảng cha/con tên riêng; xoá khi drop.
struct Tables<'a> {
    spec: &'a Spec,
    parent: String,
    child: String,
}

impl<'a> Tables<'a> {
    fn new(spec: &'a Spec, tag: &str) -> Self {
        let m = format!("s3b_fk_{tag}_{}_{}", std::process::id(), next_id());
        let t = Self {
            spec,
            parent: format!("{m}_p"),
            child: format!("{m}_c"),
        };
        let s = spec.schema;
        spec.must(&format!("DROP TABLE IF EXISTS {s}.{}", t.child));
        spec.must(&format!("DROP TABLE IF EXISTS {s}.{}", t.parent));
        spec.must(&format!(
            "CREATE TABLE {s}.{} (id int NOT NULL PRIMARY KEY)",
            t.parent
        ));
        spec.must(&format!("INSERT INTO {s}.{} (id) VALUES (1)", t.parent));
        spec.must(&format!(
            "CREATE TABLE {s}.{} (id int NOT NULL PRIMARY KEY, pid int NULL, txt varchar(20) NULL)",
            t.child
        ));
        spec.must(&format!(
            "INSERT INTO {s}.{} (id, pid, txt) VALUES (1, NULL, 'x')",
            t.child
        ));
        t
    }

    fn params(&self, name: &str, on_delete: &str, on_update: &str, dry: bool) -> Value {
        self.params_col("pid", name, on_delete, on_update, dry)
    }

    fn params_col(
        &self,
        col: &str,
        name: &str,
        on_delete: &str,
        on_update: &str,
        dry: bool,
    ) -> Value {
        json!({
            "connId": self.spec.id, "schema": self.spec.schema, "table": self.child,
            "column": col, "refSchema": self.spec.schema, "refTable": self.parent,
            "refColumn": "id", "name": name, "onDelete": on_delete, "onUpdate": on_update,
            "dryRun": dry
        })
    }

    /// Câu mong đợi theo hợp đồng §4.1.7.
    fn expected(&self, col: &str, name: &str, on_delete: &str, on_update: &str) -> String {
        let (q, s) = (self.spec.q, self.spec.schema);
        format!(
            "ALTER TABLE {}.{} ADD CONSTRAINT {} FOREIGN KEY ({}) REFERENCES {}.{} ({}) \
             ON DELETE {on_delete} ON UPDATE {on_update}",
            q(s),
            q(&self.child),
            q(name),
            q(col),
            q(s),
            q(&self.parent),
            q("id")
        )
    }

    /// `foreignKeys` của bảng con theo `schemaMetadata`.
    fn meta_fks(&self) -> Vec<Value> {
        let r = call(
            "schemaMetadata",
            json!({"connId": self.spec.id, "schema": self.spec.schema}),
        );
        let m = ok(&r);
        let s = m["schemas"]
            .as_array()
            .unwrap()
            .iter()
            .find(|s| s["name"] == self.spec.schema)
            .unwrap_or_else(|| panic!("{}: không có schema: {m}", self.spec.name));
        let t = s["tables"]
            .as_array()
            .unwrap()
            .iter()
            .find(|t| t["name"] == self.child.as_str())
            .unwrap_or_else(|| panic!("{}: không có bảng con", self.spec.name));
        t["foreignKeys"].as_array().unwrap().clone()
    }

    fn info_fks(&self) -> Vec<Value> {
        let r = call(
            "tableInfo",
            json!({"connId": self.spec.id, "schema": self.spec.schema, "table": self.child}),
        );
        ok(&r)["foreignKeys"].as_array().unwrap().clone()
    }

    /// Vi phạm khoá ngoại có thật ở database: chèn dòng con không có cha phải bị từ chối.
    fn orphan_insert_is_rejected(&self) -> bool {
        let r = self.spec.sql(&format!(
            "INSERT INTO {}.{} (id, pid) VALUES (900, 424242)",
            self.spec.schema, self.child
        ));
        let rejected = !statements(&r)[0]["error"].is_null();
        if !rejected {
            self.spec.must(&format!(
                "DELETE FROM {}.{} WHERE id = 900",
                self.spec.schema, self.child
            ));
        }
        rejected
    }
}

impl Drop for Tables<'_> {
    fn drop(&mut self) {
        let _ = exec(self.spec.holder, self.spec.unlock);
        let _ = exec(self.spec.id, self.spec.unlock);
        let s = self.spec.schema;
        let _ = exec(
            self.spec.id,
            &format!("DROP TABLE IF EXISTS {s}.{}", self.child),
        );
        let _ = exec(
            self.spec.id,
            &format!("DROP TABLE IF EXISTS {s}.{}", self.parent),
        );
    }
}

fn sql_of(r: &Value) -> String {
    ok(r)["sql"].as_str().unwrap().to_owned()
}

#[test]
fn dry_run_returns_the_contract_sql_and_creates_nothing() {
    let _g = serial();
    for sp in specs("fk_dry_run") {
        let t = Tables::new(&sp, "dry");
        let r = call(
            "createForeignKey",
            t.params("fk_dry", "NO ACTION", "CASCADE", true),
        );
        assert_eq!(
            sql_of(&r),
            t.expected("pid", "fk_dry", "NO ACTION", "CASCADE"),
            "{}",
            sp.name
        );
        assert!(t.meta_fks().is_empty(), "{}: dryRun đã tạo FK", sp.name);
        assert!(t.info_fks().is_empty(), "{}", sp.name);
        // Dòng mồ côi chèn được => không có ràng buộc nào.
        assert!(!t.orphan_insert_is_rejected(), "{}", sp.name);
        // `dryRun` vắng mặt mặc định là chạy thật.
        let mut p = t.params("fk_dry", "NO ACTION", "CASCADE", true);
        p.as_object_mut().unwrap().remove("dryRun");
        let r = call("createForeignKey", p);
        assert_eq!(t.meta_fks().len(), 1, "{}: {r}", sp.name);
    }
}

#[test]
fn real_run_creates_the_fk_and_returns_the_same_sql_as_dry_run() {
    let _g = serial();
    for sp in specs("fk_real") {
        let t = Tables::new(&sp, "real");
        let dry = call(
            "createForeignKey",
            t.params("fk_real", "NO ACTION", "NO ACTION", true),
        );
        let real = call(
            "createForeignKey",
            t.params("fk_real", "NO ACTION", "NO ACTION", false),
        );
        assert_eq!(sql_of(&real), sql_of(&dry), "{}", sp.name);
        assert_eq!(
            sql_of(&real),
            t.expected("pid", "fk_real", "NO ACTION", "NO ACTION"),
            "{}",
            sp.name
        );
        let fks = t.meta_fks();
        assert_eq!(fks.len(), 1, "{}: {fks:?}", sp.name);
        let fk = &fks[0];
        assert_eq!(fk["name"], "fk_real", "{}", sp.name);
        assert_eq!(fk["columns"], json!(["pid"]), "{}", sp.name);
        assert_eq!(fk["refSchema"], sp.schema, "{}", sp.name);
        assert_eq!(fk["refTable"], t.parent.as_str(), "{}", sp.name);
        assert_eq!(fk["refColumns"], json!(["id"]), "{}", sp.name);
        assert!(
            t.orphan_insert_is_rejected(),
            "{}: FK không có tác dụng",
            sp.name
        );
    }
}

#[test]
fn on_delete_and_on_update_are_read_back_by_table_info() {
    let _g = serial();
    // Mọi cặp hợp lệ chung của ba họ (SET DEFAULT cần default nên không thử ở đây).
    for (od, ou) in [
        ("CASCADE", "SET NULL"),
        ("SET NULL", "CASCADE"),
        ("NO ACTION", "NO ACTION"),
    ] {
        for sp in specs("fk_info") {
            let t = Tables::new(&sp, "info");
            let r = call("createForeignKey", t.params("fk_info", od, ou, false));
            assert_eq!(
                sql_of(&r),
                t.expected("pid", "fk_info", od, ou),
                "{}",
                sp.name
            );
            let fks = t.info_fks();
            assert_eq!(fks.len(), 1, "{} {od}/{ou}: {fks:?}", sp.name);
            assert_eq!(fks[0]["onDelete"], od, "{} {od}/{ou}", sp.name);
            assert_eq!(fks[0]["onUpdate"], ou, "{} {od}/{ou}", sp.name);
            assert_eq!(fks[0]["columns"], json!(["pid"]), "{}", sp.name);
        }
    }
}

#[test]
fn restrict_and_set_default_work_where_the_dialect_allows_them() {
    let _g = serial();
    for sp in specs("fk_restrict") {
        let t = Tables::new(&sp, "restrict");
        let r = call(
            "createForeignKey",
            t.params("fk_r", "RESTRICT", "RESTRICT", true),
        );
        match sp.name {
            "sqlserver" => assert_eq!(err_code(&r), "invalidRequest", "RESTRICT ở SQL Server"),
            _ => assert_eq!(
                sql_of(&r),
                t.expected("pid", "fk_r", "RESTRICT", "RESTRICT")
            ),
        }
        let r = call(
            "createForeignKey",
            t.params("fk_r", "SET DEFAULT", "NO ACTION", true),
        );
        match sp.name {
            "mysql" | "mariadb" => assert_eq!(err_code(&r), "invalidRequest", "SET DEFAULT"),
            _ => assert_eq!(
                sql_of(&r),
                t.expected("pid", "fk_r", "SET DEFAULT", "NO ACTION")
            ),
        }
        assert!(t.meta_fks().is_empty(), "{}", sp.name);
    }
}

#[test]
fn invalid_request_creates_nothing_and_does_not_reach_the_database() {
    let _g = serial();
    for sp in specs("fk_invalid") {
        let t = Tables::new(&sp, "invalid");
        for (name, od, ou) in [
            ("", "NO ACTION", "NO ACTION"),
            ("   ", "NO ACTION", "NO ACTION"),
            ("fk_x", "cascade", "NO ACTION"),
            ("fk_x", "NO ACTION", "CASCADE; DROP TABLE x"),
            ("fk_x", "", "NO ACTION"),
        ] {
            for dry in [true, false] {
                let r = call("createForeignKey", t.params(name, od, ou, dry));
                assert_eq!(
                    err_code(&r),
                    "invalidRequest",
                    "{} {name:?} {od} {ou}",
                    sp.name
                );
            }
        }
        assert!(t.meta_fks().is_empty(), "{}", sp.name);
        // Connection còn dùng được.
        assert_eq!(sp.scalar("select 1"), "1", "{}", sp.name);
    }
}

#[test]
fn names_with_quotes_dots_and_spaces_round_trip() {
    let _g = serial();
    for sp in specs("fk_names") {
        let t = Tables::new(&sp, "names");
        let name = match sp.name {
            "postgres" => "fk \"a.b\" c",
            "sqlserver" => "fk [a.b] c",
            _ => "fk `a.b` c",
        };
        let r = call(
            "createForeignKey",
            t.params(name, "NO ACTION", "NO ACTION", false),
        );
        assert_eq!(
            sql_of(&r),
            t.expected("pid", name, "NO ACTION", "NO ACTION"),
            "{}",
            sp.name
        );
        let fks = t.meta_fks();
        assert_eq!(fks.len(), 1, "{}: {fks:?}", sp.name);
        assert_eq!(fks[0]["name"], name, "{}", sp.name);
        // Khoảng trắng đầu/cuối của tên bị cắt.
        let t2 = Tables::new(&sp, "names2");
        let r = call(
            "createForeignKey",
            t2.params("  fk_trim  ", "NO ACTION", "NO ACTION", false),
        );
        assert_eq!(
            sql_of(&r),
            t2.expected("pid", "fk_trim", "NO ACTION", "NO ACTION")
        );
        assert_eq!(t2.meta_fks()[0]["name"], "fk_trim", "{}", sp.name);
    }
}

#[test]
fn wrong_column_type_is_sql_error_with_the_original_message_and_connection_stays_usable() {
    let _g = serial();
    for sp in specs("fk_type") {
        let t = Tables::new(&sp, "type");
        // `txt` (varchar) tham chiếu `id` (int).
        let r = call(
            "createForeignKey",
            t.params_col("txt", "fk_type", "NO ACTION", "NO ACTION", false),
        );
        assert_eq!(err_code(&r), "sqlError", "{}: {r}", sp.name);
        let msg = r["error"]["message"].as_str().unwrap();
        assert!(
            msg.len() > 10,
            "{}: thông báo gốc quá ngắn: {msg:?}",
            sp.name
        );
        assert!(t.meta_fks().is_empty(), "{}", sp.name);
        assert_eq!(sp.scalar("select 1"), "1", "{}", sp.name);
        // Chạy tiếp lệnh đúng trên cùng connection.
        let r = call(
            "createForeignKey",
            t.params("fk_type", "NO ACTION", "NO ACTION", false),
        );
        assert_eq!(t.meta_fks().len(), 1, "{}: {r}", sp.name);
    }
}

#[test]
fn existing_orphan_rows_are_sql_error_and_connection_stays_usable() {
    let _g = serial();
    for sp in specs("fk_orphan") {
        let t = Tables::new(&sp, "orphan");
        sp.must(&format!(
            "UPDATE {}.{} SET pid = 99 WHERE id = 1",
            sp.schema, t.child
        ));
        let r = call(
            "createForeignKey",
            t.params("fk_orphan", "NO ACTION", "NO ACTION", false),
        );
        assert_eq!(err_code(&r), "sqlError", "{}: {r}", sp.name);
        let msg = r["error"]["message"].as_str().unwrap().to_lowercase();
        assert!(msg.contains("foreign key"), "{}: {msg}", sp.name);
        assert!(t.meta_fks().is_empty(), "{}", sp.name);
        assert_eq!(sp.scalar("select 1"), "1", "{}", sp.name);
        // Sửa dữ liệu rồi tạo lại được.
        sp.must(&format!(
            "UPDATE {}.{} SET pid = 1 WHERE id = 1",
            sp.schema, t.child
        ));
        let r = call(
            "createForeignKey",
            t.params("fk_orphan", "NO ACTION", "NO ACTION", false),
        );
        assert!(r["ok"] == true, "{}: {r}", sp.name);
        assert_eq!(t.meta_fks().len(), 1, "{}", sp.name);
        // Trùng tên ràng buộc cũng là sqlError.
        let r = call(
            "createForeignKey",
            t.params("fk_orphan", "NO ACTION", "NO ACTION", false),
        );
        assert_eq!(err_code(&r), "sqlError", "{}: {r}", sp.name);
        assert_eq!(t.meta_fks().len(), 1, "{}", sp.name);
    }
}

#[test]
fn missing_tables_are_sql_error_and_bad_params_are_invalid_request() {
    let _g = serial();
    for sp in specs("fk_missing") {
        let t = Tables::new(&sp, "missing");
        let mut p = t.params("fk_m", "NO ACTION", "NO ACTION", false);
        p["refTable"] = json!("s3b_fk_no_such_table");
        let r = call("createForeignKey", p);
        assert_eq!(err_code(&r), "sqlError", "{}: {r}", sp.name);
        // Thiếu onDelete: lỗi parse.
        let mut p = t.params("fk_m", "NO ACTION", "NO ACTION", false);
        p.as_object_mut().unwrap().remove("onDelete");
        assert_eq!(
            err_code(&call("createForeignKey", p)),
            "invalidRequest",
            "{}",
            sp.name
        );
        // Kiểu sai của field.
        let mut p = t.params("fk_m", "NO ACTION", "NO ACTION", false);
        p["dryRun"] = json!("yes");
        assert_eq!(
            err_code(&call("createForeignKey", p)),
            "invalidRequest",
            "{}",
            sp.name
        );
        // Connection không tồn tại.
        let mut p = t.params("fk_m", "NO ACTION", "NO ACTION", false);
        p["connId"] = json!(999_999_999u64);
        assert_eq!(
            err_code(&call("createForeignKey", p)),
            "connNotFound",
            "{}",
            sp.name
        );
        assert_eq!(sp.scalar("select 1"), "1", "{}", sp.name);
    }
}

#[test]
fn cancel_while_waiting_for_a_table_lock_returns_cancelled_creates_no_fk_and_connection_stays_usable()
 {
    let _g = serial();
    for sp in specs("fk_cancel") {
        let t = Tables::new(&sp, "cancel");
        sp.must("select 1");
        let r = exec(sp.holder, &(sp.lock)(&t.child));
        assert!(statements(&r)[0]["error"].is_null(), "{}: {r}", sp.name);

        let id = next_id();
        let params = t.params("fk_cancel", "NO ACTION", "NO ACTION", false);
        let (tx, rx) = mpsc::channel();
        let h = thread::spawn(move || {
            let r = call_with_id(id, "createForeignKey", params);
            let _ = tx.send(());
            r
        });
        // ALTER TABLE chờ khoá; huỷ lặp tới khi xong.
        while rx.recv_timeout(Duration::from_millis(50)).is_err() {
            cancel(id);
        }
        let r = h.join().unwrap();
        assert_eq!(err_code(&r), "cancelled", "{}: {r}", sp.name);
        let _ = exec(sp.holder, sp.unlock);
        // Connection dùng lại được; nếu ALTER còn xếp hàng ở server thì lệnh này chờ nó xong, nên
        // kiểm FK sau đó mới đủ chắc.
        assert_eq!(sp.scalar("select 1"), "1", "{}", sp.name);
        assert!(
            t.meta_fks().is_empty(),
            "{}: FK vẫn được tạo sau khi huỷ",
            sp.name
        );
        let r = call(
            "createForeignKey",
            t.params("fk_cancel", "NO ACTION", "NO ACTION", false),
        );
        assert_eq!(r["ok"], true, "{}: {r}", sp.name);
        assert_eq!(t.meta_fks().len(), 1, "{}", sp.name);
    }
}

#[test]
fn request_cancelled_while_queued_behind_a_blocked_one_never_runs() {
    let _g = serial();
    for sp in specs("fk_queued") {
        let t = Tables::new(&sp, "queued");
        let r = exec(sp.holder, &(sp.lock)(&t.child));
        assert!(statements(&r)[0]["error"].is_null(), "{}: {r}", sp.name);

        // A chờ khoá; B xếp hàng sau A trên cùng connection (cùng tên ràng buộc: nếu B chạy
        // sẽ là sqlError trùng tên).
        let (a_id, b_id) = (next_id(), next_id());
        let cname = format!("fk_q_{}_{a_id}", std::process::id());
        let pa = t.params(&cname, "NO ACTION", "NO ACTION", false);
        let pb = pa.clone();
        let a = thread::spawn(move || call_with_id(a_id, "createForeignKey", pa));
        // Chờ theo điều kiện tới khi A đã nằm ở server (đang chờ khoá), rồi mới gửi B.
        let deadline = std::time::Instant::now() + Duration::from_secs(10);
        loop {
            let r = exec(sp.holder, &(sp.active)(&cname));
            if ok(&r)["statements"][0]["rows"][0][0] == "1" {
                break;
            }
            assert!(
                std::time::Instant::now() < deadline,
                "{}: A không thấy chạy",
                sp.name
            );
            thread::yield_now();
        }
        let (tx, rx) = mpsc::channel();
        let b = thread::spawn(move || {
            let r = call_with_id(b_id, "createForeignKey", pb);
            let _ = tx.send(());
            r
        });
        // Huỷ B nhiều lần (id chưa đăng ký thì bị bỏ qua); B không thể xong vì A đang chiếm connection.
        for _ in 0..40 {
            cancel(b_id);
            assert!(
                rx.recv_timeout(Duration::from_millis(10)).is_err(),
                "{}: B xong trong khi A còn bị khoá",
                sp.name
            );
        }
        let _ = exec(sp.holder, sp.unlock);
        let ra = a.join().unwrap();
        let rb = b.join().unwrap();
        // A có thể đã được huỷ nhầm? Không: ta chỉ huỷ B.
        assert_eq!(ra["ok"], true, "{}: {ra}", sp.name);
        assert_eq!(err_code(&rb), "cancelled", "{}: {rb}", sp.name);
        assert_eq!(t.meta_fks().len(), 1, "{}", sp.name);
    }
}

#[test]
fn sqlite_is_rejected_with_invalid_request() {
    let db = Db::new();
    let p = json!({
        "connId": db.conn, "schema": "main", "table": "t", "column": "c", "refSchema": "main",
        "refTable": "r", "refColumn": "id", "name": "fk", "onDelete": "CASCADE",
        "onUpdate": "CASCADE", "dryRun": true
    });
    let r = call("createForeignKey", p.clone());
    assert_eq!(err_code(&r), "invalidRequest");
    assert_eq!(r["error"]["message"], "method not supported by driver");
    // Chạy thật cũng bị chặn; DB không đổi, connection dùng được.
    let mut p = p;
    p["dryRun"] = json!(false);
    assert_eq!(err_code(&call("createForeignKey", p)), "invalidRequest");
    let r = db.exec("select 1");
    assert_eq!(first_cell_of(&r), "1");
    // Params hỏng vẫn trả invalidRequest.
    let r = call("createForeignKey", json!({"connId": db.conn}));
    assert_eq!(err_code(&r), "invalidRequest");
}

fn first_cell_of(r: &Value) -> String {
    ok(r)["statements"][0]["rows"][0][0]
        .as_str()
        .unwrap()
        .to_owned()
}

fn rejected_params(conn: u64) -> Value {
    json!({
        "connId": conn, "schema": "s", "table": "t", "column": "c", "refSchema": "s",
        "refTable": "r", "refColumn": "id", "name": "fk", "onDelete": "CASCADE",
        "onUpdate": "CASCADE", "dryRun": true
    })
}

#[test]
fn mongodb_is_rejected_with_invalid_request() {
    let _g = serial();
    let Some(s) = mongo_common::server("fk_mongo") else {
        return;
    };
    let c = s.conn();
    let r = call("createForeignKey", rejected_params(c.id));
    assert_eq!(err_code(&r), "invalidRequest");
    assert_eq!(r["error"]["message"], "method not supported by driver");
    let r = call("listDatabases", json!({"connId": c.id}));
    assert_eq!(r["ok"], true, "connection còn dùng được: {r}");
}

#[test]
fn redis_is_rejected_with_invalid_request() {
    let _g = serial();
    let Some(s) = redis_common::server("fk_redis") else {
        return;
    };
    let c = s.conn();
    let r = call("createForeignKey", rejected_params(c.id));
    assert_eq!(err_code(&r), "invalidRequest");
    assert_eq!(r["error"]["message"], "method not supported by driver");
    let r = call("listDatabases", json!({"connId": c.id}));
    assert_eq!(r["ok"], true, "connection còn dùng được: {r}");
}

// RG-N21-01 (phần tích hợp): lệnh cũ trên cả 7 driver chạy/bị từ chối như trước khi thêm `createForeignKey`.
#[test]
fn rg_n21_01_old_commands_behave_as_before_on_all_seven_drivers() {
    let _g = serial();
    let unsupported = |r: &Value| {
        assert_eq!(err_code(r), "invalidRequest");
        assert_eq!(r["error"]["message"], "method not supported by driver");
    };
    let old = |conn: u64, tag: &str| {
        assert_eq!(
            err_code(&call("noSuchMethod", json!({"connId": conn}))),
            "invalidRequest",
            "{tag}"
        );
        let r = call("listDatabases", json!({"connId": conn}));
        (r, tag.to_owned())
    };
    // SQLite: execute, schemaMetadata, tableInfo chạy; listDatabases bị từ chối.
    let db = Db::new();
    ok(&db.exec("create table t(a integer primary key, b text)"));
    assert_eq!(first_cell_of(&db.exec("select 1")), "1");
    assert_eq!(
        ok(&call("schemaMetadata", json!({"connId": db.conn})))["schemas"][0]["tables"][0]["name"],
        "t"
    );
    assert_eq!(
        ok(&call(
            "tableInfo",
            json!({"connId": db.conn, "schema": "main", "table": "t"})
        ))["columns"][0]["name"],
        "a"
    );
    let (r, _) = old(db.conn, "sqlite");
    unsupported(&r);
    // PostgreSQL, MySQL, MariaDB, SQL Server.
    for sp in specs("fk_rg") {
        let (r, tag) = old(sp.id, sp.name);
        assert!(
            !r["result"]["databases"].as_array().unwrap().is_empty(),
            "{tag}: {r}"
        );
        assert_eq!(sp.scalar("select 1"), "1", "{tag}");
        let t = Tables::new(&sp, "rg");
        assert!(t.meta_fks().is_empty(), "{tag}");
        assert_eq!(
            ok(&call(
                "tableInfo",
                json!({"connId": sp.id, "schema": sp.schema, "table": t.child})
            ))["columns"]
                .as_array()
                .unwrap()
                .len(),
            3,
            "{tag}"
        );
        let r = call(
            "tableRows",
            json!({"connId": sp.id, "schema": sp.schema, "table": t.child, "pageSize": 10, "maxPageBytes": MAX_BYTES}),
        );
        assert_eq!(ok(&r)["rows"].as_array().unwrap().len(), 1, "{tag}");
        assert!(
            ok(&call("schemaTree", json!({"connId": sp.id})))["schemas"].is_array(),
            "{tag}"
        );
        let r = call(
            "commit",
            json!({"connId": sp.id, "schema": sp.schema, "table": t.child, "columns": ["id"],
                   "deletes": [{"original": ["1"]}]}),
        );
        assert_eq!(ok(&r)["applied"], 1, "{tag}: {r}");
    }
    // MongoDB: listDatabases chạy, tableInfo vẫn bị từ chối.
    if let Some(s) = mongo_common::server("fk_rg_mongo") {
        let c = s.conn();
        let (r, tag) = old(c.id, "mongodb");
        assert_eq!(r["ok"], true, "{tag}: {r}");
        unsupported(&call(
            "tableInfo",
            json!({"connId": c.id, "schema": "s", "table": "t"}),
        ));
    }
    // Redis: listDatabases chạy, schemaTree/tableInfo/tableRows vẫn bị từ chối.
    if let Some(s) = redis_common::server("fk_rg_redis") {
        let c = s.conn();
        let (r, tag) = old(c.id, "redis");
        assert_eq!(r["ok"], true, "{tag}: {r}");
        unsupported(&call("schemaTree", json!({"connId": c.id})));
        unsupported(&call(
            "tableInfo",
            json!({"connId": c.id, "schema": "s", "table": "t"}),
        ));
    }
}
