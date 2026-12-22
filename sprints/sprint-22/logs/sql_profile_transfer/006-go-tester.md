# go-tester — SP-22/sql_profile_transfer — B1, B2 — bổ sung (sửa lint) — 2026-12-21
- Trạng thái: XONG
- Phản hồi log: 004-go-backend.md
- Tiếp tục từ: không có
## Cần xử lý
- Không có. golangci-lint không chạy được ở máy này (build bằng go1.26, repo yêu cầu 1.27): 4 dòng đã sửa tay theo lll/golines (120 cột, tab 4), cần chạy lại lint ở verifier.
## Kết quả
- Sửa 4 dòng lint: `internal/modules/db/submodule_profile_file_mng_test.go` (163 tách biến `sqliteCfgLost`, 341 nối chuỗi raw), `internal/modules/profile/submodule_file_mng_test.go` (70 xuống dòng tham số `exportFile`, 320 xuống dòng case "format lạ").
- Thêm 2 test `TestExportTo` (profile): "hộp thoại lỗi -> PFE010", "ghi file lỗi -> PFE010".
- `go test -tags portable ./internal/pkg/utils ./internal/modules/profile ./internal/modules/db`: PASS; `go vet` PASS.
- Không test được: `exportAction`, `chooseImport*`, `ChooseSaveJSON`, `ChooseOpenJSON` (hộp thoại Wails); nhánh `buildFile` lỗi và `Decrypt` lỗi của module db (cần hồ sơ hỏng trong DB, không dựng được bằng API).
- Không sửa code production.
