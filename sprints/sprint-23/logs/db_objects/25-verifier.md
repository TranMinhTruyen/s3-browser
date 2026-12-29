# verifier — SP-23/db_objects — N1, F2, F3, VF-DBO-01..07 — vòng 3 — 2026-12-29
- Trạng thái: XONG (Playwright FAIL: 1 lỗi code, 1 lỗi spec)
- Phản hồi log: sprints/sprint-23/logs/db_objects/21-rust-tester.md, 22-react-tester.md
- Tiếp tục từ: sprints/sprint-23/logs/db_objects/18-verifier.md

## Cần xử lý
- V3-1 (react-frontend; react-tester viết test trước): đếm bảng rỗng không hiện `0`.
  - Kịch bản (VF-DBO-05): SQLite, bảng `nothing` 0 dòng, bấm nút đếm. Mong đợi `0` (plan N1 b3: 0 dòng → 0). Thực tế: vẫn `—`, không toast.
  - Nguyên nhân (đọc code): `models/common/output.go:7` `Body T json:"body,omitempty"` bỏ số 0; `callIPC` trả `output.body` = `undefined` khi thành công; `countTableRows` trong `frontend/src/pages/sql/utils/dbObjectSource.ts` làm `?? null` nên coi là lỗi; `useTableStats.toggleCount` bỏ qua `null`.
  - Cách sửa gợi ý: trong `countTableRows`, `null` (lỗi/huỷ) giữ `null`, `undefined` (thành công, body 0) thành `0`. Không đổi `Output` dùng chung.
  - Tiêu chí xong: VF-DBO-05 ĐẠT; có test mock output `{ result: true }` không có `body` → ô hiện `0`.
- V3-2 (e2e-writer): `verify/db_objects/objects.spec.mts:372` `toHaveText(/\d.*B/)` không khớp `70 bytes`; `formatFileSize` (`frontend/src/common/utils/stringUtils.ts:92`) hiện `bytes` khi < 1024, đúng định dạng chung. Sửa regex nhận `bytes|KiB|MiB|GiB` (dòng 195 của VF-DBO-04 cùng mẫu, hiện đạt). Tiêu chí xong: VF-DBO-07 chạy hết phần Redis và ĐẠT.
- V3-3 (e2e-writer, không chặn): danh sách ảnh trong `objects.scenario.md` ghi `VF-DBO-03-01-zoom1`, `04-01-zoom1`, `04-04-zoom1` nhưng file thật là `-zoom5`, `-zoom4`, `-zoom3` (số theo thứ tự ghi chú).

## Kết quả
`s3b-check verify --base 03088558 --only rust,fe --require-db --include <17 file FE>`: kết luận tool ĐẠT. Phạm vi 140 file.

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| FFI an toàn | PASS | |
| File Rust đổi có test | PASS | tool CẢNH BÁO `drivers/postgres/schema.rs`: test ở `rust/tests/table_stats_postgres.rs` |
| Go (vet, build, test, lint, alias, message code) | BỎ QUA | giữ từ 012 (PASS); không đổi file Go |
| Test cũ không bị sửa | PASS | tool CẢNH BÁO `SqlTabPage.test.tsx` (7 dòng), `SqlTabPageClose.test.tsx` (2 dòng): plan cho phép |
| i18n, File FE đổi có test, console.* | PASS | |
| tsc, oxlint, biome, knip | PASS | |
| vitest, console sạch | PASS | 301 file, 6989 test |
| FE coverage Branches/Lines >= 95% (dòng đổi) | PASS | 17 file |
| cargo fmt, clippy, build DLL | PASS | |
| cargo test | PASS | `S3B_REQUIRE_DB=1` |
| bindings mới nhất | PASS | giữ từ 012 (không có lớp Go) |
| Kịch bản RG của plan | PASS | RG-N1-01, RG-F1-01, RG-F1-02, RG-F2-01, RG-F2-02; RG-B1-01 giữ từ 012 |
| Checklist verifier của plan | PASS | PERF-N1-01 giữ từ 018 (1,44 s; thay đổi Rust chỉ ở SQLite); `go test` giữ từ 012 |
| Test cũ (V-1) | PASS | file test Go chỉ thêm dòng (0 dòng xoá); `rust/tests/unit/drivers/actor.rs` không đổi |
| Verify Playwright (`verify/db_objects/`) | FAIL | ĐẠT 5, KHÔNG ĐẠT 2, BLOCKED 0, MANUAL 0 |
| Bảng kết quả `scenario.md` | ĐÃ CẬP NHẬT | 7 dòng và 2 dòng ngày |

| Case | Kết quả | Ghi chú |
|---|---|---|
| VF-DBO-01 | ĐẠT | |
| VF-DBO-02 | ĐẠT | |
| VF-DBO-03 | ĐẠT | |
| VF-DBO-04 | ĐẠT | |
| VF-DBO-05 | KHÔNG ĐẠT | V3-1; react-frontend; bước 3 (tooltip) chưa chạy |
| VF-DBO-06 | ĐẠT | |
| VF-DBO-07 | KHÔNG ĐẠT | V3-2; e2e-writer |

- Docker profile `db`, `mssql` healthy. `e2e:build` đạt. Chạy cả thư mục (helper của spec đã đổi nên gồm cả VF-DBO-02). `test-env/.env.e2e` không có (không case nào cần S3).
- Trace/ảnh lỗi ở `frontend/e2e/.run/results/` (bị ghi đè ở lần chạy e2e sau).
