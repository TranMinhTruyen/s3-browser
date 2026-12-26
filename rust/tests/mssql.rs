//! Test tích hợp driver SQL Server qua 4 hàm FFI, với server thật (`s3b-test-mssql`, SQL Server
//! 2022 trong `test-env/`). Không có server thì mỗi test in `SKIP ...` rồi đạt (xem
//! `mssql_common`).
//!
//! Mỗi test tự mở connection riêng (và đóng khi kết thúc) nên độc lập thứ tự chạy; bảng và
//! procedure tạo ra đều là đối tượng tạm (`#t`, `#p`) của chính session đó.
//!
//! TLS (6 mode, `encrypt_option`, chứng chỉ) nằm ở `mssql_tls.rs`.

mod common;
mod mssql_common;

use common::*;
use mssql_common::*;
use serde_json::{Value, json};
use std::time::{Duration, Instant};

/// R16: `execute` đã bắt đầu thì luôn thành công; câu bị huỷ mang mã `cancelled`.
fn assert_cancelled_statement(r: &Value) {
    let all = ok(r)["statements"].as_array().unwrap();
    assert_eq!(all.last().unwrap()["error"]["code"], "cancelled", "{r}");
}

/// Câu người dùng chạy chờ server đủ 5 giây sau huỷ, không hơn.
fn assert_waited_the_deadline(elapsed: Duration) {
    assert!(
        elapsed >= Duration::from_millis(4500) && elapsed < Duration::from_secs(7),
        "{elapsed:?}"
    );
}

fn st(r: &Value, i: usize) -> &Value {
    &statements(r)[i]
}

/// Bảng `rows` dòng x 2 KB: trang 3000 dòng (6 MB) lớn hơn mọi buffer socket nên `fetch` phải chờ
/// van; 20 000 dòng (40 MB) thì phần sau trang đó lớn hơn hạn mức van của các test dưới.
fn wide_table(monitor: &Conn, rows: u32) -> String {
    let t = format!("dbo.{}", marker("t_wide"));
    ok(&monitor.exec(&format!(
        "CREATE TABLE {t}(n int PRIMARY KEY, v int NOT NULL, pad nchar(1000) NOT NULL)"
    )));
    ok(&monitor.exec(&format!(
        "INSERT INTO {t} SELECT TOP {rows} ROW_NUMBER() OVER (ORDER BY (SELECT NULL)), 0, N'x' \
         FROM sys.all_objects a CROSS JOIN sys.all_objects b"
    )));
    t
}

/// Mở cursor (trang đầu 10 dòng) cho `sql` qua van, đóng van, `fetch` 3000 dòng, huỷ khi nó đang
/// chờ, nửa giây sau cho van thêm `after` byte. Trả response, thời gian từ lúc huỷ và cursor.
fn cancel_a_stalled_fetch(
    proxy: &ValveProxy,
    c: &Conn,
    sql: &str,
    after: i64,
) -> (Value, Duration, u64) {
    let r = c.exec_page(sql, 10, MAX_BYTES);
    let cursor = st(&r, 0)["cursorId"].as_u64().expect("phải còn cursor");
    proxy.close_after(0);
    let (conn, id) = (c.id, next_id());
    let t = std::thread::spawn(move || {
        call_with_id(
            id,
            "fetch",
            json!({"connId": conn, "cursorId": cursor, "pageSize": 3000, "maxPageBytes": MAX_BYTES}),
        )
    });
    std::thread::sleep(Duration::from_millis(500));
    assert!(!t.is_finished(), "fetch phải đang chờ server");
    let t0 = Instant::now();
    cancel(id);
    std::thread::sleep(Duration::from_millis(500));
    proxy.close_after(after);
    let r = t.join().unwrap();
    (r, t0.elapsed(), cursor)
}

/// Chạy `WAITFOR` 30 s trên `c` rồi huỷ: quá hạn chờ nên connection bị bỏ.
fn cancel_a_waitfor(monitor: &Conn, c: &Conn) {
    let m = marker("q56_wait");
    let id = next_id();
    let t = c.exec_in_thread(id, &format!("WAITFOR DELAY '00:00:30' /* {m} */"));
    wait_until_active(monitor, &m);
    cancel(id);
    assert_cancelled_statement(&t.join().unwrap());
}

/// `tableRows` của `c` (đang ở `tempdb`) trên bảng bị connection khác khoá, rồi huỷ.
fn cancel_blocked_table_rows_in_tempdb(s: &Server, c: &Conn) {
    let monitor = s.conn();
    let holder = s.conn();
    ok(&holder.exec("USE tempdb"));
    let table = marker("t_lock");
    ok(&holder.exec(&format!("CREATE TABLE dbo.{table}(a int primary key)")));
    ok(&holder.exec(&format!(
        "BEGIN TRANSACTION; SELECT * FROM dbo.{table} WITH (TABLOCKX, HOLDLOCK)"
    )));
    let id = next_id();
    let params = json!({
        "connId": c.id, "schema": "dbo", "table": table,
        "pageSize": 100, "maxPageBytes": MAX_BYTES
    });
    let t = std::thread::spawn(move || call_with_id(id, "tableRows", params));
    wait_until_active(&monitor, &table);
    cancel(id);
    let r = t.join().unwrap();
    assert_eq!(err_code(&r), "cancelled", "{r}");
    ok(&holder.exec("ROLLBACK TRANSACTION"));
    ok(&holder.exec(&format!("DROP TABLE dbo.{table}")));
}

fn page_len(r: &Value) -> usize {
    ok(r)["rows"].as_array().map_or(0, Vec::len)
}

/// Cặp bảng cha/con trống và tên khoá ngoại sẽ tạo (dùng làm needle cho proxy).
struct FkTables {
    monitor: Conn,
    parent: String,
    child: String,
    name: String,
}

impl FkTables {
    fn new(s: &Server) -> Self {
        let (parent, child, name) = (marker("fkp"), marker("fkc"), marker("fkname"));
        let monitor = s.conn();
        ok(&monitor.exec(&format!("CREATE TABLE dbo.{parent}(id int PRIMARY KEY)")));
        ok(&monitor.exec(&format!("CREATE TABLE dbo.{child}(pid int)")));
        Self {
            monitor,
            parent,
            child,
            name,
        }
    }

    fn params(&self, conn: u64) -> Value {
        json!({
            "connId": conn, "schema": "dbo", "table": self.child, "column": "pid",
            "refSchema": "dbo", "refTable": self.parent, "refColumn": "id", "name": self.name,
            "onDelete": "NO ACTION", "onUpdate": "NO ACTION", "dryRun": false
        })
    }

    fn needle(&self) -> Vec<u8> {
        self.name
            .encode_utf16()
            .flat_map(u16::to_le_bytes)
            .collect()
    }

    fn count(&self) -> Value {
        self.monitor.first(&format!(
            "SELECT COUNT(*) FROM sys.foreign_keys WHERE name = '{}'",
            self.name
        ))
    }

    fn drop_tables(&self) {
        ok(&self.monitor.exec(&format!("DROP TABLE dbo.{}", self.child)));
        ok(&self
            .monitor
            .exec(&format!("DROP TABLE dbo.{}", self.parent)));
    }
}

fn code_of(statement: &Value) -> &str {
    statement["error"]["code"].as_str().unwrap_or("")
}

fn message_of(statement: &Value) -> &str {
    statement["error"]["message"].as_str().unwrap_or("")
}

/// Mọi `type` của cột trong một statement.
fn types(statement: &Value) -> Vec<String> {
    statement["columns"]
        .as_array()
        .unwrap()
        .iter()
        .map(|c| c["type"].as_str().unwrap().to_owned())
        .collect()
}

/// `net_packet_size` của session hiện tại (số nguyên).
fn packet_size(c: &Conn) -> u32 {
    c.first("SELECT net_packet_size FROM sys.dm_exec_connections WHERE session_id = @@SPID")
        .as_str()
        .unwrap()
        .parse()
        .unwrap()
}

/// Chạy `sql` một statement rồi trả hàng đầu tiên (mỗi ô là chuỗi hoặc null).
fn first_row(c: &Conn, sql: &str) -> Value {
    let r = c.exec(sql);
    let x = st(&r, 0);
    assert_eq!(x["kind"], "rows", "{x}");
    x["rows"][0].clone()
}

mssql! {
    // ---- mở ----

    fn open_runs_a_query_and_close_makes_the_connection_unknown(s: &Server) {
        let r = s.open("disable");
        let id = ok(&r)["connId"].as_u64().unwrap();
        assert_eq!(first_cell(&exec(id, "SELECT 1")), "1");
        ok(&call("close", json!({"connId": id})));
        let r = exec(id, "SELECT 1");
        assert_eq!(err_code(&r), "connNotFound");
        // Đóng lần hai vẫn trả mã ổn định (không panic).
        let again = call("close", json!({"connId": id}));
        assert!(again["ok"] == true || err_code(&again) == "connNotFound", "{again}");
    }

    fn open_uses_the_requested_database_login_and_application_name(s: &Server) {
        let c = s.conn();
        assert_eq!(
            first_row(&c, "SELECT DB_NAME(), APP_NAME(), SUSER_NAME()"),
            json!(["master", "S3Browser", "sa"])
        );
        let c = s.conn_with("disable", json!({"database": "tempdb"}));
        assert_eq!(c.first("SELECT DB_NAME()"), "tempdb");
        // Thiếu hoặc rỗng `database` thì dùng database mặc định của login.
        for over in [json!({"database": null}), json!({"database": ""})] {
            let c = s.conn_with("disable", over);
            assert_eq!(c.first("SELECT DB_NAME()"), "master");
        }
    }

    /// Packet size TDS xin tối đa (32767). Server không nhất thiết cấp đúng số đó: SQL Server 2022
    /// cấp 32576, nên chỉ kiểm "gần mức tối đa và không vượt giá trị xin", xa mặc định 4096.
    fn open_negotiates_a_large_tds_packet_size(s: &Server) {
        let c = s.conn();
        let size = packet_size(&c);
        assert!((32_000..=32_767).contains(&size), "net_packet_size = {size}");
    }

    fn close_removes_the_session_from_the_server(s: &Server) {
        let monitor = s.conn();
        let c = s.conn();
        let link = c.link();
        assert!(link_exists(&monitor, &link));
        drop(c);
        wait_for(Duration::from_secs(10), "session đóng", || {
            !link_exists(&monitor, &link)
        });
    }

    fn wrong_password_is_open_failed_login_failed_without_leaking_it(s: &Server) {
        let wrong = s.wrong_password();
        let r = call("open", s.params_with("disable", json!({"password": wrong})));
        assert_eq!(err_code(&r), "openFailed");
        assert!(message_of_err(&r).contains("Login failed for user"), "{r}");
        assert!(!r.to_string().contains(&wrong), "{r}");
        assert!(!s.password_leaks_in(&r), "{r}");
    }

    fn wrong_user_and_wrong_database_are_open_failed(s: &Server) {
        let r = call("open", s.params_with("disable", json!({"username": "no_such_user_zz"})));
        assert_eq!(err_code(&r), "openFailed");
        assert!(message_of_err(&r).contains("Login failed"), "{r}");
        assert!(!s.password_leaks_in(&r));

        let r = call("open", s.params_with("disable", json!({"database": "no_such_db_zz"})));
        assert_eq!(err_code(&r), "openFailed");
        assert!(message_of_err(&r).contains("no_such_db_zz"), "{r}");
        assert!(!s.password_leaks_in(&r));
    }

    /// Địa chỉ không định tuyến được: `open` phải trả `openFailed` sau khoảng 10 giây (không treo).
    /// Ignore vì chạy ~10 giây và phụ thuộc cách mạng của máy trả lời.
    #[ignore = "cần mạng: chờ tới 10 giây, kết quả phụ thuộc môi trường mạng"]
    fn connect_timeout_gives_open_failed_within_about_ten_seconds(s: &Server) {
        let t0 = Instant::now();
        let r = call(
            "open",
            s.params_with("disable", json!({"host": "10.255.255.1", "port": 1433})),
        );
        let took = t0.elapsed();
        assert_eq!(err_code(&r), "openFailed", "{r}");
        assert!(took < Duration::from_secs(15), "{took:?}");
    }

    // ---- thực thi ----

    fn select_returns_columns_rows_and_done(s: &Server) {
        let c = s.conn();
        let r = c.exec("SELECT 1 AS a, N'x' AS b, NULL AS n, CAST(NULL AS varchar(5)) AS v");
        let x = st(&r, 0);
        assert_eq!(x["kind"], "rows");
        assert_eq!(x["index"], 0);
        assert_eq!(x["done"], true);
        assert!(x["cursorId"].is_null());
        assert!(x["error"].is_null());
        assert_eq!(x["columns"][0], json!({"name": "a", "type": "int"}));
        assert_eq!(x["columns"][1], json!({"name": "b", "type": "nvarchar"}));
        // `NULL` trần của T-SQL có kiểu `int`.
        assert_eq!(x["columns"][2], json!({"name": "n", "type": "int"}));
        assert_eq!(x["columns"][3], json!({"name": "v", "type": "varchar"}));
        assert_eq!(x["rows"], json!([["1", "x", null, null]]));
        assert!(x["firstRowMs"].is_u64(), "{x}");
        assert!(x["elapsedMs"].is_u64(), "{x}");
    }

    fn query_without_rows_still_has_columns_and_is_done(s: &Server) {
        let c = s.conn();
        let r = c.exec("SELECT 1 AS a WHERE 1 = 0");
        let x = st(&r, 0);
        assert_eq!(x["kind"], "rows");
        assert_eq!(x["rows"], json!([]));
        assert_eq!(x["done"], true);
        assert_eq!(x["columns"][0]["name"], "a");
    }

    fn empty_string_and_null_are_different_cells(s: &Server) {
        let c = s.conn();
        let r = c.exec("SELECT '' AS e, NULL AS n, ' ' AS sp, N'' AS ne");
        assert_eq!(st(&r, 0)["rows"], json!([["", null, " ", ""]]));
    }

    fn dml_and_ddl_report_rows_affected(s: &Server) {
        let c = s.conn();
        let r = c.exec("CREATE TABLE #aff(a int)");
        assert_eq!(st(&r, 0)["kind"], "affected");
        assert_eq!(st(&r, 0)["rowsAffected"], 0);
        let r = c.exec("INSERT #aff VALUES (1),(2),(3),(4),(5)");
        assert_eq!(st(&r, 0)["rowsAffected"], 5);
        let r = c.exec("UPDATE #aff SET a = a + 10 WHERE a <= 2");
        assert_eq!(st(&r, 0)["rowsAffected"], 2);
        let r = c.exec("DELETE #aff WHERE a > 3");
        assert_eq!(st(&r, 0)["rowsAffected"], 4);
        let r = c.exec("DELETE #aff WHERE 1 = 0");
        assert_eq!(st(&r, 0)["rowsAffected"], 0);
        assert_eq!(c.first("SELECT COUNT(*) FROM #aff"), "1");
        // `SET`, `PRINT`, `USE` không có result set và không có dòng bị ảnh hưởng.
        for sql in ["SET NOCOUNT ON", "PRINT 'hi'", "USE tempdb"] {
            let r = c.exec(sql);
            assert_eq!(st(&r, 0)["kind"], "affected", "{sql}");
            assert_eq!(st(&r, 0)["rowsAffected"], 0, "{sql}");
        }
    }

    /// `rowsAffected` là của câu CUỐI trong batch (giới hạn đã biết: số dòng lấy bằng
    /// `SELECT @@ROWCOUNT` sau batch).
    fn rows_affected_of_a_batch_is_that_of_its_last_statement(s: &Server) {
        let c = s.conn();
        ok(&c.exec("CREATE TABLE #last(a int)"));
        let r = c.exec("INSERT #last VALUES (1),(2),(3); UPDATE #last SET a = a + 1 WHERE a = 1");
        assert_eq!(statements(&r).len(), 1, "{r}");
        assert_eq!(st(&r, 0)["rowsAffected"], 1, "{r}");
    }

    fn sql_error_is_in_the_statement_not_the_request_and_keeps_the_session(s: &Server) {
        let c = s.conn();
        ok(&c.exec("CREATE TABLE #keep(a int)"));
        let spid = c.spid();
        let r = c.exec("SELECT * FROM no_such_table_zz");
        let x = st(&r, 0);
        assert_eq!(code_of(x), "sqlError");
        assert_eq!(
            message_of(x),
            "Msg 208, Level 16, State 1, Line 1: Invalid object name 'no_such_table_zz'."
        );
        assert_eq!(x["index"], 0);
        assert_eq!(x["kind"], "affected");
        // Lỗi của server không làm mất session: cùng SPID và bảng tạm còn.
        assert_eq!(c.spid(), spid);
        assert_eq!(c.first("SELECT COUNT(*) FROM #keep"), "0");
        // Cú pháp sai: Msg 102.
        let r = c.exec("SELECT )");
        assert!(message_of(st(&r, 0)).starts_with("Msg 102, Level 15"), "{r}");
        // Chia cho 0 ở dòng đầu (chưa có dòng nào): Msg 8134.
        let r = c.exec("SELECT 1/0 AS x");
        assert!(message_of(st(&r, 0)).starts_with("Msg 8134"), "{r}");
        assert_eq!(c.spid(), spid);
    }

    fn constraint_error_is_a_statement_error(s: &Server) {
        let c = s.conn();
        let r = c.exec("CREATE TABLE #dup(a int PRIMARY KEY); INSERT #dup VALUES (1),(1)");
        assert_eq!(statements(&r).len(), 1, "{r}");
        assert!(message_of(st(&r, 0)).starts_with("Msg 2627"), "{r}");
        // Batch lỗi giữa chừng: bảng đã tạo (không có transaction ngầm nào).
        assert_eq!(c.first("SELECT COUNT(*) FROM #dup"), "0");
    }

    fn script_runs_batches_in_order_and_stops_at_the_first_error(s: &Server) {
        let c = s.conn();
        let r = c.exec(
            "CREATE TABLE #z(a int)\nGO\nINSERT #z VALUES (1),(2)\nGO\nSELECT * FROM #z ORDER BY a\n\
             GO\nSELECT * FROM no_such_table_zz\nGO\nSELECT 99",
        );
        let all = statements(&r);
        assert_eq!(all.len(), 4, "batch sau lỗi không được chạy: {r}");
        assert_eq!(all[0]["kind"], "affected");
        assert_eq!(all[1]["rowsAffected"], 2);
        assert_eq!(all[2]["rows"], json!([["1"], ["2"]]));
        assert_eq!(code_of(&all[3]), "sqlError");
        for (i, x) in all.iter().enumerate() {
            assert_eq!(x["index"], i);
        }
        // Mỗi statement giữ đúng text batch của nó (không có dòng `GO`).
        assert_eq!(all[0]["sql"], "CREATE TABLE #z(a int)");
        assert_eq!(all[3]["sql"], "SELECT * FROM no_such_table_zz");
    }

    /// Plan N7: batch có `GO` gồm INSERT + SELECT cho hai Result.
    fn two_go_batches_give_two_results_and_the_insert_batch_gives_the_select(s: &Server) {
        let c = s.conn();
        let r = c.exec("SELECT 1 AS a\nGO\nSELECT 2 AS b");
        let all = statements(&r);
        assert_eq!(all.len(), 2);
        assert_eq!(all[0]["columns"][0]["name"], "a");
        assert_eq!(all[0]["rows"], json!([["1"]]));
        assert_eq!(all[1]["columns"][0]["name"], "b");
        assert_eq!(all[1]["rows"], json!([["2"]]));
        assert_eq!((all[0]["index"].clone(), all[1]["index"].clone()), (json!(0), json!(1)));

        let r = c.exec(
            "CREATE TABLE #g(a int)\nGO\nINSERT #g VALUES (1),(2)\nSELECT a FROM #g ORDER BY a\n\
             GO\nSELECT COUNT(*) AS n FROM #g",
        );
        let all = statements(&r);
        assert_eq!(all.len(), 3, "{r}");
        assert_eq!(all[0]["kind"], "affected");
        assert_eq!(all[1]["rows"], json!([["1"], ["2"]]));
        assert_eq!(all[2]["rows"], json!([["2"]]));
    }

    /// Nhiều result set trong MỘT batch (không có `GO`) thành nhiều Result cùng `index`.
    fn several_result_sets_in_one_batch_share_the_index(s: &Server) {
        let c = s.conn();
        let r = c.exec("SELECT 1 AS a; SELECT 2 AS b; SELECT 3 AS c");
        let all = statements(&r);
        assert_eq!(all.len(), 3);
        for (i, name) in ["a", "b", "c"].into_iter().enumerate() {
            assert_eq!(all[i]["columns"][0]["name"], name);
            assert_eq!(all[i]["rows"], json!([[(i + 1).to_string()]]));
            assert_eq!(all[i]["index"], 0);
        }
    }

    /// `GO 5` (lặp batch) KHÔNG hỗ trợ: dòng đó được gửi nguyên cho server nên server báo cú pháp.
    /// Giới hạn đã biết, ghi nhận để khi hỗ trợ thì đổi test này.
    fn known_limit_go_with_a_count_is_sent_to_the_server_and_fails(s: &Server) {
        let c = s.conn();
        let r = c.exec("SELECT 1\nGO 5\nSELECT 2");
        assert_eq!(statements(&r).len(), 1, "{r}");
        assert!(message_of(st(&r, 0)).starts_with("Msg 102"), "{r}");
        assert_eq!(c.first("SELECT 1"), "1");
    }

    fn empty_or_go_only_script_has_no_statements(s: &Server) {
        let c = s.conn();
        for sql in ["", "   \n  ", "GO", "GO\nGO\n  go  ", "-- chỉ có comment"] {
            let r = c.exec(sql);
            if sql.starts_with("--") {
                // Comment trần vẫn được gửi cho server: không có gì để chạy nên không lỗi.
                assert!(r["ok"] == true, "{sql:?}: {r}");
            } else {
                assert_eq!(statements(&r).len(), 0, "{sql:?}: {r}");
            }
        }
        assert_eq!(c.first("SELECT 1"), "1");
    }

    /// Plan N7: procedure tạo được (`CREATE PROCEDURE` phải đứng một mình trong batch nên cần `GO`).
    fn procedures_can_be_created_and_called(s: &Server) {
        let c = s.conn();
        let r = c.exec("CREATE PROCEDURE #p_rows AS BEGIN SELECT 41 + 1 AS answer END\nGO\nEXEC #p_rows");
        let all = statements(&r);
        assert_eq!(all.len(), 2, "{r}");
        assert_eq!(all[0]["kind"], "affected");
        assert_eq!(all[1]["rows"], json!([["42"]]));
        assert_eq!(all[1]["index"], 1);
        // Procedure không có result set chỉ trả `affected`; biến phiên không tồn tại giữa các batch
        // nhưng bảng tạm thì có.
        let r = c.exec(
            "CREATE TABLE #pt(a int)\nGO\nCREATE PROCEDURE #p_ins AS BEGIN INSERT #pt VALUES (7) END\nGO\nEXEC #p_ins",
        );
        assert_eq!(statements(&r).len(), 3, "{r}");
        assert_eq!(st(&r, 2)["kind"], "affected");
        assert_eq!(c.first("SELECT a FROM #pt"), "7");
    }

    fn calling_a_missing_procedure_is_a_statement_error(s: &Server) {
        let c = s.conn();
        let r = c.exec("EXEC no_such_proc_zz\nGO\nSELECT 2");
        assert_eq!(statements(&r).len(), 1, "{r}");
        assert!(message_of(st(&r, 0)).starts_with("Msg 2812"), "{r}");
        assert_eq!(c.first("SELECT 1"), "1");
    }

    fn session_state_and_transactions_persist_between_executes(s: &Server) {
        let c = s.conn();
        ok(&c.exec("CREATE TABLE #tx(a int)"));
        ok(&c.exec("BEGIN TRAN"));
        ok(&c.exec("INSERT #tx VALUES (1),(2)"));
        assert_eq!(c.first("SELECT COUNT(*) FROM #tx"), "2");
        assert_eq!(c.first("SELECT @@TRANCOUNT"), "1");
        ok(&c.exec("ROLLBACK"));
        assert_eq!(c.first("SELECT COUNT(*) FROM #tx"), "0");
        assert_eq!(c.first("SELECT @@TRANCOUNT"), "0");
        ok(&c.exec("USE tempdb"));
        assert_eq!(c.first("SELECT DB_NAME()"), "tempdb");
    }

    // ---- phân trang ----

    /// Plan: 1.234 dòng, trang 500 -> 500 / 500 / 234 + `done`.
    fn paging_fetches_every_row_exactly_once(s: &Server) {
        let c = s.conn();
        let r = c.exec_page(&series_ms(1234), 500, MAX_BYTES);
        let x = st(&r, 0);
        assert_eq!(x["rows"].as_array().unwrap().len(), 500);
        assert_eq!(x["done"], false);
        assert!(x["truncated"].is_null());
        let cursor = x["cursorId"].as_u64().unwrap();
        assert_eq!(x["rows"][0], json!(["1", "row 1"]));

        let f = c.fetch_page(cursor, 500, MAX_BYTES);
        let p2 = ok(&f);
        assert_eq!(p2["rows"].as_array().unwrap().len(), 500);
        assert_eq!(p2["done"], false);
        assert_eq!(p2["rows"][0], json!(["501", "row 501"]));

        let f = c.fetch_page(cursor, 500, MAX_BYTES);
        let p3 = ok(&f);
        assert_eq!(p3["rows"].as_array().unwrap().len(), 234);
        assert_eq!(p3["done"], true);
        assert_eq!(p3["rows"][233], json!(["1234", "row 1234"]));

        // Cursor hết dòng thì bị bỏ.
        assert_eq!(err_code(&c.fetch(cursor)), "cursorNotFound");
        assert_eq!(c.first("SELECT 1"), "1");
    }

    fn exact_page_size_result_is_done_in_the_first_page(s: &Server) {
        let c = s.conn();
        // Trang vừa đầy: cursor đọc trước 1 dòng, thấy hết nên báo `done` ngay, không giữ cursor.
        let r = c.exec_page(&series_ms(10), 10, MAX_BYTES);
        let x = st(&r, 0);
        assert_eq!(x["rows"].as_array().unwrap().len(), 10);
        assert_eq!(x["done"], true, "{x}");
        assert!(x["cursorId"].is_null(), "{x}");
        assert_eq!(c.first("SELECT 1"), "1");
    }

    fn page_size_plus_one_row_puts_the_peeked_row_first_on_page_two(s: &Server) {
        let c = s.conn();
        let r = c.exec_page(&series_ms(11), 10, MAX_BYTES);
        let x = st(&r, 0);
        assert_eq!(x["rows"].as_array().unwrap().len(), 10);
        assert_eq!(x["rows"][9], json!(["10", "row 10"]));
        assert_eq!(x["done"], false, "{x}");
        let cursor = x["cursorId"].as_u64().unwrap();
        let f = c.fetch_page(cursor, 10, MAX_BYTES);
        assert_eq!(ok(&f)["rows"], json!([["11", "row 11"]]));
        assert_eq!(ok(&f)["done"], true);
        assert_eq!(err_code(&c.fetch(cursor)), "cursorNotFound");
        assert_eq!(c.first("SELECT 1"), "1");
    }

    fn fetching_a_multiple_of_page_size_has_no_empty_trailing_page(s: &Server) {
        let c = s.conn();
        let r = c.exec_page(&series_ms(1000), 100, MAX_BYTES);
        let x = st(&r, 0);
        let cursor = x["cursorId"].as_u64().unwrap();
        let mut pages = vec![x["rows"].as_array().unwrap().clone()];
        let mut done = x["done"] == true;
        while !done {
            let f = c.fetch_page(cursor, 100, MAX_BYTES);
            pages.push(ok(&f)["rows"].as_array().unwrap().clone());
            done = ok(&f)["done"] == true;
        }
        assert_eq!(pages.len(), 10);
        assert!(pages.iter().all(|p| p.len() == 100), "không có trang rỗng thừa");
        let ids: Vec<String> = pages.iter().flatten().map(|r| r[0].as_str().unwrap().to_owned()).collect();
        assert_eq!(ids, (1..=1000).map(|n| n.to_string()).collect::<Vec<_>>());
    }

    fn peeked_row_counts_its_bytes_on_the_next_page(s: &Server) {
        let c = s.conn();
        // Mỗi dòng đúng 10 byte, ngưỡng 20: 2 dòng/trang; dòng đọc trước phải được tính ở trang sau.
        let sql = format!("select right(concat('0000000000', x), 10) from ({}) q", series_ms(5));
        let r = c.exec_page(&sql, 100, 20);
        let x = st(&r, 0);
        let mut sizes = vec![x["rows"].as_array().unwrap().len()];
        let mut all: Vec<String> = x["rows"].as_array().unwrap().iter().map(|r| r[0].as_str().unwrap().to_owned()).collect();
        let cursor = x["cursorId"].as_u64().unwrap();
        loop {
            let f = c.fetch_page(cursor, 100, 20);
            let p = ok(&f);
            sizes.push(p["rows"].as_array().unwrap().len());
            all.extend(p["rows"].as_array().unwrap().iter().map(|r| r[0].as_str().unwrap().to_owned()));
            if p["done"] == true {
                break;
            }
        }
        assert_eq!(sizes, [2, 2, 1]);
        assert_eq!(all, ["0000000001", "0000000002", "0000000003", "0000000004", "0000000005"]);
    }

    fn page_size_larger_than_the_result_is_done(s: &Server) {
        let c = s.conn();
        let r = c.exec_page(&series_ms(3), 500, MAX_BYTES);
        assert_eq!(st(&r, 0)["done"], true);
        assert_eq!(row_count(&r, 0), 3);
        assert!(st(&r, 0)["cursorId"].is_null());
    }

    fn max_page_bytes_limits_the_page(s: &Server) {
        let c = s.conn();
        let r = c.exec_page(&series_ms(1000), 1000, 2000);
        let x = st(&r, 0);
        let n = x["rows"].as_array().unwrap().len();
        assert!(n > 0 && n < 1000, "{n}");
        assert_eq!(x["done"], false);
        let cursor = x["cursorId"].as_u64().unwrap();
        // Lấy hết phần còn lại: đủ 1000 dòng, không mất không trùng.
        let mut total = n;
        loop {
            let f = c.fetch_page(cursor, 1000, 2000);
            let page = ok(&f);
            total += page["rows"].as_array().unwrap().len();
            if page["done"] == true {
                break;
            }
        }
        assert_eq!(total, 1000);
    }

    fn a_single_row_larger_than_max_page_bytes_is_still_returned(s: &Server) {
        let c = s.conn();
        let r = c.exec_page("SELECT REPLICATE(CAST('x' AS varchar(max)), 100000) AS big", 10, 100);
        let x = st(&r, 0);
        assert_eq!(x["rows"].as_array().unwrap().len(), 1);
        assert_eq!(x["rows"][0][0].as_str().unwrap().len(), 100_000);
        // Trang đầy theo byte nhưng đọc trước thấy hết dòng nên `done`, không giữ cursor.
        assert_eq!(x["done"], true);
        assert!(x["cursorId"].is_null());
    }

    fn non_last_batch_with_more_rows_is_truncated_and_the_last_keeps_the_cursor(s: &Server) {
        let c = s.conn();
        let r = c.exec_page(
            &format!("{}\nGO\n{}", series_ms(900), series_ms(700)),
            100,
            MAX_BYTES,
        );
        let first = st(&r, 0);
        assert_eq!(first["truncated"], true, "{first}");
        assert_eq!(first["done"], false);
        assert!(first["cursorId"].is_null());
        assert_eq!(first["rows"].as_array().unwrap().len(), 100);
        let last = st(&r, 1);
        assert_eq!(last["done"], false);
        let cursor = last["cursorId"].as_u64().unwrap();
        assert_eq!(ok(&c.fetch_page(cursor, 100, MAX_BYTES))["rows"][0][0], "101");
        // Connection còn đồng bộ sau khi bỏ dở result set của batch đầu.
        drop_cursor_by_running(&c);
        assert_eq!(c.first("SELECT 5"), "5");
    }

    /// Result set đầu của MỘT batch nhiều result set mà còn dòng: chỉ lấy trang đầu và bỏ các set sau.
    fn truncated_first_result_set_of_a_batch_skips_the_later_sets(s: &Server) {
        let c = s.conn();
        let r = c.exec_page(&format!("{}; SELECT 7 AS z", series_ms(300)), 50, MAX_BYTES);
        let all = statements(&r);
        assert_eq!(all.len(), 1, "set sau không được đọc khi set trước còn dòng: {r}");
        assert_eq!(all[0]["done"], false);
        // Connection còn đồng bộ.
        assert_eq!(c.first("SELECT 5"), "5");
    }

    fn fetch_with_unknown_cursor_or_connection_has_stable_codes(s: &Server) {
        let c = s.conn();
        assert_eq!(err_code(&c.fetch(987_654_321)), "cursorNotFound");
        assert_eq!(err_code(&fetch(987_654_321, 1)), "connNotFound");
        assert_eq!(err_code(&exec(987_654_321, "SELECT 1")), "connNotFound");
        assert_eq!(c.first("SELECT 1"), "1");
    }

    fn a_new_execute_drops_the_previous_cursor(s: &Server) {
        let c = s.conn();
        let r = c.exec_page(&series_ms(100), 10, MAX_BYTES);
        let cursor = st(&r, 0)["cursorId"].as_u64().unwrap();
        assert_eq!(c.first("SELECT 2"), "2");
        assert_eq!(err_code(&c.fetch(cursor)), "cursorNotFound");
    }

    /// Lỗi giữa trang đầu (sau vài dòng): trả các dòng trước, rồi một Result lỗi cùng `index`.
    fn error_after_some_rows_in_the_first_page_gives_rows_then_an_error_statement(s: &Server) {
        let c = s.conn();
        let spid = c.spid();
        let r = c.exec_page(
            &format!("SELECT 1/(x - 3) AS v FROM ({}) q", series_ms(10)),
            100,
            MAX_BYTES,
        );
        let all = statements(&r);
        assert_eq!(all.len(), 2, "{r}");
        assert_eq!(all[0]["kind"], "rows");
        assert_eq!(all[0]["rows"], json!([["0"], ["-1"]]));
        assert_eq!(all[0]["done"], true);
        assert!(all[0]["cursorId"].is_null());
        assert_eq!(all[1]["index"], 0);
        assert!(message_of(&all[1]).starts_with("Msg 8134"), "{r}");
        // Server báo lỗi trọn vẹn nên connection còn nguyên session.
        assert_eq!(c.spid(), spid);
    }

    fn error_in_the_middle_of_a_fetch_is_reported_and_the_connection_survives(s: &Server) {
        let c = s.conn();
        ok(&c.exec("CREATE TABLE #keep(a int)"));
        let spid = c.spid();
        // Dòng x = 700 chia cho 0; các dòng trước đó phải tới đủ (699 dòng).
        let r = c.exec_page(
            &format!("SELECT 1/(x - 700) AS v FROM ({}) q", series_ms(1000)),
            100,
            MAX_BYTES,
        );
        let cursor = st(&r, 0)["cursorId"].as_u64().unwrap();
        let mut rows = st(&r, 0)["rows"].as_array().unwrap().len();
        let mut failure = None;
        for _ in 0..20 {
            let f = c.fetch_page(cursor, 100, MAX_BYTES);
            if f["ok"] != true {
                failure = Some(f);
                break;
            }
            assert_eq!(f["result"]["done"], false, "lỗi phải tới trước khi hết dòng");
            rows += f["result"]["rows"].as_array().unwrap().len();
        }
        let f = failure.expect("fetch phải gặp lỗi chia cho 0");
        assert_eq!(err_code(&f), "sqlError");
        assert!(
            f["error"]["message"].as_str().unwrap().starts_with("Msg 8134"),
            "{f}"
        );
        assert_eq!(rows, 699, "đủ các dòng trước dòng lỗi, không mất không trùng");
        // Cursor đã bị bỏ, connection dùng tiếp được và vẫn là session cũ.
        assert_eq!(err_code(&c.fetch(cursor)), "cursorNotFound");
        assert_eq!(c.spid(), spid);
        assert_eq!(c.first("SELECT COUNT(*) FROM #keep"), "0");
    }

    fn close_with_an_open_cursor_succeeds(s: &Server) {
        let r = s.open("disable");
        let id = ok(&r)["connId"].as_u64().unwrap();
        let r = exec_page(id, &endless_rows("closing"), 10, MAX_BYTES);
        assert_eq!(st(&r, 0)["done"], false);
        let t0 = Instant::now();
        ok(&call("close", json!({"connId": id})));
        assert!(t0.elapsed() < Duration::from_secs(10), "{:?}", t0.elapsed());
        assert_eq!(err_code(&exec(id, "SELECT 1")), "connNotFound");
    }

    // ---- bỏ cursor ----

    /// Plan: bỏ cursor 100.000 dòng thì lệnh kế không treo. Server đọc bỏ kịp thì chạy luôn;
    /// không kịp thì connection bị thay và lệnh kế báo reset, chạy lại mới ra kết quả.
    /// Giới hạn không cố định 1 giây (máy tải thì sai): lấy theo số đo ngay trong test, trên cùng
    /// máy và tải, là `max(1 s, 4 x (t_conn + t_full))` với `t_conn` = tạo connection thứ hai và
    /// `t_full` = đọc hết cùng truy vấn trên connection đó (chi phí tối đa của việc bỏ cursor).
    /// Giới hạn này lớn hơn thời gian đọc bỏ hết nên test chỉ canh treo và kết quả đúng; lỗi "đọc
    /// bỏ hết thay vì bỏ connection" do `abandoning_an_endless_cursor_replaces_the_connection` canh.
    fn abandoning_a_big_cursor_makes_the_next_command_fast(s: &Server) {
        let t = Instant::now();
        let probe = s.conn();
        let t_conn = t.elapsed();
        let t = Instant::now();
        let r = probe.exec_page(&series_ms(100_000), 1000, MAX_BYTES);
        let mut done = st(&r, 0)["done"] == true;
        let cursor = st(&r, 0)["cursorId"].as_u64();
        while !done {
            let f = probe.fetch_page(cursor.expect("cursorId"), 5000, MAX_BYTES);
            done = ok(&f)["done"] == true;
        }
        let t_full = t.elapsed();
        let limit = Duration::from_secs(1).max(4 * (t_conn + t_full));

        let c = s.conn();
        let r = c.exec_page(&series_ms(100_000), 10, MAX_BYTES);
        assert_eq!(st(&r, 0)["done"], false);
        let t0 = Instant::now();
        let mut r = c.exec("SELECT 5");
        if is_reset_notice(&r) {
            r = c.exec("SELECT 5");
        }
        assert_eq!(first_cell(&r), "5");
        assert!(t0.elapsed() < limit, "{:?} >= {limit:?}", t0.elapsed());
    }

    /// Cursor vô tận (không bao giờ đọc hết): vẫn không treo, nhưng session cũ bị bỏ (đóng TCP,
    /// nối lại) nên bảng tạm mất; lệnh kế báo reset (B1), chạy lại mới ra kết quả.
    fn abandoning_an_endless_cursor_replaces_the_connection(s: &Server) {
        let monitor = s.conn();
        let c = s.conn();
        ok(&c.exec("CREATE TABLE #gone(a int)"));
        let old_link = c.link();
        let m = marker("ab_endless");
        let r = c.exec_page(&endless_rows(&m), 10, MAX_BYTES);
        assert_eq!(st(&r, 0)["done"], false);
        wait_until_active(&monitor, &m);
        let t0 = Instant::now();
        assert!(is_reset_notice(&c.exec("SELECT 5")));
        assert_eq!(c.first("SELECT 5"), "5");
        assert!(t0.elapsed() < Duration::from_secs(5), "{:?}", t0.elapsed());
        assert_ne!(c.link(), old_link, "connection phải được thay");
        let r = c.exec("SELECT COUNT(*) FROM #gone");
        assert!(message_of(st(&r, 0)).starts_with("Msg 208"), "{r}");
        // Server dừng câu vô tận sau khi TCP đóng.
        wait_until_gone(&monitor, &m);
        wait_for(Duration::from_secs(10), "session cũ đóng", || {
            !link_exists(&monitor, &old_link)
        });
    }

    /// B1 (a), theo B5: phiên đã có trạng thái (`USE`) mà bị bỏ cursor thì câu kế báo notice
    /// (lỗi `sqlError`) đúng một lần, câu thứ ba chạy bình thường.
    fn abandoning_a_cursor_reports_the_reset_once_then_runs_normally(s: &Server) {
        let monitor = s.conn();
        let c = s.conn();
        ok(&c.exec("USE tempdb"));
        let m = marker("b1_once");
        ok(&c.exec_page(&endless_rows(&m), 10, MAX_BYTES));
        wait_until_active(&monitor, &m);
        let r = c.exec("SELECT 2");
        assert!(is_reset_notice(&r), "{r}");
        assert_eq!(code_of(st(&r, 0)), "sqlError", "{r}");
        assert!(message_of(st(&r, 0)).contains("run again"), "{r}");
        assert_eq!(c.first("SELECT 3"), "3");
        assert_eq!(c.first("SELECT 4"), "4");
    }

    /// B5: phiên sạch (chỉ `SELECT`) bị bỏ cursor thì connection vẫn được thay nhưng KHÔNG có
    /// notice: câu kế chạy bình thường ngay lần đầu (trước B5 luôn có notice).
    fn abandoning_a_cursor_in_a_clean_session_runs_the_next_command_without_notice(s: &Server) {
        let monitor = s.conn();
        let c = s.conn();
        assert_eq!(c.first("SELECT 1"), "1");
        let old_link = c.link();
        let m = marker("b5_clean");
        ok(&c.exec_page(&endless_rows(&m), 10, MAX_BYTES));
        wait_until_active(&monitor, &m);
        let r = c.exec("SELECT 2");
        assert!(!is_reset_notice(&r), "{r}");
        assert_eq!(first_cell(&r), "2");
        assert_eq!(c.first("SELECT 3"), "3");
        assert_ne!(c.link(), old_link, "connection vẫn phải được thay");
        wait_until_gone(&monitor, &m);
    }

    /// B5: mỗi kiểu thay đổi trạng thái phiên đều làm notice xuất hiện (đúng một lần), và sau
    /// notice phiên mới là phiên sạch nên lần bỏ cursor kế tiếp không còn notice.
    fn each_session_state_change_makes_the_notice_appear_and_the_new_session_is_clean(s: &Server) {
        let monitor = s.conn();
        let dirties = [
            "USE tempdb",
            "SET NOCOUNT ON",
            "CREATE TABLE #b5_t(a int)",
            "EXEC sp_executesql N'SELECT 1'",
            "BEGIN TRAN
GO
COMMIT",
        ];
        for dirty in dirties {
            let c = s.conn();
            ok(&c.exec(dirty));
            let m = marker("b5_dirty");
            ok(&c.exec_page(&endless_rows(&m), 10, MAX_BYTES));
            wait_until_active(&monitor, &m);
            assert!(is_reset_notice(&c.exec("SELECT 2")), "{dirty}");
            assert_eq!(c.first("SELECT 3"), "3", "{dirty}");
            // Phiên mới sạch: bỏ cursor lần nữa thì không còn notice.
            let m2 = marker("b5_again");
            ok(&c.exec_page(&endless_rows(&m2), 10, MAX_BYTES));
            wait_until_active(&monitor, &m2);
            assert!(!is_reset_notice(&c.exec("SELECT 4")), "{dirty}: lần hai");
            wait_until_gone(&monitor, &m);
            wait_until_gone(&monitor, &m2);
        }
    }

    /// B1 (b): notice chặn các câu sau trong cùng request (không câu nào chạy), kể cả câu ghi.
    /// (Theo B5, phiên phải có trạng thái thì mới có notice nên chạy `USE` trước.)
    fn the_reset_notice_stops_the_later_statements_of_the_same_request(s: &Server) {
        let monitor = s.conn();
        let c = s.conn();
        ok(&c.exec("USE tempdb"));
        let m = marker("b1_stop");
        ok(&c.exec_page(&endless_rows(&m), 10, MAX_BYTES));
        wait_until_active(&monitor, &m);
        let r = c.exec("SELECT 1
GO
CREATE TABLE #blocked(a int)
GO
SELECT 3");
        assert!(is_reset_notice(&r), "{r}");
        assert_eq!(statements(&r).len(), 1, "{r}");
        assert_eq!(c.first("SELECT OBJECT_ID('tempdb..#blocked')"), Value::Null);
        // Chạy lại thì cả ba câu chạy.
        let r = c.exec("SELECT 1
GO
CREATE TABLE #blocked(a int)
GO
SELECT 3");
        assert_eq!(statements(&r).len(), 3, "{r}");
        assert_eq!(st(&r, 2)["rows"][0][0], "3");
    }

    /// B1 (c), Q56: phiên sạch (không có gì để mất) bị huỷ thì KHÔNG có notice: lệnh kế chạy ngay
    /// trên connection mới.
    fn a_user_cancel_of_a_clean_session_reconnects_silently(s: &Server) {
        let monitor = s.conn();
        let c = s.conn();
        let m = marker("b1_cancel");
        let id = next_id();
        let t = c.exec_in_thread(id, &format!("WAITFOR DELAY '00:00:30'; SELECT '{m}' AS m"));
        wait_until_active(&monitor, &m);
        cancel(id);
        assert_cancelled_statement(&t.join().unwrap());
        let r = c.exec("SELECT 1
GO
SELECT 2");
        assert!(!is_reset_notice(&r), "{r}");
        assert_eq!(statements(&r).len(), 2, "{r}");
        assert_eq!(st(&r, 1)["rows"][0][0], "2");
    }

    /// B1 (d): `USE tempdb` rồi `SELECT` lớn (pageSize 500), bỏ cursor: câu kế (`SELECT DB_NAME()`
    /// hoặc `DELETE`) KHÔNG chạy trên database mặc định mà báo reset; chạy lại thì DB_NAME là database
    /// của profile (`master`) và `DELETE` mới có hiệu lực.
    fn after_use_tempdb_and_an_abandoned_cursor_nothing_runs_on_the_default_database(s: &Server) {
        let monitor = s.conn();
        let probe = s.conn();
        let c = s.conn();
        let table = format!("##b1_probe_{}", next_id());
        ok(&probe.exec(&format!("CREATE TABLE {table}(a int); INSERT {table} VALUES (1)")));
        let count = || probe.first(&format!("SELECT COUNT(*) FROM {table}"));
        let delete = format!("DELETE FROM {table}");
        for next in ["SELECT DB_NAME()", delete.as_str()] {
            let m = marker("b1_use");
            let sql = format!("USE tempdb
GO
{}", endless_rows(&m));
            let r = c.exec_page(&sql, 500, MAX_BYTES);
            assert_eq!(st(&r, 1)["done"], false, "{r}");
            wait_until_active(&monitor, &m);

            assert!(is_reset_notice(&c.exec(next)), "{next}");
            assert_eq!(count(), "1", "{next} không được chạy");
            let r = c.exec(next);
            assert!(!is_reset_notice(&r), "{next}: {r}");
            assert_eq!(c.first("SELECT DB_NAME()"), "master", "{next}");
        }
        assert_eq!(count(), "0");
    }

    /// B3: batch `SELECT` lớn kèm `; UPDATE` phía sau không được coi là cancel-an-toàn: bỏ cursor
    /// thì phải đọc bỏ để `UPDATE` chạy nốt (không huỷ giữa chừng làm mất ghi), và không đổi
    /// connection nên không có notice.
    fn abandoning_a_select_followed_by_an_update_still_runs_the_update(s: &Server) {
        let probe = s.conn();
        let c = s.conn();
        let table = format!("##b3_probe_{}", next_id());
        ok(&probe.exec(&format!("CREATE TABLE {table}(a int); INSERT {table} VALUES (1)")));
        let spid = c.spid();
        let r = c.exec_page(
            &format!("{}; UPDATE {table} SET a = 2", series_ms(100_000)),
            10,
            MAX_BYTES,
        );
        assert_eq!(st(&r, 0)["done"], false, "{r}");
        let r = c.exec("SELECT 1");
        assert!(!is_reset_notice(&r), "{r}");
        assert_eq!(first_cell(&r), "1");
        assert_eq!(probe.first(&format!("SELECT a FROM {table}")), "2");
        assert_eq!(c.spid(), spid, "đọc bỏ, không thay connection");
    }

    /// Cursor nhỏ đã nằm hết trong buffer: đọc bỏ nhanh nên KHÔNG đổi connection (bảng tạm còn).
    fn abandoning_a_small_cursor_keeps_the_session(s: &Server) {
        let c = s.conn();
        ok(&c.exec("CREATE TABLE #stay(a int)"));
        let spid = c.spid();
        let r = c.exec_page(&series_ms(30), 10, MAX_BYTES);
        assert_eq!(st(&r, 0)["done"], false);
        assert_eq!(c.first("SELECT COUNT(*) FROM #stay"), "0");
        assert_eq!(c.spid(), spid);
    }

    /// Trong transaction tự mở thì bỏ cursor chỉ đọc bỏ chứ không đổi connection, để không mất
    /// transaction (và bảng tạm).
    fn abandoning_a_cursor_inside_a_transaction_keeps_the_transaction(s: &Server) {
        let c = s.conn();
        ok(&c.exec("CREATE TABLE #intx(a int)"));
        ok(&c.exec("BEGIN TRAN"));
        ok(&c.exec("INSERT #intx VALUES (1)"));
        let spid = c.spid();
        let r = c.exec_page(&series_ms(200_000), 10, MAX_BYTES);
        assert_eq!(st(&r, 0)["done"], false);
        assert_eq!(c.first("SELECT COUNT(*) FROM #intx"), "1");
        assert_eq!(c.spid(), spid);
        assert_eq!(c.first("SELECT @@TRANCOUNT"), "1");
        ok(&c.exec("ROLLBACK"));
        assert_eq!(c.first("SELECT COUNT(*) FROM #intx"), "0");
    }

    /// B9: `BEGIN TRAN` lồng trong `BEGIN TRY` vẫn là transaction tự mở: bỏ cursor lớn chỉ đọc bỏ
    /// (không đổi connection, không notice) nên `@@TRANCOUNT` vẫn là 1 trên cùng connection.
    fn begin_tran_inside_try_keeps_the_transaction_when_a_cursor_is_abandoned(s: &Server) {
        let probe = s.conn();
        let c = s.conn();
        let table = format!("##b9_probe_{}", next_id());
        ok(&probe.exec(&format!("CREATE TABLE {table}(a int); INSERT {table} VALUES (1)")));
        let spid = c.spid();
        let link = c.link();
        ok(&c.exec(&format!(
            "BEGIN TRY BEGIN TRAN; UPDATE {table} SET a=2; END TRY BEGIN CATCH ROLLBACK END CATCH"
        )));
        let r = c.exec_page(&series_ms(200_000), 10, MAX_BYTES);
        assert_eq!(st(&r, 0)["done"], false, "{r}");
        // Bỏ cursor bằng câu kế: phải đọc bỏ chứ không thay connection.
        let r = c.exec("SELECT @@TRANCOUNT");
        assert!(!is_reset_notice(&r), "{r}");
        assert_eq!(first_cell(&r), "1");
        assert_eq!(c.spid(), spid);
        assert_eq!(c.link(), link, "không được thay connection");
        ok(&c.exec("ROLLBACK"));
        assert_eq!(probe.first(&format!("SELECT a FROM {table}")), "1");
    }

    /// B13: batch TRY/CATCH đã `COMMIT` thì `@@TRANCOUNT` = 0 nên `in_tx` không còn kẹt `true`:
    /// bỏ cursor vô tận phải thay connection (không đọc bỏ mãi), lệnh kế nhanh, và dữ liệu đã
    /// commit vẫn còn. Batch chứa `BEGIN TRAN`/`##` nên phiên bị coi là có trạng thái: lệnh kế
    /// báo notice reset một lần rồi chạy bình thường (như B5). Bảng `##` do `monitor` tạo (không
    /// phải `c`) nên còn sau khi `c` đổi connection; `##` đã bị xoá cùng session tạo ra nó.
    fn begin_tran_inside_try_then_commit_does_not_leave_the_session_in_a_transaction(s: &Server) {
        let monitor = s.conn();
        let c = s.conn();
        let table = format!("##b13_probe_{}", next_id());
        ok(&monitor.exec(&format!("CREATE TABLE {table}(a int); INSERT {table} VALUES (1)")));
        ok(&c.exec(&format!(
            "BEGIN TRY BEGIN TRAN; UPDATE {table} SET a=2; COMMIT; END TRY BEGIN CATCH ROLLBACK END CATCH"
        )));
        assert_eq!(c.first("SELECT @@TRANCOUNT"), "0");
        let old_link = c.link();
        let m = marker("b13_commit");
        ok(&c.exec_page(&endless_rows(&m), 10, MAX_BYTES));
        wait_until_active(&monitor, &m);
        let t0 = Instant::now();
        let mut r = c.exec("SELECT 1");
        if is_reset_notice(&r) {
            r = c.exec("SELECT 1");
        }
        assert_eq!(first_cell(&r), "1", "{r}");
        assert!(t0.elapsed() < Duration::from_secs(3), "{:?}", t0.elapsed());
        assert_ne!(c.link(), old_link, "không còn transaction nên phải thay connection");
        assert_eq!(monitor.first(&format!("SELECT a FROM {table}")), "2");
        wait_until_gone(&monitor, &m);
    }

    /// P2 + T2: đang trong transaction tự mở và còn cursor VÔ TẬN: `close` không được treo vì đọc
    /// bỏ (code cũ `abandon` khi close sẽ đọc bỏ tới DRAIN_TIMEOUT 30 s), và câu ở server dừng.
    fn close_inside_a_transaction_with_a_big_cursor_is_fast(s: &Server) {
        let monitor = s.conn();
        let c = s.conn();
        ok(&c.exec("BEGIN TRAN"));
        let m = marker("p2_close");
        let r = c.exec_page(&endless_rows(&m), 10, MAX_BYTES);
        assert_eq!(st(&r, 0)["done"], false);
        wait_until_active(&monitor, &m);
        let t0 = Instant::now();
        ok(&call("close", json!({"connId": c.id})));
        assert!(t0.elapsed() < Duration::from_secs(3), "{:?}", t0.elapsed());
        assert_eq!(err_code(&c.exec("SELECT 1")), "connNotFound");
        wait_until_gone(&monitor, &m);
    }

    /// B1: `close` khi đang có câu chạy dài: câu đó nhận `cancelled`, close xong < 2 giây, connection
    /// biến mất khỏi registry.
    fn close_cancels_a_running_waitfor_and_returns_fast(s: &Server) {
        let monitor = s.conn();
        let c = s.conn();
        let m = marker("b1_close");
        let t = c.exec_in_thread(next_id(), &format!("WAITFOR DELAY '00:00:30'; SELECT '{m}' AS m"));
        wait_until_active(&monitor, &m);
        let t0 = Instant::now();
        ok(&call("close", json!({"connId": c.id})));
        // R16: ngắt kết nối lúc câu đang chạy chờ câu đó tối đa 5 s.
        assert!(t0.elapsed() < Duration::from_secs(7), "{:?}", t0.elapsed());
        assert_cancelled_statement(&t.join().unwrap());
        assert_eq!(err_code(&c.exec("SELECT 1")), "connNotFound");
        wait_until_gone(&monitor, &m);
    }

    // ---- huỷ ----

    /// R16: huỷ `WAITFOR DELAY '00:00:30'` -> chờ 5 s, câu `cancelled` trong <= 7 giây; connection dùng
    /// được sau đó nhưng là connection MỚI cùng cấu hình (Q23 = A): bảng `#temp`, `USE`, `SET` mất.
    fn cancel_waitfor_returns_cancelled_fast_and_reconnects_with_a_fresh_session(s: &Server) {
        let monitor = s.conn();
        let c = s.conn();
        ok(&c.exec("CREATE TABLE #temp_lost(a int)"));
        ok(&c.exec("USE tempdb"));
        let old_link = c.link();
        assert_eq!(c.first("SELECT DB_NAME()"), "tempdb");

        let m = marker("cancel_wait");
        let id = next_id();
        let t = c.exec_in_thread(id, &format!("WAITFOR DELAY '00:00:30'; SELECT '{m}' AS m"));
        wait_until_active(&monitor, &m);
        let t0 = Instant::now();
        cancel(id);
        let r = t.join().unwrap();
        assert_cancelled_statement(&r);
        assert_waited_the_deadline(t0.elapsed());

        // Q56: lệnh đầu không chạy mà báo mất phiên; lệnh hai nối lại: session mới.
        assert!(is_reset_notice(&c.exec("SELECT 1")));
        assert_eq!(c.first("SELECT 1"), "1");
        assert_ne!(c.link(), old_link);
        assert_eq!(c.first("SELECT DB_NAME()"), "master");
        let r = c.exec("SELECT COUNT(*) FROM #temp_lost");
        assert!(message_of(st(&r, 0)).starts_with("Msg 208"), "{r}");
        // Connection mới giữ packet size đã xin, và server đã dừng câu cũ.
        assert!(packet_size(&c) >= 32_000, "{}", packet_size(&c));
        wait_until_gone(&monitor, &m);
        wait_for(Duration::from_secs(10), "session cũ đóng", || {
            !link_exists(&monitor, &old_link)
        });
    }

    /// Huỷ lúc đang `fetch` một cursor vô tận (trang khổng lồ nên fetch chạy tới khi bị huỷ):
    /// `cancelled`, cursor mất, connection mới dùng được.
    fn cancel_during_fetch_returns_cancelled_and_the_connection_recovers(s: &Server) {
        let c = s.conn();
        let r = c.exec_page(&endless_rows("cancel_fetch"), 10, MAX_BYTES);
        let cursor = st(&r, 0)["cursorId"].as_u64().unwrap();
        let id = next_id();
        let conn = c.id;
        let t = std::thread::spawn(move || {
            call_with_id(
                id,
                "fetch",
                json!({
                    "connId": conn, "cursorId": cursor,
                    "pageSize": 1_000_000_000u64, "maxPageBytes": 1u64 << 32
                }),
            )
        });
        // `cancel` bị bỏ qua nếu tới trước lúc request được đăng ký: lặp tới khi fetch kết thúc.
        let t0 = Instant::now();
        while !t.is_finished() {
            cancel(id);
            assert!(t0.elapsed() < Duration::from_secs(10), "fetch không chịu dừng");
            std::thread::yield_now();
        }
        let r = t.join().unwrap();
        // R16: `fetch` của SQL người dùng chạy chờ 5 s; trang chưa đầy nên vẫn là `cancelled`.
        assert_eq!(err_code(&r), "cancelled", "{r}");
        assert_waited_the_deadline(t0.elapsed());
        assert_eq!(err_code(&c.fetch(cursor)), "cursorNotFound");
        assert_eq!(c.first("SELECT 7"), "7");
    }

    /// R16: SQL Server không có lệnh huỷ riêng, câu ghi xong trong hạn phải được báo là đã xong.
    fn a_write_that_finishes_within_the_deadline_after_cancel_succeeds(s: &Server) {
        let monitor = s.conn();
        let c = s.conn();
        ok(&c.exec("CREATE TABLE #done(a int)"));
        let m = marker("cdone");
        let id = next_id();
        let t = c.exec_in_thread(id, &format!("WAITFOR DELAY '00:00:02'; INSERT #done VALUES (1) /* {m} */"));
        wait_until_active(&monitor, &m);
        cancel(id);
        let r = t.join().unwrap();
        let x = st(&r, 0);
        assert!(x["error"].is_null(), "{r}");
        assert_eq!(x["kind"], "affected", "{r}");
        // Không hỏi được số dòng vì đã huỷ thì bỏ trống, không bịa.
        assert!(x["rowsAffected"].is_null() || x["rowsAffected"] == 1, "{r}");
        assert_eq!(r["result"]["wrote"], true, "{r}");
        assert_eq!(c.first("SELECT CAST(COUNT(*) AS int) FROM #done"), "1");
    }

    fn cancel_in_a_script_keeps_finished_statements_and_marks_the_rest_not_run(s: &Server) {
        let monitor = s.conn();
        let c = s.conn();
        let table = format!("dbo.{}", marker("s3b_cancel_log"));
        ok(&monitor.exec(&format!("CREATE TABLE {table}(a int)")));
        let m = marker("cscript");
        let sql = format!(
            "INSERT {table} VALUES (1)\nGO\nWAITFOR DELAY '00:00:20' /* {m} */\nGO\nINSERT {table} VALUES (3)"
        );
        let id = next_id();
        let t = c.exec_in_thread(id, &sql);
        wait_until_active(&monitor, &m);
        let t0 = Instant::now();
        cancel(id);
        let r = t.join().unwrap();
        let elapsed = t0.elapsed();
        let rows = monitor.first(&format!("SELECT CAST(SUM(a) AS int) FROM {table}"));
        ok(&monitor.exec(&format!("DROP TABLE {table}")));
        assert_eq!(statements(&r).len(), 3, "{r}");
        assert!(st(&r, 0)["error"].is_null(), "{r}");
        assert_eq!(st(&r, 0)["rowsAffected"], 1, "{r}");
        assert_eq!(code_of(st(&r, 1)), "cancelled", "{r}");
        assert_eq!(code_of(st(&r, 2)), "notRun", "{r}");
        assert_eq!(st(&r, 2)["kind"], "affected", "{r}");
        assert_eq!(st(&r, 2)["elapsedMs"], 0, "{r}");
        assert_eq!(r["result"]["wrote"], true, "{r}");
        assert_eq!(rows, "1");
        assert_waited_the_deadline(elapsed);
    }

    // RG-N6-01: `tableRows` (lệnh của app) đang chờ khoá thì huỷ ngay, câu mới chạy được.
    fn rg_n6_01_cancel_table_rows_then_the_next_statement_runs(s: &Server) {
        let monitor = s.conn();
        let holder = s.conn();
        let table = marker("t_rows");
        ok(&holder.exec(&format!("CREATE TABLE dbo.{table}(a int primary key)")));
        ok(&holder.exec(&format!("INSERT dbo.{table} VALUES (1), (2)")));
        ok(&holder.exec(&format!("BEGIN TRANSACTION; SELECT * FROM dbo.{table} WITH (TABLOCKX, HOLDLOCK)")));
        let c = s.conn();
        let id = next_id();
        let params = json!({
            "connId": c.id, "schema": "dbo", "table": table,
            "pageSize": 100, "maxPageBytes": MAX_BYTES
        });
        let request = params.clone();
        let t = std::thread::spawn(move || call_with_id(id, "tableRows", request));
        wait_until_active(&monitor, &table);
        let t0 = Instant::now();
        cancel(id);
        let r = t.join().unwrap();
        assert_eq!(err_code(&r), "cancelled", "{r}");
        assert!(t0.elapsed() < Duration::from_secs(2), "{:?}", t0.elapsed());
        ok(&holder.exec("ROLLBACK TRANSACTION"));
        assert_eq!(c.first("SELECT 1"), "1");
        let r = call("tableRows", params);
        assert_eq!(ok(&r)["rows"].as_array().map(Vec::len), Some(2), "{r}");
        ok(&holder.exec(&format!("DROP TABLE dbo.{table}")));
    }

    // ---- Q56: huỷ làm mất phiên thì báo một lần ----

    /// Huỷ làm mất transaction: `INSERT` kế tiếp không được chạy ngoài transaction trong im lặng.
    fn a_cancel_that_loses_a_transaction_reports_the_reset_once(s: &Server) {
        let monitor = s.conn();
        let c = s.conn();
        let table = format!("dbo.{}", marker("t_q56"));
        ok(&monitor.exec(&format!("CREATE TABLE {table}(a int)")));
        ok(&c.exec("BEGIN TRAN"));
        ok(&c.exec(&format!("INSERT {table} VALUES (1)")));
        cancel_a_waitfor(&monitor, &c);

        let insert = format!("INSERT {table} VALUES (2)");
        let r = c.exec(&insert);
        assert_eq!(
            message_of(st(&r, 0)),
            "connection was reset (session state lost: transaction, database, #temp, SET); run again",
            "{r}"
        );
        let count = format!("SELECT CAST(COUNT(*) AS int) FROM {table}");
        assert_eq!(monitor.first(&count), "0");
        ok(&c.exec(&insert));
        assert_eq!(monitor.first(&count), "1");
        ok(&monitor.exec(&format!("DROP TABLE {table}")));
    }

    /// `fetch` bị huỷ có trang nhưng phần còn lại không đọc bỏ được: connection bị bỏ thì database
    /// đã `USE` mất, phải báo.
    fn a_cancelled_fetch_that_drops_the_connection_reports_the_reset(s: &Server) {
        let proxy = valve_proxy(s.port);
        let c = s.conn_with("disable", json!({"port": proxy.port}));
        ok(&c.exec("USE tempdb"));
        let sql = "SELECT TOP 20000 ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) AS n, \
                   REPLICATE(N'x', 1000) AS pad FROM sys.all_objects a CROSS JOIN sys.all_objects b";
        // 12 MB: đủ cho trang 3000 dòng (6 MB), không đủ cho cả 40 MB.
        let (r, _, _) = cancel_a_stalled_fetch(&proxy, &c, sql, 12_000_000);
        proxy.open();
        assert_eq!(page_len(&r), 3000);
        let r = c.exec("SELECT DB_NAME()");
        assert!(is_reset_notice(&r), "{r}");
        assert_eq!(c.first("SELECT DB_NAME()"), "master");
    }

    /// Huỷ mà câu xong trong hạn: connection còn nguyên nên không báo gì.
    fn a_cancel_that_keeps_the_connection_produces_no_notice(s: &Server) {
        let monitor = s.conn();
        let c = s.conn();
        ok(&c.exec("USE tempdb"));
        let link = c.link();
        let m = marker("q56_keep");
        let id = next_id();
        let t = c.exec_in_thread(id, &format!("WAITFOR DELAY '00:00:02' /* {m} */"));
        wait_until_active(&monitor, &m);
        cancel(id);
        ok(&t.join().unwrap());
        let r = c.exec("SELECT DB_NAME()");
        assert!(!is_reset_notice(&r), "{r}");
        assert_eq!(first_cell(&r), "tempdb");
        assert_eq!(c.link(), link);
    }

    /// `UPDATE ... SET` không phải lệnh đổi trạng thái phiên: huỷ sau đó không báo gì.
    fn a_cancel_after_an_update_set_produces_no_notice(s: &Server) {
        let monitor = s.conn();
        let c = s.conn();
        let table = format!("dbo.{}", marker("t_upd"));
        ok(&monitor.exec(&format!("CREATE TABLE {table}(a int); INSERT {table} VALUES (1)")));
        ok(&c.exec(&format!("UPDATE {table} SET a = 2")));
        let link = c.link();
        cancel_a_waitfor(&monitor, &c);
        let r = c.exec("SELECT 1");
        assert!(!is_reset_notice(&r), "{r}");
        assert_eq!(first_cell(&r), "1");
        assert_ne!(c.link(), link, "connection phải đã bị thay");
        assert_eq!(monitor.first(&format!("SELECT a FROM {table}")), "2");
        ok(&monitor.exec(&format!("DROP TABLE {table}")));
    }

    // RG-N6-02: `tableRows` (lệnh của app) bị huỷ làm bỏ connection: câu kế chạy được, không notice.
    fn rg_n6_02_cancel_table_rows_in_a_used_database_reconnects_silently(s: &Server) {
        let c = s.conn();
        ok(&c.exec("USE tempdb"));
        let link = c.link();
        cancel_blocked_table_rows_in_tempdb(s, &c);
        let r = c.exec("SELECT 1");
        assert!(!is_reset_notice(&r), "{r}");
        assert_eq!(first_cell(&r), "1");
        assert_ne!(c.link(), link, "connection phải đã bị thay");
    }

    /// Lần huỷ trước của người dùng giữ được connection thì không để lại dấu cho lần app huỷ sau.
    fn an_app_cancel_after_a_user_cancel_that_kept_the_connection_stays_silent(s: &Server) {
        let monitor = s.conn();
        let c = s.conn();
        ok(&c.exec("USE tempdb"));
        let m = marker("q56_mark");
        let id = next_id();
        let t = c.exec_in_thread(id, &format!("WAITFOR DELAY '00:00:02' /* {m} */"));
        wait_until_active(&monitor, &m);
        cancel(id);
        ok(&t.join().unwrap());
        cancel_blocked_table_rows_in_tempdb(s, &c);
        let r = c.exec("SELECT 1");
        assert!(!is_reset_notice(&r), "{r}");
        assert_eq!(first_cell(&r), "1");
    }

    /// R16 bước 6: `@@ROWCOUNT` chỉ là của câu cuối trong batch nên batch không cuối vẫn tính là ghi.
    fn a_write_in_a_batch_whose_last_statement_changes_no_row_still_counts(s: &Server) {
        let monitor = s.conn();
        let c = s.conn();
        let (a, b) = (format!("dbo.{}", marker("t_wa")), format!("dbo.{}", marker("t_wb")));
        ok(&monitor.exec(&format!(
            "CREATE TABLE {a}(v int); CREATE TABLE {b}(v int); INSERT {a} VALUES (0)"
        )));
        let r = c.exec(&format!(
            "UPDATE {a} SET v = 1; UPDATE {b} SET v = 1 WHERE 1 = 0\nGO\nSELECT 1"
        ));
        assert!(st(&r, 0)["error"].is_null(), "{r}");
        assert_eq!(r["result"]["wrote"], true, "{r}");
        assert_eq!(monitor.first(&format!("SELECT v FROM {a}")), "1");
        ok(&monitor.exec(&format!("DROP TABLE {a}; DROP TABLE {b}")));
    }

    /// Server không trả lời sau huỷ: chờ 5 giây rồi báo câu `cancelled`, lệnh sau nối lại.
    fn a_server_that_never_answers_after_cancel_is_abandoned_in_five_seconds(s: &Server) {
        let m = marker("chang");
        let needle = m.encode_utf16().flat_map(u16::to_le_bytes).collect();
        let proxy = hold_reply_proxy(s.port, needle);
        let c = s.conn_with("disable", json!({"port": proxy.port}));
        let id = next_id();
        let t = c.exec_in_thread(id, &format!("SELECT '{m}'"));
        proxy.held.recv_timeout(Duration::from_secs(10)).expect("câu chưa tới proxy");
        let t0 = Instant::now();
        cancel(id);
        let r = t.join().unwrap();
        let elapsed = t0.elapsed();
        drop(proxy.release);
        assert_cancelled_statement(&r);
        assert_waited_the_deadline(elapsed);
        assert_eq!(c.first("SELECT 2"), "2");
    }

    /// R16: set đã xong trong CÙNG batch được giữ khi set sau bị huỷ.
    fn a_finished_result_set_in_the_same_batch_survives_cancel(s: &Server) {
        let monitor = s.conn();
        let c = s.conn();
        let m = marker("csame");
        let id = next_id();
        let t = c.exec_in_thread(
            id,
            &format!(
                "SELECT 1 AS a; SELECT 2 AS b; RAISERROR('', 0, 1) WITH NOWAIT; \
                 WAITFOR DELAY '00:00:20' /* {m} */"
            ),
        );
        wait_until_active(&monitor, &m);
        cancel(id);
        let r = t.join().unwrap();
        let codes: Vec<&str> = statements(&r).iter().map(code_of).collect();
        assert_eq!(codes, ["", "cancelled"], "{r}");
        assert_eq!(st(&r, 0)["rows"], json!([["1"]]), "{r}");
        assert_eq!(c.first("SELECT 3"), "3");
    }

    /// R16: `fetch` bị huỷ mà trang về trong hạn: câu chỉ đọc giao trang đó rồi bỏ cursor.
    fn a_fetch_whose_page_arrives_after_cancel_returns_it_and_drops_the_cursor(s: &Server) {
        let proxy = valve_proxy(s.port);
        let c = s.conn_with("disable", json!({"port": proxy.port}));
        let sql = "SELECT TOP 20000 ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) AS n, \
                   REPLICATE(N'x', 1000) AS pad FROM sys.all_objects a CROSS JOIN sys.all_objects b";
        let (r, elapsed, cursor) = cancel_a_stalled_fetch(&proxy, &c, sql, i64::MAX);
        assert_eq!(page_len(&r), 3000);
        assert!(elapsed < Duration::from_secs(4), "{elapsed:?}");
        let again = c.fetch_page(cursor, 10, MAX_BYTES);
        assert!(again["error"]["code"].is_string(), "cursor phải bị bỏ: {again}");
        assert_eq!(c.first("SELECT 2"), "2");
    }

    /// R16: `fetch` mà server im sau lúc huỷ: 5 giây rồi `cancelled`, lệnh sau nối lại.
    fn a_fetch_never_answered_after_cancel_is_abandoned_in_five_seconds(s: &Server) {
        let proxy = valve_proxy(s.port);
        let c = s.conn_with("disable", json!({"port": proxy.port}));
        let sql = "SELECT TOP 20000 ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) AS n, \
                   REPLICATE(N'x', 1000) AS pad FROM sys.all_objects a CROSS JOIN sys.all_objects b";
        let (r, elapsed, _) = cancel_a_stalled_fetch(&proxy, &c, sql, 0);
        proxy.open();
        assert_eq!(err_code(&r), "cancelled", "{r}");
        assert_waited_the_deadline(elapsed);
        assert_eq!(c.first("SELECT 2"), "2");
    }

    /// R16: cursor của câu ghi: huỷ `fetch` thì đọc bỏ tới hết để câu ghi được giữ.
    fn cancelling_a_fetch_of_a_write_drains_the_cursor_so_the_write_is_kept(s: &Server) {
        let monitor = s.conn();
        // Phần còn lại phải đọc bỏ kịp hạn cả ở build debug khi máy đang tải: chỉ 3000 dòng.
        let table = wide_table(&monitor, 6000);
        let proxy = valve_proxy(s.port);
        let c = s.conn_with("disable", json!({"port": proxy.port}));
        let sql = format!("UPDATE {table} SET v = 1 OUTPUT inserted.n, inserted.pad");
        let (r, elapsed, cursor) = cancel_a_stalled_fetch(&proxy, &c, &sql, i64::MAX);
        assert_eq!(page_len(&r), 3000);
        assert!(elapsed < Duration::from_secs(5), "{elapsed:?}");
        let again = c.fetch_page(cursor, 10, MAX_BYTES);
        assert!(again["error"]["code"].is_string(), "cursor phải bị bỏ: {again}");
        assert_eq!(
            monitor.first(&format!("SELECT COUNT(*) FROM {table} WHERE v = 1")),
            "6000"
        );
        ok(&monitor.exec(&format!("DROP TABLE {table}")));
    }

    /// R16: câu ghi mà đọc bỏ không kịp hạn thì không được báo thành công.
    fn cancelling_a_fetch_of_a_write_that_cannot_be_drained_in_time_is_cancelled(s: &Server) {
        let monitor = s.conn();
        let table = wide_table(&monitor, 20_000);
        let proxy = valve_proxy(s.port);
        let c = s.conn_with("disable", json!({"port": proxy.port}));
        let sql = format!("UPDATE {table} SET v = 1 OUTPUT inserted.n, inserted.pad");
        // 12 MB: đủ cho trang 3000 dòng (6 MB), không đủ cho cả 40 MB.
        let (r, elapsed, _) = cancel_a_stalled_fetch(&proxy, &c, &sql, 12_000_000);
        proxy.open();
        assert_eq!(err_code(&r), "cancelled", "{r}");
        assert_waited_the_deadline(elapsed);
        assert_eq!(c.first("SELECT 2"), "2");
        ok(&monitor.exec(&format!("DROP TABLE {table}")));
    }

    /// R16: câu chỉ đọc trong transaction đọc bỏ không kịp hạn: trang đã đọc vẫn được giao.
    /// Q56: huỷ làm mất transaction nên lệnh kế báo reset một lần.
    fn cancelling_a_fetch_of_a_read_in_a_transaction_past_the_deadline_keeps_the_page(s: &Server) {
        let monitor = s.conn();
        let table = wide_table(&monitor, 20_000);
        let proxy = valve_proxy(s.port);
        let c = s.conn_with("disable", json!({"port": proxy.port}));
        ok(&c.exec("BEGIN TRANSACTION"));
        let sql = format!("SELECT n, pad FROM {table}");
        let (r, elapsed, _) = cancel_a_stalled_fetch(&proxy, &c, &sql, 12_000_000);
        proxy.open();
        assert_eq!(page_len(&r), 3000);
        assert_waited_the_deadline(elapsed);
        assert!(is_reset_notice(&c.exec("SELECT 1")));
        assert_eq!(c.first("SELECT 2"), "2");
        ok(&monitor.exec(&format!("DROP TABLE {table}")));
    }

    /// R16: tạo khoá ngoại do người dùng bấm: trả lời tới sau lúc huỷ nhưng trong hạn thì là đã tạo.
    fn a_foreign_key_whose_reply_arrives_after_cancel_is_created(s: &Server) {
        let fk = FkTables::new(s);
        let proxy = hold_reply_proxy(s.port, fk.needle());
        let c = s.conn_with("disable", json!({"port": proxy.port}));
        let id = next_id();
        let params = fk.params(c.id);
        let t = std::thread::spawn(move || call_with_id(id, "createForeignKey", params));
        proxy.held.recv_timeout(Duration::from_secs(10)).expect("câu chưa tới proxy");
        cancel(id);
        std::thread::sleep(Duration::from_secs(1));
        proxy.release.send(()).unwrap();
        let r = t.join().unwrap();
        assert!(ok(&r)["sql"].as_str().unwrap().contains(&fk.name), "{r}");
        assert_eq!(fk.count(), "1");
        fk.drop_tables();
    }

    /// R16: server không trả lời: chờ 5 giây rồi `cancelled`, lệnh sau nối lại.
    fn a_foreign_key_never_answered_after_cancel_is_abandoned_in_five_seconds(s: &Server) {
        let fk = FkTables::new(s);
        let proxy = hold_reply_proxy(s.port, fk.needle());
        let c = s.conn_with("disable", json!({"port": proxy.port}));
        let id = next_id();
        let params = fk.params(c.id);
        let t = std::thread::spawn(move || call_with_id(id, "createForeignKey", params));
        proxy.held.recv_timeout(Duration::from_secs(10)).expect("câu chưa tới proxy");
        let t0 = Instant::now();
        cancel(id);
        let r = t.join().unwrap();
        let elapsed = t0.elapsed();
        drop(proxy.release);
        assert_eq!(err_code(&r), "cancelled", "{r}");
        assert_waited_the_deadline(elapsed);
        assert_eq!(c.first("SELECT 2"), "2");
        fk.drop_tables();
    }

    fn cancelling_an_unknown_or_finished_request_changes_nothing(s: &Server) {
        let c = s.conn();
        cancel(987_654_321);
        let id = next_id();
        let r = call_with_id(id, "execute", json!({"connId": c.id, "sql": "SELECT 1", "pageSize": 10, "maxPageBytes": MAX_BYTES}));
        assert_eq!(first_cell(&r), "1");
        let spid = c.spid();
        let link = c.link();
        cancel(id);
        assert_eq!(c.first("SELECT 2"), "2");
        assert_eq!(c.spid(), spid);
        assert_eq!(c.link(), link, "huỷ request đã xong không được đổi connection");
    }

    /// Huỷ một connection không ảnh hưởng connection khác (kể cả cursor đang mở của nó).
    fn cancelling_one_connection_leaves_the_others_untouched(s: &Server) {
        let monitor = s.conn();
        let a = s.conn();
        let b = s.conn();
        let r = b.exec_page(&series_ms(100), 10, MAX_BYTES);
        let cursor = st(&r, 0)["cursorId"].as_u64().unwrap();
        let m = marker("iso_cancel");
        let id = next_id();
        let t = a.exec_in_thread(id, &format!("WAITFOR DELAY '00:00:30'; SELECT '{m}'"));
        wait_until_active(&monitor, &m);
        cancel(id);
        assert_cancelled_statement(&t.join().unwrap());
        let f = b.fetch_page(cursor, 100, MAX_BYTES);
        assert_eq!(ok(&f)["rows"].as_array().unwrap().len(), 90);
        assert_eq!(ok(&f)["done"], true);
    }

    // ---- mất kết nối ----

    /// Server đóng session giữa chừng (`KILL`): lệnh kế lỗi, lệnh sau đó nối lại tự động.
    fn a_killed_session_fails_once_then_reconnects(s: &Server) {
        let monitor = s.conn();
        let c = s.conn();
        let old = c.spid();
        let old_link = c.link();
        ok(&monitor.exec(&format!("KILL {old}")));
        wait_for(Duration::from_secs(10), "session bị kill", || {
            !link_exists(&monitor, &old_link)
        });
        let r = c.exec("SELECT 1");
        let failed = r["ok"] == false || !st(&r, 0)["error"].is_null();
        assert!(failed, "lệnh trên session đã chết không được thành công: {r}");
        assert!(!s.password_leaks_in(&r));
        // Lệnh sau đó tự nối lại connection mới.
        assert_eq!(c.first("SELECT 2"), "2");
        assert_ne!(c.link(), old_link);
    }

    // ---- phương thức chỉ SQLite có ----

    // R1 (sprint-21): schemaTree/tableInfo/tableRows nay được hỗ trợ; nội dung kiểm ở `mssql_schema.rs`.
    // Ở đây chỉ giữ hợp đồng: thiếu `schema` vẫn là `invalidRequest`, và connection dùng tiếp được.
    fn schema_methods_are_supported_and_malformed_params_are_invalid_request_for_sqlserver(s: &Server) {
        let c = s.conn();
        ok(&call("schemaTree", json!({"connId": c.id})));
        for (method, params) in [
            ("tableInfo", json!({"connId": c.id, "table": "t"})),
            ("tableRows", json!({"connId": c.id, "table": "t"})),
        ] {
            let r = call(method, params);
            assert_eq!(err_code(&r), "invalidRequest", "{method}: {r}");
        }
        assert_eq!(c.first("SELECT 1"), "1");
    }

    // ---- nhiều kết nối ----

    fn connections_are_isolated_from_each_other(s: &Server) {
        let a = s.conn();
        let b = s.conn();
        ok(&a.exec("CREATE TABLE #iso(a int)"));
        ok(&a.exec("INSERT #iso VALUES (1)"));
        let r = b.exec("SELECT * FROM #iso");
        assert_eq!(code_of(st(&r, 0)), "sqlError");
        assert_ne!(a.spid(), b.spid());
        ok(&a.exec("USE tempdb"));
        assert_eq!(b.first("SELECT DB_NAME()"), "master");
        assert_eq!(a.first("SELECT DB_NAME()"), "tempdb");
    }

    fn many_connections_can_run_concurrently(s: &Server) {
        let conns: Vec<Conn> = (0..6).map(|_| s.conn()).collect();
        let handles: Vec<_> = conns
            .iter()
            .enumerate()
            .map(|(i, c)| {
                let (id, sql) = (c.id, format!("WAITFOR DELAY '00:00:00.100'; SELECT {i} AS i"));
                std::thread::spawn(move || first_cell(&exec(id, &sql)))
            })
            .collect();
        for (i, h) in handles.into_iter().enumerate() {
            assert_eq!(h.join().unwrap(), i.to_string());
        }
    }

    // ---- kiểu dữ liệu ----

    fn integer_types_keep_their_exact_extremes(s: &Server) {
        let c = s.conn();
        ok(&c.exec("CREATE TABLE #int(a tinyint, b smallint, c int, d bigint)"));
        ok(&c.exec(
            "INSERT #int VALUES (0, -32768, -2147483648, -9223372036854775808), \
             (255, 32767, 2147483647, 9223372036854775807), (NULL, NULL, NULL, NULL)",
        ));
        let r = c.exec("SELECT * FROM #int ORDER BY d");
        let x = st(&r, 0);
        assert_eq!(types(x), ["tinyint", "smallint", "int", "bigint"]);
        assert_eq!(
            x["rows"],
            json!([
                [null, null, null, null],
                ["0", "-32768", "-2147483648", "-9223372036854775808"],
                ["255", "32767", "2147483647", "9223372036854775807"],
            ])
        );
    }

    fn bit_is_zero_one_or_null(s: &Server) {
        let c = s.conn();
        let r = c.exec("SELECT CAST(1 AS bit) AS a, CAST(0 AS bit) AS b, CAST(NULL AS bit) AS c");
        let x = st(&r, 0);
        assert_eq!(types(x), ["bit", "bit", "bit"]);
        assert_eq!(x["rows"], json!([["1", "0", null]]));
    }

    fn real_and_float_use_the_shortest_round_trip_text(s: &Server) {
        let c = s.conn();
        ok(&c.exec("CREATE TABLE #fl(r real, f float)"));
        ok(&c.exec(
            "INSERT #fl VALUES (1.5, 2.25), (0.1, 1e100), (3.4E+38, -1.7976931348623157E+308), \
             (1.18E-38, 2.2250738585072014E-308), (0, 0), (NULL, NULL)",
        ));
        let r = c.exec("SELECT r, f FROM #fl ORDER BY f");
        let x = st(&r, 0);
        assert_eq!(types(x), ["real", "float"]);
        assert_eq!(
            x["rows"],
            json!([
                [null, null],
                ["3.4E+38", "-1.7976931348623157E+308"],
                ["0", "0"],
                ["1.18E-38", "2.2250738585072014E-308"],
                ["1.5", "2.25"],
                ["0.1", "1E+100"],
            ])
        );
        // Giới hạn đã biết: số thực in chữ số ngắn nhất mà đọc lại đúng, không làm tròn 15 chữ số
        // như SSMS (`0.1 + 0.2` ra `0.30000000000000004`, SSMS hiện `0.3`).
        assert_eq!(c.first("SELECT CAST(0.1 AS float) + 0.2"), "0.30000000000000004");
        // Ngưỡng ký hiệu khoa học: 1E-5 còn dạng thường, nhỏ hơn thì dạng E.
        assert_eq!(c.first("SELECT CAST(0.00001 AS float)"), "0.00001");
        assert_eq!(c.first("SELECT CAST(0.000001 AS float)"), "1E-6");
        // `-0.0` (bit dấu của 0) hiện `0`.
        assert_eq!(c.first("SELECT CAST(-0.0 AS float)"), "0");
    }

    fn money_and_smallmoney_keep_four_decimals_and_the_extremes(s: &Server) {
        let c = s.conn();
        ok(&c.exec("CREATE TABLE #mn(m money, sm smallmoney)"));
        ok(&c.exec(
            "INSERT #mn VALUES (922337203685477.5807, 214748.3647), \
             (-922337203685477.5808, -214748.3648), (0, 0), (1234.5, 12.3), (NULL, NULL)",
        ));
        let r = c.exec("SELECT m, sm FROM #mn ORDER BY m");
        let x = st(&r, 0);
        // Giới hạn đã biết: `smallmoney` có thể hiện tên `money` (cột cho phép NULL dùng chung một
        // kiểu giao thức); chỉ kiểm giá trị.
        assert_eq!(types(x)[0], "money");
        assert_eq!(
            x["rows"],
            json!([
                [null, null],
                ["-922337203685477.5808", "-214748.3648"],
                ["0.0000", "0.0000"],
                ["1234.5000", "12.3000"],
                ["922337203685477.5807", "214748.3647"],
            ])
        );
    }

    fn decimal_and_numeric_keep_scale_sign_and_38_digits(s: &Server) {
        let c = s.conn();
        let r = c.exec(
            "SELECT CAST(3 AS decimal(10,2)) AS a, CAST(-0.0000000001 AS decimal(38,10)) AS b, \
             CAST(99999999999999999999999999999999999999 AS numeric(38,0)) AS c, \
             CAST(-99999999999999999999999999999999999999 AS numeric(38,0)) AS d, \
             CAST(0.5 AS decimal(38,38)) AS e, CAST(NULL AS decimal(5,2)) AS f, \
             CAST(12345678901234567890.1234567890 AS decimal(30,10)) AS g",
        );
        let x = st(&r, 0);
        assert_eq!(types(x), ["decimal", "decimal", "numeric", "numeric", "decimal", "decimal", "decimal"]);
        assert_eq!(
            x["rows"],
            json!([[
                "3.00",
                "-0.0000000001",
                "99999999999999999999999999999999999999",
                "-99999999999999999999999999999999999999",
                "0.50000000000000000000000000000000000000",
                null,
                "12345678901234567890.1234567890"
            ]])
        );
    }

    fn character_types_keep_unicode_padding_and_the_empty_string(s: &Server) {
        let c = s.conn();
        ok(&c.exec("CREATE TABLE #str(a varchar(10), b nvarchar(20), c char(5), d nchar(5), e nvarchar(max))"));
        ok(&c.exec(
            "INSERT #str VALUES ('abc', N'日本語🙂é', 'ab', N'ab', N'x'), ('', N'', '', N'', N''), \
             (NULL, NULL, NULL, NULL, NULL)",
        ));
        let r = c.exec("SELECT * FROM #str ORDER BY a");
        let x = st(&r, 0);
        assert_eq!(types(x), ["varchar", "nvarchar", "char", "nchar", "nvarchar"]);
        assert_eq!(
            x["rows"],
            json!([
                [null, null, null, null, null],
                ["", "", "     ", "     ", ""],
                ["abc", "日本語🙂é", "ab   ", "ab   ", "x"],
            ])
        );
    }

    fn very_long_strings_arrive_whole(s: &Server) {
        let c = s.conn();
        let r = c.exec(
            "SELECT REPLICATE(CAST(N'é' AS nvarchar(max)), 500000) AS big, \
             REPLICATE(CAST('x' AS varchar(max)), 200000) AS v, 3 AS x",
        );
        let x = st(&r, 0);
        assert_eq!(x["rows"][0][0].as_str().unwrap().chars().count(), 500_000);
        assert_eq!(x["rows"][0][1].as_str().unwrap().len(), 200_000);
        assert_eq!(x["rows"][0][2], "3");
    }

    fn binary_types_are_lowercase_hex_with_a_0x_prefix(s: &Server) {
        let c = s.conn();
        ok(&c.exec("CREATE TABLE #bin(a varbinary(10), b binary(4), c varbinary(max))"));
        ok(&c.exec(
            "INSERT #bin VALUES (0x00FF10, 0xAB, 0xDEADBEEF), (0x, 0x, 0x), (NULL, NULL, NULL)",
        ));
        let r = c.exec("SELECT * FROM #bin ORDER BY a");
        let x = st(&r, 0);
        assert_eq!(types(x), ["varbinary", "binary", "varbinary"]);
        assert_eq!(
            x["rows"],
            json!([
                [null, null, null],
                ["0x", "0x00000000", "0x"],
                ["0x00ff10", "0xab000000", "0xdeadbeef"],
            ])
        );
    }

    fn guid_is_uppercase_and_xml_is_text(s: &Server) {
        let c = s.conn();
        let r = c.exec(
            "SELECT CAST('6f9619ff-8b86-d011-b42d-00c04fc964ff' AS uniqueidentifier) AS g, \
             CAST(NULL AS uniqueidentifier) AS gn, CAST('<a b=\"1\">t</a>' AS xml) AS x, \
             CAST(NULL AS xml) AS xn",
        );
        let x = st(&r, 0);
        assert_eq!(types(x), ["uniqueidentifier", "uniqueidentifier", "xml", "xml"]);
        assert_eq!(
            x["rows"],
            json!([["6F9619FF-8B86-D011-B42D-00C04FC964FF", null, "<a b=\"1\">t</a>", null]])
        );
    }

    fn date_and_time_types_keep_their_scale_and_range(s: &Server) {
        let c = s.conn();
        let r = c.exec(
            "SELECT CAST('0001-01-01' AS date) AS d1, CAST('9999-12-31' AS date) AS d2, \
             CAST('2024-02-29' AS date) AS d3, \
             CAST('00:00:00' AS time(0)) AS t0, CAST('23:59:59.9' AS time(1)) AS t1, \
             CAST('01:02:03.456' AS time(3)) AS t3, CAST('23:59:59.1234567' AS time(7)) AS t7, \
             CAST('2024-02-29 23:59:59' AS datetime2(0)) AS s0, \
             CAST('9999-12-31 23:59:59.9999999' AS datetime2(7)) AS s7, \
             CAST('0001-01-01 00:00:00.000' AS datetime2(3)) AS s3, \
             CAST(NULL AS date) AS dn, CAST(NULL AS time) AS tn, CAST(NULL AS datetime2) AS sn",
        );
        let x = st(&r, 0);
        assert_eq!(
            types(x),
            [
                "date", "date", "date", "time", "time", "time", "time", "datetime2", "datetime2",
                "datetime2", "date", "time", "datetime2"
            ]
        );
        assert_eq!(
            x["rows"],
            json!([[
                "0001-01-01",
                "9999-12-31",
                "2024-02-29",
                "00:00:00",
                "23:59:59.9",
                "01:02:03.456",
                "23:59:59.1234567",
                "2024-02-29 23:59:59",
                "9999-12-31 23:59:59.9999999",
                "0001-01-01 00:00:00.000",
                null,
                null,
                null
            ]])
        );
    }

    fn datetime_rounds_to_one_third_of_a_millisecond_like_the_server(s: &Server) {
        let c = s.conn();
        ok(&c.exec("CREATE TABLE #dt(d datetime, sd smalldatetime)"));
        ok(&c.exec(
            "INSERT #dt VALUES ('1753-01-01', '1900-01-01'), ('2024-01-01 00:00:00.003', '2024-01-01 12:34'), \
             ('2024-01-01 00:00:00.007', '2024-01-01 12:34:29'), \
             ('2024-01-01 00:00:00.010', '2024-01-01 12:34:30'), \
             ('9999-12-31 23:59:59.997', '2079-06-06 23:59'), (NULL, NULL)",
        ));
        let r = c.exec("SELECT d, sd FROM #dt ORDER BY d");
        let x = st(&r, 0);
        // Giới hạn đã biết: cột `smalldatetime` cho phép NULL có thể hiện tên `datetime`.
        assert_eq!(types(x)[0], "datetime");
        assert!(["smalldatetime", "datetime"].contains(&types(x)[1].as_str()), "{x}");
        assert_eq!(
            x["rows"],
            json!([
                [null, null],
                ["1753-01-01 00:00:00.000", "1900-01-01 00:00:00"],
                ["2024-01-01 00:00:00.003", "2024-01-01 12:34:00"],
                ["2024-01-01 00:00:00.007", "2024-01-01 12:34:00"],
                ["2024-01-01 00:00:00.010", "2024-01-01 12:35:00"],
                ["9999-12-31 23:59:59.997", "2079-06-06 23:59:00"],
            ])
        );
    }

    fn datetimeoffset_shows_local_time_with_its_offset(s: &Server) {
        let c = s.conn();
        let r = c.exec(
            "SELECT CAST('2024-02-29 23:59:59.9999999 +05:30' AS datetimeoffset(7)) AS a, \
             TODATETIMEOFFSET(CAST('2024-01-01 00:00:00' AS datetime2(0)), '-05:30') AS b, \
             TODATETIMEOFFSET(CAST('2023-12-31 23:30:00' AS datetime2(0)), '+14:00') AS c, \
             TODATETIMEOFFSET(CAST('2024-01-01 00:00:00.123' AS datetime2(3)), '-14:00') AS d, \
             TODATETIMEOFFSET(CAST('2024-06-01 12:00:00' AS datetime2(0)), '+00:00') AS e, \
             CAST(NULL AS datetimeoffset) AS f",
        );
        let x = st(&r, 0);
        assert_eq!(types(x)[0], "datetimeoffset");
        assert_eq!(
            x["rows"],
            json!([[
                "2024-02-29 23:59:59.9999999 +05:30",
                "2024-01-01 00:00:00 -05:30",
                "2023-12-31 23:30:00 +14:00",
                "2024-01-01 00:00:00.123 -14:00",
                "2024-06-01 12:00:00 +00:00",
                null
            ]])
        );
    }

    fn legacy_text_ntext_image_and_rowversion_are_readable(s: &Server) {
        let c = s.conn();
        ok(&c.exec("CREATE TABLE #old(a text, b ntext, c image, v rowversion)"));
        ok(&c.exec("INSERT #old (a, b, c) VALUES ('text', N'ntext 日本', 0x0102), (NULL, NULL, NULL)"));
        let r = c.exec("SELECT a, b, c, v FROM #old ORDER BY v");
        let x = st(&r, 0);
        assert_eq!(&types(x)[..3], ["text", "ntext", "image"]);
        // ORDER BY rowversion: dòng chèn trước (có dữ liệu) đứng trước dòng NULL.
        assert_eq!(x["rows"][0].as_array().unwrap()[..3], [json!("text"), json!("ntext 日本"), json!("0x0102")]);
        assert_eq!(x["rows"][1].as_array().unwrap()[..3], [json!(null), json!(null), json!(null)]);
        // rowversion là 8 byte nhị phân.
        let v = x["rows"][0][3].as_str().unwrap();
        assert!(v.starts_with("0x") && v.len() == 2 + 16, "{v}");
    }

    /// `sql_variant` và kiểu CLR (`hierarchyid`, `geography`) đọc được: variant hiện giá trị, kiểu
    /// CLR hiện bytes dạng hex (không có `ToString()` của server).
    fn sql_variant_and_clr_types_do_not_break_the_connection(s: &Server) {
        let c = s.conn();
        let r = c.exec("SELECT CAST(1 AS sql_variant) AS v, CAST(N'x' AS sql_variant) AS w");
        assert_eq!(st(&r, 0)["rows"], json!([["1", "x"]]), "{r}");
        assert_eq!(types(st(&r, 0)), ["sql_variant", "sql_variant"]);
        let r = c.exec("SELECT CAST('/1/' AS hierarchyid) AS h");
        assert_eq!(st(&r, 0)["rows"], json!([["0x58"]]), "{r}");
        assert_eq!(types(st(&r, 0)), ["udt"]);
        let r = c.exec("SELECT geography::Point(1, 2, 4326) AS g");
        let g = st(&r, 0)["rows"][0][0].as_str().unwrap().to_owned();
        assert!(g.starts_with("0xe6100000"), "{g}");
        assert_eq!(c.first("SELECT 1"), "1");
    }

    fn column_names_can_be_empty_duplicated_or_unicode(s: &Server) {
        let c = s.conn();
        let r = c.exec("SELECT 1, 2 AS x, 3 AS x, 4 AS [cột có dấu], 5 AS [a;b]");
        let names: Vec<&str> = st(&r, 0)["columns"]
            .as_array()
            .unwrap()
            .iter()
            .map(|c| c["name"].as_str().unwrap())
            .collect();
        assert_eq!(names, ["", "x", "x", "cột có dấu", "a;b"]);
        assert_eq!(st(&r, 0)["rows"], json!([["1", "2", "3", "4", "5"]]));
    }

    // ---- bảo mật ----

    fn error_messages_never_contain_the_password(s: &Server) {
        let c = s.conn();
        for sql in ["SELECT * FROM no_such_table_zz", "SELECT )", "SELECT 1/0"] {
            let r = c.exec(sql);
            assert!(!s.password_leaks_in(&r), "{sql}");
        }
    }
}

/// Lỗi cấp request: `error.message`.
fn message_of_err(r: &Value) -> &str {
    r["error"]["message"].as_str().unwrap_or("")
}

/// Bỏ cursor còn lại của `c` bằng một lệnh không liên quan (cho test không muốn để cursor mở).
fn drop_cursor_by_running(c: &Conn) {
    let _ = c.first("SELECT 0");
}
