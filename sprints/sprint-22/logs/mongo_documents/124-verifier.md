# verifier — SP-22/mongo_documents — lớp Rust sau sửa huỷ PostgreSQL và test — vòng 15 — 2026-12-25
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/123-rust-tester.md
- Tiếp tục từ: không có

## Cần xử lý
- Không có lỗi mới.
- Còn mở từ log 122/123, `rust/tests/mysql.rs:1115` (F-MYABANDON, agent nhận: rust-tester): ngưỡng 10 s phụ thuộc tải máy. Lượt này pass; một lượt pass không loại trừ chập chờn.
- Người dùng kiểm tay còn lại của plan: B1 trên desktop (cửa sổ chính, ERD, đóng app khi có tab SQL chưa lưu) "chưa kiểm".

## Kết quả
`s3b-check verify --only rust --base origin/SP-22/release --require-db`: ĐẠT (252 s).

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| FFI an toàn (catch_unwind, không unwrap) | PASS | |
| File Rust đổi có test | CẢNH BÁO | `rust/src/bench_alloc.rs`, `lib.rs`: code đo sau feature `bench-alloc` mặc định tắt (log 016, 037), chấp nhận |
| Go (vet, build, test, lint, alias, message code) | BỎ QUA (không đổi Go) | đạt ở log 112 |
| Test cũ không bị sửa (đối chiếu plan) | CẢNH BÁO | chấp nhận, xem mục dưới |
| i18n đủ 7 ngôn ngữ | PASS | |
| Frontend (tsc, lint, vitest, coverage) | BỎ QUA (không đổi frontend) | đạt ở log 112 |
| cargo fmt | PASS | |
| cargo clippy | PASS | rustc trên máy này; bản clippy trên CI chưa kiểm |
| cargo build (DLL, `--release`, không feature đo) | PASS | |
| cargo test | PASS | 55 target, 2188 pass, 0 fail, 6 ignored, không dòng skip |
| bindings mới nhất | BỎ QUA (không đổi Go) | |
| Kịch bản RG của plan (đủ, PASS) | PASS | RG-N2..N4 và `mongo*.rs` nằm trong `cargo test`; RG-B1-01 phần Rust đạt (hết fail của log 118). RG FE, Go không chạy lại (log 112) |
| Checklist verifier của plan | PASS | `cargo test` với DB thật và build release đạt. B1 desktop "chưa kiểm" (kiểm tay). Coverage FE, Go: không chạy lại vòng này (log 112) |
| Verify Playwright (`verify/mongo_documents/`) | BỎ QUA | bên gọi không yêu cầu chạy lại: Go/FE không đổi; 18/18 ĐẠT ở log 116 (trên DLL trước khi sửa huỷ PostgreSQL) |
| Bảng kết quả `scenario.md` | BỎ QUA | giữ nguyên |

### Test cũ bị sửa
- Phần chưa commit: `rust/tests/ffi_tls.rs` (2 dòng, sửa CI clippy, log 117, đã chấm ở log 118) và `rust/tests/postgres_cancel_lost.rs` (2 dòng: `use std::net` và chỗ dựng `Proxy`, sửa proxy, log 123; không đổi assert).
- Hai file này không có trong "Test cũ được phép sửa theo plan" vì là việc ngoài task của plan; chấm theo đúng chữ thì không khớp danh sách, verifier chấp nhận vì không assert nào bị nới.
- File còn lại tool nêu là thay đổi đã commit của branch, đã chấm ở log 094, 112 (`rust/tests/mysql.rs` người dùng đồng ý, log 037).

### Test mới của vòng này (chạy trong `cargo test`, không `#[ignore]`)
- `create_foreign_key_*` (5 ca, `rust/tests/unit/drivers/postgres/actor.rs`), `cancel_send_sends_no_fin_...` (`unit/drivers/postgres/mod.rs`), `a_cancel_still_on_the_way_...` (`postgres_cancel_lost.rs`).
- Test chập chờn của log 118 (`cancel_while_waiting_for_a_table_lock_...`, `create_foreign_key.rs`) pass; số lượt lặp ở log 120 (100 lượt, 0 fail), verifier không đo lại.

### Môi trường
- Bật `s3b-test-mssql` bằng `s3b-check env up --profile mssql`; xong dùng `docker stop s3b-test-mssql` (lệnh gốc vì `env down` có thể tắt cả container đang chạy sẵn). Container khác giữ nguyên.
