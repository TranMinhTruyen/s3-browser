# Backend (Go)

## Go hay Rust cho tính năng mới
- Việc nặng tài nguyên (dữ liệu lớn trong RAM: hàng nghìn dòng/object, file lớn; CPU nặng: parse, chuyển đổi, nén, mã hoá, diff dữ liệu lớn; chạy lâu hoặc song song nhiều) đưa sang **Rust** (một `method` mới trong đúng DLL, phân lớp và hợp đồng FFI ở `rust.md`). Go chỉ là cầu nối: nhận input từ WebView, kiểm tra, gửi sang Rust, trả nguyên kết quả của Rust về (như `modules/db`).
- Việc nhẹ (CRUD cấu hình, profile, setting, gọi API nhỏ) để ở Go.
- `planner` ghi rõ mỗi tính năng làm bằng Rust hay Go, kèm lý do; chưa chắc → hỏi người dùng (CLAUDE.md §4 luật 3).

## Cấu trúc
- `main.go` đăng ký handler làm service Wails; `internal/app.go` dựng các module và truyền cho handler.
- Các lớp: `internal/handlers/*_handler.go` (mỏng, gọi module) → `internal/modules/<name>/module.go` (API công khai, có doc comment) → `submodule_<x>_mng.go`.
- Submodule: struct không export `submoduleXxxMng`, constructor `newSubmoduleXxxMng`, method `xxxAction` hoặc chữ thường.
- `internal/modules/global` giữ các kết nối dùng chung (map + `sync.RWMutex`, `S3Conn{Client, Presign, MinioAdmin, Transport}`); `Remove*` trả kết nối về để bên gọi đóng nó **ngoài lock**.

## Kết quả trả về và thông báo
- Mọi handler trả `models.Output[T]` (`Result`, `MessageList`, `Body`) tạo từ `models.NewOutput[T]()`, dùng `output.AddMessage(...)`, `output.ThrowError(...)`.
- Lỗi luôn `return output.ThrowError(msg)`; không đặt `Result=false` rồi `AddMessage`. Cảnh báo dùng `cnst.MessageTypeWarn`, không dùng `MessageTypeError`.
- Thông báo: `models.NewMessage` / `models.NewParamsMessage(cnst.MessageTypeX, cnst.<Module>, CODE, errorDetail, params)`.
- Mã là các `var` ở đầu `module.go`, comment = nội dung thông báo; dạng `<PREFIX><S|E|W><NNN>` (`S3S001`, `S3E006`, `PFE001`, `MTE001`).
- Mỗi mã mới **cần key** trong `frontend/src/locales/{en,vi,ja,zh-CN,zh-TW,ru,de}/messages/ipcMessage.json`.

## Models
- `models/<domain>/<name>_input.go` | `<name>_output.go`, json tag dạng camelCase; mọi model mới được export lại trong `models/alias.go`.

## Context, event, logging
- Handler nhận `ctx` thì truyền ctx của lời gọi Wails xuống. Submodule bọc `context.WithTimeout(ctx, …)` và `context.AfterFunc(m.app.Context(), cancel)`. Context bị huỷ → `Result=false`, không báo gì.
- Trường AWS tuỳ chọn đọc qua `aws.ToX`.
- Event: hằng trong `modules/<x>/events.go`, tên dạng `domain:kebab-name`, đăng ký bằng `application.RegisterEvent[T]` trong `init()`.
- Logger: `slog`, `logger.With("component"|"submodules", name)`, thuộc tính key-value.
- Đồng thời: `errgroup` với `SetLimit`. Secret mã hoá qua `utils.KeyManager`.

## Auth và kết nối
- Phiên OIDC chỉ nằm trong RAM của backend; frontend chỉ giữ `sessionId`, không giữ token.
- URL của IdP (issuer, endpoint discovery) phải qua `utils.IsSecureUrl`: chỉ `https`, hoặc `http` trên loopback.
- `newHTTPClient` luôn đặt `TLSClientConfig` (ít nhất `&tls.Config{}`); minio-go ghi vào đó cho mTLS.

## Database
- SQLite (modernc) + migration goose trong `internal/pkg/db/schemas/NNNNNN_name.sql`.
- sqlc: query trong `internal/pkg/db/queries/<domain>/<snake_name>.sql`, `-- name: PascalName :one|many|exec`, sinh ra `internal/pkg/db/sqlc`.
- SQL đặt dấu phẩy ở đầu dòng.

## Lệnh
Kiểm đầy đủ (`go vet`, `go build`, `go test -count=1 ./...`, golangci-lint, `sqlc diff` khi `internal/pkg/db/queries|schemas` đổi, kiểm tĩnh: `alias.go`, mã thông báo đủ 7 ngôn ngữ): `s3b-check verify --only go` ở gốc repo (`go-backend` thêm `--skip-tests`, bỏ `go test`), xem `testing.md` §Chạy lệnh. Công cụ này không sinh code và không kiểm bindings. Mọi công cụ Go nằm trong `tool (...)` của `go.mod`, luôn chạy `go tool ...`:
- Lint hẹp: `go tool golangci-lint run ./...` (`.golangci.yml`: errcheck, govet, staticcheck, lll 120, goimports, golines 120); `--fix` để format.
- Kiểm hẹp: `go vet ./...`, `go build ./...`.
- Bindings: `s3b-check bindings` (build, sinh, so khác biệt, kiểm import và tsc). Lệnh sinh bên trong, chỉ chạy tay khi tool lỗi: `go tool wails3 generate bindings -f "-tags=wailsgen" -clean=true -ts` (skill `wails3-bindings` là tài liệu nền). Bắt buộc có tag `wailsgen`: các model kết quả trong `models/db` có `MarshalJSON` (`//go:build !wailsgen`) để Go chuyển nguyên JSON của Rust, và generator hiển thị các kiểu đó thành `any`; thiếu tag thì `StatementResult`, `ExecuteSqlOutput`, `FetchRowsOutput` mất class và `tsc` lỗi. Build app và `go test` không dùng tag này.
- sqlc: `go tool sqlc generate`. Dev: `go tool wails3 task dev`.
