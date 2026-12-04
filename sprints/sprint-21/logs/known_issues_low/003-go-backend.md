# go-backend — SP-21/known_issues_low — B1 — vòng 1 — 2026-12-03
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
Báo cho planner: không có.
## Kết quả
- File sửa: `internal/modules/db/submodule_conn_mng.go`, `internal/modules/db/submodule_profile_mng.go`.
- `tabConnOf`: xét `closed` trước `err`; closed → đóng connId nếu mở được, trả `errTabClosed`.
- `closeAll`: đánh dấu `closed` mọi `pendingOpen` trong `m.opening` và `m.dbOpening` khi giữ `mu`.
- `prepare`: provider sqlite trả secret NULL, không `seal`.
- Function đã sửa cho go-tester: `tabConnOf`, `closeAll`, `prepare`.
- Wails bindings: không đổi (không đổi signature/model); sqlc: không.
- go build, go vet, golangci-lint: sạch.
## Tiến độ
- B1 xong, 3 bước + comment; build/vet/lint pass.
<!-- end -->
