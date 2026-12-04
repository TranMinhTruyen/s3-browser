# Backend (Go)

> Tách từ `CLAUDE.md`. `CLAUDE.md` (luật chung, mục 1–4) vẫn áp dụng; file này chỉ nạp khi agent cần lớp này.

## Chọn Go hay Rust cho chức năng mới

- Trước khi làm một chức năng mới bằng Go, đánh giá chức năng đó có tốn nhiều tài nguyên không: xử lý hoặc giữ dữ liệu lớn trong RAM (hàng nghìn dòng/object trở lên, file lớn), tính toán nặng CPU (parse, chuyển đổi, nén, mã hoá, so sánh dữ liệu lớn), hoặc chạy lâu/song song nhiều.
- Nếu có thì để **Rust làm** (thêm `method` trong `s3b_db.dll`, theo phân lớp và hợp đồng FFI ở `rust.md`). Go chỉ là cầu nối: nhận input từ WebView, kiểm input, gửi request sang Rust, rồi chuyển nguyên kết quả Rust đã xử lý về WebView để hiển thị (như `modules/db`), không xử lý lại dữ liệu.
- Chức năng nhẹ (CRUD cấu hình, profile, setting, gọi API trả ít dữ liệu) vẫn viết bằng Go.
- `planner` ghi rõ ở plan chức năng nào làm bằng Rust, chức năng nào bằng Go, kèm lý do. Không chắc thì hỏi người dùng theo luật 3 ở mục 4 của `CLAUDE.md`.

## Cấu trúc

- `main.go` đăng ký các handler làm Wails service; `internal/app.go` khởi tạo module rồi truyền vào handler.
- Phân lớp: `internal/handlers/*_handler.go` (mỏng, chỉ gọi xuống module) → `internal/modules/<name>/module.go` (API public, có doc comment) → `submodule_<x>_mng.go`.
- Submodule: struct unexported `submoduleXxxMng`, constructor `newSubmoduleXxxMng`, method dạng `xxxAction` hoặc chữ thường.
- `internal/modules/global` giữ container kết nối dùng chung (map + `sync.RWMutex`, `S3Conn{Client, Presign, MinioAdmin, Transport}`). Các hàm `Remove*` trả về connection để bên gọi đóng **bên ngoài lock**.

## Output và message

- Mọi handler trả về `models.Output[T]` (`Result`, `MessageList`, `Body`). Tạo bằng `models.NewOutput[T]()`, dùng `output.AddMessage(...)`, `output.ThrowError(...)`.
- Lỗi luôn trả về bằng `return output.ThrowError(msg)` (đặt `Result=false` và thêm message); không tự gán `Result=false` rồi `AddMessage`. Cảnh báo dùng `cnst.MessageTypeWarn`, không dùng `MessageTypeError`.
- Message: `models.NewMessage` / `models.NewParamsMessage(cnst.MessageTypeX, cnst.<Module>, CODE, errorDetail, params)`.
- Mã message khai báo dạng `var` ở đầu `module.go`, comment là nội dung message. Format `<PREFIX><S|E|W><NNN>` (ví dụ `S3S001`, `S3E006`, `PFE001`, `MTE001`).
- Mỗi mã mới **phải có key** trong `frontend/src/locales/{en,vi,ja,zh-CN,zh-TW,ru,de}/messages/ipcMessage.json`.

## Model

- `models/<domain>/<name>_input.go` | `<name>_output.go`, json tag dạng camelCase.
- Mọi model mới phải được re-export trong `models/alias.go`.

## Context, event, log

- Handler nhận `ctx` thì truyền Wails call ctx xuống. Submodule bọc `context.WithTimeout(ctx, …)` và `context.AfterFunc(m.app.Context(), cancel)`.
- Context bị huỷ thì trả `Result=false` im lặng (không hiện lỗi).
- Field optional của AWS đọc qua `aws.ToX`.
- Event: hằng trong `modules/<x>/events.go`, tên dạng `domain:kebab-name`, đăng ký bằng `application.RegisterEvent[T]` trong `init()`.
- Logger: `slog`, `logger.With("component"|"submodules", name)`, attribute dạng key-value.
- Concurrency dùng `errgroup` với `SetLimit`. Secret mã hoá qua `utils.KeyManager`.

## Xác thực và kết nối

- Phiên đăng nhập OIDC chỉ nằm trong RAM ở backend; frontend chỉ giữ `sessionId`, không bao giờ lưu token.
- URL lấy từ IdP (issuer, endpoint discovery) phải qua `utils.IsSecureUrl`: chỉ `https`, hoặc `http` với host loopback.
- `newHTTPClient` luôn đặt `TLSClientConfig` (ít nhất `&tls.Config{}`), vì minio-go ghi thẳng vào đó khi dùng mTLS.

## Database

- SQLite (modernc) + goose migration trong `internal/pkg/db/schemas/NNNNNN_name.sql`.
- sqlc: query trong `internal/pkg/db/queries/<domain>/<snake_name>.sql`, chú thích `-- name: PascalName :one|many|exec`, code sinh ra ở `internal/pkg/db/sqlc`.
- SQL viết kiểu dấu phẩy đứng đầu dòng (leading commas).

## Lệnh

Kiểm tra toàn bộ (`go vet`, `go build`, golangci-lint, `sqlc diff` khi đổi `internal/pkg/db/queries|schemas`, cùng kiểm tĩnh không còn `*_test.go`, `alias.go`, message code đủ 7 ngôn ngữ) chạy bằng `s3b-check verify --only go` ở gốc repo (`go-backend` thêm `--skip-tests`), xem mục "Chạy lệnh và đọc output" của `docs/conventions/testing.md`. Tool không sinh code và không kiểm bindings: sinh bindings/sqlc và chạy dev vẫn bằng các lệnh dưới đây.

Tất cả tool Go được khai báo trong `tool (...)` của `go.mod` (wails3, sqlc, golangci-lint), luôn gọi qua `go tool`, không cần cài riêng:

- Format/lint (lặp hẹp): `go tool golangci-lint run ./...` theo `.golangci.yml` (errcheck, govet, staticcheck, lll 120, goimports, golines 120); thêm `--fix` để tự sửa format.
- Kiểm tra (lặp hẹp, ở gốc repo): `go vet ./...`, `go build ./...`.
- Sinh bindings: `go tool wails3 generate bindings -f "-tags=wailsgen" -clean=true -ts` (chạy qua skill `wails3-bindings` để có luôn bước kiểm tra frontend). Tag `wailsgen` bắt buộc: các model kết quả trong `models/db` có `MarshalJSON` (file `//go:build !wailsgen`) để Go chuyển nguyên JSON của Rust ra FE, mà generator render type có `MarshalJSON` thành `any`; thiếu tag thì `StatementResult`, `ExecuteSqlOutput`, `FetchRowsOutput` mất class và `tsc` báo lỗi. Build app và `go test` không dùng tag.
- Sinh sqlc: `go tool sqlc generate`.
- Chạy dev: `go tool wails3 task dev`.
