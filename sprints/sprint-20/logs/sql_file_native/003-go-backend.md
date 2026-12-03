# go-backend — SP-20/sql_file_native — B11 — vòng 1 — 2026-12-01
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
Báo cho planner: không có.
## Kết quả
- File sửa: `build/Taskfile.yml` (build:dll, copy:dll), `build/windows/Taskfile.yml` (-DARG_FILE_DLL ở hai nhánh makensis), `build/windows/nsis/project.nsi` (File "${ARG_FILE_DLL}").
- Lệch plan: lệnh copy dùng hai `Copy-Item` liên tiếp thay vì `foreach ($n ...)`, vì Task (shell sh) expand `$n` thành rỗng, PowerShell báo ParserError.
- Kiểm: `go tool wails3 task windows:build` (kéo build:dll + copy:dll) ra `build/bin/s3b_db.dll` (26.5 MB) và `s3b_file.dll` (714 KB). `common:build:dll` đứng riêng không chép vào bin (copy:dll internal). Máy không có `makensis` nên chưa kiểm installer (RG-B11-01 phần installer: test tay). Portable dùng cùng copy:dll nên có hai DLL.
- Không có Go code/binding đổi: không chạy lại bindings.
## Tiến độ
- B11 xong: 3 file build sửa, build windows pass.
<!-- end -->
