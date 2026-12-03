# Plan SP-20/sql_file_native (R5f)

- Yêu cầu: R5f (= R5 của `requirement.md`), phần Rust và đóng gói: Cargo workspace, crate FFI dùng chung `s3b_ffi`, DLL `s3b_file.dll`, build/NSIS/portable có thêm DLL.
- Hợp đồng dùng: `plan.md` §11.4.1 (JSON `s3b_file` ↔ Go, mã lỗi). Không chép lại.
- Quyết định liên quan: `plan.md` §11.3 D1–D7, D24, D25, D31. Câu hỏi liên quan: Q37=A, Q38=A (cửa sổ dò 1 MiB, D6).
- Tách từ `origin/SP-20/release`. Không có task frontend, không sinh bindings, không có code Go.
- Lệnh Rust chạy trong `rust/`, đầu lệnh thêm `export PATH="$HOME/.cargo/bin:$PATH";` (memory 2026-11-17).

## Task native (rust-native)

### N5: Cargo workspace và crate `s3b_ffi`, `s3b_db` dùng lại (R5f)
- **Mục tiêu**: tách phần FFI chung (`s3b_call`/`s3b_free` thân hàm, `catch_unwind`, đóng gói JSON, parse params) thành crate `s3b_ffi` trong Cargo workspace và cho `s3b_db.dll` dùng lại, không đổi hành vi `s3b_db.dll` (R5f dòng "Chia lớp").
- **File**:
  - `rust/Cargo.toml` (sửa)
  - `rust/Cargo.lock` (sửa, do cargo cập nhật)
  - `rust/crates/s3b_ffi/Cargo.toml` (tạo)
  - `rust/crates/s3b_ffi/src/lib.rs` (tạo)
  - `rust/src/ffi.rs` (sửa)
  - `rust/src/protocol/mod.rs` (sửa)
  - `rust/src/dispatch.rs` (sửa)
- **Bước thực hiện**:
  1. `rust/Cargo.toml`: thêm mục `[workspace]` với `members = ["crates/s3b_ffi"]` và `default-members = [".", "crates/s3b_ffi"]` (thiếu `default-members` thì `cargo build/test/clippy` ở `rust/` chỉ chạy package gốc). Thêm vào `[dependencies]`: `s3b_ffi = { path = "crates/s3b_ffi" }`. Giữ nguyên `[package]`, `[lib]`, `[profile.release] panic = "unwind"`, `[features]`, `[dev-dependencies]`, `[[example]]`.
  2. `rust/crates/s3b_ffi/Cargo.toml`: `[package] name = "s3b_ffi"`, `version = "0.1.0"`, `edition = "2024"`, `publish = false`; `[lib] crate-type = ["rlib"]`; `[dependencies]` `serde = { version = "1.0.229", features = ["derive"] }`, `serde_json = { version = "1.0.154", features = ["raw_value"] }` (cùng version với `rust/Cargo.toml`). Không thêm dependency khác.
  3. `rust/crates/s3b_ffi/src/lib.rs`: `//!` mô tả crate (dùng chung cho `s3b_db.dll` và `s3b_file.dll`, nằm giữa hàm C export của từng DLL và `dispatch` của DLL đó). Nội dung, chuyển **nguyên văn** từ code cũ (đổi tên kiểu như ghi):
     - Hằng `pub const OK: i32 = 0;`, `pub const ERR_ARG: i32 = 1;`, `pub const ERR_PANIC: i32 = -1;` (từ ffi.rs:18-25; `ERR_INIT` ở lại `s3b_db`).
     - Hằng `pub const INVALID_REQUEST: &str = "invalidRequest";`, `pub const INTERNAL: &str = "internal";` (từ protocol/mod.rs:14, 21).
     - `pub struct ApiError { pub code: &'static str, pub message: String }` derive `Debug, Clone, Serialize, PartialEq, Eq`, `impl ApiError { pub fn new(..), pub fn internal(..) }` (từ `DbError`, protocol/mod.rs:24-47).
     - `pub type ApiResult<T> = Result<T, ApiError>;` (từ `DbResult`).
     - `pub struct Request<'a>` (protocol/mod.rs:52-64), `pub fn ok_response<T: Serialize>(result: &T) -> Vec<u8>`, `pub fn error_response(err: &ApiError) -> Vec<u8>` (protocol/mod.rs:66-94).
     - `pub fn parse_params<T: DeserializeOwned>(raw: Option<&RawValue>) -> ApiResult<T>`, `pub fn missing_field(msg: &str) -> Option<&str>` (dispatch.rs:17-52, giữ comment về không lộ `password`).
     - `pub unsafe fn call(req_ptr: *const u8, req_len: usize, out_ptr: *mut *mut u8, out_len: *mut usize, handler: fn(Vec<u8>) -> Vec<u8>) -> i32`: thân là thân `s3b_call` cũ (ffi.rs:53-73), chỉ thay `dispatch::call(req)` bằng `handler(req)`. Doc `# Safety` như ffi.rs:44-45.
     - `pub unsafe fn free(ptr: *mut u8, len: usize)`: thân `s3b_free` cũ (ffi.rs:88-94), doc `# Safety` như ffi.rs:84-85.
     - Không đặt `#[unsafe(no_mangle)]` hay `extern "C"` trong crate này (export do từng DLL giữ). Comment tiếng Việt theo `docs/conventions/rust.md` (giải thích `fn` pointer làm tham số, `unsafe fn`, `// SAFETY:` mỗi khối `unsafe`).
  4. `rust/src/ffi.rs`: giữ đúng 4 hàm, tên và chữ ký C. `s3b_init` và `s3b_cancel` giữ thân; `OK`, `ERR_PANIC` lấy từ `s3b_ffi`, `ERR_INIT` giữ hằng cục bộ. `s3b_call` thân thành một lời gọi `unsafe { s3b_ffi::call(req_ptr, req_len, out_ptr, out_len, dispatch::call) }` kèm `// SAFETY:` (caller của `s3b_call` có cùng hợp đồng con trỏ). `s3b_free` thành `unsafe { s3b_ffi::free(ptr, len) }`. Bỏ import `ptr`, `slice` không còn dùng. Sửa `//!` đầu file: phần chung nằm ở `s3b_ffi`.
  5. `rust/src/protocol/mod.rs`: xoá định nghĩa `INVALID_REQUEST`, `INTERNAL`, `DbError` (+ `impl`), `DbResult`, `Request`, `ok_response`, `error_response` (dòng 14, 21, 24-94); thêm `pub use s3b_ffi::{ApiError as DbError, ApiResult as DbResult, INTERNAL, INVALID_REQUEST, Request, error_response, ok_response};` để mọi đường dẫn cũ (`crate::protocol::DbError`, `s3b_db::protocol::{DbError, error_response, ok_response}`) không đổi. Giữ các hằng mã lỗi DB khác (`OPEN_FAILED`...`CANCELLED`) và mọi kiểu `*Params`/`*Result`. Bỏ import không còn dùng.
  6. `rust/src/dispatch.rs`: xoá `parse_params`, `missing_field` (dòng 17-52); thêm `use s3b_ffi::parse_params;` và `#[cfg(test)] use s3b_ffi::missing_field;` (comment: unit test cũ `rust/tests/unit/dispatch.rs` gọi qua `use super::*`). Bỏ import `DeserializeOwned`, `RawValue` nếu không còn dùng.
  7. Chạy `cargo fmt`, `cargo clippy --target x86_64-pc-windows-msvc --all-targets -- -D warnings`, `cargo test` (không Docker) trong `rust/`.
- **Dùng lại**: toàn bộ code chuyển từ `rust/src/ffi.rs:18-95`, `rust/src/protocol/mod.rs:13-94`, `rust/src/dispatch.rs:17-52` (không viết lại).
- **Hiệu năng**: không đổi đường nóng; `s3b_call` thêm một lời gọi hàm qua `fn` pointer (không cấp phát thêm). Không đo lại `elapsedMs`.
- **Hành vi cũ phải giữ**: mã trả về `s3b_call` (0/1/-1), JSON response thành công/lỗi giữ nguyên byte, `s3b_init` gọi hai lần trả 0, gọi trước init trả lỗi `internal: library is not initialized`, `s3b_cancel` theo id, mọi test cũ — RG-N5-01, RG-N5-02, RG-N5-03, RG-N5-04, RG-N5-05.
- **Không được làm**: không đổi tên crate `s3b_db`, không dời `rust/src`, `rust/tests`, `rust/examples`; không sửa `rust/src/drivers/**`, `registry.rs`, `runtime.rs`, `lib.rs` (trừ khi `clippy` buộc); không sửa file test cũ trong `rust/tests/**`; không thêm `[workspace.dependencies]`; không thêm mimalloc/tokio vào `s3b_ffi`; không viết test (việc của `rust-tester`).
- **Phụ thuộc**: không.
- **Tiêu chí xong**: `cargo build --release --target x86_64-pc-windows-msvc` trong `rust/` → có `rust/target/x86_64-pc-windows-msvc/release/s3b_db.dll`; `cargo test` (không Docker) và `cargo clippy ... -D warnings` exit 0; `git diff rust/tests rust/examples` rỗng.

### N6: Crate `s3b_file` (`s3b_file.dll`) (R5f)
- **Mục tiêu**: DLL `s3b_file.dll` đọc file `.sql` ≤ 10 MB, dò encoding, giải mã/mã hoá, chuẩn hoá xuống dòng, kiểm file bị sửa ngoài, ghi file và kiểm file còn tồn tại, theo hợp đồng `plan.md` §11.4.1 (R5f dòng "Encoding", "File bị sửa bên ngoài", "Chia lớp").
- **File**:
  - `rust/Cargo.toml` (sửa)
  - `rust/Cargo.lock` (sửa, do cargo cập nhật)
  - `rust/crates/s3b_file/Cargo.toml` (tạo)
  - `rust/crates/s3b_file/src/lib.rs` (tạo)
  - `rust/crates/s3b_file/src/ffi.rs` (tạo)
  - `rust/crates/s3b_file/src/dispatch.rs` (tạo)
  - `rust/crates/s3b_file/src/protocol.rs` (tạo)
  - `rust/crates/s3b_file/src/text.rs` (tạo)
  - `rust/crates/s3b_file/src/file_io.rs` (tạo)
- **Bước thực hiện**:
  1. `rust/Cargo.toml`: thêm `"crates/s3b_file"` vào `members` và `default-members` của `[workspace]` (sau `crates/s3b_ffi`).
  2. `rust/crates/s3b_file/Cargo.toml`: `[package] name = "s3b_file"`, `version = "0.1.0"`, `edition = "2024"`, `publish = false`; `[lib] name = "s3b_file"`, `crate-type = ["cdylib", "rlib"]` (rlib để `cargo test` gọi được); `[dependencies]`: `s3b_ffi = { path = "../s3b_ffi" }`, `serde` (cùng version, feature `derive`), `serde_json` (cùng version), `encoding_rs = "0.8"`, `chardetng = "0.1"`. Không tokio, không mimalloc, không driver DB, không dev-dependency (thư mục tạm dùng `std::env::temp_dir()`).
  3. `src/lib.rs`: `//!` mô tả DLL và luồng Go → `ffi` → `dispatch` → `file_io`/`text`; `pub mod dispatch; pub mod ffi; pub mod file_io; pub mod protocol; pub mod text;`. Không `#[global_allocator]` (D4).
  4. `src/ffi.rs`: đúng 2 hàm `#[unsafe(no_mangle)] pub unsafe extern "C" fn s3b_call(req_ptr: *const u8, req_len: usize, out_ptr: *mut *mut u8, out_len: *mut usize) -> i32` (một dòng `s3b_ffi::call(.., dispatch::call)`) và `#[unsafe(no_mangle)] pub unsafe extern "C" fn s3b_free(ptr: *mut u8, len: usize)` (một dòng `s3b_ffi::free`), doc `# Safety` và `// SAFETY:`.
  5. `src/protocol.rs`:
     - `pub use s3b_ffi::{ApiError, ApiResult, INTERNAL, INVALID_REQUEST};`
     - Hằng mã lỗi: `FILE_NOT_FOUND = "fileNotFound"`, `ACCESS_DENIED = "accessDenied"`, `NOT_A_FILE = "notAFile"`, `FILE_TOO_LARGE = "fileTooLarge"`, `IO_ERROR = "ioError"`.
     - `pub const MAX_READ_BYTES: u64 = 10 * 1024 * 1024;` (D31).
     - `#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)] #[serde(rename_all = "lowercase")] pub enum Eol { Lf, Crlf }`.
     - `#[derive(Deserialize)] #[serde(rename_all = "camelCase")] pub struct ReadFileParams { pub path: String, #[serde(default)] pub encoding: Option<String> }`.
     - `#[derive(Serialize)] #[serde(rename_all = "camelCase")] pub struct ReadFileResult { pub content: String, pub encoding: &'static str, pub bom: bool, pub eol: Eol, pub malformed: bool, pub stamp: String }`.
     - `#[derive(Deserialize)] #[serde(rename_all = "camelCase")] pub struct WriteFileParams { pub path: String, pub content: String, pub encoding: String, pub bom: bool, pub eol: Eol, #[serde(default)] pub expected_stamp: Option<String>, #[serde(default)] pub force: bool }`.
     - `#[derive(Serialize, Debug, PartialEq, Eq)] #[serde(tag = "status", rename_all = "camelCase")] pub enum WriteFileResult { Saved { stamp: String }, Conflict { reason: ConflictReason }, Unmappable { char: String, line: usize } }`; `#[serde(rename_all = "lowercase")] pub enum ConflictReason { Modified, Deleted }`.
     - `#[derive(Deserialize)] pub struct StatFilesParams { pub paths: Vec<String> }`; `#[derive(Serialize)] pub struct FileStat { pub path: String, pub exists: bool }`; `#[derive(Serialize)] pub struct StatFilesResult { pub files: Vec<FileStat> }`.
  6. `src/text.rs` (thuần, không I/O):
     - `pub fn encoding_for(label: &str) -> ApiResult<&'static Encoding>`: `Encoding::for_label(label.as_bytes())`; `None` → `invalidRequest` "unknown encoding"; encoding có `output_encoding() != encoding` mà không phải `UTF_16LE`/`UTF_16BE` → `invalidRequest` "encoding cannot be written".
     - `pub struct Decoded { pub content: String, pub encoding: &'static Encoding, pub bom: bool, pub eol: Eol, pub malformed: bool }`.
     - `pub fn decode(bytes: &[u8], label: Option<&str>) -> ApiResult<Decoded>`: `label = None`: `Encoding::for_bom(bytes)` có → (encoding, độ dài BOM), `bom=true`; không thì `std::str::from_utf8` thành công → `UTF_8`, `bom=false`; không thì `detect_encoding(bytes)`, `bom=false` (Q37=A: dùng kết quả kể cả ngoài 9 encoding).
     - (Q38=A, sửa sau review vòng 1 P1) `fn detect_encoding(bytes: &[u8]) -> &'static Encoding` (private, có `///` nêu lý do: dò cả file 10 MB ~500 ms, 1 MiB đủ phân biệt; cửa sổ bắt đầu ở dòng có chữ thật) và hằng `const DETECT_WINDOW: usize = 1 << 20;` trong `text.rs`. Tên `detect_encoding` (không dùng `detect`) vì `tests/unit/text.rs` đã có helper `fn detect` qua `use super::*`. Thân theo thứ tự:
       1. `first` = vị trí byte đầu tiên thoả `b >= 0x80 || b == 0x1B` (`iter().position`), không có thì `0`.
       2. `floor = first.saturating_sub(4096)`; `start` = vị trí ngay sau `\n` cuối cùng trong `bytes[floor..first]` (`rposition`, cộng `floor + 1`); không có `\n` trong khoảng đó: `start = 0` nếu `floor == 0`, ngược lại `start = first`.
       3. `end = bytes.len().min(start + DETECT_WINDOW)`.
       4. `EncodingDetector::new()`, `feed(&bytes[start..end], end == bytes.len())`, trả `guess(None, false)`.
       Giải mã (`decode_without_bom_handling`) vẫn chạy trên cả `bytes[bom_len..]`, chỉ việc dò dùng cửa sổ. Cắt cửa sổ giữa ký tự nhiều byte với `last=false` là hợp lệ (`chardetng` nhận theo luồng). `label = Some`: `encoding_for(label)` (chỉ cần decode được: `for_label` ra `None` mới lỗi), đầu `bytes` trùng BOM của chính encoding đó (UTF-8 `EF BB BF`, UTF-16LE `FF FE`, UTF-16BE `FE FF`) thì bỏ và `bom=true`, ngược lại `bom=false`. Giải mã phần sau BOM bằng `decode_without_bom_handling` → `(text, had_errors)`, `malformed = had_errors`. Chuẩn hoá xuống dòng bằng `normalize_eol`.
     - `pub fn normalize_eol(text: &str) -> (String, Eol)`: tìm lần xuống dòng đầu tiên: `\r\n` → `Crlf`; `\n` hoặc `\r` đơn → `Lf`; không có → `Crlf` (D25). Trả chuỗi đã đổi mọi `\r\n` và `\r` đơn thành `\n` (một lượt quét, cấp sẵn capacity bằng `text.len()`).
     - `pub enum Encoded { Bytes(Vec<u8>), Unmappable { ch: char, line: usize } }`.
     - `pub fn encode(content: &str, label: &str, bom: bool, eol: Eol) -> ApiResult<Encoded>`: `encoding_for(label)?` → `normalize_eol(content).0` → `Eol::Crlf` thì đổi `\n` thành `\r\n` → UTF-8: lấy bytes; UTF-16LE/BE: `encode_utf16()` ghép từng `u16` theo thứ tự byte; còn lại: `new_encoder()` + `encode_from_utf8_without_replacement` (buffer cấp theo `max_buffer_length_from_utf8_without_replacement`, lặp khi `OutputFull`); gặp `EncoderResult::Unmappable(ch)` → vị trí ký tự = số byte đã đọc − `ch.len_utf8()`, `line` = số `\n` trước vị trí đó + 1 → `Encoded::Unmappable`. `bom=true` và encoding là UTF-8/UTF-16LE/UTF-16BE thì chèn BOM vào đầu; encoding khác bỏ qua `bom`.
  7. `src/file_io.rs`:
     - `fn io_error(e: &std::io::Error) -> ApiError`: `NotFound` → `fileNotFound`; `PermissionDenied` → `accessDenied`; khác → `ioError`; `message` = `e.to_string()` (không chứa nội dung file).
     - `fn stamp(meta: &std::fs::Metadata) -> String`: `format!("{}:{}", <nanos của modified() kể từ UNIX_EPOCH, lỗi thì 0>, meta.len())`.
     - `pub fn read_file(p: ReadFileParams) -> ApiResult<ReadFileResult>`: `fs::metadata(&p.path)` (lỗi → `io_error`); `!meta.is_file()` → `notAFile`; `meta.len() > MAX_READ_BYTES` → `fileTooLarge` (message ghi kích thước); `File::open` rồi `f.take(MAX_READ_BYTES + 1).read_to_end(&mut bytes)` vào `Vec::with_capacity(meta.len() as usize)` (lỗi → `io_error`); (sửa sau review vòng 1 B1) `bytes.len() as u64 > MAX_READ_BYTES` (file bị ghi thêm giữa `metadata` và lúc đọc) → `fileTooLarge` với message cùng dạng nhánh `metadata`: `format!("file is more than {MAX_READ_BYTES} bytes")` (không biết kích thước thật vì đã dừng đọc); `text::decode(&bytes, p.encoding.as_deref())?`; trả `ReadFileResult { encoding: decoded.encoding.name(), stamp: stamp(&meta), .. }`. Kiểm `metadata` trước `File::open` vì Windows mở thư mục bằng `File::open` báo `PermissionDenied`.
     - `pub fn write_file(p: WriteFileParams) -> ApiResult<WriteFileResult>`: (a) `text::encode(&p.content, &p.encoding, p.bom, p.eol)?`; `Unmappable` → trả `WriteFileResult::Unmappable { char: ch.to_string(), line }` ngay, **không chạm đĩa**. (b) `let current = fs::metadata(&p.path)`; `Ok(meta)` mà `!meta.is_file()` → `notAFile`. (c) `!p.force` và `p.expected_stamp = Some(s)`: `current` lỗi `NotFound` → `Conflict { reason: Deleted }`; `Ok(meta)` mà `stamp(&meta) != s` → `Conflict { reason: Modified }`. (d) `fs::write(&p.path, bytes)` (lỗi → `io_error`; không ghi file tạm rồi rename, D7). (e) `fs::metadata` lại → `Saved { stamp }`.
     - `pub fn stat_files(p: StatFilesParams) -> StatFilesResult`: mỗi đường dẫn `fs::metadata(path).is_ok_and(|m| m.is_file())`, giữ thứ tự.
  8. `src/dispatch.rs`: `pub fn call(req: Vec<u8>) -> Vec<u8>` (đồng bộ): `serde_json::from_slice::<Request>(&req)` lỗi → `error_response(invalidRequest "invalid request: {e}")` (như `s3b_db`); `route`: `"readFile"` → `parse_params::<ReadFileParams>` → `file_io::read_file` → `ok_response`; `"writeFile"` → `write_file`; `"statFiles"` → `stat_files`; method khác → `invalidRequest` "unknown method". Mọi `Err` → `error_response`.
  9. `cargo fmt`, `cargo clippy --target x86_64-pc-windows-msvc --all-targets -- -D warnings`, `cargo build --release --target x86_64-pc-windows-msvc` (ra `s3b_file.dll`).
  10. (Sửa sau review vòng 1, low) trong `src/text.rs`:
     - Q1: `///` của `encoding_for` sửa thành: nhãn lạ hoặc nhãn trỏ tới `replacement` (chỉ giải mã được, ví dụ `iso-2022-kr`) bị từ chối; UTF-16 tự mã hoá nên cho qua. Bỏ chữ "ISO-2022-JP" (có encoder trong `encoding_rs`).
     - C1: thêm `/// Tra encoding theo nhãn cho việc đọc: chỉ nhãn lạ mới lỗi.` cho `fn lookup`.
     - Q2: giữ vòng lặp `OutputFull` của `encode`, thêm comment một dòng: phòng thủ, buffer cấp theo cận trên nên thường chỉ một lượt.
     Không đổi hành vi khác của `encode`/`decode`.
- **Dùng lại**: `s3b_ffi::{call, free, Request, ApiError, ApiResult, ok_response, error_response, parse_params}` (N5); `encoding_rs` (đã có trong `Cargo.lock`, gián tiếp), `chardetng` (mới, theo yêu cầu R5).
- **Hiệu năng**: file ≤ 10 MB đọc một lần vào RAM (cấp sẵn capacity), dò trên cửa sổ ≤ 1 MiB (Q38=A) và giải mã một lượt; `normalize_eol` một lượt; không copy thừa ngoài chuỗi kết quả. Mục tiêu đo ở bản release: `readFile` 10 MB Shift_JIS tự dò ≤ 200 ms (trước Q38: 433–499 ms; ước sau Q38 ~100–130 ms), `writeFile` 10 MB Shift_JIS ≤ 300 ms (đo bằng test perf `#[ignore]`, RT-N6); vượt thì ghi số vào log và báo planner, không tối ưu ngoài plan.
- **Hành vi cũ phải giữ**: không có (crate mới); không làm hỏng `s3b_db` — RG-N5-04, RG-N5-05.
- **Không được làm**: không thêm `s3b_init`, `s3b_cancel`, tokio, mimalloc, thread; không đọc file > 10 MB; không ghi file khi `unmappable` hoặc `conflict`; không log/đưa nội dung file vào `message`; không sửa `rust/src/**` của `s3b_db`; không viết test (việc của `rust-tester`).
- **Phụ thuộc**: N5.
- **Tiêu chí xong**: build release ra `rust/target/x86_64-pc-windows-msvc/release/s3b_file.dll`; gọi `s3b_call` với `{"id":1,"method":"readFile","params":{"path":"<file UTF-8 có BOM>"}}` → `{"ok":true,"result":{"content":..,"encoding":"UTF-8","bom":true,"eol":..,"malformed":false,"stamp":..}}`; `clippy -D warnings` exit 0; (sau Q38) `cargo test --release -p s3b_file --test perf -- --ignored --nocapture` 3 lần → `readFile (auto detect)` ≤ 200 ms mỗi lần, `encoding Shift_JIS`; `rg -n "feed\(bytes, true\)" rust/crates/s3b_file/src` rỗng.

## Task backend (go-backend)

### B11: Đóng gói `s3b_file.dll` vào build, portable và NSIS (R5f)
- **Mục tiêu**: bản build dev, portable và installer NSIS có `s3b_file.dll` cạnh exe như `s3b_db.dll` (R5f dòng "Bản build, NSIS và bản portable đóng gói thêm `s3b_file.dll`").
- **File**:
  - `build/Taskfile.yml` (sửa)
  - `build/windows/Taskfile.yml` (sửa)
  - `build/windows/nsis/project.nsi` (sửa)
- **Bước thực hiện**:
  1. `build/Taskfile.yml` task `build:dll` (171-187): `summary` → "Builds the Rust native libraries (s3b_db.dll, s3b_file.dll) and copies them next to the exe"; `sources` thêm `rust/crates/**/Cargo.toml` và `rust/crates/**/*.rs`; `generates` thêm `rust/target/x86_64-pc-windows-msvc/release/s3b_file.dll`; `cmds` giữ nguyên (`default-members` của workspace build cả ba crate).
  2. `build/Taskfile.yml` task `copy:dll` (189-200): `summary` → "Copies s3b_db.dll and s3b_file.dll into OUT_DIR (default BIN_DIR)"; `sources` và `generates` liệt kê cả hai DLL; lệnh PowerShell chép cả hai trong một lệnh (`foreach ($n in 's3b_db.dll','s3b_file.dll') { Copy-Item -Force "rust/target/x86_64-pc-windows-msvc/release/$n" "<OUT_DIR>/$n" -ErrorAction Stop }` bên trong `try`), thông báo lỗi `'s3b_db.dll or s3b_file.dll is in use. Stop the running app, then build again.'`, giữ `New-Item` tạo thư mục và `platforms: [windows]`.
  3. `build/windows/Taskfile.yml` (dòng 182-184): ở cả hai nhánh `makensis` thêm `-DARG_FILE_DLL="{{.ROOT_DIR}}\{{.BIN_DIR}}\s3b_file.dll"` (nhánh windows) và `-DARG_FILE_DLL="{{.ROOT_DIR}}/{{.BIN_DIR}}/s3b_file.dll"` (nhánh còn lại), đặt ngay sau `-DARG_DB_DLL=...`.
  4. `build/windows/nsis/project.nsi`: thêm dòng `File "${ARG_FILE_DLL}"` ngay sau `File "${ARG_DB_DLL}"` (dòng 127). Uninstaller không cần sửa (`RMDir /r $INSTDIR`).
  5. Chạy `go tool wails3 task windows:build` (app dev phải tắt; `common:build:dll` chỉ build vào `rust/target`, `copy:dll` là `internal` và chỉ chạy qua `windows:build`/`build:portable`/`package`) và kiểm `build/bin` có cả hai DLL. Không xoá file trong `build/bin`.
- **Dùng lại**: task `build:dll`, `copy:dll`, NSIS define `ARG_DB_DLL` sẵn có.
- **Hiệu năng**: không chạm đường nóng.
- **Hành vi cũ phải giữ**: `s3b_db.dll` vẫn được build, chép vào `build/bin`, bản portable và installer — RG-B11-01.
- **Không được làm**: không sửa `.github/workflows/**` (đi qua task `windows:package` nên tự có DLL mới), không sửa `build/config.yml`, không đổi tên `s3b_db.dll`, không sửa code Go/FE.
- **Phụ thuộc**: N6.
- **Tiêu chí xong**: `go tool wails3 task windows:build` → `build/bin/s3b_db.dll` và `build/bin/s3b_file.dll` tồn tại; chạy lại `go tool wails3 task common:build:dll` khi không đổi Rust → task báo up to date; `git diff build/` chỉ chạm 3 file trên.
- Cần sinh lại bindings: không | sqlc: không

## Task frontend (react-frontend)
Không có.

## Test

### Case mới
| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|
| N5 | rust-tester | `rust/crates/s3b_ffi/tests/unit/lib.rs` (nối từ `src/lib.rs` bằng `#[cfg(test)] #[path = "../tests/unit/lib.rs"] mod tests;`) | `call` với `req_ptr`/`out_ptr`/`out_len` null → `ERR_ARG`, handler không được gọi; handler echo → `OK`, `out` đúng byte, `free` không panic; handler `panic!` → `ERR_PANIC`, `out_ptr` giữ null; `req_len = 0` → handler nhận `Vec` rỗng; `free(null, 0)` không panic; `ok_response(&json!({"a":1}))` = `{"ok":true,"result":{"a":1}}`; `error_response(&ApiError::new("x","y"))` = `{"ok":false,"error":{"code":"x","message":"y"}}`; `parse_params::<T>(None)` → `invalidRequest` "missing params"; params sai kiểu chứa giá trị bí mật → message không chứa giá trị; `missing_field` các dạng như `rust/tests/unit/dispatch.rs` |
| N6 | rust-tester | `rust/crates/s3b_file/tests/unit/text.rs` (nối từ `src/text.rs`, `#[path = "../tests/unit/text.rs"]`) | dò tự động: UTF-8 không BOM (tiếng Việt) → `UTF-8`, `bom=false`; UTF-8 BOM → `bom=true`, nội dung không có U+FEFF; UTF-16LE/BE có BOM → đúng tên, `bom=true`; Shift_JIS, EUC-JP (tiếng Nhật), GBK (giản thể), Big5 (phồn thể), windows-1252 (tiếng Đức/Pháp) mẫu ≥ 200 byte → đúng tên; windows-1258 (tiếng Việt): assert giải mã với nhãn `windows-1258` đúng nội dung, kết quả tự dò chỉ in `eprintln!` (rủi ro 55); nhãn chỉ định trùng BOM → bỏ BOM; nhãn `windows-1252` trên file UTF-8 BOM → `bom=false`, nội dung bắt đầu bằng `ï»¿`; byte lỗi với nhãn `UTF-8` → `malformed=true`; `normalize_eol`: `"a\r\nb\nc"` → `("a\nb\nc", Crlf)`, `"a\nb\r\n"` → `Lf`, `"a\rb"` → `("a\nb", Lf)`, `"abc"` → `Crlf`, `""` → `Crlf`; `encode` mỗi encoding trong 9 encoding: mã hoá rồi giải mã ra lại đúng nội dung; `Crlf` không tạo `\r\r\n` khi nội dung đã có `\r\n`; emoji ở dòng 3 với `Shift_JIS` → `Unmappable { ch: '😀', line: 3 }`; `bom=true` với UTF-16LE → đầu `FF FE`, với `Shift_JIS` → không có BOM; nhãn `foo` → `invalidRequest`; nhãn `replacement` → `invalidRequest`; (Q2, review vòng 1) đổi tên test `encode_large_input_exercises_output_growth` thành `encode_large_input_in_shift_jis`, giữ nguyên thân và assert |
| N6 (Q38) | rust-tester | `rust/crates/s3b_file/tests/unit/text.rs`: `decode(.., None)` và `detect_encoding` (private, gọi được qua `use super::*`; helper `detect` sẵn có của file test giữ nguyên) | (a) `decode`: 1 100 000 byte ASCII chia dòng (`"SELECT 1;\n"` lặp) rồi đoạn Shift_JIS tiếng Nhật ≥ 200 byte → `encoding = Shift_JIS`, nội dung giải mã đúng cả phần ASCII lẫn phần Nhật; (b) `decode`: chuỗi Shift_JIS tiếng Nhật ~3 MiB (non-ASCII từ đầu, cửa sổ cắt giữa file) → `Shift_JIS`, nội dung giải mã đúng tới cuối file (giải mã cả file, không chỉ cửa sổ); (c) `detect_encoding`: 1 100 000 byte ASCII chia dòng rồi đoạn ISO-2022-JP (`ISO_2022_JP.encode("日本語のテキスト")` lặp ≥ 200 byte) → `ISO_2022_JP`; (d) `decode(.., None)` cùng dữ liệu (c) → `UTF-8` (dữ liệu toàn 7-bit là UTF-8 hợp lệ, thứ tự D6 không đổi); (e) `detect_encoding`: một dòng ASCII không có `\n` dài 1 100 000 byte rồi đoạn Shift_JIS ≥ 200 byte → `Shift_JIS` (lùi tìm đầu dòng giới hạn 4 096 byte); (f) các case dò 9 encoding sẵn có giữ nguyên, phải pass |
| N6 (B1) | rust-tester | `rust/crates/s3b_file/tests/unit/file_io.rs` | không thêm case (không dựng được file lớn lên giữa `metadata` và lúc đọc); `read_over_limit_is_file_too_large_and_exact_limit_reads` giữ nguyên, phải pass |
| N6 | rust-tester | `rust/crates/s3b_file/tests/unit/file_io.rs` (nối từ `src/file_io.rs`) | thư mục tạm riêng mỗi test dưới `std::env::temp_dir()`: đọc file không có → `fileNotFound`; đọc thư mục → `notAFile`; file 10 485 761 byte (`set_len`) → `fileTooLarge`; file đúng 10 485 760 byte → đọc được; ghi mới → `Saved`, `stamp` khác `stamp` cũ khi kích thước đổi; ghi với `expectedStamp` cũ sau khi file bị ghi thêm byte → `Conflict{Modified}`, nội dung trên đĩa không đổi; file bị xoá → `Conflict{Deleted}`; `force=true` → `Saved` bất kể stamp; `Unmappable` → byte trên đĩa không đổi; ghi vào thư mục cha không có → `fileNotFound`; ghi file chỉ đọc → `accessDenied`; ghi vào đường dẫn là thư mục → `notAFile`; `stat_files` lẫn có/không/thư mục → đúng thứ tự, thư mục `exists=false`; dọn thư mục tạm cuối test |
| N6 | rust-tester | `rust/crates/s3b_file/tests/ffi.rs` (qua `s3b_call`/`s3b_free` export) | `readFile` → JSON có đúng 6 key camelCase như `plan.md` §11.4.1; `writeFile` 3 dạng `status` đúng JSON; `statFiles` đúng JSON; method lạ → `{"ok":false,"error":{"code":"invalidRequest",..}}`; JSON hỏng → `invalidRequest`; con trỏ null → mã 1 |
| N6 | rust-tester | `rust/crates/s3b_file/tests/perf.rs` (`#[ignore]`) | sinh file Shift_JIS 10 MB, đo `read_file` tự dò và `write_file`, in `elapsed ms` bằng `eprintln!` (chạy `cargo test --release -p s3b_file --test perf -- --ignored --nocapture`); (Q38) thêm `assert_eq!(d.encoding, "Shift_JIS")` sau `read_file`; chạy 3 lần, ghi số vào log (mục tiêu `readFile` ≤ 200 ms, `writeFile` ≤ 300 ms) |
| B11 | verifier | task build | xem Checklist verifier |

### Test hồi quy
| Mã | Tester | Đối tượng (qua nơi gọi) | Chuẩn bị | Thao tác (hành vi cũ) | Mong đợi cũ |
|---|---|---|---|---|---|
| RG-N5-01 | rust-tester | `s3b_db::ffi::{s3b_init, s3b_call, s3b_cancel, s3b_free}` qua `rust/tests/ffi_protocol.rs`, `ffi_uninit.rs`, `ffi_tls.rs`, helper `rust/tests/common/mod.rs` | không cần DB mạng | chạy nguyên các file test, không sửa | con trỏ null → 1; `s3b_init` hai lần → 0; gọi trước init → `{"ok":false,"error":{"code":"internal","message":"library is not initialized"}}`; panic ngoài task (`__panic_outer`, bản debug) → -1; `s3b_cancel` id lạ không panic |
| RG-N5-02 | rust-tester | `dispatch::parse_params`, `missing_field` qua `rust/tests/unit/dispatch.rs` (`use super::*`) | không | chạy nguyên file | mọi assert cũ pass: message có tên field, dòng, cột, không lộ giá trị; `missing_field` trả `Some`/`None` như cũ |
| RG-N5-03 | rust-tester | `protocol::{DbError, DbResult, ok_response, error_response, Request, INVALID_REQUEST, INTERNAL}` qua `rust/tests/unit/protocol/mod.rs` | không | chạy nguyên file | `error_response_has_stable_shape`, `ok_response_wraps_result`, `error_codes_are_the_documented_strings`, `request_params_are_optional_and_borrowed` pass |
| RG-N5-04 | rust-tester (không Docker) + verifier (Docker) | toàn bộ `s3b_db` qua `s3b_call`: `rust/tests/sqlite_*.rs`, `dispatch_open.rs`, `examples/db_bench` (`test = true`), test DB mạng | `sh test-env/scripts/test-env.sh up` cho lượt verifier | `cargo test` (rust-tester, không Docker); `S3B_REQUIRE_DB=1 cargo test` (verifier) | pass đủ như trước N5; không test nào SKIP ở lượt Docker |
| RG-N5-05 | verifier | workspace `rust/` theo lệnh của CI `quality.yml` | không | `cargo fmt --check`; `cargo clippy --target x86_64-pc-windows-msvc --all-targets -- -D warnings` | exit 0, phủ cả 3 crate (`default-members`) |
| RG-B11-01 | verifier | `build:dll`, `copy:dll` (qua `windows:build`), NSIS | tắt app dev; **không xoá** file nào trong `build/bin` (artifact dev, chép lại phải build lại lâu) | `go tool wails3 task windows:build` (`common:build:dll` không chép vào `build/bin`, `copy:dll` là `internal`); build installer khi có `makensis` | `build/bin/s3b_db.dll` vẫn được tạo như trước; installer chứa `s3b_db.dll` (không có `makensis` thì ghi "chưa kiểm installer", test tay) |

- Test cũ phải pass nguyên trạng: toàn bộ `rust/tests/*.rs`, `rust/tests/common/**`, `rust/tests/unit/**` (`dispatch.rs`, `registry.rs`, `protocol/mod.rs`, `drivers/**`), `rust/examples/db_bench/**`.
- Test cũ được phép sửa theo plan: không có.

## Checklist verifier
- [ ] coverage include FE: không có (branch không chạm FE). Go: không có package Go.
- [ ] `cargo fmt --check` và `cargo clippy --target x86_64-pc-windows-msvc --all-targets -- -D warnings` trong `rust/` exit 0 (RG-N5-05).
- [ ] `cargo test` không Docker pass; sau đó `sh test-env/scripts/test-env.sh up` rồi `S3B_REQUIRE_DB=1 cargo test` pass, 0 SKIP (RG-N5-04).
- [ ] `cargo test -p s3b_ffi` và `cargo test -p s3b_file` pass (case mới).
- [ ] Đo perf: `cargo test --release -p s3b_file --test perf -- --ignored --nocapture` 3 lần, ghi `elapsed ms` vào log; mục tiêu `readFile (auto detect)` ≤ 200 ms (Q38=A) và in `encoding Shift_JIS`, `writeFile` ≤ 300 ms. Vượt thì ghi số và báo planner.
- [ ] `go tool wails3 task windows:build` (app dev tắt) → `build/bin/s3b_db.dll`, `build/bin/s3b_file.dll` (RG-B11-01). Không dùng `common:build:dll` cho bước này (không chép vào `build/bin`).
- [ ] Không xoá hay ghi đè tay file nào trong `build/bin` (kể cả `rm -f build/bin/s3b_*.dll`); chỉ để task build chép.
- [ ] Export của `s3b_file.dll` chỉ có `s3b_call`, `s3b_free` (kiểm bằng `dumpbin /exports` khi có trong PATH; không có thì ghi "chưa kiểm export").
- [ ] `git diff --stat` chỉ chạm: `rust/Cargo.toml`, `rust/Cargo.lock`, `rust/src/{ffi.rs,dispatch.rs,protocol/mod.rs}`, `rust/crates/**`, `build/Taskfile.yml`, `build/windows/Taskfile.yml`, `build/windows/nsis/project.nsi`.
- [ ] Bindings: không đổi. Message code, i18n: không có.

## Checklist review
- [ ] Bất biến: `#[unsafe(no_mangle)]` chỉ nằm ở `rust/src/ffi.rs` và `rust/crates/s3b_file/src/ffi.rs`; `s3b_ffi` không có hàm export; thân `s3b_call`/`s3b_free` của hai DLL là một lời gọi `s3b_ffi`, không chép code (yêu cầu "không chép code").
- [ ] Bất biến: mọi khối `unsafe` có `// SAFETY:`; không `unwrap`/`expect` ngoài test; `[profile.release] panic = "unwind"` vẫn ở `rust/Cargo.toml` gốc.
- [ ] Bất biến: `s3b_file` không phụ thuộc tokio, mimalloc, driver DB (`Cargo.toml`); không thread.
- [ ] Bất biến: `writeFile` không chạm đĩa khi `unmappable` hoặc `conflict`; kiểm encoding trước, kiểm xung đột trước khi ghi; `message` lỗi không chứa nội dung file.
- [ ] Hành vi cũ đọc lại: `s3b_db::protocol` re-export giữ đường dẫn cũ (RG-N5-02, RG-N5-03); mã trả về `s3b_call` (RG-N5-01).
- [ ] Rủi ro cần nhìn kỹ: `normalize_eol` và vị trí `line` của `unmappable` sau khi đổi CRLF; thứ tự byte UTF-16BE; BOM chỉ cho UTF-8/UTF-16.
- [ ] Comment tiếng Việt theo `docs/conventions/rust.md` (mỗi file `//!`, mọi item `///`).
- [ ] Không được đổi: `rust/src/drivers/**`, `rust/src/registry.rs`, `rust/src/runtime.rs`, `rust/tests/**` (file cũ), `rust/examples/**`, `.github/workflows/**`, code Go, `frontend/**`.

## Tiêu chí xong của branch
- [ ] Build release trong `rust/` → `s3b_db.dll` và `s3b_file.dll`; `go tool wails3 task windows:build` chép cả hai vào `build/bin`.
- [ ] (Q38=A) `readFile` 10 MB Shift_JIS tự dò ≤ 200 ms ở `perf.rs` bản release; case cửa sổ dò (a)–(f) pass.
- [ ] Mọi RG-N5 và RG-B11-01 pass; case mới của `s3b_ffi`, `s3b_file` pass; Docker `S3B_REQUIRE_DB=1` không SKIP.
- [ ] App dev chạy, kết nối SQLite và chạy truy vấn như trước (test tay, `s3b_db.dll` sau refactor).
