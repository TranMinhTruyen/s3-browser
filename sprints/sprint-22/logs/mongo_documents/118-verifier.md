# verifier — SP-22/mongo_documents — chạy lại lớp Rust sau sửa CI clippy (`rust/tests/ffi_tls.rs`) — vòng 14 — 2026-12-25
- Trạng thái: XONG
- Phản hồi log: logs/mongo_documents/117-rust-tester.md
- Tiếp tục từ: không có

## Cần xử lý
- **Lỗi cho rust-native** (có từ trước branch, không do branch gây ra): `cancel_while_waiting_for_a_table_lock_returns_cancelled_creates_no_fk_and_connection_stays_usable` chập chờn, `rust/tests/create_foreign_key.rs:603`, `postgres: FK vẫn được tạo sau khi huỷ`. Response là `cancelled` nhưng FK vẫn được tạo, nên có thể là lỗi thật của huỷ lệnh, không chỉ lỗi test. Giả thuyết của log 117 (`rust/src/drivers/postgres/actor.rs:194`, `mod.rs:444`) verifier chưa kiểm chứng.
- **Cần hỏi người dùng**: xử lý test trên thế nào?
  1. (Recommended) Không chặn PR #85 (CI không chạy `cargo test`, `.github/workflows/quality.yml:3`); giao `rust-native` điều tra thành việc riêng.
  2. Điều tra và sửa ngay trên branch này trước khi merge.

## Kết quả
| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| FFI an toàn (catch_unwind, không unwrap) | PASS | |
| File Rust đổi có test | CẢNH BÁO | `rust/src/bench_alloc.rs`, `lib.rs`: code đo sau feature `bench-alloc` mặc định tắt (log 016, 037), chấp nhận |
| Go (vet, build, test, lint, alias, message code) | BỎ QUA (không đổi Go) | đạt ở log 112 |
| Test cũ không bị sửa (đối chiếu plan) | CẢNH BÁO | file Rust/FE khác là của các task trước (đã chấm ở log 112). `ffi_tls.rs` (2 dòng) không có trong danh sách của plan: là sửa CI được giao vòng này; vẫn 8 thread, mỗi lời gọi vẫn assert trả 0, panic vẫn lan qua `join().unwrap()` |
| i18n đủ 7 ngôn ngữ | PASS | |
| Frontend (tsc, lint, vitest, coverage) | BỎ QUA (không đổi frontend) | đạt ở log 112 |
| cargo fmt | PASS | |
| cargo clippy | PASS | rustc 1.100.0 ở máy này; clippy của bản mới hơn trên CI chưa kiểm |
| cargo build (DLL) | PASS | |
| cargo test | FAIL | 1 test chập chờn (dưới); phần còn lại đạt |
| bindings mới nhất | BỎ QUA (không đổi Go) | |
| Kịch bản RG của plan (đủ, PASS) | FAIL | RG-N2..N4 đạt (11 test `rg_n*` ok, `mongo*.rs` ok). RG-B1-01 chưa đạt trọn vì test `create_foreign_key` trên; base với dependency cũ fail cùng tỉ lệ. RG FE, Go không chạy lại (đạt ở log 112) |
| Checklist verifier của plan | FAIL | `cargo test --workspace` có 1 fail. `mongo*.rs` với Docker đạt, build release đạt. B1 desktop vẫn chưa kiểm (kiểm tay). Các mục khác: log 112 |
| Verify Playwright (`verify/mongo_documents/`) | BỎ QUA | chờ sửa FAIL của s3b-check; vòng này chỉ đổi file test Rust. Kết quả cũ: ĐẠT 18 (log 116) |
| Bảng kết quả `scenario.md` | BỎ QUA | giữ nguyên |

- `verify --only rust --base origin/SP-22/release --require-db`. Container `mssql` do verifier bật (`env up --profile mssql`), xong đã `env down --profile mssql`; các container khác giữ nguyên.
- `verify` dừng ở target fail đầu tiên nên chạy thêm `cargo test --workspace --no-fail-fast` (`S3B_REQUIRE_DB=1`): 55 target, 2180 đạt, 1 fail (đúng test trên), 6 ignored.

### Test chập chờn: đối chiếu branch và base
Base = `git archive origin/SP-22/release` ra scratchpad, build target riêng (không đổi cây). Khác biệt liên quan: base `tokio` 1.54.2, branch 1.55.0 và vài crate khác trong `Cargo.lock`; branch không đổi `rust/src/drivers/postgres/**` hay file test này.

| Cách chạy | Branch fail | Base fail |
|---|---|---|
| Chạy riêng test (`--exact`), đợt 1 | 18/30 | không tính |
| Chạy riêng test, đợt 2 | không tính | 18/30 |
| Chạy riêng test, đợt 3 (xen kẽ) | 27/30 | 28/30 |
| Cả file `create_foreign_key`, đợt 2 | không tính | 9/10 |
| Cả file, đợt 3 (xen kẽ) | 9/10 | 9/10 |
| `verify` và cả workspace | 2/2 | không chạy |
| Tổng | 56/72 (78%) | 64/80 (80%) |

- "không tính": lượt hỏng do cách chạy của verifier (đợt 1 base thiếu `test-env/db/db.env`; đợt 2 gọi exe branch sai thư mục).
- Kết luận: không phụ thuộc thay đổi của branch; tỉ lệ fail đổi theo đợt (60% đến 93%) nhưng hai bản ngang nhau. Log 117 đo 13/20.
- Bản build base (vài GB) còn trong scratchpad của phiên, xoá được.
