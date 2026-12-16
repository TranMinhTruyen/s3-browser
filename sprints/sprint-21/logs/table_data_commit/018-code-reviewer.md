# code-reviewer — SP-21/table_data_commit — N5, N5b, N6, N6b, N7, N14, B4, F8, F9 — vòng 1 — 2026-12-10
- Trạng thái: XONG (CHƯA ĐẠT: B1, B2, P1, T1)
- Phản hồi log: không có (vòng 1; snapshot `review-1.diff`)

## Cần xử lý

### B1 [high] PostgreSQL: `CAST($n AS <kiểu có typmod>)` cắt im lặng giá trị quá dài, Commit báo thành công nhưng ghi sai dữ liệu
- Vị trí: [commit.rs:213](rust/src/drivers/commit.rs#L213) (`Dialect::Postgres => format!("CAST(${n} AS {})", col.ty)`), [postgres/actor.rs:465-483](rust/src/drivers/postgres/actor.rs#L465) (`run_planned`).
- Vấn đề: `col.ty` lấy từ `format_type(atttypid, atttypmod)` nên mang typmod (`character varying(5)`, `character(3)`, `bit(4)`). Theo tài liệu PostgreSQL, ép kiểu **tường minh** sang `varchar(n)`/`char(n)`/`bit(n)` cắt hoặc đệm giá trị mà không báo lỗi; còn gán ngầm (INSERT/UPDATE không CAST) báo `value too long`. Hợp đồng §4.1.2 + N6b chốt CAST nên lỗi nằm ở thiết kế plan.
- Kịch bản (đã chạy trên Docker `docker-db-1`, postgres:16): bảng `tt(id int pk, v varchar(5), c char(3), b bit(4))`; `INSERT ... VALUES (1, CAST('abcdefgh' AS character varying(5)), CAST('xyzw' AS character(3)), CAST('101010' AS bit(4)))` → `INSERT 0 1`, dòng lưu `abcde | xyz | 1010`; cùng giá trị không CAST → `ERROR: value too long for type character varying(5)`. Trên app: tab Data sửa ô `varchar(5)` thành `abcdefgh` → Commit → toast DBS001 "Committed 1 change(s).", lưới nạp lại hiện `abcde` (mất dữ liệu người dùng nhập, không cảnh báo). Áp cho UPDATE SET và INSERT VALUES; WHERE không bị (giá trị gốc đã vừa cột).
- Phương án sửa (**Cần người dùng quyết**, đổi chuỗi placeholder mà N6b/RG-N6b-03 cấm đổi):
  - A (đề xuất): bỏ CAST, dùng `$n` và gửi tham số dạng **text format** để server tự suy kiểu từ ngữ cảnh cột (`SET c = $1`, `VALUES ($1)`, `c = $1`) rồi áp luật gán (báo `value too long`, làm tròn numeric như cũ).
    1. `commit.rs` `Binder::bind`: `Dialect::Postgres => format!("${n}")`; giữ `integral_text` (text `2.0` vào int4 vẫn lỗi nếu không chuẩn hoá) và nhánh `\x..` cho bytea (bytea nhận text `\x0aff`).
    2. `postgres/actor.rs` thêm wrapper cục bộ:
       ```rust
       /// Giá trị gửi dạng text: server parse bằng hàm input của kiểu cột (như một literal).
       #[derive(Debug)]
       struct TextParam<'a>(&'a str);
       impl ToSql for TextParam<'_> {
           fn to_sql(&self, _: &Type, out: &mut BytesMut) -> Result<IsNull, Box<dyn Error + Sync + Send>> {
               out.extend_from_slice(self.0.as_bytes());
               Ok(IsNull::No)
           }
           fn accepts(_: &Type) -> bool { true }
           fn encode_format(&self, _: &Type) -> Format { Format::Text }
           to_sql_checked!();
       }
       ```
       `run_planned`: `tx.prepare(&p.sql)` (không `prepare_typed`), giá trị `Vec<Option<TextParam>>` (`Param::Null` → `None`). Đã kiểm: postgres-types 0.2.15 có `ToSql::encode_format`, tokio-postgres 0.7.19 `query.rs:307` dùng nó khi bind.
    3. Sửa doc comment `commit_planned`/`bind`.
  - B: giữ CAST nhưng bỏ typmod gây cắt: `character varying(n)`→`character varying`, `character(n)`→`bpchar`, `bit(n)`/`bit varying(n)`→`bit varying` (kể cả dạng mảng `[]`); giữ typmod numeric/timestamp/time/interval. Dễ sót kiểu, không chọn.
  - C: chấp nhận, ghi rủi ro vào `plan.md` §7. Không đề xuất (mất dữ liệu im lặng).
- Test cần thêm/sửa (rust-tester, `rust/tests/postgres_commit.rs`, Docker `db`): bảng `v varchar(5), c char(3), b bit(4)`; UPDATE `v: "abcdefgh"` → `applied 0`, failure kind `update` chứa `value too long`, DB không đổi; INSERT `c: "xyzw"` → failure kind `insert`; `b: "101010"` → failure; giá trị vừa (`abc`, `1010`) ghi đúng. Giữ RG-N6b-03 về ý nghĩa (NULL vào numeric, `not-a-number` failure, bytea, `2.0`→2, `2.5` failure); unit `commit.rs` đổi assert chuỗi `CAST($n AS ...)` → `$n` (planner cập nhật danh sách "test cũ được phép sửa").
- Tiêu chí xong: UPDATE `varchar(5)` = `abcdefgh` qua `s3b_call` → failure `value too long`, `SELECT v` vẫn giá trị cũ; mọi test `postgres_commit.rs` và unit Postgres pass.
- Agent sửa: `rust-native` (+ `rust-tester`); planner sửa N6b/§4.1.2 nếu người dùng chọn A.

### B2 [medium] SQLite: cột không khai báo kiểu (affinity BLOB) không bao giờ khớp WHERE và đổi lớp lưu trữ khi SET
- Vị trí: [commit.rs:186-216](rust/src/drivers/commit.rs#L186) (`Binder::bind`: mọi giá trị SQLite là `Param::Text` với `?`).
- Vấn đề: SQLite không áp affinity khi so sánh cột BLOB-affinity với tham số không affinity, nên `5 = '5'` sai. Bảng tạo kiểu `CREATE TABLE t(id PRIMARY KEY, name)` hoặc bảng không PK có cột không kiểu: mọi UPDATE/DELETE → "expected 1 row, matched 0" (rollback, sạch). SET vào cột đó lưu `'6'` dạng TEXT thay vì INTEGER (đổi kiểu dữ liệu im lặng).
- Kịch bản (đã chạy bằng Python sqlite3): `create table t(a,b); insert into t values(5,1.5)`; `select count(*) from t where a=? and b=?` với `('5','1.5')` → `0`; `update t set a=? where rowid=1` với `'6'` → `typeof(a) = 'text'`.
- Phương án sửa (**Cần người dùng quyết**, đổi kiểu giá trị ghi xuống):
  - A (đề xuất): `commit.rs` `Binder::bind`, chỉ với `Dialect::Sqlite` và `col.ty.trim().is_empty()`: giá trị parse được `i64` hoặc `f64` hữu hạn → placeholder `CAST(? AS NUMERIC)` (vẫn `Param::Text`, không đổi enum `Param`); còn lại `?`. Đã kiểm bằng Python sqlite3: `where a=CAST(? AS NUMERIC) and b=CAST(? AS NUMERIC)` với `('5','1.5')` → 1 dòng; `set a=CAST(? AS NUMERIC)` với `'6'` → `typeof integer`. Đánh đổi: dòng lưu text `'007'` trong cột không kiểu không khớp nữa (hiếm).
  - B: chấp nhận, ghi rủi ro vào `plan.md` §7 (failure sạch, DB không đổi; riêng SET đổi lớp lưu trữ).
- Test cần thêm: `rust/tests/sqlite_commit.rs` bảng `t(id PRIMARY KEY, name)` seed `(1,'a')`: UPDATE theo `original ["1","a"]` → `applied 1`, `typeof(id)` vẫn `integer`; SET cột không kiểu `"6"` → `typeof` `integer`, `"abc"` → `text`; unit `commit.rs`: Sqlite cột ty rỗng giá trị `"5"` → `CAST(? AS NUMERIC)`, `"abc"` → `?`; cột `INTEGER`/`TEXT` giữ `?` (RG-N6b-01).
- Tiêu chí xong: kịch bản trên qua `s3b_call` cho `applied 1`.
- Agent sửa: `rust-native` (+ `rust-tester`).

### P1 [medium] SQLite `open` connection ghi chờ ~5 giây mỗi lần khi file ở rollback mode đang bị connection/tiến trình khác giữ đọc
- Vị trí: [sqlite/mod.rs:67-84](rust/src/drivers/sqlite/mod.rs#L67) (`ensure_wal`), gọi ở [:115](rust/src/drivers/sqlite/mod.rs#L115).
- Vấn đề: connection đã có `busy_timeout(BUSY_TIMEOUT)` (:97) nên `PRAGMA journal_mode=WAL` (cần khoá độc quyền) nằm trong busy handler tới 5 s rồi mới thất bại. Q29=A chỉ chốt "im lặng giữ mode cũ", không chấp nhận làm chậm `open`. Mỗi lần mở sau thử lại nên lần nào cũng chậm.
- Kịch bản: log `002-rust-tester` case N14 (e): sqlx thuần giữ `BEGIN; SELECT` trên file `DELETE` → `open` ghi mất ~5,5 s (trước N14: tức thì). Trong app: profile read-only giữ cursor trên file + profile ghi cùng file bấm Connect/mở tab → treo 5 s; hoặc ứng dụng ngoài đang đọc file.
- Phương án sửa:
  1. Chuyển `set_busy` ([sqlite/actor.rs:216](rust/src/drivers/sqlite/actor.rs#L216)) sang `sqlite/mod.rs` thành `pub(super) async fn set_busy` (actor gọi `super::set_busy`), không viết trùng.
  2. `ensure_wal`: đầu hàm `if set_busy(conn, 0).await.is_err() { return; }`; chạy hai PRAGMA như hiện tại nhưng không `return` sớm sau khi đã đặt 0 (để luôn khôi phục); cuối hàm luôn `let _ = set_busy(conn, <BUSY_TIMEOUT ms>).await;` (lỗi bỏ qua: `lock_handle` ngay sau ở :119 báo cùng lỗi). Đặt phép đổi `i32::try_from(BUSY_TIMEOUT.as_millis()).unwrap_or(i32::MAX)` một chỗ (hàm/hằng trong `mod.rs`) dùng chung với `begin_immediate`.
  3. Doc comment: busy_timeout 0 để file đang bận thì bỏ qua ngay, lần mở sau thử lại.
- Đánh đổi: file chỉ bận thoáng qua lúc mở cũng không chuyển WAL ở lần đó (lần sau thử lại), khớp Q29=A.
- Test cần thêm/sửa: `rust/tests/sqlite_wal.rs` case (e): assert `open` < 1 s, mode vẫn `delete`, `SELECT 1` chạy, `PRAGMA busy_timeout` = 5000; sau khi nhả, mở lại → `wal`. RG-N14-01..04 giữ nguyên.
- Tiêu chí xong: case (e) đo `open` < 1 000 ms (trước ~5 500 ms).
- Agent sửa: `rust-native` (+ `rust-tester`).

### T1 [medium] Nhánh transaction MongoDB (replica set/mongos) không có test tự động; tiêu chí N7 và checklist verifier chưa đạt
- Vị trí: [mongodb/commit.rs:217-235](rust/src/drivers/mongodb/commit.rs#L217); `rust/tests/mongo_commit.rs:4` ghi rõ không chạy nhánh này; log 014, 017 "Chưa kiểm được".
- Vấn đề: plan N7 tiêu chí xong yêu cầu "replica set 1 node (rust-tester ghi cách dựng: `rs.initiate` trong test hoặc container riêng) → lỗi lệnh 2 → `applied 0, transaction true`"; checklist verifier "replica set Mongo chạy thật". Hiện chỉ có VF-TDC-M1 manual. Nhánh có logic riêng (`start_session`, `run_command(..).session`, `abort_transaction`, `commit_transaction`) chưa từng chạy, mà đây là nhánh hứa "không document nào đổi".
- Phương án sửa (**Cần người dùng quyết** cách dựng server):
  - A (đề xuất): container riêng `mongo:7 --replSet rs0 --bind_ip_all` (cổng khác standalone) trong `test-env/` profile `db`, test gọi `rs.initiate()` một lần (bỏ qua lỗi `AlreadyInitialized`) rồi chờ PRIMARY; test gate `S3B_REQUIRE_DB` như các driver khác.
  - B: chỉ kiểm tay VF-TDC-M1, ghi rủi ro.
- Test cần thêm (rust-tester, `rust/tests/mongo_commit.rs` nhóm `replica`): seed 2 document unique `name`; update 1 + insert trùng unique → `applied 0, transaction true`, failure kind `insert`, document 1 không đổi; xoá 1 + sửa 1 + thêm 1 → `applied 3, transaction true`; huỷ sau lệnh 1 (như `cancel_stops_between_commands...`) → `cancelled`, không document nào đổi.
- Tiêu chí xong: các case trên chạy thật (không skip) dưới `S3B_REQUIRE_DB=1`.
- Agent sửa: `rust-tester` (session chính/người dùng sửa `test-env/` nếu chọn A).

### Thấp (không chặn)
- Q1 [low] [submodule_query_mng.go:318](internal/modules/db/submodule_query_mng.go#L318): DBE024–026 truyền `res.Failure.Message` vừa vào params `detail` (đã nằm trong câu "Cannot update row [{key}]: {detail}") vừa làm `errorDetail` → toast hiện thông báo DB hai lần (`showOutputMessages` lấy `errorDetail` làm description). Truyền `""` cho `errorDetail` (giữ nhánh `DBE008` fallback dùng `res.Failure.Message`). Agent: `go-backend` (+ `go-tester` assert `ErrorDetail == ""`).
- Q2 [low] [sqlserver/actor.rs:469](rust/src/drivers/sqlserver/actor.rs#L469): `COMMIT TRANSACTION` lỗi (không phải mạng) trả `Err` ngay, không `ROLLBACK` như MySQL/SQLite → nếu server còn giữ transaction thì `@@trancount` > 0 trên connection dùng tiếp. Viết như MySQL: `if let Err(e) = batch(.., "COMMIT TRANSACTION").await { rollback(client, stale, cancel).await; return Err(e); }`. Agent: `rust-native`.
- Q3 [low] [commit.rs:293-298](rust/src/drivers/commit.rs#L293): bảng không PK dùng mọi cột làm khoá nên cột không có toán tử `=` (PG `json`/`xml`/`point`, SQL Server `text`/`ntext`/`image`/`xml`) làm mọi UPDATE/DELETE của bảng đó thất bại (sạch, rollback). Không sửa code; planner ghi rủi ro vào `plan.md` §7. Agent: planner.

### Cần hỏi người dùng
1. B1 — PostgreSQL Commit cắt im lặng giá trị quá dài do `CAST(... AS varchar(n))`:
   - A (Recommended): bỏ CAST, gửi tham số text format, server tự ép theo cột và báo `value too long`.
   - B: giữ CAST, bỏ typmod gây cắt (varchar/char/bit) theo bảng ánh xạ tên kiểu.
   - C: giữ như hiện tại, ghi rủi ro.
2. B2 — SQLite cột không khai báo kiểu không khớp WHERE/đổi lớp lưu trữ:
   - A (Recommended): giá trị dạng số vào cột không kiểu dùng `CAST(? AS NUMERIC)`, còn lại giữ `?`.
   - B: giữ như hiện tại, ghi rủi ro (failure sạch).
3. T1 — test transaction MongoDB:
   - A (Recommended): thêm container replica set 1 node vào `test-env/` và test tự động.
   - B: chỉ kiểm tay VF-TDC-M1.

### Kế hoạch sửa
1. (Trước) người dùng trả lời câu 1–3; planner cập nhật N6b/§4.1.2 (B1=A), danh sách test cũ được phép sửa, rủi ro Q3.
2. rust-native: B1, B2 (theo lựa chọn), P1, Q2.
3. go-backend: Q1.
4. rust-tester: test của B1, B2, P1, T1 (theo mục "Test cần thêm").
5. go-tester: test tạm cho Q1.
Bỏ qua được (low, không chặn): Q1, Q2, Q3.

## Kết quả

### Các điểm bên gọi yêu cầu xét
- N5 lệch plan (`quote: fn(&str) -> String` thay `Dialect::quote_ident` + `pub(crate)`): chấp nhận. Plan không làm được như viết (`schema` là module private của từng driver, `pub(crate)` trên hàm không đủ), con trỏ hàm đơn giản hơn và mỗi driver truyền đúng `quote_ident` của mình; không đổi thân `quote_ident`. `..Methods::NONE` tạm ở mysql/sqlserver đã bỏ (METHODS hiện liệt kê đủ, `commit: true`). Quy ước biên: key cắt kèm `…` đúng plan bước 3; `changes` rỗng/cột lạ → `invalidRequest` hợp lý (FE không gửi); hex sai → failure của chính câu đúng plan.
- N14-L1 (`Session::close` chạy `SELECT 1` trước `conn.close()`): đúng. `remove_conn(interrupt_first)` gọi `sqlite3_interrupt` trước khi gửi `Close`, sau đó không còn interrupt nào tới handle; SQLite xoá cờ khi một câu bắt đầu lúc `nVdbeActive == 0`, nên `SELECT 1` chắc chắn dọn cờ trước checkpoint. Cách "chỉ interrupt khi đang chạy" phải đổi `context.rs` và test cũ; chi phí `SELECT 1` một lần mỗi lần đóng không đáng kể. Không đề xuất đổi.
- N5b `begin_immediate`: đúng. Cờ huỷ kiểm trước mỗi lần thử; interrupt tới giữa BEGIN → `map_sqlx` ra `cancelled`; interrupt tới lúc đang `sleep` để cờ lại và câu kế tiếp (ROLLBACK/khác) tự xoá; `busy_timeout` khôi phục bằng C API trên mọi nhánh; khôi phục lỗi sau BEGIN thành công thì ROLLBACK; `set_busy(0)` lỗi thì chưa đổi gì. `unsafe` chỉ ở `raw.rs` kèm `// SAFETY:`. Không chạm Execute/tableRows.
- N6b: chỉ SqlServer (NULL + số nguyên) và Postgres (số nguyên) đổi; `is_integer` tách theo dialect, khớp nguyên chuỗi; `NULL` là từ khoá cố định, giá trị người dùng vẫn bind; `integral_text` chỉ bỏ phần lẻ toàn 0; `@Pn` liên tục vì đếm theo `params.len()`. Không có lỗ SQL injection (tên qua `quote_ident`, giá trị qua tham số; `col.ty` của Postgres lấy từ `format_type` của server, đã quote định danh). SQL Server không bị cắt chuỗi như B1: tiberius đăng nhập với cờ `OdbcDriver` (login.rs:269) nên `ANSI_WARNINGS` bật, quá dài báo lỗi. Vấn đề CAST thuộc B1.
- N6 MySQL matched từ `Conn::info()`: tương đương `info()` của kết quả (cùng gói OK của câu vừa chạy); không có câu nào chen giữa `exec_drop` và `info()`. Chấp nhận.
- N7 Mongo: commit rỗng `transaction: true` không lộ ra UI (FE khoá Commit khi không dirty; Go chỉ DBW001 khi `!Transaction && Applied > 0`). Key `{}` cho insert không `_id` đúng plan N7 bước 3. Thiếu test nhánh transaction → T1.
- B4 thêm message vào `ipcMessage.json` sớm: không trùng key, verifier i18n PASS; F8 chỉ thêm C000018. Chấp nhận.
- F8/F9: `signal.aborted` kiểm sau `await` trước khi set state; abort khi unmount (TableDataView nằm trong `Tabs` `keepMountedMode="display-none"` nên đổi tab con không huỷ commit); `inert` (React 19 nhận boolean); `callIPC` không ném nên `setCommitting(false)` không cần `finally`; Mongo `applied > 0` → rollback + refresh; `edit`/`onSetDocs` giữ nguyên khi committing. Selector `readOnly` bỏ điều kiện `provider === 'sqlite'` so với plan nhưng tương đương (chỉ config SQLite có `readOnly`), trả boolean.
- Hiệu năng: Mongo thêm 1 round trip `hello` mỗi commit (theo plan, không trên đường nóng); SQLite `open` thêm 1 PRAGMA (2 ở lần chuyển), verifier đo `sqlite_perf` trong ngưỡng. Riêng `open` khi file bận → P1.
- CRLF: `.gitattributes` có `* text=auto eol=lf`; `git diff --stat` và `--ignore-cr-at-eol --stat` cho cùng 585+/30- trên `rust/`, nên không làm nhiễu diff; git chuẩn hoá khi add. Không phải phát hiện.

### Checklist review của branch
- Bất biến `signal.aborted`, transaction luôn kết thúc (SQLite/MySQL/PG rollback mọi nhánh; SQL Server huỷ → `stale` → `after_command` bỏ connection, server rollback; ngoại lệ nhỏ Q2), định danh qua `quote_ident`, không log giá trị ô (Go log chỉ `tabId`): đạt.
- "Không được đổi": `common.rs`, `command.rs`, `ejson.rs`, thân `quote_ident`, `useTableRows.ts`, `DataGrid.tsx`, `useGridEdit.ts`, `mongoView/**`, `JsonDocumentList.tsx`, `tabConnOf`, `tabFail`, `BUSY_TIMEOUT`: không đổi. `sqlite/actor.rs` đổi thêm `close` (N14-L1, đã xét ở trên).
- RG đọc lại theo code: RG-N5-01 (route thêm nhánh, method lạ không đổi), RG-N5-02 (Commit qua `run` như lệnh khác nên cursor bị bỏ), RG-N5b-01..02, RG-N6-01 (không bật `CLIENT_FOUND_ROWS`), RG-N6b-01 (Sqlite/MySql không qua `is_integer`, NULL vẫn `Param::Null`), RG-N7-01, RG-N14-01..04, RG-B4-01..02 (`errorCodeMessage` chỉ thêm `codeReadOnly`), RG-F8-01..02, RG-F9-01: giữ đúng. Test của tester assert đúng mong đợi plan, trừ thiếu nhánh replica set (T1).

### Vấn đề có sẵn
- không có

### Cần cập nhật CLAUDE.md
- không có

### Kết luận
CHƯA ĐẠT — chặn: B1 (high), B2, P1, T1 (medium); cần người dùng trả lời 3 câu ở "Cần hỏi người dùng".
