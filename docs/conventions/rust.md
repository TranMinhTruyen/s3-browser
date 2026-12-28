# Rust native (DB client, file `.sql`)

## Cấu trúc
- Cargo workspace trong `rust/`, 2 DLL, chỉ Windows `x86_64-pc-windows-msvc`, do `rust-native` viết:
  - `s3b_db.dll` (package gốc `s3b_db`): database client, mọi driver.
  - `s3b_file.dll` (`crates/s3b_file`): đọc/ghi file `.sql` (nhận dạng encoding, kiểu xuống dòng, kiểm thay đổi từ bên ngoài). Đồng bộ, không có runtime, chỉ export call + free (không có `init`/`cancel`).
  - `crates/s3b_ffi`: FFI dùng chung (`call`/`free`, vỏ JSON, mã lỗi chung), không export hàm C nào.
- Go nạp DLL **không dùng cgo** (`golang.org/x/sys/windows`, `CGO_ENABLED=0`) theo đường dẫn tuyệt đối cạnh file exe (`LOAD_LIBRARY_SEARCH_APPLICATION_DIR`). Lớp gọi DLL là `internal/modules/db`, do `go-backend` viết.
- Luồng: React → `callIPC` → binding Go → `modules/db` → `s3b_call` (JSON) → Rust. Frontend không biết có Rust.
- **Mọi việc trên DB người dùng kết nối đều làm trong Rust** (kết nối, chạy SQL/lệnh, tách câu lệnh, metadata/cây object, phân trang, chuyển kiểu, export/import, huỷ). `modules/db` của Go chỉ là giao diện: kiểm input, gửi request, ánh xạ lỗi sang thông báo, chuyển kết quả của Rust cho FE; không mở kết nối, chạy/parse SQL hay xử lý lại dòng. Thiếu khả năng → thêm `method` Rust mới, không vá bằng Go. Ngoại lệ: DB nội bộ của app (§Driver).
- 4 lớp (sơ đồ và file trong `rust/README.md`): `ffi.rs` (chỉ export; `block_on` + `catch_unwind`) → `dispatch.rs` (`route` theo `method`; `open`/`close`, còn lại qua `ask` gửi `Cmd` cho actor) → `drivers::actor::run<D: Driver>` (vòng lặp chung: huỷ, cursor, `set_running`, `after_command`) → `impl Driver` trong `drivers/<db>/actor.rs`. Biến toàn cục (runtime, registry `connId`/`id`, `CancelSignal`) trong `context.rs`; kiểu JSON trong `protocol`. Lệnh mới làm theo "Thêm một lệnh mới" trong `rust/README.md`.
- Comment (tiếng Việt): mỗi file một dòng `//!` ngắn nói file làm gì và nằm ở đâu trong Go → `ffi` → `dispatch` → driver (file trong `rust/tests/unit/` được miễn); `///` chỉ trên item pub và chỗ hành vi không hiển nhiên; mọi `unsafe` có `// SAFETY:`. Giải thích "vì sao", không nhắc lại code.

## Hợp đồng FFI
- `s3b_db.dll` export 4 hàm: `s3b_init`, `s3b_call(req_ptr, req_len, out_ptr*, out_len*)`, `s3b_cancel(id)`, `s3b_free(ptr, len)`. Payload JSON, trường camelCase.
- Mọi export bọc trong `catch_unwind`; profile Cargo `panic = "unwind"`. Không `unwrap`/`expect` ngoài test.
- Buffer do Rust cấp phát chỉ giải phóng qua `s3b_free`; Rust không giữ con trỏ nào của Go sau khi trả về.
- Mỗi request đăng ký một tín hiệu huỷ theo `id`. ctx của Go bị huỷ → `s3b_cancel(id)`: huỷ future và, nếu được hỗ trợ, gửi lệnh huỷ tới server (vd cancel token của PostgreSQL). Lệnh app tự sinh thôi chờ ngay, Rust trả mã `cancelled` → Go trả `Result=false`, không báo gì. SQL người dùng chạy có thể đã ghi nên còn chờ server tối đa `CANCEL_WAIT` (`drivers/cancel_wait.rs`): `execute` đã bắt đầu trả `ok` với kết quả từng câu (`cancelled`/`notRun`, `wrote`).
- Lỗi Rust có mã ổn định; Go ánh xạ chúng sang `DBE<NNN>` trong `modules/db/module.go`, có key trong cả 7 file `ipcMessage.json`.

## Hiệu năng và bộ nhớ (mọi code Rust)
- **Hiệu năng cao nhất, RAM thấp nhất.** Khi xung đột thì **giữ RAM thấp trước**; chỉ đổi RAM lấy tốc độ khi chưa đạt mục tiêu thời gian và có số trước/sau chứng minh.
- RAM không được tăng theo cỡ kết quả hay file: stream/phân trang, buffer cỡ cố định (`BufReader`/`BufWriter`), không nạp cả file hay cả kết quả.
- Không cấp phát thừa: mượn (`&str`, `&[u8]`, `Cow`) thay vì `clone`/`to_string`; `with_capacity` khi biết cỡ; dùng lại buffer trong vòng lặp (`clear()`); không tạo `Vec`/`String` trung gian chỉ để truyền đi.
- Serialize JSON thẳng vào buffer output; không dùng `serde_json::Value` trung gian cho dữ liệu dòng.
- Giải phóng sớm: drop cursor, kết nối, buffer lớn khi xong; cache/pool có giới hạn; buffer đã phình sau một lần dùng lớn thì `shrink_to_fit` hoặc drop.
- Bộ nhớ trả qua FFI được giải phóng bằng `s3b_free` của chính DLL đó; Rust không giữ bản sao.
- Thay đổi đường nóng (đọc dòng, export/import) phải kèm thời gian và RAM đỉnh trước/sau.

## Bẫy đúng đắn
Mỗi hàm bị đổi: `rust-tester` test và `rust-native` tự kiểm những bẫy hàm đó chạm tới.
- **Cụt**: dữ liệu dừng giữa chừng (stream đóng sớm, trang cuối thiếu dòng, file cắt ngang) → không panic, trả lỗi rõ hoặc phần đã đọc kèm cờ hết.
- **Rỗng**: chuỗi rỗng, SQL chỉ có khoảng trắng/comment, 0 dòng, 0 cột → kết quả rỗng đúng kiểu, không lỗi giả.
- **UTF-8 nhiều byte** (tiếng Việt, CJK, emoji): cắt/đếm theo ký tự (`char_indices`), không `&s[..n]` theo byte tuỳ ý.
- **NULL**: khác chuỗi rỗng và khác 0 ở mọi kiểu cột; ra JSON vẫn là `null`.
- **Tuỳ chọn lạ**: `method`, tham số, kiểu cột không biết → mã lỗi rõ, không `unwrap`/panic qua FFI.
- **Huỷ**: `s3b_cancel(id)` giữa chừng → dừng, đóng cursor, trả `cancelled` (SQL người dùng chạy: theo kết quả thật server xác nhận, không bao giờ `cancelled` cho câu đã xong); huỷ sau khi xong không ảnh hưởng request khác.
- **Mất kết nối**: server đóng hoặc timeout giữa lệnh → lỗi rõ, registry bỏ kết nối chết, lần sau mở lại được.

## Driver
- **Hiệu năng cao nhất.** Mục tiêu: `elapsedMs` của Rust cho một trang 10.000 dòng (~2 MB JSON) **< 40 ms, hướng tới < 20 ms**, đo trên bản release, không chạy dưới debugger (debug heap của Windows làm cấp phát chậm ~10 lần), với DB cục bộ (Docker Desktop thêm sàn mạng ~24 ms, nên chỉ dùng để so trước/sau). Thay đổi đường đọc dòng cần số trước/sau và golden test không đổi.
- Dùng driver **thấp nhất** của mỗi DB, không qua lớp trừu tượng (sqlx...) trên đường đọc dòng: đọc dòng thô thẳng ra string/JSON, cấp phát trước, không cấp phát theo từng ô. Không tự viết giao thức DB.

  | DB | Driver |
  | --- | --- |
  | SQLite | `libsqlite3-sys` (C API, bundled); `sqlx` chỉ để mở và chạy câu không trả dòng |
  | PostgreSQL | `tokio-postgres` |
  | MySQL / MariaDB | `mysql_async` |
  | SQL Server | `tiberius` |
  | MongoDB | `mongodb` (BSON thô, ghi thẳng thành Extended JSON v2 **canonical** trong `drivers/mongodb/ejson.rs` để FE giữ được Int32/Int64/Double/Date) |
  | Redis | `redis` |

- Một runtime `tokio` multi_thread tạo trong `s3b_init` (`context::init`); `ffi` chạy request bằng `block_on` trên thread Go đang gọi; không tạo runtime mỗi lần gọi, không lồng `block_on`; lời gọi C chặn được bọc trong `block_in_place`. Go chuyển nguyên JSON của Rust cho FE (`MarshalJSON` của `models/db`, tag `wailsgen` ở `go.md` §Lệnh).
- Mỗi tab một kết nối; kết quả phân trang qua `cursorId`, không nằm hết trong RAM; export ghi thẳng ra file. Đóng cursor/kết nối khi đóng tab hoặc huỷ.
- SQL Server: drop một cursor lớn sẽ đóng TCP rồi kết nối lại; chỉ báo "connection was reset" khi phiên cũ đã đổi trạng thái (`USE`, `SET`, `#temp`, `EXECUTE AS`, `sp_*`, `BEGIN TRAN`/`DISTRIBUTED`), phiên sạch thì kết nối lại không báo. TLS `disable` dùng `EncryptionLevel::Off` + `trust_cert()` (dữ liệu không mã hoá, đăng nhập vẫn mã hoá).
- Không log mật khẩu, connection string chứa secret hay dữ liệu query; thông tin đăng nhập chỉ nằm trong RAM, xoá khi ngắt kết nối. SQLite riêng của app (profile, setting) vẫn dùng `modernc.org/sqlite` của Go.

## Lệnh (trong `rust/`)
Kiểm đầy đủ (fmt, clippy, build DLL, test, kiểm tĩnh an toàn FFI, file Rust đã đổi cần test): `s3b-check verify --only rust` ở gốc repo (`--require-db` khi Docker test-env đang chạy), xem `testing.md` §Chạy lệnh. Dưới đây là đúng các lệnh công cụ chạy, chỉ dùng cho vòng lặp hẹp:
- Format `cargo fmt` (công cụ chạy `--check`). Lint `cargo clippy --target x86_64-pc-windows-msvc --all-targets -- -D warnings`.
- Build `cargo build --release --target x86_64-pc-windows-msvc` (task `common:build:dll` chạy trước build Go; `build:native` chép DLL cạnh exe, vào bản portable và NSIS).
- Test `cargo test --target x86_64-pc-windows-msvc` cho protocol, dispatch và driver (SQLite dùng file DB tạm), do `rust-tester` viết và **được commit**. Hẹp: `cargo test --target x86_64-pc-windows-msvc -p <crate> --test <file> <test name>` (vd `-p s3b_db --test mongo`).
  - Unit test cần hàm private đặt ở `rust/tests/unit/<src tree>.rs`, gắn vào cuối file nguồn bằng `#[cfg(test)] #[path = "<relative from the source file's dir>/tests/unit/<src tree>.rs"] mod tests;`. Không tạo `tests/unit/main.rs` (cargo biến nó thành target). Test qua hàm export đặt ở `rust/tests/*.rs`.
  - Test dùng DB qua mạng chạy với `test-env/docker-compose.yml` (`s3b-check env up --profile db`: tạo cert nếu thiếu, khởi động container, bỏ qua khi đã healthy; tool lỗi mới chạy `sh test-env/scripts/test-env.sh up`); không có server thì skip qua `skip_or_fail`. `S3B_REQUIRE_DB=1` biến skip thành lỗi: verifier luôn đặt biến này khi Docker chạy, và test bị skip không tính là PASS.
