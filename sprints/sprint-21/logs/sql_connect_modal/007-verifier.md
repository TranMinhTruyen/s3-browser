# verifier — SP-21/sql_connect_modal — Playwright VF-SCM chạy lại toàn bộ — vòng 3 — 2026-12-09
- Trạng thái: XONG (không lỗi)
- Phản hồi log: sprints/sprint-21/logs/sql_connect_modal/006-verifier.md
## Cần xử lý
- Không có.
## Kết quả
s3b-check verify KHÔNG chạy lại: không có file nào trong `frontend/src`, `internal`, `models`, `playwright.config.ts` mới hơn log 006 (`find -newer`), nên trích kết quả 006.
| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| cargo fmt/clippy/build/test, FFI | BỎ QUA | Rust không đổi |
| go vet / go build / golangci-lint | PASS | trích 006 |
| Không còn *_test.go | PASS | trích 006 |
| alias.go | PASS | trích 006 |
| bindings mới nhất | PASS | trích 006 |
| sqlc diff | BỎ QUA | không đổi queries/schemas |
| tsc / oxlint / biome | PASS | trích 006 |
| i18n 7 ngôn ngữ, message code | PASS | trích 006 |
| vitest | PASS | trích 006: 203 file, 4692 test |
| console sạch | PASS | trích 006 |
| knip | PASS | trích 006 |
| FE coverage ≥ 95% | PASS | trích 006: 5 file đạt |
| Kịch bản RG | PASS | trích 006 |
| Test cũ nguyên trạng | PASS | trích 006 |
| Checklist verifier của plan | PASS | trích 006 |
| Verify Playwright | PASS | ĐẠT 7, KHÔNG ĐẠT 0, BLOCKED 0, MANUAL 2 (M1, M2) |
| Bảng kết quả `scenario.md` | BỎ QUA | theo yêu cầu bên gọi: không sửa scenario.md |

### Verify Playwright (chạy lại toàn bộ 2026-12-09, `e2e:build` rồi playwright, 7 passed trong 26.4s; PG `s3b-test-postgres` healthy)
| Case | Kết quả | Bằng chứng |
|---|---|---|
| VF-SCM-01 | ĐẠT | out/VF-SCM-01.png, out/VF-SCM-01-sqlite.png |
| VF-SCM-02 | ĐẠT | out/VF-SCM-02-wrong.png, out/VF-SCM-02.png |
| VF-SCM-03 | ĐẠT | out/VF-SCM-03-wrong.png, out/VF-SCM-03.png |
| VF-SCM-04 | ĐẠT | out/VF-SCM-04-modal.png, out/VF-SCM-04.png (qua cả bước ngắt + xoá cuối case) |
| VF-SCM-05 | ĐẠT | out/VF-SCM-05-modal.png, out/VF-SCM-05.png |
| VF-SCM-06 | ĐẠT | out/VF-SCM-06-create.png, out/VF-SCM-06.png |
| VF-SCM-07 | ĐẠT | out/VF-SCM-07-{small,medium,large}.png |
| VF-SCM-M1, M2 | MANUAL | chuyển người dùng |
