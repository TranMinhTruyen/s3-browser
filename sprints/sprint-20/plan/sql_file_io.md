# Plan SP-20/sql_file_io (R5f)

- Yêu cầu: R5f (= R5 của `requirement.md`): Go (hộp thoại, nạp `s3b_file.dll` lười, chuyển kết quả, nhận thả file, workspace nhớ file) và FE (nút/phím Open, Save, Save as, encoding, dấu chưa lưu, hỏi khi đóng, kéo thả, kiểm file còn không khi mở app).
- Hợp đồng dùng: `plan.md` §11.4.1 (JSON `s3b_file`, bảng mã lỗi → message), §11.4.2 (API Go ↔ FE, model, event, workspace, vùng thả), §11.4.3 (message `DBE018`–`DBE022`), §11.4.4 (key i18n). Không chép lại.
- Quyết định liên quan: `plan.md` §11.3 D8–D22, D25–D33. Câu trả lời: Q35=A, Q36=B, Q37=A.
- Tách từ `origin/SP-20/release` sau khi PR `SP-20/sql_file_native` đã tạo. Code ở branch này không cần code Rust để build/test tự động; test tay cần `s3b_file.dll` build từ branch native (hoặc từ `SP-20/release` sau khi PR native merge), chép cạnh exe bằng `go tool wails3 task common:build:dll`.
- Thứ tự: B12 → B13 → B14 → sinh bindings → go-tester → F10 → F12 → F11 → F13 → F14 → F15 → react-tester.

## Task native (rust-native)
Không có.

## Task backend (go-backend)

### B12: Loader nạp DLL theo tên và tập symbol (R5f)
- **Mục tiêu**: cho phép nạp `s3b_file.dll` (chỉ `s3b_call`, `s3b_free`) bằng cùng loader của `s3b_db.dll` mà không đổi cách nạp `s3b_db.dll` (R5f dòng "Chia lớp", D9).
- **File**:
  - `internal/modules/db/native_windows.go` (sửa)
  - `internal/modules/db/native_other.go` (sửa)
- **Bước thực hiện**:
  1. `native_windows.go`: giữ `const dllName = "s3b_db.dll"`, thêm `const fileDllName = "s3b_file.dll"` (comment: thư viện đọc/ghi file `.sql`, không có `s3b_init`/`s3b_cancel`). Sửa comment `nativeCaller` và `nativeLib` thành "thư viện native" (không ghi riêng `s3b_db`).
  2. Tách thân `loadNative` thành `func loadDll(name string, withInitCancel bool) (nativeCaller, error)`: đường dẫn `filepath.Join(filepath.Dir(exe), name)`, cờ `LoadLibraryEx` giữ nguyên; lỗi `fmt.Errorf("load %s: %w", name, err)`. Tập symbol: luôn `s3b_call` → `lib.callProc`, `s3b_free` → `lib.freeProc`; `withInitCancel=true` thêm `s3b_init` → `initProc`, `s3b_cancel` → `lib.cancelProc`. Thiếu symbol → `FreeLibrary`, `fmt.Errorf("find %s in %s: %w", sym, name, err)`. Chỉ khi `withInitCancel` mới gọi `s3b_init` (khác 0 → `FreeLibrary`, `fmt.Errorf("s3b_init failed: %d", ...)` như cũ).
  3. `func loadNative() (nativeCaller, error) { return loadDll(dllName, true) }` (giữ tên và comment cũ); thêm `func loadFileNative() (nativeCaller, error) { return loadDll(fileDllName, false) }`.
  4. `(*nativeLib).cancel`: `if l.cancelProc == 0 { return }` trước `SyscallN` (comment: `s3b_file.dll` không có `s3b_cancel`).
  5. `native_other.go`: thêm `func loadFileNative() (nativeCaller, error)` trả `errors.New("the native file library is only available on Windows")`.
- **Dùng lại**: thân `loadNative`, `nativeLib.call` (native_windows.go:32-77) giữ nguyên logic.
- **Hiệu năng**: không chạm đường nóng (chỉ chạy một lần mỗi DLL).
- **Hành vi cũ phải giữ**: `s3b_db.dll` vẫn nạp từ thư mục exe, bắt buộc đủ 4 symbol, gọi `s3b_init` một lần; `cancel` của `s3b_db` vẫn gọi `s3b_cancel` — RG-B12-01, RG-B12-02.
- **Không được làm**: không đổi `nativeLib.call`, `submoduleNativeMng`, `callNativeRaw`, `callNative`, `failCall`; không thêm cgo.
- **Phụ thuộc**: không.
- **Tiêu chí xong**: `go build ./...` và `GOOS=linux go vet ./internal/modules/db/` qua; app dev Connect SQLite và Execute chạy như trước.

### B13: Submodule file `.sql`, handler, model, event, listener thả file (R5f)
- **Mục tiêu**: API Go ↔ FE cho Open/Save/Save as/đọc lại/kiểm file và event thả `.sql`, đúng `plan.md` §11.4.2–11.4.3 (R5f dòng Open, Save, Kéo thả, Encoding, Chia lớp).
- **File**:
  - `models/db/sql_file_input.go` (tạo)
  - `models/db/sql_file_output.go` (tạo)
  - `models/db/sql_file_output_json.go` (tạo)
  - `models/alias.go` (sửa)
  - `internal/modules/db/events.go` (tạo)
  - `internal/modules/db/submodule_sql_file_mng.go` (tạo)
  - `internal/modules/db/module.go` (sửa)
  - `internal/handlers/db_handler.go` (sửa)
  - `main.go` (sửa)
- **Bước thực hiện**:
  1. `models/db/sql_file_input.go`: `ChooseSqlSavePathInput`, `ReadSqlFileInput`, `SaveSqlFileInput`, `StatSqlFilesInput` đúng field/json tag ở §11.4.2; mỗi struct và field có comment tiếng Việt.
  2. `models/db/sql_file_output.go`: `ReadSqlFileOutput` (6 field có tag + `raw json.RawMessage` không export, comment như `StatementResult.raw` ở query_output.go:35), method `func (o ReadSqlFileOutput) WithRaw(raw json.RawMessage) ReadSqlFileOutput` (mẫu query_output.go:38-42); `SaveSqlFileOutput`, `SqlFileStat`, `StatSqlFilesOutput`, `SqlFilesDroppedOutput` đúng §11.4.2.
  3. `models/db/sql_file_output_json.go`: `//go:build !wailsgen`, `type readSqlFileOutputPlain ReadSqlFileOutput`, `func (o ReadSqlFileOutput) MarshalJSON() ([]byte, error)`: `raw != nil` → trả `raw`; không thì `json.Marshal(readSqlFileOutputPlain(o))` (mẫu query_output_json.go).
  4. `models/alias.go`: re-export 9 kiểu mới (`ChooseSqlSavePathInput`, `ReadSqlFileInput`, `ReadSqlFileOutput`, `SaveSqlFileInput`, `SaveSqlFileOutput`, `StatSqlFilesInput`, `SqlFileStat`, `StatSqlFilesOutput`, `SqlFilesDroppedOutput`) trong khối của `db`, mỗi dòng comment `// X tái xuất db.X.`.
  5. `internal/modules/db/module.go`:
     - Thêm `DBE018`–`DBE022` sau `DBE017`, comment là nội dung tiếng Việt tương ứng §11.4.3 (ví dụ `// DBE018 - File [{name}] không tồn tại.`).
     - `Module` thêm field `sqlFileMng *submoduleSqlFileMng`.
     - `NewModule`: sau `native := ...` thêm `fileNative := newSubmoduleNativeMng(logger.With("dll", fileDllName), loadFileNative)`; khởi tạo `sqlFileMng: newSubmoduleSqlFileMng(app, logger, fileNative)`. `nativeMng` và `Loaded()` giữ nguyên (chỉ báo `s3b_db.dll`, D21). Sửa comment `NewModule`: hai thư viện native đều nạp lười.
     - Thêm 6 method public, mỗi method một dòng gọi submodule, comment tiếng Việt: `ChooseSqlFiles() models.Output[[]string]`, `ChooseSqlSavePath(input models.ChooseSqlSavePathInput) models.Output[string]`, `ReadSqlFile(input models.ReadSqlFileInput) models.Output[models.ReadSqlFileOutput]`, `SaveSqlFile(input models.SaveSqlFileInput) models.Output[models.SaveSqlFileOutput]`, `StatSqlFiles(input models.StatSqlFilesInput) models.Output[models.StatSqlFilesOutput]`, `HandleSqlFilesDropped(event *application.WindowEvent)`.
  6. `internal/modules/db/events.go` (package `db`): `const EventSqlFilesDropped = "db:sql-files-dropped"` (comment: phát khi thả file vào cửa sổ ở chế độ SQL; payload `SqlFilesDroppedOutput`); `func init() { application.RegisterEvent[models.SqlFilesDroppedOutput](EventSqlFilesDropped) }` kèm comment như bucket/events.go.
  7. `internal/modules/db/submodule_sql_file_mng.go`:
     - Hằng mã lỗi của `s3b_file.dll`: `codeFileNotFound = "fileNotFound"`, `codeAccessDenied = "accessDenied"`, `codeFileTooLarge = "fileTooLarge"`; `const dropKindSql = "sql"`.
     - `type submoduleSqlFileMng struct { logger *slog.Logger; app *application.App; native *submoduleNativeMng }`, `newSubmoduleSqlFileMng(app, logger, native)` (`logger.With("submodules", "sql_file")`).
     - `type sqlDropContext interface { DropTargetDetails() *application.DropTargetDetails; DroppedFiles() []string }` (cùng hình dạng `dropContext` của bucket; khai báo riêng vì kiểu của bucket không export).
     - `chooseFiles() models.Output[[]string]`: `m.app.Dialog.OpenFile().CanChooseFiles(true).CanChooseDirectories(false)`, `AddFilter("SQL files", "*.sql")`, `AttachToWindow(m.app.Window.Current())` khi khác nil, `PromptForMultipleSelection()`; `utils.IsDialogCancelled(err)` → trả `output` (Body nil, Result true); lỗi khác → log Error + `DBE013` (`models.NewMessage(cnst.MessageTypeError, cnst.Db, DBE013, err.Error())`); thành công → sắp đường dẫn theo `strings.ToLower(filepath.Base)` rồi theo đường dẫn (như submodule_uploader_drop.go:96-102, tách thành hàm `sortPaths(paths []string)` dùng chung với bước thả) → `Body`.
     - `chooseSavePath(input) models.Output[string]`: `m.app.Dialog.SaveFile().SetFilename(input.FileName)`, `AddFilter("SQL files", "*.sql")`, gắn cửa sổ, `PromptForSingleSelection()`; huỷ → Body `""`; lỗi → `DBE013`; `path != "" && filepath.Ext(path) == ""` → `path += ".sql"`; Body = path.
     - `readFile(input) models.Output[models.ReadSqlFileOutput]`: `raw, err := callNativeRaw(context.Background(), m.native, "readFile", input)`; lỗi → `fileFail(output, err, input.Path)`; thành công → `output.Body = models.ReadSqlFileOutput{}.WithRaw(raw)`.
     - `saveFile(input) models.Output[models.SaveSqlFileOutput]`: `res, err := callNative[models.SaveSqlFileOutput](context.Background(), m.native, "writeFile", input)`; lỗi → `fileFail`; thành công → `Body = res` (`conflict`, `unmappable` cũng là `Result=true`, không message).
     - `statFiles(input) models.Output[models.StatSqlFilesOutput]`: `len(input.Paths) == 0` → `Body = models.StatSqlFilesOutput{Files: []models.SqlFileStat{}}` không gọi DLL (không nạp DLL lúc khởi động khi không có tab file); còn lại `callNative[models.StatSqlFilesOutput](..., "statFiles", input)`; lỗi → `fileFail(output, err, "")`.
     - `func fileFail[T any](logger *slog.Logger, output models.Output[T], err error, path string) models.Output[T]`: log Error (`"sql file call failed"`, `"error", err`); `params := map[string]any{"name": filepath.Base(path)}` (path rỗng → `name` rỗng); `errors.As(err, &load)` (`*loadError`) → `models.NewMessage(..., DBE022, err.Error())`; `errors.As(err, &native)`: `fileNotFound` → `DBE018`, `accessDenied` → `DBE019`, `fileTooLarge` → `DBE020`, mã khác → `DBE021`, đều `models.NewParamsMessage(cnst.MessageTypeError, cnst.Db, <mã>, native.Message, params)`; lỗi khác → `DBE021` với `err.Error()`. Không dùng `failCall` (D9, D33).
     - `func buildSqlFilesDropped(dropped []string) models.SqlFilesDroppedOutput`: mỗi đường dẫn `strings.EqualFold(filepath.Ext(p), ".sql")` → `Paths`, ngược lại `Skipped++` (không đọc đĩa, D30); `sortPaths(Paths)`; `Paths` luôn khác nil (`[]string{}`).
     - `func (m) dropOutput(ctx sqlDropContext) (models.SqlFilesDroppedOutput, bool)`: `target == nil` → `false`; `target.Attributes["data-drop-kind"] != dropKindSql` → `false`; `out := buildSqlFilesDropped(ctx.DroppedFiles())`; `len(out.Paths) == 0 && out.Skipped == 0` → `false`; còn lại `(out, true)`.
     - `func (m) handleFilesDropped(event *application.WindowEvent)`: `ctx := event.Context()`, nil → return; `out, ok := m.dropOutput(ctx)`; `ok` → `m.app.Event.Emit(EventSqlFilesDropped, out)`.
  8. `internal/handlers/db_handler.go`: thêm 5 method public một dòng gọi module (`ChooseSqlFiles`, `ChooseSqlSavePath`, `ReadSqlFile`, `SaveSqlFile`, `StatSqlFiles`, chữ ký như §11.4.2, không nhận `ctx`, D33) và `SqlFilesDropped(event *application.WindowEvent)` với comment và `//wails:ignore` y như `BucketHandler.FilesDropped` (bucket_handler.go:237-243).
  9. `main.go` dòng 150: thay `mainWindow.OnWindowEvent(events.Common.WindowFilesDropped, app.BucketHandler.FilesDropped)` bằng một listener gọi lần lượt `app.BucketHandler.FilesDropped(event)` rồi `app.DbHandler.SqlFilesDropped(event)`; sửa comment dòng 149: thả vào `data-file-drop-target` được chuyển cho bucket (vùng có `data-tab-id`/`picker`) và db (vùng `data-drop-kind="sql"`), mỗi bên tự bỏ qua vùng không phải của mình.
  10. Chạy `go tool wails3 generate bindings -f "-tags=wailsgen" -clean=true -ts` (skill `wails3-bindings`), `go build ./...`, `go vet ./...`.
- **Dùng lại**: `callNativeRaw`, `callNative`, `loadError`, `nativeError`, `newSubmoduleNativeMng` (submodule_native_mng.go); mẫu hộp thoại `chooseFile` (submodule_profile_mng.go:256-278), `pickPaths` (bucket/submodule_uploader_mng.go:56-64), `chooseSavePath` (profile/submodule_file_mng.go:113-122); `utils.IsDialogCancelled` (internal/pkg/utils/dialog.go:9); mẫu raw `query_output.go` + `query_output_json.go`; mẫu event `bucket/events.go`.
- **Hiệu năng**: `ReadSqlFile` chuyển nguyên JSON Rust (không decode/encode lại chuỗi 10 MB); `SaveSqlFile` marshal nội dung một lần; `StatSqlFiles` một lời gọi cho mọi tab; DLL nạp lười ở lời gọi file đầu tiên.
- **Hành vi cũ phải giữ**: thả file ở chế độ S3 vào danh sách object/hộp thoại upload vẫn phát `uploader:files-dropped`/`uploader:picker-files-dropped` như cũ — RG-B13-01; mọi method `DbHandler` cũ và binding cũ không đổi — RG-B13-02; `s3b_db.dll` không bị nạp bởi lời gọi file — GT-B13 (case mới).
- **Không được làm**: không sửa `internal/modules/bucket/**`, `BucketHandler`, `failCall`, `errorCodeMessage`, `DBE009`; không thêm timeout; không đọc file bằng Go (`os.ReadFile`); không lọc đuôi bằng cách đọc đĩa; không thêm filter "All files" vào hộp thoại.
- **Phụ thuộc**: B12.
- **Tiêu chí xong**: bindings có 5 method mới trong `frontend/bindings/S3Browser/internal/handlers/dbhandler.ts`, model mới trong `frontend/bindings/S3Browser/models/db/models.ts`, event `db:sql-files-dropped` trong file event types; `go build ./...`, `go vet ./...` qua; app dev: gọi `ReadSqlFile` trên file `.sql` trả nội dung khi chưa Connect, log `memprobe` `nativeLoaded=false`.
- Cần sinh lại bindings: có | sqlc: không

### B14: Workspace nhớ file của tab SQL (R5f)
- **Mục tiêu**: `tabs.json` lưu và đọc lại đường dẫn, encoding, BOM, EOL, stamp, cờ chưa lưu của tab file (R5f dòng Workspace, D16, D25).
- **File**:
  - `models/setting/tab_output.go` (sửa)
  - `models/alias.go` (sửa)
  - `internal/modules/setting/submodule_tab_mng.go` (sửa)
- **Bước thực hiện**:
  1. `tab_output.go`: thêm `SqlTabFile` đúng §11.4.2 (comment: file `.sql` gắn với tab; `Stamp` là chuỗi mờ do `s3b_file.dll` tạo); `SqlTabItem` thêm `File *SqlTabFile \`json:"file,omitempty"\`` sau `Table`, comment "file đang gắn; nil = tab nháp".
  2. `models/alias.go`: re-export `SqlTabFile` cạnh `SqlTabTable`.
  3. `submodule_tab_mng.go` `validateTabState`: trong vòng lặp `SqlTabs`, sau kiểm `Table`: `tab.File != nil && tab.File.Path == ""` → `fmt.Errorf("SQL tab %q has an empty file path", tab.ID)`. Không kiểm `Encoding`, `Eol` (FE chuẩn hoá khi restore).
  4. Sinh lại bindings (cùng lần với B13).
- **Dùng lại**: mẫu `SqlTabTable` + kiểm tên bảng rỗng (submodule_tab_mng.go:64-66).
- **Hiệu năng**: không chạm đường nóng (thêm vài chục byte mỗi tab; nội dung file đã nằm trong `query` từ trước).
- **Hành vi cũ phải giữ**: `tabs.json` cũ không có `file` đọc/ghi như cũ, JSON tab nháp không có key `file`; mọi lỗi kiểm cũ giữ nguyên chữ — RG-B14-01, RG-B14-02.
- **Không được làm**: không đổi `maxTabs`, không đổi `TabItem`, `TabState`, không thêm migration file.
- **Phụ thuộc**: không (cùng lượt sinh bindings với B13).
- **Tiêu chí xong**: binding TS `SqlTabItem` có `"file"?: SqlTabFile | null`; `go build ./...` qua.
- Cần sinh lại bindings: có | sqlc: không

## Task frontend (react-frontend)

### F10: Chuỗi giao diện và message (R5f)
- **Mục tiêu**: thêm key i18n §11.4.4 và message `DBE018`–`DBE022` (§11.4.3) đủ 7 ngôn ngữ.
- **File** (mỗi ngôn ngữ `en`, `vi`, `ja`, `zh-CN`, `zh-TW`, `ru`, `de`):
  - `frontend/src/locales/<lng>/pages/sql/sqlTab.json` (sửa)
  - `frontend/src/locales/<lng>/components/modals/confirmModal.json` (sửa)
  - `frontend/src/locales/<lng>/messages/ipcMessage.json` (sửa)
- **Bước thực hiện**:
  1. `sqlTab.json`: thêm các key `sqlTab` của §11.4.4 vào đúng nhóm (`tooltip`, `menu`, `encoding`, `title`, `fileChoice`, `toast`; nhóm chưa có thì tạo); `en` nguyên văn; placeholder `{{...}}` giữ nguyên tên.
  2. `confirmModal.json`: `confirmCode.C000016`, `confirmCode.C000017` sau `C000015`; placeholder một ngoặc `{name}` (dùng `formatStringJson`).
  3. `ipcMessage.json`: `db.DBE018`–`db.DBE022` sau `DBE017`.
  4. Dịch 6 ngôn ngữ còn lại theo mục **i18n** của `docs/conventions/frontend.md`; tên encoding, `.sql`, `s3b_file.dll`, `BOM`, `Ctrl+O/S/Shift+S` giữ nguyên.
- **Dùng lại**: file locale sẵn có.
- **Hiệu năng**: không chạm đường nóng.
- **Hành vi cũ phải giữ**: key cũ không đổi — kiểm bằng test i18n sẵn có (`frontend/src/test/locales/**` nếu có) và `git diff` chỉ thêm dòng.
- **Không được làm**: không đổi/xoá key cũ; không sửa `resource.ts` trừ khi namespace mới (không có namespace mới).
- **Phụ thuộc**: không.
- **Tiêu chí xong**: 7 ngôn ngữ có đủ 20 key `sqlTab` + 2 key confirm + 5 message; `bun run typecheck`/`tsc --noEmit` qua.

### F12: Modal 3 lựa chọn `SqlFileChoiceModal` (R5f)
- **Mục tiêu**: modal hỏi Lưu / Không lưu / Huỷ khi đóng tab và Ghi đè (hoặc Lưu về đường dẫn cũ) / Save as / Huỷ khi xung đột (D12).
- **File**: `frontend/src/pages/sql/modals/fileChoice/SqlFileChoiceModal.tsx` (tạo)
- **Bước thực hiện**:
  1. `export type SqlFileChoice = 'primary' | 'secondary' | 'cancel'`; props `ModalProps & { message: string; primaryLabel: string; secondaryLabel: string }` (chuỗi đã dịch).
  2. `export default createMantineModal<Props, SqlFileChoice>(Comp, { cancelValue: 'cancel' })` (Escape, click ngoài, nút X trả `'cancel'`).
  3. Bố cục chép theo `ConfirmModal.tsx` kiểu `warning`: header `TriangleAlert` + `t('confirmModal:title.warning')` + `CloseButton`; body `Text ta="center"` hiện `message`; footer `Group p="0.5rem" justify="space-between" wrap="nowrap"`: trái `Button color="red"` `t('common:button.cancel')` → `'cancel'`; phải `Group gap="xs" wrap="nowrap"`: `Button variant="default"` `secondaryLabel` → `'secondary'`, `Button` `primaryLabel` → `'primary'`. `size="md"`, `centered`. Mỗi nút `resolve(x)` rồi `hide()`.
  4. Kích thước: dùng size Mantine và padding rem như `ConfirmModal`; nhãn nút không xuống dòng (`wrap="nowrap"`), modal `md` đủ cho nhãn dài nhất (`Save to same path`) ở cỡ large.
- **Dùng lại**: `createMantineModal` (`common/utils/modalUtils.ts`), `Button`, `CloseButton`, `WARNING_COLOR`, `WARNING_BG_COLOR` (`components/modals/modalColors`), bố cục `components/modals/confirm/ConfirmModal.tsx`.
- **Hiệu năng**: không chạm đường nóng.
- **Hành vi cũ phải giữ**: không có (`ConfirmModal` không đổi).
- **Không được làm**: không sửa `ConfirmModal.tsx`, `modalUtils.ts`; không tự gọi store/IPC trong modal.
- **Phụ thuộc**: F10.
- **Tiêu chí xong**: `SqlFileChoiceModal.show({...})` hiện 3 nút đúng nhãn; bấm mỗi nút/Escape trả đúng giá trị.

### F11: Util `sqlFile.ts` và luồng file trong `sqlTabStore` (R5f)
- **Mục tiêu**: state file của tab, mở/đọc lại/lưu/kiểm file, định nghĩa "chưa lưu" (D26) và hỏi khi đóng tab (Q36=B), lưu file vào workspace (D16).
- **File**:
  - `frontend/src/pages/sql/utils/sqlFile.ts` (tạo)
  - `frontend/src/pages/sql/stores/sqlTabStore.ts` (sửa)
- **Bước thực hiện**:
  1. `sqlFile.ts` (hàm thuần, không import store/IPC):
     - `export type SqlTabFile = { path: string; encoding: string; bom: boolean; eol: 'lf' | 'crlf'; stamp: string; dirty: boolean }`.
     - `export const DEFAULT_FILE_NAME = 'query.sql'`; `export const MAX_SQL_TABS = 100` (comment: khớp `maxTabs` của Go submodule_tab_mng.go:15); `export const MAX_LISTED_FILES = 5`.
     - `export const REOPEN_ENCODINGS = ['UTF-8', 'UTF-16LE', 'UTF-16BE', 'Shift_JIS', 'EUC-JP', 'GBK', 'Big5', 'windows-1252', 'windows-1258'] as const` (D28).
     - `export const normalizePath = (path: string) => path.replaceAll('/', '\\').toLowerCase()` (D14).
     - `export const fileNameOf = (path: string) => path.slice(Math.max(path.lastIndexOf('\\'), path.lastIndexOf('/')) + 1)`.
     - `export function isTabUnsaved(tab: { table?: unknown; file?: SqlTabFile } | undefined, query: string | undefined): boolean`: `!tab || tab.table` → `false`; `tab.file` → `tab.file.dirty`; còn lại `/\S/.test(query ?? '')` (D26).
  2. `sqlTabStore.ts` type: `SqlTab` thêm `file?: SqlTabFile` (comment: file đang gắn; không có = tab nháp). `newTab()` giữ nguyên (không có key `file`).
  3. Biến cấp module (không phải state, D29): `const busyTabs = new Set<string>()`, `let dialogOpen = false`.
  4. Action mới trong `SqlTabAction` (comment JSDoc tiếng Việt):
     - `openFilesDialog: () => Promise<void>`
     - `openFiles: (paths: string[]) => Promise<void>`
     - `saveTab: (tabId: string, mode: 'save' | 'saveAs') => Promise<boolean>`
     - `reopenTab: (tabId: string, encoding: string) => Promise<string | null>`
     - `checkMissingFiles: () => Promise<void>`
  5. `setQuery`: giữ các điều kiện bỏ qua cũ (tab không có, tab bảng, giá trị bằng nhau); trong `set` thêm: `tab.file && !tab.file.dirty` → `tab.file.dirty = true` (cùng một `set`, action name giữ `${SCOPE}/setQuery`).
  6. `closeTab` (thứ tự kiểm):
     1. `!canClose(tabList, tabId)` → return (như cũ).
     2. `isTableDirty(tabId)` → luồng `C000012` cũ nguyên văn.
     3. `!isTabUnsaved(tab, queryByTab[tabId])` → `removeTab(tabId)` đồng bộ, return.
     4. Còn lại: `void` một hàm async nội bộ `confirmClose(tabId)`: `name = tab.file ? fileNameOf(tab.file.path) : i18n.t('sqlTab:title.defaultTabName')`; `choice = await SqlFileChoiceModal.show({ message: i18n.t('sqlTab:fileChoice.closeMessage', { name }), primaryLabel: i18n.t('sqlTab:fileChoice.save'), secondaryLabel: i18n.t('sqlTab:fileChoice.dontSave') })`; `'primary'` → `if (await get().saveTab(tabId, get().tabList[tabId]?.file ? 'save' : 'saveAs')) removeTab(tabId)`; `'secondary'` → `removeTab(tabId)`; `'cancel'` → không làm gì. `removeTab` tự kiểm lại `canClose` (đã có, sqlTabStore.ts:66-68).
     Sửa JSDoc của `closeTab`: hỏi khi bảng còn thay đổi chưa commit (`C000012`) hoặc tab SQL chưa lưu (D26).
  7. `openFilesDialog`: `dialogOpen` → return; `dialogOpen = true`; `paths = await callIPC(ChooseSqlFiles, [])` trong `try/finally` (`finally dialogOpen = false`); `paths?.length` → `await get().openFiles(paths)`.
  8. `openFiles(paths)`: `let overLimit = 0`; với từng `path` **tuần tự**:
     - `findFileTab(path)` (hàm nội bộ: id tab đầu tiên theo thứ tự key có `file` và `normalizePath(file.path) === normalizePath(path)`) có → `set({ activeTab: id }, undefined, \`${SCOPE}/openFiles\`)`, sang file sau.
     - số tab không phải bảng `>= MAX_SQL_TABS` → `overLimit++`, sang file sau.
     - `res = await callIPC(ReadSqlFile, [{ path }])` (lỗi: `callIPC` tự hiện toast `DBE018`–`DBE022`) → `null` → sang file sau.
     - Sau `await` kiểm lại `findFileTab(path)` (kích hoạt nếu có) và giới hạn (`overLimit++` nếu đầy).
     - Thêm tab: `id = createUUID()`, `tabList[id] = { profileId: null, database: null, file: { path, encoding: res.encoding, bom: res.bom, eol: res.eol === 'lf' ? 'lf' : 'crlf', stamp: res.stamp, dirty: false } }`, `queryByTab[id] = res.content`, `activeTab = id` (action `${SCOPE}/openFiles`).
     - `res.malformed` → `toast.warning(i18n.t('sqlTab:toast.malformed', { name: fileNameOf(path), encoding: res.encoding }))`.
     Sau vòng lặp: `overLimit > 0` → `toast.warning(i18n.t('sqlTab:toast.tooManyTabs', { max: MAX_SQL_TABS, count: overLimit }))`.
  9. `saveTab(tabId, mode)`: tab không có, tab bảng, hoặc `busyTabs.has(tabId)` → `false`; `busyTabs.add(tabId)`; `try { return await runSave(tabId, mode) } finally { busyTabs.delete(tabId) }`.
     `runSave(tabId, mode, override?: { encoding: string; bom: boolean })` (hàm nội bộ async, gọi đệ quy không qua `busyTabs`):
     1. `tab = get().tabList[tabId]`; không còn → `false`. `content = get().queryByTab[tabId] ?? ''`; `encoding = override?.encoding ?? tab.file?.encoding ?? 'UTF-8'`; `bom = override?.bom ?? tab.file?.bom ?? false`; `eol = tab.file?.eol ?? 'crlf'` (D25).
     2. `mode === 'save' && tab.file && !override` → `path = tab.file.path`, `input = { path, content, encoding, bom, eol, expectedStamp: tab.file.stamp, force: false }`. Ngược lại: `path = await callIPC(ChooseSqlSavePath, [{ fileName: tab.file ? fileNameOf(tab.file.path) : DEFAULT_FILE_NAME }])`; rỗng hoặc `null` → `false`; `input = { path, content, encoding, bom, eol, force: true }`.
     3. `res = await callIPC(SaveSqlFile, [input])`; `null` → `false`.
     4. `res.status === 'saved'`: `set` (action `${SCOPE}/saveTab`): tab còn tồn tại thì `tab.file = { path, encoding, bom, eol, stamp: res.stamp, dirty: state.queryByTab[tabId] !== content }`; trả `true`.
     5. `'conflict'`: `name = fileNameOf(path)`; `modified = res.reason === 'modified'`; `choice = await SqlFileChoiceModal.show({ message: i18n.t(modified ? 'sqlTab:fileChoice.modifiedMessage' : 'sqlTab:fileChoice.deletedMessage', { name }), primaryLabel: i18n.t(modified ? 'sqlTab:fileChoice.overwrite' : 'sqlTab:fileChoice.saveHere'), secondaryLabel: i18n.t('sqlTab:fileChoice.saveAs') })`; `'primary'` → gọi lại `SaveSqlFile` cùng `input` với `force: true` rồi xử lý kết quả như bước 4–6 (dùng chung một hàm nội bộ `handleResult`); `'secondary'` → `return runSave(tabId, 'saveAs', override)`; `'cancel'` → `false`.
     6. `'unmappable'`: `ok = await ConfirmModal.show({ type: 'warning', confirmCode: 'C000017', params: { char: res.char, line: res.line, encoding } })`; `ok` → `return runSave(tabId, 'saveAs', { encoding: 'UTF-8', bom: false })`; không → `false`.
     Lưu thành công không hiện toast (D19).
  10. `reopenTab(tabId, encoding)`: `tab = get().tabList[tabId]`; `!tab?.file` hoặc `busyTabs.has(tabId)` → `null`; `tab.file.dirty` → `ok = await ConfirmModal.show({ type: 'warning', confirmCode: 'C000016', params: { name: fileNameOf(tab.file.path), encoding } })`, không → `null`; `busyTabs.add` + `try/finally delete`; `res = await callIPC(ReadSqlFile, [{ path: tab.file.path, encoding }])`; `null` hoặc tab đã đóng hoặc `file.path` đã đổi → `null`; `set` (action `${SCOPE}/reopenTab`): `queryByTab[tabId] = res.content`, `file = { path, encoding: res.encoding, bom: res.bom, eol, stamp: res.stamp, dirty: false }`; `res.malformed` → toast `malformed`; trả `res.content`.
  11. `checkMissingFiles()`: `files = Object.values(tabList).flatMap(t => t.file ? [t.file.path] : [])`; rỗng → return (không gọi IPC); `res = await callIPC(StatSqlFiles, [{ paths: files }], { showMessage: false })`; `null` → return; `missing = res.files.filter(f => !f.exists).map(f => fileNameOf(f.path))`; có → `toast.warning(i18n.t('sqlTab:toast.filesMissing', { count: missing.length, names: missing.slice(0, MAX_LISTED_FILES).join(', ') + (missing.length > MAX_LISTED_FILES ? ', …' : '') }))`. Tab giữ nguyên nội dung và đường dẫn.
  12. `serializeTabs`: mỗi tab thêm `...(tab.file ? { file: { ...tab.file } } : {})` (tab nháp không có key `file`).
  13. `restoreTabs`: mỗi tab thêm `...(tab.file?.path ? { file: { path: tab.file.path, encoding: tab.file.encoding || 'UTF-8', bom: !!tab.file.bom, eol: tab.file.eol === 'lf' ? 'lf' : 'crlf', stamp: tab.file.stamp ?? '', dirty: !!tab.file.dirty } } : {})`.
  14. `reset`: thêm `busyTabs.clear()`, `dialogOpen = false` trước `set`.
  15. Import mới: `ChooseSqlFiles, ChooseSqlSavePath, ReadSqlFile, SaveSqlFile, StatSqlFiles` (cùng dòng `CloseDbTab`), `toast` từ `sonner`, `i18n` từ `@/locales/i18n`, `SqlFileChoiceModal`, các hàm/hằng của `@/pages/sql/utils/sqlFile`.
- **Dùng lại**: `callIPC`, `createUUID`, `ConfirmModal`, `isTableDirty`, `removeTab`, `canClose` sẵn có trong store; mẫu `i18n.t` + `toast` ở `pages/s3/hooks/useFilesDroppedUpload.ts`; mẫu tìm tab trùng ở `openTableTab` (sqlTabStore.ts:142-156).
- **Hiệu năng**: `setQuery` chỉ thêm một phép so sánh cờ; `isTabUnsaved` của tab nháp dừng ở ký tự không trắng đầu tiên; `openFiles` tuần tự (≤ 100 tab, mỗi file ≤ 10 MB) để không giữ nhiều bản 10 MB cùng lúc; `checkMissingFiles` một lời gọi; không giữ bản sao nội dung đã lưu (D11).
- **Hành vi cũ phải giữ**: đóng tab nháp rỗng/khoảng trắng đồng bộ không hỏi (RG-F11-01); luồng `C000012` của tab bảng (RG-F11-02); tab cuối không đóng (RG-F11-03); `closeProfileTables` không hỏi, giữ tab SQL (RG-F11-04); `clearProfile` (RG-F11-05); workspace cũ không `file` (RG-F11-06); `setQuery` (RG-F11-07); đóng tab đang chạy query (RG-F11-08); action khác (RG-F11-09); `reset` (RG-F11-10); đóng nhiều tab liên tiếp (RG-F11-11).
- **Không được làm**: không sửa `closeProfileTables`, `moveTab`, `openTableTab`, `setTabProfile`, `setTabDatabase`, `clearProfile`, `removeTab`, `canClose`, `newTab`; không hỏi khi thoát app (D18); không đọc file trong `restoreTabs`; không đặt `busyTabs`/`dialogOpen` vào state.
- **Phụ thuộc**: F10, F12, bindings của B13/B14.
- **Tiêu chí xong**: mọi case `RT`/`FT` của F11 ở mục Test và RG-F11-01..11 pass; `tsc --noEmit` qua.

### F13: Toolbar file, nút encoding và phím tắt (R5f)
- **Mục tiêu**: nút Open, Save, menu Save as, nút encoding + menu "Mở lại với encoding" trên toolbar tab SQL; `Ctrl+O`, `Ctrl+S`, `Ctrl+Shift+S` (Q35=A, D13, D27, D28).
- **File**:
  - `frontend/src/pages/sql/components/SqlTabActionBar.tsx` (sửa)
  - `frontend/src/pages/sql/components/SqlTabDetail.tsx` (sửa)
- **Bước thực hiện**:
  1. `SqlTabActionBar` props thêm (comment JSDoc):
     - `fileEncoding: string | null` — encoding của file gắn với tab; `null` = tab nháp.
     - `fileBom: boolean`
     - `onClickOpen: () => Promise<void>`
     - `onClickSave: () => Promise<boolean>`
     - `onClickSaveAs: () => Promise<boolean>`
     - `onSelectEncoding: (encoding: string) => void`
  2. Thứ tự trong `Group` cũ (giữ `gap="xs" p="0.25rem" style={{ flexShrink: 0 }}`), D27:
     1. `ActionIcon` `tooltip={t('tooltip.openFile')}` icon `FolderOpen`, `onClick={onClickOpen}`.
     2. `ActionIcon` `tooltip={t('tooltip.saveFile')}` icon `Save`, `onClick={onClickSave}`.
     3. `Menu` (`position="bottom-start"`, `withinPortal`): `Menu.Target` là `ActionIcon` `tooltip={t('tooltip.saveMenu')}` icon `ChevronDown`, `size="lg"`; `Menu.Dropdown` một `Menu.Item` `t('menu.saveAs')` `onClick={() => void onClickSaveAs()}`.
     4. `Divider orientation="vertical"`.
     5. Combobox profile, Combobox database, Connect, Execute, Cancel: giữ nguyên code cũ.
     6. `Menu` (`position="bottom-end"`, `withinPortal`, `disabled={fileEncoding === null}`): `Menu.Target` là `components/buttons/Button` `variant="subtle"` `size="xs"` `ml="auto"` `disabled={fileEncoding === null}` `aria-label={t('encoding.ariaLabel', { encoding: label })}`, chữ `label = fileEncoding === null ? 'UTF-8' : fileBom ? t('encoding.withBom', { encoding: fileEncoding }) : fileEncoding`. `Menu.Dropdown`: `Menu.Label` `t('encoding.reopenWith')`; `Menu.Item` cho mỗi encoding trong `REOPEN_ENCODINGS` rồi thêm `fileEncoding` ở cuối nếu không thuộc danh sách; `leftSection` là `<Check size="1rem" />` khi bằng `fileEncoding`, ngược lại `<Box w="1rem" />`; `onClick={() => onSelectEncoding(enc)}`.
  3. Kích thước 3 cỡ: mọi icon dùng `ActionIcon` mặc định (size `lg`, rem); `Button size="xs"`; không đặt px. Nút encoding `ml="auto"` sát phải; nhãn dài nhất (`UTF-16LE with BOM`) không xuống dòng (Mantine Button mặc định `white-space: nowrap`). Toolbar ở cửa sổ tối thiểu 1024 px cỡ large: nếu không đủ chỗ thì `Group` (mặc định `wrap="wrap"`) đẩy nút encoding xuống dòng dưới, sát phải; không cắt chữ.
  4. `SqlTabDetail`:
     - Selector: `file = useSqlTabStore(s => s.tabList[tabId]?.file)`; action `openFilesDialog`, `saveTab`, `reopenTab`.
     - `onClickSave = useCallback(() => saveTab(tabId, 'save'), ...)`, `onClickSaveAs = useCallback(() => saveTab(tabId, 'saveAs'), ...)`.
     - `onSelectEncoding = useCallback(async (encoding: string) => { const content = await reopenTab(tabId, encoding); const view = editorRef.current; if (content === null || !view) return; view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: content } }); }, ...)` (store đã đặt `query` bằng `content` trước nên `setQuery` từ `onDocChange` thấy giá trị bằng nhau và bỏ qua; `dirty` giữ `false`).
     - Truyền `fileEncoding={file?.encoding ?? null}`, `fileBom={!!file?.bom}`, `onClickOpen={openFilesDialog}`, `onClickSave`, `onClickSaveAs`, `onSelectEncoding` cho `SqlTabActionBar`.
     - `onKeyDown` trên `Paper` gốc: `if (!e.ctrlKey || e.altKey || e.metaKey) return`; `e.code === 'KeyO' && !e.shiftKey` → `e.preventDefault()`, `void openFilesDialog()`; `e.code === 'KeyS'` → `e.preventDefault()`, `void saveTab(tabId, e.shiftKey ? 'saveAs' : 'save')`; phím khác không làm gì (không `preventDefault`).
  5. Không sửa `SqlEditor.tsx` (keymap `Ctrl-q/f/e` giữ, D13).
- **Dùng lại**: `ActionIcon`, `Button` (`components/buttons`), `Menu`, `Divider`, `Box` (Mantine); icon `FolderOpen`, `Save`, `ChevronDown`, `Check` (`lucide-react`); `REOPEN_ENCODINGS` (F11).
- **Hiệu năng**: `SqlTabActionBar` vẫn `memo`; callback `useCallback`; selector `file` chỉ đổi khi file của tab đổi (lần gõ đầu bật `dirty`, sau đó không đổi).
- **Hành vi cũ phải giữ**: Combobox profile/database, Connect, Execute, Cancel giữ props và trạng thái disabled/loading (RG-F13-01); `Ctrl+Q/F/E` và các luồng của `SqlTabDetail` (RG-F13-02).
- **Không được làm**: không sửa `SqlEditor.tsx`, `TableStructureDetail`; không đổi thứ tự tương đối của các nút cũ; không thêm toast khi lưu xong.
- **Phụ thuộc**: F11, F10.
- **Tiêu chí xong**: tab nháp: nút encoding `UTF-8` bị tắt; tab file Shift_JIS: nút `Shift_JIS`, mở menu thấy 9 mục, `Shift_JIS` có dấu tick; `Ctrl+S` trên tab nháp mở hộp thoại lưu; `Ctrl+Shift+S` trên tab file mở hộp thoại lưu.

### F14: Nhãn tab: tên file và dấu chưa lưu (R5f)
- **Mục tiêu**: tab file hiện tên file (tooltip là đường dẫn đầy đủ); tab chưa lưu (D26) có chấm tròn sau tên (D20).
- **File**:
  - `frontend/src/pages/sql/components/SqlTabLabel.tsx` (sửa)
  - `frontend/src/pages/sql/components/SqlTabLabel.module.css` (tạo)
- **Bước thực hiện**:
  1. Selector mới: `filePath = useSqlTabStore(s => s.tabList[tabId]?.file?.path)`, `unsaved = useSqlTabStore(s => isTabUnsaved(s.tabList[tabId], s.queryByTab[tabId]))` (boolean, chỉ render lại khi đổi).
  2. Nhánh tab bảng giữ nguyên.
  3. Nhánh tab SQL: `StatusDot` như cũ khi đã chọn profile; `filePath` có → `<TruncatedText label={filePath} alwaysTip>{fileNameOf(filePath)}</TruncatedText>`; không → `TruncatedText` cũ (`name ?? t('title.defaultTabName')`); sau tên, `unsaved` → `<span className={classes.unsaved} role="img" aria-label={t('title.unsaved')} />`.
  4. `SqlTabLabel.module.css`: `.unsaved { flex-shrink: 0; width: round(nearest, 0.5rem, 2px); height: round(nearest, 0.5rem, 2px); border-radius: 50%; background-color: var(--mantine-color-orange-6); }` (comment: làm tròn theo bội 2 px để chấm tròn đều ở mọi cỡ và DPI).
  5. Sửa comment JSDoc của component (tên file, dấu chưa lưu).
- **Dùng lại**: `TruncatedText` (`label`, `alwaysTip`), `StatusDot`, `isTabUnsaved`, `fileNameOf` (F11).
- **Hiệu năng**: selector boolean; component vẫn `memo`.
- **Hành vi cũ phải giữ**: tab bảng, tab nháp rỗng có/không profile hiện như cũ (RG-F14-01).
- **Không được làm**: không sửa `TabStrip`, `SortableTab`, `StatusDot`, `TruncatedText`.
- **Phụ thuộc**: F11.
- **Tiêu chí xong**: tab file hiện `a.sql`, rê chuột thấy đường dẫn; gõ một ký tự → chấm cam; lưu → chấm mất; tab nháp có chữ có chấm, xoá hết chữ → chấm mất; chấm tròn đều ở small/medium/large.

### F15: Kéo thả `.sql`, kiểm file khi mở app, e2e (R5f)
- **Mục tiêu**: thả `.sql` ở chế độ SQL mở tab (D8, D30); sau khi khôi phục workspace báo file không còn (D16); e2e chép `s3b_file.dll` (D23).
- **File**:
  - `frontend/src/components/layouts/MainLayout.tsx` (sửa)
  - `frontend/src/components/layouts/MainLayout.module.css` (tạo)
  - `frontend/src/pages/sql/SqlWorkspace.tsx` (sửa)
  - `frontend/e2e/server.mjs` (sửa)
- **Bước thực hiện**:
  1. `MainLayout.tsx`: `AppShell` gốc thêm `className={mode === 'SQL' ? classes.sqlDrop : undefined}` và spread `{...(mode === 'SQL' ? { 'data-file-drop-target': '', 'data-drop-kind': 'sql' } : {})}`; comment: Wails gửi file thả vào phần tử có `data-file-drop-target` gần nhất; ở S3 không đặt để vùng thả của tab S3 giữ nguyên. Không đặt `data-tab-id`.
  2. `MainLayout.module.css`: comment như `pages/s3/object/page.module.css:23`; `.sqlDrop:global(.file-drop-target-active)::after { content: ''; position: fixed; inset: 0; z-index: 150; pointer-events: none; outline: 2px dashed var(--mantine-color-indigo-light-color); outline-offset: -4px; background-color: var(--mantine-color-indigo-light); }` (z-index trên header AppShell 100, dưới modal 200).
  3. `SqlWorkspace.tsx`:
     - Trong async IIFE hiện có, sau `if (cancelled) return;` và khối lưu cũ, trước `setTabsReady(true)`: `if (tabsLoaded) void useSqlTabStore.getState().checkMissingFiles();`.
     - `useEffect` mới phụ thuộc `[tabsReady]`: `!tabsReady` → return; `const off = Events.On('db:sql-files-dropped', e => { const { paths, skipped } = e.data; if (skipped > 0) toast.warning(t('toast.skippedFiles', { count: skipped })); if (paths.length > 0) void useSqlTabStore.getState().openFiles(paths); })`; cleanup `off()`. `t` từ `useTranslation('sqlTab')`.
  4. `frontend/e2e/server.mjs`: thêm `fileDll = join(repo, 'rust', 'target', 'x86_64-pc-windows-msvc', 'release', 's3b_file.dll')` vào vòng kiểm tồn tại; `copyFileSync(fileDll, join(runDir, 's3b_file.dll'))`; sửa comment đầu file (exe, `s3b_db.dll`, `s3b_file.dll`).
- **Dùng lại**: `Events.On` (`@wailsio/runtime`, mẫu `useFilesDroppedUpload.ts:90`), overlay `.dropZone` của S3, action `openFiles`, `checkMissingFiles` (F11).
- **Hiệu năng**: thuộc tính DOM chỉ đổi khi đổi chế độ; listener đăng ký một lần sau `tabsReady`.
- **Hành vi cũ phải giữ**: S3 không có thuộc tính thả ở gốc, upload thả giữ nguyên (RG-F15-01, RG-F15-02); luồng khôi phục workspace (RG-F15-03); e2e vẫn chép `s3b_db.dll` (RG-F15-04).
- **Không được làm**: không sửa `TabDetail.tsx`, `useFilesDroppedUpload.ts`, `UploadPickerModal`, `page.module.css` của S3; không đặt thuộc tính thả lên phần tử khác ngoài `AppShell` gốc.
- **Phụ thuộc**: F11, F10, bindings B13.
- **Tiêu chí xong**: ở chế độ SQL kéo file qua cửa sổ thấy viền đứt indigo phủ cả cửa sổ; thả 2 `.sql` + 1 `.txt` → 2 tab + toast bỏ qua 1; chế độ S3 thả vào danh sách object vẫn upload.

## Test

### Case mới
| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|
| B12 | go-tester | `internal/modules/db` (test tạm) `nativeLib.cancel` | `nativeLib{cancelProc: 0}.cancel(1)` không panic, không gọi syscall |
| B13 | go-tester | `buildSqlFilesDropped` | `["C:\\b.SQL","C:\\a.sql","C:\\x.txt","C:\\dir"]` → `Paths=["C:\\a.sql","C:\\b.SQL"]`, `Skipped=2`; danh sách rỗng → `Paths=[]` (khác nil), `Skipped=0`; tên trùng khác thư mục sắp theo đường dẫn |
| B13 | go-tester | `dropOutput` với `sqlDropContext` giả | target nil → false; `data-drop-kind="picker"` hoặc có `data-tab-id` không có kind → false; kind `sql` + chỉ `.txt` → true, `Skipped=1`; kind `sql` + rỗng → false |
| B13 | go-tester | `readFile`, `saveFile`, `statFiles` với `submoduleNativeMng` dùng `nativeCaller` giả | `readFile` raw `{"ok":true,"result":{...}}` → `json.Marshal(output.Body)` đúng byte `result`; lỗi `fileNotFound`/`accessDenied`/`fileTooLarge`/`notAFile`/`ioError`/`internal` → `DBE018`/`DBE019`/`DBE020`/`DBE021`/`DBE021`/`DBE021`, params `name` = base name; loader lỗi → `DBE022`; `saveFile` 3 dạng `status` → Body đúng, `Result=true`, không message; request gửi đi có `"method":"writeFile"`, `expectedStamp` vắng khi rỗng; `statFiles` paths rỗng → không gọi loader, `Files=[]` |
| B13 | go-tester | `NewModule` + fake loader | gọi `ReadSqlFile` → loader file được gọi 1 lần, `Module.Loaded()` = false (loader `s3b_db` không được gọi). Cách làm: dựng `Module` bằng hai `newSubmoduleNativeMng` với loader giả đếm lượt (không qua `NewModule` vì cần app thật) |
| B14 | go-tester | `validateTabState` | tab có `File{Path:""}` → lỗi `SQL tab "x" has an empty file path`; `File{Path:"C:\\a.sql"}` → nil; JSON `{"id":"a","profileId":null,"query":"","file":{"path":"p","encoding":"UTF-8","bom":false,"eol":"crlf","stamp":"1:2","dirty":true}}` unmarshal/marshal giữ đủ field |
| F11 | react-tester | `frontend/src/test/pages/sql/utils/sqlFile.test.ts` | `normalizePath('C:/A/b.SQL')` = `c:\\a\\b.sql`; `fileNameOf` với `\\`, `/`, không có dấu; `isTabUnsaved`: undefined → false, tab bảng có query → false, file dirty true/false, nháp `''`/`'  \n\t'` → false, nháp `' x'` → true; `REOPEN_ENCODINGS` đúng 9 phần tử theo thứ tự |
| F11 | react-tester | `frontend/src/test/pages/sql/stores/sqlTabStore.file.test.ts` (mock `callIPC`, `ConfirmModal.show`, `SqlFileChoiceModal.show`, `toast`) | `setQuery` tab file lần đầu bật `dirty`, lần sau không `set` lại `file`; `openFiles`: 2 path → 2 tab `profileId:null`, `database:null`, `file.dirty=false`, query = content, active = tab cuối; path đã mở (khác hoa thường, `/` vs `\`) → chỉ kích hoạt, không gọi `ReadSqlFile`; `ReadSqlFile` trả `null` → không thêm tab; `malformed` → `toast.warning` `malformed`; đủ 100 tab nháp → không gọi IPC, toast `tooManyTabs` `count` đúng; trùng xuất hiện trong lúc chờ `await` → không thêm tab thứ hai; `openFilesDialog` gọi 2 lần liền → `ChooseSqlFiles` 1 lần; huỷ (`null`) → không `openFiles`; `saveTab`: tab file `'save'` gửi `expectedStamp`, `force:false`, đúng `encoding/bom/eol`; `saved` → `stamp` mới, `dirty=false`; gõ thêm trong lúc lưu → `dirty=true`; tab nháp → `ChooseSqlSavePath({fileName:'query.sql'})`, `force:true`, `UTF-8`, `bom:false`, `eol:'crlf'`, lưu xong có `file`; huỷ hộp thoại → `false`, không gọi `SaveSqlFile`; `conflict/modified` → modal nhãn `overwrite`; `primary` → gọi lại `force:true`; `secondary` → hộp thoại lưu; `cancel` → `false`; `conflict/deleted` → nhãn `saveHere`; `unmappable` → `C000017` params `char/line/encoding`; OK → Save as UTF-8 `bom:false`; không → `false`; `saveTab` lặp khi đang lưu → `false`, `SaveSqlFile` 1 lần; `SaveSqlFile` `null` → `false`; tab bị đóng trong lúc lưu → không tạo lại tab; `reopenTab`: tab nháp → `null`; dirty → `C000016`, từ chối → không gọi IPC; đồng ý/không dirty → `ReadSqlFile({path, encoding})`, query và file cập nhật, `dirty=false`, trả content; `null` → không đổi; `checkMissingFiles`: không tab file → không gọi IPC; 7 file mất → toast `count=7`, `names` 5 tên + `, …`; 2 file mất → không có `…`; IPC `null` → không toast; `closeTab` tab nháp có chữ → modal `closeMessage` với `name='New query'`; tab file → `name` = tên file; `primary` + lưu thành công → đóng; lưu `false` → không đóng; `secondary` → đóng, `CloseDbTab` 1 lần; `cancel` → giữ; `serializeTabs`/`restoreTabs` vòng lại có `file` giữ đủ field; restore `eol` lạ → `crlf`, thiếu `encoding` → `UTF-8`; `file` không có `path` → bỏ `file`; `reset` xoá `busyTabs`/`dialogOpen` |
| F12 | react-tester | `frontend/src/test/pages/sql/modals/fileChoice/SqlFileChoiceModal.test.tsx` | hiện `message`, 3 nút đúng nhãn; bấm từng nút → `show()` resolve `'primary'`/`'secondary'`/`'cancel'`; Escape và nút X → `'cancel'` |
| F13 | react-tester | `frontend/src/test/pages/sql/components/SqlTabActionBar.file.test.tsx` | bấm Open/Save gọi callback; mở menu Save → mục Save as gọi `onClickSaveAs`; `fileEncoding=null` → nút `UTF-8` disabled; `Shift_JIS` → menu có Label + 9 mục, tick ở `Shift_JIS`; `windows-1251` → 10 mục, mục cuối `windows-1251` có tick; `UTF-8` + `fileBom` → chữ `UTF-8 with BOM`; chọn mục gọi `onSelectEncoding(enc)` |
| F13 | react-tester | `frontend/src/test/pages/sql/components/SqlTabDetail.file.test.tsx` | `Ctrl+O` → `openFilesDialog`; `Ctrl+S` → `saveTab(id,'save')`; `Ctrl+Shift+S` → `saveTab(id,'saveAs')`; `Ctrl+Alt+S`, `S`, `Ctrl+Shift+O` → không gọi, không `preventDefault`; chọn encoding: `reopenTab` trả content → editor có nội dung mới, `dirty` vẫn `false`; trả `null` → editor không đổi |
| F14 | react-tester | `frontend/src/test/pages/sql/components/SqlTabLabel.file.test.tsx` | tab file → tên file, tooltip đường dẫn khi rê chuột; `dirty` → phần tử `role="img"` tên `Unsaved changes`; nháp có chữ → có chấm; nháp `'   '` → không; tab file có profile → có `StatusDot` |
| F15 | react-tester | `frontend/src/test/components/layouts/MainLayoutDrop.test.tsx` | mặc định S3: gốc không có `data-file-drop-target`; chuyển SQL → có `data-file-drop-target=""`, `data-drop-kind="sql"`, class `sqlDrop`; về S3 → mất thuộc tính |
| F15 | react-tester | `frontend/src/test/pages/sql/SqlWorkspaceFiles.test.tsx` (mock `Events.On`) | restore thành công → `checkMissingFiles` 1 lần; restore lỗi → không gọi; listener chỉ đăng ký sau `tabsReady`; event `{paths:['a.sql'],skipped:0}` → `openFiles(['a.sql'])`, không toast; `{paths:[],skipped:2}` → toast `skippedFiles` `count=2`, không `openFiles`; unmount → huỷ đăng ký |

### Test hồi quy
| Mã | Tester | Đối tượng (qua nơi gọi) | Chuẩn bị | Thao tác (hành vi cũ) | Mong đợi cũ |
|---|---|---|---|---|---|
| RG-B12-01 | go-tester | `callNativeRaw`, `callNative` qua `submoduleNativeMng` của `s3b_db` (loader `loadNative` thay bằng hàm giả trả `nativeCaller` giả) | `nativeCaller` giả trả `{"ok":true,"result":{"x":1}}`, `{"ok":false,"error":{"code":"sqlError","message":"m"}}`, lỗi `call`; ctx bị huỷ giữa lời gọi | gọi `callNativeRaw`/`callNative` như module query | kết quả tách nhanh đúng byte `{"x":1}`; lỗi → `*nativeError{sqlError}`; lỗi `call` → `internal`; ctx huỷ → `cancel(id)` được gọi lặp tới khi `call` trả; loader lỗi → `*loadError` và lần sau thử nạp lại |
| RG-B12-02 | verifier (test tay) | `loadNative` thật qua app dev | `s3b_db.dll` + `s3b_file.dll` cạnh exe | Connect profile SQLite, Execute `SELECT 1`, Cancel một truy vấn dài | chạy như trước; xoá tạm `s3b_db.dll` → Connect báo `DBE009` như cũ |
| RG-B13-01 | verifier (test tay) + react-tester | listener `WindowFilesDropped` (main.go) → `BucketHandler.FilesDropped`; FE `useFilesDroppedUpload` | chế độ S3, tab bucket đang mở | thả 1 file và 1 thư mục vào danh sách object; thả vào hộp thoại chọn file upload | upload chạy như trước; không có toast/tab SQL; `useFilesDroppedUpload.test.tsx` pass nguyên trạng |
| RG-B13-02 | verifier | binding `dbhandler` | sinh lại bindings | so `git diff frontend/bindings` | chỉ thêm method/model mới; method cũ (`ConnectDb`, `ExecuteSql`, `ChooseDbFile`, ...) không đổi chữ ký; `SqlFilesDropped` không có trong binding; `tsc --noEmit` qua |
| RG-B14-01 | go-tester | `validateTabState` | `TabState` cũ không có `file` | quá 100 tab, id rỗng, id trùng, tên bảng rỗng, active không có trong danh sách, trạng thái hợp lệ | đúng chuỗi lỗi cũ (`too many SQL tabs: ...`, `SQL tab id is empty`, `duplicate SQL tab id ...`, `SQL table tab ... has an empty table name`, `active SQL tab ... is not in the SQL tab list`); hợp lệ → nil |
| RG-B14-02 | go-tester | `json.Marshal(models.SqlTabItem)` | tab nháp không `File` | marshal | JSON không có key `file`; unmarshal JSON cũ `{"id":"a","profileId":null,"query":"q"}` → `File == nil` |
| RG-F11-01 | react-tester | `sqlTabStore.closeTab` (nút X của `TabStrip`) | 2 tab nháp, tab cần đóng có query `''` rồi `'  \n'` | `closeTab(id)` | tab bị xoá **đồng bộ** ngay sau lời gọi; `SqlFileChoiceModal.show` và `ConfirmModal.show` không được gọi; `callIPC(CloseDbTab, [{tabId}])` 1 lần; tab active chuyển sang tab kế/trước như cũ |
| RG-F11-02 | react-tester | `closeTab` tab bảng | `openTableTab(...)`; mock `isTableDirty` true/false | `closeTab(tableTab)` | dirty → `ConfirmModal.show({type:'warning', confirmCode:'C000012', params:{table}})`, `true` → đóng, `false` → giữ; không dirty → đóng đồng bộ; `SqlFileChoiceModal` không được gọi |
| RG-F11-03 | react-tester | `closeTab` tab cuối | 1 tab nháp có query `'SELECT 1'`; 1 tab file `dirty` | `closeTab(onlyId)`, `closeTab('nope')` | không đổi state, không modal, không `callIPC` |
| RG-F11-04 | react-tester | `closeProfileTables` (nơi gọi `DbProfiles` ngắt kết nối/xoá profile/đóng database) | tab nháp `profileId:'p1'` query `'SELECT 1'`, tab file `dirty`, 2 tab bảng p1 (db `a`, `b`) | `closeProfileTables('p1')`, `closeProfileTables('p1','a')` | chỉ tab bảng đúng điều kiện bị xoá; tab nháp/tab file giữ nguyên query, `file`; không modal; `CloseDbTab` chỉ cho tab bảng; tab SQL mới chỉ thêm khi chỉ còn tab bảng (như cũ); `DbProfiles.test.tsx` pass nguyên trạng |
| RG-F11-05 | react-tester | `clearProfile` (qua `normalizeSqlTabProfiles`) | tab file gắn `p1` | `clearProfile('p1')` | `profileId`, `database` thành `null`; `file`, query giữ nguyên |
| RG-F11-06 | react-tester | `restoreTabs`/`serializeTabs` qua `restoreSqlTabsFromDisk` | `GetTabState` mock trả JSON cũ không `file` (2 tab, 1 có `database`, 1 tab bảng cũ) | restore rồi serialize | `tabList[id]` `toEqual({profileId, database})` (không key `file`); tab bảng cũ bị bỏ như trước; serialize không có key `file`; id trùng → không restore |
| RG-F11-07 | react-tester | `setQuery` (qua `onDocChange` của `SqlEditor`) | tab nháp, tab bảng, id lạ | `setQuery` cùng giá trị, khác giá trị | giá trị bằng nhau/tab bảng/id lạ → state giữ nguyên tham chiếu; nháp → query đổi, không thêm `file` |
| RG-F11-08 | react-tester | đóng tab đang chạy query: `closeTab` → `removeTab` → `CloseDbTab`; `SqlTabPage` gỡ `SqlTabDetail` | tab nháp query `'SELECT pg_sleep(10)'` đang chạy (mock `useSqlRunner` `running=true` ở test `SqlTabPage`), 2 tab | `closeTab(id)` chọn `secondary` (Không lưu) | tab bị xoá, `CloseDbTab` 1 lần (backend huỷ query như cũ), detail của tab bị gỡ; chọn `cancel` → tab và query đang chạy giữ nguyên, không `CloseDbTab` |
| RG-F11-09 | react-tester | `addTab`, `moveTab`, `openTableTab`, `setTabProfile`, `setTabDatabase`, `setActiveTab` | như test cũ | như test cũ | `sqlTabStore.test.ts`, `.tables.test.ts`, `.query.test.ts`, `.dirty.test.ts` pass (chỉ được sửa theo danh sách dưới) |
| RG-F11-10 | react-tester | `reset` (đổi chế độ/khởi tạo) | store có tab file đang lưu dở (`SaveSqlFile` chưa resolve) | `reset()` rồi `saveTab(newId,'saveAs')` | state về 1 tab nháp rỗng; `saveTab` sau `reset` không bị chặn bởi `busyTabs` cũ |
| RG-F11-11 | react-tester | đóng nhiều tab liên tiếp (không có "đóng tất cả", D26: chỉ nút X) | 4 tab: nháp rỗng A, nháp có chữ B, file dirty C, nháp rỗng D | `closeTab(A)`, `closeTab(B)`, `closeTab(C)` liền nhau; trả `secondary` cho cả hai modal | A đóng đồng bộ; 2 modal được gọi theo thứ tự B, C; sau khi trả lời còn đúng tab D; nếu chỉ còn 1 tab thì `removeTab` không xoá (canClose) |
| RG-F13-01 | react-tester | `SqlTabActionBar` (qua `SqlTabDetail`) | props cũ + 6 prop mới mặc định (`fileEncoding:null`, `fileBom:false`, callback rỗng) | các case của `SqlTabActionBar.test.tsx` | Combobox profile/database, Connect (`loading` khi `busy && !isConnected`, disabled), Execute disabled khi chưa chọn profile/`running`/`busy`, Cancel chỉ hiện khi `running` — như cũ |
| RG-F13-02 | react-tester | `SqlTabDetail` | như `SqlTabDetail.test.tsx`, `SqlTabDetailGuards.test.tsx`, `SqlTabPageDetail.test.tsx` | `Ctrl+Q`, `Ctrl+F`, `Ctrl+E`, Execute, đổi profile/database | pass nguyên trạng (chỉ thêm mock binding nếu thiếu export) |
| RG-F14-01 | react-tester | `SqlTabLabel` (qua `SqlTabPage` → `TabStrip`) | tab bảng; tab nháp rỗng không profile; tab nháp rỗng có profile connected/disconnected | render | icon bảng + tên bảng; `New query`; tên profile + `StatusDot` đúng màu; không có chấm chưa lưu |
| RG-F15-01 | react-tester | `MainLayout` | các test `MainLayout*.test.tsx` | đổi chế độ, retry, lỗi chunk, loading | pass nguyên trạng; ở S3 không có `data-file-drop-target` trên gốc |
| RG-F15-02 | react-tester + verifier | thả file ở S3 | `useFilesDroppedUpload.test.tsx` | chạy nguyên file; test tay như RG-B13-01 | pass nguyên trạng |
| RG-F15-03 | react-tester | `SqlWorkspace` khôi phục | mock `loadDbProfiles`, `restoreSqlTabsFromDisk` như `SqlWorkspace.test.tsx` | mount | Loader rồi `SqlTabPage`; `normalizeSqlTabProfiles` + `saveSqlTabState` như cũ; không tab file → `StatSqlFiles` không được gọi |
| RG-F15-04 | verifier | `frontend/e2e/server.mjs` | thiếu `s3b_db.dll` | `bun run e2e` | báo `Missing ...s3b_db.dll` và thoát 1 như cũ; đủ file → chép cả `s3b_db.dll` và `s3b_file.dll`, Playwright chạy |

- Test cũ phải pass nguyên trạng: `frontend/src/test/pages/sql/navbar/**` (gồm `DbProfiles.test.tsx`), `frontend/src/test/pages/sql/hooks/**`, `frontend/src/test/pages/sql/utils/**`, `frontend/src/test/pages/sql/components/sqlEditor/**`, `sqlResult/**`, `tableStructure/**`, `FindReplacePanel.test.tsx`, `frontend/src/test/components/tabs/TabStrip.test.tsx`, `frontend/src/test/components/layouts/**`, `frontend/src/test/pages/s3/**` (gồm `hooks/useFilesDroppedUpload.test.tsx`), `frontend/src/test/components/modals/**`.
- Test cũ được phép sửa theo plan (chỉ những chỗ ghi; assert khác giữ nguyên):
  - `frontend/src/test/pages/sql/components/SqlTabActionBar.test.tsx`: helper props thêm 6 prop mới với giá trị mặc định ở RG-F13-01; không đổi assert.
  - `frontend/src/test/pages/sql/stores/sqlTabStore*.test.ts`, `frontend/src/test/pages/sql/SqlTabPage.test.tsx`, `frontend/src/test/pages/sql/SqlWorkspace.test.tsx`, `SqlTabDetail*.test.tsx`, `SqlTabPageDetail.test.tsx`: thêm mock cho export binding mới (`ChooseSqlFiles`, `ChooseSqlSavePath`, `ReadSqlFile`, `SaveSqlFile`, `StatSqlFiles`) và `Events.On` khi mock cũ thay cả module; case gọi `closeTab` trên tab nháp **có ký tự không trắng** mà mong đóng ngay: hành vi cũ "đóng ngay" → mới "hiện `SqlFileChoiceModal`" (Q36=B), sửa bằng cách mock modal trả `'secondary'` hoặc đổi query về `''`, ghi rõ lý do trong comment.
  - `frontend/src/test/pages/sql/components/SqlTabLabel.test.tsx`: case render tab nháp có query khác rỗng: hành vi cũ không có chấm → mới có chấm `role="img"` (Q36=B); chỉ được sửa assert đếm phần tử con nếu có.

## Checklist verifier
- [ ] Coverage include (Branches C1 và Lines ≥ 95% mỗi file): `src/pages/sql/utils/sqlFile.ts`, `src/pages/sql/stores/sqlTabStore.ts`, `src/pages/sql/modals/fileChoice/SqlFileChoiceModal.tsx`, `src/pages/sql/components/SqlTabActionBar.tsx`, `src/pages/sql/components/SqlTabDetail.tsx`, `src/pages/sql/components/SqlTabLabel.tsx`, `src/pages/sql/SqlWorkspace.tsx`, `src/components/layouts/MainLayout.tsx`.
- [ ] Go: `go build ./...`, `go vet ./...`; go-tester đã chạy test tạm cho `internal/modules/db` (B12, B13) và `internal/modules/setting` (B14), RG-B12-01, RG-B14-01..02 pass, file `*_test.go` tạm đã xoá (`git status` không có `_test.go` mới).
- [ ] Bindings: `go tool wails3 generate bindings -f "-tags=wailsgen" -clean=true -ts` (skill `wails3-bindings` phần kiểm tra) → thêm `ChooseSqlFiles`, `ChooseSqlSavePath`, `ReadSqlFile`, `SaveSqlFile`, `StatSqlFiles` trong `dbhandler`; model `ReadSqlFileOutput` có đủ 6 field có kiểu (không phải `any`); `SqlTabItem.file`; event `db:sql-files-dropped`; không có `SqlFilesDropped`; method cũ không đổi (RG-B13-02); `tsc --noEmit` qua.
- [ ] Message `DBE018`–`DBE022`, confirm `C000016`–`C000017`, 20 key `sqlTab` mới có đủ 7 ngôn ngữ (`en`, `vi`, `ja`, `zh-CN`, `zh-TW`, `ru`, `de`), `en` khớp §11.4.3/§11.4.4.
- [ ] `bun run lint` (biome + oxlint) qua.
- [ ] Không sqlc.
- [ ] Test tay (cần `s3b_file.dll` từ branch native): các mục ở "Tiêu chí xong của branch"; RG-B12-02, RG-B13-01, RG-F15-04; rủi ro 51 (hộp thoại Save có hỏi ghi đè file đã có không — ghi kết quả), 53 (thả lên header), 54 (đo thời gian mở file 10 MB và cảm nhận gõ, ghi số).
- [ ] `git diff --stat` chỉ chạm file ở các task B12–B14, F10–F15 và `frontend/bindings/**`.

## Checklist review
- [ ] Bất biến: mọi lời gọi file Go dùng `context.Background()` và `fileFail` (không `failCall`); `Module.Loaded()` chỉ phản ánh `s3b_db.dll`; `statFiles` với danh sách rỗng không nạp DLL.
- [ ] Bất biến: `ReadSqlFile` chuyển nguyên raw (không `json.Unmarshal` nội dung); `MarshalJSON` chỉ nằm trong file `!wailsgen`.
- [ ] Bất biến: `handleDrop` của bucket không đổi; listener `main.go` gọi bucket trước rồi db; db chỉ phát khi `data-drop-kind="sql"`.
- [ ] Bất biến: `closeTab` chỉ hỏi khi `isTableDirty` (C000012, như cũ) hoặc `isTabUnsaved`; tab nháp rỗng/khoảng trắng đóng đồng bộ; `closeProfileTables`, `clearProfile`, `reset` không hỏi (RG-F11-01..05, RG-F11-10).
- [ ] Bất biến: sau mỗi `await` trong `openFiles`, `saveTab`, `reopenTab` kiểm lại tab còn tồn tại/trùng trước khi `set`; `busyTabs` luôn được xoá trong `finally`.
- [ ] Bất biến: `dirty` sau lưu = so nội dung hiện tại với nội dung đã gửi; `reopenTab` đặt query trước khi editor `dispatch` để không bật `dirty`.
- [ ] Hành vi cũ đọc lại: RG-B13-01, RG-F11-01..11, RG-F13-01..02, RG-F14-01, RG-F15-01..03.
- [ ] Rủi ro cần nhìn kỹ: Save as vào đường dẫn đang mở ở tab khác (rủi ro 60, chấp nhận); thả trước `tabsReady` (rủi ro 61); `Ctrl+S` khi focus ở Combobox/menu vẫn trong `Paper` nên vẫn lưu (chủ ý); không log nội dung file ở Go.
- [ ] UI: chỉ dùng wrapper `components/buttons/Button`, `ActionIcon` có `tooltip`; kích thước rem; chấm chưa lưu tròn đều ở 3 cỡ; toolbar không tràn ở 1024 px cỡ large.
- [ ] Không được đổi: `internal/modules/bucket/**`, `internal/handlers/bucket_handler.go`, `rust/**`, `build/**`, `frontend/src/pages/sql/components/sqlEditor/**`, `frontend/src/components/modals/confirm/ConfirmModal.tsx`, `frontend/src/common/utils/modalUtils.ts`, `frontend/src/components/tabs/**`, `frontend/src/pages/s3/**`.

## Tiêu chí xong của branch
- [ ] Bấm Open hoặc `Ctrl+O` → hộp thoại lọc `*.sql`, chọn 3 file → 3 tab, tên tab là tên file, chưa gắn profile; chọn lại 1 file đã mở → chỉ chuyển tới tab đó.
- [ ] File 11 MB → toast `DBE020`, không tạo tab; file không có quyền → `DBE019`; file bị xoá giữa lúc chọn → `DBE018`.
- [ ] Nút encoding hiện đúng tên cho 9 encoding; "Mở lại với" đổi nội dung; sửa rồi `Ctrl+S` giữ encoding, BOM, kiểu xuống dòng (so byte).
- [ ] Tab Shift_JIS gõ emoji rồi `Ctrl+S` → `C000017`, file không đổi; OK → hộp thoại Save as, lưu UTF-8.
- [ ] Sửa file bằng Notepad rồi `Ctrl+S` → modal Overwrite / Save as / Cancel; xoá file rồi `Ctrl+S` → modal Save to same path / Save as / Cancel.
- [ ] Tab nháp có chữ và tab file đã sửa có chấm cam; đóng → modal Save / Don't save / Cancel; tab nháp rỗng đóng ngay; ngắt kết nối/xoá profile/đóng database không hỏi.
- [ ] Chế độ SQL thả 2 `.sql` + 1 `.txt` + 1 thư mục → 2 tab, toast bỏ qua 2; chế độ S3 thả vẫn upload.
- [ ] Mở lại app → tab file giữ đường dẫn, encoding, nội dung, dấu chưa lưu; file đã xoá → toast `filesMissing`.
- [ ] Mở file `.sql` khi chưa Connect → `s3b_db.dll` chưa nạp (`memprobe` `nativeLoaded=false`).
- [ ] Chuỗi mới đủ 7 ngôn ngữ; toolbar, nhãn tab, modal đúng ở small/medium/large.
