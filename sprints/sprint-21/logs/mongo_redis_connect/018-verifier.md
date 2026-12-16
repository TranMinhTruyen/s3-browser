# 018 verifier (vòng 3) — SP-21/mongo_redis_connect

Trạng thái: ĐẠT

## Cần xử lý
Không còn lỗi chặn. Hai lưu ý (không phải lỗi code):
- N-01 (thấp, flaky): lần chạy Playwright đầu VF-MRC-11 FAIL (`UPDATE items ...` báo `SQL error.: database is locked`, `expectAffected` không thấy `5 row(s) affected`) và VF-MRC-12 bị skip không rõ lý do. Chạy riêng từng case PASS, chạy lại toàn bộ 13 case PASS. Nghi ngờ tab/cursor SQLite từ lần chạy trước còn trong profile e2e hoặc `busy_timeout` khi máy bận; không tái hiện. Agent nhận nếu tái hiện: planner (spec VF-MRC-11 nên đóng hết tab trước khi chạy).
- N-02: `verify.spec.mts` đổi nội dung giữa hai lần chạy của tôi (số dòng test lệch 7: `:343` thành `:350`). Verifier không sửa spec; có người/agent khác đang sửa. Kết quả cuối cùng chạy trên bản spec mới.

## Kết quả
| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| cargo fmt / clippy / build DLL | PASS | |
| cargo test (`--require-db`) | PASS | không FAIL; `ignored` chỉ là test cần mạng 10s và `sqlite_perf` (đã `#[ignore]` sẵn). `mysql.rs::cancel_while_peeking...::mariadb` không fail lần này (flaky do máy bận, log 016) |
| FFI an toàn (catch_unwind, không unwrap) | PASS | P5: tool sau Q7 PASS ở `rust/src/ffi.rs` |
| File Rust đổi có test | PASS (kèm lý do) | CẢNH BÁO của tool cho `postgres/schema.rs`, `sqlite/mod.rs`, `ffi.rs`, `lib.rs`: không có `#[cfg(test)]` trong file, test nằm ở `rust/tests/**` theo quy ước dự án (đã có ở các vòng trước) |
| go vet / go build / golangci-lint | PASS | |
| Không còn `*_test.go` | PASS | |
| alias.go | PASS | |
| bindings mới nhất | PASS | Go đổi vòng này: `models/db/db_profile_input.go` chỉ comment, `module.go`/`submodule_*` không đổi chữ ký `func`; không đổi signature nên binding không đổi. `find -newer` liệt kê nhiều file vì mtime checkout, không có thay đổi chữ ký. Mọi import `@wails/...` có file; `tsc --noEmit` PASS |
| sqlc diff | BỎ QUA | không đổi queries/schemas |
| tsc / oxlint / biome | PASS | |
| i18n 7 ngôn ngữ (key + placeholder) | PASS | 2 file locale |
| vitest | PASS | 197 file, 4322 test, không fail, không timeout (ConnectModal.auth, ConnectModal, DbProfileModal đều pass trong lần chạy đầy đủ) |
| console sạch | PASS | |
| knip | PASS | 7 dòng ở file không đổi |
| FE coverage Branches/Lines ≥ 95% | PASS | 11 file đạt |
| Kịch bản RG (đủ, PASS) | PASS | RG-N4, B3, F5–F7 và N13-01..09 đã có bảng ở logs 004/006/008 và vitest/cargo test vòng này pass; RG-N13-09 số đo ở log 004 (-12% / -8%), không đo lại |
| `git diff rust/tests` chỉ `use`/đường dẫn | PASS | assert bị gỡ chỉ ở `schema_methods_are_rejected_...` và `table_info_is_invalid_request_for_mongodb` (được phép theo R1/Q21); `unit/registry.rs` đổi tên `unit/context.rs` |
| grep `dispatch::call`, `drivers::request`, `registry::`, `runtime::` | PASS | chỉ còn `tokio::runtime::*`; `runtime.rs`, `registry.rs` không còn; không `fn run` trong `drivers/*/actor.rs` (chỉ `run_affected`) |
| `cargo build --release --example db_bench --features bench-timing` | PASS | |
| `db-bench.ps1 -Dbs mongodb,redis` | BỎ QUA | PowerShell policy (như log 009), dồn vào M3/đợt đo hoãn |
| Verify Playwright | PASS | ĐẠT 13, KHÔNG ĐẠT 0, BLOCKED 0, MANUAL 3 (xem N-01 về lần chạy đầu) |

### Verify Playwright (lần chạy đầy đủ cuối: 13 passed, 1,4 phút)
| Case | Kết quả | Ghi chú |
|---|---|---|
| VF-MRC-01..10 | ĐẠT | ảnh `out/VF-MRC-*.png` |
| VF-MRC-11 | ĐẠT | lần đầu FAIL do `database is locked` (N-01), chạy riêng và chạy lại toàn bộ PASS; ảnh `out/VF-MRC-11*.png` |
| VF-MRC-12 | ĐẠT | lần đầu skip, sau PASS |
| VF-MRC-13 | ĐẠT | |
| VF-MRC-M1..M3 | MANUAL | M2 xem log 016; M3 xem mục db-bench ở trên |

Theo Q25 không ghi `scenario.md`.
