# go-backend — SP-22/sql_editor_tools — B1, RG-B1-01, RG-B1-02 — vòng 1 — 2026-12-22
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/sql_editor_tools/001-go-tester.md
- Tiếp tục từ: không có
## Cần xử lý
không có
## Thiết kế
- B1: field `SqlEditorFontSize` ở cuối `AppSettings`, `SaveSettingInput`; `validSqlEditorFontSize(size) bool` dùng chung cho `sanitize`, `validate`, module. `setSqlEditorFontSize(size) error` giữ `mu`, đọc, đổi một trường, ghi. `Module.SetSqlEditorFontSize(size) Output[bool]`: ngoài khoảng STE004, lỗi đọc/ghi STE002; handler chỉ gọi module.
  Vì sao: dùng lại `mu`, `file` và mã lỗi có sẵn; `save` chỉ thêm một dòng giữ cỡ hiện tại. Ước lượng +45 dòng.
## Kết quả
### Test Go
- `go test -count=1 ./internal/modules/setting/ ./internal/handlers/`: PASS (mặc định và `-tags portable`). Bản mặc định, chạy `-v`: 41/41 dòng PASS (gồm subtest, 8 test cấp cao), 0 FAIL, 0 SKIP.
- Không sửa `*_test.go`: CÓ.

### File đã sửa
- `models/setting/setting_output.go`, `models/setting/setting_input.go`
- `internal/modules/setting/submodule_setting_mng.go`, `internal/modules/setting/module.go`
- `internal/handlers/setting_handler.go`

### Function đã sửa (cho go-tester)
- `sanitize` (submodule_setting_mng.go): cỡ khác 0 và ngoài 8..32 thành 0.
- `validate`: cỡ khác 0 và ngoài 8..32 là lỗi (SaveSettings trả STE004).
- `submoduleSettingMng.save`: luôn giữ `SqlEditorFontSize` đang lưu, bỏ giá trị input.
- Mới: `validSqlEditorFontSize`, `submoduleSettingMng.setSqlEditorFontSize`, `Module.SetSqlEditorFontSize`, `SettingHandler.SetSqlEditorFontSize`.

### API cho frontend
- `SetSqlEditorFontSize(size: number): Output<boolean>` trong `@wails/S3Browser/internal/handlers/settinghandler`. 0 hoặc 8..32: `Body=true`, không message. Ngoài khoảng: STE004; đọc/ghi file lỗi: STE002 (`Result=false`).
- `AppSettings.sqlEditorFontSize?: number` và `SaveSettingInput.sqlEditorFontSize?: number`: bằng 0 thì key vắng mặt (`omitempty`); `SaveSettings` bỏ qua giá trị gửi lên.
- Không có message code, event mới.

## Wails bindings
- Lệnh sinh: `go tool wails3 generate bindings -f "-tags=wailsgen" -clean=true -ts`: THÀNH CÔNG
- tsc --noEmit: FAIL (17 lỗi, tất cả trong `src/test/**` của test đỏ F3 chưa làm: thiếu `sqlEditorFontSize`, `changeSqlEditorFontSize`, `SQL_EDITOR_*`; 0 lỗi ngoài test)
- Bindings cũ: KHÔNG
- `go tool sqlc generate`: không chạy (không đổi SQL)

### Binding thay đổi
| File | Loại (mới/xoá/sửa) | Hàm / model thay đổi |
|---|---|---|
| `S3Browser/internal/handlers/settinghandler.ts` | sửa | thêm `SetSqlEditorFontSize` |
| `S3Browser/models/setting/models.ts` | sửa | `AppSettings`, `SaveSettingInput` thêm `sqlEditorFontSize?` |

### Chỗ frontend cần sửa
- Không có import tới binding đã mất; phần dùng binding mới là F3 (react-frontend).

## s3b-check verify --only go --skip-tests --base origin/SP-22/release
ĐẠT: go vet, go build, golangci-lint, File Go đổi có test, alias.go, message code đều PASS. Một CẢNH BÁO "Test cũ không bị sửa" ở 5 file test frontend do react-tester sửa (plan §Test "Test cũ được phép sửa"), không do task này.
