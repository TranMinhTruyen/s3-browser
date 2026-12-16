# go-backend — SP-21/erd_view — B10 + bindings B9/B10 — vòng 1 — 2026-12-15
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
- Báo cho planner: không có. Lệch nhỏ so với bước 2 của plan (đã được yêu cầu kiểm kỹ, ghi để planner biết): `open` không dùng `app.Window.GetByName("erd")` mà giữ con trỏ cửa sổ trong submodule (`window`, nil khi chưa mở hoặc đã bắt đầu đóng), xoá bằng hook `WindowClosing` của cửa sổ ERD. Hành vi ngoài giống plan.
- `s3b-check` không còn mục `go-tester` nào chặn.
## Kết luận kiểm tra Wails v3.1.0 (đọc source trong module cache, docs 403)
- Tạo cửa sổ từ goroutine binding: được. `NewWithOptions` -> `addAndRun` (khoá `windowsLock` ngắn) -> `Run` -> `InvokeSync(impl.run)` chạy trên luồng chính, goroutine binding chờ xong. Binding chạy ở goroutine (`go a.handleWindowMessage`), không phải luồng chính.
- Khoá chết khi giữ `mu` mà gọi API cửa sổ: không. `mu` chỉ lấy ở `open`/`take`/`close` (goroutine) và ở hook đóng ERD (goroutine `handleWindowEvent`); luồng chính không bao giờ chờ `mu`. Hook chạy đồng bộ trong `HandleWindowEvent` nhưng trên goroutine riêng, chỉ chờ `mu` rồi nhả. Không có vòng chờ.
- Hai lần `OpenErd` gần nhau: `mu` bao trọn bước "có cửa sổ chưa -> tạo", nên lần 2 chờ lần 1 tạo xong rồi thấy `window != nil` và chỉ focus. Không dùng `GetByName` vì WS_VISIBLE chưa chắc đã bật lúc WebView2 còn khởi tạo (không dùng `IsVisible` để quyết định được).
- `OpenErd` lúc cửa sổ `erd` đang đóng: `Close()` phát `WindowClosing`; hook (đăng ký bằng `RegisterHook`, chạy trước mọi listener kể cả listener mặc định đóng/huỷ cửa sổ) đặt `window=nil` dưới `mu` trước khi cửa sổ bị huỷ. `OpenErd` sau đó tạo cửa sổ mới. Chỉ còn khe rất hẹp: `OpenErd` lọt vào giữa lúc `Close()` được gọi và hook chạy thì `Focus` lên cửa sổ đang đóng (Wails bỏ qua vì `isDestroyed`) và yêu cầu nằm ở `pending`, sẽ được trang ERD của cửa sổ kế tiếp lấy; chấp nhận được.
- Handler `WindowClosing` của cửa sổ chính (listener, chạy trong goroutine riêng): chỉ gọi `Module.CloseErd` -> lấy `window` dưới `mu`, nhả `mu`, rồi `Close()` (`InvokeSync` chỉ đẩy event vào channel). Không đụng `windowsLock` (`cleanup` giữ khoá này trong `InvokeSync` trên luồng chính và gọi `window.Close()` từng cửa sổ; hook/handler của ta không chờ khoá đó nên không vòng chờ). Không gọi `Quit()`.
- Server mode: `serverWebviewWindow` là no-op (`run`, `focus`, `close` rỗng; `isMinimised` false). `NewWithOptions`, `RegisterHook`, `UnMinimise`, `Focus`, `Close` không panic, không lỗi; lần `OpenErd` đầu giữ `window` nên các lần sau chỉ focus (no-op). Event `db:erd-requested` vẫn phát.
- Event không payload: `application.RegisterEvent[application.Void]` và `Emit(name)` không data khớp kiểm tra của Wails (`Data == nil` hợp lệ cho `Void`).
## Kết quả
- Task B10: xong. Bindings cho B9 và B10: đã sinh.
- File tạo: `internal/modules/db/submodule_erd_mng.go`, `models/db/erd_input.go`, `internal/pkg/utils/window.go`.
- File sửa: `internal/modules/db/{module,events}.go`, `internal/handlers/db_handler.go`, `models/alias.go`, `main.go`.
  - `main.go`: cửa sổ chính thêm `Name: "main"`; `backgroundColour` gọi `utils.WindowBackground` (dark/auto+osDark = 36,36,36; còn lại 255,255,255, như cũ); `OnWindowEvent(WindowClosing)` gọi `app.DbHandler.CloseErd()` (`//wails:ignore`, không xuất ra binding).
  - `closeDatabase` do session chính đổi (phát event trước `closeConns`) giữ nguyên.
- API cho frontend:
  - `DbHandler.OpenErd(OpenErdInput{request: ErdRequest, dark}) -> Output<boolean>`: thêm request vào hàng chờ, mở cửa sổ `erd` (URL `/?window=erd`, 1280x800, min 1024x640, Frameless) hoặc UnMinimise+Focus; rồi phát `db:erd-requested`. Không có message code.
  - `DbHandler.TakeErdRequests() -> Output<ErdRequest[]>`: trả và xoá hàng chờ theo thứ tự; luôn là mảng (rỗng, không null).
  - Event `db:erd-requested` (không payload; hằng `DbErdRequested` trong `bindings/events`).
- Function đã sửa/mới (go-tester): mới `submoduleErdMng.open/take/close`, `Module.OpenErd/TakeErdRequests/CloseErd`, `DbHandler.OpenErd/TakeErdRequests/CloseErd`, `utils.WindowBackground`; sửa `backgroundColour` (main.go).
## Bindings
- Lệnh sinh `go tool wails3 generate bindings -f "-tags=wailsgen" -clean=true -ts`: THÀNH CÔNG (79 method, 17 event).
- tsc --noEmit: PASS. Bindings cũ: KHÔNG.
- File đổi: `internal/handlers/dbhandler.ts` (thêm `CreateForeignKey`, `OpenErd`, `TakeErdRequests`), `models/db/{index,models}.ts` + `models/{index,models}.ts` (thêm `CreateForeignKeyInput/Output`, `ErdRequest`, `OpenErdInput`, `DbConnectionChanged`, `DbSchemaChanged`, `DbOpenTable`), `events/index.ts` (hằng `DbConnectionChanged`, `DbErdRequested`, `DbOpenTable`, `DbSchemaChanged`, `SettingApplied`, `SettingSyncRequested`), `github.com/wailsapp/wails/v3/internal/{eventcreate.ts,eventdata.d.ts}` (kiểu payload event).
- Chỗ frontend cần sửa: không có (tsc PASS, không có import hỏng).
## Verify
- `s3b-check verify --only go --skip-tests`: ĐẠT (vet, build, golangci-lint, alias, message 7 ngôn ngữ, i18n, không còn `*_test.go`).
## Điểm cần test (go-tester)
- `take`: rỗng trả `[]` không phải nil; hai `open` rồi `take` trả đủ 2 request đúng thứ tự, lần `take` kế trả rỗng.
- `open`: gọi hai lần liên tiếp chỉ tạo một cửa sổ (đếm `Window.GetAll` tên `erd`); phát `db:erd-requested` mỗi lần; gọi đồng thời nhiều goroutine vẫn một cửa sổ (`-race`).
- `WindowBackground(true/false)` và `backgroundColour` (RG-B10-01): dark, light, auto x osDark ra đúng hai màu cũ.
- Hook đóng: sau khi cửa sổ ERD phát `WindowClosing`, `open` kế tiếp tạo cửa sổ mới; `close()` khi chưa mở không panic.
- Server mode: `open`/`close` không panic (nếu dựng được app server trong test).
## Test tay trên app thật (Windows)
1. Mở app, kết nối hồ sơ SQL, bấm mở ERD: cửa sổ ERD hiện (Frameless, 1280x800, nền đúng theo theme, không nháy trắng ở theme tối), nội dung hiện đúng yêu cầu.
2. Bấm mở ERD lần 2 cho bảng/database khác khi cửa sổ ERD đang mở: không có cửa sổ thứ hai; ERD được đưa lên trước và nhận thêm tab.
3. Thu nhỏ cửa sổ ERD rồi mở ERD từ cửa sổ chính: cửa sổ ERD khôi phục và lên trước.
4. Bấm mở ERD hai lần thật nhanh: chỉ một cửa sổ, đủ hai yêu cầu theo thứ tự.
5. Đóng cửa sổ ERD (nút X của ERD) rồi mở ERD lại ngay: cửa sổ mới hiện bình thường, nhận đúng yêu cầu; cửa sổ chính vẫn chạy.
6. Mở ERD rồi đóng cửa sổ chính: cửa sổ ERD đóng theo, ứng dụng thoát hẳn (không còn tiến trình `S3Browser.exe` trong Task Manager), không treo, không hộp thoại lỗi.
7. Đóng cửa sổ chính khi chưa mở ERD: thoát như cũ.
8. Theme sáng và auto (OS tối/sáng): màu nền cửa sổ chính và ERD đúng.
9. Ngắt kết nối hồ sơ khi ERD đang mở: ERD nhận `db:connection-changed` (kiểm theo F-task).
## Tiến độ
- B10 xong, bindings đã sinh, verify go ĐẠT.
<!-- end -->
