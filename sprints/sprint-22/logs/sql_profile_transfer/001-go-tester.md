# go-tester — SP-22/sql_profile_transfer — B1, B2, RG-B1-01..04, RG-B2-01 — vòng 1 (đỏ) — 2026-12-21
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có
## Cần xử lý
- Cần hỏi người dùng / báo planner (giả định tên symbol, plan chưa chốt): test B2 dùng `Module.profileFileMng` (field), `Module.ImportDbProfile(models.ImportProfileInput)`, `profileFileMng.exportTo(input, choosePath)` và hằng `DBE027..DBE033`, `DBS003`, `DBS004`, `DBW002` trong package `db`. go-backend cần đặt đúng tên này (hoặc báo để sửa test).
- Giả định hành vi plan chưa nói rõ: `exportTo` của SQL tự thêm `.json` nếu thiếu; tên file gợi ý là `SafeFileName(name)+".json"`; `DBW002.fields` dùng đúng `SQLite file`, `CA certificate`.
- Không test được: `ChooseDbImportFile` và `ChooseSaveJSON`/`ChooseOpenJSON` (hộp thoại Wails), kết nối `ConnectDb` sau khi nhập (cần DLL native).
## Kết quả
Test đỏ (go test -tags portable):
| Test | Mã | PASS cũ / FAIL mới |
|---|---|---|
| profile: TestExportImportRoundTrip, TestExportTo, TestImportProfileFailures, TestImportProfileUniqueName | RG-B1-01..03 | PASS (chạy được trên code gốc) |
| utils: TestSafeFileName, TestIsUnsafePath, TestExpandHome, TestUniqueName (kỳ vọng đã đối chiếu với hàm cũ qua bản scratch, 42 case PASS) | RG-B1-04 | FAIL biên dịch (chưa có symbol) |
| db: TestCreateDbProfileAllProviders | RG-B2-01 | PASS (đối chiếu qua bản scratch trên code gốc) |
| utils: TestProfileFileConstants, TestUniqueNameMaxRunes, TestReadLimited, TestWriteJSONFile | B1 mới | FAIL biên dịch |
| db: TestExportImportRoundTrip (7 provider x 2), TestExportDropsNoPassword, TestExportTo, TestImportDbProfileFailures (15 case), TestImportDbProfileNames, TestImportDbProfileMissingPaths | B2 mới | FAIL biên dịch |

Test Go (tạo mới):
- internal/modules/profile/submodule_file_mng_test.go (package profile)
- internal/pkg/utils/path_test.go, internal/pkg/utils/profile_file_test.go (package utils)
- internal/modules/db/submodule_profile_file_mng_test.go (package db)
Case "file SQL vào module S3 -> PFE012" nằm trong TestImportProfileFailures. `go vet` package profile sạch; utils và db chưa biên dịch (đỏ có chủ đích).
