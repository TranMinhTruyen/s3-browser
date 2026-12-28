# Plan SP-22/sql_profile_transfer (R2, phần `notifyNoBackend` của R6)

- Câu trả lời liên quan: Q3=A
- Hợp đồng dùng chung cần đọc thêm: không có

## Thứ tự chạy
- Tuần tự toàn bộ: B1 → go-tester (chạy RG của S3) → B2 → sinh bindings → go-tester → F1 → F2 → react-tester

## Hiện trạng và bảng tác động
Căn cứ: `investigation.md` §2; `investigation/bs-2.md` mục 3 (hàm nào thuần, hàm nào gắn S3).

| Symbol bị sửa | Vị trí | Loại thay đổi | Rủi ro | RG | Nơi gọi / test |
|---|---|---|---|---|---|
| `safeFileName`, `uniqueName`, `isUnsafePath`, `expandHome`, `readFile`, `chooseSavePath`, `chooseImportAction`, phần mã hoá trong `buildProfileFile`/`importAction` | `internal/modules/profile/submodule_file_mng.go`, `profile_file.go` | chuyển chỗ, hành vi giữ nguyên | high | RG-B1-01..04 | bs-2 mục 3 |
| `db.Module`, `db_handler.go` | `internal/modules/db/`, `internal/handlers/` | thêm method | low | RG-B2-01 | §2 |
| `ExportProfileModal`, `ImportPasswordModal` | `pages/s3/modals/profile/` | đổi props | medium | RG-F1-01 | §2.3 |
| `S3HeaderButtonGroup`, `ConnectionProfiles` | `pages/s3/navbar/` | nơi gọi modal | low | RG-F1-01 | §2.3 |
| `notifyNoBackend` | `pages/sql/utils/sqlToast.ts` | xoá hàm; file giữ `truncateSql` | low | không cần: thay bằng chức năng thật | §2.3 |

## Quyết định kỹ thuật
- Phần mã hoá, đọc file, hộp thoại dùng chung đưa sang `internal/pkg/utils`; hai module gọi cùng một bản — căn cứ: tiêu chí "không viết bản thứ hai", module không gọi module (`go.md`).
- File SQL: `format` `"s3browser-db-profile"`, `version` 1. AAD của secret là mảng JSON `[format, provider, host, port, username]`, nên sửa host trong file thì không giải mã được.
- Nhập file khác loại báo lỗi rõ ở cả hai phía: phía SQL nhận ra file S3 thì báo DBE031 chỉ đúng chỗ nhập; phía S3 giữ PFE012 vì tiêu chí chỉ cần "lỗi rõ ràng, không tạo profile" và PFE012 đã nói file không hợp lệ.
- Không xuất `noPassword`: cờ phụ thuộc server mà máy nhập nhìn thấy, nhập xong hỏi lại một lần.
- `CaFile` không tồn tại trên máy nhập: xoá và cảnh báo. `FilePath` của SQLite: giữ và cảnh báo, vì cấu hình bắt buộc có đường dẫn; người dùng sửa profile để chọn lại.
- Đường dẫn UNC hoặc dạng thiết bị (`isUnsafePath`): `CaFile` bị xoá như không tồn tại, không `os.Stat`; `FilePath` dạng này thì từ chối cả file (DBE029) để mở profile không chạm máy lạ.
- Import không kết nối, trùng tên thêm ` (2)`, giới hạn 1 MiB, mật khẩu từ 8 ký tự — như S3.

## Hợp đồng giữa các lớp
### Go ↔ Frontend (binding, model, event)
Handler mới trong `internal/handlers/db_handler.go`, dùng lại model của profile S3 (`models.ExportProfileInput`, `models.ImportFileOutput`, `models.ImportProfileInput`):
```go
func (h *DbHandler) ExportDbProfile(input models.ExportProfileInput) models.Output[string]
func (h *DbHandler) ChooseDbImportFile() models.Output[models.ImportFileOutput]
func (h *DbHandler) ImportDbProfile(input models.ImportProfileInput) models.Output[models.DbProfileOutput]
```
Body rỗng và `Result=true` khi người dùng huỷ hộp thoại, như S3.

File xuất ra:
```json
{
  "format": "s3browser-db-profile",
  "version": 1,
  "profile": {
    "name": "Orders", "color": "#d0ebff", "provider": "postgres",
    "config": { "host": "db", "port": 5432, "database": "orders", "username": "app", "sslMode": "prefer" }
  },
  "secret": { "…": "cùng cấu trúc SealWithPassword của file S3; nội dung rõ là {\"password\":\"…\"}" }
}
```
`secret` chỉ có khi `includeSecret` và profile có mật khẩu đã lưu. `provider` dùng đúng hằng provider của module db.

### Tên symbol Go (test của go-tester đã dùng; giữ đúng)
- `internal/pkg/utils`: `SafeFileName`, `IsUnsafePath`, `ExpandHome`, `UniqueName(name string, taken map[string]struct{}, maxRunes int) string`, `ReadLimited`, `WriteJSONFile`, `ChooseSaveJSON`, `ChooseOpenJSON`, hằng `MinExportPasswordLen`, `MaxImportFileSize` (chữ ký ở B1 bước 2).
- Package `db`: field `Module.profileFileMng` (submodule trong `submodule_profile_file_mng.go`); method module `Module.ExportDbProfile(models.ExportProfileInput)`, `Module.ChooseDbImportFile()`, `Module.ImportDbProfile(models.ImportProfileInput)`, kiểu trả như handler; submodule `profileFileMng.exportTo(input models.ExportProfileInput, choosePath func(filename string) (string, error)) models.Output[string]` như `exportTo` của S3; hằng mã message `DBE027`..`DBE033`, `DBS003`, `DBS004`, `DBW002` đặt tên đúng mã.
- `exportTo` gọi `choosePath(utils.SafeFileName(name) + ".json")`; đường dẫn chọn không có đuôi `.json` (không phân biệt hoa thường) thì thêm `.json` trước khi ghi — như S3 (`submodule_file_mng.go:85-96`).
- `DBW002.fields`: tên trường dùng đúng chữ `SQLite file`, `CA certificate` (cách nối theo assert trong `submodule_profile_file_mng_test.go`).

### Message code mới
| Mã | Loại | Nội dung en | Params |
|---|---|---|---|
| DBE027 | Error | Cannot export profile [{name}]. | `name` |
| DBE028 | Error | Cannot read the profile file (it may be larger than 1 MiB). | |
| DBE029 | Error | The file is not a valid S3Browser database profile file. | |
| DBE030 | Error | Profile file version {version} is not supported. | `version` |
| DBE031 | Error | This file contains an S3 profile. Import it in S3 mode. | |
| DBE032 | Error | Wrong password, or the file is damaged. | |
| DBE033 | Error | Enter a password of at least 8 characters. | |
| DBS003 | Success | Export profile [{name}] success. | `name` |
| DBS004 | Success | Profile [{name}] imported. | `name` |
| DBW002 | Warn | Profile [{name}] imported. These file paths do not exist on this computer: {fields}. Edit the profile to choose them again. | `name`, `fields` |

### Key i18n mới
Không có. Xoá `sqlNavbar:toast.noBackend` ở 7 ngôn ngữ.

## Task backend (go-backend)
### B1: Đưa phần dùng chung của file profile sang `internal/pkg/utils` (R2)
- Mục tiêu: hai module dùng một bản mã; phía S3 không đổi hành vi.
- File: `internal/pkg/utils/profile_file.go` (tạo), `internal/pkg/utils/path.go` (tạo), `internal/modules/profile/submodule_file_mng.go` (sửa), `internal/modules/profile/profile_file.go` (sửa)
- Bước thực hiện:
  1. `path.go`: chuyển nguyên `isUnsafePath`, `expandHome`, `safeFileName` thành hàm export `IsUnsafePath`, `ExpandHome`, `SafeFileName`.
  2. `profile_file.go` (utils): hằng `MinExportPasswordLen = 8`, `MaxImportFileSize = 1 << 20`; `UniqueName(name string, taken map[string]struct{}, maxRunes int) string`; `ReadLimited(path string, max int64) ([]byte, error)`; `ChooseSaveJSON(app *application.App, filename string) (string, error)`; `ChooseOpenJSON(app *application.App) (string, error)`; `WriteJSONFile(path string, data []byte) error` (thêm đuôi `.json` do nơi gọi làm như cũ, quyền `0o600`).
  3. Module profile gọi các hàm trên; xoá bản cũ. `buildProfileFile`, `importAction`, `clearMissingPaths`, `parseProfileFile` ở lại vì gắn kiểu S3; chúng tiếp tục dùng `utils.SealWithPassword`, `utils.OpenWithPassword`.
- Hành vi cũ phải giữ: RG-B1-01..04, gồm chữ nhãn hộp thoại, filter `*.json`, mã PFE.
- Không được làm: đổi `secretAAD`, số vòng PBKDF2, định dạng file S3; để `internal/pkg/utils` import `internal/modules`.
- Tiêu chí xong: file S3 xuất từ bản trước sprint nhập được; `go vet` không báo vòng import.
- Cần sinh lại bindings: không | sqlc: không

### B2: Export, Import profile SQL (R2)
- Mục tiêu: ba handler theo hợp đồng.
- File: `internal/modules/db/submodule_profile_file_mng.go` (tạo), `internal/modules/db/module.go` (sửa), `internal/handlers/db_handler.go` (sửa), file mã message của module db (sửa)
- Bước thực hiện:
  1. Kiểu nội bộ `dbProfileFile{Format, Version, Profile, Secret}` theo JSON ở hợp đồng.
  2. `exportTo(input, choosePath)`: `IncludeSecret` và mật khẩu dưới 8 ký tự → DBE033. Đọc profile (lỗi → DBE012). Giải mã secret bằng KeyManager như `profileParams`. Chọn đường dẫn theo mục Tên symbol Go (tên gợi ý, ép đuôi `.json`), huỷ → body rỗng. Ghi file; lỗi → DBE027; xong → DBS003, body là đường dẫn. Cấu hình xuất ra đặt `NoPassword = false`.
  3. `chooseImport()`: mở hộp thoại (lỗi mở hộp thoại → DBE013 có sẵn "Cannot open the file dialog.", không thêm mã mới; huỷ → body rỗng), `ReadLimited` (lỗi hoặc quá lớn → DBE028), đọc phần đầu file: `format` là của S3 → DBE031; khác nữa hoặc JSON hỏng → DBE029; `version` khác 1 → DBE030. Trả `{path, name, encrypted}`.
  4. `importFile(input)`: đọc và kiểm lại như bước 3. Có `secret`: mật khẩu dưới 8 ký tự → DBE033, giải mã sai → DBE032. Xử lý `CaFile`, `FilePath` theo mục Quyết định. Tên: cắt 100 ký tự, `UniqueName` theo profile SQL đang có. Gọi `create` với `DbProfileInput` (đi qua `validateConfig` nên cấu hình sai → DBE029, không ghi gì). Xong → DBS004, hoặc DBW002 khi có đường dẫn không tồn tại (`fields` là tên trường: `SQLite file`, `CA certificate`).
  5. Không log mật khẩu, secret, nội dung file.
- Tiêu chí xong: với mỗi provider, xuất có mật khẩu rồi nhập → profile mới bằng cấu hình cũ, kết nối được bằng `ConnectDb`.
- Cần sinh lại bindings: có | sqlc: không

## Task frontend (react-frontend)
### F1: Tổng quát hoá hai modal (R2)
- Mục tiêu: modal không gắn cứng handler S3.
- File (sửa, di chuyển): `frontend/src/pages/s3/modals/profile/{ExportProfileModal,ImportPasswordModal}.tsx` → `frontend/src/components/modals/profileFile/`; `frontend/src/components/modals/lazyModals.ts`, `frontend/src/pages/s3/navbar/{S3HeaderButtonGroup,ConnectionProfiles}.tsx`; file locale của hai modal giữ chỗ và namespace cũ
- Bước thực hiện:
  1. Props mới:
     ```ts
     type ExportProfileModalProps = {
       profile: { id: string; name: string };
       hasSecret: boolean;
       onExport: (input: ExportProfileInput, signal: AbortSignal) => Promise<string | null>;
     };
     type ImportPasswordModalProps<T> = {
       path: string; name: string;
       onImport: (input: ImportProfileInput, signal: AbortSignal) => Promise<T | null>;
     };
     ```
     `hasSecret` thay cho phép kiểm `savedSecrets`; điều kiện hỏi `C000011` và mọi validate giữ nguyên.
  2. `lazyModals.ts`: hai hàm `showExportProfileModal`, `showImportPasswordModal` nhận props mới.
  3. Nơi gọi S3 truyền `onExport: (i, signal) => callIPC(ExportProfile, [i], { signal })` và tương ứng `ImportProfile`.
- Hành vi cũ phải giữ: RG-F1-01.
- Tiêu chí xong: luồng export, import S3 như trước.

### F2: Nối Import, Export vào SQL (R2, R6)
- Mục tiêu: hai chức năng SQL chạy thật.
- File: `frontend/src/pages/sql/navbar/{SqlHeaderButtonGroup,DbProfiles}.tsx` (sửa), `frontend/src/pages/sql/stores/dbProfileStore.ts` (sửa), `frontend/src/pages/sql/utils/sqlToast.ts` (sửa: xoá `notifyNoBackend` và comment TODO, giữ `truncateSql`), `frontend/src/locales/<7 ngôn ngữ>/pages/sql/sqlNavbar.json` và `messages/ipcMessage.json` (sửa)
- Bước thực hiện:
  1. `dbProfileStore.addImported(output: DbProfileOutput)`: thêm vào `dbProfiles` với `isConnected: false`.
  2. `SqlHeaderButtonGroup`: nút FileUp gọi `onClickImport`: ref chặn bấm đôi và `loading` khi đang chạy; `ChooseDbImportFile` → đường dẫn rỗng thì dừng; `encrypted` → `showImportPasswordModal`; ngược lại gọi `ImportDbProfile` với `password: ''`; có kết quả → `addImported`.
  3. `DbProfiles`: mục Export gọi `showExportProfileModal({ profile: { id, name }, hasSecret: profile.hasSecret, onExport })`. SQLite có `hasSecret=false` nên modal khoá ô "kèm mật khẩu" như S3 khi không có secret.
  4. Xoá `notifyNoBackend` (giữ `truncateSql` cùng file, không đổi, test của nó giữ nguyên) và key i18n.
- 3 cỡ giao diện: dùng lại modal có sẵn, không thêm khung mới.
- Tiêu chí xong: nhập xong thẻ mới hiện ngay ở cuối danh sách, chưa kết nối; grep `noBackend|notifyNoBackend` ra 0.

## Test
### Case mới
| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|
| B2 | go-tester | export rồi import | 7 provider × có/không secret → cấu hình bằng nhau, secret giải mã đúng |
| B2 | go-tester | import | file S3 → DBE031; JSON hỏng, provider lạ, `format` lạ → DBE029; version 2 → DBE030; trên 1 MiB → DBE028; sai mật khẩu, sửa host trong file → DBE032; mỗi trường hợp số profile không đổi |
| B2 | go-tester | import | tên trùng → ` (2)`; `CaFile` mất → DBW002 và rỗng; `FilePath` mất → DBW002 và giữ; `FilePath` UNC → DBE029 |
| B2 | go-tester | import file SQL vào module profile S3 | PFE012, không tạo profile |
| F1 | react-tester | hai modal | `hasSecret` đúng/sai; `onExport` trả `null` → modal ở lại |
| F2 | react-tester | `SqlHeaderButtonGroup`, `DbProfiles` | huỷ hộp thoại; file mã hoá và không; bấm đôi → một lần gọi; lỗi → không thêm thẻ |

### Test hồi quy
| Mã | Tester | Đối tượng (qua nơi gọi) | Chuẩn bị | Thao tác (hành vi cũ) | Mong đợi cũ |
|---|---|---|---|---|---|
| RG-B1-01 | go-tester | `profile.Module.ImportProfile` | file S3 tạo từ commit gốc, mỗi `authType` một file, có và không secret | nhập | profile đúng, PFS001 hoặc PFW001 |
| RG-B1-02 | go-tester | `ExportProfile` qua `exportTo` | profile đủ secret | xuất, đọc lại | JSON cùng cấu trúc, quyền file, PFS004 |
| RG-B1-03 | go-tester | `importAction` | file hỏng, sai mật khẩu, quá lớn, version lạ | nhập | PFE011, PFE012, PFE013, PFE014, PFE015 như cũ |
| RG-B1-04 | go-tester | `UniqueName`, `SafeFileName`, `IsUnsafePath` | tên có dấu, tên dành riêng của Windows, tên 100 ký tự, UNC | gọi | kết quả như hàm cũ |
| RG-B2-01 | go-tester | `module.CreateDbProfile` | 7 provider | tạo | như cũ |
| RG-F1-01 | react-tester | `S3HeaderButtonGroup`, `ConnectionProfiles` | mock IPC | export, import S3 | số lần gọi, tham số, toast như cũ |

- Test cũ phải pass nguyên trạng: `S3HeaderButtonGroup.test.tsx`, `ConnectionProfiles*.test.tsx`, `test/pages/sql/navbar/**` trừ các case dưới.
- Test cũ được phép sửa theo plan: `ExportProfileModal.test.tsx`, `ImportPasswordModal.test.tsx`: chuyển sang `test/components/modals/profileFile/`, đường dẫn import và props (R2), assert giữ nguyên; `ConnectionProfiles.test.tsx` (assert tham số `showExportProfileModal`), `S3HeaderButtonGroup.test.tsx` (assert tham số `showImportPasswordModal`): chỉ đổi object props theo F1 bước 1 (thêm `hasSecret`, `onExport`/`onImport`), số lần gọi và các assert khác giữ nguyên; `SqlHeaderButtonGroup.test.tsx`, `DbProfiles.test.tsx`: case toast "noBackend" → gọi handler thật; `sqlToast.test.tsx`: chỉ bỏ case `notifyNoBackend`, case `truncateSql` giữ nguyên; `lazyModals.test.ts`: đường dẫn.

## Checklist verifier
- [ ] package Go: `internal/modules/profile`, `internal/modules/db`, `internal/pkg/utils`.
- [ ] binding có `ExportDbProfile`, `ChooseDbImportFile`, `ImportDbProfile`.
- [ ] coverage include: hai modal ở chỗ mới, `SqlHeaderButtonGroup.tsx`, `DbProfiles.tsx`, `dbProfileStore.ts`.

## Verify Playwright
| Case | Yêu cầu | Thao tác chính → kết quả phải thấy | Cách chạy | Docker profile |
|---|---|---|---|---|
| VF-SPT-01 | R2 | Chuột phải profile có mật khẩu đã lưu → Export → không tick kèm mật khẩu → hộp `C000011`; mật khẩu 7 ký tự → lỗi ở ô | auto-ui | không cần |
| VF-SPT-02 | R2 | Ghi file mẫu mỗi provider vào thư mục tạm, nhập bằng `callBackend` `ImportDbProfile`, tải lại app → thẻ mới đủ cấu hình trong modal Edit; PostgreSQL kết nối được | auto-ui | `db` |
| VF-SPT-03 | R2 | `callBackend` `ImportDbProfile` với file S3, file hỏng, sai mật khẩu → đúng mã lỗi, số thẻ không đổi; `ImportProfile` với file SQL → PFE012 | auto-ui | không cần |
| VF-SPT-04 | R2 | Hộp thoại Lưu và Mở của Windows: xuất rồi nhập lại, huỷ giữa chừng | manual | không cần |

## Checklist review
- [ ] bất biến: secret không nằm trong file khi không chọn kèm; không log secret; lỗi bất kỳ thì không có profile mới.
- [ ] định dạng và AAD của file S3 không đổi một byte (RG-B1-01, RG-B1-02).
- [ ] không được đổi: schema DB, KeyManager, `password_cipher.go`.

## Tiêu chí xong của branch
- [ ] Xuất và nhập chạy với cả 7 DB; file sai loại báo lỗi rõ ở cả hai chiều.
- [ ] Không còn `notifyNoBackend`.
