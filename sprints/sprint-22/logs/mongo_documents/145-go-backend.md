# go-backend — mongo_documents — R16/B2 — vòng 1 — 2026-12-26
- Trạng thái: DỪNG: code B2 xong, test Go PASS, bindings THÀNH CÔNG; `s3b-check verify` còn FAIL golangci-lint với 3 lỗi đều ở file `*_test.go` (go-backend không được sửa)
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
### Test cần tester xem (go-tester) — mức: chặn `verify`
1. L1 `internal/modules/db/submodule_query_mng_test.go:659:1` — `File is not properly formatted (golines)`, dòng `if log := h.logs.String(); strings.Contains(log, "secret_column") || strings.Contains(log, "cell_value") {`.
2. L2 `internal/modules/db/cancel_registry_test.go:17:52` — `SA1029: should not use empty anonymous struct as key for value; define your own type to avoid collisions (staticcheck)`, dòng `parent := context.WithValue(context.Background(), struct{}{}, "parent")`.
3. L3 `internal/modules/db/submodule_query_mng_test.go:108:21` — `func (*queryFake).isCancelled is unused (unused)`.
- Tiêu chí xong: `s3b-check verify --only go --skip-tests --base origin/SP-22/release` có golangci-lint PASS.

## Thiết kế
- B2: `cancelRegistry{mu, running, early}` với `begin(ctx, id)` / `cancel(id)` (thêm, file mới) — vào: requestId; ra: ctx huỷ được + hàm gỡ; lỗi: không có (theo plan). `CancelDbRequest` trả `Result=true`, `Body=true`.
  `NewModule` tạo một registry gán cho `connMng.cancels`; constructor `queryMng` lấy lại cùng con trỏ (giữ chữ ký constructor). Bốn hàm gọi `begin` trước `withCallContext`; stream `begin` một lần.
  `stoppedScript` (bảng tình huống) và `cancelledCommit` tách riêng để `execute` không quá 50 dòng, `commitChanges` không thêm quá 10 dòng.
  Vì sao: dùng lại `failCall`, `closedMessage`, `timeoutText`; không cần interface hay goroutine dọn. Ước lượng: +140 dòng, 5 hàm mới. Thực tế khoảng +220 dòng (tính cả comment và 7 file message), 6 hàm mới (thêm handler), thiết kế không đổi.

## Kết quả
- Task: B2 code đã làm đủ. Không có "Báo cho planner".
- File sửa: `internal/handlers/db_handler.go`, `internal/modules/db/{module,submodule_conn_mng,submodule_native_mng,submodule_query_mng}.go`, `models/alias.go`, `models/db/{commit_input,query_input,query_output}.go`, `frontend/src/locales/{en,vi,ja,zh-CN,zh-TW,ru,de}/messages/ipcMessage.json`.
- File tạo: `internal/modules/db/cancel_registry.go`.
- Test viết trước → pass: `go test -count=1 -tags portable ./internal/modules/db/ ./internal/handlers/` exit 0; `-v`: 47/47 test cấp trên, 212/212 dòng `--- PASS` tính cả subtest, 0 FAIL, 0 SKIP (gồm test sẵn có của hai package). Không sửa `*_test.go`: CÓ.
- Đã rà lại: 17/17 file đã đổi (16 diff + 1 file mới); lỗi tự tìm thấy: không có. `execute` đúng 50 dòng không trống.
- Dòng chưa có test: không có (coverprofile: mọi dòng đã đổi trong `internal/` và `cancel_registry.go` đều được chạy).
- `go build`, `gofmt -l internal models`: sạch. `go tool sqlc generate`: không chạy (không đổi SQL).

### Function đã sửa (cho go-tester)
| Hàm | File | Hành vi mới |
|---|---|---|
| `cancelRegistry.begin`, `.cancel` (mới) | `internal/modules/db/cancel_registry.go` | Đăng ký/huỷ theo requestId; lệnh huỷ tới sớm được nhớ 1 phút; id rỗng bỏ qua |
| `Module.CancelDbRequest` (mới) | `internal/modules/db/module.go` | Huỷ theo id, trả ngay `Body=true` |
| `NewModule` | `internal/modules/db/module.go` | Tạo một registry dùng chung |
| `DbHandler.CancelDbRequest` (mới) | `internal/handlers/db_handler.go` | Chuyển tiếp xuống module |
| `submoduleConnMng.createForeignKey` | `submodule_conn_mng.go` | Huỷ được theo requestId |
| `newSubmoduleQueryMng` | `submodule_query_mng.go` | Lấy `conns.cancels` |
| `streamFetchAll` | `submodule_query_mng.go` | Đăng ký một lần cho cả stream; huỷ thì outcome `cancelled` |
| `execute` | `submodule_query_mng.go` | Huỷ được; câu `cancelled`/`notRun` giữ mã; dừng giữa chừng đi qua `stoppedScript` |
| `stoppedScript` (mới) | `submodule_query_mng.go` | Người dùng huỷ: không thông báo; hết giờ: DBW003; kết nối đóng: DBW004; chưa câu nào xong và không phải người dùng huỷ: lỗi như lời gọi thất bại |
| `commitChanges`, `cancelledCommit` (mới) | `submodule_query_mng.go` | Kind `cancelled`: DBW001 `{applied}`, kèm trước đó DBE015 khi hết giờ hoặc DBE004 khi kết nối đóng |
| `fetchRows` | `submodule_query_mng.go` | Huỷ được theo requestId |

### API cho frontend
- Binding mới `DbHandler.CancelDbRequest({requestId})` → `Output<boolean>`: `Result=true`, `Body=true`, không message.
- `requestId` (tuỳ chọn) ở input của `ExecuteSql`, `FetchRows`, `CommitTableChanges`, `CreateForeignKey` và JSON mở stream `db-fetch-rows`.
- `ExecuteSqlOutput.wrote: boolean`.
- `statements[].error.code` giữ nguyên `cancelled` / `notRun` (không đổi thành DBE006).
- Message mới: DBW003 `{timeout}`, DBW004. DBW001 `{applied}` dùng thêm cho commit bị huỷ giữa chừng. Không có event mới/đổi.

## Wails bindings
- Lệnh sinh: `go tool wails3 generate bindings -f "-tags=wailsgen" -clean=true -ts`: THÀNH CÔNG
- tsc --noEmit: PASS
- Bindings cũ: KHÔNG

### Binding thay đổi
| File | Loại (mới/xoá/sửa) | Hàm / model thay đổi |
|---|---|---|
| S3Browser/internal/handlers/dbhandler.ts | sửa | thêm: CancelDbRequest; đổi: ChooseDbFile, ChooseDbImportFile, ChooseSqlFiles, ChooseSqlSavePath, CloseDatabase, CloseDbTab, ConnectDb, DeleteDbProfileById, DisconnectDb, ExportDbProfile, OpenDatabase, OpenErd, TestDbConnection |
| S3Browser/models/db/index.ts | sửa | chỉ đổi phần thân hoặc chú thích |
| S3Browser/models/db/models.ts | sửa | thêm: CancelDbRequestInput |
| S3Browser/models/index.ts | sửa | chỉ đổi phần thân hoặc chú thích |
| S3Browser/models/models.ts | sửa | thêm: CancelDbRequestInput |

## s3b-check verify (`--only go --skip-tests --base origin/SP-22/release`)
| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| FFI an toàn | BỎ QUA | không đổi Rust |
| File Go đổi có test | CẢNH BÁO | `module.go`, `submodule_native_mng.go` không có `_test.go` cùng tên; dòng đã đổi được test ở file khác cùng package |
| alias.go | PASS | |
| Message code đủ 7 ngôn ngữ | PASS | mã mới: DBW003, DBW004 |
| Test cũ không bị sửa | CẢNH BÁO | các file được liệt kê thuộc `rust/` và `frontend/`, không phải của B2 |
| i18n đủ 7 ngôn ngữ | PASS | |
| Frontend | BỎ QUA | |
| go vet | PASS | |
| go build | PASS | |
| golangci-lint | FAIL | 3 lỗi, đều ở file test (L1–L3) |

- Lưu ý: `s3b-check bindings` không nhận `--base` (exit 2 "tham số lạ"), đã chạy không kèm.
