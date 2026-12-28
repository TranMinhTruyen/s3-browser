# go-tester — SP-22/sql_editor_tools — B1, RG-B1-01, RG-B1-02 — vòng 1 — 2026-12-22
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có
## Cần xử lý
không có
## Kết quả
- Chế độ: đỏ. go test trên code hiện tại: FAIL (build failed ở `internal/modules/setting` và `internal/handlers` vì chưa có field, hằng, method, handler).

### Test đỏ
| Test | Mã | PASS cũ | FAIL mới |
|---|---|---|---|
| `TestSaveSettings_KeepsOldBehaviour` (module_test.go) | RG-B1-01 | PASS (mặc định và `-tags portable`) | |
| `TestGetSettings_KeepsOldBehaviour` (module_test.go) | RG-B1-02 | PASS (mặc định và `-tags portable`) | |
| `TestSaveSettings_KeepsSqlEditorFontSize` (module_test.go) | B1 bước 1, 2, 3 | | FAIL: không biên dịch |
| `TestGetSettings_SqlEditorFontSize` (module_test.go) | B1 bước 1, 2 | | FAIL: không biên dịch |
| `TestSqlEditorFontSizeRange` (submodule_setting_mng_test.go) | B1 bước 2 | | FAIL: không biên dịch |
| `TestSetSqlEditorFontSizeAction` (submodule_setting_mng_test.go) | B1 bước 4 | | FAIL: không biên dịch |
| `TestSettingHandler_SetSqlEditorFontSize` (setting_handler_test.go) | B1 bước 4, "Tiêu chí xong" | | FAIL: không biên dịch |
| `TestSettingHandler_SetSqlEditorFontSizeErrors` (setting_handler_test.go) | B1 bước 4 (STE004, STE002) | | FAIL: không biên dịch |

RG chạy PASS trước khi thêm test mới; sau đó cùng package không biên dịch cho tới khi B1 xong.

### Test Go (cho go-backend)
- `internal/modules/setting/module_test.go` (tạo), package `setting`, 4 test
- `internal/modules/setting/submodule_setting_mng_test.go` (tạo), package `setting`, 2 test
- `internal/handlers/setting_handler_test.go` (tạo), package `handlers`, 2 test
- Lệnh: `go test -count=1 ./internal/modules/setting/ ./internal/handlers/`
- Tên mà test dùng: field `SqlEditorFontSize`; hằng `minSqlEditorFontSize`, `maxSqlEditorFontSize`; `submoduleSettingMng.setSqlEditorFontSize(size int) error`; `SettingHandler.SetSqlEditorFontSize(size int) models.Output[bool]`. Tên method ở `Module` test không phụ thuộc.

### Kiểm chính các test
- Chạy với bản cài đặt tạm ngoài repo (`go test -overlay`, không sửa code production): PASS `-count=5` (mặc định) và `-count=1 -tags portable`. Không dùng `-cover` cùng `-overlay` được (coverage đọc file gốc, build lỗi giả).
- Không test nào SKIP; không cần keyring, DLL hay mạng.
- `gofmt -l` sạch.

### Coverage package
- `internal/modules/setting`: 40.4% (chỉ với test RG, code hiện tại).

### Ghi chú
- Test trỏ `AppData`/`XDG_CONFIG_HOME`/`HOME` vào thư mục tạm, dùng appName riêng; không đụng cài đặt thật.
- Case "ghi file lỗi" (file chỉ đọc) chỉ được thêm trên Windows; mọi HĐH đều có case đường dẫn không dùng được → STE002.
- `verify` có thể CẢNH BÁO "File Go đổi có test" cho `models/setting/setting_output.go`, `setting_input.go`: chỉ thêm field, được phủ qua test module.

### Không test được
- `save`: nhánh bật tự khởi động (`LaunchOnStartup: true`) và lỗi `setAutostart` → STE003: ghi registry thật. RG-B1-01 chỉ gửi `LaunchOnStartup: true` khi build không hỗ trợ tự khởi động.
- `go test -race`: không có cgo, không chạy.
