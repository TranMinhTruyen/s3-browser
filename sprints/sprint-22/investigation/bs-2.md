# Điều tra bổ sung #1 (tiếp) — mục 2 R3 kết nối không mật khẩu, mục 3 R2 — 2026-12-17

## 2. R3 (Q4): kết nối server không mật khẩu
Go (`internal/modules/db/`):
| Symbol | Vị trí | Dữ kiện |
|---|---|---|
| `profileParams(profile sqlc.DbProfile) (openParams, error)` | `submodule_conn_mng.go:121-136` | `parseConfig` -> `configParams`; giải mã `profile.Secret` chỉ khi `Provider != sqlite && Secret.Valid && Secret.String != ""` (dòng 130); không có secret thì `Password` rỗng, không lỗi |
| `configParams(provider, cfg) (openParams, error)` | `:139-158` | sqlite: `Path/ReadOnly`; 6 provider mạng: `Host/Port/Database/Username` + `tlsParams`; `Database` rỗng -> `defaultDatabases[provider]`, SslMode rỗng -> `defaultSslMode`; provider lạ -> `errUnsupported`. Không đọc mật khẩu |
| `connect(ctx, profileId)` | `:220-253` | đã kết nối thì `Body=true`; `SelectDbProfileById` (lỗi DBE012); `profileParams` (DBE001/DBE012); `open` (`:199`) rồi `attach`; lỗi mở qua `failCall(..., map{"path": p.Path})` |
| `open` | `:199-207` | lỗi native `openFailed` + driver mạng => `openError{params database/host/port}` => DBE016 (`failCall` `submodule_native_mng.go:271`); SQLite giữ DBE002 (`errorCodeMessage` `:229`) |
| `inputParams` | `submodule_profile_mng.go:297-332` | `Id` rỗng: `validateConfig` + `configParams`, `Password = in.Profile.Secret`; có `Id`: `profileParams(stored)`, `Secret` nhập (nếu khác rỗng) thay mật khẩu đã lưu. Dùng chung cho `ConnectDbWithInput` và `TestDbConnection` |
| `connectInput` | `submodule_profile_mng.go:354` (sau `paramsFail`) | tạo/cập nhật profile chỉ sau khi mở thành công; `SavePassword` quyết định lưu secret |
- "Có secret" ở FE = `profile.hasSecret`: [connectProfile.ts:14-16](frontend/src/pages/sql/utils/connectProfile.ts) — provider khác sqlite và `!hasSecret` thì mở `DbProfileModal.show({profile, mode:'connect'})`; ngược lại `connectDbProfile`. Không có cách phân biệt "server không cần mật khẩu" với "chưa lưu mật khẩu" (memory sprint-21: server không cần mật khẩu vẫn mở modal mỗi lần).
- FE: `connectDbProfile(key)` [dbProfileStore.ts:200-207](frontend/src/pages/sql/stores/dbProfileStore.ts) (`ConnectDb {profileId}` rồi `setConnected`); `connectWithInput(input, signal)` `:209-228` (`ConnectDbWithInput`, huỷ thì `loadDbProfiles()`, thành công ghi `fromOutput(output,true)`); `toConnectDbInput(values, id)` [dbProfileSchema.ts:158-161](frontend/src/pages/sql/modals/dbProfile/dbProfileSchema.ts) = `{profile: toDbProfileInput(values,id), savePassword: provider !== 'sqlite' && values.savePassword}`, `secret: values.password` (`:154`). Modal gọi `connectWithInput(toConnectDbInput(values, profile?.id), getSignal())` [DbProfileModal.tsx:133](frontend/src/pages/sql/modals/dbProfile/DbProfileModal.tsx).
- Mã lỗi khi sai mật khẩu: Rust mọi driver mạng trả `OPEN_FAILED` (`protocol/mod.rs:20`), Go => DBE016 ("Cannot connect to database [{database}] on {host}:{port}.", `frontend/src/locales/en/messages/ipcMessage.json:112`); **không có mã riêng cho sai mật khẩu**. Nội dung `native.Message` chứa lỗi gốc:
  - PostgreSQL: `postgres/mod.rs:256-277` đánh dấu `auth` khi SQLSTATE bắt đầu `28` (28P01 sai mật khẩu, 28000 gồm pg_hba) nhưng chỉ để giữ lỗi này không bị ghi đè; mã vẫn `OPEN_FAILED`.
  - MySQL/MariaDB `mysql/mod.rs:215-228`; SQL Server `sqlserver/mod.rs:150-177`; Redis `redis/mod.rs:130-136,195` (lỗi server `WRONGPASS`); MongoDB `mongodb/mod.rs:179-201,233,311` (lỗi lệnh dạng `Unauthorized (13)`; mongo mở được client không xác thực rồi lỗi ở lệnh đầu, chưa xác minh bằng chạy thật).
  - Test: `rust/tests/dispatch_open.rs:78,94,115,261,290` (cổng đóng => `openFailed`); không có test sai mật khẩu ở nhóm không Docker.

## 3. R2: thân hàm profile S3 (`internal/modules/profile/submodule_file_mng.go`)
| Symbol | Dòng | Dữ kiện (phần dùng lại được / gắn với S3) | Nơi gọi |
|---|---|---|---|
| `exportAction(input models.ExportProfileInput) models.Output[string]` | 51-53 | `exportTo(input, m.chooseSavePath)` | `module.go:304` |
| `exportTo(input, choosePath func(filename string)(string,error))` | 57-121 | Chung được: kiểm `IncludeSecret` + mật khẩu `>= 8` rune (PFE015), `choosePath` (huỷ / path rỗng => body rỗng), ép đuôi `.json`, `WriteFile(0o600)`, message PFS004. Gắn S3: `SelectConnectionProfileById`, `parseAuthConfig`, `m.auth.open(row)` (secret), PFE003/PFE010 | `exportAction` |
| `chooseSavePath(filename)` | 113-123 | `Dialog.SaveFile` filter "JSON files" `*.json`, `AttachToWindow(Current())` | `exportAction` |
| `buildProfileFile(row, config, secrets plainSecrets, password) ([]byte, error)` | 125-163 | Gắn S3 (`sqlc.ConnectionProfile`, `models.AuthConfig`). Chung được: `utils.SealWithPassword(plain, password, secretAAD(file.Profile))`, `json.MarshalIndent`; `profileFile{Format, Version, Profile, Secret}` | `exportTo:98` |
| `safeFileName(name)` | 165-188 | Hàm thuần: ASCII-fold (`cnst.ASCIIFolds`), `_` ngăn cách, tên Windows dành riêng (`cnst.WindowsReservedNames`), rỗng => `"profile"` | `exportTo:84` |
| `chooseImportAction()` | 203-231 | Dialog mở file `*.json`; `readFile`; trả `ImportFileOutput{Path, Name, Encrypted}` | `module.go:310` |
| `importAction(input models.ImportProfileInput) (importedProfile, *models.Message)` | 233-291 | Chung: mật khẩu `>= 8` rune khi có `file.Secret`; `utils.OpenWithPassword`; PFE012 (`utils.ErrInvalidSealed`)/PFE014. Gắn S3: `SelectAllConnectionProfile` (tên đã dùng), `clearMissingPaths(&p.AuthConfig)`, `allowMissingCertKey`, `ConnectionProfileInput` | `module.go:319` |
| `readFile(path) (profileFile, *models.Message)` | 294-324 | Mở file, `io.LimitReader(maxImportFileSize+1)` (1 MiB `:25`), `parseProfileFile`, `unsupportedVersionError` => PFE013, lỗi khác PFE012/PFE011 | `chooseImportAction:238`, `importAction:234` |
| `uniqueName(name, taken map[string]struct{}) string` | 327-340 | Thuần: `name`, nếu trùng `name (n)` n từ 2, cắt rune theo `maxProfileNameLen`=100 (`:27`) | `importAction:273` |
| `clearMissingPaths(cfg *models.AuthConfig) []string` | 348-374 | Gắn S3 (5 trường `certFile/keyFile/caFile/configFile/credentialsFile`); dùng `expandHome` (`:391`) + `isUnsafePath` + `os.Stat` | `importAction:269` |
| `isUnsafePath(path) bool` | 380-388 | Thuần: UNC `\\`, `//`, `\\?\`, `\\.\`, `\??\`, volume khác `X:` => true | `clearMissingPaths:364` |
- Không có nơi gọi nào của các hàm này ngoài `internal/modules/profile/` (grep `exportAction|chooseImportAction|uniqueName(|safeFileName(|clearMissingPaths(|isUnsafePath(` trong `internal`). Hàm đọc `readFile` cùng tên khác ở `db/submodule_sql_file_mng.go:149` (đọc file SQL bằng `s3b_file.dll`, không liên quan).
- Phía SQL hiện: `notifyNoBackend` ([sqlToast.ts:4-8](frontend/src/pages/sql/utils/sqlToast.ts), có `TODO` dòng 4) gắn vào `SqlHeaderButtonGroup.tsx:38` (Import) và `DbProfiles.tsx:436` (menu Export); test `test/pages/sql/utils/sqlToast.test.tsx:17`.
- **Mở SQLite không tồn tại: báo lỗi, không tạo file.** `rust/src/drivers/sqlite/mod.rs:121` `.create_if_missing(false)`; lỗi sqlx => `open_error` (`:51-57`) => `OPEN_FAILED` (hoặc `NOT_A_DATABASE` khi không phải SQLite) => Go DBE002/DBE003 (`submodule_native_mng.go:229-231`). Go chọn file `submodule_profile_mng.go:458` (filter "SQLite database" `*.db;*.sqlite;*.sqlite3;*.db3`).

