# verifier — SP-21/table_data_commit — R11 + knip.json — vòng 3 — 2026-12-10
- Trạng thái: XONG (KHÔNG ĐẠT)
- Phản hồi log: không có

## Cần xử lý
- VTDC-01 (planner): `sprints/sprint-21/verify/table_data_commit/verify.spec.mts:729` (hàm `choose`): `dialog.getByRole('button', { name: String(choice.day), exact: true })` không khớp vì nút ngày của Mantine DatePicker có tên truy cập `"<ngày> January 2024"` (ví dụ `"15 January 2024"`, snapshot trang trong lỗi cho thấy `button "15 January 2024"` với text `15`). Hộp mở đúng, lịch tháng 1/2024 hiện đủ, ngày 2 được chọn, giờ 03:04:05. Hệ quả: VF-TDC-12, 14, 15, 16, 17, 18 timeout 180 s tại bước chọn ngày (dòng 1102, 1288, 1328). Code app không có dấu hiệu sai. Gợi ý sửa spec: `getByRole('button', { name: new RegExp(`^${day} `) })` hoặc `dialog.getByText(String(day), { exact: true })` giới hạn trong `table`; sau đó chạy lại `-g "VF-TDC-1[2-8]"`. Các phần sau bước chọn ngày (giữ `T`/`Z`/phần lẻ giây/offset, UTC, `$date`, Commit ghi đúng, kết quả trên server) **chưa được kiểm**.
- VTDC-02 (planner, thông tin): trong `describe` serial của VF-TDC-12, lỗi VF-TDC-12 làm VF-TDC-13 và VF-TDC-19 "did not run"; chạy riêng `-g "VF-TDC-1[39]"` thì cả hai ĐẠT. Nên cân nhắc tách `describe.configure({ mode: 'serial' })` hoặc để case độc lập, để một case lỗi không che case khác.
- Cần hỏi người dùng: không có.
- Báo cho agent code (react-frontend, react-tester): không có lỗi do code. Mở lại chỉ khi spec đã sửa mà VF-TDC-12..18 vẫn lỗi.

## Kết quả
### s3b-check verify --require-db (phạm vi: rust 0, go 0, fe 33; chỉ chạy lớp fe, 196 s)
| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| cargo fmt / clippy / build DLL / cargo test | BỎ QUA | Rust không đổi so với bc6ac67 (tool không chạy lớp rust, `--require-db` không có tác dụng); vòng 2 (log 023) đã ĐẠT |
| FFI an toàn | BỎ QUA | không đổi Rust |
| go vet / build / golangci-lint / alias.go / sqlc | BỎ QUA | không đổi Go |
| i18n đủ 7 ngôn ngữ (key + placeholder) | PASS | 1 file locale |
| File FE đổi có test | PASS | |
| Không console.* trong code production | PASS | |
| tsc | PASS | |
| oxlint | PASS | |
| biome | PASS | |
| knip | PASS | knip.json đổi (Q64) không gây lỗi |
| vitest | PASS | 207 file, 4864 test; không có flaky (không cần chạy lại riêng) |
| console sạch | PASS | |
| FE coverage Branches/Lines ≥ 95% | PASS | 10 file đạt: dateTimeValue.ts, DateTimePickerModal.tsx, lazyModals.ts, dbObjectSource.ts, useTableRows.ts, useGridEdit.ts, DataGrid.tsx, TableDataView.tsx, MongoGrid.tsx, MongoTree.tsx |
| Checklist R11 dependency | PASS | `package.json` có `"@mantine/dates": "^9.9.0"`; `node_modules/@mantine/dates` = 9.9.0 = `@mantine/core` 9.9.0. `bun.lock` bị gitignore, không kiểm |
| Checklist R11 bundle (số `bun run build` trước/sau, chunk lazy, CSS, SqlWorkspace ≤ 5 KB) | BỎ QUA | chưa đo ở vòng này; bên gọi không yêu cầu |
| Checklist R11 không đổi bindings/Go/Rust/`main.tsx` | PASS | diff so với HEAD chỉ ở `frontend/` (không có Go/Rust; không `main.tsx`) |

### Wails bindings (Phần B)
- Lệnh sinh: KHÔNG CHẠY (chỉ kiểm tra). tsc --noEmit: PASS (trong s3b-check). Mọi import `@wails/...` trong `frontend/src` đều có file binding.
- `CommitTableChanges` có trong `frontend/bindings/S3Browser/internal/handlers/dbhandler.ts`; `CommitTableChangesInput`, `CommitRowUpdate`, `CommitRowDelete`, `CommitTableChangesOutput` có trong `models/db/models.ts`.
- Bindings cũ: KHÔNG. `find -newer` chỉ trả `internal/modules/db/submodule_query_mng.go` (mtime 2026-12-10 10:23, sau bindings 2026-12-09 17:29) nhưng file không có thay đổi so với HEAD (`git diff HEAD -- internal` rỗng), nên không phải thay đổi chữ ký. Bindings khớp, frontend không cần sửa.

### Verify Playwright (`verify/table_data_commit/`, build `bun run e2e:build`, Docker test-env healthy gồm mongo, mongo-rs, mssql)
Lần chạy đầy đủ 19,5 phút: 11 passed, 6 failed, 2 did not run; chạy riêng VF-TDC-13, 19: 2 passed. Case ở cỡ giao diện: VF-TDC-05 và VF-TDC-13 tự chạy 3 cỡ trong spec (ĐẠT).
| Case | Kết quả | Ghi chú |
|---|---|---|
| VF-TDC-01..11 | ĐẠT | ảnh `out/VF-TDC-*.png` |
| VF-TDC-M1 | MANUAL | chuyển người dùng |
| VF-TDC-12 | KHÔNG ĐẠT | VTDC-01 (spec sai, planner), ảnh `out/VF-TDC-12-dialog.png` |
| VF-TDC-13 | ĐẠT | chạy riêng |
| VF-TDC-14..17 | KHÔNG ĐẠT | VTDC-01 |
| VF-TDC-18 | KHÔNG ĐẠT | VTDC-01, ảnh `out/VF-TDC-18.png` |
| VF-TDC-19 | ĐẠT | chạy riêng |
Tổng: ĐẠT 13 (01..11, 13, 19), KHÔNG ĐẠT 6, BLOCKED 0, MANUAL 1. Lưu ý: lần chạy riêng 13/19 dùng `--output` cùng thư mục `out/results` nên Playwright đã dọn trace/ảnh lỗi trong `out/results/`; bằng chứng lỗi còn lại: `out/results.json`, ảnh bước trong `out/`, snapshot trang trích trong log này.
- Bảng kết quả `scenario.md`: ĐÃ CẬP NHẬT (20 dòng + dòng ngày/log).

## Kết luận
KHÔNG ĐẠT chỉ vì spec Playwright R11 (VTDC-01); s3b-check, coverage, bindings đều ĐẠT. Sau khi planner sửa `choose` cần verifier chạy lại `-g "VF-TDC-1[2-8]"`.
<!-- end -->
