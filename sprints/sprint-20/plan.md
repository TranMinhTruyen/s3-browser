# Plan sprint-20

> Sprint chia **3 giai đoạn** (Q1=A):
> 1. **Đo nền (R1)**: viết công cụ đo (script PowerShell + Playwright tự động, job CI Windows chỉ đo kịch bản a trên mọi PR vào `SP-*/release` và `staging`), build bản release và bản đo (`devtools`), đo kịch bản a–f và i1–i4 kèm số nền thời gian restore/thao tác đầu sau idle (Q21=B), đo A5:SQL Mk-2 và Navicat.
> 2. **Dừng để người dùng duyệt**: orchestrator đưa bảng số đo, planner cập nhật plan này (chốt % giảm từng kịch bản (Q14), danh sách tối ưu cụ thể của R3/R2, bỏ hoặc thêm task) rồi hỏi người dùng duyệt.
> 3. **Tối ưu (R3 trước, rồi R2, Q13=A)**: chỉ làm các task đã được duyệt ở giai đoạn 2.
>
> **Trạng thái (cập nhật 2026-11-25, cuối giai đoạn 2).** Giai đoạn 1 đã có số đo nền **trước R4** (commit `eae30fe`, `sprints/sprint-20/measurements.md`). Người dùng đã trả lời Q14, Q27–Q33 (2026-11-25): mục tiêu tham vọng Q14=B nhưng **không reload** (Q29=A), chỉ dùng GC và cờ WebView2; điểm nào không đạt thì báo rõ kèm số đo và nguyên nhân, không coi là lỗi sprint. Đã bỏ N1, N2, B5, `FreeOSMemory` của B4 (Q30=A) và F3 (reload, Q29=A). Danh sách task cuối ở mục 6 "Giai đoạn 3". **Điều kiện bắt đầu giai đoạn 3:** người dùng merge PR #54 và #55 → lượt **M1** đo nền sau R4 bằng `test-env/mem-bench-all.ps1 -Runs 3` → mới làm task giai đoạn 3. **Chưa bắt đầu task nào của giai đoạn 3.**
>
> **R5f (file `.sql`, = R5 của `requirement.md`)**: mục 11, thêm 2026-12-01, trạng thái **SẴN SÀNG** (Q35–Q38 đã trả lời). Task, test, RG, checklist ở `plan/sql_file_native.md` và `plan/sql_file_io.md`.

## 1. Tóm tắt yêu cầu
- R1: Công cụ đo RAM chạy lại được. Đo Private Working Set của **cả cây process** (process Go có nạp `s3b_db.dll`, cùng mọi process `msedgewebview2.exe` con cháu của app), ghi riêng Go heap/runtime, DLL Rust, WebView2 (browser, renderer, GPU, utility) và JS heap. Đo 6 kịch bản a–f trên bản release, mỗi kịch bản 3 lần lấy trung vị. Đo A5:SQL Mk-2 và Navicat cùng cách. Số đo ghi vào báo cáo sprint kèm cách chạy lại. Theo Q21=B, R1 đo luôn số nền cho ngưỡng Q10: thời gian restore từ thu nhỏ tới khi UI vẽ xong, và thao tác đầu sau idle (cuộn list 10.000 object, mở tab).
- R2: Tối ưu những chỗ tốn RAM nhất theo số đo. Mỗi thay đổi có số đo trước/sau, không làm chậm (`elapsedMs` trang 10.000 dòng vẫn đạt mục 8 của `CLAUDE.md`, list 10.000 object không chậm hơn số đo nền) và không đổi hành vi.
- R3 (ưu tiên): Giảm RAM ở 4 trạng thái idle: i1 vừa mở, i2 đã xem dữ liệu rồi để yên, i3 sau khi đóng hết tab hoặc ngắt kết nối (≤ i1 + 10%, không tính DLL + tokio, Q9=A), i4 cửa sổ thu nhỏ hoặc chạy nền. Quay lại từ idle hoặc thu nhỏ: restore ≤ 300 ms, thao tác đầu sau idle chậm hơn nền ≤ 100 ms (Q10=A; "nền" là số R1 đo theo Q21=B).
- R4 (thêm 2026-11-24, người dùng duyệt, sửa lỗi có sẵn): Không để secret và dữ liệu người dùng lọt vào log. Hiện logger của app ở mức DEBUG trong mọi bản build, ghi ra stdout và `app.log`; Wails ghi dòng "Binding call complete" kèm `args` (và `result`) của mọi binding, nên secret key MinIO, mật khẩu DB profile, token, mật khẩu export... nằm trong console và `app.log` của bản production. Cách sửa chờ Q24–Q26. Branch riêng `SP-20/log_no_secret`, làm sau khi `SP-20/mem_bench_fixes` đã có PR. **Cập nhật 2026-11-24: đã làm theo Q24=C, Q26=A (PR #55, chờ merge).**
- R5 (thêm 2026-11-29, = R4 của `requirement.md`): PostgreSQL thật và cây hiện mọi database kiểu Navicat. Chi tiết ở **mục 9**, branch `SP-20/postgres_navicat_tree`.

### Hiện trạng đã kiểm trong code
- **DLL Rust đã được nạp lười.** `internal/modules/db/module.go:88-91` (`NewModule`) chỉ tạo `newSubmoduleNativeMng(logger, loadNative)`. `submodule_native_mng.go:73-86` (`get`) chỉ gọi `loadNative` ở lần gọi native đầu tiên. Lần gọi đó là `open`, khi Connect profile SQLite (`submodule_conn_mng.go:98`). `s3b_init` tạo runtime tokio ở `rust/src/runtime.rs:16-28`, được gọi trong `loadNative` (`native_windows.go:47`). Như vậy ở i1, và kể cả khi đã sang chế độ SQL mà chưa Connect, DLL và tokio chưa được nạp. R1 xác nhận bằng số đo (cờ `dllLoaded` của probe B2). Khi đã nạp thì DLL và runtime ở lại tới lúc thoát app: không có `FreeLibrary` và không có shutdown runtime. Giữ nguyên cách nạp này (Q6=A); R1 đo thời gian Connect đầu.
- **Runtime tokio** là `new_multi_thread()` với số worker mặc định bằng số core (`runtime.rs:20-24`). Rust dùng allocator hệ thống, không có `#[global_allocator]`.
- **Workspace FE đã tách chunk.** S3 và SQL nạp bằng `lazy(import())` (`components/layouts/MainLayout.tsx:29-56`). Workspace đã vào thì giữ mount bằng `display: none` (dòng 151-161), nên vào SQL một lần là JS heap của SQL ở lại.
- **List object có phân trang** (200 rồi 1.000 mỗi trang, `pages/s3/hooks/useObjectPaging.ts:9-10`), nhưng các trang được nối dần vào state `objectDatas` (dòng 101-107). Tab S3 bị ẩn vẫn giữ danh sách.
- **Đường kết quả SQL**: Rust cấp buffer, rồi Go copy một lần (`native_windows.go:70` `append(...)`), chuyển nguyên JSON ra FE (`submodule_query_mng.go:106-108`, `150`, `178`), sau đó Wails ghi response và JS parse. `FetchRows` với `All` bỏ giới hạn trang (`unlimited`, dòng 166-168).
- **Chưa có code nào về bộ nhớ hay idle**: grep không thấy `FreeOSMemory`, `SetMemoryLimit`, `visibilitychange`, `WindowMinimise`, `useIdle` trong `internal/`, `main.go`, `frontend/src`.
- **Wails v3.1.0 với WebView2** (https://v3.wails.io/ trả 403; đã đọc source `github.com/wailsapp/wails/v3@v3.1.0` trong module cache Go):
  - `application.WindowsOptions` có `EnabledFeatures`, `DisabledFeatures`, `AdditionalBrowserArgs`; `setupChromium` (`pkg/application/webview_window_windows.go:2564-2605`) luôn thêm `--disable-features=msSmartScreenProtection` (gộp với `DisabledFeatures`), rồi `--enable-features=...` và `AdditionalBrowserArgs`, nối thành chuỗi truyền vào `CreateCoreWebView2EnvironmentWithOptions` (`internal/webview2/pkg/edge/chromium.go:263-264`). Nghĩa là chuỗi browser args của app **không bao giờ rỗng**. Ghi chú của chính Wails ở `pkg/application/application_options.go:306` lấy đúng ví dụ `"--remote-debugging-port=9222"` cho `AdditionalBrowserArgs`.
  - **Tag `devtools` có thật (đã xác minh trong source).** `webview_window_windows_devtools.go` có build tag `windows && !server && (!production || devtools)`: `enableDevTools` gọi `settings.PutAreDevToolsEnabled(true)`, `openDevTools` mở cửa sổ DevTools. `webview_window_windows_production.go` (`production && !devtools`) gọi `PutAreDevToolsEnabled(false)`. Ngoài ra tag này chỉ đổi `menuitem_dev.go`/`roles_dev.go` (vai trò menu OpenDevTools). `isDebugMode` vẫn là `false` vì do `application_production.go` (`production`) quyết định, không phụ thuộc `devtools`. Vậy bản `-tags production,devtools` chỉ khác bản release ở cờ `AreDevToolsEnabled`, menu role, và (sau B1d) đoạn code đọc `S3B_BENCH_CDP_PORT` của app.
  - **Đã xác minh (2026-11-23, khi chạy thật và trong source): env `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` không dùng được.** `internal/webview2/webviewloader/env_create.go:18`, `:109` gọi `preventEnvAndRegistryOverrides()` (dòng 165-176), hàm này `os.Setenv` rỗng `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` (cùng `WEBVIEW2_PIPE_FOR_SCRIPT_DEBUGGER`, `WEBVIEW2_BROWSER_EXECUTABLE_FOLDER`, `WEBVIEW2_USER_DATA_FOLDER`, và đặt `WEBVIEW2_RELEASE_CHANNEL_PREFERENCE=0`) ngay trong process app trước khi tạo environment, nên env do script đặt bị xoá và cổng CDP không mở; tag `devtools` không đổi được điều này (Rủi ro 4 và 6 đã xảy ra). Cách duy nhất còn lại trong Wails v3.1.0 là truyền `--remote-debugging-port=<cổng>` qua `Options.Windows.AdditionalBrowserArgs` từ code app (Q20, task B1d). Cổng có mở được qua `AdditionalBrowserArgs` ở bản `devtools` hay không: **chưa xác minh khi chạy**, B1a kiểm `/json/version` ngay sau khi mở app.
  - **Không có** option `MemoryUsageTargetLevel` và không có accessor public tới `ICoreWebView2`. Bỏ hướng này (Q12=A).
  - Khi thu nhỏ, Wails gọi `chromium.Hide()` và phát `events.Windows.WindowMinimise`; mở lại phát `WindowUnMinimise`/`WindowRestore`.
  - `main.go:107-112` (khối `if portable.Enabled`) gán đè cả `options.Windows` ở bản portable. Thêm browser args (B1d, B3) phải gộp sau khối này để có ở cả hai nhánh.
  - Repo đã có mẫu tách code theo build tag ở gốc: `devmode_dev.go` (`//go:build !production`) / `devmode_prod.go` (`//go:build production`) khai báo `DevMode` dùng trong `main.go`. B1d dùng cùng mẫu.

### Hiện trạng cho công cụ đo (giai đoạn 1)
- **Playwright đã có** ở `docs/package.json` (`"playwright": "^1.64.1"`, devDependency), dùng cho `docs/scripts/shots.mjs` (`chromium.launch()` trên app server mode) và `evidence-xlsx.mjs`. Không cần cài lib mới: `connectOverCDP` không cần tải trình duyệt Playwright. `docs/node_modules` có thể chưa có (memory mục 3) thì chạy `bun install --cwd docs` theo lockfile. Script Playwright mới phải nằm dưới `docs/` để resolve được `playwright`.
- **Hộp thoại native**: upload chọn file qua `submodule_uploader_mng.go:58-65` (`pickPaths`). Download (`submodule_downloader_mng.go:103-112`): **nhiều object** mở hộp thoại chọn thư mục (`Dialog.OpenFile().CanChooseDirectories(true).CanChooseFiles(false)`), **một object** mở hộp thoại lưu (`Dialog.SaveFile().SetFilename(...)`). Playwright không điều khiển được cả hai. Upload giả được bằng đường thả file: Go phát event `EventFilesDropped` với `FilesDroppedOutput` (`submodule_uploader_drop.go:50-73`), FE nhận rồi gọi binding `UploadObject` thật; script tiêm cùng event qua `window._wails.dispatchWailsEvent` như `shots.mjs:334` đã làm, nên upload là **truyền dữ liệu thật**, chỉ bước thả file là giả. Download: điền hộp thoại bằng UI Automation (Q15=A), không sửa app.
- **Nút thu nhỏ**: `components/layouts/window/WindowControls.tsx:35` gọi `Window.Minimise()`; Playwright bấm nút này là đúng đường người dùng.
- **Cách ly dữ liệu**: bản không portable lưu DB/log/setting ở `os.UserConfigDir()` (`internal/pkg/portable/portable_off.go:17`), trên Windows là `%APPDATA%`. Thư mục user data của WebView2 **cũng theo `APPDATA`** (đã xác minh trong source): bản không portable để trống `WebviewUserDataPath` (`main.go:58` chỉ đặt ở bản portable), và `chromium.go:241-250` khi `DataPath` rỗng dùng `filepath.Join(os.Getenv("AppData"), "<tên exe>")`, tức `%APPDATA%\S3Browser.exe`. Script đặt `APPDATA=<thư mục tạm>` cho riêng process app là cách ly được cả DB app lẫn profile WebView2; vẫn kiểm `--user-data-dir=` trong CommandLine của process browser để chắc.
- **MinIO test-env có `mc`**: healthcheck của `minio/minio:RELEASE.2025-04-22T22-12-26Z` gọi `mc ready local` (`test-env/docker-compose-minio.yml:21`), nên tạo bucket 10.000 object bằng `docker exec s3b-test-minio ... mc` được, không cần cài thêm.
- **SQLite 10.000 dòng**: ô `filePath` của `DbProfileModal.tsx:216-231` nhập tay được. Script tạo file rỗng, tạo profile, rồi tạo bảng bằng SQL `WITH RECURSIVE` ngay trong app. File 0 byte mở được bằng SQLite là hành vi chuẩn; với driver của app thì **chưa xác minh**. File này dùng lại cho A5:SQL Mk-2/Navicat (Q17).
- **Build**: task `windows:build` (`build/windows/Taskfile.yml:18-32`) nhận `EXTRA_TAGS` và `OUT_DIR`; `build:native` dựng `-tags production,<EXTRA_TAGS>` (dòng 89), ghi exe ra `OUT_DIR` (mặc định `BIN_DIR`, dòng 83) và `common:copy:dll` copy DLL vào cùng `OUT_DIR` (dòng 72-75). Lệnh bản đo dự kiến: `go tool wails3 task windows:build EXTRA_TAGS=devtools OUT_DIR=build/bin/bench` (cách truyền biến dạng `KEY=value` qua `wails3 task` **chưa xác minh**; không được thì dùng `task` trực tiếp hoặc biến môi trường). CI hiện chỉ có `release.yml`, `pre-release.yml` (runner `windows-latest`, setup Go/bun/Rust + `Swatinem/rust-cache`, build bằng `go tool wails3 task windows:package`).

### Hiện trạng R4: log lộ secret (đã kiểm 2026-11-24 trong code và source Wails v3.1.0 ở module cache Go)
- `internal/pkg/logger/logger.go:66-69` (`Setup`) dựng `slog.NewJSONHandler(io.MultiWriter(rotator, os.Stdout), &slog.HandlerOptions{Level: slog.LevelDebug, AddSource: true})` cho **mọi** bản build (không phụ thuộc tag `production`), rồi `slog.SetDefault`. Ghi ra `<DataDir>/logs/app.log` (lumberjack: xoay ở 5 MiB, giữ 3 bản nén, 14 ngày; `logger.go:58-64`) và stdout. `logger.Setup` chỉ có một nơi gọi: `main.go:92-94`.
- `main.go:100-106` truyền chính logger này vào `application.Options{Logger: appLogger}`, nên mọi log hệ thống của Wails đi qua handler DEBUG đó.
- Wails `pkg/application/messageprocessor_call.go:126-132`: mỗi binding call, trong `defer`, chạy `json.Marshal(options.Args)` và `json.Marshal(result)` rồi `m.Debug("Binding call complete:", "id", …, "method", boundMethod, "args", string(jsonArgs), "result", string(jsonResult))`. Bị ghi cả **args** (ví dụ `ConnectionProfileInput.SecretKey`, `AuthSecret.SessionToken`/`LdapPassword`/`KeyPassword` (`models/profile/auth_secret.go:6-8`), `DbProfileInput.Secret` (`models/db/db_profile_input.go:24`), `ExportProfileInput.Password`, `ImportProfileInput.Password`, câu SQL người dùng gõ) lẫn **result** (trang kết quả SQL, danh sách object). Dòng 58 (`Binding call started`) và 34 (`cancelled`) chỉ có id/method.
- `messageprocessor.go:206` (`logRuntimeCall`) cũng `m.Debug("Runtime call:", "method", …, "args", req.Args.String())` cho mọi runtime call không phải binding (Window, Events.Emit kèm payload, Dialog, Clipboard...).
- `MessageProcessor.Debug` gọi thẳng `m.logger.Debug` (`messageprocessor.go:169-171`), nên handler ở mức INFO sẽ bỏ các dòng trên. **Nhưng** `json.Marshal(args)`, `json.Marshal(result)` (dòng 126, 130) và `req.Args.String()` (dòng 206) chạy trước lời gọi log, không phụ thuộc mức log: hạ mức log chỉ bỏ được phần chuyển thành string, format JSON và ghi file/stdout, không bỏ được marshal. Bỏ hẳn marshal phải sửa Wails (ngoài phạm vi R4).
- Wails **không có** option tắt hay che args: `Options.LogLevel` (`application_options.go:59-60`) chỉ dùng khi `Options.Logger == nil` và `isDebugMode` (`application.go:62-68`); bản `production` (`application_production.go`, `isDebugMode: false`) mà `Logger == nil` thì Wails dùng `slog.New(slog.NewTextHandler(io.Discard, nil))`. App đang truyền `Logger` nên `LogLevel` bị bỏ qua. Grep `"args"` trong `pkg/application` không thấy option lọc nào khác.
- Lỗi của Wails (`m.Error`, `transport_http.go:415`) ở mức Error, các lời gọi đã đọc không kèm args; thông báo lỗi của binding lỗi kiểu dữ liệu có chứa giá trị arg hay không: **chưa xác minh**.
- Log của chính app: 9 lời gọi `Debug` (dialog cancelled, đọc item lỗi, `logCallFailure` khi FE huỷ ở `db/submodule_native_mng.go:213-220`), không có secret. Grep không thấy log nào của app kèm secret/SQL (2 dòng có chữ "secrets" ở `profile/submodule_file_mng.go:79`, `:253` chỉ ghi id/mã lỗi). App **không** dùng key slog `args` hay `result` (grep chỉ thấy json tag `result` của protocol Rust ở `submodule_native_mng.go:99`, `:105`).
- `DevMode` đã có ở package `main` (`devmode_dev.go` `!production` = true, `devmode_prod.go` `production` = false) và đã gán `cfg.DevMode` (`main.go:90`). Bản đo `-tags production,devtools` có `DevMode=false`; `wails3 task dev` có `DevMode=true`.
- Hệ quả ngoài bảo mật: mỗi `ExecuteSql`/`FetchRows` trang 10.000 dòng (~2 MB JSON) bị ghi lại thành chuỗi JSON escape (lớn hơn bản gốc) vào `app.log` và stdout, cấp phát thêm vài MB mỗi call, `app.log` xoay sau vài trang. Số đo RAM/CPU của R1 ở b, c, d, e (danh sách object, kết quả SQL, nhiều binding call) có lẫn chi phí này; a ít bị ảnh hưởng vì lúc khởi động chỉ có vài call kết quả nhỏ.
- Log cũ: `app.log` và backup đã ghi trên máy người dùng vẫn chứa secret cho tới khi bị xoay/xoá; lumberjack chỉ xoá backup khi xoay (quá 3 bản hoặc quá 14 ngày). Sau khi sửa, ở mức INFO `app.log` hiện tại rất lâu mới đủ 5 MiB để xoay.
- **Đã làm (PR #55, đọc lại code 2026-11-24):** `logger.go` có `newHandler(w, debug)` (INFO ở production, DEBUG khi `DevMode`) với `ReplaceAttr` thay `args`/`result` cấp gốc bằng `"[redacted]"`, và `purgeOldLogs` xoá `app.log` + backup một lần, đánh dấu bằng `logs/.redacted`; `main.go` truyền `Debug: DevMode`. Marshal args/result của Wails vẫn còn (Rủi ro 27).

### Số đo nền R1 (trước R4)
Bảng đầy đủ, sai số và thời gian UI ở `sprints/sprint-20/measurements.md` (quy ước của plan, mục 3 "Kết quả"). Tóm tắt (MiB, Private WS, trung vị 3 lượt; i1 bản release, còn lại bản đo có cổng CDP, số thô):

| Điểm | total | go | browser | renderer | gpu | total−gpu | JS heap |
|---|---:|---:|---:|---:|---:|---:|---:|
| i1@6m (release) | 175,5 | 12,3 | 31,6 | 29,6 | 88,3 | 87,2 | - |
| i1@6m (có cổng) | 200,4 | 12,6 | 30,7 | 35,1 | 109,6 | 90,8 | 8,6 |
| b | 275,7 | 17,3 | 31,5 | 67,0 | 151,4 | 124,3 | 17,6 |
| i2-s3 | 329,1 | 13,0 | 32,1 | 64,0 | 207,6 | 121,5 | 17,5 |
| c-peak-upload | 375,6 | 18,6 | 33,8 | 92,6 | 217,4 | 158,2 | - |
| c-peak-download | 685,8 | 18,6 | 33,9 | 332,3 | 272,5 | 413,3 | - |
| c-after | 317,8 | 24,5 | 31,7 | 99,0 | 147,9 | 169,9 | 18,2 |
| d | 314,2 | 34,7 | 32,0 | 113,5 | 121,3 | 192,9 | 23,8 |
| i2-sql | 303,2 | 21,9 | 31,5 | 114,9 | 120,7 | 182,5 | 25,8 |
| e-s3-open / closed | 450,4 / 348,2 | 26,2 / 26,3 | 32,2 / 31,6 | 173,1 / 169,5 | 207,9 / 109,0 | 242,5 / 239,2 | 45,2 / 49,3 |
| e-sql-open / closed | 428,6 / 365,1 | 39,0 / 26,1 | 31,5 / 31,5 | 182,8 / 172,4 | 160,3 / 121,1 | 268,3 / 244,0 | 38,7 / 29,7 |
| i3 | 384,7 | 21,7 | 32,5 | 163,2 | 158,8 | 225,9 | 29,4 |
| i4@30s / i4@6m | 341,4 / 329,8 | 21,7 / 21,8 | 32,6 / 31,4 | 153,0 / 138,6 | 122,9 / 122,8 | 218,5 / 207,0 | - |
| f | 334,9 | 21,8 | 31,4 | 139,7 | 128,1 | 206,8 | 30,5 |

Sai số: build −1,7; CDP +26,4 (GPU +22,7). DLL Rust + tokio (d − d-pre) 2,8. Thời gian UI (ms): scroll-warm 33, scroll-after-idle 45, open-tab-warm 140, open-tab-after-idle 53, connect-first 56, connect-second 49, upload 2.032, download 11.347 (5 file, gồm 1,5–3,5 s script điền hộp thoại); restore **N/A** (thu nhỏ không đổi `visibilityState` ở cả 3 lượt).

### Phân tích số đo (giai đoạn 2)
**1. Nguồn RAM theo kịch bản.**
- **WebView2 chiếm 86–95% tổng ở mọi điểm** (i1 release: 163/175,5; i3: 363/384,7). Process Go (gồm DLL) chỉ 12–39 MiB Private WS.
- **GPU** là process lớn nhất khi vừa mở (88 MiB ở i1 release, ~50%) và không phụ thuộc dữ liệu của app. Nó có **hai mức khi rảnh** (~105–130 và ~195–215 MiB ở bản có cổng): i2-s3 (207,6) cao hơn b (151,4) dù không làm gì, i3/i4/f có lượt ở mức cao (dải i3 131–160, f 118–207). Phía app chỉ tác động được GPU qua browser args (Q28=B: có thử cờ GPU).
- **Renderer** tăng theo dữ liệu và **không trả lại**: i1 30 → b 67 → e-s3-open 173 → e-s3-closed 169,5 (đóng 5 tab không giảm) → i3 163 → f 140. JS heap (used) chỉ 8,6 → 29,4 ở i3, nên ~110 MiB renderer ở i3 **không phải object JS còn sống**: có thể là heap V8 đã commit nhưng rỗng, cache của Blink/PartitionAlloc, buffer vẽ phía renderer, hoặc cây accessibility (mục 4). Số hiện có chưa tách được: T2 chẩn đoán.
- **JS heap**: mỗi tab S3 với 10.000 object tốn ~3,9 MiB JS ((45,2 − 25,8) / 5) và ~11,6 MiB renderer ((173,1 − 114,9) / 5); đóng tab thì JS được thu sau GC (e-s3-closed 49,3 lúc 30 s, i3 29,4). i3 còn hơn i1 ~21 MiB JS: code và state của cả hai workspace (giữ mount theo `MainLayout.tsx:151-161`), namespace i18n, chunk đã nạp. Trần lợi của FE ở JS heap ~10 MiB.
- **Go**: `go_heap` cao nhất 11,2 rồi về 3,1 ở mọi điểm idle; `go_runtime` i3 14,9 so với i1 13,1, tức Go chỉ còn giữ ~2 MiB so với lúc mở. Private WS process Go i3 21,7 so với i1 12,3 (+9,4): phần lớn là native, `native_other` tăng 48,0 → 56,4 sau kịch bản c **trước khi nạp DLL** (nghi do hộp thoại chọn thư mục/lưu file của Windows nạp shell COM vào process Go; chưa xác minh), DLL Rust + tokio chỉ 2,8.
- **Download**: dữ liệu download không đi qua JS (đã kiểm: `submodule_downloader_s3.go:21-83` ghi thẳng ra file `.part` qua `transfermanager` `WriterAt`; FE chỉ nhận event tiến độ gộp `DownloaderDownloadProgressBatch` ở `DownloaderWindow.tsx:47-57`). Upload dùng cùng kiểu event nhưng đỉnh renderer chỉ 92,6, còn download lên 332 (GPU 272). Khác biệt duy nhất trong kịch bản là hộp thoại native và UI Automation: `mem-bench.ps1:301-321` gọi `RootElement.FindFirst(Children, …)` và `FindAll(Descendants)`. **Giả thuyết (chưa xác minh)**: truy vấn UIA chạm cửa sổ WebView2 làm Chromium bật chế độ accessibility, dựng cây accessibility trong renderer/browser; nghĩa là đỉnh 686 MiB phần lớn là **nhiễu của cách đo**, và có thể còn ảnh hưởng tới các điểm sau c (c-after renderer 99 so với 64 ở i2-s3). Q32=A: T1 tách mẫu + phiên đối chứng.
- **i4**: Wails v3.1.0 gọi `chromium.Hide()` ở `SIZE_MINIMIZED` (`pkg/application/webview_window_windows.go:2003-2016`, đã đọc source), nhưng script đọc `visibilityState` = `visible` cả 3 lượt. Giả thuyết (chưa xác minh): script đọc trong lúc Playwright đang nối CDP (Playwright có thể giả lập focus/visibility cho page nó gắn vào) hoặc đọc sau 1,5 s là quá sớm. i4@6m renderer giảm 24 MiB so với i3, nên WebView2 có tự bớt một phần khi bị ẩn. T1 kiểm lại bằng cách thu nhỏ không qua CDP.
- **Thời gian**: scroll-after-idle 45 so với warm 33 (+12 ms), open-tab-after-idle 53 nhỏ hơn warm 140 (lần warm là lần mở tab đầu, có thể gồm nạp code editor); còn dư nhiều so với ngưỡng +100 ms của Q10. Restore chưa có số nền; T1 đo bằng điểm ảnh màn hình (Q27=A).

**2. Q9 (i3 ≤ i1 + 10%, không tính DLL + tokio) và mục tiêu i3 −40% (Q14=B) khó đạt.** Có cổng: i1 200,4, i3 384,7 − 2,8 = 381,9, tức +91%; cần giảm ~161 MiB (−42%). Tính total−gpu: i1 90,8, i3 223,1, cần giảm ~123 MiB (−55%), gần như toàn bộ là renderer. Người dùng chọn **không reload** (Q29=A) nên chỉ còn hai đòn bẩy: GC (`--expose-gc` + F1, nếu T2 cho thấy GC thu được phần đáng kể renderer) và cờ WebView2 (B3, gồm cờ GPU theo Q28=B). Người dùng đã biết mâu thuẫn này và chọn giữ mục tiêu tham vọng: kịch bản nào không đạt thì báo "không đạt" kèm số đo, phần còn lại sau GC/cờ, và nguyên nhân (dùng số chẩn đoán T2, kể cả `f+reload` chỉ để giải thích phần renderer chỉ trả được khi tải lại trang); không coi là lỗi sprint (Rủi ro 32).

**3. Làm được từ phía app** (mỗi mục có cổng số đo, xem "Cổng quyết định" ở "Thiết kế giai đoạn 3"):
- Browser args WebView2 qua `Options.Windows.AdditionalBrowserArgs`/`DisabledFeatures` (B3; nhóm cờ theo Q28=B, gồm cờ GPU). Cờ hợp lệ của Chromium; hiệu lực trong WebView2 **chưa xác minh** từng cờ.
- `--js-flags=--expose-gc` + FE gọi `gc()` một lần mỗi đợt idle (B3 + F1), chỉ khi T2 cho thấy GC thu được ≥ 10 MiB renderer.
- Bớt DOM/state FE còn giữ khi không dùng (F2: bỏ mount workspace không active và không có kết nối), chỉ khi T2 cho thấy DOM/JS heap ở f còn cao hơn i1 đáng kể.
- Không tải lại trang WebView (Q29=A; F3 đã bỏ).

**4. Không làm được hoặc không đáng (kèm lý do):**
- `MemoryUsageTargetLevel`/`TrySuspend` của WebView2: Wails v3.1.0 không có API, Q12=A. Nếu T2 cho thấy "áp lực bộ nhớ" (`Memory.simulatePressureNotification`) thu được nhiều mà GC không thu được, chỉ ghi nhận cho sprint sau (cần fork/patch Wails).
- `EmptyWorkingSet` (Q11=A): chỉ đẩy trang ra standby, chạm lại là vào lại; `SetMemoryLimit` (Q7=A): heap Go chỉ 3 MiB lúc idle.
- `debug.FreeOSMemory` khi idle/thu nhỏ: Go chỉ còn giữ ~2 MiB so với i1 (`go_runtime` 14,9 so với 13,1), dưới mức nhiễu (dải renderer i3 157–174). Bỏ (Q30=A).
- N1 (giới hạn worker tokio), N2 (method `trim` của Rust): toàn bộ DLL + tokio chỉ 2,8 MiB. Bỏ (Q30=A).
- B5 (bỏ bản copy JSON Rust → Go): chỉ là đỉnh tạm ~2 MB ở d; Go về 21,9 ở i2-sql, heap 3,1. Bỏ (Q30=A).
- Tải lại trang WebView khi app trống (F3): người dùng không cho phép (Q29=A). Bỏ.
- Marshal `args`/`result` của Wails: phải fork Wails; chỉ là đỉnh tạm phía Go. Bỏ (Rủi ro 27).
- `--renderer-process-limit`: app chỉ có một page; T1 đếm số process renderer để chắc (chưa xác minh). Không thêm nếu chỉ có 1.
- Virtualize list: mọi list lớn đã dùng `useVirtualizer` (10 file: `ObjectListView`, `BucketListView`, `DataGrid`, `VirtualItemList`, `HistoryModal`, `UploadFileList`, `DeleteKeyList`, `SqlMessageList`, `DbProfiles`, `ConnectionProfiles`). Không còn việc.
- Revoke blob/ObjectURL: grep `createObjectURL|new Blob|FileReader` trong `frontend/src` không có kết quả. Không còn việc.
- Download không qua JS: đã đúng như vậy (mục 1). Không đổi hành vi download.
- Gỡ shell COM của hộp thoại native khỏi process Go: không điều khiển được từ app.
- Bỏ `will-change: transform` của badge (`badge.module.css:3`, tạo layer GPU riêng): chỉ vài badge (profile, policy bucket), lợi không đo được, dễ hỏng căn chữ đã chốt ở sprint-18. Không làm.
- Thu gọn object `ObjectItem` (~400 byte/object): lợi tối đa vài MiB ở e-s3-open, phải đổi model Go/bindings. Không làm.

**5. Cách so trước/sau (xử lý GPU hai mức).**
- Luôn cùng cách đo (bản đo, có cổng), trung vị 3 lượt, so với **nền sau R4** (lượt M1), không so với bảng trên.
- Chỉ số chính là **total − gpu** (T1 tính trung vị theo lượt của hiệu này, thay cho hiệu hai trung vị; T1 tính lại được từ `samples.csv` của M1). GPU báo riêng kèm mức của từng lượt (thấp/cao theo ngưỡng 160 MiB ở bản có cổng, T1).
- Thay đổi nhắm vào GPU (cờ GPU của B3): chỉ so các lượt cùng mức GPU; nếu trước hoặc sau có lượt lệch mức thì chạy thêm tới 5 lượt.
- Một thay đổi được coi là có tác dụng khi trung vị giảm ≥ 5 MiB **và** vượt dải min–max của nền ở điểm đó.
- M1 đo bằng script của PR #54, các lượt sau dùng script có T1: T1 **không được đổi cách lấy các điểm đã có** (chỉ thêm điểm, cột, bước sau mẫu), để M1 so được với số sau tối ưu (Rủi ro 37).

## 2. Câu hỏi chưa rõ
| # | Câu hỏi | Phương án | Đề xuất | Trả lời |
|---|---|---|---|---|
| Q1 | Sprint-20 có chia 3 giai đoạn (đo → dừng cho người dùng duyệt số đo và % giảm → tối ưu) không? | A: Chia 3 giai đoạn. Chỉ R1 làm ngay; task R2/R3 được viết lại sau số đo<br>B: Làm luôn các tối ưu đã biết song song với đo | A | A |
| Q2 | Script đo RAM dùng công cụ gì, và có chạy trong CI không? | A: PowerShell + WMI, chỉ chạy tay local<br>B: Như A và thêm job CI Windows chỉ đo kịch bản (a); số CI chỉ tham khảo<br>C: Sysinternals VMMap/`procdump` | A | **B** (khác đề xuất): PowerShell + WMI (`WorkingSetPrivate`, cây process qua `Win32_Process`), chạy tay local và thêm job CI Windows chỉ đo (a) |
| Q3 | Tách phần Go heap/runtime bằng cách nào? | A: Probe qua env `S3B_MEMPROBE=<file>`, `runtime/metrics` mỗi 2 giây<br>B: `GODEBUG=gctrace=1,scavtrace=1` | A | A |
| Q4 | Tách phần DLL Rust bằng cách nào? | A: Hiệu số (Private WS process Go − tổng runtime Go), không đổi code Rust<br>B: Allocator đếm byte trong Rust | A | A |
| Q5 | Các kịch bản b–f chạy như thế nào? | A: Bán tự động, người dùng thao tác rồi nhấn Enter<br>B: Tự động hoàn toàn bằng Playwright `connectOverCDP` vào WebView2; upload/download phải giả | A | **B** (khác đề xuất): tự động hoàn toàn; xử lý ảnh hưởng của cổng CDP lên Private WS (xem B1a mục "Sai số CDP") |
| Q6 | Nạp DLL lười: có cần nạp sớm hơn không? | A: Giữ nguyên (nạp ở lần Connect đầu), R1 đo thời gian Connect đầu<br>B: Nạp khi vào chế độ SQL<br>C: Nạp nền sau khởi động | A | A |
| Q7 | Giới hạn bộ nhớ Go (`debug.SetMemoryLimit`)? | A: Không đặt mặc định, giữ `GOGC` 100<br>B: Cố định<br>C: Theo RAM máy | A | A |
| Q8 | R3: không thao tác bao lâu thì coi là idle? | A: 60 giây<br>B: 30 giây<br>C: 5 phút | A | **C** (khác đề xuất): idle = 5 phút không thao tác; thu nhỏ/trang ẩn thì trả ngay; mỗi đợt idle trả một lần |
| Q9 | Ngưỡng i3 so với i1? | A: i3 ≤ i1 + 10%, không tính DLL + tokio<br>B: + 5%<br>C: + 20% | A | A |
| Q10 | Ngưỡng quay lại từ idle/thu nhỏ? | A: restore ≤ 300 ms, thao tác đầu sau idle chậm hơn nền ≤ 100 ms<br>B: 500/200 ms<br>C: 150/50 ms | A | A |
| Q11 | Có dùng `EmptyWorkingSet` khi thu nhỏ không? | A: Không dùng<br>B: Dùng khi thu nhỏ | A | A |
| Q12 | WebView2 `MemoryUsageTargetLevel` không có API public trong Wails v3.1.0 | A: Bỏ hướng này<br>B: Tự gọi COM qua vtable | A | A |
| Q13 | Chia branch và thứ tự làm R2, R3? | A: 3 branch, thứ tự R1 → R3 → R2<br>B: R1 → R2 → R3<br>C: R1 một branch, gộp R2 + R3 | A | A |
| Q14 | Mức giảm RAM mục tiêu cho từng kịch bản (so với **nền sau R4**, lượt M1; chỉ số chính total − gpu, GPU báo riêng; xem bảng "Mục tiêu đã chốt (Q14=B)" ngay dưới bảng câu hỏi). "List 10.000 object không chậm hơn nền" hiểu là trung vị `scroll-warm` sau ≤ giá trị lớn nhất của 3 lượt nền | A (Recommended): Mức thận trọng: i1, a, b, i2, d, c-after, e-open −5%; e-closed, i3, i4, f −10%; c-peak-upload không tăng; c-peak-download không đặt cho tới khi có đối chứng (Q32). Đạt được nếu ít nhất một cờ B3 qua cổng; không cờ nào qua thì chỉ còn ~0–3% và báo không đạt<br>B: Mức tham vọng: i1 −20%; b, d, i2 −15%; e-closed −30%; i3 −40% (≈ Q9); i4 −30%; f −40%. Cần cả cờ GPU (Q28 = B) qua cổng lẫn tải lại trang khi trống (Q29 = B/C)<br>C: Không đặt % cố định: mỗi thay đổi phải giảm có ý nghĩa (≥ 5 MiB và vượt dải min–max nền) ở kịch bản nó nhắm và không tăng ở kịch bản khác; cuối sprint báo % đạt được | A | **B** (khác đề xuất, 2026-11-25): a/i1 −20%; b, d, i2 −15%; e-closed −30%; i3 −40%; i4 −30%; f −40%; điểm còn lại theo cột B của planner (c-peak-upload không tăng, c-peak-download không đặt, c-after −10%, e-open −10%). Chỉ số chính total − gpu, GPU báo riêng. Người dùng đã xác nhận mâu thuẫn với Q29=A (không reload) và chọn **giữ** mục tiêu tham vọng, chỉ dùng GC và cờ WebView2; kịch bản nào không đạt thì báo rõ kèm số đo và nguyên nhân, không coi là lỗi sprint |
| Q15 | Kịch bản c: giả bước hộp thoại native của download thế nào? | A: UI Automation trong `mem-bench.ps1`, không sửa app; lỗi thì c chỉ đo upload<br>B: Env chỉ dùng khi đo để bỏ qua hộp thoại<br>C: Bỏ download khỏi R1 | A | A: PowerShell UI Automation điền hộp thoại của download, không sửa app; lỗi thì kịch bản c chỉ đo upload |
| Q16 | Job CI Windows đo kịch bản (a) chạy khi nào? | A: Chỉ `workflow_dispatch`<br>B: Mọi PR vào `SP-*/release` và `staging`<br>C: Theo lịch hằng tuần | A | **B** (khác đề xuất): mọi PR vào `SP-*/release` và `staging`; ghi rõ thời gian/chi phí, `concurrency` huỷ lượt cũ (xem B1c) |
| Q17 | A5:SQL Mk-2 và Navicat đo kịch bản nào? | A: a, d, e-sql, f bán tự động; b, c N/A<br>B: Chỉ a và d<br>C: Như A và thêm i4 | A | A |
| Q18 | Kịch bản e "mở 5 tab rồi đóng hết" là tab gì? | A: 5 tab S3<br>B: 5 tab SQL<br>C: Cả hai, ghi riêng e-s3 và e-sql | C | C |
| Q19 | Một lần đo (run) gồm các kịch bản thế nào? | A: Một phiên nối tiếp a → … → f, lặp 3 phiên<br>B: Mỗi kịch bản một lần mở app | A | A |
| Q20 | Bản release không mở được cổng CDP thì làm thế nào? | A: Build bản đo với tag `devtools`, a đo cả hai bản, hiệu số làm sai số<br>B: Bán tự động cho b–f<br>C: Env trong app bật DevTools | A | **Đổi (người dùng chốt 2026-11-23)**: giữ hai bản build của A (bản release thuần và bản đo `-tags production,devtools`, a đo cả hai, hiệu số làm sai số), nhưng cổng CDP mở bằng **code app chỉ có trong bản đo** (task B1d): file Go ở gốc có `//go:build devtools` đọc env riêng `S3B_BENCH_CDP_PORT` (cổng loopback 1024–65535) và thêm `--remote-debugging-port=<cổng>` vào `Options.Windows.AdditionalBrowserArgs`, gộp với nhánh portable của `main.go`; bản release (không tag `devtools`) không có code này. Lý do: chạy thật thấy Wails v3.1.0 xoá `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` trong process app (`preventEnvAndRegistryOverrides`, `env_create.go`), nên cổng không mở qua env đó và tag `devtools` không đổi được (xem "Hiện trạng") |
| Q21 | Số nền cho ngưỡng Q10 đo ở đâu? | A: Đo ở giai đoạn 3<br>B: R1 đo luôn | A | **B** (khác đề xuất): R1 đo luôn thời gian restore từ thu nhỏ tới UI vẽ xong, và thao tác đầu sau idle (cuộn list 10.000 object, mở tab) |
| Q22 | Job CI `mem-bench` (Q16=B) mất khoảng 35–45 phút runner Windows mỗi lượt (xem B1c). Có bỏ qua PR **chỉ đổi tài liệu** (ví dụ PR `SP-NN/sprint_docs` chỉ có `sprints/**`, `memory/**`, `*.md`, `docs/user-guide/**`) không? | A (Recommended): Có, dùng `paths-ignore` cho các đường dẫn tài liệu; PR có code (Go, Rust, frontend, `build/`, `test-env/mem-bench.ps1`, `docs/scripts/mem-ui.mjs`, workflow) vẫn chạy; tiết kiệm một lượt ~40 phút mỗi sprint<br>B: Không lọc, chạy đúng nguyên văn "mọi PR"; PR docs cũng tốn ~40 phút | A | A: job CI mem-bench dùng `paths-ignore` bỏ qua PR chỉ đổi tài liệu (`sprints/**`, `memory/**`, `*.md`, `docs/user-guide/**`); PR có code, `build/`, script đo, workflow vẫn chạy (người dùng chọn) |
| Q23 | Nếu `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` **ghi đè** chuỗi browser args của app (chưa xác minh), bản đo có CDP sẽ mất `--disable-features=msSmartScreenProtection` (và sau này cờ của B3), làm số b–f lệch so với app thật. Xử lý thế nào? | A (Recommended): Script đọc switch trong `CommandLine` của process browser ở lượt không CDP, rồi ở lượt có CDP đặt env = các switch đó + `--remote-debugging-port`; nếu env chỉ nối thêm thì switch trùng giống hệt, vô hại; ghi danh sách switch vào `summary.md`<br>B: Không bù, chỉ ghi chênh lệch switch và coi là một phần "Sai số CDP" (a-cdp − a-nocdp); đơn giản hơn nhưng sai số lẫn hiệu ứng SmartScreen | A | A: bù switch (đọc switch từ CommandLine process browser ở lượt không CDP; lượt CDP đặt env = các switch đó + --remote-debugging-port; ghi danh sách vào summary.md) (người dùng chọn). **Cập nhật 2026-11-23 (theo Q20 mới): không còn cần bù.** Env `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` không còn dùng; cổng CDP đi qua `AdditionalBrowserArgs` của app (B1d), nên Wails vẫn tự thêm mọi cờ của app (`--disable-features=msSmartScreenProtection`, cờ B3 sau này) và chỉ nối thêm cổng. Script bỏ phần bù, vẫn so và ghi danh sách switch của lượt có/không CDP vào `summary.md` để kiểm (khác nhau ngoài `--remote-debugging-port` thì ghi Notes) |
| Q24 | R4: Wails v3.1.0 ghi `args` và `result` của mọi binding call (gồm secret key MinIO, mật khẩu DB profile, token, mật khẩu export, câu SQL, dữ liệu bảng) ở mức DEBUG, và không có option nào của Wails tắt/che (`Options.LogLevel` bị bỏ qua khi app truyền `Logger`). Chặn bằng cách nào? | A: Mức log theo build: bản dev (`DevMode`, không tag `production`) giữ DEBUG; bản production (gồm bản đo `production,devtools`) dùng INFO. Production hết dòng "Binding call complete"/"Runtime call" và bớt ghi vài MB mỗi trang SQL; máy dev vẫn ghi secret ra stdout/`app.log`; production mất ~9 dòng Debug của app (chỉ "cancelled", đọc item lỗi)<br>B: Giữ DEBUG mọi bản, `ReplaceAttr` của handler thay giá trị key `args` và `result` bằng `"[redacted]"` (app không dùng 2 key này, đã grep). Mọi bản đều không lộ, vẫn còn dòng id/method mỗi call (log vẫn dày, vẫn ghi file mỗi call); phụ thuộc tên key của Wails, nâng Wails mà đổi key thì lọt lại<br>C: Cả A và B: production INFO, mọi bản (kể cả dev) che `args`/`result`. An toàn hai lớp, log production gọn; thêm khoảng 10 dòng code<br>D: Không truyền app logger cho Wails ở production (`Options.Logger = nil`, Wails tự dùng `io.Discard`), app logger giữ DEBUG. Sửa ít nhất, nhưng mất luôn log Error của Wails ở production | C | C (đã làm, PR #55; xác nhận lại trong `logger.go` 2026-11-24) |
| Q25 | R4 làm giảm chi phí ghi log ở mỗi binding call (lớn nhất ở kết quả SQL, danh sách object), nên số RAM/CPU của R1 ở b, c, d, e (không chỉ a) đo trên bản chưa sửa log sẽ cao hơn app sau R4. Ngoài ra build/test/verify của R4 trên cùng máy trong lúc đo dài sẽ làm nhiễu số đo. Sắp xếp thế nào? | A: Đo dài R1 như kế hoạch trên bản hiện tại; build/test/verify R4 chỉ chạy khi máy không đo; sau khi R4 merge, đo lại `-Scenario all -Runs 3` trên `SP-20/release` có R4 làm số nền cho Q14 và giai đoạn 3, số R1 cũ ghi là "trước R4". Số nền sạch, thêm một lượt đo ~4,7 giờ<br>B: Chờ R4 merge rồi mới đo dài. Chỉ một lượt đo, số nền đã sạch; lượt đo dài lùi lại thêm thời gian làm R4<br>C: Không đo lại; ghi chú trong `measurements.md` là số R1 có chi phí log DEBUG. Không tốn thêm, nhưng giai đoạn 3 so trước/sau lẫn hiệu ứng của R4 | A | A (số hiện có là "trước R4"; đo lại sau khi người dùng merge #54 và #55, lượt M1 ở mục 6) |
| Q26 | R4: `app.log` và các bản backup đã ghi trên máy người dùng vẫn chứa secret cũ; sau khi chuyển INFO, `app.log` hiện tại rất lâu mới đủ 5 MiB để xoay/xoá. Xử lý thế nào? | A: Lần đầu chạy bản mới, `logger.Setup` xoá `app.log` và các backup `app-*.log.gz` trong thư mục `logs` rồi tạo file đánh dấu (ví dụ `logs/.redacted`) để chỉ làm một lần. Secret cũ tự biến mất; thêm khoảng 15 dòng và test; mất log cũ để chẩn đoán<br>B: Không đổi code; CHANGELOG 7 bản (ở `SP-20/sprint_docs`) khuyên người dùng xoá thư mục `logs`. Đơn giản, nhưng secret cũ ở lại trên máy người không đọc CHANGELOG | A | A (đã làm, PR #55, file đánh dấu `logs/.redacted`) |
| Q27 | Đo `restore` (thu nhỏ → UI vẽ xong) thế nào? Cách cũ dựa `visibilitychange` cho N/A cả 3 lượt vì `visibilityState` vẫn `visible`, nên ngưỡng Q10 "restore ≤ 300 ms" chưa có số nền | A (Recommended): Đo bằng điểm ảnh màn hình trong `mem-bench.ps1`: trước khi thu nhỏ chụp một vùng cửa sổ (giữa list) làm mẫu; ghi `t0` ngay trước `ShowWindow(SW_RESTORE)`; chụp lại vùng đó mỗi ~10 ms (`Graphics.CopyFromScreen`) tới khi khớp mẫu → `restore_ms`. Không đổi code app, đo đúng cái người dùng thấy; sai số ~10–16 ms; script phải đưa cửa sổ lên trên cùng<br>B: Bản đo (file tag `devtools`) hook Go `events.Common.WindowUnMinimise` ghi thời điểm; FE (listener do `mem-ui.mjs` cài) ghi khung vẽ thứ hai sau event. Thêm code bản đo; nếu renderer chưa từng bị ẩn thì "khung vẽ" có ngay, số có thể đẹp hơn thực tế<br>C: Bỏ số restore; Q10 chỉ dùng thao tác đầu sau thu nhỏ (cuộn list ngay sau khi mở lại, so với `scroll-warm`) | A | A (2026-11-25): đo bằng so điểm ảnh màn hình trong `mem-bench.ps1` (T1 mục 6), không đổi code app; B4 không còn cần cho việc đo |
| Q28 | B3 được thử những nhóm cờ WebView2 nào? Mỗi cờ chỉ giữ khi qua cổng G-flag (mục 3); mọi cờ là switch của Chromium, hiệu lực trong WebView2 chưa xác minh | A: Chỉ cờ không đổi đường vẽ: `--js-flags=--optimize-for-size`, `--js-flags=--expose-gc` (chỉ khi cổng G-gc mở), `--disable-background-networking`, feature `SpareRendererForSitePerProcess` (chỉ khi T1 thấy > 1 renderer lúc rảnh). Rủi ro thấp; GPU (50% ở i1) không đổi<br>B (Recommended): A và thêm cờ GPU: `--disable-gpu-compositing`, `--disable-gpu`, `--force-gpu-mem-available-mb=<n>`. Có thể giảm nhiều nhất ở mọi kịch bản; đổi đường vẽ (CPU vẽ thay GPU), phải đo `scroll-warm`, restore và test tay giao diện, kéo thả, SQL editor<br>C: Không dùng cờ nào; bỏ B3 | B | B (2026-11-25): thử cả cờ GPU `--disable-gpu-compositing`, `--disable-gpu`, `--force-gpu-mem-available-mb=<n>` cùng các cờ của A; mỗi cờ chỉ giữ khi qua cổng G-flag; cờ GPU phải đo `scroll-warm`, `restore` và test tay giao diện, kéo thả, SQL editor |
| Q29 | i3 không về gần i1 (+91%), chủ yếu do renderer giữ bộ nhớ sau khi đóng tab. Có cho phép **tải lại trang WebView** (reload) khi app trống (không kết nối S3/DB nào, không transfer, không modal mở, không tab SQL có nội dung chưa lưu) không? Sau reload app mở lại ở chế độ S3 và tab được khôi phục như lúc khởi động | A (Recommended): Không reload. Giữ Q9 làm mục tiêu; nếu GC/cờ không đủ thì báo "Q9 không đạt" kèm số đo và nguyên nhân<br>B: Reload khi cửa sổ thu nhỏ và app trống (người dùng không thấy chớp; mở lại thấy app như vừa khởi động). Chỉ làm khi cổng G-reload mở (lợi ≥ 50 MiB); giúp i4/f, không giúp i3 khi cửa sổ đang mở<br>C: Như B và thêm reload khi idle 5 phút và app trống (kể cả cửa sổ đang mở, có thể thấy chớp và mất vị trí cuộn, chế độ đang chọn) | A | A (2026-11-25): không reload. Bỏ F3 và cổng G-reload. Người dùng đã xác nhận mâu thuẫn với Q14=B và giữ mục tiêu tham vọng; chỉ dùng GC và cờ WebView2; kịch bản không đạt thì báo rõ kèm số đo và nguyên nhân, không coi là lỗi sprint |
| Q30 | Theo số đo, planner đề xuất **bỏ** N1 (giới hạn worker tokio), N2 (method `trim` Rust), B5 (bỏ bản copy JSON Rust → Go) và phần `debug.FreeOSMemory` của B4, vì DLL + tokio chỉ 2,8 MiB, Go chỉ giữ thêm ~2 MiB lúc idle và bản copy chỉ là đỉnh tạm ~2 MB. Đồng ý không? | A (Recommended): Đồng ý bỏ cả bốn; R3 tập trung vào WebView2<br>B: Bỏ N1, N2, B5 nhưng giữ `FreeOSMemory` một lần khi thu nhỏ (trong hook Go của B4, ~5 dòng, lợi ≤ 2 MiB, dưới mức nhiễu nên không chứng minh được bằng số đo)<br>C: Giữ tất cả như phác thảo cũ | A | A (2026-11-25): bỏ N1, N2, B5 và `FreeOSMemory` của B4 |
| Q31 | B6 (giới hạn Fetch all `FetchRowsInput.All`): kịch bản đo hiện không có Fetch all nên chưa có số nào cho thấy cần làm. Xử lý thế nào? | A (Recommended): Bỏ B6 khỏi sprint-20, không đổi hành vi của 21d683a<br>B: T1 thêm một điểm đo Fetch all (bảng 100.000 dòng) rồi mới quyết, chưa đổi hành vi<br>C: Làm ngay: đặt trần (ví dụ 100.000 dòng hoặc 64 MiB, quá thì dừng và cảnh báo). Đổi hành vi vừa thêm | A | **B** (khác đề xuất, 2026-11-25): T1 thêm điểm đo Fetch all bảng 100.000 dòng (kịch bản `g`) rồi mới quyết; chưa đổi hành vi; B6 giữ trạng thái "chờ số đo" |
| Q32 | Đỉnh download (686 MiB, renderer 332) nghi là do UI Automation của script làm Chromium bật accessibility, không phải do app (dữ liệu download không qua JS). Có thể còn làm cao các điểm sau c. Kiểm thế nào? | A (Recommended): T1 tách mẫu download trước/sau mốc "hộp thoại đã đóng" và M1 chạy thêm 1 phiên đối chứng không có kịch bản c (`-Scenario b,d,e,i4,f -Runs 1`, ~1,3 giờ); nếu đối chứng thấp hơn ≥ 20 MiB ở d/e/i3 thì nền của d–f lấy từ phiên không c, còn c đo riêng<br>B: Không đối chứng, chỉ bỏ c-peak-download khỏi mục tiêu Q14; các điểm sau c có thể vẫn lẫn nhiễu<br>C: Đo download bán tự động (người dùng tự chọn thư mục, không UIA) 1 lượt để so | A | A (2026-11-25): T1 tách mẫu download theo mốc hộp thoại đã đóng; phiên đối chứng `-Scenario b,d,e,i4,f -Runs 1` chạy ở lượt M1b (cần T1 để `-Scenario` nhận danh sách) |
| Q33 | Có đo thêm bản không cổng CDP cho b–f không? (b–f chỉ tự động được khi có cổng; bản không cổng phải thao tác tay) | A (Recommended): Không. So trước/sau luôn cùng cách đo (có cổng) nên sai số triệt tiêu; số so với app khác dùng cột "đã trừ sai số a" như đã quy ước<br>B: Đo bán tự động 1 lượt bản release cho b, d, e, i3, i4 (người dùng thao tác, ~1,5 giờ) để kiểm sai số CDP ngoài kịch bản a (GPU +22,7) | A | A (2026-11-25): không đo thêm bản không cổng |

**Mục tiêu đã chốt (Q14=B, 2026-11-25).** Nền trong bảng là số **trước R4** (bản có cổng) để tham khảo; % áp lên nền sau R4 (M1), chỉ số chính total − gpu (trung vị theo lượt), GPU báo riêng kèm mức. "Khả năng đạt" đánh giá khi **không reload** (Q29=A), chỉ còn cờ B3 (gồm cờ GPU) và GC (F1). Điểm không đạt: báo số đo, phần giảm được, nguyên nhân (theo số chẩn đoán T2), không coi là lỗi sprint.

| Điểm | Nền total | Nền total−gpu | Dải GPU | Mục tiêu (Q14=B) | Khả năng đạt (Q29=A) |
|---|---:|---:|---:|---:|---|
| a / i1 | 201,6 / 200,4 | 92,3 / 90,8 | 109–113 | −20% | thấp (cần ~18 MiB total−gpu ở page gần như rỗng; chỉ cờ JS/feature; cờ GPU có thể chuyển phần GPU sang renderer) |
| b | 275,7 | 124,3 | 145–152 | −15% | thấp |
| i2-s3 / i2-sql | 329,1 / 303,2 | 121,5 / 182,5 | 196–209 / 120–121 | −15% | thấp |
| c-peak-upload | 375,6 | 158,2 | 215–234 | không tăng | trung bình |
| c-peak-download | 685,8 | 413,3 | 258–289 | không đặt (Q32) | - |
| c-after | 317,8 | 169,9 | 148–151 | −10% | thấp |
| d | 314,2 | 192,9 | 119–122 | −15% | thấp |
| e-s3-open / e-sql-open | 450,4 / 428,6 | 242,5 / 268,3 | 199–216 / 160–162 | −10% | thấp |
| e-s3-closed / e-sql-closed | 348,2 / 365,1 | 239,2 / 244,0 | 105–111 / 120–122 | −30% | thấp (chỉ khi G-gc mở và GC thu được phần lớn renderer) |
| i3 | 384,7 | 225,9 | 131–160 | −40% (≈ Q9) | rất thấp (Rủi ro 32) |
| i4@6m | 329,8 | 207,0 | 116–166 | −30% | thấp |
| f | 334,9 | 206,8 | 118–207 | −40% | rất thấp |
| g (Fetch all 100.000 dòng) | chưa có | chưa có | - | không đặt (chỉ để quyết B6, Q31=B) | - |

## 3a. Task native (rust-native)
**Không có task native ở giai đoạn 3** (Q30=A). Lý do theo số đo: phần DLL Rust + runtime tokio chỉ **2,8 MiB** (`native_other` d − d-pre), không đổi sau khi đóng hết connection (e-sql-closed 58,7, i3 58,3 so với d 59,2), tức ~0,7% tổng ở i3, dưới mức nhiễu.

| # | Task | Yêu cầu | File sửa / tạo | Phụ thuộc |
|---|---|---|---|---|
| N1 | **Bỏ** (Q30=A): giới hạn worker tokio. Stack thread rảnh gần như không vào Private WS; toàn bộ DLL + tokio 2,8 MiB | R2 | - | - |
| N2 | **Bỏ** (Q30=A): method `trim`. Không thấy bộ nhớ native nào ở lại sau khi đóng connection ngoài 2,8 MiB của DLL + tokio | R3 | - | - |

Hợp đồng JSON mới/đổi: không. | Crate mới: không.

Dùng lại: không áp dụng. | Hiệu năng: không đổi đường đọc dòng; `elapsedMs` trang 10.000 dòng vẫn phải đạt mục 8 `CLAUDE.md` sau B3 (cờ JS/GPU có thể ảnh hưởng thời gian parse/vẽ phía FE, không ảnh hưởng Rust).

Test Rust (rust-tester): không có task. Hồi quy Rust chỉ là `cargo test` toàn bộ (với `S3B_REQUIRE_DB=1` khi Docker chạy) nếu branch có đụng `rust/` (dự kiến không).

## 3. Task backend (go-backend)
| # | Task | Yêu cầu | File sửa / tạo | Phụ thuộc |
|---|---|---|---|---|
| B1a | Script điều phối đo `test-env/mem-bench.ps1` (PowerShell + WMI, Q2=B), gồm điền hộp thoại download bằng UI Automation (Q15=A), đo restore (Q21=B). Mở cổng CDP bằng env `S3B_BENCH_CDP_PORT` (Q20 mới, B1d), bỏ `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` và phần bù switch (Q23). Sửa thêm L1 (chờ cả cây process thoát rồi mới xoá appdata, thử lại, còn sót thì ghi Notes) và L2 (Start-App lỗi thì không gọi `mem-ui close-app` qua cổng chết). Chi tiết ở mục "Thiết kế B1" dưới bảng | R1 | test-env/mem-bench.ps1 (tạo; sửa theo B1d, L1, L2), test-env/.gitignore (sửa: thêm `mem/report/`), test-env/README.txt (sửa: thêm mục 11 "Đo RAM" gồm chuẩn bị dữ liệu, build bản đo `devtools` và lệnh chạy lại; nêu rõ cổng CDP chỉ mở ở bản đo qua `S3B_BENCH_CDP_PORT`) | B1b, B1d, B2 |
| B1b | Script thao tác UI tự động `docs/scripts/mem-ui.mjs` (Playwright `connectOverCDP`, Q5=B). Mỗi lần gọi làm một bước rồi ngắt kết nối CDP; còn đọc JS heap, kiểm `visibilityState`, đo thời gian thao tác đầu sau idle (Q21=B). Chi tiết ở "Thiết kế B1" | R1 | docs/scripts/mem-ui.mjs (tạo) | - |
| B1c | Job CI Windows chỉ đo kịch bản (a) trên bản release thuần (Q2=B), chạy trên mọi PR vào `SP-*/release` và `staging` (Q16=B), lọc PR docs theo Q22. Số CI chỉ tham khảo | R1 | .github/workflows/mem-bench.yml (tạo) | B1a, B2 |
| B1d | Mở cổng CDP ở bản đo (Q20 mới). File `main_devtools.go` ở gốc, `//go:build devtools`: hàm `benchBrowserArgs(logger *slog.Logger) []string` đọc `S3B_BENCH_CDP_PORT`; file stub `main_nodevtools.go` `//go:build !devtools` trả `nil` (theo mẫu `devmode_dev.go`/`devmode_prod.go`) để mọi bản build đều compile. `main.go` sửa nhỏ: ngay sau khối `if portable.Enabled` (dòng 107-112), `options.Windows.AdditionalBrowserArgs = append(options.Windows.AdditionalBrowserArgs, benchBrowserArgs(appLogger)...)` để có ở cả nhánh portable (đã gán đè `options.Windows`) và không portable. Hợp đồng ở dưới bảng | R1 | main_devtools.go (tạo), main_nodevtools.go (tạo), main.go (sửa) | - |
| B2 | Probe bộ nhớ Go (Q3=A). Khi có `S3B_MEMPROBE=<file>`, một goroutine ghi mỗi 2 giây một dòng JSON: thời điểm, `/memory/classes/total:bytes`, `/memory/classes/heap/objects:bytes`, `/memory/classes/heap/released:bytes`, `/memory/classes/heap/stacks:bytes`, `/gc/heap/goal:bytes`, và cờ `dllLoaded`. Không có biến thì không chạy gì. Dừng theo `app.Context()` | R1 | internal/pkg/memprobe/memprobe.go (tạo), main.go (sửa: gọi `memprobe.Start` sau `internal.NewApp`), internal/modules/db/module.go + submodule_native_mng.go (sửa: `Loaded() bool`, không nạp DLL) | - |
| T1 | (Giai đoạn 3, công cụ đo) Đo đối chứng, tách nhiễu, đo restore bằng điểm ảnh (Q27=A), điểm Fetch all (Q31=B), env sàng lọc cờ (Q28=B). Không đổi cách lấy các điểm đã có. Chi tiết ở "Thiết kế giai đoạn 3" | R1 (theo dõi, phục vụ R2/R3) | test-env/mem-bench.ps1 (sửa), docs/scripts/mem-ui.mjs (sửa), main_devtools.go + main_nodevtools.go (sửa: env cờ sàng lọc), main.go (sửa một dòng nếu đổi chữ ký `benchBrowserArgs`), test-env/README.txt (sửa) | PR #54 đã merge, M1 xong |
| T2 | (Giai đoạn 3, công cụ đo) Chẩn đoán renderer/GPU ở cuối phiên (`-Diagnose`): GC, áp lực bộ nhớ, reload (chỉ để chẩn đoán, không phải biện pháp), đếm DOM. Chi tiết ở "Thiết kế giai đoạn 3" | R1 (theo dõi, phục vụ R2/R3) | test-env/mem-bench.ps1 (sửa), docs/scripts/mem-ui.mjs (sửa) | T1 |
| B3 | Cờ WebView2 đã qua cổng G-flag (nhóm cờ theo Q28=B, gồm cờ GPU; không đặt `SetMemoryLimit`, Q7=A). Tách hàm thuần `applyBrowserFlags(w *application.WindowsOptions)` trong `main.go`, gọi ngay sau khối `if portable.Enabled` và trước dòng gộp args của B1d; cờ `--disable-features` đi qua `w.DisabledFeatures` (Wails gộp với `msSmartScreenProtection` thành một switch), mọi `--js-flags` gộp thành **một** switch. Chỉ làm khi sàng lọc ở M1b cho thấy có cờ qua cổng (hoặc G-gc mở, cần `--expose-gc`); không cờ nào qua thì bỏ B3 | R3 | main.go (sửa) | M1b (G-flag, G-gc) |
| B4 | (Có điều kiện, cổng G-vis) Hook Go cho thu nhỏ: `mainWindow.OnWindowEvent(events.Common.WindowMinimise/WindowUnMinimise, …)` (cạnh hook `WindowFilesDropped` ở `main.go:149`) phát event `window:minimised` (payload `bool`). **Không cần cho việc đo** (Q27=A đo restore bằng điểm ảnh, sàng lọc cờ không cần hook). Chỉ làm khi F1 được làm (G-gc mở) **và** T1 xác nhận thu nhỏ thật (không CDP) vẫn để `visibilityState = visible`; nếu thành `hidden` thì F1 dùng `useDocumentVisibility` và bỏ B4. Không có binding mới, không `FreeOSMemory` (Q30=A) | R3 | main.go (sửa), internal/modules/window/events.go (tạo: hằng event + `application.RegisterEvent[bool]` trong `init()`, theo mục 7 `CLAUDE.md`; tên package đề xuất, code-reviewer kiểm) | F1, T1 (G-vis) |
| B5 | **Bỏ** (Q30=A): bớt bản copy JSON Rust → Go. Đỉnh tạm ~2 MB ở d, Go về 21,9 ở i2-sql | R2 | - | - |
| B6 | **Chờ số đo** (Q31=B): chưa đổi hành vi Fetch all. Sau M1b, orchestrator đưa số kịch bản `g` (cổng G-fetchall) cho người dùng; chỉ khi người dùng duyệt đặt trần mới làm (đổi hành vi của 21d683a, cần message Warn mới và câu hỏi riêng về trần) | R2 | (nếu duyệt) internal/modules/db/submodule_query_mng.go (sửa) | M1b (G-fetchall), người dùng duyệt |
| B7 | (R4, **đã làm**, PR #55, Q24=C, Q26=A) Chặn `args`/`result` của binding khỏi log. Chi tiết ở "Thiết kế B7" dưới mục "Chọn Go hay Rust" | R4 | internal/pkg/logger/logger.go (sửa), main.go (sửa một dòng) | Q24, Q26 |

B1a, B1b, B1c là công cụ đo (không thuộc app); giao cho `go-backend` vì cùng branch R1 và không đụng `frontend/src`. `react-tester` không áp dụng cho `docs/scripts/*.mjs` (ngoài `frontend/src`). B1c chỉ cần B1a + B2 (kịch bản a không dùng CDP nên không gọi `mem-ui.mjs`). B1d là code app nhưng chỉ biên dịch vào bản có tag `devtools`. T1, T2 cũng là công cụ đo, giao cho `go-backend` theo cùng lý do; phần sửa `main_devtools.go` của T1 chỉ biên dịch vào bản đo.

**Hợp đồng B1d** (`benchBrowserArgs`):
- Không có env `S3B_BENCH_CDP_PORT` (hoặc rỗng): trả `nil`, không log, không thêm gì (bản đo chạy như `a-nocdp`).
- Giá trị là số nguyên thập phân trong khoảng 1024–65535 (`strconv.Atoi`, không cắt khoảng trắng): trả `[]string{"--remote-debugging-port=<cổng>"}` và log `Info` một dòng kèm cổng (không có secret).
- Giá trị khác (chữ, số âm, < 1024, > 65535, có khoảng trắng): trả `nil`, log `Warn` kèm giá trị; app vẫn chạy bình thường.
- Không thêm `--remote-debugging-address` hay cờ nào khác; Chromium mặc định bind cổng debug ở 127.0.0.1 (chưa xác minh với WebView2, verifier kiểm một lần, Rủi ro 7).
- Bản không tag `devtools` (release, portable, dev `wails3 task dev`): stub trả `nil`, env bị bỏ qua hoàn toàn.

### Thiết kế B1 (giai đoạn 1)

**Phân vai.** PowerShell (`mem-bench.ps1`) mở/đóng app, đặt env, lấy mẫu WMI, điền hộp thoại native (UI Automation), thu nhỏ/khôi phục cửa sổ, đọc file probe, tính trung vị, ghi kết quả. Node (`docs/scripts/mem-ui.mjs`, chạy `node scripts/mem-ui.mjs <step> --port <p> [tham số]` trong `docs/`) chỉ làm thao tác UI, đo thời gian trong trang và đọc JS heap, mỗi lần gọi một bước rồi thoát.

**Hai bản build** (Q20, cập nhật 2026-11-23):
- **Bản release** (`build/bin/S3Browser.exe`, `go tool wails3 task windows:build`): chỉ dùng cho `a-release` (không env debug) và cho CI. Không chứa code B1d (stub), nên `S3B_BENCH_CDP_PORT` không có tác dụng.
- **Bản đo** (`build/bin/bench/S3Browser.exe`, `-tags production,devtools` qua `EXTRA_TAGS=devtools OUT_DIR=build/bin/bench`): dùng cho `a-nocdp`, `a-cdp` và toàn bộ phiên b–f. Khác bản release ở `AreDevToolsEnabled`, menu role (đã xác minh, xem "Hiện trạng") và đoạn B1d đọc `S3B_BENCH_CDP_PORT` (không đặt env thì không làm gì). Cổng CDP chỉ mở khi script đặt env này.
- Script ghi commit, tag build (đọc `go version -m <exe>` lấy `-tags`) của cả hai exe vào `summary.md`; từ chối chạy b–f nếu exe bản đo không có tag `devtools`.

**`mem-bench.ps1` — tham số** (comment-based help giống `db-bench.ps1`):
- `-Exe <đường dẫn>` (mặc định `build/bin/S3Browser.exe`), `-BenchExe <đường dẫn>` (mặc định `build/bin/bench/S3Browser.exe`), hoặc `-ProcessName <tên>` cho app so sánh (A5:SQL Mk-2, Navicat: chế độ bán tự động, Q17).
- `-Scenario` (`a`, `b`, `c`, `d`, `e`, `f`, `all`; mặc định `all`), `-Runs` (mặc định 3), `-NoCdp` (chỉ `a-release`, dùng cho CI), `-OutDir` (mặc định `test-env/mem/report/<ngày>_<giờ>/`, gitignore).
- Kết nối: `-S3Endpoint`, `-S3AccessKey`, `-S3SecretKey` (mặc định đọc từ env `S3B_BENCH_*`, không ghi secret vào CSV/log), `-Bucket` (mặc định `s3b-mem-10k`), `-SqliteFile` (mặc định trong `OutDir`; dùng lại cho app so sánh).
- `-PrepareData`: tạo bucket 10.000 object bằng `docker exec s3b-test-minio sh -c "... mc ..."` (sinh file trong container rồi `mc cp --recursive`), tạo file upload cho c (mặc định 100 file × 4 MiB trong thư mục tạm, chỉnh bằng `-UploadCount`/`-UploadSizeMiB`).

**Mở app.** Từ chối chạy khi đã có `S3Browser.exe` khác đang chạy (tránh dùng chung process browser WebView2). Env cho riêng process con: `APPDATA=<OutDir>\appdata-<run>` (cách ly DB, log, setting và user data WebView2 `%APPDATA%\S3Browser.exe`), `S3B_MEMPROBE=<OutDir>\probe-<run>.jsonl`, và khi cần CDP `S3B_BENCH_CDP_PORT=<cổng loopback trống>` (B1d; chỉ bản đo đọc env này). Không đặt `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` (Wails xoá env này trong process app, xem "Hiện trạng") và không bù switch (Q23 không còn cần). Sau khi mở, kiểm `--user-data-dir=` của process browser nằm trong thư mục tạm, (khi có CDP) `http://127.0.0.1:<cổng>/json/version` trả lời, và so danh sách switch của process browser với lượt không CDP (ghi vào `summary.md`; lệch ngoài `--remote-debugging-port` thì ghi Notes); không đạt thì dừng với thông báo rõ (Rủi ro 4, 6).

**Đóng app và dọn (L1, L2).**
- **L1**: trước khi đóng, `Stop-App` lấy danh sách PID của cả cây process (`Get-Tree`, gồm `msedgewebview2.exe`). Sau khi process app thoát (hoặc `taskkill /T /F`), chờ tới khi **mọi PID trong cây** đã thoát (tối đa ~15 s; còn sót thì `taskkill /PID <pid> /F` từng cái), rồi mới xoá `appdata-<build>-<run>`. Xoá lỗi (file còn bị giữ) thì thử lại vài lần cách 2 s; vẫn còn thì ghi `$script:Notes` ("appdata-<build>-<run> không xoá được: <lý do>") để hiện trong `summary.md`, không làm hỏng phiên.
- **L2**: khi `Start-App` lỗi (ví dụ cổng CDP không trả lời `/json/version`, không thấy process browser, user data sai chỗ), nhánh `catch` không gọi `mem-ui.mjs close-app` qua cổng chết (tránh chờ timeout Playwright vô ích): đặt `Port = 0` (hoặc cờ tương đương) trước khi gọi `Stop-App`, để `Stop-App` đóng bằng `CloseMainWindow` rồi `taskkill /T /F` nếu chưa thoát, sau đó dọn như L1.

**Cây process và phân loại.** Từ PID gốc, dựng cây bằng `Get-CimInstance Win32_Process` (`ProcessId`, `ParentProcessId`, `CommandLine`) lặp tới hết con cháu. Phân loại: process app = `go`; `msedgewebview2.exe` không có `--type=` = `browser`; `--type=renderer`, `--type=gpu-process`, `--type=utility` (gồm network/storage service), `crashpad-handler` và loại khác = `other`. Private WS lấy từ `Win32_PerfFormattedData_PerfProc_Process.WorkingSetPrivate` khớp theo `IDProcess` (không theo tên instance, vì tên có `#n` và phụ thuộc ngôn ngữ). Mỗi điểm đo lấy 5 mẫu cách 2 giây, ghi trung vị.

**Tách phần.** `go_runtime` = `/memory/classes/total:bytes` − `/memory/classes/heap/released:bytes` của dòng probe gần nhất (heap released đã được trả về OS nên không còn nằm trong bộ nhớ riêng của process); `go_heap` = `heap/objects`; `native_other` = PrivateBytes(go) − `go_runtime` (PrivateBytes là bộ nhớ commit của process Go, ghi thành cột `go_private`; dùng thay Private WS vì Private WS bị trim khi thu nhỏ nên có thể nhỏ hơn số probe; gồm DLL Rust + tokio, Wails/COM, Q4=A); ghi kèm `dllLoaded`. Phần "DLL Rust" = hiệu số `native_other` sau và trước khi `dllLoaded` chuyển true trong cùng phiên.

**Các lượt chạy.** Một lần `-Scenario all -Runs 3` gồm:
- `a-release` × 3 (bản release, không env debug): mở app, chờ 30 s → mẫu `a@30s`; chờ tới 6 phút → mẫu `i1@6m`; đóng app.
- `a-nocdp` × 3 (bản đo, không env debug): như trên.
- Phiên chính × 3 (bản đo, có cổng CDP, Q19=A), trình tự bên dưới. Bước 1 của phiên chính chính là `a-cdp`.

**Trình tự phiên chính** (Q19=A, một phiên app nối tiếp):
1. a / i1 (`a-cdp`): mở app, nối/ngắt CDP một lần (như các bước khác), chờ 30 s → mẫu `a@30s`; chờ tới 6 phút → mẫu `i1@6m` (vượt ngưỡng idle 5 phút của Q8=C, để số nền và số sau R3 lấy cùng thời điểm).
2. b: `mem-ui.mjs connect-s3` (tạo profile MinIO, Connect, mở bucket, cuộn tới hết để nạp đủ 10.000 object) → `mem-ui.mjs scroll-s3` (đo **`scroll-warm`**, xem "Đo thời gian UI") → ngắt CDP, chờ 30 s → mẫu `b`; chờ 6 phút không thao tác → mẫu `i2-s3`; rồi `mem-ui.mjs scroll-s3` lần nữa → **`scroll-after-idle`** (thao tác đầu sau idle).
3. c: `mem-ui.mjs upload` (tiêm event thả file → upload thật); trong lúc truyền lấy mẫu mỗi 2 s, ghi **đỉnh**. Sau đó download (Q15=A, xem "Download bằng UI Automation") → lấy đỉnh; chờ 30 s sau khi xong → mẫu `c-after`.
4. d: `mem-ui.mjs sqlite` (chuyển SQL, tạo profile SQLite, Connect và ghi **thời gian Connect đầu** từ lúc bấm tới khi cây hiện, chạy `SELECT` 10.000 dòng, chờ grid có dữ liệu) → mẫu `d`; ngắt rồi Connect lại để có thời gian Connect lần hai (hiệu số ≈ chi phí nạp DLL, Q6); `mem-ui.mjs open-tab-sql` (đo **`open-tab-warm`**); chờ 6 phút → mẫu `i2-sql`; rồi `mem-ui.mjs open-tab-sql` lần nữa → **`open-tab-after-idle`**.
5. e (Q18=C):
   - e-s3: `mem-ui.mjs tabs-s3` mở 5 tab S3, mỗi tab mở bucket 10.000 object và cuộn tới hết → mẫu `e-s3-open`; `mem-ui.mjs close-all --mode s3` đóng hết tab S3 và ngắt kết nối → chờ 30 s mẫu `e-s3-closed`.
   - e-sql: `mem-ui.mjs tabs-sql` mở 5 tab SQL, mỗi tab chạy truy vấn 10.000 dòng → mẫu `e-sql-open`; `mem-ui.mjs close-all --mode sql` đóng hết tab SQL và ngắt kết nối → chờ 30 s mẫu `e-sql-closed`.
   - Chờ 6 phút → mẫu `i3` (sau khi cả S3 lẫn SQL đã đóng hết).
6. i4: `mem-ui.mjs minimize` (bấm nút thu nhỏ của `WindowControls`, ghi `document.visibilityState` sau khi thu nhỏ) → chờ 30 s mẫu `i4@30s`, 6 phút mẫu `i4@6m`; rồi đo **`restore`** (xem "Đo thời gian UI").
7. f: để yên 30 phút, lấy mẫu mỗi phút, ghi mẫu cuối `f` và đường cong.
8. Đóng app bằng nút đóng (`mem-ui.mjs close-app`) hoặc `CloseMainWindow`; dọn `appdata-<run>` (theo L1).

Thời gian ước tính: phiên chính ~80 phút (6 điểm chờ 6 phút + f 30 phút + thao tác), × 3 = ~4 giờ; thêm `a-release` và `a-nocdp` (6 lượt × ~6,5 phút ≈ 40 phút). Tổng ~4,7 giờ, chưa kể app so sánh.

**Đo thời gian UI (Q21=B).** Đồng hồ: `Date.now()` trong trang và `[DateTimeOffset]::UtcNow` trong PowerShell cùng lấy giờ hệ thống của một máy, so trực tiếp được (sai lệch cỡ 1 ms). Mỗi số ghi trung vị 3 phiên.
- **`restore`** (từ thu nhỏ tới UI vẽ xong): sau mẫu `i4@6m`, `mem-ui.mjs arm-restore` nối CDP, cài trong trang một listener `visibilitychange` ghi `window.__s3bRestore = Date.now()` sau hai `requestAnimationFrame` liên tiếp khi trang chuyển sang `visible` (khung đầu tiên đã vẽ), rồi ngắt CDP (listener ở lại trong trang). PowerShell ghi `t0` rồi gọi `ShowWindow(SW_RESTORE)` qua P/Invoke; `mem-ui.mjs read-restore` đọc `__s3bRestore`; `restore_ms = __s3bRestore − t0`. Nếu thu nhỏ không làm `visibilityState` thành `hidden` (Rủi ro 15) thì ghi `restore: N/A (visibility không đổi)`. `arm-restore` chạy sau mẫu `i4@6m` để phiên CDP không lẫn vào mẫu i4. **Kết quả R1: N/A cả 3 lượt; T1 thay bằng cách đo điểm ảnh màn hình (Q27=A).**
- **`scroll-warm` / `scroll-after-idle`** (cuộn list 10.000 object): `mem-ui.mjs scroll-s3` trong trang ghi `t0 = performance.now()`, đặt `scrollTop` của khung cuộn list tới khoảng giữa (vị trí dòng ~5.000, tính từ chiều cao cuộn), chờ tới khi phần tử dòng của vị trí đó có trong DOM, rồi hai `requestAnimationFrame` → `scroll_ms`. Bản `after-idle` chạy ngay sau mẫu `i2-s3`, là thao tác đầu tiên sau 6 phút không thao tác.
- **`open-tab-warm` / `open-tab-after-idle`** (mở tab): `mem-ui.mjs open-tab-sql` bấm nút mở tab SQL mới, đo tới khi editor của tab mới hiện, rồi đóng lại tab đó (để không đổi trạng thái đo `i2-sql`/e). Bản `after-idle` chạy ngay sau mẫu `i2-sql`.
- Phiên CDP của các bước này có mặt cả ở trước và sau tối ưu (cùng cách đo), nên dùng được làm "nền" cho Q10.

**Download bằng UI Automation (Q15=A).** Code thực tế: nhiều object → hộp thoại chọn thư mục (`OpenFile` + `CanChooseDirectories`), một object → hộp thoại lưu (`SaveFile`). Script chọn tất cả object vừa upload nên dùng hộp thoại chọn thư mục; cùng một hàm xử lý được cả hộp thoại lưu (ô Edit + nút OK).
1. PowerShell chạy `mem-ui.mjs download` ở nền (`Start-Process`, không chờ): bước này chọn các object vừa upload, bấm Download, rồi chờ transfer xong (theo UI) mới thoát.
2. Song song, PowerShell (`System.Windows.Automation`, assembly `UIAutomationClient`/`UIAutomationTypes`) chờ tối đa 15 s cửa sổ hộp thoại (class `#32770`) thuộc PID của app; tìm ô Edit đường dẫn và nút OK theo **AutomationId** (không theo tên, vì tên phụ thuộc ngôn ngữ Windows; AutomationId cụ thể **chưa xác minh**, go-backend kiểm bằng `Inspect.exe` hoặc UIA dump khi viết), gõ đường dẫn thư mục tạm `<OutDir>\download-<run>`, bấm OK.
3. Trong lúc chờ node thoát, lấy mẫu mỗi 2 s để có đỉnh download.
4. Không thấy hộp thoại, không điền được, hoặc `mem-ui.mjs download` lỗi: gửi Escape/đóng hộp thoại (để app không bị treo ở hộp thoại modal), dừng node, ghi `download: FAIL (<lý do>)`; kịch bản c chỉ còn số upload, phiên vẫn tiếp tục.
5. Sau c xoá thư mục download tạm.

**JS heap.** Sau mỗi mẫu Private WS, gọi `mem-ui.mjs heap`: nối CDP, `Runtime.getHeapUsage` (usedSize, totalSize) qua `CDPSession` của page app, ngắt. Không ép GC (để số khớp trạng thái thật).

**Sai số (Q5=B, Q20).** Cổng debug, phiên CDP và tag `devtools` (gồm cả đoạn B1d) có thể làm tăng Private WS (chủ yếu process browser và renderer). Cách xử lý:
- Mọi bước UI xong là **ngắt CDP trước** khi chờ ổn định và lấy mẫu; JS heap đọc **sau** mẫu Private WS. Như vậy mẫu chỉ chịu chi phí "cổng mở, không client".
- **Sai số build** = trung vị `a-nocdp` − trung vị `a-release` (theo từng loại process). **Sai số CDP** = trung vị `a-cdp` − trung vị `a-nocdp`. Cả hai ghi thành dòng riêng trong `summary.md`, kèm tổng.
- Bảng b–f, i2–i4 ghi số thô (bản đo, có cổng) và cột "đã trừ sai số a" (sai số build + CDP) để tham khảo. So trước/sau ở giai đoạn 3 luôn dùng **cùng cách đo** (bản đo, có cổng), nên sai số triệt tiêu; số so với A5:SQL Mk-2/Navicat dùng `a-release` cho a và cột đã trừ sai số cho d, e-sql, f, có ghi chú.

**App so sánh (Q17=A).** `-ProcessName` hoặc `-Exe` của A5:SQL Mk-2/Navicat: script mở (hoặc gắn vào process đang chạy), dựng cây process giống trên (không có probe, không có JS heap, không có số thời gian UI). Đo **a, d, e-sql, f** bán tự động: mỗi kịch bản in hướng dẫn một dòng (ví dụ d: "mở file SQLite `<SqliteFile>`, chạy `SELECT` 10.000 dòng, nhấn Enter"; e-sql: "mở 5 tab truy vấn, mỗi tab chạy câu trên, nhấn Enter", rồi "đóng hết tab và ngắt kết nối, nhấn Enter") rồi chờ Enter, sau đó chờ ổn định và lấy mẫu như S3Browser. b, c ghi `N/A` (không có S3). Dùng cùng file SQLite với kịch bản d của S3Browser. A5:SQL Mk-2/Navicat có mở được SQLite ở bản người dùng đang có hay không: **chưa xác minh**; không được thì ghi `N/A` cho d, e-sql kèm lý do.

**Kết quả.** `samples.csv` (mỗi mẫu: run, build (`release`/`bench`), scenario, point, loại process, pid, privateWsBytes), `timings.csv` (run, metric: `connect-first`, `connect-second`, `restore`, `scroll-warm`, `scroll-after-idle`, `open-tab-warm`, `open-tab-after-idle`, `upload`, `download`; ms; trạng thái), `probe-<run>.jsonl`, `summary.md` (bảng trung vị/min/max theo kịch bản × phần: go_runtime, go_heap, native_other, browser, renderer, gpu, utility, other, tổng cây, JS heap; dòng sai số build và sai số CDP; bảng thời gian UI (trung vị/min/max); `visibilityState` khi thu nhỏ; danh sách switch browser của từng chế độ; trạng thái download; thông tin máy, bản build, tag, commit). Người dùng chép `summary.md` + CSV vào `sprints/sprint-20/measurements.md` và `sprints/sprint-20/mem/` (chỉ commit ở `SP-20/sprint_docs`).

**`mem-ui.mjs` — các bước:** `connect-s3`, `scroll-s3`, `upload`, `download`, `sqlite`, `open-tab-sql`, `tabs-s3`, `tabs-sql`, `close-all --mode s3|sql`, `minimize`, `arm-restore`, `read-restore`, `heap`, `close-app`. Truy vấn DOM theo role/label/text với nhãn `en` (script đặt ngôn ngữ app là English ở lần mở đầu qua Settings nếu cần; `APPDATA` mới nên setting mặc định). Upload: dựng `FilesDroppedOutput` (groups, kích thước file, giới hạn `maxFilesPerFolder` 50 → chia nhóm theo thư mục con) và tiêm `EventFilesDropped` với `tabId` lấy từ `data-tab-id` của list đang mở; tên event lấy từ `internal/modules/bucket/events.go` (go-backend tra khi viết). Mỗi bước có timeout và in JSON kết quả (thời gian, trạng thái) cho PowerShell đọc; lỗi thì exit code ≠ 0 và PowerShell ghi `FAIL` cho kịch bản/số đo đó, không dừng cả phiên.

**`.github/workflows/mem-bench.yml` (B1c, Q16=B).**
- Trigger: `pull_request` vào `branches: ['SP-*/release', staging]` (mặc định types `opened`, `synchronize`, `reopened`); thêm `workflow_dispatch` để chạy tay khi cần. Lọc PR chỉ đổi tài liệu bằng `paths-ignore` nếu Q22=A (danh sách dự kiến: `sprints/**`, `memory/**`, `**/*.md`, `docs/user-guide/**`, `docs/images/**`; không lọc `docs/scripts/**`).
- `concurrency: { group: mem-bench-${{ github.event.pull_request.number || github.ref }}, cancel-in-progress: true }`: push mới lên cùng PR huỷ lượt cũ.
- `runs-on: windows-latest`, `timeout-minutes: 75`, `permissions: contents: read`, không secret.
- Bước: checkout; `actions/setup-go` (go.mod); `oven-sh/setup-bun`; Rust `dtolnay/rust-toolchain@stable` (target msvc) + `Swatinem/rust-cache` (`workspaces: rust`), giống `pre-release.yml`, vì `build:native` chạy `common:copy:dll`; `go tool wails3 task windows:build` (bản release thuần, không cần bản `devtools`); kiểm WebView2 Runtime có trên runner (registry `EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}`), thiếu thì fail rõ ràng; `pwsh test-env/mem-bench.ps1 -Scenario a -Runs 3 -NoCdp` (chỉ `a-release`, không cần Playwright, MinIO hay `bun install --cwd docs`); `actions/upload-artifact` thư mục kết quả; ghi `summary.md` vào `$GITHUB_STEP_SUMMARY`.
- Job chỉ fail khi script lỗi (không đặt ngưỡng RAM); số CI ghi "tham khảo" trong `summary.md`. Không phải required check (branch protection do người dùng quản lý).
- **Thời gian/chi phí (ước tính, chưa đo)**: build ~12–18 phút khi cache Rust trúng (frontend + Rust + Go; lần đầu/không trúng cache có thể ~25 phút), đo 3 × ~7 phút ≈ 21 phút, tổng ~35–45 phút mỗi lượt, mỗi push lên PR là một lượt (lượt cũ bị huỷ). Runner Windows của GitHub: repo public thì miễn phí; repo private thì tính phút theo hệ số 2 (khoảng 70–90 phút quota mỗi lượt). Repo public hay private: **chưa xác minh**. Mỗi sprint có khoảng 3–5 PR feature + 1 PR docs + 1 PR release → staging.

### Thiết kế giai đoạn 3

**Nguyên tắc chung của T1, T2:** không đổi cách lấy các điểm đã có (a–f, i1–i4, thời gian UI cũ), chỉ thêm điểm, cột và bước chạy **sau** mẫu tương ứng, để nền M1 (đo bằng script của PR #54) so được với số sau tối ưu. Script `test-env/mem-bench-all.ps1` của PR #54 (chưa có ở branch hiện tại; tham số chưa xác minh) phải vẫn chạy được sau T1.

**T1 — đo đối chứng và tách nhiễu** (`mem-bench.ps1`, `mem-ui.mjs`, `main_devtools.go`; file đã có trong PR #54, nên chỉ tách branch sau khi #54 merge):
1. `-Scenario` nhận danh sách ngăn bằng dấu phẩy (ví dụ `b,d,e,i4,f`) để chạy phiên đối chứng không có c (Q32=A).
2. `summary.md` thêm cột `total_nogpu` (trung vị theo lượt của total − gpu), mức GPU từng lượt (`L`/`H`, ngưỡng 160 MiB ở bản có cổng) và số process theo loại (biết có renderer dự phòng hay không). Thêm tham số (ví dụ `-Summarize <OutDir cũ>`) tính lại `summary.md` từ `samples.csv` có sẵn, để có `total_nogpu` cho nền M1 mà không đo lại.
3. Bước `heap` ghi thêm `jsHeapTotal` (đã có trong JSON, chưa vào summary) và `Performance.getMetrics` (`Nodes`, `Documents`, `JSEventListeners`) thành cột `dom_nodes`, `js_listeners`; luôn chạy một lần ở đầu phiên (sau `a@30s` hoặc ngay sau khi mở app nếu không có a) để có mốc i1 cho G-dom.
4. Download: ghi mọi mẫu 2 s kèm mốc "hộp thoại đã đóng" (ngay sau khi UIA bấm OK) → hai điểm `c-peak-download-dialog` (trước mốc) và `c-peak-download-transfer` (sau mốc).
5. Visibility khi thu nhỏ không qua CDP (cổng G-vis): sau khi đo `restore` (mục 6), `mem-ui.mjs arm-visibility` cài listener ghi `[Date.now(), visibilityState]` vào `window.__s3bVis` rồi ngắt CDP; PowerShell thu nhỏ bằng `ShowWindow(SW_MINIMIZE)`, chờ 10 s, khôi phục; `read-visibility` đọc log → ghi "visibility khi thu nhỏ (không CDP)". Chạy sau mẫu `i4@6m` và `restore` nên không đổi các mẫu i4. Kết quả quyết định B4 (chỉ khi F1 được làm).
6. `restore` theo Q27=A (thay `arm-restore`/`read-restore`): ngay trước bước `mem-ui.mjs minimize`, PowerShell đưa cửa sổ app lên trên cùng (`SetForegroundWindow`), chụp một vùng nhỏ giữa list (`Graphics.CopyFromScreen`, `System.Drawing`) làm mẫu; sau mẫu `i4@6m` ghi `t0` ngay trước `ShowWindow(SW_RESTORE)`, chụp lại vùng đó mỗi ~10 ms tới khi khớp mẫu (cho phép sai lệch nhỏ do khử răng cưa; ngưỡng chốt khi code) hoặc hết 5 s → `restore_ms` (hết giờ thì `FAIL`). Ghi sai số ~10–16 ms trong `summary.md`. Không đổi code app.
7. Sàng lọc cờ không cần build lại (Q28=B): `main_devtools.go` đọc thêm `S3B_BENCH_BROWSER_ARGS` (cờ ngăn bằng dấu cách, mỗi cờ phải bắt đầu `--`; từ chối `--remote-debugging-*`, `--user-data-dir*`; cờ `--js-flags=` gộp thành một) nối vào `AdditionalBrowserArgs`, và `S3B_BENCH_DISABLE_FEATURES` (tên feature ngăn bằng dấu phẩy) nối vào `Options.Windows.DisabledFeatures`. `mem-bench.ps1` thêm `-BrowserArgs`, `-DisableFeatures`, ghi vào `summary.md` và kiểm switch trong CommandLine của process browser/renderer/GPU. Bản release (stub) bỏ qua mọi env này.
8. Fetch all (Q31=B), kịch bản mới `g`, **phiên riêng** (mở app mới, không nằm trong `all` và không chen vào phiên chính, để không đổi nền các điểm khác): `-PrepareData` (hoặc chính bước `mem-ui.mjs fetch-all`, như d tạo bảng bằng `WITH RECURSIVE`) tạo bảng 100.000 dòng cùng cấu trúc bảng 10.000 dòng của d trong file SQLite đo; `mem-ui.mjs fetch-all` chuyển SQL, Connect, mở tab Data của bảng đó, bấm Fetch all, chờ số "Loaded rows" bằng 100.000 (nhãn `en` của nút và nhãn đếm lấy từ locale khi viết; chưa xác minh tên chính xác), ghi thời gian `fetch-all` (ms) vào `timings.csv`. Điểm: `g-pre` (sau Connect, trước Fetch all), `g-peak` (đỉnh mẫu 2 s trong lúc nạp), `g-loaded` (ngắt CDP, chờ 30 s), `g-closed` (đóng tab Data + ngắt kết nối, chờ 30 s). Có cả `go_private`, renderer, JS heap. Lệnh: `-Scenario g -Runs 3`.

**T2 — chẩn đoán renderer/GPU** (`-Diagnose`, chỉ chạy ở cuối phiên sau mẫu `f`, khi mọi tab đã đóng; không làm đổi các mẫu trước đó):
1. `mem-ui.mjs diag-gc`: CDP `HeapProfiler.collectGarbage` → chờ 30 s → mẫu `f+gc` (kèm `heap`).
2. `diag-pressure`: CDP `Memory.simulatePressureNotification` `{level: 'critical'}` → chờ 30 s → mẫu `f+pressure`.
3. `diag-reload`: CDP `Page.reload`, chờ UI S3 hiện → chờ 60 s → mẫu `f+reload` (kèm `heap`, `dom_nodes`). **Chỉ để chẩn đoán** (giải thích phần renderer chỉ trả được khi tải lại trang, dùng trong báo cáo "không đạt"); không dẫn tới task nào (Q29=A).
4. Ghi hiệu số so với `f` cho renderer, gpu, total−gpu.

**Lượt đo M1 và M1b** (người dùng hoặc orchestrator; không build/test/verify trên cùng máy khi đang đo):
- **M1 — nền sau R4** (trước mọi task giai đoạn 3): sau khi người dùng merge #54 và #55, build lại hai bản từ `origin/SP-20/release`, chạy `test-env/mem-bench-all.ps1 -Runs 3` (~4,7–5 giờ). Ghi `measurements.md` mục "Nền sau R4". Số này là nền cho Q14 và mọi so sánh trước/sau; `total_nogpu` theo lượt tính lại bằng tham số tính lại của T1 (mục 2).
- **M1b — đo bổ sung** (sau khi T1, T2 xong; chạy trên bản build từ branch `SP-20/mem_bench_diag`, không cần chờ PR merge):
  1. Đối chứng (Q32=A) kèm chẩn đoán: `-Scenario b,d,e,i4,f -Runs 1 -Diagnose` (~1,5 giờ). Cho G-uia, G-gc, G-dom, G-vis và số `restore` nền.
  2. Fetch all (Q31=B): `-Scenario g -Runs 3` (~30 phút, chưa xác minh). Cho G-fetchall.
  3. Sàng lọc cờ (Q28=B), mỗi cờ một lượt, so với lượt nền cùng tập kịch bản:
     - Cờ không đổi đường vẽ: `--js-flags=--optimize-for-size`, `--disable-background-networking`, và feature `SpareRendererForSitePerProcess` (qua `-DisableFeatures`, chỉ khi T1 thấy > 1 renderer lúc rảnh): `-Scenario a,b,e -Runs 1` (~35 phút/cờ).
     - Cờ GPU: `--disable-gpu-compositing`, `--disable-gpu`, `--force-gpu-mem-available-mb=<n>` (n bắt đầu 64; hiệu lực trong WebView2 chưa xác minh): `-Scenario a,b,e,i4 -Runs 1` (~45 phút/cờ, có `scroll-warm` và `restore`), so cùng mức GPU.
     - `--js-flags=--expose-gc`: chỉ khi G-gc mở, đo cùng F1 ở branch R3 (không sàng lọc riêng).
     - Cờ có vẻ lợi (gộp các cờ qua sơ bộ) chạy lại `-Scenario all -Runs 3` (~5 giờ) để quyết theo G-flag.
  4. Ghi `measurements.md` các mục "Đối chứng", "Chẩn đoán", "Fetch all", "Sàng lọc cờ", "Kết quả cổng".

**Cổng quyết định** (đánh giá trên M1 + M1b, so cùng cách đo, theo "Cách so" ở mục Phân tích; orchestrator báo kết quả từng cổng và danh sách task sẽ làm cho người dùng trước khi code):
- **G-flag** (B3, mỗi cờ): total−gpu giảm ≥ 10 MiB ở i1 **hoặc** f (hoặc GPU giảm ≥ 20 MiB khi so cùng mức GPU, với cờ GPU), không tăng ≥ 5 MiB ở kịch bản khác, `scroll-warm` không chậm hơn nền (Q14), `restore` ≤ 300 ms, `elapsedMs` trang 10.000 dòng SQLite vẫn < 40 ms (`test-env/db-bench.ps1`), test tay kéo thả, upload/download, SQL editor, tooltip/menu, 3 cỡ giao diện không lỗi vẽ (cờ GPU bắt buộc test tay giao diện, kéo thả, SQL editor theo Q28=B).
- **G-gc**: renderer (`f` − `f+gc`) ≥ 10 MiB → B3 thêm `--js-flags=--expose-gc`, F1 gọi `gc()`.
- **G-dom**: `dom_nodes` ở f > 1,5 × mốc đầu phiên **hoặc** JS heap ở f − i1 ≥ 10 MiB → F2.
- **G-vis** (chỉ khi G-gc mở): "visibility khi thu nhỏ (không CDP)" vẫn `visible` → B4; thành `hidden` → F1 dùng `useDocumentVisibility`, bỏ B4.
- **G-uia**: phiên đối chứng thấp hơn phiên đủ ≥ 20 MiB ở d, e hoặc i3 → nền của d–f lấy từ phiên không c (Q32=A), c đo riêng.
- **G-fetchall** (không tự mở task): orchestrator đưa số `g-pre`, `g-peak`, `g-loaded`, `g-closed`, `fetch-all` (ms) cho người dùng kèm đề xuất của planner (đặt trần hay giữ nguyên); B6 chỉ làm khi người dùng duyệt (đổi hành vi, cần câu hỏi riêng về trần và message Warn).
- Không cổng nào mở: R3/R2 kết thúc với báo cáo số đo, % đạt từng điểm so với Q14=B và lý do, không code app.

### Chọn Go hay Rust (mục 7 `CLAUDE.md`)
- B1a/B1b/B1c: PowerShell, Node, YAML; không thuộc app.
- B1d: Go, chỉ đọc một env và nối một chuỗi vào option Wails khi khởi động, việc nhẹ.
- B2: Go, chỉ đọc `runtime/metrics` của chính Go, việc nhẹ.
- T1, T2: PowerShell/Node (công cụ đo); phần Go của T1 chỉ đọc env ở bản đo.
- B3: Go, là tham số khởi tạo WebView2 do Wails nhận từ Go, chạy một lần lúc khởi động.
- B4: Go, vì sự kiện thu nhỏ chỉ có ở phía Go (FE không thấy, theo số đo R1); việc nhẹ.
- B6 (nếu người dùng duyệt): Go chỉ kiểm/chặn ở lớp `modules/db`; nếu trần cần đếm byte theo từng dòng thì phải làm ở Rust (mục 8 `CLAUDE.md`), chốt khi lập câu hỏi về trần.
- Rust: không có task (DLL + tokio 2,8 MiB). Không có ứng viên chuyển code Go sang Rust: heap Go lúc idle chỉ ~3 MiB, chuyển code không giảm RAM nền.
- B7 (R4): Go, vì là cấu hình logger `slog` của app và Wails chạy trong process Go; việc nhẹ (chạy một lần lúc khởi động, cộng một hàm `ReplaceAttr` nếu Q24 = B hoặc C).

### Thiết kế B7 (R4, chờ Q24–Q26)
> Đã làm theo Q24=C, Q26=A (PR #55). Giữ nguyên thiết kế dưới đây làm tài liệu.

- Tách hàm thuần trong `internal/pkg/logger/logger.go`: `newHandler(w io.Writer, debug bool) slog.Handler`, trả `slog.NewJSONHandler(w, &slog.HandlerOptions{Level: <Debug nếu debug, ngược lại Info>, AddSource: true, ReplaceAttr: <nếu Q24 = B/C>})`. `Setup` gọi `newHandler(io.MultiWriter(rotator, os.Stdout), cfg.Debug)`; tách hàm để go-tester test được mà không ghi vào thư mục dữ liệu thật.
- Q24 = A hoặc C: thêm field `Debug bool` vào `logger.Config`; `main.go:92-94` truyền `logger.Config{AppName: cfg.Name, Debug: DevMode}`. Bản production và bản đo (`production,devtools`) ở INFO, `wails3 task dev` ở DEBUG. Sửa doc comment của `Setup` (hiện ghi "debug level").
- Q24 = B hoặc C: `ReplaceAttr` thay giá trị của attr cấp gốc (`len(groups) == 0`) có key `args` hoặc `result` bằng `slog.StringValue("[redacted]")`, giữ nguyên mọi attr khác. Comment ghi rõ hai key này đến từ Wails v3.1.0 `messageprocessor_call.go` ("Binding call complete") và `messageprocessor.go` ("Runtime call").
- Q24 = D: không đổi `logger.go` (trừ doc comment); `main.go` chỉ gán `Options.Logger = appLogger` khi `DevMode` (production để nil).
- Q26 = A: trong `Setup`, trước khi tạo `lumberjack.Logger`, nếu chưa có `logs/.redacted` thì xoá `logs/app.log` và `logs/app-*.log*` (dạng tên backup của lumberjack, gồm `.gz`), rồi tạo file đánh dấu rỗng. Lỗi xoá/tạo đánh dấu không làm hỏng khởi động (ghi Warn sau khi logger đã dựng). Tên file đánh dấu chốt khi code.
- Không đổi: định dạng JSON, `AddSource`, đường dẫn `app.log`, tham số xoay vòng, stdout. Không thêm message code, không đổi binding (không cần sinh lại bindings), không có task native/frontend.
- Ngoài phạm vi (ghi nhận cho giai đoạn 2): Wails vẫn `json.Marshal` args và result của mọi binding call dù mức log là INFO (`messageprocessor_call.go:126`, `:130`), kể cả trang 10.000 dòng. Muốn bỏ thì phải sửa/fork Wails; chỉ đề xuất nếu số đo d/e cho thấy đáng kể (Rủi ro 27). **Giai đoạn 2: không đề xuất** (Go chỉ có đỉnh tạm, heap về 3,1 MiB lúc idle).

Message code mới: không (B6 nếu được duyệt sẽ cần một mã Warn mới, chốt khi đó). | Migration / sqlc: không | Cần sinh lại bindings: giai đoạn 1 không; T1, T2, B3 không; **B4 có** (event mới `window:minimised` đăng ký bằng `RegisterEvent` sinh type trong `frontend/bindings/.../events`), chỉ khi B4 được làm.

Dùng lại: B1b dùng `playwright` đã có trong `docs/package.json` và cách tiêm event `window._wails.dispatchWailsEvent` của `shots.mjs`; B1a theo khung `db-bench.ps1` (help, `$ErrorActionPreference`, thông tin máy qua `Win32_Processor`/`Win32_ComputerSystem`/`Win32_OperatingSystem`), UI Automation có sẵn trong .NET của Windows (không cài thêm), `Get-Tree` và `$script:Notes` sẵn có trong `mem-bench.ps1` cho L1/L2; bản đo dùng `EXTRA_TAGS`/`OUT_DIR` sẵn có của `build/windows/Taskfile.yml`; B1c theo các bước setup của `pre-release.yml`; MinIO và `mc` của `test-env/docker-compose-minio.yml`. B1d: mẫu build tag `devmode_dev.go`/`devmode_prod.go`, `Options.Windows.AdditionalBrowserArgs` có sẵn của Wails, `appLogger` của `main.go`. B2: `submoduleNativeMng.get/mu`, `logger.With`, `app.Context()`. T1: `[Native.Win]::ShowWindow` và `Measure-Point` sẵn có trong `mem-bench.ps1`, `System.Drawing` của .NET (Q27=A), `benchBrowserArgs` của B1d, bước `sqlite` của `mem-ui.mjs` (Connect + tạo bảng) cho kịch bản g. T2: `CDPSession` như bước `heap`. B3: `WindowsOptions.DisabledFeatures`/`AdditionalBrowserArgs` của Wails. B4: mẫu `mainWindow.OnWindowEvent(events.Common.WindowFilesDropped, …)` ở `main.go:149`, `events.Common.WindowMinimise`/`WindowUnMinimise` (đã kiểm trong `pkg/events/events.go` v3.1.0: mã 1040, 1047), mẫu `events.go` + `RegisterEvent` của `modules/bucket`, `modules/update`. | Hiệu năng: B1d chạy một lần lúc khởi động, không goroutine, bản release không có code. Probe B2 chỉ chạy khi có env, `metrics.Read` với slice cấp sẵn, 2 giây một lần, ghi nối dòng (không giữ lịch sử trong RAM). Script đo lấy mẫu WMI theo PID (một truy vấn `Win32_PerfFormattedData_PerfProc_Process` mỗi mẫu, không truy vấn từng process) để chính script không làm nhiễu CPU. Đo thời gian UI chạy trong trang (`performance.now()`/`requestAnimationFrame`), không tính thời gian nối CDP. T1 chụp màn hình (Q27=A) chỉ một vùng nhỏ, ~10 ms một lần và chỉ trong lúc restore (tối đa 5 s). Kịch bản g (100.000 dòng, có thể vài chục MB JSON) chạy phiên riêng để không đội các điểm khác. B3 là cờ khởi tạo, không chạy lại. B4 chỉ phát event khi trạng thái thu nhỏ đổi (không theo timer).

Dùng lại (B7): hằng `DevMode` sẵn có ở package `main` (`devmode_dev.go`/`devmode_prod.go`), `slog.HandlerOptions.ReplaceAttr` của thư viện chuẩn, `portable.DataDir`/`logDir` sẵn có trong `logger.go`; không thêm dependency. | Hiệu năng (B7): đường nóng là mỗi binding call (danh sách 1.000 object mỗi trang, trang SQL 10.000 dòng ~2 MB). Ở INFO, slog kiểm `Enabled` rồi bỏ bản ghi Debug, không format, không ghi file/stdout; `ReplaceAttr` chỉ so chuỗi key, thay giá trị nên bản ghi không còn chép chuỗi MB nào. Marshal args/result của Wails vẫn còn (xem "Thiết kế B7").

Test hồi quy Go (go-tester, test tạm):
| Task | Function sửa | Nơi gọi | Kịch bản hồi quy (hành vi cũ phải giữ) |
|---|---|---|---|
| B1a/B1b/B1c | (không có function Go) | - | Không có unit test; verifier chạy thử trên máy có bản release và bản đo: `mem-bench.ps1 -Scenario a -Runs 1 -NoCdp` (bản release), `-Scenario a -Runs 1` (đủ `a-release`, `a-nocdp`, `a-cdp`; `a-cdp` mở được cổng qua `S3B_BENCH_CDP_PORT`) và `-Scenario d -Runs 1` (SQLite, không cần Docker; có `connect-first`, `open-tab-warm`, `open-tab-after-idle`); có MinIO thì thêm `-Scenario b -Runs 1` (có `scroll-warm`, `scroll-after-idle`) và `-Scenario c -Runs 1` (download qua UIA PASS, hoặc FAIL có lý do mà phiên vẫn chạy tiếp, không còn hộp thoại treo). Kiểm `summary.md` có đủ cột, sai số build/CDP, danh sách switch (lượt CDP = lượt không CDP + cổng); không lộ secret; không còn process app/WebView2 sót; thư mục `appdata-*` đã xoá hoặc có dòng Notes (L1); `APPDATA` thật không bị đụng. L2: chạy `a-cdp` với bản release (không có B1d, cổng không mở) → Start-App báo lỗi cổng CDP ngay sau timeout `/json/version`, không có lời gọi `mem-ui close-app`, không còn process sót. B1c: chạy `workflow_dispatch` hoặc mở PR thử một lần, có artifact |
| B1d | main_devtools.go: `benchBrowserArgs` (mới, chạy test với `-tags devtools`); main_nodevtools.go: stub (chạy test không tag) | main.go: `main` | Có tag: env không đặt / rỗng → `nil`, không log; `"9222"`, `"1024"`, `"65535"` → đúng một phần tử `--remote-debugging-port=<cổng>`; `"1023"`, `"65536"`, `"0"`, `"-1"`, `"abc"`, `" 9222"`, `"9222x"` → `nil` và có log Warn (logger ghi vào buffer); không tag: mọi giá trị env → `nil`. `main.go` gộp args là một dòng trong `main()` nên không unit test được: verifier `go build ./...`, `go build -tags production,devtools ./...`, `go build -tags production,portable ./...` (tên tag portable kiểm trong `internal/pkg/portable/portable_on.go`), `go vet` cả có/không tag `devtools`, và code-reviewer kiểm nhánh portable vẫn giữ `WebviewBrowserPath`/`WebviewUserDataPath`. Bản release không có env → `AdditionalBrowserArgs` vẫn rỗng như cũ |
| B2 | internal/pkg/memprobe/memprobe.go: `Start` | main.go | không có `S3B_MEMPROBE` thì không tạo file, không goroutine; có biến thì ghi dòng JSON hợp lệ đủ key; dừng khi ctx huỷ; đường dẫn không ghi được thì log, app vẫn chạy |
| B2 | internal/modules/db/submodule_native_mng.go: `Loaded` (mới), `get`; module.go: `Loaded` | memprobe (qua hàm truyền vào), module.go, submodule_conn_mng.go, submodule_query_mng.go | `Loaded()` false trước lần gọi đầu, true sau `get` thành công, false khi nạp lỗi; gọi `Loaded()` không nạp DLL; `get` vẫn nạp lại sau lần lỗi (hành vi cũ), vẫn trả `loadError` (DBE009) |
| T1 | main_devtools.go: `benchBrowserArgs` (sửa: đọc thêm `S3B_BENCH_BROWSER_ARGS`, `S3B_BENCH_DISABLE_FEATURES`; chữ ký đổi nếu cần trả cả danh sách feature); main_nodevtools.go: stub | main.go: `main` | Mọi case cũ của B1d giữ nguyên (cổng hợp lệ/không hợp lệ/không env). Mới: env cờ rỗng → không thêm gì; `"--a --b=1"` → thêm đúng 2 phần tử theo thứ tự; phần tử không bắt đầu `--`, `--remote-debugging-port=1`, `--user-data-dir=x` → bỏ phần tử đó và log Warn; hai `--js-flags=` → gộp thành một `--js-flags=` có cả hai giá trị; features `"A,B"` → `["A","B"]`, phần tử rỗng bị bỏ; stub (không tag) bỏ qua mọi env. Verifier: `go build`/`go vet` có và không tag `devtools`, chạy bản đo với `-BrowserArgs '--js-flags=--optimize-for-size'` và với `-BrowserArgs '--disable-gpu-compositing'` thấy cờ trong CommandLine process browser và `msSmartScreenProtection` vẫn còn trong switch `--disable-features`. Script (không unit test): `-Scenario b,d,e,i4,f -Runs 1` chạy được và không có điểm c; `-Scenario g -Runs 1` có `g-pre`, `g-peak`, `g-loaded`, `g-closed`, `fetch-all` (ms) và "Loaded rows" = 100.000; `restore` có số ms (không còn N/A) và đối chiếu một lần với quay màn hình; "visibility khi thu nhỏ (không CDP)" có giá trị; tham số tính lại `summary.md` từ `samples.csv` cũ cho cùng trung vị các cột cũ; các cột/điểm cũ của `-Scenario a -Runs 1` không đổi cách tính |
| T2 | (không có function Go) | - | Verifier chạy `-Scenario a,f -Runs 1 -Diagnose` (f rút ngắn nếu script có tham số thời gian; không có thì chạy đủ): có mẫu `f+gc`, `f+pressure`, `f+reload`, không còn process sót, các mẫu trước `f` không đổi cách lấy |
| B3 | main.go: `applyBrowserFlags` (mới, hàm thuần) | main.go: `main` | Không portable: `DisabledFeatures`/`AdditionalBrowserArgs` có đúng cờ đã chọn, đúng một `--js-flags=`; portable (giả `WindowsOptions` có `WebviewBrowserPath`/`WebviewUserDataPath`): hai field đó giữ nguyên, cờ vẫn có; args đã có sẵn (ví dụ cổng của B1d thêm sau) không bị ghi đè; gọi hai lần không nhân đôi cờ (nếu hàm có thể bị gọi lại). Verifier: `go build`/`go vet` không tag, `-tags production`, `production,devtools`, `production,portable`; chạy bản release xem switch process browser có cờ và vẫn có `msSmartScreenProtection`; nếu có cờ GPU: test tay giao diện 3 cỡ, kéo thả, SQL editor, upload/download |
| B4 | main.go: hook thu nhỏ (tách hàm thuần `onMinimiseChanged(emit func(bool)) (minimise, unminimise func(*application.WindowEvent))` hoặc tương đương để test); internal/modules/window/events.go | main.go: `main`; FE F1 | Thu nhỏ → phát `true` đúng 1 lần; mở lại (UnMinimise) → phát `false`; hai lần thu nhỏ liên tiếp không có mở lại → chỉ phát lần đầu; hook `WindowFilesDropped` vẫn hoạt động (đăng ký như cũ). Bindings sinh lại có type event `window:minimised` |
| B6 | (chỉ khi người dùng duyệt sau G-fetchall) submodule_query_mng.go: `fetchRows` | db/module.go, db_handler.go | Fetch thường giữ `pageSize`/`maxPageBytes`/`queryTimeout`; tab đã đóng vẫn trả `closedMessage()`; Fetch all dưới trần trả đủ như cũ; vượt trần dừng và trả cảnh báo (message Warn mới) |
| B7 | internal/pkg/logger/logger.go: `newHandler` (mới), `Setup`, `Config` (thêm `Debug` nếu Q24 = A/C) | main.go: `main` (nơi gọi duy nhất); gián tiếp: mọi `m.logger` của module (cùng logger) và Wails `MessageProcessor` | `newHandler(buf, true)`: `Enabled(Debug)` true, dòng Debug của app ghi ra như cũ; `newHandler(buf, false)` (A/C): `Enabled(Debug)` false, Info/Warn/Error vẫn ghi; giả đúng dòng Wails `logger.Debug("Binding call complete:", "id", "1", "method", "X", "args", "[{\"secretKey\":\"S3CRET\"}]", "result", "{\"rows\":\"DATA\"}")` và `"Runtime call:"` với `args`: ở INFO buffer rỗng; ở DEBUG với B/C buffer không chứa `S3CRET`/`DATA`, có `"args":"[redacted]"`, `"result":"[redacted]"`, vẫn có `id`, `method`; attr khác (`error`, `connectionId`, `code`, `port`) và attr trong group không bị đổi; mỗi bản ghi vẫn là một dòng JSON hợp lệ có `time`, `level`, `msg`, `source` (AddSource giữ). `Setup` với `APPDATA` trỏ thư mục tạm (Windows, không tag portable): tạo `logs/app.log`, Closer đóng được, `slog.Default()` là logger trả về. Q26 = A: có `app.log` + `app-<ngày>.log.gz` cũ, chưa có đánh dấu → bị xoá, tạo đánh dấu, `app.log` mới chỉ có dòng mới; đã có đánh dấu → không xoá gì; không có thư mục logs → chạy bình thường. Chạy thêm với `-tags portable` nếu đổi đường dẫn (chỉ để chắc compile). `main.go`: verifier `go build ./...`, `go build -tags production ./...`, `go build -tags production,devtools ./...`, `go build -tags production,portable ./...`, `go vet`; chạy bản production thật: tạo profile MinIO có secret key, DB profile có mật khẩu, export profile có mật khẩu, chạy `SELECT` → grep `app.log` (trong `APPDATA` tạm) không thấy các giá trị đó; chạy `wails3 task dev` thấy log Debug của app còn (A/C) |

## 4. Task frontend (react-frontend)
Mọi task frontend giai đoạn 3 **có điều kiện** theo cổng ở "Thiết kế giai đoạn 3"; không cổng nào mở thì không có task frontend. F3 (reload) đã bỏ (Q29=A).

| # | Task | Yêu cầu | File sửa / tạo | Phụ thuộc |
|---|---|---|---|---|
| F1 | (Chỉ khi G-gc mở) Hook idle theo Q8=C: `useIdle(300_000)` của `@mantine/hooks`; tín hiệu thu nhỏ lấy từ `useDocumentVisibility()` nếu T1 xác nhận thu nhỏ thật làm trang `hidden`, ngược lại từ event `window:minimised` của B4 (`Events.On`) (cổng G-vis). Một "đợt idle" bắt đầu khi chuyển sang idle hoặc thu nhỏ, kết thúc khi có thao tác hoặc mở lại; mỗi đợt gọi `globalThis.gc?.()` **tối đa 1 lần**. Gắn một lần ở `MainLayout`. Không gọi IPC, không reload | R3 | frontend/src/common/hooks/useIdleTrim.ts (tạo), frontend/src/components/layouts/MainLayout.tsx (sửa) | B3 (cờ `--expose-gc`), B4 (nếu G-vis cần) |
| F2 | (Chỉ khi G-dom mở) Bỏ mount workspace **không active** khi nó không còn gì cần giữ: S3 không có connection và không có transfer đang chạy; SQL không có profile đang Connect và không tab SQL có nội dung. Bỏ khỏi `visited` (chunk đã nạp vẫn giữ trong `lazyWorkspaces`, vào lại không tải lại chunk); state store zustand (`tabListStore`, store SQL) ở module nên không mất. Các điều kiện "đang có connection/transfer/nội dung tab" đọc từ store có sẵn (tên selector chốt khi code, chưa xác minh từng store) | R2 | frontend/src/components/layouts/MainLayout.tsx (sửa) | T2, M1b |
| F3 | **Bỏ** (Q29=A): tải lại trang khi app trống | R3 | - | - |

i18n key mới (đủ 7 ngôn ngữ): không (F1, F2 không có UI).

Dùng lại: `useIdle`, `useDocumentVisibility` (`@mantine/hooks`, đã kiểm có trong `node_modules/@mantine/hooks`), `Events.On` của `@wailsio/runtime` (mẫu `DownloaderWindow.tsx:34-57`), `lazyWorkspaces`/`visited` sẵn có của `MainLayout.tsx`, selector của `tabListStore`, `downloaderStore` và store SQL. Không tự viết hook idle. | Hiệu năng: `useIdle` dùng listener sẵn của Mantine, không gắn `mousemove` riêng; hành động chỉ chạy khi chuyển trạng thái, không theo timer lặp. `gc()` là GC đầy đủ có dừng JS (cỡ vài chục ms với heap ~30 MiB), chỉ chạy khi idle/thu nhỏ nên người dùng không thấy; phải đo `scroll-after-idle`/`open-tab-after-idle` (Q10). F2 làm mount lại workspace khi quay lại chế độ đó: đo thời gian chuyển chế độ trước/sau (không được chậm thấy rõ, ngưỡng theo Q10 "thao tác đầu ≤ +100 ms"). Hằng 5 phút đặt một chỗ.

Test frontend (react-tester):
| Task | File cần test | Case cần phủ |
|---|---|---|
| F1 | frontend/src/common/hooks/useIdleTrim.ts | chưa đủ 5 phút thì không chạy; đủ 5 phút chạy `gc` đúng 1 lần; còn idle thì không chạy lại; có thao tác rồi idle lần nữa thì chạy lại; thu nhỏ (visibility `hidden` hoặc event `window:minimised` true, theo nhánh được chọn) thì chạy ngay; đã chạy vì idle rồi thu nhỏ trong cùng đợt thì không chạy lần hai; thu nhỏ → mở lại → thu nhỏ là đợt mới; `globalThis.gc` không tồn tại thì không lỗi; unmount thì gỡ listener và không chạy nữa; không bao giờ gọi `location.reload`; fake timer chỉ giả `setTimeout`/`clearTimeout`/`Date` (memory mục 3) |
| F1, F2 | frontend/src/components/layouts/MainLayout.tsx | hồi quy: chuyển S3/SQL, giữ workspace đã vào khi còn connection/tab, retry khi chunk lỗi, nút Settings/History như cũ; hook idle gắn đúng một lần. F2: workspace không active và trống bị bỏ mount, vào lại thì mount lại không tải lại chunk (`load` không bị gọi lần hai), workspace có connection/transfer/nội dung tab vẫn giữ mount; workspace đang active không bao giờ bị bỏ |

## 5. Branch
Tên branch chưa kiểm với remote (planner không có Bash). `git-flow` phải chạy `git ls-remote --heads origin 'SP-20/*'` trước khi tạo.

| Branch | Yêu cầu | Task | Ghi chú |
|---|---|---|---|
| SP-20/mem_baseline | R1 | B1a, B1b, B1c, B1d, B2 | Giai đoạn 1. Không sinh lại bindings. Kết quả đo ghi vào `sprints/sprint-20/measurements.md` (+ CSV ở `sprints/sprint-20/mem/`), chỉ commit ở `SP-20/sprint_docs`. PR của branch này là lượt đầu tiên chạy job `mem-bench` (workflow có trong chính PR). B1d và các sửa L1/L2 phát hiện khi chạy thật: nếu PR của branch này đã tạo/merge thì làm trên branch sửa của R1 (working tree hiện ở `SP-20/mem_bench_fixes`; tên chưa kiểm remote), orchestrator chọn. **Cập nhật 2026-11-24: phần sửa đang ở PR #54, chờ người dùng merge** |
| SP-20/log_no_secret | R4 | B7 | Thêm 2026-11-24. Tách từ `origin/SP-20/release` **sau khi** `SP-20/mem_bench_fixes` đã có PR (không phụ thuộc code của branch đó: `logger.go` không bị R1 sửa; `main.go` R4 chỉ đổi dòng `logger.Setup` (92-94), R1/B1d sửa dòng 113-114 và memprobe dòng 130, conflict nếu có là nhỏ). Không có task native/frontend, không sinh lại bindings. **Đã làm, PR #55 chờ người dùng merge** |
| SP-20/mem_bench_diag | R1 (theo dõi) | T1, T2 | Giai đoạn 3, branch đầu tiên (Q13=A). Tách từ `origin/SP-20/release` **sau khi PR #54 và #55 đã merge và lượt M1 đã xong** (T1, T2 sửa file do #54 tạo/sửa; tách sớm sẽ thiếu file; không build trên máy đang đo). Không sinh lại bindings. Sau PR này chạy lượt đo M1b |
| SP-20/idle_memory_trim | R3 | B3, B4, F1 | Giai đoạn 3, sau M1b, làm trước R2 (Q13=A). **Chỉ tạo khi có task qua cổng**: B3 (G-flag hoặc G-gc), F1 (G-gc), B4 (G-gc và G-vis). Sinh lại bindings chỉ khi có B4. Không task nào thì không tạo branch |
| SP-20/memory_tuning | R2 | F2, B6 | Giai đoạn 3, sau R3. **Chỉ tạo khi có task qua cổng**: F2 (G-dom), B6 (chỉ khi người dùng duyệt sau G-fetchall). F2 và F1 cùng sửa `MainLayout.tsx` ở đoạn khác nhau (F1 thêm một dòng gọi hook, F2 sửa logic `visited`): branch tách từ release không chờ merge nên có thể conflict nhỏ. Không task nào thì không tạo branch |
| SP-20/postgres_navicat_tree | R5 (= R4 `requirement.md`) | N3, N4, B8, B9, B10, F4–F9 | RG-N3-*, RG-N4-01, RG-B8-01, RG-B9-*, RG-B10-01, RG-F4..F9-* | Thêm 2026-11-29, chi tiết ở mục 9.9. Làm trước và độc lập với giai đoạn 3 của R1–R3 |
| SP-20/sql_file_native, SP-20/sql_file_io | R5f (= R5 `requirement.md`) | N5, N6, B11; B12–B14, F10–F15 | Thêm 2026-12-01, chi tiết ở mục 11.5 và `plan/sql_file_native.md`, `plan/sql_file_io.md`. Độc lập với R1–R3 |

## 6. Thứ tự thực hiện (luôn tuần tự, xong branch này mới sang branch sau)
**Giai đoạn 1: đo nền** (Q20 đã đổi 2026-11-23, Q23 không còn cần bù; không còn câu hỏi chờ; B2, B1d, B1b, B1a, B1c làm được ngay)
1. Tách `SP-20/mem_baseline` từ `origin/SP-20/release` (release tạo một lần từ `origin/staging`).
2. Backend: B2 → B1d → B1b → B1a (gồm L1, L2) → B1c → Go test hồi quy B2, B1d (go-tester, test tạm, xoá sau khi chạy; B1d chạy cả có và không `-tags devtools`) → verify (build bản release và bản đo `devtools`, `go build`/`go vet` có và không tag `devtools`, chạy thử theo bảng hồi quy ở trên; kiểm biome không áp dụng cho `docs/scripts`, nếu biome.json của repo có phủ `docs/` thì chạy `biome check docs/scripts/mem-ui.mjs`, chưa xác minh) → review → commit, push, PR vào `SP-20/release` (job `mem-bench` chạy trên PR này).
3. Người dùng (hoặc orchestrator nếu máy có Docker + MinIO): build hai bản, `mem-bench.ps1 -PrepareData` rồi `mem-bench.ps1 -Scenario all -Runs 3`; chạy chế độ bán tự động cho A5:SQL Mk-2 và Navicat (a, d, e-sql, f; Q17=A). Số đo (RAM và thời gian UI) ghi vào `sprints/sprint-20/measurements.md`, kèm kết quả job CI. **Đã có số RAM/thời gian trước R4 (2026-11-24); còn thiếu A5:SQL Mk-2, Navicat và kết quả job CI.**

**Giai đoạn 2: dừng để người dùng duyệt** (**xong 2026-11-25**)
4. Planner đã cập nhật plan theo số đo (2026-11-24) và theo câu trả lời Q14=B, Q27=A, Q28=B, Q29=A, Q30=A, Q31=B, Q32=A, Q33=A (2026-11-25): bỏ N1, N2, B5, F3, `FreeOSMemory` của B4, cổng G-reload; thêm kịch bản g (Fetch all), đo restore bằng điểm ảnh, cờ GPU trong sàng lọc.

**Giai đoạn 3: tối ưu.** Danh sách task cuối: **T1, T2** (công cụ đo, chắc chắn làm), lượt đo **M1, M1b** (không phải code), **B3, B4, F1** (R3, có cổng), **F2** (R2, có cổng), **B6** (R2, chờ số đo + người dùng duyệt). Đã bỏ: N1, N2, B5, F3. Mỗi branch: tách từ `origin/SP-20/release` → backend → (nếu có B4) `go tool wails3 generate bindings -f "-tags=wailsgen" -clean=true -ts` → go-tester → frontend → react-tester → verify → review → commit, push, PR. **Chưa bắt đầu task nào.**
5. **Điều kiện bắt đầu:** người dùng merge PR #54 và #55 vào `SP-20/release`.
6. Lượt đo **M1** (nền sau R4): build lại bản release và bản đo từ `origin/SP-20/release`, chạy `test-env/mem-bench-all.ps1 -Runs 3` (~4,7–5 giờ). Không build/test/verify trên cùng máy khi đang đo. Ghi `measurements.md` "Nền sau R4". Chỉ sau bước này mới làm task giai đoạn 3.
7. `SP-20/mem_bench_diag`: T1 → T2 → go-tester (`benchBrowserArgs` có/không tag `devtools`) → verify (chạy thử theo bảng hồi quy T1, T2) → review → PR.
8. Lượt đo **M1b** (xem "Thiết kế giai đoạn 3"): đối chứng không c kèm `-Diagnose` (Q32=A), kịch bản g (Q31=B), sàng lọc cờ gồm cờ GPU (Q28=B); tính lại `total_nogpu` cho M1. Ghi `measurements.md`. Planner (hoặc orchestrator theo quy tắc cổng) đánh giá G-flag, G-gc, G-dom, G-vis, G-uia, G-fetchall; orchestrator báo kết quả cổng và danh sách task sẽ làm cho người dùng trước khi code (B6 cần người dùng duyệt riêng).
9. `SP-20/idle_memory_trim` (R3, nếu có task qua cổng): B3 → B4 (nếu G-vis cần) → bindings (nếu B4) → go-tester → F1 (nếu G-gc) → react-tester → verify → đo trước/sau `-Scenario all -Runs 3` (cùng máy, cùng cách đo, so với M1/M1b) gồm `restore`, `scroll-after-idle`, `open-tab-after-idle` (Q10) → review → PR.
10. `SP-20/memory_tuning` (R2, nếu F2/B6 có): F2 (B6) → tester → verify → đo trước/sau ở kịch bản bị ảnh hưởng (e, i3, f; g nếu B6) cùng `elapsedMs` trang 10.000 dòng (`test-env/db-bench.ps1`) và `scroll-warm` → review → PR.
11. Cuối giai đoạn 3: bảng % đạt từng điểm so với Q14=B (total − gpu, GPU kèm mức); điểm không đạt ghi số đo, phần giảm được và nguyên nhân (theo T2), không coi là lỗi sprint.

**Việc thêm R4** (người dùng duyệt 2026-11-24; **đã làm, PR #55**)
12. Sau khi `SP-20/mem_bench_fixes` đã có PR: `git-flow` kiểm `git ls-remote --heads origin 'SP-20/*'` rồi tách `SP-20/log_no_secret` từ `origin/SP-20/release`.
13. Backend B7 → Go test hồi quy B7 (go-tester, test tạm, xoá sau khi chạy) → verify (`go build`/`go vet` không tag, `-tags production`, `production,devtools`, `production,portable`; chạy bản production kiểm `app.log` không có secret/dữ liệu) → review → commit, push, PR vào `SP-20/release`. Không có bước bindings, frontend, Rust.
14. Quan hệ với đo dài (theo Q25=A): R4 đổi code app nên số đo b, c, d, e (không chỉ a) trên bản có R4 khác bản chưa có. Số hiện có ghi "trước R4"; lượt M1 (bước 6) là nền sau R4. Build, `go test`, verify, chạy bản production trên **cùng máy** trong lúc `mem-bench.ps1` đang đo làm nhiễu CPU/RAM: chỉ chạy các bước đó khi máy không đo (hoặc đo trên máy khác).

## 7. Rủi ro
| # | Rủi ro | Mức độ | Cách giảm thiểu |
|---|---|---|---|
| 1 | Số đo dao động mạnh (WebView2 tự điều chỉnh bộ nhớ, Windows trim working set, app khác chạy nền), % giảm không phân biệt được với nhiễu. **Đã thấy**: dải renderer i3 157–174, total f 322–411 | high | Trung vị 3 phiên, 5 mẫu mỗi điểm, thời gian ổn định cố định, ghi min/max; cùng máy, cùng cách đo cho trước và sau; chỉ coi là có tác dụng khi giảm ≥ 5 MiB và vượt dải min–max nền (mục "Cách so") |
| 2 | Phần lớn RAM nằm ở WebView2 mà Wails v3.1.0 chỉ cho chỉnh qua browser args; % giảm đạt được có thể thấp. **Đã xác nhận bằng số đo**: WebView2 chiếm 86–95% ở mọi điểm, phía Go chỉ 12–39 MiB | high | Bảng mục tiêu Q14=B nêu khả năng đạt từng điểm; thử từng cờ kèm số đo (G-flag); ghi rõ phần không tác động được (mục "Phân tích" phần 4) |
| 3 | Cổng CDP, phiên Playwright và tag `devtools` làm tăng Private WS (browser, renderer), làm sai số b–f | high | Ngắt CDP trước khi lấy mẫu; đo `a-release`/`a-nocdp`/`a-cdp` để có sai số build và CDP theo loại process; so trước/sau luôn cùng cách đo; ghi rõ trong `summary.md`; không đo thêm bản không cổng (Q33=A) |
| 4 | **Đã xảy ra (2026-11-23)**: cổng CDP không mở ở bản `devtools` vì Wails xoá `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` trong process app. Còn lại: cổng truyền qua `AdditionalBrowserArgs` (B1d) có mở được khi chạy hay không chưa xác minh. **Cập nhật: lượt đo 2026-11-24 đã nối CDP được** | low | Q20 mới: B1d truyền cổng qua `Options.Windows.AdditionalBrowserArgs` (cách Wails ghi chú ở `application_options.go:306`); B1a kiểm `/json/version` ngay sau khi mở app, dừng với thông báo rõ (L2 đóng app không qua cổng chết); verifier chạy `-Scenario a -Runs 1` trước mọi lượt dài |
| 5 | Cờ WebView2 (B3) làm chậm vẽ, cuộn list hoặc hỏng tính năng (kéo thả, hộp thoại, OIDC); cờ GPU (Q28=B) chuyển việc vẽ sang CPU, có thể tăng RAM browser/renderer và CPU | medium | Cổng G-flag: đo `scroll-warm`, `restore`, `elapsedMs`; cờ GPU so cùng mức GPU và bắt buộc test tay giao diện 3 cỡ, kéo thả, SQL editor, upload/download; không dùng cờ đổi bảo mật |
| 6 | **Đã xảy ra (2026-11-23)**: env `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` bị Wails xoá nên không ghi đè cũng không nối được. Với B1d cổng đi cùng args của app nên không mất `--disable-features=msSmartScreenProtection` (Q23 không còn cần bù). Còn lại: process browser dùng chung user data với app đang chạy | low | Script vẫn so switch giữa lượt có/không CDP và ghi vào `summary.md` (lệch ngoài cổng thì ghi Notes); từ chối chạy khi có `S3Browser.exe` khác, đặt `APPDATA` riêng (đã xác minh user data theo `APPDATA`) và kiểm `--user-data-dir=`; sau B3 chạy lại kiểm này |
| 7 | Remote debugging port mở khi đo | low | Code mở cổng (B1d) chỉ biên dịch vào bản đo `devtools` (không phát hành), chỉ bật khi env `S3B_BENCH_CDP_PORT` do script đặt cho riêng process con; bản release là stub nên env vô hiệu. Chromium mặc định bind 127.0.0.1 (chưa xác minh với WebView2: verifier kiểm một lần bằng `Get-NetTCPConnection -LocalPort <cổng>` chỉ thấy `127.0.0.1`); CI chỉ chạy bản release không cổng; verifier kiểm `go version -m` của exe release không có tag `devtools`. T1 thêm env cờ sàng lọc cũng chỉ ở bản đo |
| 8 | UI Automation điền hộp thoại download dễ vỡ theo bản Windows, ngôn ngữ, AutomationId (chưa xác minh); hộp thoại modal treo làm hỏng cả phiên | medium | Tìm theo AutomationId, không theo tên; timeout 15 s; lỗi thì đóng hộp thoại, ghi FAIL, c chỉ đo upload, phiên chạy tiếp (Q15=A) |
| 9 | Upload giả bằng event thả file phải dựng đúng `FilesDroppedOutput` (groups, giới hạn 50 file/thư mục, 1.000 file/lần); sai cấu trúc thì FE bỏ qua hoặc báo lỗi | medium | B1b in kết quả upload (số file thành công) và fail rõ khi lệch; đọc model trong `models/` khi viết |
| 10 | UI đổi nhãn/cấu trúc làm `mem-ui.mjs` hỏng ở sprint sau | medium | Truy vấn theo role/label, nhãn `en`; mỗi bước có timeout và in lỗi rõ; verifier chạy thử a, d |
| 11 | Job CI: runner `windows-latest` có thể thiếu WebView2 Runtime hoặc không cho app GUI chạy trong phiên của runner (chưa xác minh); số đo dao động theo runner; chạy trên mọi PR (Q16=B) tốn ~35–45 phút runner Windows mỗi lượt, repo private thì tính phút hệ số 2 | medium | Bước kiểm WebView2 fail rõ; số CI chỉ tham khảo (Q2=B), job không đặt ngưỡng; `concurrency` huỷ lượt cũ; lọc PR docs theo Q22; `timeout-minutes: 75` |
| 12 | Thời gian đo dài: ~4,7 giờ cho `-Scenario all -Runs 3`; giai đoạn 3 thêm M1 (~5 giờ), M1b (đối chứng ~1,5 giờ + kịch bản g ~0,5 giờ + sàng lọc 5–6 cờ × 35–45 phút ≈ 3–4,5 giờ + xác nhận cờ ~5 giờ) và đo sau mỗi branch (~5 giờ) | medium | Tự động hoàn toàn; `-Scenario` nhận danh sách để chạy riêng; sàng lọc cờ bằng env (không build lại) và chỉ tập kịch bản nhỏ `-Runs 1`; kết quả từng phiên ghi ngay ra CSV |
| 13 | Gỡ DLL/runtime tokio để i3 ≈ i1 có thể crash | high | Không đưa vào plan (Q9=A) |
| 14 | `gc()` (F1) chạy lúc người dùng quay lại làm giật; thu nhỏ/mở lại liên tục làm chạy nhiều lần | medium | Chỉ chạy khi idle 5 phút hoặc đang thu nhỏ, mỗi đợt tối đa 1 lần; đo `restore`, `scroll-after-idle`, `open-tab-after-idle` theo Q10 |
| 15 | **Đã xảy ra (R1)**: `visibilityState` vẫn `visible` sau khi thu nhỏ (3/3 lượt) dù Wails gọi `chromium.Hide()`; nguyên nhân chưa rõ (có thể do Playwright đang nối CDP) | medium | T1 kiểm lại khi thu nhỏ không qua CDP (cổng G-vis); F1 dùng event Go `window:minimised` (B4) nếu vẫn `visible`; `restore` đo bằng điểm ảnh (Q27=A) nên không phụ thuộc visibility |
| 16 | Phần "DLL Rust" chỉ là hiệu số (Q4=A), lẫn bộ nhớ native của Wails/COM | low | So trước/sau `dllLoaded` trong cùng phiên. Kết quả 2,8 MiB đủ nhỏ để bỏ N1/N2 dù có lẫn |
| 17 | Script không có unit test (PowerShell/Node ngoài `frontend/src`), lỗi tính trung vị, dựng cây process hay đo thời gian khó phát hiện | low | Verifier đối chiếu tổng cây với Task Manager (tab Details, cột Memory (private working set)) ở kịch bản a một lần; đối chiếu `restore` (điểm ảnh) với quay màn hình một lần |
| 18 | Số task: giai đoạn 3 còn 7 task (T1, T2, B3, B4, F1, F2, B6), trong đó 5 có điều kiện; tổng sprint ~13 task tính cả giai đoạn 1 và R4 đã làm | low | Cổng số đo cắt task không có lợi; không còn đề xuất tách sprint |
| 19 | B6 (Fetch all) đổi hành vi vừa thêm ở 21d683a | low | Q31=B: chỉ đo (kịch bản g), không đổi hành vi; B6 chỉ làm khi người dùng duyệt sau G-fetchall |
| 20 | Đo thời gian UI (Q21=B): thao tác `scroll-after-idle`/`open-tab-after-idle` cần nối CDP trước, chính việc nối có thể "đánh thức" renderer làm số sau idle tốt hơn thực tế | low | Đo trong trang bắt đầu sau khi đã nối (cùng cách cho trước/sau tối ưu); ghi rõ hạn chế trong `summary.md`; so với `-warm` cùng phiên |
| 21 | A5:SQL Mk-2/Navicat có thể không mở được SQLite ở bản người dùng có (chưa xác minh). Số app so sánh chưa đo | low | Ghi N/A cho d, e-sql kèm lý do; a, f vẫn đo; ghi "chưa có" trong `measurements.md` |
| 22 | B1d: gộp args ở `main.go` sai chỗ (trước khối portable) thì nhánh portable mất cổng; quên file stub thì bản không tag `devtools` không compile; gộp này là một dòng trong `main()` nên không unit test được | low | Đặt dòng gộp ngay sau khối `if portable.Enabled`; verifier `go build`/`go vet` có và không tag `devtools` (và tag portable); code-reviewer kiểm dòng gộp; go-tester test `benchBrowserArgs` và stub |
| 23 | L1: process `msedgewebview2.exe` thoát chậm hơn process app, giữ file trong `appdata-*` làm xoá lỗi im lặng, thư mục tạm tích dần | low | L1 chờ cả cây thoát, thử xoá lại, còn sót thì ghi Notes trong `summary.md` |
| 24 | R4 (đang xảy ra ở bản phát hành): secret (secret key MinIO, mật khẩu DB profile, token, mật khẩu export), câu SQL và dữ liệu bảng nằm trong stdout và `app.log` của bản production, trái quy ước "không log secret hay dữ liệu truy vấn" (mục 8 `CLAUDE.md`) | high | B7 theo Q24=C (PR #55); Q26=A xử lý log cũ; verifier grep `app.log` của bản production sau khi tạo profile/chạy SQL. Còn lại tới khi người dùng merge #55 |
| 25 | R4 phương án B/C che theo tên key `args`/`result` của Wails v3.1.0; nâng Wails mà đổi key hoặc thêm dòng log mới kèm dữ liệu thì lọt lại | medium | Phương án C có thêm lớp INFO ở production; comment trỏ tới file/dòng Wails; khi nâng Wails grep lại `"args"`, `"result"` trong `pkg/application` và chạy lại kiểm `app.log` |
| 26 | Số đo hiện có là **trước R4** (lẫn chi phí log DEBUG ở b, c, d, e); build/test/verify trên cùng máy lúc đo dài làm nhiễu số | medium | Q25=A: M1 đo lại sau khi #54, #55 merge làm nền; không chạy build/test/verify khi `mem-bench.ps1` đang đo; `measurements.md` ghi rõ số nào trước/sau R4 |
| 27 | Hạ mức log không bỏ được `json.Marshal` args/result của Wails ở mọi binding call (gồm trang SQL ~2 MB), vẫn tốn CPU/RAM | low | Ngoài phạm vi; giai đoạn 2 không đề xuất fork Wails vì Go chỉ có đỉnh tạm, heap idle 3 MiB |
| 28 | R4 hạ mức log production làm mất dòng Debug của app (dialog cancelled, đọc item lỗi, call bị huỷ) khi chẩn đoán lỗi người dùng báo; Q26 = A xoá log cũ | low | Error/Warn/Info giữ nguyên; bản dev vẫn DEBUG; chỉ xoá log một lần |
| 29 | Thêm B7 làm sprint có 15 task nếu giữ hết phác thảo (thêm vào Rủi ro 18) | low | Giai đoạn 2 đã cắt N1, N2, B5, F3 (Q29=A, Q30=A); B6 chỉ đo trước (Q31=B); B7 đã làm |
| 30 | Đỉnh download (686 MiB) và có thể các điểm sau c bị đội do UI Automation của script làm Chromium bật accessibility (giả thuyết, chưa xác minh); nếu đúng thì nền d–f cao hơn app thật và mục tiêu đặt sai | high | Q32=A: T1 tách mẫu theo mốc hộp thoại + phiên đối chứng không c ở M1b; cổng G-uia quyết nền nào dùng |
| 31 | GPU WebView2 hai mức khi rảnh làm total lệch tới ~90 MiB giữa các lượt; so total trực tiếp có thể kết luận sai | high | Chỉ số chính total − gpu (trung vị theo lượt, T1); GPU báo kèm mức; thay đổi nhắm GPU chỉ so cùng mức, thêm lượt tới 5 khi lệch mức |
| 32 | **Mục tiêu −40% ở i3 (≈ Q9) khó đạt khi không reload** (Q14=B cùng Q29=A, người dùng đã xác nhận mâu thuẫn và giữ mục tiêu): cần giảm ~42% total, ~55% total−gpu, chủ yếu renderer giữ bộ nhớ sau khi đóng tab; f −40%, e-closed −30%, i4 −30%, i1 −20% cũng có khả năng đạt thấp | high | Dùng hết đòn bẩy còn lại (cờ B3 gồm cờ GPU, GC qua G-gc); **cách báo**: cuối giai đoạn 3 bảng từng điểm gồm nền M1, sau tối ưu, % đạt so với mục tiêu Q14=B, trạng thái "đạt / không đạt"; điểm không đạt ghi phần giảm được, phần còn lại theo loại process và nguyên nhân dựa số chẩn đoán T2 (`f+gc`, `f+pressure`, `f+reload` chỉ để giải thích); không coi là lỗi sprint, không tự thêm biện pháp ngoài plan (ví dụ reload) |
| 33 | Cờ trùng: Chromium lấy giá trị **cuối** khi một switch xuất hiện nhiều lần; thêm `--disable-features=` hay `--js-flags=` thứ hai qua `AdditionalBrowserArgs` sẽ làm mất `msSmartScreenProtection` hoặc cờ JS trước đó (hành vi của Chromium, chưa xác minh riêng với WebView2) | medium | Feature đi qua `DisabledFeatures` để Wails gộp; `--js-flags` gộp thành một; T1/B3 kiểm switch thực tế trong CommandLine process browser/renderer |
| 34 | `--js-flags=--expose-gc` đưa hàm `gc()` ra toàn cục của page; app chỉ chạy nội dung của chính nó nhưng thêm bề mặt gọi GC | low | Chỉ bật khi G-gc mở; FE gọi `gc` ở đúng một chỗ (F1); code-reviewer kiểm không có chỗ khác dùng |
| 35 | (Không còn) Tải lại trang (F3) làm mất state chỉ có trong RAM | low | F3 đã bỏ (Q29=A) |
| 36 | Kịch bản g (Fetch all 100.000 dòng, có thể vài chục MB JSON qua Wails và JS parse) có thể làm UI treo lâu hoặc đỉnh RAM rất cao, làm phiên đo hỏng | medium | Chạy phiên riêng (`-Scenario g`), có timeout và ghi FAIL kèm lý do; không chen vào phiên chính nên không đổi nền điểm khác |
| 37 | M1 đo bằng script của PR #54, số sau tối ưu đo bằng script có T1; T1 đổi cách lấy điểm cũ thì so trước/sau lệch | medium | T1 không đổi cách lấy điểm đã có (chỉ thêm điểm/cột/bước sau mẫu); verifier so `-Scenario a -Runs 1` trước/sau T1; `total_nogpu` của M1 tính lại từ `samples.csv` |
| 38 | Đo restore bằng điểm ảnh (Q27=A): cửa sổ khác che app, khử răng cưa/con trỏ chuột làm vùng không khớp mẫu, hoặc màn hình khoá trong lúc đo dài | medium | Đưa cửa sổ lên trên cùng trước khi chụp mẫu và trước khi restore; vùng nhỏ giữa list, cho phép sai lệch nhỏ; hết 5 s thì ghi FAIL kèm lý do; ghi sai số ~10–16 ms; người đo tắt khoá màn hình |

## 8. Tiêu chí hoàn thành
- [ ] Unit test frontend đạt Branches (C1) và Lines ≥ 95% cho từng file đã đổi; toàn bộ `vitest run` qua, console sạch; test hồi quy Go (tạm) và `cargo test` (với `S3B_REQUIRE_DB=1` khi Docker chạy) đều qua.
- [ ] R1: Chạy `test-env/mem-bench.ps1 -Scenario a -Runs 1` → `summary.md` có Private WS theo loại process (go, browser, renderer, gpu, utility, other), tổng cây, `go_runtime`/`go_heap`/`native_other` từ probe, JS heap, dòng "Sai số build" (`a-nocdp` − `a-release`) và "Sai số CDP" (`a-cdp` − `a-nocdp`), danh sách switch browser của từng chế độ.
- [ ] R1 (B1d): Bản đo `devtools` mở với `S3B_BENCH_CDP_PORT=<cổng hợp lệ>` → `http://127.0.0.1:<cổng>/json/version` trả lời, switch browser của lượt CDP giống lượt không CDP ngoài `--remote-debugging-port` (vẫn có `--disable-features=msSmartScreenProtection`); giá trị không hợp lệ → app chạy bình thường, không có cổng, log có Warn; bản release với cùng env → không có cổng.
- [ ] R1: Chạy `mem-bench.ps1 -Scenario d -Runs 1` không cần thao tác tay → có số d, i2-sql, thời gian Connect SQL lần đầu và lần hai, `open-tab-warm`, `open-tab-after-idle`, `dllLoaded` chuyển true.
- [ ] R1: Chạy `-Scenario b` và `-Scenario c` (có MinIO) → có `scroll-warm`, `scroll-after-idle`, đỉnh upload, và download PASS qua UI Automation hoặc FAIL có lý do mà phiên vẫn chạy tiếp, không còn hộp thoại treo.
- [ ] R1: Kịch bản e có đủ `e-s3-open`, `e-s3-closed`, `e-sql-open`, `e-sql-closed`, `i3`; kịch bản i4 có `restore` (ms) hoặc N/A kèm `visibilityState`.
- [ ] R1: Sau khi chạy script không còn process `S3Browser.exe`/`msedgewebview2.exe` của phiên đo; thư mục `appdata-*` trong `OutDir` đã xoá hoặc có dòng Notes nêu lý do (L1); Start-App lỗi cổng CDP không gọi `mem-ui close-app` (L2); thư mục `%APPDATA%\S3Browser` và `%APPDATA%\S3Browser.exe` thật không đổi; CSV/log không chứa access key/secret.
- [ ] R1: Mở PR vào `SP-*/release` hoặc `staging` (có đổi code) → job CI `mem-bench` tự chạy kịch bản a trên bản release, push mới huỷ lượt cũ, có artifact `summary.md` (ghi "tham khảo"); PR chỉ đổi tài liệu bị bỏ qua nếu Q22=A.
- [ ] R1: `sprints/sprint-20/measurements.md` có trung vị 3 phiên của a–f và i1–i4 cho S3Browser, bảng thời gian UI (restore, cuộn, mở tab: warm và after-idle; Connect đầu/lần hai), số A5:SQL Mk-2 và Navicat cho a, d, e-sql, f (b, c N/A), `visibilityState` khi thu nhỏ, và lệnh chạy lại (gồm lệnh build bản đo `devtools`). **Đã có số trước R4; còn thiếu A5:SQL Mk-2, Navicat, kết quả job CI và nền sau R4 (M1).**
- [ ] R1: Không có `S3B_MEMPROBE` thì app không tạo file probe và hành vi không đổi.
- [x] Giai đoạn 2: người dùng đã trả lời Q14, Q27–Q33 (2026-11-25), plan cập nhật danh sách task giai đoạn 3 (mục 6).
- [ ] M1: sau khi #54, #55 merge, `test-env/mem-bench-all.ps1 -Runs 3` chạy xong và `measurements.md` có mục "Nền sau R4" (3 lượt) trước khi tách `SP-20/mem_bench_diag`.
- [ ] T1: Chạy `-Scenario b,d,e,i4,f -Runs 1` → phiên không có c chạy được; `summary.md` có `total_nogpu`, mức GPU từng lượt, số process theo loại, `dom_nodes`, `c-peak-download-dialog`/`-transfer` (khi có c), "visibility khi thu nhỏ (không CDP)", và `restore` là số ms đo bằng điểm ảnh (không còn N/A); `-Scenario g -Runs 1` có `g-pre`, `g-peak`, `g-loaded`, `g-closed` và `fetch-all` (ms) với 100.000 dòng đã nạp; bản đo với `-BrowserArgs '--js-flags=--optimize-for-size'` và `-BrowserArgs '--disable-gpu-compositing'` thấy cờ trong CommandLine và `msSmartScreenProtection` vẫn còn; số `-Scenario a -Runs 1` các cột cũ không đổi cách tính.
- [ ] T2: `-Diagnose` → có mẫu `f+gc`, `f+pressure`, `f+reload` và hiệu số so với `f` (`f+reload` chỉ để chẩn đoán).
- [ ] M1b: `measurements.md` có đối chứng (Q32=A), chẩn đoán, Fetch all (Q31=B), sàng lọc cờ gồm cờ GPU (Q28=B), kết quả từng cổng G-flag, G-gc, G-dom, G-vis, G-uia, G-fetchall và danh sách task được kích hoạt; người dùng đã được báo trước khi code.
- [ ] R3/R2 — mục tiêu Q14=B (so với nền M1, chỉ số total − gpu, GPU báo kèm mức): a/i1 −20%; b, d, i2-s3, i2-sql −15%; c-after −10%; e-s3-open, e-sql-open −10%; e-s3-closed, e-sql-closed −30%; i3 −40% (và Q9: i3 ≤ i1 + 10%, không tính DLL + tokio); i4@6m −30%; f −40%; c-peak-upload không tăng. `measurements.md` có bảng từng điểm "nền / sau / % / đạt hoặc không đạt"; điểm không đạt có số đo và nguyên nhân (theo T2) — **không đạt không làm sprint fail** (người dùng chốt 2026-11-25).
- [ ] R3: `restore` ≤ 300 ms (đo bằng điểm ảnh); `scroll-after-idle` và `open-tab-after-idle` chậm hơn số nền không quá 100 ms.
- [ ] R3 (nếu F1): để app không thao tác 5 phút thì `gc()` chạy đúng 1 lần (renderer ở mẫu i2/i3 thấp hơn nền ≥ 10 MiB); thu nhỏ thì chạy ngay; chưa vào SQL thì DLL vẫn chưa nạp; app không bao giờ tự tải lại trang.
- [ ] R3 (nếu B3): bản release có đúng cờ đã duyệt trong CommandLine process browser, vẫn có `msSmartScreenProtection`; kéo thả file, upload/download, SQL editor, Settings 3 cỡ giao diện hoạt động như cũ (cờ GPU: không lỗi vẽ khi test tay).
- [ ] R2: Mỗi thay đổi có số đo trước/sau ở kịch bản bị ảnh hưởng; `elapsedMs` trang 10.000 dòng SQLite (bản release) < 40 ms; `scroll-warm` của list 10.000 object không chậm hơn số đo nền (trung vị sau ≤ giá trị lớn nhất 3 lượt nền, Q14).
- [ ] R2 (B6): hành vi Fetch all không đổi trừ khi người dùng duyệt sau G-fetchall; nếu duyệt thì Fetch all dưới trần trả đủ như cũ, vượt trần dừng kèm cảnh báo.
- [ ] R4: Bản production (`go tool wails3 task windows:build`, chạy với `APPDATA` tạm): tạo profile MinIO có secret key, tạo DB profile có mật khẩu, export profile có mật khẩu, chạy `SELECT` trên SQLite → `app.log` và stdout không chứa secret key, mật khẩu, câu SQL hay giá trị ô dữ liệu đã dùng; không có dòng "Binding call complete" (Q24 = A/C/D) hoặc có nhưng `args`/`result` là `"[redacted]"` (Q24 = B).
- [ ] R4: Bản dev (`go tool wails3 task dev`) vẫn có log Debug của app (Q24 = A/C/D) và mọi dòng "Binding call complete"/"Runtime call" có `args`/`result` là `"[redacted]"` (Q24 = B/C); log Info/Warn/Error của app và lỗi của Wails ở production vẫn được ghi như cũ (trừ Q24 = D: lỗi Wails không còn).
- [ ] R4 (Q26 = A): Lần đầu chạy bản mới trên máy có `app.log` và backup cũ → các file đó bị xoá và có file đánh dấu; lần chạy sau không xoá log mới.

## 9. R5: PostgreSQL thật và cây mọi database kiểu Navicat (= R4 trong `requirement.md`)

> Thêm ngày 2026-11-29. Trong plan này mã **R4** đã dùng cho việc sửa log (B7, PR #55), nên yêu cầu R4 của `requirement.md` được ghi là **R5**. Mục này làm trước và độc lập với giai đoạn 3 của R1–R3. Trạng thái: **SẴN SÀNG** (không còn câu hỏi mở). Mã mới: câu hỏi Q34+ (chưa dùng), task N3, N4, B8–B10, F4–F9, rủi ro 39+.

### 9.0 Tóm tắt yêu cầu
- R5: Profile PostgreSQL chạy thật: lưu `config` gồm host, port, database, user, TLS 6 chế độ và `caFile`; secret mã hoá như hiện nay. `ConnectDb`, cây object, cấu trúc bảng và dữ liệu đều thật, bỏ hết mock PostgreSQL.
- Ô database của profile **không bắt buộc**. Đây là DB dùng để đăng nhập, để trống thì dùng `postgres`, và được mở sẵn khi Connect.
- Connect xong, cây liệt kê mọi database trên server. Danh sách do Rust đọc qua method mới `listDatabases`, Go chỉ chuyển nguyên kết quả. Database template và database có `datallowconn = false` bị ẩn.
- Database chưa mở có icon xám và không tải schema. Double click hoặc menu chuột phải **Mở database** sẽ mở một connection riêng tới DB đó, icon chuyển màu và cây tải schema/nhóm như hiện nay. Database đang mở có menu **Đóng database**: đóng connection và cursor của DB đó, thu cây lại, icon về xám.
- Mỗi database đang mở dùng connection riêng. Không giới hạn số database mở cùng lúc.
- Toolbar tab SQL có ô chọn database như Navicat. Mặc định là database của node đang chọn, và workspace lưu database của từng tab. Tab SQL và tab TableStructure chạy trên đúng database của tab.
- Lỗi mở một database chỉ báo lỗi cho DB đó, không ngắt cả profile.
- Chuỗi mới có đủ 7 ngôn ngữ, UI đúng ở cả 3 cỡ giao diện. Đo `elapsedMs` trang 10.000 dòng PostgreSQL.

### 9.1 Hiện trạng và phân tích tác động
#### 9.1.1 Hiện trạng đã kiểm trong code (2026-11-29)
**Rust**
- `rust/src/drivers/mod.rs:59-67`: `enum Cmd` gồm `Execute`, `Fetch`, `TableRows`, `SchemaTree`, `TableInfo`, `Close`.
  - `needs_schema()` (`:83-88`) và chặn ở `request()` (`:157-163`): mọi lệnh schema trên driver khác `sqlite` trả `invalidRequest` "method not supported by driver" ngay, không gửi tới actor.
  - `reject_cancelled` (`:91-102`) match đủ mọi biến thể.
- `rust/src/dispatch.rs:57-102` (`route`): có các method `open`, `close`, `execute`, `fetch`, `schemaTree`, `tableInfo`, `tableRows`; tên lạ trả `invalidRequest` "unknown method".
- `rust/src/drivers/postgres/actor.rs`:
  - `:369-380`: `TableRows`/`SchemaTree`/`TableInfo` trả `unsupported()` (`:294-296`).
  - `execute(session, sql, limits, cancel, cursor_id)` (`:428`) trả `(DbResult<Vec<StatementResult>>, Option<Held>)`; nhánh `Execute` (`:342-363`) gỡ `running` trước khi trả lời rồi `hold`.
  - `or_cancel` (`:123-133`) đang private.
  - `Session.client` là private (`:57-65`).
- `rust/src/drivers/postgres/mod.rs:52-93` (`open`): bắt buộc `host` và `username`. Khi `database` vắng hoặc rỗng thì PostgreSQL dùng tên đăng nhập làm tên DB (`:71-74`), nên Go phải gửi `"postgres"` khi ô database trống.
- `rust/src/drivers/sqlite/actor.rs:375-410` (`table_rows`): kiểm table tồn tại, chạy `SELECT * FROM "s"."t"` qua `execute`, lấy câu đầu. Đây là mẫu cho PG. `sqlite/schema.rs:45` `quote_ident` nằm trong module private (`sqlite/mod.rs:16` `mod schema;`).
- `rust/src/protocol/mod.rs`:
  - `OpenParams` (`:136-163`) đã có `host`, `port: Option<u16>`, `database`, `username`, `password`, `tls: TlsParams{mode, caFile}` (`:119-129`).
  - Kiểu cây/bảng ở `:296-373`: `SchemaNode`, `ColumnInfo{cid,name,type,notNull,defaultValue,pk}`, `IndexInfo{name,unique,origin,partial,columns}`, `ConstraintInfo{kind:&'static str,name,columns,expression}`, `ForeignKeyInfo{id,columns,refTable,refColumns,onUpdate,onDelete}`, `TableInfoResult{…, ddl}`.
- `rust/src/drivers/tls.rs:80-91`: `caFile` chỉ dùng ở `verify-ca`/`verify-full`, các mode khác bỏ qua.
- 4 actor khác (`mysql/actor.rs:305-316`, `sqlserver/actor.rs:427-438`, `mongodb/actor.rs:275-286`, `redis/actor.rs:237-248`) có nhánh `unsupported()` riêng cho từng lệnh schema. Thêm biến thể `Cmd` thì phải thêm nhánh ở cả 6 actor.
- `rust/tests/dispatch_open.rs`:
  - `NETWORK_DRIVERS` (`:20-27`) có `postgres`.
  - Test `schema_methods_are_rejected_on_non_sqlite_drivers_without_reaching_the_actor` (`:600-620`) assert PG bị từ chối.
  - Danh sách method thiếu `connId` (`:197-204`).
  - Actor giả `Stub` (`:514-566`) có nhánh `other => other.reject_cancelled()` (`:565`), nên biến thể mới không làm hỏng biên dịch test.
- Test DB thật `tests/mongo.rs:868`, `mssql.rs:1012`, `mysql.rs:1087`, `redis.rs:714` assert "method not supported by driver" cho lệnh schema; các test này phải giữ nguyên.
- PG trong test-env là `postgres:17.12` (`test-env/docker-compose.yml:237-238`). `test-env/db-bench.ps1` đo được `-Dbs postgres` (dòng 13, 29).

**Go**
- `internal/modules/db/submodule_conn_mng.go`:
  - `mainConn{connId, path, readOnly}` (`:23-27`), `tabConn{profileId, connId}` (`:30-33`).
  - `openParams{Driver, Path, ReadOnly}` (`:73-77`); `open(ctx, path, readOnly)` gửi `{"driver":"sqlite","path":…,"readOnly":…}` (`:97-100`).
  - `connect` trả `DBE001` "unsupported provider" khi provider khác sqlite (`:134-137`).
  - `removeProfile` (`:173-189`), `closeAll` (`:211-225`).
  - `tabConnOf(ctx, profileId, tabId)` (`:260-308`) mở connection tab bằng `main.path`/`main.readOnly`.
  - `schemaTree` (`:311-329`) và `tableInfo` (`:332-354`) dùng connection chính.
  - Submodule không có `KeyManager` (constructor `:54-70`, `module.go:94`).
- `submodule_profile_mng.go:81-90` (`validateConfig`): postgres bắt buộc host, **database**, username và port 1–65535, giữ `SslMode` nguyên văn. `prepare` (`:111-129`) giữ secret cũ khi ô mật khẩu trống và provider không đổi.
- `submodule_native_mng.go`: `errorCodeMessage` (`:224-242`) map `openFailed` → `DBE002` "Cannot open database file {path}." `failCall` (`:246-270`) xét theo thứ tự load → huỷ → hết giờ → native → `DBE008`.
- `submodule_query_mng.go:175`, `:220`: `execute` và `openTableRows` gọi `tabConnOf(ctx, ProfileId, TabId)`. `tabFail` (`:148-163`) trả `DBE014` khi profile chưa kết nối.
- `module.go:17-62`: mã message tới `DBE015`. Mã mới bắt đầu từ `DBE016`.
- Model:
  - `models/db/db_profile_input.go:6-14` `DbProfileConfig` (không có `CaFile`); `:28-30` `DbProfileRefInput{ProfileId}`.
  - `models/db/query_input.go`: `TableInfoInput`, `ExecuteSqlInput`, `OpenTableRowsInput` (không có database).
  - `models/setting/tab_output.go:16-21` `SqlTabItem{ID, ProfileID, Query, Table}`.
  - Alias ở `models/alias.go:161-207`.
- Chọn file CA: `bucket_handler.go:61-63` `ChooseAuthFile(kind)` với `kind = "ca"` (`modules/bucket/submodule_auth_files.go:32`).

**Frontend**
- `pages/sql/stores/dbProfileStore.ts:160`, `:169`: `ConnectDb`/`DisconnectDb` chỉ gọi khi `provider === 'sqlite'`. PG chỉ đổi cờ.
- `stores/dbTreeStore.ts`: `loadTree` (`:46-69`), `database = provider==='sqlite' ? null : config.database` (`:54`).
- `utils/dbObjectSource.ts`:
  - `NodeMeta{kind, schema, name, group?}` (`:21`).
  - `buildTreeNodes(profileId, database|null, schemas)` (`:68-79`): PG có đúng một node database.
  - Nhánh mock PG ở `:93`, `:106`, `:199-202`, `:222`.
  - `fetchTableRows` nhận `provider`, `ref`, `loaded` chỉ để dùng mock.
- Mock PG: `mock/dbObjectMock.ts` và `mock/dbSchemaMock.ts` (chỉ `dbObjectSource.ts` và `SqlTabDetail.tsx:14` import). `utils/sqlToast.ts:22-49` `runSql` là lượt chạy giả của PG. `notifyNoBackend`/`truncateSql` vẫn được `DbProfiles.tsx:306`, `SqlHeaderButtonGroup.tsx` và `SqlMessageList.tsx` dùng.
- `hooks/useSqlRunner.ts:60-63`: PG đi `runSql`; profile không có cũng đi `runSql` để hiện cảnh báo `toast.noProfile`.
- `components/SqlTabDetail.tsx:46-51`: PG lấy schema gợi ý từ `getMockSchema`.
- `components/SqlTabActionBar.tsx:36-43`: Combobox profile rộng `12.5rem`.
- `stores/sqlTabStore.ts`:
  - `SqlTab{profileId, table?}` (`:13-16`).
  - `openTableTab(profileId, schema, name)` dedupe theo profile+schema+name (`:137-157`).
  - `closeProfileTables` (`:159-190`); `setTabProfile` gọi `CloseDbTab` khi đổi profile (`:192-204`).
  - `serializeTabs` ghi `{id, profileId, query}` (`:218-230`); `restoreTabs` (`:232-248`).
  - `useSqlTabPersistence.ts:33-36` lưu lại khi `tabList` đổi.
- `navbar/DbTreeRow.tsx`:
  - `KIND_ICON.database` màu violet (`:28-36`).
  - Double click mở bảng hoặc đóng/mở node (`:66-69`).
  - `onOpenTable(profileKey, schema, name)` (`:45`).
- `navbar/DbProfiles.tsx`:
  - Một menu chuột phải dùng chung, xác định hàng qua `closest('[data-profile-key]')` (`:139-143`). Node cây không có `data-profile-key` nên không có menu (`:246`).
  - Các mục menu ở `:281-313`. Xác nhận `C000013` khi còn thay đổi chưa commit (`:87-91`).
- `navbar/DbProfileItem.tsx:32-33`: vị trí PG là `${host}:${port}/${database}`, database trống thì hiện chữ `undefined`.
- `modals/dbProfile/dbProfileSchema.ts`: database bắt buộc với PG (`:59`); `toDbProfileInput` (`:103-118`) gửi `sslMode` và `secret`.
- `modals/dbProfile/DbProfileModal.tsx`: ô database `withAsterisk` (`:177-184`); `sslMode` (`:204-210`); gợi ý "disconnectToEdit" chỉ hiện với SQLite (`:123`); nút chọn file dùng `ActionIcon` trong `rightSection` (`:220-229`).
- `components/tableStructure/TableStructureDetail.tsx`: `ddl` null thì hiện `t('noSource')` (`:131`); gọi `loadTableInfo(provider, …)` ở `:60`.
- `hooks/useTableRows.ts`: chữ ký `(tabId, provider, profileId, schema, table)` (`:16`); stream Fetch all chỉ khi `sqlite` (`:71`); `loadedRef` (`:32`) chỉ phục vụ mock.
- Ghi chú: `useSqlRunner.ts:167`, `:178` và `useTableRows.ts:87`, `:122` có `console.info` trong code production, lệch `CLAUDE.md` mục 9 "Console sạch". Lỗi này có sẵn, không thuộc R5 (xem Rủi ro 49).
- Locale `en`:
  - `messages/ipcMessage.json:96-111` (nhóm `db`, tới `DBE015`).
  - `components/modals/confirmModal.json:18-19` (tới `C000014`).
  - `pages/sql/sqlNavbar.json` (`contextMenu.*`), `pages/sql/sqlTab.json` (`search.*`), `pages/sql/modals/dbProfileModal.json` (`form.*`).

#### 9.1.2 Bảng tác động (symbol đang có bị sửa)
| Symbol | Vị trí | Loại thay đổi | Nơi gọi (trực tiếp → gián tiếp) | Test sẵn có | Rủi ro |
|---|---|---|---|---|---|
| `Cmd`, `Cmd::request`, `Cmd::reject_cancelled`, `needs_schema` → `supported_by` | rust/src/drivers/mod.rs:59-102 | thêm biến thể; chặn theo driver | `drivers::request` ← `dispatch::route` ← `ffi::s3b_call` | tests/dispatch_open.rs, tests/unit/dispatch.rs | medium |
| `drivers::request` (chặn driver) | rust/src/drivers/mod.rs:157-163 | hành vi: PG nhận lệnh schema, chỉ PG nhận `listDatabases` | `dispatch::route` | tests/dispatch_open.rs:600-640, mongo.rs:868, mssql.rs:1012, mysql.rs:1087, redis.rs:714 | medium |
| `dispatch::route` | rust/src/dispatch.rs:57-102 | thêm nhánh `listDatabases` | `dispatch` ← `call` ← `s3b_call` | tests/dispatch_open.rs, tests/ffi_protocol.rs | low |
| `postgres::actor::run` | rust/src/drivers/postgres/actor.rs:300-385 | hành vi: 3 nhánh schema chạy thật, thêm nhánh `ListDatabases` | actor do `postgres::open` spawn | tests/postgres.rs, postgres_binary_vs_text.rs, postgres_tls.rs | high (đường execute/fetch/cancel phải giữ) |
| `or_cancel` | postgres/actor.rs:123 | chỉ nội bộ: thành `pub(super)` | `execute`, schema mới | như trên | low |
| actor `sqlite`, `mysql`, `sqlserver`, `mongodb`, `redis` | `*/actor.rs` (nhánh match) | chỉ nội bộ: thêm nhánh `ListDatabases` | — | sqlite_*.rs, mysql.rs, mssql.rs, mongo.rs, redis.rs | low |
| `openParams`, `submoduleConnMng.open` | submodule_conn_mng.go:73-100 | chữ ký: `open(ctx, p openParams)`; thêm field | `connect`, `tabConnOf` ← `Module.ConnectDb`/`ExecuteSql`/`OpenTableRows` ← handler | (Go không có test commit) | high (JSON SQLite phải giữ nguyên) |
| `mainConn`, `tabConn` | :23-33 | thêm field | mọi hàm của conn_mng | — | medium |
| `connect` | :115-162 | hành vi: hỗ trợ postgres, lỗi mở PG ra `DBE016` | `Module.ConnectDb` ← `DbHandler.ConnectDb` | — | high |
| `removeProfile`, `disconnect`, `closeAll` | :165-225 | hành vi: đóng thêm connection của các DB đang mở | `Module.DisconnectDb`, `profileMng.delete`, `Module.Close` | — | medium |
| `tabConnOf` | :260-308 | chữ ký: thêm `database` | `queryMng.execute`, `queryMng.openTableRows` ← handler | — | high |
| `schemaTree`, `tableInfo` | :311-354 | chữ ký/hành vi: theo database | `Module.GetSchemaTree`, `Module.GetTableInfo` ← handler | — | medium |
| `newSubmoduleConnMng` | :54-70 | chữ ký: thêm `km` | `NewModule` (module.go:94) | — | low |
| `failCall` | submodule_native_mng.go:246-270 | hành vi: thêm nhánh `openError` → `DBE016` | mọi submodule của `db` | — | medium |
| `validateConfig` | submodule_profile_mng.go:74-93 | hành vi: database PG không bắt buộc, kiểm `sslMode`, giữ `CaFile` | `prepare` ← `create`/`update` ← handler | — | medium |
| `DbProfileConfig`, `DbProfileRefInput`, `TableInfoInput`, `ExecuteSqlInput`, `OpenTableRowsInput`, `SqlTabItem` | models/db/*.go, models/setting/tab_output.go | thêm field `omitempty` | bindings → FE | tsc | low |
| `connectDbProfile`, `disconnectDbProfile` | dbProfileStore.ts:156-172 | hành vi: PG gọi IPC thật | `DbProfiles`, `SqlTabDetail`, `useSqlRunner` | test/pages/sql/stores/dbProfileStore.test.ts | medium |
| `loadSchemas`, `loadTableInfo`, `openTableRows`, `fetchTableRows`, `TableRef`, `NodeMeta`, `buildTreeNodes` | utils/dbObjectSource.ts | chữ ký: bỏ `provider`, thêm `database` | `dbTreeStore`, `TableStructureDetail`, `useTableRows` ← `DbProfiles`, `TableDataView` | test/pages/sql/utils/dbObjectSource.test.ts | high (args IPC của SQLite phải giữ nguyên) |
| `useDbTreeStore` (`openProfile`, `refreshProfile`, `dropProfile`, `reset`, kiểu `DbTree`) | stores/dbTreeStore.ts | hành vi: nhánh PG mới, thêm `openDatabase`/`closeDatabase` | `DbProfiles`, `SqlTabDetail` | test/pages/sql/stores/dbTreeStore.test.ts, navbar/DbProfilesTree.test.tsx | high |
| `useSqlTabStore` (`SqlTab`, `openTableTab`, `closeProfileTables`, `setTabProfile`, `clearProfile`, `serializeTabs`, `restoreTabs`) | stores/sqlTabStore.ts | chữ ký/hành vi: thêm `database` | `DbProfiles`, `SqlTabDetail`, `TableStructureDetail`, `sqlTabPersistence` | stores/sqlTabStore*.test.ts | high |
| `DbTreeRow` | navbar/DbTreeRow.tsx | props: `onOpenTable` thêm `database`, thêm `onOpenDatabase`; icon theo trạng thái | `DbProfiles` | navbar/DbTreeRow.test.tsx | medium |
| `DbProfiles` | navbar/DbProfiles.tsx | menu theo node database | `SqlNavbar` | navbar/DbProfiles.test.tsx, DbProfilesTree.test.tsx | medium |
| `SqlTabDetail`, `SqlTabActionBar` | components/*.tsx | thêm ô database, bỏ mock schema | `SqlTabPage` | components/SqlTabDetail*.test.tsx, SqlTabActionBar.test.tsx | medium |
| `useSqlRunner.run` | hooks/useSqlRunner.ts:56-103 | chữ ký: `run(profileId, database, sql)`; bỏ `runSql` | `SqlTabDetail` | hooks/useSqlRunner.test.tsx | high |
| `useTableRows`, `TableDataView`, `TableStructureDetail` | hooks/useTableRows.ts, components/tableStructure/*.tsx | chữ ký: `provider` → `database` | `TableStructureDetail` ← `SqlTabPage` | hooks/useTableRows.test.tsx, tableStructure/*.test.tsx | medium |
| `createDbProfileSchema`, `toDbProfileInput`, `toFormValues`, `getDefaultDbProfileForm`, `DbProfileForm`, `DbProfileModal` | modals/dbProfile/* | hành vi: database không bắt buộc, thêm `caFile` | `DbProfiles`, `SqlHeaderButtonGroup` | modals/dbProfile/*.test.ts(x) | medium |
| `getLocation` | navbar/DbProfileItem.tsx:32-33 | hành vi: database trống hiện `postgres` | `DbProfileItem` | navbar/DbProfileItem.test.tsx | low |
| `runSql` (xoá), `mock/dbObjectMock.ts`, `mock/dbSchemaMock.ts` (xoá) | utils/sqlToast.ts, mock/* | xoá | `useSqlRunner`, `dbObjectSource`, `SqlTabDetail` | sqlToast.test.tsx, mock/*.test.ts | low |

#### 9.1.3 Chọn Go/Rust
| Chức năng | Lớp | Lý do |
|---|---|---|
| Liệt kê database (`listDatabases`), cây object, cấu trúc bảng, DDL, dữ liệu bảng PG | Rust | Mọi việc với DB người dùng do Rust làm (`CLAUDE.md` mục 8); dữ liệu bảng có thể rất lớn (trang 10.000 dòng) |
| Quản lý connection theo database (map, mở/đóng, chọn connection cho tab), kiểm input, map lỗi sang `DBE<NNN>` | Go | Nhẹ: chỉ giữ vài id connection, không chạm dữ liệu (mục 7: Go là cầu nối) |
| Lưu `caFile`, cho `database` trống, database của tab SQL trong `tabs.json` | Go | CRUD cấu hình nhẹ |

### 9.2 Câu hỏi
Không có câu hỏi mở. Các quyết định người dùng đã chốt ngày 2026-11-29 (do orchestrator chuyển lại, không hỏi lại):
- Sprint-20 chỉ làm PostgreSQL; 5 DB còn lại làm ở sprint-21 R1.
- DB chưa mở có icon xám và không tải schema. Double click hoặc menu "Mở database" mở connection riêng. "Đóng database" giải phóng connection và cursor.
- Ô database không bắt buộc (trống thì dùng `postgres`) và được mở sẵn khi Connect.
- Ẩn DB template: chỉ hiện DB có `datallowconn` và không phải template.
- Ô chọn database trên toolbar tab SQL, mặc định là node đang chọn; workspace lưu database của tab.
- Không giới hạn số DB mở cùng lúc.
- Danh sách DB do Rust đọc (method mới), Go chỉ chuyển kết quả.
- `git-flow` mang 4 file dependency chưa commit (`frontend/package.json`, `go.mod`, `go.sum`, `rust/Cargo.lock`) sang branch feature R5; `requirement.md` của sprint-20/21 không vào branch feature.

### 9.3 Quyết định kỹ thuật
- **Ẩn schema hệ thống PG**: bỏ `pg_catalog`, `information_schema`, `pg_toast*`, `pg_temp_*`. Căn cứ: yêu cầu "kiểu Navicat", mà Navicat mặc định không hiện đối tượng hệ thống. Tương tự cây SQLite đang bỏ `sqlite_%` (`sqlite/schema.rs:49`).
- **Không lọc DB theo quyền CONNECT**: liệt kê mọi DB `datallowconn AND NOT datistemplate`. Căn cứ: tiêu chí "lỗi mở một database (không có quyền…) chỉ báo lỗi cho DB đó", nghĩa là DB không có quyền vẫn hiện trên cây.
- **DDL của PG do Rust dựng** từ catalog:
  - Table: `CREATE TABLE` gồm cột và `CONSTRAINT … pg_get_constraintdef`, thêm `PARTITION BY` cho bảng phân vùng, kèm `pg_get_indexdef` của index không thuộc constraint và `pg_get_triggerdef`.
  - View và materialized view: `pg_get_viewdef`.
  - Foreign table (`relkind f`): `ddl = null`, tab Source hiện chữ `noSource` có sẵn.
  - Căn cứ: mock PG hiện có DDL (`dbObjectMock.ts:162`), bỏ mock thì tab Source vẫn phải có nội dung như cũ.
- **Nhóm cây giữ 4 nhóm** tables/views/indexes/triggers như hiện nay. `relkind r, p, f` vào tables, `v, m` vào views. Căn cứ: "tải schema/nhóm như cây hiện tại".
- **Database đăng nhập dùng chung connection chính của profile.** Connect mở đúng một connection tới DB đăng nhập. Connection này dùng cho `listDatabases` (Refresh) và cho cây/metadata của DB đăng nhập. "Đóng database" trên DB đăng nhập chỉ đóng các connection tab của DB đó và thu cây lại; connection chính vẫn giữ tới Disconnect vì Refresh còn cần nó. Căn cứ: tránh mở thêm một connection chỉ để liệt kê DB, đúng mục tiêu RAM của R3.
- **Connection tab không cần DB đang mở trên cây.** `tabConnOf` chỉ cần profile đã Connect rồi mở connection tới database của tab, giống SQLite hiện nay chỉ cần profile Connect (`submodule_conn_mng.go:260-264`). Execute trên DB đã đóng thì mở lại connection tab, cây không tự mở DB đó.
- **Chọn database trên toolbar làm DB đó mở trên cây** (icon chuyển màu, tải schema), như Navicat. Chỉ làm khi profile đã Connect.
- **Mặc định database của tab**: khi chọn profile cho tab SQL, database lấy theo node đang chọn trên cây nếu node đó thuộc profile vừa chọn; ngược lại là `null` (DB đăng nhập). Tab mới (`addTab`) vẫn chưa có profile như hiện nay. Căn cứ: quyết định "mặc định là node đang chọn"; không đổi hành vi `addTab` của SQLite.
- **Đóng database** đóng các tab TableStructure của DB đó, hỏi xác nhận nếu còn thay đổi chưa commit (mã mới `C000015`). Tab SQL giữ nội dung và database đã chọn. Căn cứ: giống Disconnect hiện nay (`DbProfiles.tsx:93-104`: `closeProfileTables`, `C000013`).
- **Mở/đóng database không có toast thành công**; lỗi do backend báo (`DBE016`, `DBE017`). Căn cứ: Navicat không báo; tránh toast dày khi mở nhiều DB.
- **Mở DB lỗi ở bước đọc schema** (sau khi `OpenDatabase` thành công): FE gọi `CloseDatabase` rồi đưa node về xám. Bất biến: node "đã mở" trên FE ⇔ backend có connection cho DB đó.
- **Refresh** (menu profile) liệt kê lại DB rồi tải lại schema của mọi DB đang mở. DB đang mở mà không còn trong danh sách mới vẫn hiện (danh sách là hợp của DB trên server, DB đang mở và DB đăng nhập).
- **Mật khẩu PG** được giải mã một lần khi Connect, giữ trong `mainConn.params` (chỉ trong RAM) để mở connection tab hoặc DB khác. Không ghi log, không đưa vào message. Căn cứ: memory 2026-11-02 (STS/LDAP giữ secret trong RAM); SQLite đang giữ `path`/`readOnly` của lúc Connect theo cùng cách.
- **`caFile` chỉ hiện ở `verify-ca`/`verify-full`** và chỉ được gửi ở 2 mode đó. Căn cứ: `tls.rs:87-91` bỏ qua `caFile` ở các mode khác. Chọn file dùng lại binding `ChooseAuthFile("ca")` của `BucketHandler` (`bucket_handler.go:61-63`; hộp thoại không cần kết nối S3).
- **`sslMode` trống thì là `prefer`** (mặc định của libpq và của FE `dbProfileSchema.ts:79`); giá trị ngoài 6 mode thì `DBE010`.
- **Không khoá ô PG khi đang kết nối**: menu Edit đã ẩn khi profile đang kết nối (`DbProfiles.tsx:301-305`). Connection đang chạy dùng tham số lúc Connect, sửa profile chỉ có hiệu lực từ lần Connect sau.
- **Gọi IPC của SQLite giữ nguyên hình dạng args**: key `database` chỉ thêm khi khác `null` (PG). Căn cứ: test cũ của SQLite assert args chính xác.
- **Lỗi mở connection PG** ra `DBE016` qua kiểu lỗi `openError` bọc `nativeError` (chỉ khi driver không phải sqlite và mã `openFailed`). `failCall` có thêm nhánh này trước nhánh native. SQLite vẫn ra `DBE002 {path}`.
- **Một branch cho R5**: Rust → Go → FE phụ thuộc nhau theo lớp (hợp đồng mới), không tách branch độc lập được.

### 9.4 Hợp đồng giữa các lớp
#### 9.4.1 Rust ↔ Go
- `open` PG (Go gửi), field camelCase:
  `{"driver":"postgres","path":"","readOnly":false,"host":"db.local","port":5432,"database":"postgres","username":"app","password":"<chỉ trong RAM>","tls":{"mode":"verify-full","caFile":"C:\\ca.pem"}}`
  - Không có mật khẩu thì bỏ key `password`. Không có `caFile` thì bỏ key `caFile`.
  - SQLite giữ đúng như cũ: `{"driver":"sqlite","path":"<file>","readOnly":false}` (không có key nào khác).
- `listDatabases` (mới): params `{"connId":1}` → result `{"databases":["app","postgres","sales"]}` (sắp theo tên).
  - Chỉ driver `postgres`. Driver khác trả `invalidRequest` "method not supported by driver" (chặn ở `drivers::request`, không tới actor).
- `schemaTree` PG: params `{"connId":1}` → `{"schemas":[{"name":"public","tables":["orders"],"views":["v_orders"],"indexes":[{"name":"orders_pkey","table":"orders"}],"triggers":[{"name":"trg_audit","table":"orders"}]}]}`.
  - Schema sắp theo tên; trong mỗi nhóm sắp theo tên; bỏ schema hệ thống (9.3).
- `tableInfo` PG: params `{"connId":1,"schema":"public","table":"orders"}` → `TableInfoResult` cùng kiểu SQLite:
  - `cid = attnum - 1`; `type = format_type(atttypid, atttypmod)`; `defaultValue = pg_get_expr(adbin, adrelid)` hoặc `null`; `pk` = vị trí 1-based trong khoá chính, 0 nếu không thuộc khoá chính.
  - `indexes[].origin`: `"pk"` (index của khoá chính), `"u"` (index của ràng buộc UNIQUE), `"c"` (còn lại). `partial = indpred IS NOT NULL`. `columns` = `pg_get_indexdef(indexrelid, k, true)` với k = 1..`indnkeyatts`.
  - `constraints[].kind`: `"PRIMARY KEY"` | `"UNIQUE"` | `"CHECK"`. `expression` = `pg_get_expr(conbin, conrelid, true)` chỉ với CHECK, còn lại `null`. Bỏ `contype` khác `p`, `u`, `c` (EXCLUDE, NOT NULL của PG 18).
  - `foreignKeys[].id` = thứ tự 0..n theo `conname`. `refTable` = `relname` nếu cùng schema, ngược lại `schema.relname`. `onUpdate`/`onDelete` map `a`→`NO ACTION`, `r`→`RESTRICT`, `c`→`CASCADE`, `n`→`SET NULL`, `d`→`SET DEFAULT`.
  - `ddl` theo 9.3.
  - Không thấy relation (`relkind` thuộc `r, p, f, v, m`) thì trả `tableNotFound` "table does not exist".
- `tableRows` PG: params `{"connId":2,"schema":"public","table":"orders","pageSize":10000,"maxPageBytes":16777216}` → một `StatementResult`, cursor giống `execute` (`fetch` lấy tiếp).
  - Không có table thì trả `tableNotFound`.
  - SQL chạy: `SELECT * FROM "<schema>"."<table>"` (tên escape bằng cách nhân đôi `"`).
- Lỗi catalog trả `sqlError` kèm câu báo của server; bị huỷ trả `cancelled` (Go im lặng). Không có mã lỗi Rust mới.

#### 9.4.2 Go ↔ Frontend (binding, model)
- Model (json camelCase, re-export trong `models/alias.go`):
  - `DbProfileConfig` thêm `CaFile string \`json:"caFile,omitempty"\`` (postgres).
  - `DbProfileRefInput`, `TableInfoInput`, `ExecuteSqlInput`, `OpenTableRowsInput` thêm `Database string \`json:"database,omitempty"\``. Rỗng nghĩa là DB đăng nhập (postgres); SQLite bỏ qua field này.
  - Mới `ListDatabasesOutput{ Databases []string \`json:"databases"\` }` ở `models/db/schema_output.go` → TS class `ListDatabasesOutput` trong `@wails/S3Browser/models`.
  - `setting.SqlTabItem` thêm `Database string \`json:"database,omitempty"\``.
- Handler mới (`internal/handlers/db_handler.go`) → TS `@wails/S3Browser/internal/handlers/dbhandler`:
  - `ListDatabases(ctx context.Context, input models.DbProfileRefInput) models.Output[models.ListDatabasesOutput]`
  - `OpenDatabase(ctx context.Context, input models.DbProfileRefInput) models.Output[bool]`
  - `CloseDatabase(input models.DbProfileRefInput) models.Output[bool]`
- Handler cũ đổi hành vi (chữ ký không đổi):
  - `ConnectDb` chạy với postgres.
  - `GetSchemaTree` và `GetTableInfo` theo `database`.
  - `ExecuteSql` và `OpenTableRows` mở connection tab tới `database`.
- Event mới: không.

#### 9.4.3 Message code mới
| Mã | Loại | Nội dung en | Params |
|---|---|---|---|
| DBE016 | Error | Cannot connect to database [{database}] on {host}:{port}. | `database`, `host`, `port` (errorDetail = câu báo của Rust, không có mật khẩu) |
| DBE017 | Error | Database [{database}] is not open. | `database` |

Mã confirm mới (FE, `components/modals/confirmModal.json` → `confirmCode`):

| Mã | Nội dung en | Params |
|---|---|---|
| C000015 | Database [{database}] has tables with uncommitted changes. Discard them and continue? | `database` |

#### 9.4.4 Key i18n mới (agent code dịch 6 ngôn ngữ còn lại theo mục i18n của `CLAUDE.md`)
| Namespace (file) | Key | en | Placeholder |
|---|---|---|---|
| ipcMessage (`messages/ipcMessage.json`) | `db.DBE016` | Cannot connect to database [{database}] on {host}:{port}. | `{database}` `{host}` `{port}` |
| ipcMessage | `db.DBE017` | Database [{database}] is not open. | `{database}` |
| confirmModal (`components/modals/confirmModal.json`) | `confirmCode.C000015` | Database [{database}] has tables with uncommitted changes. Discard them and continue? | `{database}` |
| sqlNavbar (`pages/sql/sqlNavbar.json`) | `contextMenu.openDatabase` | Open database | — |
| sqlNavbar | `contextMenu.closeDatabase` | Close database | — |
| sqlTab (`pages/sql/sqlTab.json`) | `search.placeholderDatabase` | Search database | — |
| sqlTab | `search.emptyDatabase` | No databases found | — |
| dbProfileModal (`pages/sql/modals/dbProfileModal.json`) | `form.label.caFile` | CA certificate file | — |
| dbProfileModal | `form.description.database` | Database used to sign in; it opens on Connect. Leave empty to use postgres. | — |
| dbProfileModal | `form.description.caFile` | Leave empty to use the Windows certificate store. | — |

#### 9.4.5 Migration / query
- Không có migration, không có query sqlc. Cột `config` JSON của `db_profiles` nhận thêm `caFile` và cho phép `database` trống. Hàng cũ vẫn đọc được vì field mới là `omitempty`.

### 9.5 Task native (rust-native)
#### N3: Method `listDatabases` và cho PG nhận lệnh schema (R5)
- **Mục tiêu**: Thêm method `listDatabases` cho PG và đổi bộ chặn driver để PG nhận `schemaTree`/`tableInfo`/`tableRows` (phần "danh sách DB do Rust đọc" của R5).
- **File**:
  - (sửa) rust/src/protocol/mod.rs
  - (sửa) rust/src/drivers/mod.rs
  - (sửa) rust/src/dispatch.rs
  - (sửa) rust/src/drivers/postgres/actor.rs
  - (tạo) rust/src/drivers/postgres/schema.rs
  - (sửa) rust/src/drivers/postgres/mod.rs
  - (sửa) rust/src/drivers/sqlite/actor.rs
  - (sửa) rust/src/drivers/mysql/actor.rs
  - (sửa) rust/src/drivers/sqlserver/actor.rs
  - (sửa) rust/src/drivers/mongodb/actor.rs
  - (sửa) rust/src/drivers/redis/actor.rs
- **Bước thực hiện**:
  1. `protocol/mod.rs`: thêm `#[derive(Serialize)] pub struct ListDatabasesResult { pub databases: Vec<String> }`, đặt cạnh `SchemaTreeResult`, kèm `///`.
  2. `drivers/mod.rs`:
     - Thêm biến thể `ListDatabases(Job<(), ListDatabasesResult>)` vào `Cmd`.
     - Thêm nhánh tương ứng ở `request()` và `reject_cancelled()`.
     - Thay `needs_schema(&self) -> bool` bằng `fn supported_by(&self, driver: Option<&str>) -> bool`:
       - `TableRows | SchemaTree | TableInfo` → `matches!(driver, Some(sqlite::DRIVER | postgres::DRIVER))`.
       - `ListDatabases` → `driver == Some(postgres::DRIVER)`.
       - Còn lại → `true`.
     - Ở `request()` đổi điều kiện `:158` thành `if !cmd.supported_by(reg.conn_driver(conn_id))`, giữ nguyên lỗi `INVALID_REQUEST` "method not supported by driver". Cách này giữ đúng hành vi cũ khi `conn_driver` là `None`.
     - Sửa `///` của hàm.
  3. `dispatch.rs` `route`: thêm nhánh `"listDatabases"`. Parse `ConnParams`, gọi `drivers::request(id, p.conn_id, (), Cmd::ListDatabases)`, rồi `ok_response`.
  4. `postgres/actor.rs`:
     - Đổi `or_cancel` thành `pub(super)`.
     - Thêm nhánh `Cmd::ListDatabases(job)` theo thứ tự: chạy `schema::list_databases(&session.client, &job.cancel).await`, rồi `reg.set_running(id, 0)`, rồi `job.reply.send(res)`.
  5. Tạo `postgres/schema.rs`, có `//!` mô tả vị trí file trong luồng actor → catalog.
     - Định nghĩa `pub async fn list_databases(client: &Client, cancel: &CancelSignal) -> DbResult<ListDatabasesResult>`.
     - SQL: `SELECT datname::text FROM pg_database WHERE datallowconn AND NOT datistemplate ORDER BY datname`, chạy qua `or_cancel(cancel, client.query(sql, &[]))`.
     - Lỗi server thành `sqlError` (đã có trong `db_error` của `or_cancel`).
     - Khai báo `mod schema;` ở `postgres/mod.rs`.
  6. Thêm nhánh `Cmd::ListDatabases(job)` ở 5 actor còn lại:
     - `mysql`, `sqlserver`, `mongodb`, `redis`: theo đúng mẫu nhánh `SchemaTree` của chính actor đó (trả `unsupported()`, rồi `set_running(id, 0)`).
     - `sqlite/actor.rs` (không có hàm `unsupported`): trả `DbError::new(INVALID_REQUEST, "method not supported by driver")`. Nhánh này không bao giờ chạy vì đã bị chặn ở `request()`, nhưng cần để `match` đủ biến thể.
  7. Comment tiếng Việt theo `CLAUDE.md` mục 8, không dùng `unwrap`/`expect`.
- **Dùng lại**:
  - `ConnParams`, `drivers::request`, `ok_response`, `or_cancel`, `db_error` (`postgres/actor.rs:114-133`).
  - Mẫu nhánh `SchemaTree` của từng actor.
- **Hiệu năng**: không chạm đường nóng. Một query catalog nhỏ (vài trăm dòng tên DB là tối đa).
- **Hành vi cũ phải giữ**: lệnh schema trên mysql/mariadb/sqlserver/mongodb/redis vẫn bị từ chối "method not supported by driver" mà không tới actor; SQLite vẫn tới actor; execute/fetch trên mọi driver không đổi (RG-N3-01, RG-N3-02).
- **Không được làm**: không đổi `execute`/`fetch`/`hold`/huỷ của PG; không đổi các driver khác ngoài một nhánh `match`; không thêm crate.
- **Phụ thuộc**: không.
- **Tiêu chí xong**:
  - Gọi `listDatabases` trên connection PG thật trả danh sách không có `template0`/`template1`, sắp theo tên.
  - Gọi `listDatabases` trên connection SQLite hoặc MySQL trả `invalidRequest` "method not supported by driver".
  - `cargo clippy --all-targets -D warnings` sạch.

#### N4: Cây object, cấu trúc bảng, DDL và dữ liệu bảng PG (R5)
- **Mục tiêu**: `schemaTree`, `tableInfo`, `tableRows` chạy thật cho PG (phần "cây, cấu trúc bảng và dữ liệu là thật" của R5).
- **File**:
  - (sửa) rust/src/drivers/postgres/schema.rs
  - (sửa) rust/src/drivers/postgres/actor.rs
- **Bước thực hiện**:
  1. `schema.rs` — `fn quote_ident(name: &str) -> String`: bọc tên trong `"` và nhân đôi `"` bên trong. Viết riêng vì module của SQLite là private; chỉ 1 dòng.
  2. `schema.rs` — `const SYSTEM_FILTER: &str`: điều kiện `n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg\_toast%' AND n.nspname NOT LIKE 'pg\_temp\_%'`. Dùng chung cho mọi query cây.
  3. `schema.rs` — `pub async fn schema_tree(client: &Client, cancel: &CancelSignal) -> DbResult<SchemaTreeResult>`. Chạy 4 query qua `or_cancel`, mọi cột ép kiểu `::text`:
     - (a) Schema: `SELECT n.nspname::text FROM pg_namespace n WHERE <filter> ORDER BY 1`.
     - (b) Relation: `SELECT n.nspname::text, c.relname::text, c.relkind::text FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE c.relkind IN ('r','p','f','v','m') AND <filter> ORDER BY 1, 2`. `r`/`p`/`f` vào `tables`, `v`/`m` vào `views`.
     - (c) Index: `SELECT n.nspname::text, i.relname::text, t.relname::text FROM pg_index x JOIN pg_class i ON i.oid = x.indexrelid JOIN pg_class t ON t.oid = x.indrelid JOIN pg_namespace n ON n.oid = i.relnamespace WHERE <filter> ORDER BY 1, 2`.
     - (d) Trigger: `SELECT n.nspname::text, tg.tgname::text, c.relname::text FROM pg_trigger tg JOIN pg_class c ON c.oid = tg.tgrelid JOIN pg_namespace n ON n.oid = c.relnamespace WHERE NOT tg.tgisinternal AND <filter> ORDER BY 1, 2`.
     - Gom (b), (c), (d) vào `SchemaNode` theo tên schema của (a). Schema rỗng vẫn có 4 nhóm rỗng.
  4. `schema.rs` — `async fn find_relation(client, cancel, schema, table) -> DbResult<Option<Relation>>` với `struct Relation { oid: u32, kind: String, part_key: Option<String>, view_def: Option<String> }`.
     - SQL có tham số `$1`, `$2` (không ghép chuỗi): `SELECT c.oid, c.relkind::text, CASE WHEN c.relkind = 'p' THEN pg_get_partkeydef(c.oid) END, CASE WHEN c.relkind IN ('v','m') THEN pg_get_viewdef(c.oid, true) END FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = $1 AND c.relname = $2 AND c.relkind IN ('r','p','f','v','m')`.
  5. `schema.rs` — `pub async fn table_info(client, cancel, schema: &str, table: &str) -> DbResult<TableInfoResult>`:
     - `find_relation` trả `None` → `DbError::new(TABLE_NOT_FOUND, "table does not exist")`.
     - Các query sau đều theo `oid` (`$1`):
       - Cột: `pg_attribute a LEFT JOIN pg_attrdef d … LEFT JOIN pg_constraint pk ON pk.conrelid = a.attrelid AND pk.contype = 'p'`, điều kiện `attnum > 0 AND NOT attisdropped`, sắp theo `attnum`. Trả `(attnum - 1)::int8`, `attname::text`, `format_type(...)`, `attnotnull`, `pg_get_expr(d.adbin, d.adrelid)`, `COALESCE(array_position(pk.conkey, a.attnum), 0)::int8`.
       - Index: như hợp đồng 9.4.1. `columns` lấy bằng `ARRAY(SELECT pg_get_indexdef(x.indexrelid, k, true) FROM generate_series(1, x.indnkeyatts) k)`, sắp theo `relname`.
       - Constraint: `contype::text`, `conname::text`, mảng tên cột theo `unnest(conkey) WITH ORDINALITY`, `pg_get_expr(conbin, conrelid, true)` với `contype IN ('p','u','c')`, sắp theo `conname`. Map `contype` sang `&'static str` bằng `match`.
       - FK: `contype = 'f'`, sắp theo `conname`; cột, bảng tham chiếu, cột tham chiếu và action như hợp đồng.
     - DDL dựng bằng `String::with_capacity`, tên qua `quote_ident`:
       - `r`/`p`: `CREATE TABLE "s"."t" (\n  "col" type[ NOT NULL][ DEFAULT expr],\n  …,\n  CONSTRAINT "name" <pg_get_constraintdef(oid, true)>\n)`. Constraint lấy từ query `contype IN ('p','u','c','f','x')`, khoá chính đứng trước rồi sắp theo `conname`. Với `p` thêm ` PARTITION BY <part_key>`. Kết thúc bằng `;`.
       - Sau đó, mỗi dòng một câu kết thúc bằng `;`: các `pg_get_indexdef(indexrelid)` của index không có trong `pg_constraint.conindid` (contype `p`, `u`, `x`), rồi các `pg_get_triggerdef(oid, true)` của trigger `NOT tgisinternal`.
       - `v`: `CREATE VIEW "s"."v" AS\n<view_def bỏ khoảng trắng và ; ở cuối>;`.
       - `m`: `CREATE MATERIALIZED VIEW …` theo cùng cách.
       - `f`: `None`.
  6. `actor.rs`:
     - Thay 3 nhánh `unsupported()` (`:369-380`):
       - `SchemaTree`: `schema::schema_tree(&session.client, &job.cancel)`.
       - `TableInfo`: `schema::table_info(&session.client, &job.cancel, &job.params.schema, &job.params.table)`.
       - Hai nhánh này làm theo thứ tự: chạy, rồi `reg.set_running(id, 0)`, rồi `reply.send`.
     - `TableRows`: thêm `async fn table_rows(session: &mut Session, job: &Job<TableRowsParams, StatementResult>, cursor_id: u64) -> (DbResult<StatementResult>, Option<Held>)` theo mẫu `sqlite/actor.rs:375-410`:
       - Kiểm `find_relation` (không có thì `tableNotFound`).
       - Chạy `execute(session, &format!("SELECT * FROM {}.{}", quote_ident(schema), quote_ident(table)), Limits::new(page_size, max_page_bytes), &job.cancel, cursor_id)`.
       - Lấy câu đầu tiên; câu đó có `error` thì trả `Err`.
     - Nhánh `TableRows` làm giống hệt nhánh `Execute`: `next_cursor += 1`, `table_rows`, `set_running(id, 0)`, `drop_if_cancelled`, `reply.send`, rồi `hold` nếu còn cursor.
     - Nếu không còn chỗ dùng thì xoá `unsupported()` của PG (sau bước này không còn chỗ nào gọi).
  7. Sửa `//!` của `postgres/actor.rs` (bỏ ý "chỉ SQLite có cây"). Comment tiếng Việt theo mục 8.
- **Dùng lại**:
  - `execute`, `drop_if_cancelled`, `hold`, `Limits`, `or_cancel` của PG.
  - Mẫu `sqlite/actor.rs` `table_rows`.
  - Kiểu `SchemaNode`, `NamedOn`, `ColumnInfo`, `IndexInfo`, `ConstraintInfo`, `ForeignKeyInfo`, `TableInfoResult`.
- **Hiệu năng**:
  - `tableRows` đi đúng đường đọc dòng của `execute` (binary protocol, trang 10.000 dòng / 16 MiB), không thêm bản sao.
  - Cây đọc 4 query gom theo schema, không query theo từng bảng. DB có 10.000 bảng vẫn chỉ 4 round trip trong `metaTimeout` 30 giây của Go.
- **Hành vi cũ phải giữ**: `execute`/`fetch`/cancel/cursor của PG không đổi (RG-N4-01).
- **Không được làm**:
  - Không ghép tên schema/table vào SQL catalog (dùng `$1`, `$2`); chỉ `tableRows` ghép tên đã `quote_ident`.
  - Không đổi `value.rs`/`array.rs`.
  - Không log SQL hay dữ liệu.
- **Phụ thuộc**: N3.
- **Tiêu chí xong**:
  - Với DB fixture có bảng có khoá chính nhiều cột, UNIQUE, CHECK, FK sang schema khác, index thường, index partial, trigger, view, materialized view, bảng phân vùng:
    - `schemaTree` ra đúng nhóm.
    - `tableInfo` ra đúng các field theo hợp đồng, `ddl` có `CREATE TABLE` (bảng phân vùng có `PARTITION BY`).
    - `tableRows` trả trang đầu và `fetch` tiếp đủ số dòng.
  - Bảng không tồn tại trả `tableNotFound`.
  - Cây không có `pg_catalog`, `information_schema`.

**Test Rust (rust-tester, commit)**: xem 8.1 R5 và RG ở 9.8.

### 9.6 Task backend (go-backend)
#### B8: Model và cấu hình profile PG (R5)
- **Mục tiêu**: Profile PG lưu được `caFile`, cho `database` trống, kiểm `sslMode`; thêm field `database` vào các input (phần "lưu config" và "database không bắt buộc" của R5).
- **File**:
  - (sửa) models/db/db_profile_input.go
  - (sửa) models/db/query_input.go
  - (sửa) models/db/schema_output.go
  - (sửa) models/alias.go
  - (sửa) internal/modules/db/submodule_profile_mng.go
- **Bước thực hiện**:
  1. `DbProfileConfig`: thêm `CaFile string \`json:"caFile,omitempty"\` // postgres`.
  2. `DbProfileRefInput`, `TableInfoInput`, `ExecuteSqlInput`, `OpenTableRowsInput`: thêm `Database string \`json:"database,omitempty"\``, kèm doc comment "rỗng = database đăng nhập (postgres); SQLite bỏ qua".
  3. `schema_output.go`: thêm `ListDatabasesOutput{ Databases []string \`json:"databases"\` }`, kèm doc comment.
  4. `alias.go`: thêm `ListDatabasesOutput = db.ListDatabasesOutput` vào khối `type (...)` của db.
  5. `submodule_profile_mng.go`:
     - Thêm `var sslModes = map[string]struct{}{"disable":{}, "allow":{}, "prefer":{}, "require":{}, "verify-ca":{}, "verify-full":{}}` và hằng `defaultSslMode = "prefer"`.
     - `validateConfig` nhánh `providerPostgres`:
       - Chỉ bắt buộc `Host` và `Username`; lỗi ghi `"%w: host and username are required"`.
       - Port giữ như cũ.
       - `SslMode` rỗng thì gán `defaultSslMode`. Không thuộc `sslModes` thì trả `fmt.Errorf("%w: unsupported ssl mode %q", errInvalidConfig, cfg.SslMode)`.
       - Trả `DbProfileConfig{Host, Port, Database, Username, SslMode, CaFile}`.
     - Nhánh SQLite không đổi.
- **Dùng lại**: `errInvalidConfig`, `maxPort`, `nameMessage` (DBE010).
- **Hiệu năng**: không chạm đường nóng.
- **Hành vi cũ phải giữ**: SQLite thiếu `filePath` thì `DBE010`; PG thiếu host/username hoặc port sai thì `DBE010`; logic giữ secret của `prepare` không đổi (RG-B8-01).
- **Không được làm**: không đổi `prepare`, `seal`, `chooseFile`, migration hay query sqlc.
- **Phụ thuộc**: không.
- **Tiêu chí xong**:
  - `CreateDbProfile` PG không có database lưu được, `config` không có key `database`.
  - `sslMode` rỗng lưu thành `prefer`; `sslMode` là `"tls"` trả `DBE010`.
  - Có `caFile` thì `GetAllDbProfile` trả lại `caFile`.

#### B9: Connection theo database, ListDatabases/OpenDatabase/CloseDatabase (R5)
- **Mục tiêu**: `ConnectDb` chạy thật cho PG và mỗi database đang mở có connection riêng; cây, metadata và tab chạy theo database (phần chính của R5 ở Go).
- **File**:
  - (sửa) internal/modules/db/submodule_conn_mng.go
  - (sửa) internal/modules/db/submodule_native_mng.go
  - (sửa) internal/modules/db/submodule_query_mng.go
  - (sửa) internal/modules/db/module.go
  - (sửa) internal/handlers/db_handler.go
  - (sửa) frontend/src/locales/{en,vi,ja,zh-CN,zh-TW,ru,de}/messages/ipcMessage.json
- **Bước thực hiện**:
  1. `module.go`:
     - Thêm `DBE016`, `DBE017` vào khối `var` (comment là nội dung tiếng Việt).
     - `NewModule` gọi `newSubmoduleConnMng(app, logger, native, q, km)`.
     - Thêm method public kèm doc comment, mỗi method gọi thẳng xuống conn_mng:
       - `ListDatabases(ctx, input DbProfileRefInput) Output[ListDatabasesOutput]`
       - `OpenDatabase(ctx, input DbProfileRefInput) Output[bool]`
       - `CloseDatabase(input DbProfileRefInput) Output[bool]`
     - `GetSchemaTree` truyền `input.Database`. Sửa doc của `ConnectDb`/`DisconnectDb`.
  2. `db_handler.go`: thêm 3 handler mỏng cùng tên và chữ ký ở 9.4.2.
  3. `submodule_conn_mng.go` — kiểu dữ liệu:
     - `openParams` = `{Driver \`json:"driver"\`; Path \`json:"path"\`; ReadOnly \`json:"readOnly"\`; Host \`json:"host,omitempty"\`; Port int \`json:"port,omitempty"\`; Database \`json:"database,omitempty"\`; Username \`json:"username,omitempty"\`; Password \`json:"password,omitempty"\`; Tls *tlsParams \`json:"tls,omitempty"\`}`.
     - `tlsParams` = `{Mode \`json:"mode"\`; CaFile \`json:"caFile,omitempty"\`}`.
     - Doc comment ghi "chứa mật khẩu: không bao giờ log hay đưa vào message".
     - `mainConn` = `{connId uint64; params openParams; dbs map[string]uint64}`. `dbs`: PG database đang mở → connId (DB đăng nhập trỏ `connId` chính); SQLite là `nil`.
     - `tabConn` thêm `database string` (SQLite luôn `""`).
     - Struct thêm `km *utils.KeyManager`; constructor nhận thêm `km`.
     - Thêm `const defaultPgDatabase = "postgres"`.
  4. `profileParams(profile sqlc.DbProfile) (openParams, error)` (mới), dùng `parseConfig`:
     - sqlite → `{Driver:"sqlite", Path, ReadOnly}`.
     - postgres → `{Driver:"postgres", Host, Port, Database: cfg.Database hoặc defaultPgDatabase, Username, Password: km.Decrypt(profile.Secret.String) khi Secret.Valid và khác rỗng, Tls: &tlsParams{Mode: cfg.SslMode hoặc "prefer", CaFile: cfg.CaFile}}`.
     - Provider khác → `errUnsupported` (sentinel mới `errors.New("unsupported provider")`).
  5. `open(ctx, path, readOnly)` → `open(ctx context.Context, p openParams) (uint64, error)`.
     - Gọi `callNative[connIdResult](ctx, m.native, "open", p)`.
     - Nếu `p.Driver != providerSqlite` và lỗi là `*nativeError` có `Code == codeOpenFailed` thì bọc thành `&openError{err, map[string]any{"database": p.Database, "host": p.Host, "port": p.Port}}`.
     - `openError` là kiểu mới có `Error()` và `Unwrap()`.
  6. `connect`:
     - Bỏ chặn provider ở `:134-137`.
     - Gọi `profileParams`: `errUnsupported` → `DBE001` "unsupported provider" (như cũ); lỗi khác (parse/giải mã) → `DBE012`.
     - `m.open(ctx, p)`; lỗi → `failCall(ctx, output, err, metaTimeout, map[string]any{"path": p.Path})`. SQLite vẫn ra `DBE002 {path}`, PG ra `DBE016`.
     - Thành công: `mainConn{connId, params: p, dbs: <PG: map{p.Database: connId}, SQLite: nil>}`.
     - Xử lý race như cũ.
  7. Helper mới `dbName(main mainConn, database string) string`: SQLite → `""`; PG → `database` hoặc `main.params.Database` khi rỗng.
  8. `listDatabases(ctx, profileId)`:
     - Chưa Connect → `DBE014` (`notConnectedMessage`).
     - `main.params.Driver != providerPostgres` → `DBE001` "unsupported provider".
     - Gọi `callNative[models.ListDatabasesOutput](ctx, "listDatabases", connParams{main.connId})` với `withCallContext(…, metaTimeout)`.
     - Lỗi → `logCallFailure` + `failCall(…, metaTimeout, nil)`.
  9. `openDatabase(ctx, profileId, database)`:
     - Chưa Connect → `DBE014`. SQLite → `DBE001`.
     - `db := dbName(main, database)`; đã có trong `main.dbs` (đọc dưới `RLock`) → `true`.
     - Ngược lại: `p := main.params; p.Database = db`, gọi `m.open(ctx, p)` (`metaTimeout`); lỗi → `failCall(…, metaTimeout, nil)` (ra `DBE016` với `{database: db}`).
     - Thành công thì lấy `Lock`:
       - profile còn và `mains[profileId].connId == main.connId` và `db` chưa có → `dbs[db] = connId`.
       - Ngược lại nhả lock, rồi đóng connection vừa mở (`closeConns`). Profile đã ngắt thì trả `DBE014`, DB đã có thì trả `true`.
  10. `closeDatabase(profileId, database)`:
      - Dưới `Lock`: gỡ `dbs[db]`; nếu khác `main.connId` thì đưa vào danh sách đóng. Gỡ mọi `tabs` có `profileId` và `database == db`, đưa connId vào danh sách. Đánh dấu `closed = true` cho các `pendingOpen` của những tab đó (như `closeTab`).
      - Nhả lock rồi `closeConns`. Trả `true`; profile chưa Connect cũng trả `true` (không có gì để đóng).
  11. `removeProfile`: thêm connId của `main.dbs` khác `main.connId`. `closeAll`: thêm connId của mọi `dbs` khác `connId` chính. Đóng ngoài lock như cũ.
  12. `tabConnOf(ctx, profileId, tabId)` → `tabConnOf(ctx, profileId, database, tabId)`:
      - `db := dbName(main, database)`; dùng lại khi `tab.profileId == profileId && tab.database == db`.
      - Mở bằng `p := main.params` (PG: `p.Database = db`).
      - Đăng ký `tabConn{profileId, database: db, connId}`.
      - Phần `pendingOpen`/`closed`/`stillConnected`/đóng connection cũ giữ nguyên trình tự `:269-307`.
  13. `schemaTree(ctx, profileId, database)` và `tableInfo(ctx, input)`:
      - Lấy connId qua helper mới `dbConnOf(profileId, database) (uint64, error)` dưới `RLock`: SQLite → `main.connId`; PG → `main.dbs[db]`; không có → `errDbNotOpen` (sentinel mới).
      - `errDbNotOpen` → `ThrowError(NewParamsMessage(Error, Db, DBE017, "", {"database": db}))`. Chưa Connect → `DBE014`. Phần còn lại như cũ.
  14. `submodule_native_mng.go` `failCall`: thêm `var opened *openError` và nhánh `case errors.As(err, &opened):` đặt sau nhánh `DeadlineExceeded`, trước nhánh native. Trả `ThrowError(NewParamsMessage(Error, Db, DBE016, opened.err.Error(), opened.params))`. Các nhánh khác giữ nguyên thứ tự.
  15. `submodule_query_mng.go`: `execute` và `openTableRows` gọi `m.conns.tabConnOf(ctx, input.ProfileId, input.Database, input.TabId)`. Phần còn lại không đổi.
  16. `ipcMessage.json` 7 ngôn ngữ: thêm `db.DBE016`, `db.DBE017` (chữ `en` ở 9.4.3). Bản dịch theo mục i18n của `CLAUDE.md`, giữ placeholder `{database}`, `{host}`, `{port}`.
- **Dùng lại**:
  - `withCallContext`, `logCallFailure`, `failCall`, `callNative`, `closeConns`, `notConnectedMessage`, `pendingOpen`, `parseConfig`.
  - `utils.KeyManager.Decrypt` (`internal/pkg/utils/crypto.go:120`).
- **Hiệu năng**: không chạm đường đọc dòng (JSON kết quả vẫn đi nguyên `callNativeRaw`). Map và lock chỉ giữ id; đóng connection luôn ngoài lock.
- **Hành vi cũ phải giữ**:
  - JSON `open` SQLite đúng như cũ; lỗi SQLite ra `DBE002`/`DBE003` như cũ (RG-B9-01).
  - Connect lặp lại, race, huỷ im lặng (RG-B9-02).
  - Disconnect, xoá profile và tắt app đóng đủ connection (RG-B9-03).
  - Connection tab: dùng lại, đổi profile, `errTabClosed`, `DBE014` (RG-B9-04).
  - `schemaTree`/`tableInfo` SQLite như cũ (RG-B9-05).
  - Các nhánh cũ của `failCall` (RG-B9-06).
- **Không được làm**:
  - Không log `openParams` hoặc mật khẩu (kể cả ở Debug).
  - Không đổi `closeTab`, `fetchRows`, `streamFetchAll`, timeout, `pageSize`.
  - Không decode kết quả `execute`/`tableRows` ngoài cách hiện có.
  - Không giữ lock khi gọi native.
- **Phụ thuộc**: B8.
- **Cần sinh lại bindings**: có. **sqlc**: không.
- **Tiêu chí xong**:
  - Profile PG đúng mật khẩu: `ConnectDb` trả `true`. `ListDatabases` trả danh sách. `OpenDatabase{database:"sales"}` mở connection thứ hai; gọi lại lần nữa thì không mở thêm.
  - `GetSchemaTree{database:"sales"}` trả cây của `sales`. `CloseDatabase{database:"sales"}` đóng connection đó và connection tab của nó; sau đó `GetSchemaTree{database:"sales"}` trả `DBE017`.
  - Sai mật khẩu → `DBE016` kèm host/port/database, message không chứa mật khẩu.
  - SQLite Connect/Execute/cây như cũ.

#### B10: Lưu database của tab SQL trong workspace (R5)
- **Mục tiêu**: `tabs.json` giữ database của tab SQL (phần "workspace lưu database của tab").
- **File**: (sửa) models/setting/tab_output.go
- **Bước thực hiện**:
  1. `SqlTabItem`: thêm `Database string \`json:"database,omitempty"\``, đặt sau `Query`, kèm comment "database đã chọn (postgres); rỗng = database đăng nhập".
  2. Không đổi `validateTabState` (database tuỳ ý, rỗng hợp lệ).
- **Dùng lại**: không có code mới.
- **Hiệu năng**: không chạm đường nóng.
- **Hành vi cũ phải giữ**: `tabs.json` cũ không có `database` vẫn đọc được; lưu tab không có database thì không ghi key `database` (RG-B10-01).
- **Không được làm**: không đổi `submodule_tab_mng.go`.
- **Phụ thuộc**: không.
- **Cần sinh lại bindings**: có (cùng lượt với B9).
- **Tiêu chí xong**: `SaveSqlTabState` với tab có `database:"sales"` → `GetTabState` trả lại `"sales"`; file cũ không có key `database` vẫn đọc ra `""`.

### 9.7 Task frontend (react-frontend)
`react-frontend` làm F4 → F9 liền một lượt. Chữ ký đổi ở F4 làm `tsc` lỗi tạm cho tới F8, nên **`tsc --noEmit` chỉ bắt buộc sạch sau F9**.

#### F4: Nguồn dữ liệu thật, bỏ mock PG (R5)
- **Mục tiêu**: Mọi lời gọi cây, bảng, dữ liệu và kết nối của PG đi qua backend thật; bỏ mock (phần "bỏ mock của PostgreSQL").
- **File**:
  - (sửa) frontend/src/pages/sql/utils/dbObjectSource.ts
  - (sửa) frontend/src/pages/sql/stores/dbProfileStore.ts
  - (sửa) frontend/src/pages/sql/utils/sqlToast.ts
  - (xoá) frontend/src/pages/sql/mock/dbObjectMock.ts
  - (xoá) frontend/src/pages/sql/mock/dbSchemaMock.ts
- **Bước thực hiện**:
  1. `dbObjectSource.ts`:
     - Bỏ import mock và `Provider`. Sửa comment đầu file (bỏ "PostgreSQL hiện vẫn dùng dữ liệu mock").
     - `NodeMeta` → `{ kind: NodeKind; database: string | null; schema: string; name: string; group?: GroupKind; state?: DbNodeState }` với `export type DbNodeState = 'closed' | 'loading' | 'ready'` (chỉ dùng cho `kind === 'database'`).
     - `leaf`, `schemaNode` và node database trong `buildTreeNodes` đều ghi `database` (SQLite `null`). Node database của `buildTreeNodes` có `state: 'ready'`.
     - Thêm `export const buildDatabaseNodes = (profileId: string, databases: string[], dbs: Partial<Record<string, { status: 'loading' | 'ready'; schemas: DbSchema[] }>>): TreeNodeData[]`:
       - DB `ready` → `buildTreeNodes(profileId, db, schemas)[0]`.
       - DB `loading` hoặc chưa có → `{ value: nodeValue(profileId, db), label: db, nodeProps: { kind: 'database', database: db, schema: '', name: db, state: 'loading' | 'closed' } }` (không có `children`).
     - Thêm `export const databaseOfNode = (profileId: string, value: string): string | null`: trả phần thứ hai của `value.split(SEP)` nếu `isNodeOf(profileId, value)` và phần đó khác rỗng; ngược lại `null`.
     - `export type DbSchema` (đổi từ `type` nội bộ thành export).
     - Thêm `export const databaseNodeValue = (profileId: string, database: string): string` trả `profileId + SEP + database` và dùng nó cho `value` của node database trong `buildTreeNodes`/`buildDatabaseNodes` (giá trị giống `nodeValue(profileId, database)` hiện nay).
     - `TableRef = { profileId: string; database: string | null; schema: string; table: string }` và hàm nội bộ `toInput(ref)` trả `{ profileId, schema, table, ...(ref.database === null ? {} : { database: ref.database }) }`.
     - Chữ ký mới:
       - `loadSchemas(profileId, database: string | null, signal, scope)`: gọi `GetSchemaTree` với `[{ profileId, ...(database === null ? {} : { database }) }]`.
       - `listDatabases(profileId, signal, scope): Promise<string[] | null>` (mới): `callIPC(ListDatabases, [{ profileId }], { signal, scope })` → `output ? (output.databases ?? []) : null`.
       - `loadTableInfo(ref, signal)`: `GetTableInfo` với `[toInput(ref)]`.
       - `openTableRows(tabId, ref, signal)`: `OpenTableRows` với `[{ ...toInput(ref), tabId }]`.
       - `fetchTableRows(tabId, cursorId, signal, all = false)`: `FetchRows` với `[{ tabId, cursorId, all }]`.
     - `streamCursorRows` không đổi.
  2. `dbProfileStore.ts`:
     - `connectDbProfile`/`disconnectDbProfile` gọi `ConnectDb`/`DisconnectDb` với mọi provider (bỏ điều kiện `profile.provider === 'sqlite'`).
     - Thêm `export const loginDatabase = (profile: DbProfile) => profile.config.database || 'postgres'`.
     - Sửa comment "giả lập".
  3. `sqlToast.ts`: xoá `runSql` cùng import `createElement`, `useDbProfileStore`. Giữ `notifyNoBackend`, `truncateSql`.
  4. Xoá 2 file mock. Kiểm bằng knip rằng không còn import tới chúng.
- **Dùng lại**: `callIPC`, `streamCursorRows`, `nodeValue`, `isNodeOf`, `buildTreeNodes` sẵn có.
- **Hiệu năng**: không thêm IPC so với SQLite hiện tại; `buildDatabaseNodes` O(số object) mỗi lần đổi trạng thái DB.
- **Hành vi cũ phải giữ**: args IPC của SQLite giống hệt cũ (không có key `database`); cây SQLite giữ cấu trúc (RG-F4-01, RG-F4-02); connect/disconnect SQLite và chống bấm đôi `busy` (RG-F4-03).
- **Không được làm**: không đổi `streamCursorRows`, `listTableNames`, `isNodeOf`; không xoá `notifyNoBackend`/`truncateSql`.
- **Phụ thuộc**: B9 (bindings).
- **Tiêu chí xong**:
  - Grep `dbObjectMock|dbSchemaMock|runSql|getMock` trong `frontend/src` (không tính test) không còn kết quả.
  - Profile PG khi Connect gọi `ConnectDb`.

#### F5: Store cây cho PG: liệt kê, mở, đóng database (R5)
- **Mục tiêu**: Cây PG liệt kê mọi database, mở/đóng từng database và tải schema theo DB (phần cây kiểu Navicat).
- **File**: (sửa) frontend/src/pages/sql/stores/dbTreeStore.ts
- **Bước thực hiện**:
  1. Kiểu:
     - `type DbDatabase = { status: 'loading' | 'ready'; schemas: DbSchema[]; tableNames: string[] }`.
     - `DbTree` thêm `databases: string[]` (PG; SQLite `[]`) và `dbs: Partial<Record<string, DbDatabase>>` (PG; SQLite `{}`).
     - Mọi chỗ tạo `DbTree` đặt đủ 2 field (giá trị đầu `[]` và `{}`).
  2. Thêm action:
     - `openDatabase: (profileId: string, database: string) => Promise<boolean>`.
     - `closeDatabase: (profileId: string, database: string) => Promise<boolean>`.
     - Mỗi action có `///`-style JSDoc.
  3. `loads` giữ key là `profileId` cho lượt liệt kê và `nodeValue` của DB (`${profileId}\u001f${database}`, ghép bằng hằng SEP qua helper mới export `databaseNodeValue(profileId, database)` ở `dbObjectSource.ts`) cho lượt tải schema của DB.
  4. Hàm nội bộ `rebuild(state, profileId)`: `tree.nodes = buildDatabaseNodes(profileId, tree.databases, tree.dbs)`.
  5. `loadTree(profile)`:
     - Nhánh `sqlite` giữ nguyên như hiện nay (`loadSchemas(profileId, null, …)`).
     - Nhánh `postgres` (theo trình tự):
       - (a) `listDatabases(profileId, controller.signal, \`${SCOPE}/load/${profileId}\`)`, rồi `if (controller.signal.aborted) return`.
       - (b) `null` → `status: 'error'` như SQLite.
       - (c) Ngược lại `databases` = mảng đã sắp của hợp (danh sách, `Object.keys(tree.dbs)` hiện có, `loginDatabase(profile)`). Đặt `status: 'ready'`, giữ `dbs` hiện có, `rebuild`.
       - (d) Gọi `void get().openDatabase(profileId, loginDatabase(profile))` khi DB đăng nhập chưa có trong `dbs`.
       - (e) Với `refreshProfile`: mọi DB đang `ready` được tải lại schema bằng `loadDbSchemas` (bước 6), không gọi `OpenDatabase` lại.
  6. Hàm nội bộ `loadDbSchemas(profileId, database)`:
     - `loadSchemas(profileId, database, signal, \`${SCOPE}/load/${key}\`)`, rồi kiểm `aborted`.
     - `null` → gọi `callIPC(CloseDatabase, [{ profileId, database }], { showMessage: false })`, xoá `dbs[database]`, `rebuild`, trả `false`.
     - Có → `dbs[database] = { status: 'ready', schemas, tableNames: listTableNames(schemas) }`, `expanded[databaseNodeValue] = true`, `rebuild`, trả `true`.
  7. `openDatabase(profileId, database)`:
     - Profile không `isConnected`, không có tree, hoặc `dbs[database]` đang có → trả `dbs[database]?.status === 'ready'`.
     - Đặt `dbs[database] = { status: 'loading', schemas: [], tableNames: [] }` và `rebuild`.
     - `callIPC(OpenDatabase, [{ profileId, database }], { signal, scope })`, rồi kiểm `aborted`. `null` → xoá `dbs[database]`, `rebuild`, trả `false` (backend đã hiện toast `DBE016`).
     - Gọi `loadDbSchemas`.
  8. `closeDatabase(profileId, database)`:
     - Huỷ lượt tải của DB.
     - `callIPC(CloseDatabase, [{ profileId, database }])`; `null` → trả `false`.
     - Xoá `dbs[database]`, các `expanded` có tiền tố `databaseNodeValue + SEP` và chính node DB. `selected` thuộc DB đó thì về `null`. `rebuild`, trả `true`.
  9. `refreshProfile`: nhánh PG đặt `status: 'loading'` nhưng **giữ** `databases` và `dbs`, rồi `loadTree`. Nhánh SQLite như cũ.
  10. `dropProfile`/`reset`: huỷ thêm mọi lượt tải có key thuộc profile (`isNodeOf(profileId, key)`).
  11. Mỗi `set` dùng tên action dạng `${SCOPE}/openDatabase`, `${SCOPE}/closeDatabase`, `${SCOPE}/databaseLoaded`.
- **Dùng lại**:
  - `listTableNames`, `isNodeOf`, `buildTreeNodes`/`buildDatabaseNodes`, `loginDatabase` (F4).
  - Mẫu `loads` + `AbortController` hiện có.
- **Hiệu năng**:
  - Chỉ DB được mở mới tải schema.
  - `rebuild` chỉ chạy cho đúng profile.
  - Selector ở component phải hẹp (F7, F8).
- **Hành vi cũ phải giữ**: SQLite `openProfile`/`refreshProfile`/`closeProfile`/`toggleProfile`/`toggleNode`/`selectNode`/`dropProfile`/`reset` như cũ (RG-F5-01).
- **Không được làm**: không đổi nhánh SQLite của `loadTree`; không gọi IPC trong `toggleNode`/`selectNode`.
- **Phụ thuộc**: F4.
- **Tiêu chí xong**:
  - `openProfile` của PG gọi `ListDatabases` rồi `OpenDatabase` + `GetSchemaTree` cho DB đăng nhập. `nodes` có mọi DB; DB đăng nhập `state: 'ready'` có con, DB khác `state: 'closed'`.
  - `openDatabase` lỗi → DB về `closed`.
  - `closeDatabase` → DB về `closed`, không còn con.

#### F6: Store tab SQL có database (R5)
- **Mục tiêu**: Mỗi tab SQL/TableStructure biết database của nó, lưu vào workspace (phần "chạy đúng database" và "workspace lưu database").
- **File**: (sửa) frontend/src/pages/sql/stores/sqlTabStore.ts
- **Bước thực hiện**:
  1. `SqlTab` thêm `database: string | null` (SQLite luôn `null`; PG `null` = DB đăng nhập). `newTab()` trả `{ profileId: null, database: null }`.
  2. `openTableTab(profileId, schema, name)` → `openTableTab(profileId: string, database: string | null, schema: string, name: string)`. Dedupe thêm điều kiện `tab.database === database`; tab mới có `database`.
  3. `closeProfileTables(profileId)` → `closeProfileTables(profileId: string, database?: string)`. Khi có `database` thì chỉ đóng tab TableStructure có `tab.database === database`; còn lại (kể cả tạo tab SQL mới khi hết tab, chọn tab kế bên, `CloseDbTab`) giữ nguyên.
  4. `setTabProfile(tabId, profileId)` → `setTabProfile(tabId: string, profileId: string | null, database: string | null = null)`: gán cả `profileId` và `database`. Gọi `CloseDbTab` khi profile **hoặc** database khác trước.
  5. Action mới `setTabDatabase: (tabId: string, database: string | null) => void`: không đổi thì return; gán `database` (action `${SCOPE}/setTabDatabase`); có `previous` profile thì gọi `CloseDbTab` để giải phóng connection cũ ngay.
  6. `clearProfile`: đặt thêm `tab.database = null`.
  7. `serializeTabs`: mỗi tab thêm `...(tab.database ? { database: tab.database } : {})`, để tab không có database cho ra JSON như cũ.
  8. `restoreTabs`: `database: tab.database || null`.
- **Dùng lại**: `removeTab`, `canClose`, mẫu `CloseDbTab` sẵn có.
- **Hiệu năng**: không chạm đường nóng.
- **Hành vi cũ phải giữ**: dedupe và đóng tab bảng, chọn tab kế bên, tạo tab SQL khi hết tab, `serializeTabs`/`restoreTabs` của tab không có database, `CloseDbTab` khi đổi profile (RG-F6-01, RG-F6-02).
- **Không được làm**: không đổi `closeTab`, `moveTab`, `addTab`, `setQuery`.
- **Phụ thuộc**: không (cùng branch, sau F4 theo thứ tự làm).
- **Tiêu chí xong**:
  - `openTableTab('p', 'sales', 'public', 'orders')` rồi `openTableTab('p', 'app', 'public', 'orders')` tạo 2 tab.
  - `closeProfileTables('p', 'sales')` chỉ đóng tab của `sales`.
  - `serializeTabs` của tab `database: 'sales'` có `database: 'sales'`.

#### F7: Cây: icon xám/màu, double click mở DB, menu Mở/Đóng database (R5)
- **Mục tiêu**: Người dùng thấy và thao tác database trên cây như Navicat.
- **File**:
  - (sửa) frontend/src/pages/sql/navbar/DbTreeRow.tsx
  - (sửa) frontend/src/pages/sql/navbar/DbProfiles.tsx
  - (sửa) frontend/src/locales/{en,vi,ja,zh-CN,zh-TW,ru,de}/pages/sql/sqlNavbar.json
  - (sửa) frontend/src/locales/{7 ngôn ngữ}/components/modals/confirmModal.json
- **Bước thực hiện**:
  1. `DbTreeRow.tsx`:
     - Props:
       - `onOpenTable: (profileKey: string, database: string | null, schema: string, name: string) => void`.
       - Thêm `onOpenDatabase: (profileKey: string, database: string) => void` (phải ổn định, do cha quản lý).
     - Màu icon: node `database` có `meta.state !== 'ready'` dùng `var(--mantine-color-dimmed)`; `ready` giữ `KIND_ICON.database.color` (violet).
     - `meta.state === 'loading'`: trong span `classes.chevron` hiện `<Loader size="0.75rem" />` thay cho chevron.
     - Node `database` thêm thuộc tính `data-profile-key={profileKey}` và `data-database={meta.name}` trên div gốc của hàng.
     - `onDoubleClickRow`:
       - `table` → `onOpenTable(profileKey, meta.database, meta.schema, meta.name)`.
       - `database` với `state === 'closed'` → `onOpenDatabase(profileKey, meta.name)`.
       - `database` với `state === 'loading'` → không làm gì.
       - Còn lại: có con thì toggle như cũ.
  2. `DbProfiles.tsx`:
     - State `const [menuDb, setMenuDb] = useState<string | null>(null)`.
     - Action của store (selector hẹp, tham chiếu ổn định): `const openTreeDatabase = useDbTreeStore(s => s.openDatabase)`, `const closeTreeDatabase = useDbTreeStore(s => s.closeDatabase)`.
     - `onContextMenuRows`: lấy phần tử `closest('[data-profile-key]')`, `setMenuKey(key)` và `setMenuDb(row.dataset.database ?? null)`.
     - `onChangeMenu(false)` đặt cả hai về `null`.
     - Selector hẹp `menuDbStatus = useDbTreeStore(s => menuKey && menuDb !== null ? (s.trees[menuKey]?.dbs[menuDb]?.status ?? 'closed') : null)`.
     - Dropdown: `menuDb !== null` thì chỉ hiện mục database:
       - `closed`: `Menu.Item` `leftSection={<PlugZap size="1rem" />}` "contextMenu.openDatabase".
       - `loading`: cùng mục nhưng `disabled`.
       - `ready`: `Menu.Item` `leftSection={<Unplug size="1rem" />}` `color="var(--mantine-color-red-6)"` "contextMenu.closeDatabase".
       - `menuDb === null` thì giữ nguyên mọi mục cũ.
     - Handler:
       - `onClickMenuOpenDatabase`: gọi `openTreeDatabase(menuKey, menuDb)`.
       - `onClickCloseDatabase(key, database)` (bọc `useCallback`), theo trình tự: (a) có tab TableStructure với `profileId === key && database === database && table && isTableDirty(id)` thì `ConfirmModal.show({ type: 'warning', confirmCode: 'C000015', params: { database } })`, không đồng ý thì return; (b) `await closeTreeDatabase(key, database)`, `false` thì return; (c) `closeProfileTables(key, database)`.
       - `onClickMenuCloseDatabase` gọi handler trên.
     - Truyền `onOpenDatabase={openTreeDatabase}` (action của store, ổn định) cho `DbTreeRow`.
     - `onOpenTable={openTableTab}` giữ nguyên (chữ ký mới).
  3. Locale: thêm `contextMenu.openDatabase`, `contextMenu.closeDatabase` vào `sqlNavbar.json` và `confirmCode.C000015` vào `confirmModal.json`, đủ 7 ngôn ngữ.
- **Dùng lại**:
  - Menu dùng chung và `ConfirmModal`, `isTableDirty`, `Loader` của Mantine.
  - Icon `PlugZap`/`Unplug` đang dùng cho Connect/Disconnect.
- **Hiệu năng**:
  - `DbTreeRow` vẫn `memo`; handler mới ổn định.
  - `menuDbStatus` là selector giá trị nguyên thuỷ, không select nguyên object.
  - Danh sách vẫn virtualize, `estimateSize` không đổi.
- **3 cỡ giao diện**:
  - Hàng giữ `NODE_HEIGHT` × scale làm tròn.
  - Loader `0.75rem` nằm gọn trong span chevron (rộng theo icon `1rem`), không đẩy chữ.
  - Màu xám dùng biến theme (light/dark).
  - Menu rộng `12.5rem` như cũ; chữ menu dài (de/ru) xuống dòng theo `Menu.Item` mặc định.
  - Kiểm bằng Playwright ở root 14/16/18px (cây có DB xám, DB đang mở và DB đang tải).
- **Hành vi cũ phải giữ**:
  - Menu profile (Connect/Disconnect/Refresh/Edit/Export/Delete) và xác nhận `C000013`/`C000003`/`C000002`.
  - Double click bảng mở tab; double click node có con thì toggle.
  - Click chọn node; chevron toggle (RG-F7-01, RG-F7-02).
- **Không được làm**: không đổi `DbProfileItem` (trừ F9), `DbTreeStatusRow`, `getRowHeight`, `CARD_GAP`, `TREE_PADDING`.
- **Phụ thuộc**: F5, F6.
- **Tiêu chí xong**:
  - Double click DB xám → node hiện loader rồi icon violet và có con.
  - Chuột phải DB đang mở → "Close database" → node xám, tab TableStructure của DB đó đóng (có xác nhận khi còn thay đổi chưa commit).
  - Chuột phải card profile vẫn ra menu cũ.

#### F8: Toolbar chọn database, chạy SQL/TableStructure theo database (R5)
- **Mục tiêu**: Tab SQL có ô chọn database và chạy đúng DB; tab TableStructure đọc cấu trúc và dữ liệu đúng DB.
- **File**:
  - (sửa) frontend/src/pages/sql/components/SqlTabActionBar.tsx
  - (sửa) frontend/src/pages/sql/components/SqlTabDetail.tsx
  - (sửa) frontend/src/pages/sql/hooks/useSqlRunner.ts
  - (sửa) frontend/src/pages/sql/hooks/useTableRows.ts
  - (sửa) frontend/src/pages/sql/components/tableStructure/TableDataView.tsx
  - (sửa) frontend/src/pages/sql/components/tableStructure/TableStructureDetail.tsx
  - (sửa) frontend/src/locales/{7 ngôn ngữ}/pages/sql/sqlTab.json
- **Bước thực hiện**:
  1. `SqlTabActionBar.tsx`:
     - Thêm props `databaseOptions: { name: string; value: string }[] | null`, `selectedDatabase: string | null`, `onChangeSelectDatabase: (value: string | null) => void`.
     - `databaseOptions !== null` thì render `Combobox` thứ hai ngay sau Combobox profile, trước nút Connect: `value={selectedDatabase}`, `data={databaseOptions}`, `searchPlaceholder={t('search.placeholderDatabase')}`, `emptyText={t('search.emptyDatabase')}`, `style={{ width: '10rem' }}`.
     - `null` thì không render (SQLite hoặc chưa chọn profile).
  2. `SqlTabDetail.tsx`:
     - Bỏ import `getMockSchema`.
     - Selector hẹp:
       - `tabDatabase = useSqlTabStore(s => s.tabList[tabId]?.database ?? null)`.
       - `loginDb = useDbProfileStore(s => { const p = selectedProfileId ? s.dbProfiles[selectedProfileId] : undefined; return p?.provider === 'postgres' ? loginDatabase(p) : null; })`.
       - `databases = useDbTreeStore(s => selectedProfileId ? s.trees[selectedProfileId]?.databases : undefined)`.
     - `effectiveDb = loginDb === null ? null : (tabDatabase ?? loginDb)`.
     - `tableNames = useDbTreeStore(s => !selectedProfileId ? undefined : effectiveDb === null ? s.trees[selectedProfileId]?.tableNames : s.trees[selectedProfileId]?.dbs[effectiveDb]?.tableNames)`.
     - `schema = useMemo(() => toNamespace(tableNames), [tableNames])`.
     - `databaseOptions = useMemo`: `effectiveDb === null` → `null`; ngược lại lấy `(databases?.length ? databases : [effectiveDb])` rồi map `{ name, value }`.
     - `onChangeSelectProfile(value)`:
       - Khác profile cũ thì `detach()`.
       - `const selected = useDbTreeStore.getState().selected`.
       - `db = value && selected ? databaseOfNode(value, selected) : null`.
       - `setTabProfile(tabId, value, db)`.
     - `onChangeSelectDatabase(value)` (mới, `useCallback`):
       - `!value || value === effectiveDb` → return.
       - `detach()`, rồi `setTabDatabase(tabId, value)`.
       - Profile đang `isConnected` thì `void useDbTreeStore.getState().openDatabase(selectedProfileId, value)`.
     - `onClickExecute`/`onExecuteShortcut` gọi `run(selectedProfileId, effectiveDb, sql)`.
  3. `useSqlRunner.ts` `run(profileId, sql)` → `run(profileId: string | null, database: string | null, sql: string)`:
     - Bỏ import `runSql`.
     - Profile không tồn tại → `toast.warning(t('toast.noProfile'))`, return.
     - SQL rỗng → cảnh báo `toast.emptySql` như cũ.
     - Bỏ nhánh provider.
     - Args `ExecuteSql`: `[{ profileId: profile.id, tabId, sql, ...(database === null ? {} : { database }) }]`.
     - Phần auto-connect, abort và `runRef` giữ nguyên trình tự.
     - Sửa JSDoc đầu hook.
  4. `useTableRows.ts` `useTableRows(tabId, provider, profileId, schema, table)` → `useTableRows(tabId: string, profileId: string, database: string | null, schema: string, table: string)`:
     - `key = \`${tabId}|${profileId}|${database ?? ''}|${schema}|${table}\``.
     - Gọi `openTableRows(tabId, { profileId, database, schema, table }, signal)` và `fetchTableRows(tabId, cursorId, signal, all)`.
     - Bỏ `loadedRef`. `measureStream` → `all` (stream cho mọi provider).
     - Deps của effect và `useCallback` thay `provider` bằng `database`.
     - Không đổi phần `console.info` có sẵn.
  5. `TableDataView.tsx`: prop `provider: Provider` → `database: string | null`, truyền vào `useTableRows`.
  6. `TableStructureDetail.tsx`:
     - Thêm selector `database = useSqlTabStore(s => s.tabList[tabId]?.database ?? null)`.
     - `loadTableInfo({ profileId, database, schema, table }, signal)`; deps thêm `database`.
     - Truyền `database` cho `TableDataView`. Giữ `provider` chỉ cho điều kiện render.
  7. Locale: thêm `search.placeholderDatabase`, `search.emptyDatabase` vào `sqlTab.json`, đủ 7 ngôn ngữ.
- **Dùng lại**:
  - `Combobox` (`components/inputs/combobox/Combobox`), `toNamespace`.
  - `databaseOfNode`, `loginDatabase` (F4); `setTabDatabase`, `setTabProfile` (F6); `openDatabase` (F5).
- **Hiệu năng**:
  - Selector trả giá trị nguyên thuỷ hoặc mảng tham chiếu ổn định từ store.
  - Gợi ý SQL chỉ tính lại khi `tableNames` của DB đó đổi.
  - Fetch all của PG đi stream `db-fetch-rows` như SQLite.
- **3 cỡ giao diện**:
  - Combobox database rộng `10rem` (rem) cạnh Combobox `12.5rem`; `Group` mặc định `wrap` nên toolbar hẹp ở large thì xuống dòng, không tràn.
  - Tên DB dài được Combobox cắt như ô profile.
  - Kiểm bằng Playwright ở root 14/16/18px với tên DB 40 ký tự.
- **Hành vi cũ phải giữ**:
  - SQLite không có ô database; chạy SQL, auto-connect, huỷ, load more, Fetch all, `detach` khi đổi profile; Ctrl+E không profile → `toast.noProfile` (RG-F8-01, RG-F8-02).
  - TableStructure SQLite: trang đầu, cuộn tải thêm, Fetch all, Refresh, các tab Column/Index/Constraint/FK/Source (RG-F8-03).
- **Không được làm**:
  - Không đổi `SqlResultPanel`, `SqlEditor`, `FindReplacePanel`, `useTableEdits`.
  - Không gỡ hay thêm `console.info` (ngoài phạm vi, Rủi ro 49).
- **Phụ thuộc**: F4, F5, F6.
- **Tiêu chí xong**:
  - Tab SQL profile PG hiện ô database mặc định theo node đang chọn. Chọn `sales` → cây mở `sales`.
  - Execute `SELECT current_database()` trả `sales`.
  - Mở bảng `sales.public.orders` → tab Data/Column/Source đọc từ `sales`.
  - Tab SQLite không có ô database.

#### F9: Modal profile PG: database tuỳ chọn, `caFile`, vị trí trên thẻ (R5)
- **Mục tiêu**: Người dùng tạo/sửa profile PG với database tuỳ chọn và file CA (phần "lưu config ... TLS 6 chế độ, caFile").
- **File**:
  - (sửa) frontend/src/pages/sql/modals/dbProfile/dbProfileSchema.ts
  - (sửa) frontend/src/pages/sql/modals/dbProfile/DbProfileModal.tsx
  - (sửa) frontend/src/pages/sql/navbar/DbProfileItem.tsx
  - (sửa) frontend/src/locales/{7 ngôn ngữ}/pages/sql/modals/dbProfileModal.json
- **Bước thực hiện**:
  1. `dbProfileSchema.ts`:
     - `DbProfileForm` thêm `caFile: string`; schema zod thêm `caFile: text`.
     - Bỏ `if (!value.database) fail('database', 'V000001')`.
     - `getDefaultDbProfileForm` có `caFile: ''`; `toFormValues` có `caFile: config.caFile ?? ''`.
     - `toDbProfileInput` nhánh PG thêm `caFile: values.sslMode === 'verify-ca' || values.sslMode === 'verify-full' ? values.caFile.trim() : ''`.
     - Export `const CA_FILE_MODES: SslMode[] = ['verify-ca', 'verify-full']` và dùng hằng này ở cả hai chỗ.
  2. `DbProfileModal.tsx`:
     - Ô database: bỏ `withAsterisk`, thêm `description={t('form.description.database')}`.
     - Thêm `const sslMode = form.useWatchValue('sslMode')`.
     - Ngay sau `SelectInput` sslMode, khi `CA_FILE_MODES.includes(sslMode)`, render `FieldInput type="text"` với:
       - `label={t('form.label.caFile')}`, `placeholder={t('form.label.caFile')}`, `description={t('form.description.caFile')}`.
       - `rightSection` là `ActionIcon variant="subtle"` `tooltip={t('form.tooltip.chooseFile')}` `onClick={onClickChooseCaFile}` chứa `<FolderOpen size="1rem" />` (cùng mẫu ô `filePath` `:214-232`).
       - `key={form.key('caFile')}` và `{...form.getInputProps('caFile')}`.
     - `onClickChooseCaFile` (`useCallback`): `const path = await callIPC(ChooseAuthFile, ['ca'])`; có giá trị thì `form.setFieldValue('caFile', path)`. Import `ChooseAuthFile` từ `@wails/S3Browser/internal/handlers/buckethandler`.
  3. `DbProfileItem.tsx` `getLocation`: PG → `${config.host}:${config.port}/${loginDatabase(profile)}`.
  4. Locale: thêm `form.label.caFile`, `form.description.database`, `form.description.caFile` vào `dbProfileModal.json`, đủ 7 ngôn ngữ.
- **Dùng lại**: `FieldInput`, `ActionIcon`, binding `ChooseAuthFile` (`FilePathField.tsx:40-44`), `loginDatabase` (F4), key `form.tooltip.chooseFile` sẵn có.
- **Hiệu năng**: không chạm đường nóng.
- **3 cỡ giao diện**:
  - Ô `caFile` dùng `FieldInput` + `rightSection` như ô `filePath` đã đúng 3 cỡ.
  - Description dài xuống dòng.
  - Modal `size="lg"` không cuộn ngang ở large.
  - Kiểm bằng Playwright ở root 14/16/18px.
- **Hành vi cũ phải giữ**:
  - Form SQLite, khoá ô khi đang kết nối, gợi ý `disconnectToEdit` chỉ với SQLite.
  - `keepPassword`, xác nhận `C000001` khi sửa, lưu lỗi thì giữ modal mở (RG-F9-01).
  - Vị trí SQLite và PG có database trên thẻ không đổi (RG-F9-02).
- **Không được làm**: không đổi `SSL_MODES`, cổng mặc định, mã validate `V000001`/`V000003`/`V000013`; không dùng `FilePathField` của S3 (kiểu form khác).
- **Phụ thuộc**: F4.
- **Tiêu chí xong**:
  - Tạo profile PG bỏ trống database → lưu được, thẻ hiện `host:5432/postgres`.
  - Chọn `verify-full` → hiện ô CA, bấm thư mục mở hộp thoại; chọn `require` → ô CA ẩn và không gửi `caFile`.

### 9.8 Test
#### 9.8.1 Case mới
| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|
| N3 | rust-tester | rust/tests/dispatch_open.rs (Stub, không cần Docker) | `listDatabases` trên Stub `postgres` → tới actor (Stub trả `cancelled` qua `reject_cancelled`); trên Stub `sqlite`/`mysql`/`mariadb`/`sqlserver`/`mongodb`/`redis` → `invalidRequest` "method not supported by driver"; `schemaTree`/`tableInfo`/`tableRows` trên Stub `postgres` → tới actor (`schemaTree` trả `{"schemas":[]}`, 2 lệnh kia `cancelled`); `listDatabases` thiếu `connId` → `invalidRequest` "invalid params (Data: …" |
| N3 | rust-tester | rust/tests/postgres_schema.rs (tạo, Docker PG, `pg_common::server`, `skip_or_fail`) | `listDatabases` có `postgres` và DB test vừa tạo, không có `template0`/`template1`, sắp theo tên; huỷ trong lúc chạy → `cancelled` |
| N4 | rust-tester | rust/tests/postgres_schema.rs | fixture tạo schema `s3b_a`, `s3b_b`: bảng PK 2 cột, UNIQUE, CHECK, DEFAULT, NOT NULL, FK sang `s3b_b` có `ON DELETE CASCADE`, index thường, index partial, trigger, view, materialized view, bảng phân vùng, tên có `"` và Unicode → `schemaTree` đúng nhóm và thứ tự, không có `pg_catalog`/`information_schema`; `tableInfo` đúng `cid`, `type` (`integer`, `character varying(20)`), `pk`, `defaultValue`, `origin` (`pk`/`u`/`c`), `partial`, `kind`, `expression`, `refTable` = `s3b_b.ref`, `onDelete` = `CASCADE`; `ddl` chứa `CREATE TABLE "s3b_a"."orders"`, `CONSTRAINT`, `CREATE INDEX`, `CREATE TRIGGER`, bảng phân vùng có `PARTITION BY`, view bắt đầu `CREATE VIEW`; bảng không tồn tại → `tableNotFound`; `tableRows` bảng 25.000 dòng `pageSize` 10.000 → trang đầu 10.000 + `cursorId`, `fetch` tới `done` đủ 25.000; `tableRows` view chạy được; huỷ `schemaTree` → `cancelled` và connection còn dùng được |
| B8 | go-tester (tạm) | internal/modules/db/submodule_profile_mng.go `validateConfig`, `prepare` | PG không database → OK, `Database` rỗng; `sslMode` rỗng → `prefer`; `sslMode` `"tls"` → lỗi `errInvalidConfig`; `caFile` giữ nguyên; thiếu host/username → lỗi; port 0/65536 → lỗi |
| B9 | go-tester (tạm) | submodule_conn_mng.go qua `Module` (native giả `nativeCaller` ghi lại JSON request) | PG `ConnectDb`: JSON `open` có `driver:"postgres"`, `database:"postgres"` khi config trống, `password` là secret đã giải mã, `tls.mode`, `tls.caFile`; không có secret thì không có key `password`; `openFailed` → `DBE016` với params `{database, host, port}`, detail không chứa mật khẩu; `ListDatabases` → body từ native; SQLite `ListDatabases`/`OpenDatabase` → `DBE001`; `OpenDatabase` 2 lần → 1 lần `open`; `OpenDatabase` khi chưa Connect → `DBE014`; `CloseDatabase` → `close` cho connection DB và connection tab của DB đó, không đóng connection chính khi là DB đăng nhập; `GetSchemaTree{database}` chưa mở → `DBE017`; `ExecuteSql{database:"sales"}` mở connection tab với `database:"sales"`, đổi sang `"app"` → đóng connection cũ; `DisconnectDb` đóng connection chính + DB + tab; `Close()` đóng hết; ctx huỷ trong `OpenDatabase` → `Result=false` không message; race `OpenDatabase` với `DisconnectDb` → connection mới bị đóng; chạy `-race` nếu có cgo |
| B10 | go-tester (tạm) | internal/modules/setting/submodule_tab_mng.go | lưu rồi đọc tab có `database` → giữ; JSON tab không `database` → không có key |
| F4 | react-tester | utils/dbObjectSource.ts, stores/dbProfileStore.ts, utils/sqlToast.ts | `listDatabases` trả mảng/`null`/`[]` khi body thiếu; `loadSchemas` PG gửi `{profileId, database}`, SQLite gửi `{profileId}`; `loadTableInfo`/`openTableRows` có/không `database`; `fetchTableRows` args `{tabId, cursorId, all}`; `buildDatabaseNodes` 3 trạng thái; `databaseOfNode` node SQLite → `null`, node PG → tên DB, node profile khác → `null`; `loginDatabase` trống → `postgres`; connect/disconnect PG gọi IPC, lỗi → `false` và giữ cờ |
| F5 | react-tester | stores/dbTreeStore.ts | PG `openProfile`: `ListDatabases` → `OpenDatabase` + `GetSchemaTree` DB đăng nhập; DB đăng nhập không có trong danh sách vẫn hiện; `ListDatabases` lỗi → `error`; `openDatabase` thành công/lỗi mở/lỗi schema (gọi `CloseDatabase`, `showMessage: false`); gọi khi đang `loading` không gọi IPC lần hai; `closeDatabase` xoá con, `expanded`, `selected`; `CloseDatabase` lỗi → giữ nguyên; `refreshProfile` giữ DB đang mở và tải lại schema; `dropProfile`/`reset` huỷ lượt tải DB (kết quả về muộn không ghi state) |
| F6 | react-tester | stores/sqlTabStore.ts | `openTableTab` dedupe theo database; `closeProfileTables(p, db)` chỉ đóng tab DB đó, có/không tab SQL còn lại; `setTabProfile` với database và `CloseDbTab` khi chỉ database đổi; `setTabDatabase` không đổi → không `set`, đổi → `CloseDbTab`; `clearProfile` xoá database; `serializeTabs`/`restoreTabs` có/không database |
| F7 | react-tester | navbar/DbTreeRow.tsx, navbar/DbProfiles.tsx | DB `closed` icon xám, double click → `onOpenDatabase`; `loading` có loader, double click không gọi gì; `ready` violet, double click toggle; bảng → `onOpenTable` có database; chuột phải DB `closed`/`loading`/`ready` → đúng mục (disabled khi loading); Close database có/không thay đổi chưa commit (`C000015` đồng ý/không), store trả `false` thì không đóng tab; chuột phải card vẫn ra menu cũ; tooltip/aria |
| F8 | react-tester | components/SqlTabActionBar.tsx, SqlTabDetail.tsx, hooks/useSqlRunner.ts, hooks/useTableRows.ts, tableStructure/TableDataView.tsx, TableStructureDetail.tsx | ô database chỉ hiện với PG; chưa có danh sách → một mục là DB đăng nhập; chọn DB → `detach`, `setTabDatabase`, `openDatabase` khi đã Connect, không gọi khi chưa Connect; chọn cùng DB → không làm gì; chọn profile khi node đang chọn thuộc profile đó → database theo node; gợi ý SQL lấy `tableNames` của DB; `run` PG gửi `database`, SQLite không có key; không profile → `toast.noProfile`; `useTableRows` PG stream Fetch all, key đổi theo database; `TableStructureDetail` gửi database |
| F9 | react-tester | modals/dbProfile/dbProfileSchema.ts, DbProfileModal.tsx, navbar/DbProfileItem.tsx | PG không database hợp lệ; `caFile` chỉ gửi ở `verify-*`; ô CA hiện/ẩn theo sslMode; chọn file (`ChooseAuthFile` trả path / rỗng do huỷ); description database hiện; thẻ PG database trống → `/postgres` |

#### 9.8.2 Test hồi quy
| Mã | Tester | Đối tượng (qua nơi gọi) | Chuẩn bị | Thao tác (hành vi cũ) | Mong đợi cũ |
|---|---|---|---|---|---|
| RG-N3-01 | rust-tester | `dispatch::route` → `drivers::request` (qua `call`) | Stub mỗi driver trong `NETWORK_DRIVERS` trừ `postgres`; Stub `sqlite` | gọi `schemaTree`, `tableInfo`, `tableRows` | driver mạng ≠ postgres: `invalidRequest` "method not supported by driver" và actor không nhận lệnh; sqlite: `schemaTree` trả `{"schemas":[]}`, 2 lệnh kia `cancelled` (đã tới actor); `schemaTree` với `connId` không tồn tại vẫn trả mã như test `:654` |
| RG-N3-02 | rust-tester | `execute`/`fetch` qua `call` | Stub mọi driver (test `execute_and_fetch_are_allowed_on_non_sqlite_drivers` sẵn có) | gọi `execute`, `fetch` | như test cũ, không đổi |
| RG-N3-03 | rust-tester | test DB thật mysql/mariadb/mssql/mongo/redis | Docker test-env, `S3B_REQUIRE_DB=1` | `mongo.rs:868`, `mssql.rs:1012`, `mysql.rs:1087`, `redis.rs:714` | vẫn "method not supported by driver" |
| RG-N4-01 | rust-tester | PG `execute`/`fetch`/cancel/close (qua `call`) | Docker PG, `S3B_REQUIRE_DB=1` | toàn bộ `tests/postgres.rs`, `postgres_binary_vs_text.rs`, `postgres_tls.rs` | pass nguyên trạng (cursor, trang, `firstRowMs`, huỷ, COPY bị chặn, TLS 6 mode, không lộ mật khẩu) |
| RG-B8-01 | go-tester | `profileMng.create`/`update` → `prepare` → `validateConfig` | SQLite file DB app tạm (migration goose) + `KeyManager` portable (`-tags portable`, memory mục 3) | tạo SQLite thiếu `filePath`; PG thiếu host; port 70000; sửa PG để trống mật khẩu cùng provider; đổi provider | `DBE010`; `DBE010`; `DBE010`; giữ secret cũ; bỏ secret |
| RG-B9-01 | go-tester | `Module.ConnectDb` → `connect` → `open` | native giả ghi JSON; profile SQLite | Connect SQLite; native trả `openFailed`; native trả `notADatabase` | JSON đúng `{"driver":"sqlite","path":"<file>","readOnly":false}` (so chuỗi, không có key khác); `Result=false` + `DBE002 {path}`; `DBE003` |
| RG-B9-02 | go-tester | `Module.ConnectDb` | native giả | Connect 2 lần; ctx huỷ trong `open`; 2 Connect song song | lần 2 không gọi native, `true`; `Result=false` không message; chỉ giữ một connection, connection thừa bị `close` |
| RG-B9-03 | go-tester | `DisconnectDb`, `DeleteDbProfileById`, `Close` | SQLite đã Connect + 2 tab có connection | gọi từng hàm | đóng connection chính + mọi connection tab của profile; `Close` đóng mọi connection; đóng ngoài lock (không deadlock với `-race`) |
| RG-B9-04 | go-tester | `ExecuteSql` → `tabConnOf` | SQLite đã Connect | Execute 2 lần cùng tab; đổi `profileId` của tab; `CloseDbTab` trong lúc `open` đang chạy; profile chưa Connect | lần 2 dùng lại connection; connection cũ bị đóng; `Result=false` không message (`errTabClosed`); `DBE014 {name}` |
| RG-B9-05 | go-tester | `GetSchemaTree`, `GetTableInfo` | SQLite đã Connect; native trả `tableNotFound`; ctx hết giờ | gọi | dùng connection chính; `DBE007 {name}`; `DBE015 {timeout: 30s}`; chưa Connect → `DBE014` |
| RG-B9-06 | go-tester | `failCall` qua `ExecuteSql`, `FetchRows` | native giả trả lỗi load, `cancelled`, `sqlError`, `cursorNotFound`, lỗi không phải native | gọi | `DBE009`; im lặng; `DBE006`; `DBE005`; `DBE008` |
| RG-B10-01 | go-tester | `SaveSqlTabState`/`GetTabState` | thư mục `tabs.json` tạm | lưu tab không database; đọc file cũ không key `database` | JSON không có `database`; đọc ra `""`, các field khác như cũ |
| RG-F4-01 | react-tester | `loadSchemas`/`loadTableInfo`/`openTableRows`/`fetchTableRows` qua `dbTreeStore`, `TableStructureDetail`, `useTableRows` | mock `callIPC` trả body SQLite | SQLite mở cây, mở bảng, cuộn tải thêm | args đúng như cũ: `GetSchemaTree [{profileId}]`, `GetTableInfo [{profileId, schema, table}]`, `OpenTableRows [{profileId, schema, table, tabId}]`, `FetchRows [{tabId, cursorId, all}]` |
| RG-F4-02 | react-tester | `buildTreeNodes` qua `dbTreeStore.openProfile` | SQLite schema `main` có bảng/view/index/trigger | mở profile | node cấp đầu là schema `main`, 4 nhóm đúng thứ tự và nhãn, `expanded` mặc định như cũ |
| RG-F4-03 | react-tester | `connectDbProfile`/`disconnectDbProfile` qua `DbProfiles` | profile SQLite; `callIPC` trả `true`/`null` | Connect, Disconnect, double click Connect 2 lần nhanh | IPC đúng; cờ đổi; `null` giữ cờ; lần bấm thứ hai bị `busy` bỏ qua |
| RG-F5-01 | react-tester | `useDbTreeStore` (SQLite) qua `DbProfiles` | profile SQLite đã Connect | open/toggle/refresh/close/drop/reset; lượt tải bị huỷ về muộn | như test `dbTreeStore.test.ts` cũ (các case SQLite) |
| RG-F6-01 | react-tester | `openTableTab`, `closeProfileTables` qua `DbProfiles` | tab SQLite (`database: null`) | mở bảng đã có tab; Disconnect khi tab bảng đang active; đóng hết tab | chuyển sang tab cũ; chọn tab kế bên; tạo tab SQL mới |
| RG-F6-02 | react-tester | `serializeTabs`/`restoreTabs`/`setTabProfile` qua `useSqlTabPersistence` | tab không database | lưu, khôi phục, đổi profile | JSON `{id, profileId, query}` như cũ; khôi phục như cũ; `CloseDbTab` khi đổi profile |
| RG-F7-01 | react-tester | `DbTreeRow` | node bảng/nhóm/schema SQLite | click, double click, click chevron | `onSelect`; bảng → `onOpenTable` (thêm đối số database `null`); node có con → `onToggle`; nhãn nhóm dịch `tree.*` |
| RG-F7-02 | react-tester | `DbProfiles` menu profile | profile SQLite đã/chưa Connect; tab bảng có thay đổi chưa commit | chuột phải card → từng mục | đúng tập mục cũ theo trạng thái; Disconnect/Delete hỏi `C000013`/`C000003`/`C000002` như cũ; Export → toast `noBackend` |
| RG-F8-01 | react-tester | `SqlTabDetail` + `SqlTabActionBar` | profile SQLite | chọn profile, Connect, Execute, Cancel, Ctrl+E/Q/F | không có ô database; luồng như test cũ; gợi ý SQL từ `trees[p].tableNames` |
| RG-F8-02 | react-tester | `useSqlRunner` | profile SQLite chưa Connect; SQL rỗng; không profile | `run` | auto-connect rồi `ExecuteSql [{profileId, tabId, sql}]`; `toast.emptySql`; `toast.noProfile`; load more, Fetch all, `detach` như cũ |
| RG-F8-03 | react-tester | `TableStructureDetail` → `TableDataView` → `useTableRows` | SQLite | mở bảng, cuộn, Fetch all, Refresh, đổi tab Column/Index/Constraint/FK/Source | như test cũ; Source `ddl` null → `noSource` |
| RG-F9-01 | react-tester | `DbProfileModal` | profile SQLite đang kết nối; PG có `hasSecret` | mở sửa; submit | ô SQLite bị khoá + gợi ý; `keepPassword`; `C000001`; backend từ chối → giữ modal |
| RG-F9-02 | react-tester | `DbProfileItem` | SQLite; PG có database `app` | render | `filePath`; `host:5432/app` |

- **Test cũ phải pass nguyên trạng**:
  - Rust: mọi file `rust/tests/**` và `rust/tests/unit/**`, trừ 2 chỗ được phép sửa bên dưới.
  - FE: mọi file `frontend/src/test/**` trừ danh sách bên dưới, trong đó có `test/pages/sql/navbar/SqlHeaderButtonGroup.test.tsx`, `SqlNavbar.test.tsx`, `components/sqlResult/*`, `components/sqlEditor/*`, `hooks/useTableEdits.test.ts`, `utils/findReplace.test.ts`, `utils/sqlFormat.test.ts`, `utils/tableInfoRows.test.ts`, `utils/dirtyTables.test.ts`, toàn bộ test S3.
- **Test cũ được phép sửa theo plan** (R5):
  - `rust/tests/dispatch_open.rs`:
    - `schema_methods_are_rejected_on_non_sqlite_drivers_without_reaching_the_actor`: bỏ `postgres` khỏi vòng lặp (PG nay hỗ trợ). Cũ: 6 driver bị từ chối. Mới: 5.
    - Danh sách method thiếu `connId` (`:197-204`): thêm `listDatabases`.
  - FE, xoá: `test/pages/sql/mock/dbObjectMock.test.ts`, `dbSchemaMock.test.ts` (file nguồn bị xoá).
  - `utils/sqlToast.test.tsx`: bỏ các case `runSql`.
  - `hooks/useSqlRunner.test.tsx`:
    - "hands a PostgreSQL profile to the fake runSql" → PG gọi `ExecuteSql` có `database`.
    - "hands an unknown profile to runSql so it can warn" → `toast.noProfile` trực tiếp.
    - Mọi lời gọi `run` thêm đối số `database`.
  - `components/SqlTabDetail.test.tsx`:
    - "keeps the mock schema for PostgreSQL…" → gợi ý SQL lấy `tableNames` của database.
    - Các case dựa `runSql` mock đổi theo `run` mới.
  - `stores/dbTreeStore.test.ts`: "puts a database node on top for PostgreSQL (mock data…)" và "uses an empty database name…" → luồng `ListDatabases` mới.
  - `stores/dbProfileStore.test.ts`: case PG connect/disconnect chỉ đổi cờ → gọi `ConnectDb`/`DisconnectDb`.
  - `utils/dbObjectSource.test.ts`: case nhánh mock PG và chữ ký có `provider` → chữ ký mới; `NodeMeta` có `database`/`state`.
  - `modals/dbProfile/dbProfileSchema.test.ts` và `DbProfileModal.test.tsx`: case database PG bắt buộc → không bắt buộc; payload PG có `caFile`; asterisk của ô database.
  - `components/tableStructure/TableStructureDetail.test.tsx` ("uses the PostgreSQL provider…"), `TableStructureDetail.data.test.tsx`, `TableDataView.test.tsx`, `hooks/useTableRows.test.tsx`: prop/đối số `provider` → `database`; case mock PG → IPC thật có `database`; giá trị `resetKey` nếu có assert chuỗi.
  - `navbar/DbTreeRow.test.tsx`, `DbProfiles.test.tsx`, `DbProfilesTree.test.tsx`: `onOpenTable` có thêm đối số database; prop `onOpenDatabase` trong helper render; cây PG mock → luồng `ListDatabases`.
  - `stores/sqlTabStore*.test.ts`: `openTableTab` thêm đối số database; state tab có `database: null`.
  - `components/SqlTabActionBar.test.tsx`: chỉ thêm 3 prop mới vào helper render, **không** đổi assert cũ.
  - `navbar/DbProfileItem.test.tsx`: thêm case database trống, không đổi assert cũ.
- **Test DB mạng**: `rust/tests/postgres_schema.rs` và RG-N3-03, RG-N4-01 cần Docker (`sh test-env/scripts/test-env.sh up`), chạy với `S3B_REQUIRE_DB=1`. Số test bị skip không tính là PASS.
- **Đo hiệu năng**: N4 không đổi đường đọc dòng của `execute` (`tableRows` dùng lại). Vẫn đo `elapsedMs` trang 10.000 dòng PG bằng `test-env/db-bench.ps1 -Dbs postgres -Rows 10000 -Runs 5` (bản release), trước và sau N4, trên PG cài local nếu máy có; Docker chỉ để so sánh (`CLAUDE.md` mục 8).

### 9.9 Branch
| Branch | Yêu cầu | Task | RG | Ghi chú |
|---|---|---|---|---|
| SP-20/postgres_navicat_tree | R5 (= R4 `requirement.md`) | N3, N4, B8, B9, B10, F4, F5, F6, F7, F8, F9 | RG-N3-01..03, RG-N4-01, RG-B8-01, RG-B9-01..06, RG-B10-01, RG-F4-01..03, RG-F5-01, RG-F6-01..02, RG-F7-01..02, RG-F8-01..03, RG-F9-01..02 | Đã kiểm `git ls-remote` 2026-11-29: chưa có (remote chỉ có `log_no_secret`, `mem_bench_diag`, `mem_bench_fixes`, `release`). Tách từ `origin/SP-20/release`. `git-flow` mang theo 4 file dependency chưa commit (`frontend/package.json`, `go.mod`, `go.sum`, `rust/Cargo.lock`, người dùng đã đồng ý); không mang `sprints/sprint-20/requirement.md`, `sprints/sprint-21/requirement.md`, `plan.md`. Không phụ thuộc branch R1–R3 (không chung file) |

#### 9.9.1 Checklist verifier — SP-20/postgres_navicat_tree
- [ ] coverage include (C1 ≥ 95%, Lines ≥ 95%, từng file):
  - `frontend/src/pages/sql/utils/dbObjectSource.ts`, `stores/dbProfileStore.ts`, `utils/sqlToast.ts`, `stores/dbTreeStore.ts`, `stores/sqlTabStore.ts`
  - `navbar/DbTreeRow.tsx`, `navbar/DbProfiles.tsx`, `navbar/DbProfileItem.tsx`
  - `components/SqlTabActionBar.tsx`, `components/SqlTabDetail.tsx`
  - `hooks/useSqlRunner.ts`, `hooks/useTableRows.ts`
  - `components/tableStructure/TableDataView.tsx`, `components/tableStructure/TableStructureDetail.tsx`
  - `modals/dbProfile/dbProfileSchema.ts`, `modals/dbProfile/DbProfileModal.tsx`
- [ ] Toàn bộ `vitest run` qua, chạy tuần tự; console sạch (không `act(...)`, không thiếu key i18n).
- [ ] `tsc --noEmit`, `biome check`, `oxlint` sạch trên các file đã đổi. `knip --production` không báo export mới thừa; 2 file mock và `runSql` không còn.
- [ ] Go:
  - `go build ./...`, `go vet ./...`, `go tool golangci-lint run ./...` sạch.
  - go-tester đã chạy `./internal/modules/db/...` và `./internal/modules/setting/...` (ghi % coverage) rồi xoá hết `*_regression_test.go`.
  - `git status` không còn `*_test.go`.
- [ ] Rust:
  - `cargo fmt --check` và `cargo clippy --target x86_64-pc-windows-msvc --all-targets -- -D warnings` sạch.
  - `S3B_REQUIRE_DB=1 cargo test` chạy với Docker bật (PG, MySQL, MariaDB, SQL Server, Mongo, Redis), 0 fail, ghi số skip (phải là 0).
- [ ] Bindings sau `go tool wails3 generate bindings -f "-tags=wailsgen" -clean=true -ts` (skill `wails3-bindings`):
  - `dbhandler` có thêm `ListDatabases`, `OpenDatabase`, `CloseDatabase`.
  - Class `ListDatabasesOutput` có trong models.
  - `DbProfileRefInput`, `TableInfoInput`, `ExecuteSqlInput`, `OpenTableRowsInput` có `database?`; `DbProfileConfig` có `caFile?`; `setting.SqlTabItem` có `database?`.
  - `StatementResult`/`ExecuteSqlOutput`/`FetchRowsOutput` vẫn là class (tag `wailsgen`).
- [ ] Key mới có đủ 7 ngôn ngữ, cùng placeholder như `en`:
  - `ipcMessage.json` `db.DBE016`, `db.DBE017`
  - `confirmModal.json` `confirmCode.C000015`
  - `sqlNavbar.json` `contextMenu.openDatabase`, `contextMenu.closeDatabase`
  - `sqlTab.json` `search.placeholderDatabase`, `search.emptyDatabase`
  - `dbProfileModal.json` `form.label.caFile`, `form.description.database`, `form.description.caFile`
- [ ] Đo `test-env/db-bench.ps1 -Dbs postgres -Rows 10000 -Runs 5` (bản release): ghi `elapsedMs` trước và sau, ghi rõ PG local hay Docker; mục tiêu < 40 ms trên PG local (Rủi ro 44).
- [ ] Chạy app dev với PG test-env, theo 3 cỡ giao diện (Playwright root 14/16/18px hoặc xem tay):
  - (a) Tạo profile để trống database → Connect → cây có mọi DB, DB `postgres` có màu và mở sẵn, DB khác màu xám.
  - (b) Double click DB khác → loader → có màu, có schema.
  - (c) Tab SQL chọn DB → `SELECT current_database()` đúng.
  - (d) Mở bảng → Data/Column/Index/Constraint/FK/Source có dữ liệu thật.
  - (e) Close database → xám, tab bảng của DB đó đóng.
  - (f) DB không có quyền CONNECT → toast `DBE016`, profile vẫn kết nối.
  - (g) Khởi động lại app → tab SQL giữ database.
  - (h) Sai mật khẩu → `DBE016`, `app.log` không có mật khẩu.
- [ ] Hồi quy SQLite trên app: Connect, cây, Execute, tab bảng, Fetch all, Disconnect như trước.

#### 9.9.2 Checklist review — SP-20/postgres_navicat_tree
- [ ] Bất biến về lộ secret:
  - `openParams`/mật khẩu không xuất hiện trong bất kỳ lời gọi `slog`/message nào.
  - `DBE016` detail là câu báo của Rust (test PG `wrong_password_is_open_failed_and_never_leaks_any_password` đã chặn lộ).
  - Rust không log SQL hay dữ liệu.
- [ ] Bất biến: mọi `closeConns` chạy ngoài `m.mu`; không gọi native khi giữ lock; `mainConn.dbs` chỉ đọc/ghi dưới lock (không đọc map từ bản copy `mainOf` ngoài lock).
- [ ] Bất biến: mọi `await callIPC` mới trong store/component kiểm `signal.aborted` trước `set`; mọi hàm trong component bọc `useCallback`; selector zustand hẹp, không select nguyên `trees`/`dbs` ở component mới.
- [ ] Bất biến: SQL catalog dùng tham số `$1`, `$2`; `tableRows` chỉ ghép tên đã `quote_ident`; Rust không `unwrap`/`expect`; comment tiếng Việt và `//!` cho `postgres/schema.rs`.
- [ ] Hành vi cũ phải đọc lại:
  - RG-B9-01 (JSON `open` SQLite giữ nguyên), RG-B9-04 (trình tự `pendingOpen` không đổi), RG-F4-01 (args IPC SQLite).
  - RG-F6-02 (JSON `tabs.json`), RG-F7-02 (menu profile).
  - RG-N3-01 (chặn driver).
- [ ] Điểm rủi ro:
  - Race `OpenDatabase` ↔ `DisconnectDb`/`CloseDatabase` (connection mở muộn phải bị đóng).
  - `closeDatabase` đánh dấu `pendingOpen` của tab thuộc DB.
  - Huỷ trong lúc đọc catalog.
  - `rebuild` cây khi profile có rất nhiều DB.
  - `CloseDatabase` trên DB đăng nhập không đóng connection chính.
- [ ] Không được đổi trong branch:
  - Code R1–R3: `test-env/mem-bench*.ps1`, `docs/scripts/mem-ui.mjs`, `main*.go`, `internal/pkg/logger/**`, `internal/pkg/memprobe/**`.
  - Driver Rust khác ngoài một nhánh `match`; `postgres/value.rs`, `array.rs`, `tls.rs`.
  - Migration, `internal/pkg/db/**`, code S3 (trừ import binding `ChooseAuthFile` ở FE).
  - `frontend/bindings/**` (chỉ sinh lại).
  - `CLAUDE.md`, `.claude/**`.

### 9.10 Thứ tự thực hiện
1. `git-flow`: kiểm `git ls-remote --heads origin 'SP-20/*'`, tách `SP-20/postgres_navicat_tree` từ `origin/SP-20/release` (mang theo 4 file dependency theo 9.9).
2. rust-native: N3 → N4 → rust-tester (Docker bật, `S3B_REQUIRE_DB=1`) → đo `db-bench.ps1 -Dbs postgres` bản release.
3. go-backend: B8 → B9 → B10 → `go tool wails3 generate bindings -f "-tags=wailsgen" -clean=true -ts` (skill `wails3-bindings`) → go-tester (test tạm, xoá sau khi chạy).
4. react-frontend: F4 → F5 → F6 → F7 → F8 → F9 (tsc sạch sau F9) → react-tester.
5. verifier → code-reviewer (tối đa 3 vòng) → `git-flow` commit, push, PR vào `SP-20/release`.
6. Không chạy build/test/verify của R5 khi máy đang đo `mem-bench` (giống bước 14 mục 6).

### 9.11 Rủi ro
| # | Rủi ro | Mức độ | Cách giảm thiểu |
|---|---|---|---|
| 39 | Đổi cấu trúc `submoduleConnMng` (map DB, `tabConnOf` thêm database) làm hỏng luồng SQLite đang chạy tốt (race `CloseDbTab` của #46, connection rò) | high | RG-B9-01..06 với native giả; giữ nguyên trình tự `pendingOpen`; review đọc lại `tabConnOf`; test tay SQLite trên app |
| 40 | Query catalog PG khác nhau theo phiên bản (`indnkeyatts` cần PG ≥ 11; PG 18 thêm `contype 'n'`); test-env chỉ có PG 17 | medium | Chỉ lấy `contype` `p,u,c,f,x`; ghi bản tối thiểu PG 11 trong comment `schema.rs`; test với PG 17; PG cũ hơn báo `sqlError` thay vì crash |
| 41 | Không giới hạn DB mở × mỗi tab một connection → có thể chạm `max_connections` của server | medium | Người dùng đã chốt không giới hạn; "Đóng database"/đóng tab giải phóng ngay; lỗi server ra `DBE016`, chỉ DB đó lỗi |
| 42 | Mật khẩu PG giữ trong RAM (`mainConn.params`) suốt phiên Connect | low | Chỉ trong RAM như STS/LDAP (memory 2026-11-02); xoá khi Disconnect; review kiểm không log |
| 43 | **Sprint có hơn 10 task** (R5 có 11 task, cộng phần còn lại của giai đoạn 3) | medium | Đề xuất giữ R5 một branch vì 3 lớp phụ thuộc hợp đồng mới, không tách độc lập được; nếu muốn giảm tải review có thể dời F9 (modal `caFile`) sang sprint-21, nhưng khi đó không đạt tiêu chí "TLS 6 chế độ, `caFile`" |
| 44 | Mục tiêu `elapsedMs` < 40 ms cần PG cài trên máy; Docker có sàn mạng ~24 ms | medium | Đo Docker để so trước/sau; nếu máy không có PG local thì ghi "chưa xác minh trên PG local" và nhờ người dùng đo |
| 45 | "Đóng database" trên DB đăng nhập không đóng connection chính (cần cho Refresh), lệch nhẹ với câu chữ "đóng connection" | low | Ghi ở 9.3; connection tab/cursor của DB đó vẫn được giải phóng; Disconnect đóng hết |
| 46 | `tsc` lỗi giữa F4 và F8 do chữ ký đổi theo lớp | low | `react-frontend` làm F4–F9 liền; verifier chỉ chạy sau F9 |
| 47 | Generator Wails có thể không sinh `database?` (optional) cho field `omitempty` như đã thấy ở `DbProfileConfig` | low | Verifier kiểm binding; nếu field thành bắt buộc thì FE truyền `database` theo cách 9.3 vẫn biên dịch nhờ spread có điều kiện (báo planner nếu `tsc` lỗi) |
| 48 | Server có hàng chục nghìn bảng: cây lớn, `rebuild` và JSON lớn | medium | 4 query gom, `metaTimeout` 30 giây, danh sách đã virtualize; chỉ DB được mở mới tải |
| 49 | Có sẵn: `console.info` trong `useSqlRunner.ts` và `useTableRows.ts` lệch quy tắc "Console sạch" | low | Không sửa trong R5 (ngoài phạm vi); đề xuất đưa vào sprint-21 R3 |

### 9.12 Tiêu chí hoàn thành (R5)
- [ ] Unit test FE đạt Branches (C1) và Lines ≥ 95% cho từng file đã đổi; mọi `RG` pass; test hồi quy Go (tạm) và `S3B_REQUIRE_DB=1 cargo test` (Docker) qua, 0 skip.
- [ ] Tạo profile PG gồm host, port, user, mật khẩu, `sslMode` `verify-full`, `caFile` → lưu được; mở lại form thấy đúng giá trị, mật khẩu trống kèm gợi ý giữ mật khẩu; `db_profiles.secret` là bản mã hoá.
- [ ] Để trống database → Connect thành công, DB `postgres` mở sẵn (màu violet, có schema); thẻ hiện `host:port/postgres`.
- [ ] Connect xong cây liệt kê mọi DB trên server trừ template và `datallowconn = false`; danh sách đến từ `ListDatabases` (Rust `listDatabases`).
- [ ] DB chưa mở màu xám, không có con; double click hoặc menu "Open database" → loader → màu violet và có các nhóm Tables/Views/Indexes/Triggers; DB đang mở có "Close database" → xám, thu cây, connection và cursor của DB đó được đóng (kiểm bằng `pg_stat_activity` hoặc log `close` của Rust).
- [ ] Mỗi DB đang mở có connection riêng; Disconnect đóng mọi connection của profile.
- [ ] Tab SQL PG có ô database mặc định theo node đang chọn; `SELECT current_database()` trả đúng DB đã chọn; khởi động lại app → tab giữ DB.
- [ ] Tab TableStructure của bảng ở DB `sales` hiện cột, index, constraint, FK, DDL và dữ liệu của `sales`; Fetch all, Refresh, Loaded rows chạy với PG.
- [ ] Mở DB không có quyền CONNECT → toast `DBE016` của DB đó, các DB khác và profile vẫn dùng được.
- [ ] Không còn mock PG (`dbObjectMock`, `dbSchemaMock`, `runSql`).
- [ ] Chuỗi mới đủ 7 ngôn ngữ; ô database, ô CA, node xám/đang tải và menu đúng ở cỡ small/medium/large.
- [ ] `elapsedMs` trang 10.000 dòng PG có số đo (release) ghi vào báo cáo; < 40 ms trên PG local hoặc ghi "chưa xác minh" theo Rủi ro 44.

### 9.13 Lệch `CLAUDE.md` cần người dùng cập nhật
- Mục 8 "Hợp đồng FFI"/"Phân lớp Rust": thêm method `listDatabases` (chỉ PG) và ghi rằng `schemaTree`/`tableInfo`/`tableRows` nay chạy cho SQLite và PostgreSQL. Agent không tự sửa `CLAUDE.md`.
- Mục 9 (Frontend): đề xuất ghi quy tắc "args IPC của SQLite không có key `database`; PG thêm `database` khi khác DB đăng nhập" nếu người dùng muốn giữ cho sprint-21 R1.

## 11. R5f: Nhập/xuất file `.sql`, kéo thả mở tab, `s3b_file.dll` (= R5 trong `requirement.md`)

> Thêm ngày 2026-12-01. Nhãn **R5f** = R5 của `requirement.md` (file `.sql`); không nhầm với "R5" ở mục 9 (= R4 của requirement, PostgreSQL). Độc lập với R1–R3. Trạng thái: **SẴN SÀNG** (Q35–Q37 trả lời 2026-12-01). Hợp đồng ở 11.4; task N/B/F, test, RG, checklist ở [plan/sql_file_native.md](plan/sql_file_native.md) (N5, N6, B11) và [plan/sql_file_io.md](plan/sql_file_io.md) (B12–B14, F10–F15). Mã đã dùng: Q35–Q38, D1–D33, N5–N6, B11–B14, F10–F15, rủi ro 50–62, confirm `C000016`–`C000017`, message `DBE018`–`DBE022`.

### 11.0 Tóm tắt yêu cầu
- R5f: toolbar tab SQL có nút Open, Save (menu cạnh Save có Save as); phím `Ctrl+O`, `Ctrl+S`, `Ctrl+Shift+S`.
- Open: hộp thoại native lọc `*.sql`, chọn nhiều file; mỗi file một tab mới, tên tab = tên file, **luôn chưa gắn connection**; file > 10 MB báo lỗi; file đã mở ở tab khác thì chỉ chuyển tới tab đó.
- Encoding: tự dò (UTF-8 có/không BOM, UTF-16 theo BOM, Shift_JIS, EUC-JP, GBK, Big5, windows-1252, windows-1258); tab hiện encoding; "Mở lại với encoding"; lưu giữ encoding của tab (tab chưa có file lưu UTF-8 không BOM); ký tự không mã hoá được thì báo lỗi, gợi ý Save as UTF-8, không ghi mất ký tự.
- Kéo thả: ở chế độ SQL thả một/nhiều `.sql` vào bất kỳ đâu trong cửa sổ → mỗi file một tab; file khác bị bỏ qua và báo; chế độ S3 giữ nguyên upload.
- Save: tab có file → `Ctrl+S` ghi đè đúng file; tab chưa có file hoặc Save as → hộp thoại lưu (mặc định `.sql`); lưu xong tab mang đường dẫn mới, tên tab đổi theo. File bị sửa/xoá bên ngoài chỉ kiểm khi `Ctrl+S` và hỏi ghi đè hay Save as.
- Tab có thay đổi chưa lưu ra file hiện dấu; đóng tab đó hỏi Lưu / Không lưu / Huỷ.
- Chia lớp: `s3b_file.dll` riêng (`chardetng` + `encoding_rs`, không tokio, không driver) đọc, dò, giải/mã hoá, kiểm sửa ngoài, ghi file; phần FFI chung (`s3b_call`, `s3b_free`, đóng gói JSON, `catch_unwind`) thành crate dùng chung trong Cargo workspace, `s3b_db.dll` dùng lại. Mở file không nạp `s3b_db.dll`. Go chỉ làm hộp thoại, nhận thả, nạp `s3b_file.dll` lười, chuyển nguyên kết quả Rust. Build/NSIS/portable có thêm `s3b_file.dll`. Lỗi đọc/ghi báo bằng message code.
- Workspace nhớ đường dẫn file của tab; mở lại app mà file đã bị xoá thì tab giữ nội dung và báo file không còn.
- Chuỗi mới đủ 7 ngôn ngữ, đúng ở 3 cỡ giao diện.

### 11.1 Hiện trạng và phân tích tác động
#### 11.1.1 Hiện trạng (từ `investigation.md` mục 1.1, đã đọc lại các dòng được trỏ)
- Rust: `rust/Cargo.toml` là **một package** `s3b_db` (`cdylib`+`rlib`), chưa có `[workspace]`; `[profile.release] panic = "unwind"` ([Cargo.toml:38-40](../../rust/Cargo.toml)); `rust/.cargo/config.toml` đặt `crt-static`. 4 export ở [ffi.rs:29-95](../../rust/src/ffi.rs): phần dùng chung được là thân `s3b_call` (kiểm null, copy request, `Box::into_raw`, `catch_unwind`) và `s3b_free`; `s3b_init` gắn tokio + TLS, `s3b_cancel` gắn `registry`. `Request`, `DbError`, `DbResult`, `ok_response`, `error_response` ở [protocol/mod.rs:27-94](../../rust/src/protocol/mod.rs); `parse_params`, `missing_field` ở [dispatch.rs:21-52](../../rust/src/dispatch.rs) (không phụ thuộc DB). `#[global_allocator]` mimalloc ở [lib.rs:25-26](../../rust/src/lib.rs). `encoding_rs` chỉ có gián tiếp trong `Cargo.lock`, `chardetng` chưa có.
- Go: [native_windows.go:15-82](../../internal/modules/db/native_windows.go) `const dllName = "s3b_db.dll"`, `loadNative()` bắt buộc đủ 4 symbol và gọi `s3b_init`; [submodule_native_mng.go:50-178](../../internal/modules/db/submodule_native_mng.go) nạp lười (`get`), `callNativeRaw` (tách nhanh theo `okPrefix`), `callNative[T]`; `failCall` (247-277) map `loadError` → `DBE009` ("s3b_db.dll") nên không dùng nguyên văn cho DLL thứ hai. `NewModule` ([module.go:97-110](../../internal/modules/db/module.go)) là nơi duy nhất tạo `submoduleNativeMng`. Mẫu hộp thoại: `chooseFile` ([submodule_profile_mng.go:256-278](../../internal/modules/db/submodule_profile_mng.go)), `pickPaths` nhiều file ([submodule_uploader_mng.go:56-64](../../internal/modules/bucket/submodule_uploader_mng.go)), `chooseSavePath` ([profile/submodule_file_mng.go:113-122](../../internal/modules/profile/submodule_file_mng.go)); `DBE013` = "Cannot open the file dialog.". Package `db` chưa có `events.go`.
- Kéo thả: một listener [main.go:150](../../main.go) → `BucketHandler.FilesDropped` → `handleDrop` ([submodule_uploader_drop.go:35-56](../../internal/modules/bucket/submodule_uploader_drop.go)): bỏ qua khi không có vùng thả; `data-tab-id` rỗng thì **không phát gì** (dòng 51-56) và không mở rộng thư mục trước kiểm này. Chế độ chỉ có ở FE ([MainLayout.tsx:67-82](../../frontend/src/components/layouts/MainLayout.tsx)); workspace đã thăm vẫn mount (`display:none`). Vùng thả S3 là `Paper` của [TabDetail.tsx:306-315](../../frontend/src/pages/s3/components/TabDetail.tsx); overlay `.dropZone:global(.file-drop-target-active)` ở `pages/s3/object/page.module.css:23-28`.
- FE tab SQL: [sqlTabStore.ts](../../frontend/src/pages/sql/stores/sqlTabStore.ts) `SqlTab = {profileId, database, table?}` (13-18); `setQuery` (105-115) bỏ qua khi giá trị không đổi; `closeTab` (117-128) chỉ hỏi khi bảng chưa commit (`C000012`); `serializeTabs`/`restoreTabs` (255-287) chỉ lưu `{id, profileId, database?, query}`. `onDocChange` của [SqlEditor.tsx:87-89](../../frontend/src/pages/sql/components/sqlEditor/SqlEditor.tsx) gọi **đồng bộ** `setQuery` với `doc.toString()` mỗi lần đổi; keymap chỉ có `Ctrl-q/f/e`. [SqlTabDetail.tsx:173-235](../../frontend/src/pages/sql/components/SqlTabDetail.tsx) gốc là một `Paper`; `initialDoc` lấy từ store một lần (dòng 70). [SqlTabLabel.tsx:31-36](../../frontend/src/pages/sql/components/SqlTabLabel.tsx) hiện `StatusDot` + tên profile hoặc "New query". [SqlTabActionBar.tsx:44-90](../../frontend/src/pages/sql/components/SqlTabActionBar.tsx) (props 8-24; đọc lại 2026-12-01) một `Group`: Combobox profile, Combobox database, Connect, Execute, Cancel. `ConfirmModal` chỉ 2 nút, 16 nơi gọi. Persistence: [useSqlTabPersistence.ts:17-41](../../frontend/src/pages/sql/hooks/useSqlTabPersistence.ts) `JSON.stringify` toàn bộ state mỗi lần lưu (debounce 500 ms); Go [submodule_tab_mng.go:13-75](../../internal/modules/setting/submodule_tab_mng.go) `maxTabs = 100` cho tab SQL, vượt thì từ chối lưu.
- Đóng gói: [build/Taskfile.yml:171-200](../../build/Taskfile.yml) `build:dll`/`copy:dll` ghi cứng `s3b_db.dll`, `sources` chỉ `rust/src/**/*.rs`; NSIS `-DARG_DB_DLL` ([build/windows/Taskfile.yml:182-184](../../build/windows/Taskfile.yml)) + `File "${ARG_DB_DLL}"` ([project.nsi:127](../../build/windows/nsis/project.nsi)); portable đi qua `copy:dll`. `frontend/e2e/server.mjs:13-26` chép exe + `s3b_db.dll`. CI `quality.yml` chạy `cargo clippy --all-targets` trong `rust/`.
- Chưa xác minh (giữ nhãn của báo cáo): `chardetng` phân biệt windows-1258 với windows-1252; `AddFilter("*.sql")` của hộp thoại Open/Save trên Windows thật; kích thước `tabs.json` khi có file 10 MB.

#### 11.1.2 Bảng tác động (symbol đang có bị sửa)
Branch dự kiến (xem 11.3 D1): **N** = `SP-20/sql_file_native`, **IO** = `SP-20/sql_file_io`.

| Symbol | Vị trí | Loại thay đổi | Nơi gọi (trực tiếp → gián tiếp) | Test sẵn có | Rủi ro | Branch |
|---|---|---|---|---|---|---|
| `s3b_call`, `s3b_free` | rust/src/ffi.rs:47,87 | chỉ nội bộ (thân gọi crate `s3b_ffi`; chữ ký C giữ nguyên) | Go `nativeLib.call` → `callNativeRaw` → mọi method `DbHandler` | `rust/tests/ffi_protocol.rs`, `rust/tests/common/mod.rs` | medium | N |
| `s3b_init`, `s3b_cancel` | ffi.rs:29,78 | chỉ nội bộ (lấy hằng mã trả về từ `s3b_ffi`) | `loadNative`; goroutine huỷ ở `callNativeRaw` | `ffi_protocol.rs`, `ffi_uninit.rs`, `ffi_tls.rs`, `postgres_cancel_race.rs` | low | N |
| `Request`, `DbError`, `DbResult`, `ok_response`, `error_response` | protocol/mod.rs:27-94 | di chuyển sang `s3b_ffi`, `s3b_db::protocol` re-export (đường dẫn import cũ giữ nguyên) | `dispatch.rs`, `drivers/**`, `examples/db_bench/**`, tests | `rust/tests/unit/protocol/mod.rs`, `ffi_protocol.rs`, toàn bộ `cargo test` | medium | N |
| `parse_params`, `missing_field` | dispatch.rs:21-52 | di chuyển sang `s3b_ffi`, `dispatch.rs` import lại | `route` | `rust/tests/unit/dispatch.rs` | medium | N |
| `rust/Cargo.toml` | 1-56 | thêm `[workspace]`, phụ thuộc `s3b_ffi` | `build:dll`, CI `quality.yml`, `rust-cache` | `cargo test` | medium | N |
| `build:dll`, `copy:dll`; `-DARG_DB_DLL`/`File` NSIS | build/Taskfile.yml:171-200; windows/Taskfile.yml:182-184; project.nsi:127 | hành vi (build và chép thêm `s3b_file.dll`) | `windows:build:native`, `build:debug`, `build:portable`, `windows:package` → CI release/pre-release/mem-bench | không có | medium | N |
| `dllName`, `loadNative`, `nativeLib.cancel` | internal/modules/db/native_windows.go:15-82; native_other.go:7-9 | chỉ nội bộ (tham số hoá tên DLL và tập symbol; `s3b_db.dll` giữ nguyên 4 symbol + `s3b_init`) | `NewModule` (module.go:98) → `NewApp` → mọi handler SQL | Go: không có (test tạm) | medium | IO |
| `NewModule` | module.go:97-110 | hành vi (thêm submodule file + instance native thứ hai, nạp lười) | `NewApp` (app.go:63) | không có | low | IO |
| `SqlTabItem`, `validateTabState` | models/setting/tab_output.go:16-22; submodule_tab_mng.go:37-75 | chữ ký model (thêm field `file` omitempty) + thêm nhánh kiểm | `SettingHandler.SaveSqlTabState/GetTabState` → FE `sqlTabPersistence.ts` | FE `sqlTabStore*.test.ts`, `SqlWorkspace.test.tsx` | medium | IO |
| listener `WindowFilesDropped` | main.go:150 | hành vi (một listener gọi cả bucket và db) | cửa sổ chính → `TabDetail.tsx`/`UploadPickerModal.tsx` (S3) | FE `useFilesDroppedUpload.test.tsx` | high (S3 thả phải giữ nguyên) | IO |
| `SqlTab`, `setQuery`, `closeTab`, `serializeTabs`, `restoreTabs` | sqlTabStore.ts:13-18,105-128,255-287 | hành vi + type | `SqlTabDetail`, `TabStrip` (closeTab), `useSqlTabPersistence`, `sqlTabPersistence`, `SqlWorkspace`, `DbProfiles*`, `TableStructureDetail`, `useSqlRunner` | `sqlTabStore.test.ts`, `.dirty`, `.query`, `.tables`, `TabStrip.test.tsx`, `SqlWorkspace.test.tsx` | high | IO |
| `SqlTabActionBar` (props) | SqlTabActionBar.tsx:8-24 | chữ ký props (thêm) | `SqlTabDetail.tsx:175` | `SqlTabActionBar.test.tsx` | medium | IO |
| `SqlTabDetail` | SqlTabDetail.tsx:32-236 | hành vi (phím tắt, nút file, mở lại encoding) | `SqlTabPage` | `SqlTabDetail.test.tsx`, `SqlTabDetailGuards.test.tsx` | medium | IO |
| `SqlTabLabel` | SqlTabLabel.tsx:14-37 | hành vi (tên file, dấu chưa lưu) | `SqlTabPage.tsx:17` → `TabStrip` | `SqlTabLabel.test.tsx` | low | IO |
| `SqlWorkspace` | SqlWorkspace.tsx:20-37 | hành vi (kiểm file còn không sau restore, nghe event thả) | `MainLayout` | `SqlWorkspace.test.tsx` | medium | IO |
| `MainLayout` | MainLayout.tsx:115 (`AppShell`) | hành vi (vùng thả khi `mode === 'SQL'`) | `App` | `test/components/layouts/MainLayout*.test.tsx` | medium | IO |
| `frontend/e2e/server.mjs` | 13-26 | chép thêm `s3b_file.dll` | e2e Playwright, `qa-tester` | e2e | low | IO |

Không sửa nhưng phải giữ: `handleDrop`/`dropFiles` của bucket (thả SQL không có `data-tab-id` nên bị bỏ qua, xem 11.3 D8), `ConfirmModal` (16 nơi gọi), `TabStrip`/`SortableTab`, `SqlEditor`, `useFilesDroppedUpload`, `dbProfileStore`, `dbTreeStore`, `Module.Loaded()`/`memprobe` (chỉ báo `s3b_db.dll`).

#### 11.1.3 Chọn Go/Rust
| Chức năng | Lớp | Lý do |
|---|---|---|
| Đọc file ≤ 10 MB, dò encoding, giải mã, mã hoá, kiểm sửa ngoài, ghi file, kiểm file còn không | Rust `s3b_file.dll` | Dữ liệu lớn (10 MB) và nặng CPU (dò `chardetng`, chuyển mã); yêu cầu đã chốt (`go.md` mục Chọn Go hay Rust) |
| Hộp thoại Open/Save, nhận thả, lọc đuôi `.sql`, nạp DLL lười, map lỗi sang message | Go `internal/modules/db` | Nhẹ, cần API Wails; yêu cầu đã chốt |
| Chống tab trùng, dấu chưa lưu, hỏi khi đóng/ghi đè, phím tắt, hiển thị | FE | Trạng thái UI |

### 11.2 Câu hỏi
| # | Câu hỏi | Phương án | Đề xuất | Trả lời |
|---|---|---|---|---|
| Q35 | Encoding đang dùng của tab hiện ở đâu và "Mở lại với encoding" đặt ở đâu? | A: nút chữ (ví dụ `Shift_JIS`) ở cuối bên phải toolbar tab SQL, bấm mở menu danh sách encoding để mở lại; tab chưa có file hiện `UTF-8` và bị tắt<br>B: thanh trạng thái mỏng dưới editor (trên vùng kết quả) hiện đường dẫn file và encoding, bấm encoding mở menu<br>C: không hiện thường trực; menu cạnh nút Save có mục "Encoding: X" mở menu con | A | **A** (2026-12-01): nút chữ cuối bên phải toolbar tab SQL, bấm mở menu; tab chưa có file hiện `UTF-8` và nút tắt |
| Q36 | Tab SQL **không** mở từ file (tab nháp) có nội dung thì có hiện dấu chưa lưu và hỏi khi đóng không? Hiện nay đóng tab nháp là đóng ngay | A: chỉ tab gắn file mới có dấu và hỏi; tab nháp giữ hành vi cũ<br>B: tab nháp có nội dung khác rỗng cũng có dấu và hỏi Lưu/Không lưu/Huỷ (Lưu mở hộp thoại Save as) | A | **B** (2026-12-01): cả tab nháp có nội dung cũng có dấu và hỏi khi đóng; Lưu mở Save as (đổi hành vi cũ). Định nghĩa "chưa lưu" ở D26 |
| Q37 | Dò ra encoding ngoài 9 encoding của yêu cầu (ví dụ windows-1251 tiếng Nga, EUC-KR tiếng Hàn) thì làm gì? | A: dùng luôn encoding dò được (mọi encoding `encoding_rs` hỗ trợ), hiện đúng tên; menu "Mở lại với" là 9 encoding của yêu cầu cộng encoding hiện tại<br>B: chỉ dùng 9 encoding; dò ra encoding khác thì đọc bằng windows-1252, người dùng tự mở lại<br>C: danh sách cố định 11 encoding (thêm windows-1251, EUC-KR); ngoài danh sách thì như B | A | **A** (2026-12-01): dùng encoding dò được, hiện đúng tên; menu "Mở lại với" = 9 encoding + encoding hiện tại (D28) |
| Q38 | (Review vòng 1 P1, `SP-20/sql_file_native`) `readFile` 10 MB tự dò mất ~470 ms (mục tiêu 300 ms), ~95% ở `chardetng` quét cả file. Dò thế nào? | A: `chardetng` chỉ nạp cửa sổ 1 MiB bắt đầu từ đầu dòng chứa byte đầu tiên `>= 0x80` hoặc ESC; ~100–130 ms, đúng cả khi chữ Nhật/Trung nằm sau > 1 MiB ASCII<br>B: cửa sổ 1 MiB từ đầu file; cùng tốc độ, file có > 1 MiB ASCII đầu bị dò thành `windows-1252`<br>C: giữ dò cả file, đổi mục tiêu thành ≤ 500 ms | A | **A** (2026-12-01): cửa sổ 1 MiB từ đầu dòng chứa byte non-ASCII/ESC đầu tiên (D6, §11.4.1); mục tiêu `readFile` 10 MB tự dò ≤ 200 ms |

Điểm 1–14 ở mục 10 của `investigation.md`: 1, 2, 3, 4, 5, 6 (tab có file), 7, 8, 9, 11, 13, 14 tự quyết ở 11.3; 6 (tab nháp) → Q36; 10 → Q35; 12 → 11.3 D24. Q37 là điểm mới khi rà biên encoding.

### 11.3 Quyết định kỹ thuật
- **D1 Hai branch, tuần tự**: `SP-20/sql_file_native` (workspace, crate `s3b_ffi`, crate `s3b_file`, refactor `s3b_db` dùng `s3b_ffi`, đóng gói build/NSIS bởi `go-backend` như B1 sprint-19) rồi `SP-20/sql_file_io` (Go + bindings + FE + `e2e/server.mjs`). Không tách Go và FE: FE cần binding do Go sinh, tách thì branch FE không qua `tsc` khi PR Go chưa merge. Branch IO không phụ thuộc code Rust lúc build (Go nạp DLL lúc chạy, test Go mock `nativeCaller`); chỉ test tay cần `s3b_file.dll` của branch N — căn cứ: process.md B3.5/B4, `CLAUDE.md` mục 4 luật 2.
- **D2 Bố cục workspace**: giữ package `s3b_db` ở gốc `rust/` (không dời `src/`, `tests/`, `examples/`) và thêm `[workspace] members = ["crates/s3b_ffi", "crates/s3b_file"]`, `default-members = [".", "crates/s3b_ffi", "crates/s3b_file"]` để `cargo build/test/clippy` trong `rust/` phủ cả 3 crate (CI `quality.yml` và `rust-cache workspaces: rust` không phải sửa). `[profile.release] panic = "unwind"` ở gốc áp cho mọi crate; `rust/.cargo/config.toml` (`crt-static`) và `Cargo.lock` dùng chung; DLL ra cùng `rust/target/x86_64-pc-windows-msvc/release/` — căn cứ: investigation 1.1(a), 1.1(f); memory 2026-11-17.
- **D3 Crate `s3b_ffi`** (`rust/crates/s3b_ffi`, chỉ `rlib`): hằng `OK`, `ERR_ARG`, `ERR_PANIC`; `unsafe fn call(req_ptr, req_len, out_ptr, out_len, handler: fn(Vec<u8>) -> Vec<u8>) -> i32` (kiểm null, copy, `catch_unwind`, `Box::into_raw`); `unsafe fn free(ptr, len)`; `Request<'a>`, `ApiError {code, message}` (+ `new`, `internal`), `ApiResult<T>`, `ok_response`, `error_response`, `parse_params`, `missing_field`, hằng `INVALID_REQUEST`, `INTERNAL`. Hàm `#[no_mangle]` **không** đặt trong `s3b_ffi`; mỗi DLL giữ `s3b_call`/`s3b_free` một dòng gọi `s3b_ffi`. `s3b_db::protocol` re-export (`pub use`) và `pub type DbError = ApiError; pub type DbResult<T> = ApiResult<T>` để mọi import `s3b_db::protocol::{DbError, ok_response, error_response}` và test cũ không đổi; `ERR_INIT`, `s3b_init`, `s3b_cancel`, mã lỗi DB ở lại `s3b_db` — căn cứ: yêu cầu "không chép code", investigation 1.3 (16 chỗ `s3b_db::` trong tests).
- **D4 `s3b_file.dll`** (`rust/crates/s3b_file`, `cdylib`+`rlib`): chỉ export `s3b_call`, `s3b_free`; xử lý đồng bộ, không tokio, không mimalloc (mỗi DLL mimalloc có heap riêng, R5f không có cấp phát nhỏ dày; giữ RAM thấp theo mục tiêu sprint), không `s3b_cancel` (đọc/ghi ≤ 10 MB cục bộ, không có điểm huỷ). Phụ thuộc: `s3b_ffi`, `serde`, `serde_json`, `encoding_rs`, `chardetng` (crate thuần Rust, MIT/Apache) — căn cứ: requirement R5 dòng "Chia lớp", R6 (bỏ tách DLL vì mỗi DLL có runtime/heap riêng).
- **D5 Method của `s3b_file`** (hợp đồng chi tiết ở 11.4.1): `readFile {path, encoding?}` → `{content, encoding, bom, eol, malformed, stamp}`; `writeFile {path, content, encoding, bom, eol, expectedStamp?, force}` → `{status: "saved"|"conflict"|"unmappable", stamp?, reason?: "modified"|"deleted", char?, line?}`; `statFiles {paths}` → `{files: [{path, exists}]}`. Mã lỗi: `invalidRequest`, `internal` (từ `s3b_ffi`), `fileNotFound`, `accessDenied`, `notAFile`, `fileTooLarge`, `ioError`. Xung đột và ký tự không mã hoá được là **kết quả** (không phải lỗi) để FE hỏi người dùng mà không phải phân biệt lỗi qua `callIPC` (chỉ trả `body`/`null`) — căn cứ: frontend.md mục IPC.
- **D6 Dò encoding**: BOM (`Encoding::for_bom`) → UTF-8 hợp lệ (không BOM) → `chardetng` (`guess(None, false)`; Q37=A: dùng luôn encoding dò được kể cả ngoài 9 encoding, trả `Encoding::name()`). **Cửa sổ dò (Q38=A)**: `chardetng` chỉ nhận tối đa 1 MiB (`DETECT_WINDOW = 1 << 20`) bắt đầu từ đầu dòng chứa byte đầu tiên `>= 0x80` hoặc `== 0x1B` (ESC của ISO-2022-JP); đầu dòng tìm lùi tối đa 4 096 byte, không thấy `\n` trong khoảng đó thì cửa sổ bắt đầu đúng ở byte đó (tránh dòng ASCII dài > 1 MiB đẩy chữ thật ra khỏi cửa sổ; `chardetng` chỉ giữ ≤ 2 byte trước byte non-ASCII đầu tiên làm ngữ cảnh, chardetng-0.1.17 lib.rs:2915-2932). `last = (cuối cửa sổ == cuối file)`; file nhỏ hơn cửa sổ dò đủ như cũ. Lý do: dò cả file 10 MB tốn 550–760 ms (review vòng 1 P1), 1 MiB ~52–72 ms. File ISO-2022-JP thuần 7-bit vẫn là UTF-8 hợp lệ nên ra `UTF-8` ở bước 2 (thứ tự D6 không đổi); ESC trong cửa sổ chỉ có tác dụng khi file còn byte `>= 0x80`. Tên encoding là tên chuẩn của `encoding_rs` (`UTF-8`, `UTF-16LE`, `UTF-16BE`, `Shift_JIS`, `EUC-JP`, `GBK`, `Big5`, `windows-1252`, `windows-1258`). Mã hoá UTF-16 tự làm (`encoding_rs` không có encoder UTF-16); encoding khác dùng encoder **không thay thế** để tìm ký tự đầu tiên không mã hoá được → `status: "unmappable"`, không ghi file. Giải mã có byte lỗi → `malformed: true`, FE hiện toast cảnh báo gợi ý "Mở lại với encoding" (bảo vệ "không ghi mất ký tự" khi người dùng lưu lại) — căn cứ: requirement R5 dòng Encoding.
- **D7 Kiểm sửa ngoài**: `stamp` là chuỗi mờ `"<mtime ns>:<size>"` do Rust tạo khi đọc/ghi; chỉ `Ctrl+S` (không `force`) so `expectedStamp` với file hiện tại: file mất → `conflict/deleted`, khác → `conflict/modified`. Thứ tự trong `writeFile`: mã hoá → kiểm xung đột → ghi (`std::fs::write`, không file tạm + rename để giữ ACL/hardlink). Save as và "Ghi đè" sau xung đột dùng `force: true` (hộp thoại native đã hỏi ghi đè) — căn cứ: requirement R5 dòng "File bị sửa bên ngoài".
- **D8 Kéo thả**: FE đặt `data-file-drop-target` + `data-drop-kind="sql"` trên gốc `AppShell` của `MainLayout` **chỉ khi** `mode === 'SQL'` (cả cửa sổ gồm header; ở S3 không có thuộc tính nên S3 giữ nguyên). Không đặt `data-tab-id` → `handleDrop` của bucket tự bỏ qua (submodule_uploader_drop.go:51-56), không sửa bucket. `main.go:150` đổi thành **một** listener gọi lần lượt `BucketHandler.FilesDropped` rồi `DbHandler.SqlFilesDropped` (không dựa vào việc Wails gọi nhiều listener cho cùng event, chưa xác minh được vì docs 403). Go lọc đuôi `.sql` (không phân biệt hoa thường), thư mục và file khác tính vào `skipped`, phát event `db:sql-files-dropped` `{paths, skipped}`. Overlay khi kéo qua dùng cùng kiểu `.dropZone` của S3 (viền 2px dashed indigo, nền indigo-light) — căn cứ: investigation 1.1(d), memory 2026-11-09 [wails].
- **D9 Go đặt trong package `db`** (không tạo module mới): tham số hoá loader `loadDll(name string, withInitCancel bool)`; `loadNative` = `s3b_db.dll` + 4 symbol + `s3b_init` như cũ; `loadFileNative` = `s3b_file.dll` + `s3b_call`/`s3b_free`, `cancel` không làm gì. Instance `submoduleNativeMng` thứ hai (nạp lười, `nextId` riêng) dùng lại `callNativeRaw`/`callNative`; submodule mới `submoduleSqlFileMng` có hàm map lỗi riêng (không dùng `failCall` vì `DBE009` ghi `s3b_db.dll`). Message mới nhóm `db` từ `DBE018`; hộp thoại lỗi dùng lại `DBE013`. Không timeout và không nhận ctx từ FE (DLL không huỷ được; ghi đã xong thì phải báo thành công): gọi `callNativeRaw`/`callNative` với `context.Background()` (xem D33) — căn cứ: investigation 10 điểm 2, go.md mục Output.
- **D10 Chuyển nguyên kết quả Rust**: `ReadSqlFile` trả raw theo mẫu `models/db/query_output.go` + `query_output_json.go` (`MarshalJSON`, `//go:build !wailsgen`); `SaveSqlFile`, `StatSqlFiles` nhỏ nên giải mã bằng `callNative[T]` — căn cứ: go.md mục Lệnh (tag `wailsgen`), rust.md mục Driver.
- **D11 Dấu chưa lưu là cờ** `file.dirty` trong `SqlTab` (không giữ bản sao nội dung đã lưu: file 10 MB sẽ tốn gấp đôi RAM): bật ở lần `setQuery` đầu tiên làm đổi nội dung, tắt khi mở/lưu/mở lại; sau khi lưu xong `dirty = (nội dung hiện tại !== nội dung đã gửi đi lưu)`. Cờ được lưu trong workspace. Undo về nội dung gốc vẫn tính là chưa lưu. Tab nháp (không file) không có cờ, tính theo nội dung (Q36=B, xem D26) — căn cứ: mục tiêu RAM của sprint, `setQuery` đồng bộ (SqlEditor.tsx:87-89).
- **D12 Hỏi 3 lựa chọn**: modal mới `frontend/src/pages/sql/modals/fileChoice/SqlFileChoiceModal.tsx` (`createMantineModal`, kết quả `'primary' | 'secondary' | 'cancel'`) dùng cho đóng tab chưa lưu (Lưu / Không lưu / Huỷ) và xung đột khi lưu (Ghi đè / Save as / Huỷ); `ConfirmModal` không đổi (16 nơi gọi). Mở lại với encoding khi tab chưa lưu và gợi ý Save as UTF-8 dùng `ConfirmModal` với mã mới `C000016`, `C000017` — căn cứ: investigation 10 điểm 5, frontend.md mục Modal.
- **D13 Phím tắt** bắt bằng `onKeyDown` trên `Paper` gốc của `SqlTabDetail` (phủ toolbar, editor, Find/Replace, kết quả; CodeMirror không bind `Mod-o/Mod-s` nên sự kiện nổi lên tới đây), `preventDefault`; không sửa keymap `SqlEditor`; tab `TableStructure` không có nút và phím file — căn cứ: investigation 1.1(e).
- **D14 Chống tab trùng**: so đường dẫn sau khi đổi `/` → `\` và chữ thường (NTFS không phân biệt hoa thường); có thì chỉ kích hoạt tab đó, không đọc file — căn cứ: mẫu `openTableTab` (sqlTabStore.ts:142-167).
- **D15 Giới hạn 100 tab SQL**: mở/thả khi tổng tab SQL không phải bảng đạt 100 thì bỏ qua các file còn lại và hiện toast cảnh báo số file bị bỏ — căn cứ: `maxTabs = 100` (submodule_tab_mng.go:15), vượt thì workspace không lưu được.
- **D16 Khôi phục workspace**: `SqlTabItem.file = {path, encoding, bom, eol, stamp, dirty}` (§11.4.2, D25); sau khi restore xong gọi **một** `StatSqlFiles` cho mọi tab có file; file không còn → toast cảnh báo liệt kê tên file, tab giữ nội dung và đường dẫn; `Ctrl+S` sau đó gặp `conflict/deleted` và hỏi như D7. Không có tab file thì không gọi (không nạp `s3b_file.dll` lúc khởi động) — căn cứ: requirement R5 dòng Workspace.
- **D17 Không chặn UNC**; Rust chỉ nhận file thường (`is_file`, nếu không → `notAFile`). Đường dẫn chỉ đến từ hộp thoại, thao tác thả hoặc `tabs.json` của app, không từ file người khác gửi (khác `isUnsafePath` của import profile) — căn cứ: investigation 10 điểm 14.
- **D18 Không hỏi khi thoát app**: workspace đã giữ nội dung và cờ chưa lưu; yêu cầu chỉ nói đóng tab; chưa có hook đóng cửa sổ đã xác minh — căn cứ: investigation 10 điểm 7.
- **D19 Hộp thoại**: Open lọc `SQL files` `*.sql`, chọn nhiều, sắp theo tên như `pickFiles`; Save lọc `*.sql`, tên mặc định là tên file của tab hoặc `query.sql` với tab chưa có file; Go thêm `.sql` khi đường dẫn chọn được không có đuôi. Lưu thành công không hiện toast (tên tab và dấu chưa lưu là phản hồi). Huỷ hộp thoại → body rỗng, `Result=true` — căn cứ: mẫu `chooseFile`, `chooseSavePath`, `pickFiles`, memory 2026-11-02 [wails].
- **D20 Nhãn tab file** = tên file (`TruncatedText`), vẫn có `StatusDot` khi đã chọn profile, dấu chưa lưu là chấm tròn sau tên, tooltip của tên là đường dẫn đầy đủ; tab không file giữ nhãn cũ và có thêm chấm chưa lưu khi D26 nói chưa lưu (Q36=B) — căn cứ: requirement "tên tab là tên file".
- **D21 Nạp lười**: `s3b_file.dll` chỉ nạp ở lời gọi file đầu tiên; `Module.Loaded()`/`memprobe` vẫn chỉ báo `s3b_db.dll` (không đổi kịch bản đo R1).
- **D22 Hiệu năng chấp nhận** (đưa vào rủi ro khi SẴN SÀNG): `onDocChange` tạo chuỗi cả tài liệu mỗi lần gõ và persistence `JSON.stringify` cả workspace mỗi 500 ms là hành vi cũ; với file 10 MB sẽ chậm thấy được. R5f không đổi hai đường này (ngoài phạm vi); verifier đo tay gõ phím trên file 10 MB và ghi số.
- **D23 Đóng gói**: `build:dll` theo dõi thêm `rust/crates/**`, sinh cả 2 DLL; `copy:dll` chép cả 2; NSIS thêm `-DARG_FILE_DLL` + `File "${ARG_FILE_DLL}"`; `e2e/server.mjs` chép thêm `s3b_file.dll`.
- **D24 Lệch quy ước cần người dùng cập nhật (luật 7, agent không tự sửa)**: `docs/conventions/rust.md` mục Cấu trúc (workspace 3 crate, `s3b_file.dll`), Hợp đồng FFI (`s3b_db` 4 hàm, `s3b_file` 2 hàm, phần chung ở `s3b_ffi`), Lệnh/Test (unit test của crate con ở `rust/crates/<crate>/tests/unit/`, `#[path]` tính từ `crates/<crate>/src/`); `docs/conventions/go.md` mục "Chọn Go hay Rust" (thao tác file nặng thêm method ở `s3b_file.dll`) và mục Cấu trúc (lớp gọi DLL trong `modules/db` nạp 2 DLL); `docs/ARCHITECTURE*.md` (7 ngôn ngữ), README/user guide (chưa có tài liệu chế độ SQL); `.claude/agents/rust-native.md`, `rust-tester.md` (mô tả chỉ nói `s3b_db.dll`); `DBE009` vẫn đúng vì chỉ cho `s3b_db.dll`.
- **D25 Kiểu xuống dòng (EOL)**: CodeMirror tách dòng theo `\r\n`, `\r`, `\n` và `doc.toString()` nối bằng `\n` (mặc định của `@codemirror/state` khi không đặt `EditorState.lineSeparator`; `SqlEditor` không đặt). Không xử lý thì lưu file CRLF sẽ đổi mọi dòng sang LF. Vì vậy Rust trả `content` đã chuẩn hoá về `\n` kèm `eol` (`"crlf"` nếu lần xuống dòng đầu tiên là `\r\n`, `"lf"` nếu là `\n` hoặc `\r` đơn, `"crlf"` nếu file không có xuống dòng); khi ghi đổi `\n` thành `eol`. Tab chưa có file ghi `crlf` (app chỉ build Windows, Notepad/SSMS mặc định CRLF). File lẫn CRLF/LF được ghi đồng nhất theo kiểu đầu tiên (rủi ro 50). Workspace lưu `eol` cùng file của tab — căn cứ: requirement "lưu giữ đúng encoding", "không ghi mất ký tự" (giữ nguyên định dạng file ngoài phần người dùng sửa).
- **D26 Định nghĩa "chưa lưu" (Q36=B)**, một hàm thuần `isTabUnsaved(tab, query)` dùng chung cho dấu trên tab và hỏi khi đóng:
  - Tab bảng (`table`): luôn `false` (giữ luồng `C000012` riêng của bảng).
  - Tab có `file`: bằng `file.dirty` (D11). Mở file, mở lại với encoding, lưu thành công: `dirty=false` (lưu xong mà người dùng đã gõ thêm trong lúc lưu thì `dirty=true`). Tab file khôi phục từ workspace giữ `dirty` đã lưu.
  - Tab nháp (không `file`): `/\S/.test(query)` (có ít nhất một ký tự không phải khoảng trắng). Tab rỗng hoặc chỉ có khoảng trắng: `false`, đóng ngay như cũ. Tab nháp khôi phục từ workspace có nội dung: **chưa lưu** (có dấu ngay khi mở app), vì tab nháp không có file để so. Tab nháp vừa Save as trở thành tab file `dirty=false`.
  - Chỉ hỏi ở action `closeTab` (nơi gọi: nút X của `TabStrip`). Không hỏi khi: đóng tab cuối (`canClose` chặn, không làm gì), ngắt kết nối, xoá profile, đóng database (`closeProfileTables` chỉ đóng tab bảng, không đụng tab SQL), `reset`, thoát app (D18).
  - Căn cứ: Q36=B; sqlTabStore.ts:51-53, 117-128, 169-207; DbProfiles.tsx:97-146.
- **D27 Toolbar tab SQL (Q35=A)**: thứ tự từ trái: `Open` | `Save` | nút `▼` mở menu (mục "Save as") | `Divider` dọc | Combobox profile | Combobox database (chỉ PG) | Connect | Execute | Cancel (khi chạy) | khoảng trống | nút encoding (sát phải). Nhóm file đặt đầu để không bị xê dịch khi nút Cancel hiện/ẩn và không đổi thứ tự tương đối của các nút cũ. Nút encoding là wrapper `components/buttons/Button` (variant `subtle`, size `xs`) làm `Menu.Target`; chữ là tên encoding (có BOM thì dùng key `encoding.withBom`); tab chưa có file hiện `UTF-8` và `disabled`. Tab `TableStructure` không có các nút này — căn cứ: Q35=A, SqlTabActionBar.tsx:44-90, frontend.md mục Component (wrapper Button nhận `ref` qua props nên làm `Menu.Target` được, Button.tsx:15-46).
- **D28 Menu "Mở lại với encoding" (Q37=A)**: `Menu.Label` + 9 mục theo thứ tự `UTF-8`, `UTF-16LE`, `UTF-16BE`, `Shift_JIS`, `EUC-JP`, `GBK`, `Big5`, `windows-1252`, `windows-1258`; encoding hiện tại không thuộc 9 thì thêm ở cuối; mục đang dùng có icon `Check`. Chọn mục bất kỳ (kể cả mục đang dùng) đọc lại file từ đĩa bằng encoding đó; tab đang chưa lưu thì hỏi `C000016` trước — căn cứ: Q37=A, requirement dòng Encoding.
- **D29 Chống bấm lặp**: `sqlTabStore.ts` giữ `Set<string>` cấp module (không phải state) các tab đang lưu/mở lại, và cờ `dialogOpen` cho Open; thao tác lặp trong lúc đang chạy bị bỏ qua im lặng (tránh hai lần lưu cùng `expectedStamp` tự sinh xung đột giả). `reset()` xoá cả hai — căn cứ: D7.
- **D30 Kéo thả, chi tiết**: Go chỉ kiểm đuôi `.sql` (không phân biệt hoa thường), không đọc đĩa; mục khác (kể cả thư mục) tính vào `skipped`; thư mục tên `x.sql` lọt qua sẽ bị Rust báo `notAFile` → `DBE021`. Đường dẫn sắp theo tên file chữ thường rồi theo đường dẫn (cùng quy tắc `pickFiles`, submodule_uploader_drop.go:94-100). FE chỉ đăng ký listener sau khi `tabsReady` (thả trước đó bị bỏ qua, tránh `restoreTabs` ghi đè tab vừa mở) — căn cứ: SqlWorkspace.tsx:15-37.
- **D31 10 MB = 10 485 760 byte** (MiB, khớp cách hiển thị KiB/MiB từ sprint-17); Rust kiểm `metadata.len()` trước khi đọc, chỉ áp cho `readFile` — căn cứ: requirement "File lớn hơn 10 MB".
- **D32 Luồng file của FE nằm trong `sqlTabStore.ts`** (action `openFiles`, `openFilesDialog`, `saveTab`, `reopenTab`, `checkMissingFiles`), vì `closeTab` phải gọi `saveTab` và store đã là nơi gọi `ConfirmModal`/`CloseDbTab`; util mới `pages/sql/utils/sqlFile.ts` chỉ chứa hàm thuần (không import store) để không có vòng import — căn cứ: sqlTabStore.ts:1-7, 63-128.
- **D33 Go gọi `s3b_file.dll` bằng `context.Background()`**, handler file không nhận `ctx` (mẫu `ChooseDbFile`, db_handler.go:41-44): DLL không có `s3b_cancel`, file ≤ 10 MB, hộp thoại chặn tới khi đóng. Lỗi map bằng hàm `fileFail` riêng (không `failCall`) — căn cứ: submodule_native_mng.go:119-178, 247-277.

### 11.4 Hợp đồng giữa các lớp
#### 11.4.1 Rust (`s3b_file.dll`) ↔ Go
- Export: chỉ `s3b_call(req_ptr, req_len, out_ptr*, out_len*) -> i32` và `s3b_free(ptr, len)`, cùng chữ ký C và mã trả về (`0` OK, `1` con trỏ null, `-1` panic) với `s3b_db.dll`. Không có `s3b_init`, `s3b_cancel`. Gói tin như `s3b_db`: request `{"id":<u64>,"method":"...","params":{...}}`; response `{"ok":true,"result":<json>}` hoặc `{"ok":false,"error":{"code":"...","message":"..."}}`. `message` không chứa nội dung file.
- **`readFile`**
  - params: `{"path":"C:\\sql\\a.sql"}` (tự dò) hoặc `{"path":"C:\\sql\\a.sql","encoding":"Shift_JIS"}` (mở lại với encoding; nhãn theo `Encoding::for_label`, không phân biệt hoa thường).
  - result: `{"content":"SELECT 1;\nSELECT 2;\n","encoding":"Shift_JIS","bom":false,"eol":"crlf","malformed":false,"stamp":"1764567890123456789:1234"}`.
  - Quy tắc: `metadata` lỗi NotFound → `fileNotFound`; PermissionDenied → `accessDenied`; không phải file thường → `notAFile`; `len > 10485760` → `fileTooLarge` (không đọc nội dung); lỗi đọc khác → `ioError`; `encoding` lạ → `invalidRequest`. Tự dò: BOM (`Encoding::for_bom`) → UTF-8 hợp lệ không BOM → `chardetng` trên cửa sổ tối đa 1 MiB theo D6 (Q38=A: `feed(&bytes[start..end], end == bytes.len())`, `guess(None, false)`); giải mã luôn trên **cả** file. Đọc bằng `take(10485761)`: đọc được hơn 10485760 byte (file bị ghi thêm sau `metadata`) → `fileTooLarge`. Encoding chỉ định: bỏ BOM nếu đầu file đúng BOM của encoding đó (`bom=true`), không thì `bom=false`. Giải mã `decode_without_bom_handling`; có byte lỗi → `malformed=true` (vẫn trả nội dung có U+FFFD). `content` bỏ BOM, đổi `\r\n` và `\r` đơn thành `\n`; `eol` theo D25. `encoding` là `Encoding::name()`. `stamp` là chuỗi mờ `"<mtime nanosecond kể từ UNIX epoch>:<kích thước byte>"`, Go/FE chỉ lưu và gửi lại.
- **`writeFile`**
  - params: `{"path":"C:\\sql\\a.sql","content":"SELECT 1;\n","encoding":"UTF-8","bom":false,"eol":"crlf","expectedStamp":"1764567890123456789:1234","force":false}`; `expectedStamp` có thể vắng; `force` vắng = `false`.
  - result (một trong ba):
    - `{"status":"saved","stamp":"1764567999000000000:1240"}`
    - `{"status":"conflict","reason":"modified"}` hoặc `{"status":"conflict","reason":"deleted"}`
    - `{"status":"unmappable","char":"😀","line":12}`
  - Trình tự: kiểm `encoding` (`for_label` không ra → `invalidRequest`; encoding có `output_encoding() != chính nó` mà không phải UTF-16LE/BE → `invalidRequest`) → chuẩn hoá `\r\n`/`\r` về `\n` rồi đổi `\n` thành `\r\n` khi `eol="crlf"` → mã hoá (UTF-8: bytes; UTF-16LE/BE: tự ghép từ `encode_utf16`; còn lại `Encoder::encode_from_utf8_without_replacement`) → gặp ký tự không mã hoá được thì trả `unmappable` (`char` là ký tự đó, `line` = số `\n` đứng trước nó trong `content` nhận vào + 1) và **không chạm đĩa** → nếu `force=false` và có `expectedStamp`: file không còn → `conflict/deleted`, stamp hiện tại khác → `conflict/modified` → thêm BOM khi `bom=true` (UTF-8 `EF BB BF`, UTF-16LE `FF FE`, UTF-16BE `FE FF`; encoding khác bỏ qua `bom`) → `std::fs::write` → đọc lại `metadata` lấy `stamp` → `saved`. Lỗi ghi: NotFound (thư mục cha không còn) → `fileNotFound`; PermissionDenied → `accessDenied`; đường dẫn là thư mục → `notAFile`; khác → `ioError`.
- **`statFiles`**
  - params: `{"paths":["C:\\sql\\a.sql","C:\\sql\\b.sql"]}`
  - result: `{"files":[{"path":"C:\\sql\\a.sql","exists":true},{"path":"C:\\sql\\b.sql","exists":false}]}` (cùng thứ tự; `exists` = `metadata` đọc được và là file thường; không báo lỗi theo từng đường dẫn).
- Mã lỗi Rust và message Go:

| Mã Rust | Nghĩa | Message Go |
|---|---|---|
| `fileNotFound` | file (hoặc thư mục cha khi ghi) không tồn tại | `DBE018` |
| `accessDenied` | không có quyền | `DBE019` |
| `fileTooLarge` | > 10 485 760 byte (chỉ `readFile`) | `DBE020` |
| `notAFile`, `ioError`, `invalidRequest`, `internal`, mã khác | lỗi đọc/ghi khác, request sai, panic | `DBE021` |
| (Go) `loadError` | không nạp được `s3b_file.dll` | `DBE022` |

  Params của message: `{"name": filepath.Base(path)}` (`StatSqlFiles`: `name` rỗng, FE không hiện message).

#### 11.4.2 Go ↔ Frontend
- Handler `DbHandler` (`internal/handlers/db_handler.go`), binding `@wails/S3Browser/internal/handlers/dbhandler`:

| Method Go | Binding TS | Body | Ghi chú |
|---|---|---|---|
| `ChooseSqlFiles() models.Output[[]string]` | `ChooseSqlFiles()` | đường dẫn đã sắp theo tên; huỷ → `Body=nil`, `Result=true` | lọc `SQL files` `*.sql`, chọn nhiều; lỗi hộp thoại `DBE013` |
| `ChooseSqlSavePath(input models.ChooseSqlSavePathInput) models.Output[string]` | `ChooseSqlSavePath(input)` | đường dẫn; huỷ → `""`, `Result=true` | lọc `*.sql`, tên mặc định `input.FileName`; đường dẫn không có đuôi thì thêm `.sql`; lỗi `DBE013` |
| `ReadSqlFile(input models.ReadSqlFileInput) models.Output[models.ReadSqlFileOutput]` | `ReadSqlFile(input)` | chuyển nguyên `result` của `readFile` | lỗi theo 11.4.1 |
| `SaveSqlFile(input models.SaveSqlFileInput) models.Output[models.SaveSqlFileOutput]` | `SaveSqlFile(input)` | `writeFile` đã decode | `conflict`/`unmappable` là `Result=true` |
| `StatSqlFiles(input models.StatSqlFilesInput) models.Output[models.StatSqlFilesOutput]` | `StatSqlFiles(input)` | `statFiles` đã decode | FE gọi với `showMessage:false` |
| `SqlFilesDropped(event *application.WindowEvent)` (`//wails:ignore`) | không có | — | listener thả file, phát event bên dưới |

- Model mới (package `models/db`, re-export ở `models/alias.go`; TS ở `@wails/S3Browser/models/db`):

| Struct | Field (Go → json) |
|---|---|
| `ChooseSqlSavePathInput` | `FileName string` → `fileName` |
| `ReadSqlFileInput` | `Path string` → `path`; `Encoding string` → `encoding,omitempty` (rỗng = tự dò) |
| `ReadSqlFileOutput` | `Content string` → `content`; `Encoding string` → `encoding`; `Bom bool` → `bom`; `Eol string` → `eol`; `Malformed bool` → `malformed`; `Stamp string` → `stamp`; field không export `raw json.RawMessage`; method `WithRaw`; `MarshalJSON` trong file `//go:build !wailsgen` (mẫu `query_output_json.go`) |
| `SaveSqlFileInput` | `Path` → `path`; `Content` → `content`; `Encoding` → `encoding`; `Bom bool` → `bom`; `Eol` → `eol`; `ExpectedStamp string` → `expectedStamp,omitempty`; `Force bool` → `force` |
| `SaveSqlFileOutput` | `Status string` → `status`; `Stamp string` → `stamp,omitempty`; `Reason string` → `reason,omitempty`; `Char string` → `char,omitempty`; `Line int` → `line,omitempty` |
| `StatSqlFilesInput` | `Paths []string` → `paths` |
| `SqlFileStat` | `Path string` → `path`; `Exists bool` → `exists` |
| `StatSqlFilesOutput` | `Files []SqlFileStat` → `files` |
| `SqlFilesDroppedOutput` | `Paths []string` → `paths`; `Skipped int` → `skipped` |

- Event: `db:sql-files-dropped` (hằng `EventSqlFilesDropped` trong file mới `internal/modules/db/events.go`, `application.RegisterEvent[models.SqlFilesDroppedOutput]` trong `init()`), payload `SqlFilesDroppedOutput`. Chỉ phát khi phần tử nhận thả có `data-drop-kind="sql"` và (`len(paths) > 0` hoặc `skipped > 0`).
- Workspace (package `models/setting`, TS `@wails/S3Browser/models/setting`): struct mới `SqlTabFile { Path string json:"path"; Encoding string json:"encoding"; Bom bool json:"bom"; Eol string json:"eol"; Stamp string json:"stamp"; Dirty bool json:"dirty" }`; `SqlTabItem` thêm `File *SqlTabFile json:"file,omitempty"`; re-export `SqlTabFile` ở `models/alias.go`. `validateTabState` thêm: `File != nil && File.Path == ""` → lỗi `SQL tab %q has an empty file path`.
- Vùng thả (FE → Go qua thuộc tính DOM): gốc `AppShell` của `MainLayout` có `data-file-drop-target=""` và `data-drop-kind="sql"` **chỉ khi** `mode === 'SQL'`; không có `data-tab-id`.

#### 11.4.3 Message code mới (nhóm `db`, `cnst.Db`)
| Mã | Loại | Nội dung en | Params |
|---|---|---|---|
| DBE018 | Error | File [{name}] does not exist. | `name` |
| DBE019 | Error | Access to file [{name}] was denied. | `name` |
| DBE020 | Error | File [{name}] is larger than 10 MB and cannot be opened. | `name` |
| DBE021 | Error | Cannot read or write file [{name}]. | `name` |
| DBE022 | Error | The file engine (s3b_file.dll) could not be loaded. | — |

#### 11.4.4 Key i18n mới
| Namespace | Key | en | Placeholder |
|---|---|---|---|
| `sqlTab` | `tooltip.openFile` | Open SQL file (Ctrl+O) | — |
| `sqlTab` | `tooltip.saveFile` | Save (Ctrl+S) | — |
| `sqlTab` | `tooltip.saveMenu` | More save options | — |
| `sqlTab` | `menu.saveAs` | Save as (Ctrl+Shift+S) | — |
| `sqlTab` | `encoding.reopenWith` | Reopen with encoding | — |
| `sqlTab` | `encoding.withBom` | {{encoding}} with BOM | `encoding` |
| `sqlTab` | `encoding.ariaLabel` | Encoding: {{encoding}} | `encoding` |
| `sqlTab` | `title.unsaved` | Unsaved changes | — |
| `sqlTab` | `fileChoice.closeMessage` | Do you want to save the changes to {{name}} before closing? | `name` |
| `sqlTab` | `fileChoice.modifiedMessage` | {{name}} was changed by another program after it was opened or last saved. Overwrite it? | `name` |
| `sqlTab` | `fileChoice.deletedMessage` | {{name}} was deleted or moved after it was opened or last saved. Save it to the same path again? | `name` |
| `sqlTab` | `fileChoice.save` | Save | — |
| `sqlTab` | `fileChoice.dontSave` | Don't save | — |
| `sqlTab` | `fileChoice.overwrite` | Overwrite | — |
| `sqlTab` | `fileChoice.saveHere` | Save to same path | — |
| `sqlTab` | `fileChoice.saveAs` | Save as | — |
| `sqlTab` | `toast.skippedFiles` | {{count}} dropped item(s) were skipped because they are not .sql files. | `count` |
| `sqlTab` | `toast.tooManyTabs` | At most {{max}} SQL tabs can be open. {{count}} file(s) were not opened. | `max`, `count` |
| `sqlTab` | `toast.malformed` | {{name}} contains bytes that are not valid {{encoding}}. If the text looks wrong, use Reopen with encoding. | `name`, `encoding` |
| `sqlTab` | `toast.filesMissing` | {{count}} file(s) no longer exist. Their tabs keep the last content: {{names}} | `count`, `names` |
| `confirmModal` | `confirmCode.C000016` | File [{name}] has unsaved changes. Discard them and reopen it with {encoding}? | `name`, `encoding` |
| `confirmModal` | `confirmCode.C000017` | Character [{char}] on line {line} cannot be saved in {encoding}. Save as a new file in UTF-8 instead? | `char`, `line`, `encoding` |
| `ipcMessage` | `db.DBE018`–`db.DBE022` | như 11.4.3 | như 11.4.3 |

Tiêu đề modal 3 lựa chọn dùng lại `confirmModal:title.warning`, nút Huỷ dùng `common:button.cancel`. Tên encoding và danh sách 9 encoding là định danh kỹ thuật, không dịch.

#### 11.4.5 Migration / query
- Không có (không chạm SQLite của app, không `sqlc`). `tabs.json` thêm `file` theo 11.4.2, JSON cũ không có `file` vẫn đọc được (`omitempty`, con trỏ `nil`).

### 11.5 Branch
| Branch | Yêu cầu | Task | RG | File plan |
|---|---|---|---|---|
| SP-20/sql_file_native | R5f | N5, N6, B11 | RG-N5-01..05, RG-B11-01 | [plan/sql_file_native.md](plan/sql_file_native.md) |
| SP-20/sql_file_io | R5f | B12, B13, B14, F10, F11, F12, F13, F14, F15 | RG-B12-01..02, RG-B13-01..02, RG-B14-01..02, RG-F11-01..11, RG-F13-01..02, RG-F14-01, RG-F15-01..04 | [plan/sql_file_io.md](plan/sql_file_io.md) |

Tên đã kiểm `git ls-remote --heads origin 'SP-20/*'` (2026-12-01): chưa có trên remote. Branch IO không phụ thuộc code Rust lúc build/test tự động (Go nạp DLL lúc chạy, test Go dùng `nativeCaller` giả); chỉ test tay và e2e cần `s3b_file.dll` của branch N (build từ `SP-20/release` sau khi PR N merge, hoặc build từ branch N trên máy).

### 11.6 Thứ tự thực hiện
1. `SP-20/sql_file_native`: tách từ `origin/SP-20/release` → N5 → rust-tester (RT-N5, RG-N5) → N6 → rust-tester (RT-N6) → B11 (`go-backend`, chỉ Taskfile/NSIS, không sinh bindings, không go-tester vì không có code Go) → verifier → code-reviewer → commit, push, PR vào `SP-20/release`.
2. `SP-20/sql_file_io`: tách từ `origin/SP-20/release` khi branch 1 đã có PR → B12 → B13 → B14 → `go tool wails3 generate bindings -f "-tags=wailsgen" -clean=true -ts` (skill `wails3-bindings`) → go-tester (test tạm, xoá sau khi chạy) → F10 → F12 → F11 → F13 → F14 → F15 → react-tester → verifier → code-reviewer → commit, push, PR vào `SP-20/release`.

### 11.7 Rủi ro
| # | Rủi ro | Mức độ | Cách giảm thiểu |
|---|---|---|---|
| 50 | File lẫn CRLF và LF bị ghi đồng nhất theo kiểu xuống dòng đầu tiên; file có `\r` đơn (Mac cũ) được ghi thành LF | low | D25; ghi trong tiêu chí test tay; không có yêu cầu giữ lẫn |
| 51 | Hộp thoại Save của Wails có hỏi ghi đè khi chọn file đã có hay không **chưa xác minh** (docs 403, memory "lưu đè chưa test tay"); Save as dùng `force=true` nên nếu Wails không hỏi thì ghi đè im lặng | medium | Test tay bắt buộc trong tiêu chí xong branch IO; nếu Wails không hỏi thì `react-frontend`/verifier báo planner (hướng dự phòng: FE gọi `StatSqlFiles` và hỏi trước khi ghi) |
| 52 | `AddFilter("*.sql")` và chọn nhiều file của hộp thoại Open trên Windows thật chưa xác minh | low | Test tay; mẫu `pickPaths` đã chạy ở S3 |
| 53 | Thả file lên header (vùng `--wails-draggable: drag`) và overlay `::after` của gốc `AppShell` chưa xác minh trên WebView2 | medium | Test tay thả lên header, navbar, editor, vùng kết quả; header không nhận thả thì báo planner, không tự đổi |
| 54 | File 10 MB: gõ phím chậm vì `onDocChange` tạo chuỗi cả tài liệu và workspace `JSON.stringify` mỗi 500 ms (hành vi cũ, D22) | medium | Ngoài phạm vi; verifier đo tay thời gian mở file 10 MB và cảm nhận gõ, ghi số vào log; đề xuất sprint sau nếu chậm |
| 55 | `chardetng` có thể nhầm windows-1258 với windows-1252 và các encoding gần nhau (chưa xác minh) | low | Menu "Mở lại với encoding" (D28); toast `malformed` khi có byte lỗi; RT-N6 ghi kết quả dò mẫu tiếng Việt |
| 56 | Q36=B đổi hành vi cũ: tab nháp có nội dung (kể cả khôi phục từ workspace) có dấu và hỏi khi đóng; test cũ đóng tab nháp có nội dung phải sửa | medium | D26; danh sách "Test cũ được phép sửa theo plan" trong `plan/sql_file_io.md`; RG-F11-01..04 giữ các đường không hỏi |
| 57 | Tách `s3b_ffi` và đổi `Cargo.toml` thành workspace làm hỏng build/test `s3b_db`, CI `quality.yml`, `rust-cache` | medium | Re-export giữ nguyên đường dẫn `s3b_db::protocol::*`, `s3b_db::ffi::*`; RG-N5-01..05; verifier chạy đủ `cargo test` có Docker với `S3B_REQUIRE_DB=1` và clippy |
| 58 | **R5f có 12 task** (vượt khoảng 10) | medium | Đã chia 2 branch tuần tự; nếu cần giảm tải có thể dời F15 (kéo thả) sang sprint sau, khi đó không đạt tiêu chí "Kéo thả" của R5 |
| 59 | Bấm Save/Ctrl+S lặp hoặc mở lại trong lúc đang lưu sinh xung đột giả | low | D29 |
| 60 | Save as vào đường dẫn đang mở ở tab khác tạo hai tab cùng file (chống trùng D14 chỉ áp cho Open/thả) | low | Chấp nhận; ghi ở checklist review; mở lại sau đó chuyển tới tab đầu tiên có đường dẫn đó |
| 61 | Thả file khi chunk SQL chưa tải xong hoặc trước `tabsReady` bị bỏ qua im lặng | low | D30; chỉ xảy ra trong vài trăm ms đầu |
| 62 | Thêm DLL thứ hai: build dev lỗi "file in use" khi app dev đang chạy (memory 2026-11-17), NSIS/portable thiếu `s3b_file.dll` | low | B11 sửa `copy:dll` chép cả hai, thông báo nêu cả hai tên; RG-B11-01; test tay bản portable và installer |

### 11.8 Tiêu chí hoàn thành (R5f)
- [ ] `cargo test` (cả workspace, có Docker, `S3B_REQUIRE_DB=1`) và `cargo clippy --target x86_64-pc-windows-msvc --all-targets -- -D warnings` qua; mọi RG-N5 pass.
- [ ] `task common:build:dll` sinh `s3b_db.dll` và `s3b_file.dll`; bản build, portable và installer NSIS có cả hai DLL cạnh exe.
- [ ] Unit test FE đạt Branches (C1) và Lines ≥ 95% cho từng file FE đã đổi; mọi RG pass; test Go tạm (B12–B14) qua rồi xoá.
- [ ] Bấm Open hoặc `Ctrl+O` → hộp thoại lọc `*.sql`, chọn 3 file → 3 tab mới, tên tab là tên file, chưa gắn profile, nội dung đúng; chọn lại 1 file đã mở → chỉ chuyển tới tab đó.
- [ ] Mở file 11 MB → toast `DBE020`, không tạo tab; file không có quyền → `DBE019`.
- [ ] Mở file Shift_JIS, GBK, Big5, EUC-JP, windows-1252, windows-1258, UTF-16LE/BE có BOM, UTF-8 có/không BOM → nút encoding hiện đúng tên (dò sai thì "Mở lại với" đúng encoding cho nội dung đúng); sửa rồi `Ctrl+S` → file giữ encoding, BOM và kiểu xuống dòng (so byte bằng công cụ ngoài).
- [ ] Tab Shift_JIS gõ ký tự emoji rồi `Ctrl+S` → hỏi `C000017`, file trên đĩa không đổi; chọn OK → Save as UTF-8.
- [ ] Sửa file bằng Notepad rồi `Ctrl+S` trong app → modal Ghi đè / Save as / Huỷ; xoá file rồi `Ctrl+S` → modal "Save to same path" / Save as / Huỷ.
- [ ] Tab nháp có nội dung và tab file đã sửa có chấm chưa lưu; đóng → modal Lưu / Không lưu / Huỷ; tab nháp rỗng đóng ngay; ngắt kết nối/xoá profile không hỏi.
- [ ] Ở chế độ SQL thả 2 `.sql` + 1 `.txt` + 1 thư mục → 2 tab mới, toast bỏ qua 2 mục; ở chế độ S3 thả file vào danh sách object vẫn upload như cũ.
- [ ] Mở app lại → tab file giữ đường dẫn, encoding, nội dung; file đã bị xoá → toast `toast.filesMissing`, tab giữ nội dung.
- [ ] Mở file `.sql` trong phiên chưa vào Connect → `s3b_db.dll` chưa được nạp (log `memprobe` `nativeLoaded=false` hoặc Process Explorer).
- [ ] Chuỗi mới đủ 7 ngôn ngữ; toolbar, nhãn tab, modal đúng ở small/medium/large.

### 11.9 Lệch `CLAUDE.md` / `docs/conventions/` cần người dùng cập nhật
- Như D24. Thêm: `docs/conventions/rust.md` mục Hợp đồng FFI nên ghi `s3b_file.dll` chỉ có 2 hàm (`s3b_call`, `s3b_free`) và Go loader nạp theo tập symbol; mục Test nên ghi đường dẫn unit test của crate con `rust/crates/<crate>/tests/unit/` (đã dùng trong plan này).

## 10. Lịch sử thay đổi
- 2026-11-29: thêm R5 (= R4 của `requirement.md`, PostgreSQL thật + cây mọi database kiểu Navicat) theo yêu cầu orchestrator, áp các quyết định người dùng đã chốt cùng ngày. Mã mới: N3, N4, B8, B9, B10, F4–F9, RG-N3-01..03, RG-N4-01, RG-B8-01, RG-B9-01..06, RG-B10-01, RG-F4-01..03, RG-F5-01, RG-F6-01..02, RG-F7-01..02, RG-F8-01..03, RG-F9-01..02, Rủi ro 39–49, message `DBE016`, `DBE017`, confirm `C000015`, branch `SP-20/postgres_navicat_tree`. Không đổi nội dung R1–R4 cũ; mục 1 và mục 5 chỉ thêm một dòng trỏ tới mục 9.
- 2026-12-01: thêm mục 11 cho **R5f** (= R5 của `requirement.md`, file `.sql`), Pha 1: tóm tắt, hiện trạng, bảng tác động, chọn Go/Rust, câu hỏi Q35–Q37, quyết định D1–D24. Trạng thái R5f: CHỜ TRẢ LỜI; chưa có task/branch/RG. Không đổi mục 1–10 cũ.
- 2026-12-01 (lần 2): áp trả lời Q35=A, Q36=B, Q37=A của người dùng. Sửa D5 (thêm `eol`, `line`), D6, D9, D11, D20; thêm D25–D33, mục 11.4–11.9 (hợp đồng, branch, thứ tự, rủi ro 50–62, tiêu chí, lệch quy ước); sửa số dòng `SqlTabActionBar` (8-24, 44-90) theo code hiện tại. Tạo `plan/sql_file_native.md` (N5, N6, B11, RG-N5-01..05, RG-B11-01) và `plan/sql_file_io.md` (B12–B14, F10–F15, RG-B12..F15). Message `DBE018`–`DBE022`, confirm `C000016`–`C000017`, event `db:sql-files-dropped`. Trạng thái R5f: SẴN SÀNG. Thêm dòng trạng thái R5f ở đầu file và dòng ở mục 5.
- 2026-12-01 (lần 3): review vòng 1 `SP-20/sql_file_native` (`logs/sql_file_native/005-code-reviewer.md` P1, B1, Q1, Q2, C1; `004-verifier.md`). Người dùng chọn Q38=A: sửa D6 và §11.4.1 (cửa sổ dò 1 MiB, đọc bằng `take`), mục tiêu `readFile` 10 MB tự dò 300 → 200 ms. `plan/sql_file_native.md`: N6 (bước 6, 7, thêm bước 10), case mới N6 (cửa sổ dò, đổi tên test Q2, perf), RG-B11-01, B11 bước 5/tiêu chí xong, Checklist verifier (`windows:build` thay `common:build:dll`; không xoá file trong `build/bin`).
- 2026-12-01 (lần 3): ghi `plan/sql_file_io.md` (B12–B14, F10–F15, RG-B12-01..02, RG-B13-01..02, RG-B14-01..02, RG-F11-01..11, RG-F13-01..02, RG-F14-01, RG-F15-01..04); D16 thêm `eol`; mục 11.5 thêm RG-F11-11 (đóng nhiều tab liên tiếp).
