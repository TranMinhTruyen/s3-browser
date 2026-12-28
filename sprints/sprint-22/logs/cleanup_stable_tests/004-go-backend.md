# 004 go-backend: B1 dọn code chết, comment sai, file thừa

## Đã làm
- Xoá (rm thường): `scripts/build-dev.ps1`, `scripts/winres/winres.json` (thư mục `scripts/` rỗng nên mất), `.hintrc`. Grep tên (trừ sprints, memory, node_modules, target): chỉ còn `go.mod`/`go.sum` có `github.com/tc-hib/winres` (dependency gián tiếp của Wails, không liên quan file đã xoá); `.vscode/` không tham chiếu `build-dev`/`.hintrc`.
- Sửa dòng 1 comment `internal/db/schemas/` -> `internal/pkg/db/schemas/` trong `000001_init.sql`, `000003_db_profiles.sql` (sed, không đổi kiểu xuống dòng, không đụng câu SQL).

## Công cụ
- `go build ./...`: đạt.
- `golangci-lint` (`go tool golangci-lint run ./...`; bản cài sẵn trên PATH build bằng Go 1.26 nên lỗi cấu hình): 0 issues.
- `deadcode ./...` và `deadcode -test ./...`: không báo symbol nào. Không xoá symbol Go nào.
- `cargo clippy --workspace --all-targets -- -W dead_code -W unused`: 0 cảnh báo. `cargo build --workspace`: đạt.
- Quét `pub fn/const/static/struct/enum/type` trong `rust/src`, `rust/crates/*/src`: không tên nào chỉ xuất hiện 1 lần trong `rust/`. Không xoá symbol Rust nào.
- `TODO|FIXME|HACK` trong Go, Rust: 0 kết quả.

## Symbol đã xoá: không có. Giữ lại: không có mục công cụ báo.
- Handler Go có trong binding mà FE không gọi: chưa liệt kê (cần đối chiếu `frontend/src`, ngoài phạm vi file được sửa); không xoá gì theo quyết định kỹ thuật.

## Hàm đổi thân: không có (chỉ comment .sql và xoá file).

## Báo cho planner
- `golangci-lint` trên PATH build bằng Go 1.26 < 1.27 nên không chạy được; dùng `go tool golangci-lint`.
- Danh sách handler không được FE gọi chưa lập (không có hàm nào bị xoá nên không chặn task); nếu cần, giao cho bước đối chiếu bindings ở F1.
