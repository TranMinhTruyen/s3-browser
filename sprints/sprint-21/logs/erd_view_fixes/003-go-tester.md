# go-tester — SP-21/erd_view_fixes — T1 — vòng 1 — 2026-12-16
- Trạng thái: XONG (PASS, không có lỗi cho go-backend)
- Phản hồi log: không có
## Cần xử lý
- Báo cho planner: không có.
- Lỗi cho go-backend: không có.
## Kết quả
- `go test -count=1 ./internal/modules/db/`: PASS (2 test). `go vet`: sạch. Coverage package 4,6% (chỉ chạy test ERD).
- Đã xoá file test tạm: CÓ (`git status --porcelain -- '*_test.go'` rỗng).
## Test đã viết (file `internal/modules/db/erd_start_test.go`, đã xoá)
- Dựng: `application.New(application.Options{})`, `newSubmoduleErdMng`; đọc `options` không export của WebviewWindow bằng reflect+unsafe.
- `TestErdStartState`: StartState = WindowStateMaximised; các option cũ không đổi (Name, URL, Frameless, 1280x800, Min 1024x640).
- `TestErdRegression`: mở lần hai không tạo cửa sổ mới; take trả 2 yêu cầu rồi slice rỗng không nil; thứ tự a,b,c; hook WindowClosing xoá window, mở lại tạo cửa sổ mới vẫn maximised; close khi đang mở và khi chưa mở không panic.
## Chưa phủ
- Cửa sổ thật có phóng to khi hiển thị: test tay (Wails không chạy trong test).
