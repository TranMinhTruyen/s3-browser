# 008 verifier: SP-20/sql_file_native (vòng 2)

## Kết quả
| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| cargo fmt --check | PASS | exit 0 |
| cargo clippy -D warnings (RG-N5-05) | PASS | phủ s3b_db, s3b_ffi, s3b_file |
| cargo test Docker `S3B_REQUIRE_DB=1 --workspace` (RG-N5-04) | PASS | `test-env.sh up` OK; 1649 pass, 0 fail, 6 ignored (perf, bench); không test nào SKIP |
| cargo test -p s3b_ffi / -p s3b_file | PASS | s3b_ffi 15, s3b_file unit 40 + ffi 8, nằm trong `--workspace` |
| FFI an toàn | PASS | `#[unsafe(no_mangle)]` chỉ ở `rust/src/ffi.rs` và `rust/crates/s3b_file/src/ffi.rs` (`s3b_ffi` chỉ nhắc trong comment); không `unwrap()`/`expect(` ở src |
| Perf readFile tự dò 10 MB Shift_JIS (release) | PASS | 139/141/138 ms, encoding Shift_JIS (mục tiêu <= 200) |
| Perf writeFile 10 MB (release) | FAIL nhẹ | 3 lượt đầu 317/356/296 ms; 3 lượt thêm 328/281/311 ms (mục tiêu <= 300). Vòng 1 đo 210/212/204. Docker test-env đang chạy nên máy có thể nhiễu; vượt trung bình ~10%, báo planner |
| `windows:build` (RG-B11-01) | PASS | exit 0, ~5m48s; `build/bin/s3b_db.dll` 26.5 MB và `build/bin/s3b_file.dll` 715 KB đều tồn tại. Không xoá/ghi đè tay file nào trong `build/bin` |
| Export `build/bin/s3b_file.dll` | PASS | đọc bảng export PE: đúng `s3b_call`, `s3b_free` (không có dumpbin) |
| NSIS installer | BỎ QUA | không có `makensis`; diff `ARG_FILE_DLL` + `File "${ARG_FILE_DLL}"` đúng; test tay |
| `git diff --stat` phạm vi | PASS | chỉ `rust/Cargo.{toml,lock}`, `rust/src/{ffi,dispatch,protocol/mod}.rs`, `rust/crates/**`, 3 file build, cùng sprint docs |
| File `*_test.go` tạm | PASS | `git status --porcelain -- '*_test.go'` rỗng |
| go/FE/i18n/bindings/sqlc/alias | BỎ QUA | không có thay đổi Go/FE |

## Cần xử lý
- PERF-N6-writeFile (low): `writeFile` 10 MB trung bình ~315 ms so với mục tiêu 300 ms (6 lượt: 281-356). Báo planner; có thể do Docker chạy nền. Agent nhận: planner quyết định, rust-native nếu muốn tối ưu.
- Docker test-env đang chạy (verifier để lên).
