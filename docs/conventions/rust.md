# Rust native (DB client, file `.sql`)

> Tách từ `CLAUDE.md`. `CLAUDE.md` (luật chung, mục 1–4) vẫn áp dụng; file này chỉ nạp khi agent cần lớp này.

## Cấu trúc

- Cargo workspace ở `rust/`, build 2 DLL, chỉ Windows `x86_64-pc-windows-msvc`. Do agent `rust-native` viết.
  - `s3b_db.dll` (package gốc `s3b_db`): client database, mọi driver.
  - `s3b_file.dll` (`crates/s3b_file`): đọc/ghi file `.sql` (dò encoding, đổi xuống dòng, kiểm file bị sửa ngoài). Chạy đồng bộ, không runtime, chỉ export hàm gọi và hàm free, không có `init`/`cancel`.
  - `crates/s3b_ffi`: phần FFI dùng chung (`call`/`free`, đóng gói JSON, mã lỗi chung), không export hàm C nào.
- Go load DLL **không dùng cgo** (`golang.org/x/sys/windows`, `CGO_ENABLED=0`), bằng đường dẫn tuyệt đối cạnh exe (`LOAD_LIBRARY_SEARCH_APPLICATION_DIR`). Lớp gọi DLL nằm trong `internal/modules/db`, do `go-backend` viết.
- Luồng: React → `callIPC` → binding Go → `modules/db` → `s3b_call` (JSON) → Rust. Frontend không biết Rust tồn tại.
- **Mọi việc với DB người dùng kết nối do Rust làm** (kết nối, chạy SQL/lệnh, tách câu, metadata/cây object, phân trang, chuyển kiểu dữ liệu, export/import, huỷ) để ưu tiên tối đa hiệu năng. `modules/db` của Go chỉ là interface: kiểm input, gửi request, map lỗi sang message, chuyển kết quả Rust trả về cho FE; không mở connection, không chạy hay phân tích SQL, không xử lý lại từng dòng dữ liệu. Thiếu khả năng nào thì thêm `method` bên Rust, không làm tạm ở Go. Ngoại lệ: DB nội bộ của app (xem mục Driver).
- Phân lớp Rust (4 lớp, sơ đồ và file trong `rust/README.md`): `ffi.rs` (chỉ hàm export; `block_on` + `catch_unwind`) → `dispatch.rs` (`route` theo `method`; `open`/`close`, lệnh khác qua `ask` gửi `Cmd` tới actor) → `drivers::actor::run<D: Driver>` (vòng lặp chung: huỷ, cursor, `set_running`, `after_command`) → `impl Driver` trong `drivers/<db>/actor.rs`. Toàn cục (runtime, registry `connId`/`id`, `CancelSignal`) ở `context.rs`; kiểu JSON trong `protocol`. Thêm lệnh mới theo mục "Thêm một lệnh mới" của `rust/README.md`.
- Comment Rust viết bằng **tiếng Việt**, cho người mới học Rust: mỗi file mở đầu bằng `//!` nói file làm gì và nằm ở đâu trong luồng Go → `ffi` → `dispatch` → driver; mọi struct/enum/fn có `///`; khái niệm Rust (ownership/borrow, lifetime, `Arc`/`Mutex`, `Result`/`?`, trait, async/await, `unsafe` kèm `// SAFETY:`, `catch_unwind`) giải thích ngắn ở chỗ dùng đầu tiên trong file, so với Go khi giúp dễ hiểu. Comment nói "vì sao", không đọc lại từng dòng code. File trong `rust/tests/unit/` được miễn `//!` (file nguồn đi kèm đã có).

## Hợp đồng FFI

- `s3b_db.dll` có 4 hàm export: `s3b_init`, `s3b_call(req_ptr, req_len, out_ptr*, out_len*)`, `s3b_cancel(id)`, `s3b_free(ptr, len)`. Payload JSON, field camelCase.
- Mọi hàm export bọc `catch_unwind`; Cargo profile `panic = "unwind"`. Không `unwrap`/`expect` ngoài test.
- Buffer do Rust cấp chỉ giải phóng qua `s3b_free`; Rust không giữ con trỏ của Go sau khi hàm trả về.
- Mỗi request đăng ký tín hiệu huỷ theo `id`. ctx Go bị huỷ → `s3b_cancel(id)`: huỷ future và, khi driver hỗ trợ, gửi lệnh huỷ lên server (ví dụ cancel token của PostgreSQL); Rust trả mã `cancelled` → Go trả `Result=false` im lặng.
- Lỗi từ Rust có mã ổn định; Go map sang message code dạng `DBE<NNN>` trong `modules/db/module.go`, đủ key 7 ngôn ngữ trong `ipcMessage.json`.

## Hiệu năng và bộ nhớ

Áp dụng cho mọi code Rust (`s3b_db.dll`, `s3b_file.dll`).

- **Ưu tiên hiệu năng tối đa và RAM thấp nhất.** Khi hai mục tiêu mâu thuẫn thì **giữ RAM thấp trước**; chỉ đổi thêm RAM khi không đạt mục tiêu thời gian và có số đo trước/sau chứng minh.
- RAM không được tăng theo kích thước kết quả hay file: xử lý dạng stream/theo trang, đọc/ghi file qua buffer cỡ cố định (`BufReader`/`BufWriter`), không đọc cả file hay cả kết quả vào RAM.
- Tránh cấp phát thừa: mượn (`&str`, `&[u8]`, `Cow`) thay vì `clone`/`to_string`; `with_capacity` khi biết trước cỡ; tái dùng buffer trong vòng lặp (`clear()` thay vì tạo mới); không tạo `Vec`/`String` trung gian chỉ để chuyển tiếp.
- Ghi JSON thẳng vào buffer đầu ra (serialize trực tiếp), không dựng `serde_json::Value` trung gian cho dữ liệu dòng.
- Giải phóng sớm: drop cursor, connection, buffer lớn ngay khi xong; cache/pool phải có giới hạn cỡ; buffer đã phình to sau một lần dùng lớn thì `shrink_to_fit` hoặc bỏ.
- Bộ nhớ trả qua FFI luôn được giải phóng bằng `s3b_free` của chính DLL đó, không giữ bản sao phía Rust sau khi trả.
- Thay đổi đường dữ liệu nóng (đọc dòng, export/import) phải kèm số đo thời gian và RAM đỉnh trước/sau.

## Driver

- **Ưu tiên hiệu năng tối đa.** Mục tiêu: `elapsedMs` của Rust cho trang 10.000 dòng (~2 MB JSON) **< 40 ms, nhắm < 20 ms**, đo bằng bản release, không chạy dưới debugger (debugger bật debug heap của Windows làm cấp phát chậm ~10 lần), với DB cài trên máy local (DB trong Docker Desktop có sàn mạng ~24 ms nên chỉ dùng để so sánh trước/sau). Thay đổi đường đọc dòng phải kèm số đo trước/sau và golden test giữ nguyên kết quả.
- Dùng driver **mức thấp nhất** của từng DB, không dùng lớp trừu tượng (sqlx...) cho đường đọc dòng: tự đọc dòng thô và chuyển thẳng sang chuỗi/JSON, cấp sẵn capacity, không cấp phát thừa mỗi ô. Không tự viết giao thức DB.

  | DB | Driver |
  | --- | --- |
  | SQLite | `libsqlite3-sys` (C API, bundled); `sqlx` chỉ còn cho mở connection và câu không trả dòng |
  | PostgreSQL | `tokio-postgres` |
  | MySQL / MariaDB | `mysql_async` |
  | SQL Server | `tiberius` |
  | MongoDB | `mongodb` (đọc BSON thô, ghi thẳng Extended JSON v2 **canonical** ở `drivers/mongodb/ejson.rs` để FE giữ kiểu Int32/Int64/Double/Date) |
  | Redis | `redis` |

- Một runtime `tokio` multi_thread duy nhất, tạo ở `s3b_init` (`context::init`); `ffi` chạy request bằng `block_on` ngay trên thread Go gọi, không tạo runtime mỗi lần gọi, không `block_on` lồng trong async; gọi C API chặn thread thì bọc `block_in_place`. Go chuyển nguyên JSON kết quả của Rust ra FE (model `models/db` có `MarshalJSON`, xem tag `wailsgen` ở `go.md` mục Lệnh), không decode lại.
- Mỗi tab một connection riêng; kết quả trả theo trang qua `cursorId`, không đọc cả kết quả vào RAM; export ghi thẳng ra file. Đóng cursor/connection khi đóng tab hoặc request bị huỷ.
- SQL Server: bỏ cursor lớn thì đóng TCP và nối lại; chỉ báo "connection was reset" khi phiên cũ đã đổi trạng thái (`USE`, `SET`, `#temp`, `EXECUTE AS`, `sp_*`, `BEGIN TRAN`/`DISTRIBUTED`), phiên sạch nối lại im lặng. TLS `disable` dùng `EncryptionLevel::Off` + `trust_cert()` (dữ liệu không mã hoá, bước đăng nhập vẫn mã hoá).
- Không log password, connection string chứa secret hay dữ liệu truy vấn; credential chỉ giữ trong RAM, xoá khi đóng kết nối. SQLite của app (profile, setting) vẫn ở Go `modernc.org/sqlite`.

## Lệnh (chạy trong `rust/`)

Kiểm tra toàn bộ (fmt, clippy, build DLL, test, cùng kiểm tĩnh FFI an toàn và file Rust đổi có test) chạy bằng `s3b-check verify --only rust` ở gốc repo (thêm `--require-db` khi Docker test-env đang chạy), xem mục "Chạy lệnh và đọc output" của `docs/conventions/testing.md`. Các lệnh dưới đây là đúng lệnh tool chạy, chỉ dùng khi lặp hẹp (một lỗi clippy, một file test).

- Format: `cargo fmt` (tool chỉ `--check`). Lint: `cargo clippy --target x86_64-pc-windows-msvc --all-targets -- -D warnings`.
- Build: `cargo build --release --target x86_64-pc-windows-msvc` (task `common:build:dll` chạy trước build Go — `build:native` là task build Go có sẵn, copy DLL cạnh exe, vào bản portable và NSIS).
- Test: `cargo test --target x86_64-pc-windows-msvc` cho protocol, dispatch và driver (SQLite dùng file DB tạm), do `rust-tester` viết và **có commit** (khác test Go tạm). Lặp hẹp: `cargo test --target x86_64-pc-windows-msvc -p <crate> --test <file> <tên test>` (ví dụ `-p s3b_db --test mongo`).
  - Unit test cần hàm private đặt ở `rust/tests/unit/<cây src>.rs`, nối vào cuối file nguồn bằng `#[cfg(test)] #[path = "<tương đối thư mục chứa file src>/tests/unit/<cây src>.rs"] mod tests;` (`#[path]` tính từ thư mục chứa file nguồn). Không tạo `tests/unit/main.rs` (cargo sẽ biến nó thành target riêng). Test qua hàm export đặt ở `rust/tests/*.rs`.
  - Test cần DB mạng chạy với `test-env/docker-compose.yml` (một lệnh `sh test-env/scripts/test-env.sh up`: sinh cert nếu chưa có rồi bật mọi container); không có server thì tự skip qua `skip_or_fail`. `S3B_REQUIRE_DB=1` biến skip thành fail: verifier luôn đặt biến này khi Docker chạy, và số test bị skip không được tính là PASS.
