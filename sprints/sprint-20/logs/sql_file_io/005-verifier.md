# verifier — SP-20/sql_file_io — B12–B14, F10–F15 — vòng 1 — 2026-12-02
- Trạng thái: XONG (không có FAIL do code; còn mục test tay)
- Phản hồi log: không có
## Cần xử lý
Không có lỗi cho agent code/tester. Chỉ còn các mục test tay ở dưới.
## Kết quả
| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| cargo fmt/clippy/build/test | BỎ QUA | `rust/` không đổi trong branch này (`git status -- rust` rỗng) |
| FFI an toàn | BỎ QUA | không đổi Rust |
| go vet | PASS | |
| go build | PASS | |
| golangci-lint | PASS (phần đổi) | exit 1 do 116 lỗi có sẵn (lll, goimports, errcheck ở file không đổi). Không lỗi nào ở dòng đã thêm/sửa: `module.go` 86/93/95, `submodule_tab_mng.go` 37, `main.go` 63/119 đều là dòng cũ; file mới (`events.go`, `submodule_sql_file_mng.go`, `models/db/sql_file_*`) sạch |
| `*_test.go` tạm | PASS | `git status --porcelain -- '*_test.go'` rỗng |
| tsc | PASS | `tsc.exe --noEmit` exit 0 |
| oxlint | PASS | 11 file đổi |
| biome | PASS | chỉ cảnh báo lệch phiên bản schema 2.6.6/2.6.9 |
| i18n 7 ngôn ngữ (key + placeholder) | PASS | script tạm: `confirmModal`, `ipcMessage`, `sqlTab` của 6 ngôn ngữ khớp tập key và placeholder với `en`; `DBE018`–`DBE022` (ipcMessage) và `C000016`–`C000017` (confirmModal) có ở cả 7; `sqlTab` 39 → 59 key (đúng 20 key mới) |
| alias.go | PASS | model mới đều có trong `bindings/.../models/index.ts` |
| bindings mới nhất | PASS | có `ChooseSqlFiles`, `ChooseSqlSavePath`, `ReadSqlFile`, `SaveSqlFile`, `StatSqlFiles` trong `dbhandler.ts`; `ReadSqlFileOutput` đủ 6 field có kiểu (content, encoding, bom, eol, malformed, stamp); `SqlTabItem.file?: SqlTabFile \| null`; event `db:sql-files-dropped`; không có method `SqlFilesDropped` (RG-B13-02: không có snapshot nên không diff được chữ ký method cũ, `tsc` qua). Lưu ý: lệnh `find -newer` liệt kê cả repo (mtime thư mục) nên không dùng được; mtime `dbhandler.ts` (10:18) mới hơn mọi file Go đã đổi (10:13) |
| sqlc diff | BỎ QUA | không đổi `queries`/`schemas` |
| vitest toàn bộ | PASS | lần cuối: 193 file, 4067 test PASS. Xem ghi chú hiệu năng máy |
| console sạch | PASS | lần cuối không có `stderr \|`, `act(`, `Warning:`; production đã đổi không có `console.*` (chỉ `e2e/server.mjs` có `console.error` sẵn, có comment oxlint-disable) |
| knip | PASS (phần đổi) | chỉ báo `@xyflow/react` (dependency), `go` binary, stylelint hint: không thuộc file đổi |
| FE coverage ≥ 95% | PASS | file < 100% duy nhất: `SqlTabActionBar.tsx` 95.83% branch (dòng 65), `SqlTabDetail.tsx` 99%, `sqlTabStore.ts` 98.63%; Lines 100% cả 8 file; `sqlFile.ts`, `SqlFileChoiceModal.tsx`, `SqlTabLabel.tsx`, `SqlWorkspace.tsx`, `MainLayout.tsx` 100/100 |
| Test cũ nguyên trạng | PASS | `git diff` test cũ chỉ `SqlTabActionBar.test.tsx` (+6 prop mặc định, đúng plan); không sửa `SqlTabLabel.test.tsx`, `sqlTabStore*.test.ts` cũ |
| Mỗi file production đổi có test | PASS | mỗi file đều có test tương ứng (xem log 004) |
| RG của plan | PASS (có ghi chú) | go-tester: RG-B12-01, RG-B13-01, RG-B14-01, RG-B14-02 pass (log 002). react-tester: RG-F11-01..11, F13-01..02, F14-01, F15-01..03 có test (`sqlTabStore.file.test.ts` describe "closeTab regression", `SqlTabPageClose.test.tsx`, …). Ghi chú: log 002/004 viết dạng văn xuôi, không có bảng theo mã RG và tên test không gắn mã `RG-*` nên đối chiếu theo nội dung; không thấy mã nào thiếu |
| RG-B12-02 | TEST TAY | cần app thật (Connect SQLite, Execute `SELECT 1`, Cancel, xoá tạm `s3b_db.dll` → `DBE009`). Test tạm Go đã phủ loader cô lập và `nativeLoaded=false` khi chỉ đọc file (log 002) |
| RG-F15-04 / e2e | BỎ QUA chạy thật; kiểm tĩnh PASS | `bun run e2e:build` ghi đè `build/bin` nên không chạy; `S3Browser-server.exe` hiện là bản 2026-11-25 (chưa có tính năng file). `server.mjs` kiểm cả `s3b_db.dll` và `s3b_file.dll` cùng thông báo `Missing ...` + `exit(1)`, rồi chép cả hai. DLL có ở `rust/target/.../release` và `build/bin` |
| Hiệu năng file 10 MB (D22/rủi ro 54) | TEST TAY | cần app GUI, không đo được ở đây |
| Checklist `git diff --stat` | PASS | 39 file tracked + file mới, đều thuộc B12–B14, F10–F15; không chạm `rust/`, `build/`, `internal/modules/bucket`, `frontend/src/pages/s3` |

## Ghi chú hiệu năng máy (không phải lỗi code)
Chạy `vitest run` toàn bộ với coverage ở cấu hình mặc định (timeout 5 s) bị 101 test timeout / assert lệch trong 15 file không thuộc phạm vi đổi (`ConnectModal*`, `DbProfileModal`, `SettingModal`, `TabDetail`, `SqlTabPage`, `SqlTabDetail`, `FindReplacePanel`, …), kèm cảnh báo `act(...)`, do máy quá tải (401 s). Chạy lại với `--maxWorkers=4 --testTimeout=30000`: 193/193 file, 4067/4067 test PASS, stderr sạch. Lần chạy mặc định có thể lặp lại lỗi này trên máy yếu; nếu CI fail thế, cân nhắc nâng `testTimeout`. `SqlTabPage.test.tsx` và `SqlTabDetail.test.tsx` nằm trong số fail đó (đều ở test cũ không đổi).

## Việc test tay còn lại
Hộp thoại Open/Save native (rủi ro 51: có hỏi ghi đè file đã có không), kéo thả thật (cả thả lên header, rủi ro 53), tab đang chạy query thật (RG-F11-08 mới mô phỏng bằng mock), DPI 125/150% và 3 cỡ giao diện (chấm chưa lưu, toolbar ở 1024 px cỡ large), đo mở file 10 MB (rủi ro 54), RG-B12-02, RG-B13-01 trên app thật, `memprobe` `nativeLoaded=false`, mở lại app giữ tab file và toast `filesMissing`.
## Tiến độ
- Xong.
<!-- end -->
