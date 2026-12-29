# verifier — SP-23/db_objects — N1, F3, V-1, VF-DBO-01..07 — vòng 2 — 2026-12-29
- Trạng thái: XONG (Playwright FAIL do lỗi spec)
- Phản hồi log: sprints/sprint-23/logs/db_objects/14-rust-tester.md, 15-react-tester.md
- Tiếp tục từ: sprints/sprint-23/logs/db_objects/12-verifier.md

## Cần xử lý
- E2E-1 (e2e-writer): `verify/db_objects/objects.spec.mts:87-92`, `beforeAll` lỗi `Error: near "nothing": syntax error` (NOTHING là từ khoá SQLite; `CREATE TABLE nothing` không trích dẫn). VF-DBO-03 KHÔNG ĐẠT, VF-DBO-04..07 không chạy (BLOCKED, không phải do môi trường). Sửa: trích dẫn tên hoặc đổi tên bảng (đồng bộ `objects.scenario.md` VF-DBO-05 và các assert dòng 262-290). Xong khi VF-DBO-03..07 chạy được.
- E2E-2 (e2e-writer): `verify/db_objects/tree_filter.spec.mts`, `sidebar()` định vị vùng cuộn qua thẻ hồ sơ (`card(page, name).locator('xpath=ancestor::...')`). Sau `scrollTo(side, true)` thẻ bị danh sách ảo gỡ khỏi DOM (ảnh `out/VF-DBO-01-02.png`), nên `scrollTo(side, false)` chờ tới timeout 60 s (`locator.evaluate: Test timeout`). Sửa: giữ `elementHandle` của vùng cuộn trước khi cuộn, hoặc định vị bằng phần tử không bị gỡ. Xong khi VF-DBO-01 chạy hết bước 3-5. `VF-DBO-02` dùng cùng hàm nhưng ĐẠT vì không định vị lại sau khi cuộn.

## Kết quả
`s3b-check verify --base 03088558 --only rust,fe --require-db --include <16 file FE>`: kết luận tool ĐẠT. Phạm vi 127 file.

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| FFI an toàn | PASS | |
| File Rust đổi có test | PASS | tool CẢNH BÁO `drivers/postgres/schema.rs`: test ở `rust/tests/table_stats_postgres.rs` |
| Go (vet, build, test, lint, alias, message code) | BỎ QUA | giữ từ 012 (PASS); vòng này không đổi file Go |
| Test cũ không bị sửa | PASS | tool CẢNH BÁO `SqlTabPage.test.tsx` (7 dòng), `SqlTabPageClose.test.tsx` (2 dòng): plan cho phép |
| i18n, File FE đổi có test, console.* | PASS | |
| tsc, oxlint, biome, knip | PASS | |
| vitest, console sạch | PASS | 301 file, 6985 test; `ObjectRow.test.tsx` không fail nên không chạy riêng |
| FE coverage Branches/Lines >= 95% (dòng đổi) | PASS | 16 file; `TabScroller.tsx` dòng đổi được phủ (cả file: statement 202/204, branch 108/111) |
| cargo fmt, clippy, build DLL | PASS | |
| cargo test | PASS | `S3B_REQUIRE_DB=1` |
| bindings mới nhất | PASS | giữ từ 012 (không chạy lại: không có lớp Go) |
| Kịch bản RG của plan | PASS | RG-N1-01, RG-F1-01, RG-F1-02, RG-F2-01, RG-F2-02; RG-B1-01 giữ từ 012 |
| Checklist verifier của plan | PASS | PERF-N1-01: tableStats 10.000 bảng = 1,44 s (ngưỡng 2 s; 012 đo 367,9 ms); `go test` giữ từ 012 |
| Test cũ (V-1) | PASS | plan đã sửa: 3 file test Go chỉ thêm dòng, `git diff --numstat 03088558` 0 dòng xoá; `rust/tests/unit/drivers/actor.rs` không đổi |
| Verify Playwright (`verify/db_objects/`) | FAIL | ĐẠT 1, KHÔNG ĐẠT 2, BLOCKED 4, MANUAL 0 |
| Bảng kết quả `scenario.md` | ĐÃ CẬP NHẬT | 7 dòng và 2 dòng ngày |

| Case | Kết quả | Ghi chú |
|---|---|---|
| VF-DBO-01 | KHÔNG ĐẠT | E2E-2; bước 1-2 qua, bước 3 timeout; e2e-writer |
| VF-DBO-02 | ĐẠT | |
| VF-DBO-03 | KHÔNG ĐẠT | E2E-1; e2e-writer |
| VF-DBO-04..07 | BLOCKED | không chạy do E2E-1 |

- Docker profile `db`, `mssql` đã healthy. Build `e2e:build` đạt. `test-env/.env.e2e` không có (không case nào cần S3).
- Lệnh ngoài s3b-check: `cargo test --test table_stats_postgres -- --nocapture` (11/11 PASS), chỉ để lấy số đo PERF-N1-01.
- Trace/ảnh lỗi ở `frontend/e2e/.run/results/` (bị ghi đè ở lần chạy e2e sau).
