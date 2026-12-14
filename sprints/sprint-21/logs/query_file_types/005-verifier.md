# verifier — SP-21/query_file_types — B7 — vòng 1 — 2026-12-10
- Trạng thái: FAIL (1 case Playwright KHÔNG ĐẠT do spec; còn lại PASS)
- Phản hồi log: 004-react-tester.md
## Cần xử lý
- `sprints/sprint-21/verify/query_file_types/verify.spec.mts:211-213` (VF-QFT-02): chờ `getByText(/^3 row\(s\) returned/)` nhưng chuỗi này nằm ở tab Messages, tab Result 1 đang chọn nên ẩn. App chạy đúng: ảnh lỗi `out/results/.../test-failed-1.png` cho thấy 3 hàng id 1,2,3, "Loaded rows: 3", nhãn tab `q.sql` giữ nguyên. Agent nên sửa: planner (assert trên lưới kết quả/`Loaded rows: 3`, hoặc bấm tab Messages trước khi assert; cập nhật cột Mong đợi của scenario).
- `scenario.md` bảng kết quả chưa cập nhật theo yêu cầu bên gọi "chỉ ghi log"; kết quả ở dưới để bên gọi/planner điền.
## Kết quả
| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| FFI an toàn | BỎ QUA | không đổi Rust |
| Không còn *_test.go | PASS | |
| alias.go | PASS | |
| Message code 7 ngôn ngữ | PASS | không có message mới |
| i18n 7 ngôn ngữ | PASS | |
| File FE đổi có test | PASS | |
| Không console.* production | PASS | |
| go vet / go build / golangci-lint | PASS | sqlc diff không cần (không đổi queries) |
| tsc / oxlint / biome | PASS | |
| knip | PASS | |
| vitest | PASS | lần đầu 1 FAIL do timeout 5000ms ở `DbProfileModal.test.tsx` (file không thuộc branch, do tranh CPU khi chạy song song); chạy lại riêng file: 96/96 PASS. Toàn bộ khác 4887 PASS |
| console sạch | PASS | |
| FE coverage ≥ 95% | PASS | sqlFile.ts, sqlTabStore.ts, SqlWorkspace.tsx đạt |
| bindings mới nhất (Phần B) | PASS | `ChooseSqlFilesInput` trong `dbhandler.ts`, `filterLabel` trong `models/db/models.ts`; bindings sinh 17:13, sau file Go cuối 17:12; tsc pass. (`find -newer` báo nhiễu vì mtime thư mục) |
| Test cũ nguyên trạng | PASS | `sqlTabStore.encoding.test.ts`, `components/*`, `s3b_file/tests` không đổi; 3 file test đổi đúng danh sách được phép |
| RG-B5-01..02 | PASS | theo `002-go-tester.md`; file test tạm đã xoá (không còn `*_test.go`) |
| RG-F10-01..03 | PASS | theo `004-react-tester.md`, vitest toàn bộ pass |
| Checklist verifier | PASS | 4 dòng: coverage, bindings, regression Go, manual M1..M5 ghi MANUAL |
| Verify Playwright | FAIL | ĐẠT 1, KHÔNG ĐẠT 1, BLOCKED 0, MANUAL 5 |
| Bảng kết quả `scenario.md` | BỎ QUA | theo yêu cầu "chỉ ghi log" |

### Verify Playwright
| Case | Kết quả | Ghi chú |
|---|---|---|
| VF-QFT-01 | ĐẠT | ảnh `out/VF-QFT-01.png`, `out/VF-QFT-01-saved.png` |
| VF-QFT-02 | KHÔNG ĐẠT | spec assert sai tab (xem Cần xử lý); trace/ảnh `out/results/verify-File-query-5-*-SQLite/` |
| VF-QFT-M1..M5 | MANUAL | hộp thoại native, kéo thả, DB mạng: người dùng test tay |
