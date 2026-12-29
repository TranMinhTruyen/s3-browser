# rust-native — SP-23/db_objects — N1, RG-N1-01 — vòng 1 — 2026-12-29
- Trạng thái: DỪNG: code N1 xong, chờ rust-tester sửa 3 lỗi trong test (2 test fail, 1 lỗi clippy ở lib test)
- Phản hồi log: không có
- Tiếp tục từ: không có log cũ (lần trước dừng giữa chừng, code nằm trong commit WIP; base 03088558)

## Cần xử lý
Test cần tester xem (rust-tester). Không sửa code production cho 3 mục này.

- T1 `rust/tests/table_stats_sqlite.rs:214` `cancel_while_waiting_for_a_lock_returns_cancelled_in_and_outside_a_transaction`: `db.open_more()` mở đọc-ghi nên `open` chuyển file trở lại WAL (`src/drivers/sqlite/mod.rs`, `ensure_wal`), `BEGIN EXCLUSIVE` không chặn đọc và lệnh trả `ok` trước khi bị huỷ. Đã kiểm qua DLL: `journal_mode` là `delete` trước lần `open` thứ hai, `wal` sau đó.
  - Cách sửa: mở holder bằng đường dẫn `\\?\` (không chuyển WAL), ví dụ `let holder = open(&format!(r"\\?\{}", db.path), false);`. Đã kiểm: `BEGIN EXCLUSIVE` qua connection này chặn được reader.
  - Với khoá giữ thật (holder ngoài DLL), `countRows` và `tableStats`, trong và ngoài transaction: đang chờ, `cancel` trả `cancelled` (3–52 ms), lệnh sau chạy được.
- T2 `rust/tests/table_stats_sqlite.rs:167,172` `new_commands_reject_missing_or_mistyped_params_naming_the_field`: đòi message chứa `string` khi sai kiểu. `parse_params` (`crates/s3b_ffi/src/lib.rs:105`) cố ý không chép thông báo serde (tránh lộ `password`), message thật: `invalid params (Data) at line 1 column 23`.
  - Cách sửa: needle của 2 case sai kiểu đổi thành `Data`.
- T3 `rust/tests/unit/drivers/mod.rs:274`: clippy `assertions_on_constants` làm `cargo clippy --all-targets -D warnings` fail.
  - Cách sửa: `const { assert!(!Methods::NONE.table_stats && !Methods::NONE.count_rows) };`

Dòng chưa có test
- `mysql/schema.rs` `table_stats`: bảng MariaDB `SYSTEM VERSIONED` có trong danh sách.
- `sqlite/schema.rs` `table_stats`: `schema` khác `main` → danh sách rỗng.
- `mongodb/schema.rs` `table_stats`: `schema` là database khác database của connection.
- Mất kết nối giữa `tableStats`/`countRows` (các driver mạng).

## Thiết kế
- N1: method `Driver::table_stats(&SchemaMetadataParams)`, `count_rows(&TableParams)` và `Cmd` tương ứng; mỗi driver (trừ Redis) thêm 2 hàm trong `schema.rs`; lỗi `tableNotFound`, `sqlError`, `cancelled`.
  Vì sao: dùng lại params có sẵn, `quote_ident`, hàm kiểm bảng tồn tại, bộ lọc schema hệ thống.
- SQLite: tách `run_when_unlocked` từ `begin_immediate` để `wait_unlocked` chờ khoá mà vẫn huỷ được (2 nơi gọi).
- MySQL: `exec_wait` để `tableStats`/`countRows` chờ huỷ kiểu `CancelWait::user` (quá hạn thì nối lại, không hỏng kết nối); `table_kind` nhận `CancelWait`.
- Vượt giới hạn: `count_rows` của MySQL, SQL Server có 5 tham số, theo đúng kiểu chữ ký `table_info` liền kề.

## Kết quả
### Task và file
N1 đã có đủ code (commit WIP). Vòng này không sửa file `.rs` nào, không thêm crate. `rust/Cargo.lock` có `thiserror` 2.0.27 (checkpoint ghi là đi cùng PR).

File production so với 03088558: `rust/README.md`, `rust/Cargo.lock`, `rust/src/{dispatch.rs,protocol/mod.rs}`, `rust/src/drivers/{mod,actor}.rs`, `rust/src/drivers/{sqlite,postgres,mysql,sqlserver,mongodb}/{actor,schema}.rs`.

### Test viết trước → pass
- 6 file `table_stats_*.rs`: 42/44 (mongo 5/5, mssql 6/6, mysql 10/10, postgres 9/9, redis 2/2, sqlite 10/12 — xem T1, T2).
- RG-N1-01: PASS.
- Toàn bộ cargo test (`--require-db`): 2308 PASS, 2 FAIL (T1, T2), 5 ignored.
- PERF-N1-01: `tableStats` 10.000 bảng PostgreSQL 601 ms (bản debug), mục tiêu ≤ 2 s. PostgreSQL, MySQL, SQL Server, SQLite dùng số câu truy vấn cố định, không theo số bảng.

### Đã rà lại
Đọc lại diff của 16/16 file production đã đổi; lỗi tự tìm thấy: không có.

### DB thật
PostgreSQL, MySQL, MariaDB, SQL Server, MongoDB, Redis (container test-env): chạy với `S3B_REQUIRE_DB=1`, không skip, PASS.

### Kiểm
`s3b-check verify --only rust --base 03088558 --require-db`:

| Kiểm tra | Kết quả |
|---|---|
| FFI an toàn | PASS |
| File Rust đổi có test | CẢNH BÁO (`postgres/schema.rs`: test ở `rust/tests/table_stats_postgres.rs`) |
| Test cũ không bị sửa | CẢNH BÁO (2 file test FE `SqlTabPage*.test.tsx`, ngoài phần Rust) |
| cargo fmt | PASS |
| cargo clippy | FAIL (T3) |
| cargo build (DLL) | PASS |
| cargo test | FAIL (T1, T2) |

- `cargo clippy --workspace --all-targets -- -D warnings -A clippy::assertions_on_constants`: sạch (ngoài T3 không còn lỗi).
- `s3b-check recheck`: exe hiện tại không có lệnh này (chỉ in cách dùng); không sửa `.rs` nên không cần.

### Hàm đã sửa (cho rust-tester)
- `protocol/mod.rs`: `TableStatsResult`, `TableStat`, `CountRowsResult`.
- `dispatch.rs` `route`: `tableStats`, `countRows`.
- `drivers/actor.rs` `Methods`, `Driver::{table_stats,count_rows}`, `run`; `drivers/mod.rs` `Cmd`, `supported_by`.
- 5 driver (`sqlite`, `postgres`, `mysql`, `sqlserver`, `mongodb`): `table_stats`, `count_rows` trong `actor.rs` và `schema.rs`.
- `sqlite/actor.rs`: `wait_unlocked`, `run_when_unlocked`. `mysql/schema.rs`: `exec_wait`, `table_kind`. `mongodb/schema.rs`: `database_node`, `collection_stat`, `number`.

### API cho Go
Chỉ thêm 2 `method`; không đổi export C ABI, không có event/callback.

`tableStats`:
```json
{"connId":1,"schema":"public"}
{"tables":[{"schema":"public","name":"orders","rows":120345,"bytes":18874368,"comment":"Đơn hàng"},{"schema":"public","name":"tmp","rows":null,"bytes":8192,"comment":null}]}
```
- `schema` null hoặc vắng: PostgreSQL, SQL Server → mọi schema người dùng; MySQL/MariaDB, MongoDB → database của connection; SQLite → `main` (schema khác → `tables` rỗng).
- `schema` không tồn tại → `tables` rỗng, không lỗi.
- `rows`, `bytes`, `comment` có thể null. SQLite: `bytes`, `comment` luôn null, `rows` chỉ có sau `ANALYZE`. MongoDB: không gồm view, `comment` null; `collStats` lỗi ở một collection thì `rows`/`bytes` của hàng đó null.
- Sắp theo schema rồi tên.

`countRows` (cần cả `connId`, `schema`, `table`; SQLite `schema` = `main`, MySQL/MongoDB `schema` = tên database):
```json
{"connId":7,"schema":"public","table":"orders"}
{"count":120398}
```

Mã lỗi: `tableNotFound`, `sqlError`, `cancelled`, `connNotFound`, `invalidRequest` (params sai; Redis: `method not supported by driver`).
Cả hai lệnh bỏ cursor đang giữ của connection (`fetch` sau đó trả `cursorNotFound`).
