# go-tester — SP-23/erd_gpui_trial — B1, RG-B1-01 — vòng 1 — 2026-12-29
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có
## Cần xử lý
không có

Ghi chú (không chặn):
- planner: RG-B1-01 ghi "test hiện có của `submoduleErdMng` và handler" nhưng repo chưa có test nào cho `OpenErd`, `TakeErdRequests`. Đã viết test hồi quy mới, PASS trên code hiện tại.
- planner / go-backend: §Case mới B1 b2 đòi stdin giống từng byte JSON native, còn B1 bước 2 dùng `json.Marshal(out.Body)`. `json.Marshal` nén khoảng trắng và đổi `<`, `>`, `&`, U+2028, U+2029 thành `\uXXXX` (cùng giá trị JSON). Dữ liệu test là JSON nén, không chứa các ký tự này, nên làm đúng bước 2 là pass; tên bảng có các ký tự đó không được test so byte.
## Kết quả
Chế độ: Sprint viết trước (B1). Code production không đổi. `go vet`: chưa chạy được trên code thật vì test mới chưa biên dịch.

### Test viết trước
| Test | Mã | PASS cũ / FAIL mới |
|---|---|---|
| `TestRGB101OpenErdAndTakeErdRequestsAreUnchanged` | RG-B1-01 | PASS cũ |
| `TestRGB101DbHandlerErdRequests` | RG-B1-01 | PASS cũ |
| `TestErdRustDefaultExePath`, `TestHasErdRust` | B1 b1 | FAIL mới (không biên dịch) |
| `TestOpenErdRustStartsTheExe`, `TestOpenErdRustMetadataFailure`, `TestOpenErdRustWithoutExe`, `TestOpenErdRustStartFailure` | B1 b2 | FAIL mới |
| `TestStartErdRustWritesAllOfStdin`, `TestOpenErdRustProcessOutlivesTheCall`, `TestStartErdRustMissingExe`, `TestStartErdRustLogsExitCode` | B1 b3 | FAIL mới |
| `TestDbHandlerErdRust` | B1 b4 | FAIL mới |

- FAIL mới: `go test -tags portable -gcflags=-e` chỉ báo `undefined` cho `HasErdRust`, `OpenErdRust`, `erdRustMng`, `DBE034`.
- PASS cũ: chạy với `-overlay` (thư mục tạm) bỏ phần test mới; cả hai package PASS.
- Kiểm tính đúng của test: chạy với một bản cài đặt tạm qua `-overlay` ngoài repo (đã xoá), PASS, lặp 5 lần PASS, `go vet` sạch.
- B1 không có case `PERF`; test đếm: `openErdRust` gọi native đúng 1 lần mỗi lần mở, 0 lần khi thiếu exe.

### Kịch bản hồi quy của plan
| Mã RG | Tên test | Kết quả |
|---|---|---|
| RG-B1-01 | hai test `TestRGB101...` ở trên | PASS |

### Test Go (cho go-backend)
| File | Package | Số test |
|---|---|---|
| `internal/modules/db/submodule_erd_rust_mng_test.go` (tạo) | `./internal/modules/db/` | 10 |
| `internal/modules/db/submodule_erd_mng_test.go` (tạo) | `./internal/modules/db/` | 1 |
| `internal/handlers/db_handler_test.go` (thêm 2 test cuối file) | `./internal/handlers/` | 2 |

Chạy: `go test -count=1 ./internal/modules/db/ ./internal/handlers/`.

Tên test dựa vào (ngoài §Hợp đồng): field `Module.erdRustMng`, field `exePath`, `start` (giá trị mặc định được test gọi thẳng, nên chữ ký `startErdRust` tuỳ chọn); `start` mặc định và `Wait` lỗi phải log bằng logger truyền vào `NewModule` (mức WARN, có mã thoát); log lỗi mở ở mức ERROR, có lỗi và `profileId`; `HasErdRust` luôn `Result=true`.

Test tiến trình con: chính exe test, chế độ helper qua `init()` và biến môi trường `S3B_TEST_ERD_HELPER_ADDR` (TCP loopback). Không dùng `Sleep`; case huỷ ctx có một hạn đọc 300 ms để thấy tiến trình con còn sống.

### Không test được
- `CREATE_NO_WINDOW` trong `erd_rust_windows.go`: không quan sát được từ test.
- `erd_rust_other.go`: không chạy được trên Windows.
- Nhánh `json.Marshal` lỗi: `callNativeRaw` chỉ trả JSON hợp lệ.
- Coverage package: chưa đo (chưa biên dịch).
