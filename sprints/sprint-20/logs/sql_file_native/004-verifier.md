# 004 verifier: SP-20/sql_file_native

## Kết quả
| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| cargo fmt --check | PASS | exit 0 |
| cargo clippy -D warnings (RG-N5-05) | PASS | phủ s3b_db, s3b_ffi, s3b_file |
| cargo build --release (DLL) | PASS | s3b_db.dll 26.5 MB, s3b_file.dll 714 KB |
| cargo test (không Docker) | PASS | tester đã chạy (002); lượt Docker dưới bao trùm |
| cargo test Docker `S3B_REQUIRE_DB=1 --workspace` (RG-N5-04) | PASS | `test-env.sh up` OK; mọi `test result` ok, 0 failed, không SKIP; 3 ignored (perf, bench) |
| cargo test -p s3b_ffi / -p s3b_file | PASS | nằm trong `--workspace` |
| FFI an toàn | PASS | `no_mangle` chỉ ở `rust/src/ffi.rs` và `crates/s3b_file/src/ffi.rs`; không `unwrap()`/`expect(` ở src production |
| Perf `s3b_file` (release, 3 lần) | Ghi nhận, vượt mục tiêu readFile | writeFile 10 MB Shift_JIS: 210/212/204 ms (đạt <=300). readFile tự dò: 473/465/499 ms (mục tiêu 300, vượt ~55-65%) |
| Export `s3b_file.dll` | PASS | đọc bảng export PE bằng script: đúng `s3b_call`, `s3b_free` (không có dumpbin) |
| `task common:build:dll` (RG-B11-01) | PASS một phần | build:dll chạy/up to date, `s3b_file.dll` có trong `rust/target/.../release`. `build/bin` không có DLL: task `copy:dll` là internal, chỉ chạy qua `windows:build` (không chạy, rất lâu); xem Ghi chú |
| NSIS installer | BỎ QUA | không có `makensis`; đã đọc diff: `ARG_FILE_DLL` truyền ở cả 2 nhánh và `File "${ARG_FILE_DLL}"` đúng. Chưa kiểm installer, test tay |
| `git diff --stat` phạm vi | PASS | chỉ chạm các file trong checklist (+ sprints docs); `rust/tests`, `rust/examples`, `rust/src/drivers` không đổi |
| File `*_test.go` tạm | PASS | `git status --porcelain -- '*_test.go'` rỗng |
| go/FE/i18n/bindings/sqlc/alias | BỎ QUA | không có thay đổi Go/FE |

## Cần xử lý
- PERF-N6-readFile (low): `readFile` 10 MB Shift_JIS tự dò trung bình ~480 ms so với mục tiêu 300 ms (tester ghi 433 ms). Theo plan: ghi số và báo planner, không tối ưu ngoài plan. Agent nhận: planner quyết định (rust-native nếu muốn tối ưu dò chardetng/decode).
- Ghi chú: lệnh `rm -f build/bin/s3b_*.dll` của verifier xoá bản chép dev của `s3b_db.dll` trong `build/bin` (artifact build, gitignore). Cần chạy lại `windows:build`/`task dev` để chép lại; lệnh chép thủ công bị chặn bởi quyền. Không ảnh hưởng git.
- Ghi chú: `common:build:dll` trong checklist không tạo file trong `build/bin` (chỉ `copy:dll` làm việc đó). Nên sửa checklist plan thành `windows:build` hoặc kiểm tay.
- Docker test-env đang chạy (để lên bởi verifier).
