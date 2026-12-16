# go-tester — SP-21/erd_view — B9, B10 — vòng 1 — 2026-12-15
- Trạng thái: XONG (PASS, không có lỗi cho go-backend)
- Phản hồi log: không có
## Cần xử lý
- Báo cho planner: không có.
- Lỗi cho go-backend: không có.
## Kết quả
- `go test -count=1 -cover ./internal/modules/db/ .`: PASS, 69 test/subtest (0 FAIL, 0 SKIP), chạy `-count=5` vẫn PASS. `go vet`: sạch.
- `-race`: không chạy được (không có gcc/cgo trên máy). Phần chạy đồng thời kiểm bằng goroutine nhưng chưa có race detector.
- Coverage package `internal/modules/db`: 36,9% toàn package. Hàm đã đổi: attach, mainDatabase, emitConn, removeProfile, createForeignKey, openDatabase, `submoduleErdMng.{open,take,close}` 100%; closeDatabase 84,2% (nhánh tab/pending cũ ngoài phạm vi).
- Đã xoá file test tạm: CÓ (`git status --porcelain -- '*_test.go'` rỗng).
## Test đã viết (xoá sau khi chạy, viết lại theo bảng này)
- `internal/modules/db/erd_regression_test.go`: dùng `fakeNative` (`nativeCaller` giả), `application.New(application.Options{})` dùng chung, SQLite in-memory cho `db_profiles`, listener `db:connection-changed` thu event theo thứ tự.
  - `TestCreateForeignKey`: dryRun không message (+kiểm params gửi native); chạy thật đúng một DBS002 (type S, `name`); chưa kết nối DBE014 (không gọi native); database chưa mở DBE017; sqlError DBE006 kèm errorDetail và `name`; readOnly DBE023; SQLite dùng kết nối chính; ctx huỷ trước, huỷ giữa lúc native chạy: im lặng (Result=false, không message); native cancelled khi ctx còn sống DBE004; không phát event.
  - `TestConnectionChangedAttach`: server (database đăng nhập), SQLite (rỗng), raced (không phát, đóng kết nối mới, không đè main), `connect` hồ sơ đã lưu hai lần (RG-B9-01: một event, một lần `open`), connect lỗi DBE016/DBE012 không phát.
  - `TestConnectionChangedOpenDatabase`: database mới phát true; database đăng nhập/đã mở không phát; chưa kết nối DBE014; SQLite DBE001; lỗi mở DBE016; bị `closeDatabase` giữa chừng (im lặng, không phát, đóng kết nối vừa mở); hồ sơ ngắt giữa chừng (chỉ event false của disconnect).
  - `TestConnectionChangedCloseDatabase`: đang mở phát false, Output cũ; database đăng nhập phát false và không `close` native; chưa mở/hồ sơ chưa kết nối/SQLite không phát; event phát trước native `close`; close chậm + mở lại: event cuối `connected:true` và database đang mở.
  - `TestConnectionChangedDisconnect`: disconnect (một event rỗng/false, đóng 2 kết nối), SQLite, hồ sơ chưa kết nối (không phát, Output cũ), tab chỉ của hồ sơ bị xoá, xoá hồ sơ (`submoduleProfileMng.delete`) phát một event và xoá dòng, xoá hồ sơ chưa kết nối không phát, `closeAll` không phát.
  - `TestConnectionChangedListenerReentrant`: listener gọi `mainOf`, `dbConnOf` và `mu.Lock` không treo, thấy trạng thái đã cập nhật.
  - `TestConnectionChangedConcurrent`: 20 goroutine open/close, mỗi database true/false cân bằng.
  - `TestErdTake`, `TestErdOpen` (2 lần = 1 cửa sổ + 2 event; 32 goroutine = 1 cửa sổ + đủ 32 yêu cầu theo take; hook đóng rồi mở = cửa sổ mới; hook cũ gọi muộn không xoá cửa sổ mới; open và hook đồng thời không treo), `TestErdClose` (chưa mở; sau hook), `TestErdCloseDoesNotHoldLock`.
- `internal/modules/db/erd_real_regression_test.go`: `TestCreateForeignKeyRealPostgres` chạy thật với `s3b_db.dll` (release mới nhất, chép cạnh exe test rồi xoá) và PostgreSQL test-env (mật khẩu đọc từ `test-env/db/db.env`, không ghi vào log): dryRun không tạo FK và không message; chạy thật tạo FK + một DBS002 `name`; tạo lần hai cùng tên → DBE006 kèm errorDetail gốc của PostgreSQL; hành động `BOGUS` → DBE001. Bảng `s3b_gt_*` được DROP sau test. PASS thật (không skip).
- `main_regression_test.go`: `TestBackgroundColour` 10 tổ hợp theme x osDark (dark/light/auto/rỗng/`DARK`/lạ) + `utils.WindowBackground`.
## Bảng RG
| Mã RG | Test | Kết quả |
|---|---|---|
| RG-B9-01 | `TestConnectionChangedAttach/connect from saved profile`, `.../connect failure`, `TestConnectionChangedDisconnect` (disconnect, delete), `TestConnectionChangedOpenDatabase`, `TestConnectionChangedCloseDatabase` (Output như cũ, không treo) | PASS |
| RG-B10-01 | `TestBackgroundColour` (main) | PASS |
## Chưa phủ
- Cửa sổ thật: app không chạy trong test nên `Focus`, `UnMinimise`, `Close` thật và xoá cửa sổ khi Wails huỷ là no-op (impl nil); chỉ kiểm logic của submodule và hook (kích bằng `HandleWindowEvent`). Server mode, thoát app khi đóng cửa sổ chính (`main.go` hook `WindowClosing`), nền không nháy: test tay theo log 004.
- "Không phát event khi giữ `m.mu`": Wails xếp event vào inbox bất đồng bộ nên không bắt được lỗi giữ khoá bằng hook; đã kiểm gián tiếp (listener thấy trạng thái đã cập nhật và lấy được khoá ghi, không treo). Kiểm chắc chắn bằng đọc code: `emitConn` luôn gọi sau `Unlock` ở attach, removeProfile, openDatabase, closeDatabase.
- Không có race detector (không cgo).
- MySQL/SQL Server thật cho `createForeignKey` không chạy (ngoài yêu cầu; do rust-tester phủ ở `rust/tests/create_foreign_key.rs`).
## Tiến độ
- Viết và chạy toàn bộ test, PASS; đã xoá file test, `git status` không còn `*_test.go`.
<!-- end -->
