# go-backend — SP-22/sql_profile_transfer — B1, B2 (R2) — vòng 1 — 2026-12-21
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có
## Cần xử lý
- Test cần tester xem: golangci-lint (golines, lll) báo 4 lỗi ở file test của go-tester: `internal/modules/db/submodule_profile_file_mng_test.go:163,341`, `internal/modules/profile/submodule_file_mng_test.go:70,320`. Không sửa test.
## Thiết kế
- B1: `utils.SafeFileName/IsUnsafePath/ExpandHome` (path.go), `UniqueName/ReadLimited/WriteJSONFile/ChooseSaveJSON/ChooseOpenJSON` + hằng (profile_file.go) — chuyển nguyên hàm cũ, module profile gọi lại; lỗi như cũ (PFE011/PFE012...).
  Vì sao: hai module dùng một bản, không bản thứ hai. Ước lượng: +120 dòng utils, -120 dòng profile
- B2: `submoduleProfileFileMng` {exportTo, buildFile, chooseImport, readFile, importFile, uniqueProfileName} + `clearMissingPaths` — vào/ra/mã lỗi theo plan; import đi qua `profileMng.create`.
  Vì sao: dùng lại `validateConfig`, `create`, `utils.SealWithPassword`; ~250 dòng, 1 submodule mới
## Kết quả
- B1, B2 làm xong. File: `internal/pkg/utils/{path,profile_file}.go` (tạo), `internal/modules/profile/submodule_file_mng.go`, `internal/modules/db/{submodule_profile_file_mng.go (tạo),module.go}`, `internal/handlers/db_handler.go`, 7 `frontend/src/locales/*/messages/ipcMessage.json`.
- Test Go (`-tags portable`): profile, db, utils PASS (RG S3 PASS sau B1). Không sửa `*_test.go`.
- Bindings: THÀNH CÔNG (`dbhandler.ts` thêm ExportDbProfile, ChooseDbImportFile, ImportDbProfile). tsc còn lỗi chỉ ở test FE chờ F1/F2.
- s3b-check verify go: vet, build PASS; golangci-lint chỉ còn 4 lỗi trong file test.
