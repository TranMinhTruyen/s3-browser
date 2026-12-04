# verifier — SP-21/known_issues_low — vòng 1 — 2026-12-03

## Kết quả
| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| cargo fmt | PASS | |
| cargo clippy -D warnings | PASS | |
| cargo build --release (DLL) | PASS | |
| cargo test | PASS | toàn bộ target 0 fail (không Docker) |
| FFI an toàn (catch_unwind, không unwrap) | PASS | diff chỉ chạm actor.rs, split.rs; không có unwrap/expect production mới |
| go vet / go build | PASS | |
| golangci-lint | PASS | 0 issues |
| `*_test.go` tạm | PASS | git status rỗng |
| tsc | PASS | |
| oxlint | PASS | |
| biome | PASS | 10 file |
| i18n / alias.go | BỎ QUA | không đổi key/model |
| bindings mới nhất | PASS | không đổi Go signature; tsc sạch; không dùng snapshot |
| sqlc diff | BỎ QUA | không chạm queries/schemas |
| vitest toàn bộ | PASS | 196 file / 4144 test; sqlFormat.test.ts chạy riêng 14/14 pass, không timeout |
| console sạch | PASS | không Warning/act/stderr; không console.* trong production đổi |
| knip (file đổi) | PASS | chỉ báo `@xyflow/react`, binary `go`, hint stylelint ở file không đổi (ghi chú) |
| FE coverage C1/Lines ≥ 95% (perFile) | PASS | threshold perFile exit 0; thấp nhất branches 97.43% (ConnectionProfiles, HistoryModal), DbProfiles 100%; DataGrid/UploadFileList/flattenTree không in bảng (đủ ngưỡng, full) |
| Kịch bản RG của plan | PASS | RG-N1-01..05 (sqlite_table_rows.rs + split.rs), RG-B1-01..05 (004), RG-F1-01..03, RG-F2-01 (006/008) |
| Test cũ nguyên trạng | FAIL (low) | xem Lỗi V1 |
| Checklist verifier | PASS trừ V1 | |

## Bài đo N1 (đường nóng)
- Cách đo: bảng `t(id INTEGER PRIMARY KEY, a TEXT, b REAL)` 1.000.000 dòng, test release qua `s3b_call` (dispatch). Trước = worktree tạm của `origin/SP-21/release` (512519a, trùng HEAD), sau = bản sao working tree. 2 lượt xen kẽ x 6 lần/lượt. Trang đầu `tableRows` pageSize 10.000; `fetch` một lần lấy hết (trang 1e9 dòng, 1 GiB) tới `done`.
- Trang đầu (wall, ms): trước 6-8 (đa số 5-6), sau 4-6; `elapsedMs` 2-4 vs 2-3. Không chậm hơn.
- Fetch all (ms): trước 702-782 (lượt 1), 509-616 (lượt 2); sau 501-608 (lượt 1), 500-615 (lượt 2). Trung vị xấp xỉ 560-570 hai bên, chênh trong nhiễu máy; không chậm hơn 25%.
- RAM đỉnh process test (gồm tạo DB và toàn bộ 1M dòng JSON): trước 600/578 MB, sau 605/638 MB; chênh nằm trong nhiễu (1 trang lớn chi phối). Chấp nhận, không báo planner.
- Dọn: worktree tạm đã gỡ, file đo ở thư mục tạm ngoài repo.

## Cần xử lý
- V1 (low, agent: react-tester, hoặc planner xác nhận): các test cũ thuộc "Test cũ phải pass nguyên trạng" bị đổi assert: `DataGrid.test.tsx`, `DataGridFit.test.tsx`, `HistoryModal.test.tsx`, `UploadFileList.test.tsx`, `ConnectionProfiles.test.tsx` (giá trị px lẻ ở small/large như 469.125, 31.5, 40.5, 76.5, 59.5 thành số nguyên). Đổi này là hệ quả đúng của F2 (làm tròn) nhưng mục "Test cũ được phép sửa theo plan" không liệt kê. Cần planner chấp thuận hoặc cập nhật plan; không phải lỗi code.
