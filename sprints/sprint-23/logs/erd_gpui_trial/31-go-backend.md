# go-backend — SP-23/erd_gpui_trial — B1, RG-B1-01 — vòng 1 — 2026-12-29

- Trạng thái: XONG
- Phản hồi log: sprints/sprint-23/logs/erd_gpui_trial/27-go-tester.md, 29-rust-ui.md
- Tiếp tục từ: không có
## Cần xử lý
Không chặn:
- Dòng chưa có test: `erd_rust_other.go` (không chạy trên Windows); `CREATE_NO_WINDOW` ở `erd_rust_windows.go` không quan sát được từ test; nhánh `json.Marshal` lỗi (native chỉ trả JSON hợp lệ).
- planner: §Case mới B1 b2 ghi stdin giống từng byte JSON native, còn B1 bước 2 dùng `json.Marshal(out.Body)` (nén khoảng trắng, đổi `<`, `>`, `&`, U+2028, U+2029 thành `\uXXXX`, cùng giá trị JSON). Đã làm đúng bước 2.

## Thiết kế
- B1: `submoduleErdRustMng{logger, connMng, exePath, start}` (thêm), gồm `hasErdRust() Output[bool]`, `openErdRust(ctx, input) Output[bool]`, `findExe() (string, bool)`, và `startErdRust(logger, exe, args, stdin) error` trong hai file nền tảng. Không có exe, `Marshal` lỗi hoặc `start` lỗi thì `DBE034`; metadata lỗi thì chuyển nguyên message.
  Vì sao: dùng lại `connMng.schemaMetadata` (kết nối, timeout, huỷ); `findExe` dùng chung cho hai method. Hai `startErdRust` lặp vài dòng theo đúng plan và cặp file `native_*`. Ước lượng: +120 dòng.

## Kết quả
### File
- Tạo: `internal/modules/db/submodule_erd_rust_mng.go`, `erd_rust_windows.go`, `erd_rust_other.go`.
- Sửa: `internal/modules/db/module.go`, `internal/handlers/db_handler.go`, `frontend/src/locales/{en,vi,ja,zh-CN,zh-TW,ru,de}/messages/ipcMessage.json`.

### Test viết trước
- `go test -count=1 ./internal/modules/db/ ./internal/handlers/`: cả hai package PASS (13 test mới của go-tester: 13/13). Không sửa `*_test.go`.
- RG-B1-01: PASS.

### Function thêm (cho go-tester)
- `hasErdRust`, `openErdRust`, `findExe`, `newSubmoduleErdRustMng` (`submodule_erd_rust_mng.go`); `startErdRust` (`erd_rust_windows.go`, `erd_rust_other.go`).
- `Module.HasErdRust`, `Module.OpenErdRust` (`module.go`); `DbHandler.HasErdRust`, `DbHandler.OpenErdRust` (`db_handler.go`).

### API cho frontend
- Import từ `@wails/S3Browser/internal/handlers/dbhandler`.
- `HasErdRust()` → `Output<boolean>`: `body` true khi có `erd-gpui-trial.exe` cạnh exe app; không bao giờ có message. `body` false bị bỏ khỏi JSON (`omitempty`), FE nhận `undefined`.
- `OpenErdRust({request: {profileId, profileName, provider, database, schema}, dark})` → `Output<boolean>`: `body` true khi process đã mở. Lỗi mở: `DBE034` (Error, không tham số). Lỗi đọc metadata: message sẵn có. Lời gọi bị huỷ: `result` false, không message.
- Không event mới.

## Wails bindings
- Lệnh sinh: `go tool wails3 generate bindings -f "-tags=wailsgen" -clean=true -ts`: THÀNH CÔNG
- tsc --noEmit: PASS
- Bindings cũ: KHÔNG

### Binding thay đổi
| File | Loại (mới/xoá/sửa) | Hàm / model thay đổi |
|---|---|---|
| S3Browser/internal/handlers/dbhandler.ts | sửa | thêm: HasErdRust, OpenErdRust |

## s3b-check verify --only go --skip-tests
Kết luận tool: ĐẠT. go vet, go build, golangci-lint PASS; message code đủ 7 ngôn ngữ PASS (DBE034). CẢNH BÁO "Test cũ không bị sửa": `DbProfilesErd.test.tsx`, `DbProfilesFilter.test.tsx` (tester sửa, plan §Test hồi quy cho phép). Không chạy `sqlc generate` (không đổi query).

## Đã rà lại
5/5 file Go đã đổi và diff 7 file `ipcMessage.json`; không có lỗi.
