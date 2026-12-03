# go-tester — SP-20/sql_file_io — B12, B13, B14 — vòng 1 — 2026-12-02
- Trạng thái: XONG (PASS, không có lỗi cho go-backend)
- Phản hồi log: không có
## Cần xử lý
Không có.
## Kết quả
- `go test -count=1 -cover` (không `-race`: thiếu cgo) cho `internal/modules/db`, `setting`, `bucket`: PASS; `go vet` sạch. Coverage db 14.2%, setting 7.8%, bucket 0.9% (test chỉ nhắm hàm đã đổi).
- Test tạm đã xoá; `git status --porcelain -- '*_test.go'` rỗng.
- Test đã viết: db (`nativeLib.cancel` cancelProc=0; `loadDll/loadFileNative/loadNative` DLL thiếu báo tên DLL; RG-B12-01 callNativeRaw 3 dạng phản hồi + ctx huỷ gọi cancel + loader lỗi thử lại; `buildSqlFilesDropped`; `dropOutput` 7 case; `fileFail` map 6 mã + DBE022 + lỗi call; `readFile` raw byte-exact; `saveFile` 3 status + `expectedStamp` omit; `statFiles` rỗng không nạp; cô lập loader file/db). setting (RG-B14-01, RG-B14-02, workspace cũ). bucket (RG-B13-01: vùng sql/picker/nil không emit).
## Tiến độ
- Viết, chạy, dọn xong.
<!-- end -->
