# verifier — SP-23/db_objects — N1, B1, F1–F3, RG — vòng 1 — 2026-12-29
- Trạng thái: XONG (Playwright BỎ QUA do còn 1 FAIL checklist)
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
- V-1 (go-tester theo luật verifier; thực chất là mâu thuẫn trong plan, orchestrator/planner quyết): `internal/modules/db/submodule_conn_mng_test.go` nằm trong "Test cũ phải pass nguyên trạng" (`plan/db_objects.md:222`) nhưng bị đổi so với `03088558`: +286 dòng, -0 dòng (thêm import và thêm hàm vào cuối file: `TestRGB101*`, `TestListTableStats*`, helper). Không test cũ nào bị sửa hay xoá, `go test` PASS.
  - Nguyên nhân: B1 cần test cạnh file (`<file>_test.go`), nên case mới phải nằm đúng file này; go-tester không có cách sửa hợp quy ước.
  - (Recommended) Sửa dòng 222 của plan thành "chỉ được thêm case mới" cho file này, rồi chạy lại verifier chỉ bước 5 (các dòng khác giữ từ 012). Plan đang sát trần 25 KB.
  - Phương án khác: go-tester chuyển case mới sang file test khác (trái quy ước `<file>_test.go`).

## Kết quả
`s3b-check verify --base 03088558 --require-db` (kèm `--include` 14 file FE): kết luận tool ĐẠT. Phạm vi 118 file, lớp rust/go/fe.

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| FFI an toàn | PASS | |
| File Rust đổi có test | PASS | tool CẢNH BÁO `drivers/postgres/schema.rs`: test ở `rust/tests/table_stats_postgres.rs` |
| File Go đổi có test | PASS | tool CẢNH BÁO `internal/modules/db/module.go`: chỉ hàm chuyển tiếp, test ở file khác cùng package |
| alias.go, message code | PASS | không có message code mới |
| Test cũ không bị sửa | PASS | tool CẢNH BÁO `SqlTabPage.test.tsx` (7 dòng), `SqlTabPageClose.test.tsx` (2 dòng): chỉ đổi cách chọn tab vì thêm tab Objects, plan cho phép |
| i18n, File FE đổi có test, console.* | PASS | |
| tsc, oxlint, biome, knip | PASS | |
| vitest, console sạch | PASS | 300 file, 6978 test |
| FE coverage Branches/Lines >= 95% (dòng đổi) | PASS | 16 file |
| cargo fmt, clippy, build DLL | PASS | |
| cargo test | PASS | Docker test-env, `S3B_REQUIRE_DB=1`; gồm `abandoning_a_big_cursor_gives_no_canceling_statement_error` (không fail nên không chạy riêng) |
| go vet, go build, go test, golangci-lint | PASS | 6 package đạt |
| bindings mới nhất | PASS | `bindings --check`: bindings cũ KHÔNG |
| Kịch bản RG của plan (đủ, PASS) | PASS | RG-N1-01, RG-B1-01, RG-F1-01, RG-F1-02, RG-F2-01, RG-F2-02 |
| Checklist verifier của plan | PASS | cả 2 dòng; PERF-N1-01: tableStats 10.000 bảng = 367,9 ms (ngưỡng 2 s) |
| Test cũ phải pass nguyên trạng | FAIL | V-1 |
| Verify Playwright (`verify/db_objects/`) | BỎ QUA | chờ sửa FAIL của s3b-check/checklist; đủ 7 case VF-DBO-01..07 trong 2 scenario |
| Bảng kết quả `scenario.md` | BỎ QUA | giữ nguyên, chưa chạy case nào |

- Lệnh ngoài s3b-check: `cargo test --test table_stats_postgres perf_n1_01 -- --nocapture` (PASS), chỉ để lấy số đo PERF-N1-01 vì tool không in output của test đạt.
- Log đầy đủ của tool ở thư mục tạm `s3b-check/verify`.
