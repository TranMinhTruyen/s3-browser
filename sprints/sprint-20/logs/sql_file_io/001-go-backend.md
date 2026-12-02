# go-backend — SP-20/sql_file_io — B12, B13, B14 — vòng 1 — 2026-12-02
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
Báo cho planner: không có vướng mắc chặn. Ghi nhận (có sẵn từ trước, ngoài phạm vi): `GOOS=linux go vet ./internal/modules/db/` (tiêu chí B12) không chạy được: Wails buildguard đòi CGO/`purego` trên linux, và với `-tags purego` thì `nativeCaller` chỉ khai báo trong `native_windows.go` nên `submodule_native_mng.go` không biên dịch ngoài Windows (lỗi có từ trước B12).
## Kết quả
- File sửa: `internal/modules/db/{native_windows,native_other,module}.go`, `internal/handlers/db_handler.go`, `main.go`, `models/alias.go`, `models/setting/tab_output.go`, `internal/modules/setting/submodule_tab_mng.go`. File tạo: `internal/modules/db/{events,submodule_sql_file_mng}.go`, `models/db/{sql_file_input,sql_file_output,sql_file_output_json}.go`.
- `go build ./...`, `go vet ./...` pass; golangci-lint: không còn lỗi mới ở file đã đổi (lll/errcheck còn lại có sẵn từ trước).
- Bindings: sinh lại THÀNH CÔNG, `tsc --noEmit` PASS.
- Key `ipcMessage.json` cho DBE018-DBE022 thuộc F10 (react-frontend), chưa thêm.
## Tiến độ
- B12 xong: `loadDll(name, withInitCancel)`, `loadFileNative`, `cancel` bỏ qua khi `cancelProc==0`, `native_other` có `loadFileNative`.
- B13 xong: model, alias, DBE018-022, `submoduleSqlFileMng`, events, handler 5 method + `SqlFilesDropped`, listener `main.go`.
- B14 xong: `SqlTabFile`, `SqlTabItem.File`, kiểm đường dẫn rỗng.
- Bindings sinh lại, `tsc --noEmit` PASS.
<!-- end -->
