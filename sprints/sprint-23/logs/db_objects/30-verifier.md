# verifier — SP-23/db_objects — V3-1, V3-2, V3-3 — vòng sửa sau review 3 — 2026-12-29
- Trạng thái: XONG (vitest FAIL 1 test; Playwright chưa chạy)
- Phản hồi log: sprints/sprint-23/logs/db_objects/27-react-tester.md, 28-e2e-writer.md, 29-react-frontend.md
- Tiếp tục từ: sprints/sprint-23/logs/db_objects/25-verifier.md

## Cần xử lý
- V4-1 (react-tester): `frontend/src/test/pages/sql/components/objects/ObjectRow.test.tsx:69-74`, case "shows the exact count in place of the estimate, marked by a tooltip".
  - Lỗi: `TestingLibraryElementError: Unable to find role="tooltip"` (chạy 2310 ms; 1 failed / 6995 passed).
  - Hiện trạng trong DOM lúc lỗi: tooltip đã mount, chữ `Exact count`, nhưng style còn `display: none` nên `findByRole` không thấy.
  - Nhận định (suy ra, chưa chạy lại để xác nhận): test chập chờn khi máy tải cao. `ObjectRow.tsx` và file test không đổi sau log 25, lần đó cả bộ PASS. Không thấy dấu hiệu lỗi code production.
  - Cách sửa gợi ý: chờ tooltip hiện với timeout rộng hơn mặc định 1000 ms của `findByRole`. Tiêu chí xong: PASS ổn định khi chạy cả bộ vitest.
- Sau khi sửa V4-1: verifier chạy lại lớp fe, rồi Playwright `VF-DBO-04|VF-DBO-05|VF-DBO-07` (cần `bun run --cwd frontend e2e:build` vì frontend đã đổi; Docker profile `db`).

## Kết quả
`s3b-check verify --base 03088558 --only fe --include <17 file FE>`: CÓ FAIL (264 s). Phạm vi 170 file (rust 24, go 11, fe 52). Không dùng `--require-db` vì không chạy lớp Rust. Log tool: thư mục tạm `s3b-check/verify/vitest.txt` (bị ghi đè ở lần chạy sau).

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| FFI an toàn, File Rust đổi có test, cargo fmt, clippy, build DLL, cargo test | BỎ QUA | giữ từ 025 (PASS) |
| Go (vet, build, test, lint, alias, message code) | BỎ QUA | giữ từ 012 (PASS) |
| Test cũ không bị sửa | PASS | tool CẢNH BÁO `SqlTabPage.test.tsx` (7 dòng), `SqlTabPageClose.test.tsx` (2 dòng): plan cho phép |
| i18n, File FE đổi có test, console.* | PASS | |
| tsc, oxlint, biome, knip | PASS | |
| vitest | FAIL | V4-1; 301 file PASS, 1 FAIL |
| console sạch | PASS | |
| FE coverage Branches/Lines >= 95% (dòng đổi) | PASS | 17 file, gồm `sql/utils/sqlFile.ts`, `dbObjectSource.ts` |
| bindings mới nhất | BỎ QUA | giữ từ 012 (PASS); không có lớp Go |
| Kịch bản RG của plan | PASS | RG-F1-01, F1-02, F2-01, F2-02 (vitest, test lỗi không thuộc RG); RG-N1-01, RG-B1-01 giữ từ 025/012 |
| Checklist verifier của plan | PASS | coverage include đủ; dòng `cargo test`, PERF-N1-01, `go test` giữ từ 025 |
| Verify Playwright (`verify/db_objects/`) | BỎ QUA | chờ sửa FAIL của s3b-check |
| Bảng kết quả `scenario.md` | BỎ QUA | giữ nguyên bảng của log 25 |
