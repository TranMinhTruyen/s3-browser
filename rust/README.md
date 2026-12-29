# s3b_db (Rust)

Thư viện `s3b_db.dll`: client database cho S3Browser. Go gọi qua 4 hàm C (`s3b_init`, `s3b_call`,
`s3b_cancel`, `s3b_free`), payload JSON camelCase. Quy ước chi tiết: `docs/conventions/rust.md`.

## Đường một request (4 lớp)

```
Go
 └─ s3b_call(req)                          ffi.rs      hàm C, copy req, trả buffer JSON (s3b_free)
     └─ s3b_ffi::call -> ffi::call         ffi.rs      block_on trên runtime chung + catch_unwind
         └─ dispatch::dispatch/route       dispatch.rs parse JSON, match `method`
             ├─ open / close                           chọn driver theo `open.driver`; gỡ connection
             └─ ask                                    cổng Cmd::supported_by (đọc Driver::METHODS)
                 │                                     từ chối lệnh driver không hỗ trợ TRƯỚC actor
                 └─ mpsc  ───────────────►  drivers::actor::run<D: Driver>   vòng lặp chung
                                                │  Close, huỷ trước khi chạy, ready, cursor (hold),
                                                │  running (set_running), after_command
                                                └─ impl Driver của <db>::actor (Session; PostgreSQL: PgActor)
                                                       execute / table_rows / schema_tree /
                                                       table_info / list_databases /
                                                       commit / schema_metadata /
                                                       create_foreign_key / table_stats /
                                                       count_rows / close
 ◄─ oneshot (Job.reply) ◄───────────────────────┘

s3b_cancel(id) ──► context::global().cancel(id)   không qua runtime/dispatch: bật cờ huỷ, ngắt
                                                   câu đang chạy (Interrupt của driver)
```

Toàn cục nằm ở `context.rs`: `init()` (tạo tokio runtime ở `s3b_init`), `runtime()`, `global()`
(registry connection `connId` -> kênh actor và registry request `id` -> tín hiệu huỷ).

## File và vai trò

| File | Vai trò |
| --- | --- |
| `src/ffi.rs` | 4 hàm export C, `call` (`block_on` + `catch_unwind`: panic thành `internal`) |
| `src/dispatch.rs` | `route` theo `method`; `open`, `close`, `ask` (gửi `Cmd`, chờ `oneshot`) |
| `src/context.rs` | runtime, registry, `CancelSignal`, `Interrupt`, `NoInterrupt`, `RequestGuard` |
| `src/protocol/` | kiểu JSON request/response, mã lỗi |
| `src/drivers/mod.rs` | `Cmd`, `Job`, `Cmd::supported_by` (cổng lệnh) |
| `src/drivers/actor.rs` | `trait Driver`, `Methods`, `Running`, `run<D>`, `spawn_actor` |
| `src/drivers/common.rs` | giới hạn trang, `PageBuilder`, `Cursor` + `hold`, dựng `StatementResult` |
| `src/drivers/<db>/mod.rs` | `open` (nối, TLS) rồi `spawn_actor` |
| `src/drivers/<db>/actor.rs` | `impl Driver` của DB đó (`execute`, cursor, đóng connection) |
| `src/drivers/<db>/schema.rs` | đọc catalog (cây đối tượng, cấu trúc table, danh sách database) |
| `crates/s3b_ffi`, `crates/s3b_file` | phần FFI chung và DLL `s3b_file` (không đổi theo sơ đồ này) |
| `tests/unit/` | unit test gắn vào file nguồn bằng `#[path]`; `tests/*.rs`: test qua hàm export |

## Thêm một lệnh mới có request (5 chỗ)

1. `drivers/mod.rs`: biến thể `Cmd::X(Job<P, R>)` và nhánh trong `request()`, `reject_cancelled()`,
   `supported_by`.
2. `drivers/actor.rs`: field `x: bool` trong `Methods` (`NONE` = `false`), method trait
   `fn x(&mut self, p: &P, cancel: &CancelSignal) -> impl Future<Output = DbResult<R>> + Send`
   mặc định `Err(unsupported())`, và nhánh trong `run` theo mẫu metadata (`driver.x(..)` ->
   `running.done()` -> `after_command` -> reply).
3. Driver hỗ trợ: ghi đè `x` và đặt `x: true` trong `METHODS`. Driver chưa hỗ trợ không cần sửa
   `actor.rs` (mặc định đã trả "method not supported by driver"). Driver liệt kê đủ field trong
   `METHODS` (không có `..Methods::NONE`) thì phải thêm `x: false`, nếu không sẽ không biên dịch.
4. `dispatch.rs` `route`: `"x"` -> `ask(id, conn_id, p, Cmd::X)`.
5. Test: `tests/unit/drivers/mod.rs` thêm case cổng `supported_by`.

## Đo RAM lúc đọc lệnh MongoDB

Feature `bench-alloc` (mặc định tắt, DLL phát hành không có) bọc `mimalloc` bằng bộ đếm byte
(`src/bench_alloc.rs`). Example dựng `insertMany` 4,4 MB toàn số nguyên (mongosh) và lệnh JSON cùng
số document, in đỉnh cấp phát và thời gian của `parse` + `to_raw`:

```
cargo run --release --target x86_64-pc-windows-msvc --example mongo_parse_mem --features bench-alloc
```

155.555 document, trên một máy dev (đỉnh tính byte xin cấp phát; thời gian là trung vị 5 lần):

"Trước" là lúc trình đọc mongosh còn dựng cây `serde_json::Value` trung gian, "sau" là khi dựng
thẳng BSON.

| Đường | Lệnh | Đỉnh trước | Đỉnh sau | Thời gian trước | Thời gian sau |
| --- | --- | --- | --- | --- | --- |
| mongosh | 4,40 MB | 253,2 MB | 123,1 MB | khoảng 345 ms | khoảng 70 ms |
| JSON | 5,33 MB | 124,0 MB | 124,0 MB | khoảng 170 ms | khoảng 145 ms |
