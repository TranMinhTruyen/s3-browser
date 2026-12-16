# 009 verifier (vòng 1) — SP-21/mongo_redis_connect

Trạng thái: KHÔNG ĐẠT

## Lỗi
- V-01 (trung bình): VF-MRC-11 KHÔNG ĐẠT, bước `UPDATE items ...` báo `SQL error.: database is locked` thay vì `5 row(s) affected` (`verify.spec.mts:636-677`, ảnh `verify/mongo_redis_connect/out/results/verify-hồi-quy-N13-đường-r-758df-ata-Fetch-all-qua-actor-mới/test-failed-1.png`). Tab SELECT 25.000 dòng còn giữ cursor (read transaction; `rust/src/drivers/sqlite/actor.rs:57` đã ghi connection khác ghi cùng file chờ `busy_timeout` 5 giây), UPDATE ở tab mới là connection khác. Hành vi cũ, không do N13. Agent nên sửa: planner (chạy UPDATE trước SELECT hoặc đóng tab SELECT trước).
- V-02 (trung bình): VF-MRC-12 BLOCKED do spec: `PG_SETUP` (`verify.spec.mts` ~dòng 84) gọi `SELECT count(*) FROM public.e2e_vf_rows` khi bảng chưa có, lỗi `relation "public.e2e_vf_rows" does not exist`, dù container healthy. Agent nên sửa: planner (tách `IF to_regclass(...) IS NULL THEN ... ELSIF count <> n`).
- V-03 (thấp): `rust/tests/mongo.rs` (`table_info_is_invalid_request_for_mongodb`) và `rust/tests/dispatch_open.rs` (`schema_methods_are_rejected_on_unsupported_drivers...`) đổi assert `unsupported` theo R1, nhưng "Test cũ được phép sửa" của plan chỉ liệt kê `unit/drivers/{mongodb,redis}/actor.rs` và `unit/dispatch.rs`. Thay đổi hợp lý theo R1, cần planner bổ sung hai file vào danh sách cho khớp. Agent nên sửa: planner.
- V-04 (thông tin): `scenario.md` chưa điền bảng kết quả, ghi ghi bị từ chối bởi hệ thống quyền (Write/Edit); bảng kết quả bên dưới cần bên gọi hoặc người dùng điền (hoặc cấp quyền để verifier chạy lại bước điền).

## Kết quả
| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| `s3b-check verify --require-db` | ĐẠT | rust 47, go 4, fe 37 file; 343s |
| cargo fmt / clippy / build DLL | PASS | |
| cargo test | PASS | 1779 passed, 0 failed, 6 ignored; 0 SKIP (`S3B_REQUIRE_DB=1`, gồm mongo, redis) |
| FFI an toàn (P5) | PASS | `ffi.rs` `s3b_call:43`, `s3b_free:87` uỷ quyền `s3b_ffi::`; exe build lại 09:51 sau sửa `checks.rs` 09:38; `cargo test` của tool 5 passed. Nhánh "extern C không bọc và không uỷ quyền vẫn FAIL" chỉ kiểm bằng đọc code (`!contains("catch_unwind") && !contains("s3b_ffi::")`), không dựng file thử (không được sửa working tree) |
| File Rust đổi có test | CẢNH BÁO → PASS | `postgres/schema.rs`, `sqlite/mod.rs`, `ffi.rs`, `lib.rs` không có `#[cfg(test)]`; test ở `rust/tests/**` (ffi_protocol, request_path, postgres*, sqlite*) |
| go vet / build / golangci-lint | PASS | không còn `*_test.go`, alias.go PASS |
| tsc / oxlint / biome | PASS | |
| i18n 7 ngôn ngữ | PASS | 2 file locale |
| vitest | PASS | 197 file, 4322 test |
| console sạch | PASS | |
| knip | PASS | 7 dòng ở file không đổi |
| FE coverage ≥ 95% | PASS | 11 file đạt |
| Bindings (Phần B) | PASS | import `@wails/...` đều có file; `tsc --noEmit` PASS; `models.ts` (09:57) mới hơn `db_profile_input.go` (09:56, chỉ đổi comment, struct không đổi); không file Go nào mới hơn bindings |
| N13 `git diff rust/tests` | PASS (kèm V-03) | chỉ `use`/đường dẫn, đổi tên `unit/registry.rs` → `unit/context.rs`, thêm test mới; assert bị đổi chỉ ở case `unsupported` theo R1 |
| N13 grep | PASS | `dispatch::call`, `drivers::request`, `registry::` không còn; `runtime::` còn 4 dòng đều là `tokio::runtime::*`; `rust/src/{runtime,registry}.rs` không còn; `fn run` ở `drivers/*/actor.rs` = 0 (chỉ `run_affected`) |
| N13 build example `db_bench` (`--features bench-timing`, release msvc) | PASS | |
| RG-N13-09 | PASS | số liệu từ log 004: sqlite_perf 10.000 dòng xen kẽ 8 lần: elapsedMs BASE 9,5 / NEW 8,0; wall BASE 13,56 / NEW 11,85 ms (-12%); `db-bench.ps1 -Dbs postgres` trung vị call 52,3 ms vs mốc 56,7 (-8%). Verifier không chạy lại (số đo đã có) |
| `db-bench.ps1 -Dbs mongodb,redis` | BỎ QUA | policy PowerShell chặn chạy script (không dùng Bypass); không có mốc trước cho mongodb, redis; dồn vào M3/đợt đo hoãn |
| Redis test | PASS | không còn BLOCKED, Docker redis healthy |
| Verify Playwright | FAIL | ĐẠT 10 (01..10), 13 → tổng 11 đạt gồm 13; KHÔNG ĐẠT 1 (VF-MRC-11), BLOCKED 1 (VF-MRC-12), MANUAL 3 |

### Verify Playwright
| Case | Kết quả | Ghi chú |
|---|---|---|
| VF-MRC-01..10 | ĐẠT | ảnh `out/VF-MRC-*.png` |
| VF-MRC-05, 06, 13 (planner lưu ý) | ĐẠT | spec suy luận chạy đạt ngay |
| VF-MRC-11 | KHÔNG ĐẠT | V-01, planner |
| VF-MRC-12 | BLOCKED | V-02, planner |
| VF-MRC-13 | ĐẠT | |
| VF-MRC-M1..M3 | MANUAL | M3 chuyển người dùng |

Ghi chú: Playwright 13 test: 11 passed, 1 failed, 1 skipped (1,2 phút). Chưa điền bảng `scenario.md` (xem V-04).
