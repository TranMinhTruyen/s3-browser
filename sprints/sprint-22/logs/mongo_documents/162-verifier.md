# verifier — SP-22/mongo_documents — R16 — vòng 2 — 2026-12-26
- Trạng thái: XONG
- Phản hồi log: logs/mongo_documents/161-rust-native.md
- Tiếp tục từ: không có

## Cần xử lý

Không có lỗi của R16 cần giao agent code. Hai dòng FAIL của `s3b-check` không do R16:
- `biome`: 1 lỗi format ở `frontend/tsconfig.json` (thay đổi của người dùng ngoài branch; kèm info lệch version schema `biome.json` 2.6.11 / CLI 2.6.12). Người dùng xử lý.
- `vitest` 1/6382: `frontend/src/test/pages/sql/modals/dbProfile/DbProfileModal.test.tsx` > `DbProfileModal > create > saves a PostgreSQL profile through CreateDbProfile ...` timeout 5000 ms (5057 ms), lặp lại ở lần chạy riêng lớp fe; chạy riêng file 108/108 PASS. Flake khi tải đã ghi ở `memory/pitfalls.md` 2026-11-16. Không chặn; nếu muốn hết thì react-tester.

## Kết quả

### Kết quả verify
Lệnh: `s3b-check verify --base origin/SP-22/release --require-db --include <11 file FE của F17, F18>`; 551 s; rust 77, go 13, fe 220 file; coverage 81 file.

Hash: rust=7cc9c91da07f go=18092f9a9d8c fe=3c829f9dca94 gotest=1e6cc0e409a1 fetest=900a70de1c21 rusttest=7f1834c1c25d

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| FFI an toàn | PASS | |
| File Rust đổi có test | CẢNH BÁO, chấp nhận | `rust/src/lib.rs`, `bench_alloc.rs`: thuộc sub-task trước, không có diff chưa commit |
| File Go đổi có test | CẢNH BÁO, chấp nhận | `module.go` (facade `CancelDbRequest`, có `db_handler_test.go`), `submodule_native_mng.go` (R16 chỉ thêm 1 hằng) |
| `alias.go` | PASS | |
| Message code đủ 7 ngôn ngữ | PASS | mới: DBW003, DBW004 |
| Test cũ không bị sửa | CẢNH BÁO, chấp nhận | phần chưa commit của R16 nằm trong danh sách được phép (`sql_cancel.md`, `sql_cancel_app.md`, `plan/history.md`) |
| i18n 7 ngôn ngữ | PASS | |
| File FE đổi có test | PASS | |
| Không `console.*` | PASS | |
| tsc, oxlint, knip | PASS | |
| biome | FAIL | chỉ `frontend/tsconfig.json`, ngoài branch |
| vitest | FAIL | 1 timeout khi tải; riêng file PASS |
| Console sạch khi chạy test | PASS | |
| FE coverage ≥ 95% (dòng đổi) | PASS | 81 file |
| cargo fmt, clippy, build | PASS | |
| cargo test (DB thật) | PASS | 2415 pass, 0 fail, 6 ignored |
| go vet, go build, go test, golangci-lint | PASS | |
| bindings mới nhất | PASS | `s3b-check bindings --check`: khớp; `rowsAffected: number \| null`, có `CancelDbRequest` |
| Kịch bản RG của plan (đủ, PASS) | PASS | RG-N5-01..03, N6-01..04, N7-01..02, B2-01..02, F17-01..02, F18-01 |
| Checklist verifier của plan | PASS | `cargo test` 6 driver; PERF-N5-01 ĐẠT; coverage F17, F18; `useTableRows.test.tsx`, 3 test Go cũ, `a_commit_blocked_by_a_row_lock_...` không đổi |
| Verify Playwright (`verify/mongo_documents/`) | PASS | ĐẠT 23, KHÔNG ĐẠT 0, BLOCKED 0, MANUAL 0 (70 test, 659 s) |
| Bảng kết quả `scenario.md` | ĐÃ CẬP NHẬT | 23 dòng và dòng ngày |

### Verify Playwright
| Case | Kết quả | Ghi chú |
|---|---|---|
| VF-MGD-01 … 18 | ĐẠT | chạy lại cả bộ |
| VF-MGD-19 | ĐẠT | lần đầu; huỷ script PostgreSQL |
| VF-MGD-20 | ĐẠT | lần đầu; huỷ `WAITFOR` SQL Server |
| VF-MGD-21 | ĐẠT | lần đầu; bỏ tick Fetch All của kết quả SQL |
| VF-MGD-22 | ĐẠT | lần đầu; đóng tab khi đang chạy |
| VF-MGD-23 | ĐẠT | lần đầu; Tab Data bỏ tick Fetch All |

Vitest fail nói trên không do R16 và máy chỉ lỗi khi tải, nên vẫn chạy bước Playwright.

### PERF-N5-01: ĐẠT
Baseline `git archive f44a6b51`, mới = cây hiện tại; `db_bench --release --features bench-timing`, `codegen-units` 1/4/16, mỗi cặp 6 vòng xen kẽ đảo thứ tự, `--db sqlite,postgres --rows 100000 --runs 5`. Trung vị `elapsed` (ms) của 6 vòng:

| codegen-units | DB | Baseline | Mới | Chênh |
|---|---|---|---|---|
| 1 | sqlite | 115.50 | 124.00 | +7.36% |
| 4 | sqlite | 119.00 | 118.00 | -0.84% |
| 16 | sqlite | 116.50 | 115.00 | -1.29% |
| 1 | postgres | 201.00 | 202.00 | +0.50% |
| 4 | postgres | 209.00 | 203.50 | -2.63% |
| 16 | postgres | 194.50 | 182.50 | -6.17% |

sqlite: chỉ 1/3 cách build chậm hơn 3%, trung vị -0.84%. postgres: trung vị -2.63%. Không DB nào chạm ngưỡng KHÔNG ĐẠT. Số từng vòng dao động lớn (sqlite 104–178 ms).
