# Plan SP-21/query_file_types (R5)

- Thứ tự: branch 5/9. Tách từ `origin/SP-21/release` sau khi PR `SP-21/table_data_commit` đã merge (Q2). Dùng `Provider` 7 giá trị (branch 2, 3).
- Hợp đồng dùng: `plan.md` §4.2.3 (`ChooseSqlFiles`, `ChooseSqlSavePath`), §4.4 nhóm R5.
- Câu trả lời / quyết định liên quan: `plan.md` §3 mục R5 (FE truyền nhãn bộ lọc đã dịch; ngôn ngữ editor theo provider, không theo đuôi file).
- Đối chiếu code 2026-12-10 (release 39a5526, sau #65–#69): các file và dòng ghi dưới đây đã kiểm lại; branch 1–4 không chạm phần file query.

## Thứ tự chạy
- Tuần tự toàn bộ: B5 (go-backend) → `go tool wails3 generate bindings -f "-tags=wailsgen" -clean=true -ts` → go-tester (test tạm, xoá sau khi chạy) → F10 (react-frontend) → react-tester. Không nhóm song song: F10 cần binding `ChooseSqlFilesInput` và field mới của `ChooseSqlSavePathInput` do B5 sinh ra.

## Task native (rust-native)
không có (`s3b_file.dll` không ràng buộc đuôi — investigation 5.2).

## Task backend (go-backend)

### B5: Bộ lọc Open/Save và lọc đuôi file thả vào theo nhóm (R5)
- Mục tiêu: hộp thoại Open có 4 bộ lọc ("All query files" mặc định, SQL, MongoDB, Redis); Save as lọc và tự thêm đuôi theo nhóm; kéo thả nhận 5 đuôi.
- File:
  - `models/db/sql_file_input.go` (sửa), `models/alias.go` (sửa: re-export `ChooseSqlFilesInput`)
  - `models/db/sql_file_output.go` (sửa: chỉ comment `Skipped` "không phải file query")
  - `internal/modules/db/submodule_sql_file_mng.go` (sửa)
  - `internal/modules/db/module.go` (sửa: chữ ký `ChooseSqlFiles`), `internal/handlers/db_handler.go` (sửa)
- Bước thực hiện:
  1. `sql_file_input.go`: thêm `ChooseSqlFilesInput{AllLabel, SqlLabel, MongoLabel, RedisLabel string}` (json `allLabel`, `sqlLabel`, `mongoLabel`, `redisLabel`); `ChooseSqlSavePathInput` thêm `Group string` (json `group`) và `FilterLabel string` (json `filterLabel`), giữ `FileName`.
  2. `submodule_sql_file_mng.go` (gần `dropKindSql`, dòng 24-25): khai báo bảng nhóm một chỗ, toàn bộ là symbol mới không export:
     - `type queryFileGroup struct { label, pattern, ext string }`
     - `var queryFileGroups = map[string]queryFileGroup{"sql": {"SQL files", "*.sql", ".sql"}, "mongodb": {"MongoDB files", "*.js;*.mongodb", ".js"}, "redis": {"Redis files", "*.redis;*.txt", ".redis"}}`
     - `const allQueryLabel = "All query files"`, `const allQueryPattern = "*.sql;*.js;*.mongodb;*.redis;*.txt"`
     - `var queryExts = []string{".sql", ".js", ".mongodb", ".redis", ".txt"}`
     - `func groupOf(name string) queryFileGroup`: `name` có trong `queryFileGroups` → nhóm đó; còn lại (gồm rỗng) → `queryFileGroups["sql"]`.
     - `func labelOr(label, fallback string) string`: `label` rỗng → `fallback`.
     - `func withDefaultExt(path string, g queryFileGroup) string`: `path` rỗng → rỗng; `filepath.Ext(path) == ""` → `path + g.ext`; còn lại (kể cả đuôi ngoài nhóm) → giữ nguyên. Thay cho khối `if path != "" && filepath.Ext(path) == ""` ở dòng 90-92.
     - `func isQueryFile(path string) bool`: `filepath.Ext(path)` khớp một phần tử `queryExts` bằng `strings.EqualFold`.
  3. `chooseFiles()` (dòng 48-70) → `chooseFiles(input models.ChooseSqlFilesInput)`: thay `AddFilter("SQL files", "*.sql")` (dòng 53) bằng 4 lời gọi theo thứ tự: `AddFilter(labelOr(input.AllLabel, allQueryLabel), allQueryPattern)`, rồi SQL (`SqlLabel`), MongoDB (`MongoLabel`), Redis (`RedisLabel`) với `labelOr(<nhãn>, <label của nhóm>)` và `pattern` của nhóm. Phần còn lại giữ nguyên (huỷ → Body rỗng, lỗi → DBE013, `sortPaths`).
  4. `chooseSavePath(input)` (dòng 72-96): `g := groupOf(input.Group)`; `SetFilename(input.FileName)`; `AddFilter(labelOr(input.FilterLabel, g.label), g.pattern)` thay dòng 77; dòng 90-92 → `path = withDefaultExt(path, g)`. Nhánh huỷ/lỗi giữ nguyên.
  5. `buildSqlFilesDropped` (dòng 183-195): điều kiện dòng 187 → `isQueryFile(p)`; doc comment ".sql" → "file query".
  6. `module.go:151-159` và `db_handler.go:139-147`: `ChooseSqlFiles(input models.ChooseSqlFilesInput) models.Output[[]string]` (truyền `input` xuống `sqlFileMng.chooseFiles`); `ChooseSqlSavePath` giữ chữ ký (input đã thêm field). Doc comment ".sql" → "file query" ở hai file này và `module.go:176` (`HandleSqlFilesDropped`), `submodule_sql_file_mng.go:24, 27, 48, 72`.
- Dùng lại: `sortPaths` (submodule_sql_file_mng.go:173), `utils.IsDialogCancelled`, mẫu nhiều đuôi `*.a;*.b` ở `submoduleProfileMng.chooseFile` (submodule_profile_mng.go:452-475).
- Hiệu năng: không chạm đường nóng.
- Hành vi cũ phải giữ: huỷ hộp thoại → Body rỗng, không toast (RG-B5-01); lỗi hộp thoại → DBE013 (RG-B5-01); thả vào vùng không phải `sql` → không phát event, bucket upload không đổi (RG-B5-02); `.sql` vẫn được nhận (RG-B5-02).
- Không được làm: không đọc đĩa hay gọi DLL khi lọc đuôi; không đổi tên event `db:sql-files-dropped`; không sửa `rust/crates/s3b_file/**`, `submodule_uploader_drop.go`.
- Phụ thuộc: không có.
- Tiêu chí xong: test Go tạm: `buildSqlFilesDropped(["a.SQL","b.js","c.mongodb","d.redis","e.txt","f.csv","g"])` → 5 đường dẫn, `Skipped=2`; `withDefaultExt("C:/x/q", groupOf("mongodb"))` → `C:/x/q.js`, `withDefaultExt("C:/x/q", groupOf(""))` → `C:/x/q.sql`, `withDefaultExt("C:/x/q.txt", groupOf("redis"))` giữ nguyên; `labelOr("", "SQL files")` → `"SQL files"`.
- Cần sinh lại bindings: có | sqlc: không

## Task frontend (react-frontend)

### F10: Open/Save as theo nhóm file và toast bỏ qua (R5)
- Mục tiêu: FE gửi nhãn bộ lọc đã dịch, chọn nhóm và tên mặc định theo provider của tab, cập nhật thông báo bỏ qua file.
- File:
  - `frontend/src/pages/sql/utils/sqlFile.ts` (sửa)
  - `frontend/src/pages/sql/stores/sqlTabStore.ts` (sửa)
  - `frontend/src/pages/sql/SqlWorkspace.tsx` (sửa: chỉ comment ".sql" → "file query")
  - `frontend/src/locales/<7>/pages/sql/sqlTab.json` (sửa)
- Bước thực hiện:
  1. `sqlFile.ts`: `export type FileGroup = 'sql' | 'mongodb' | 'redis'`; `export const fileGroupOf = (provider: Provider | null | undefined): FileGroup` (`mongodb` → `mongodb`, `redis` → `redis`, còn lại và `null`/`undefined` → `sql`); `export const defaultFileName = (group: FileGroup): string` (`query.sql`, `query.js`, `query.redis`). Bỏ `DEFAULT_FILE_NAME` (chỉ `sqlTabStore` dùng) — thay mọi chỗ dùng bằng `defaultFileName(...)`.
  2. `sqlTabStore.ts`: thêm `import { useDbProfileStore } from '@/pages/sql/stores/dbProfileStore'` (không tạo vòng import: `dbProfileStore.ts:1-12` chỉ import bindings, `createStore`, `ipcUtils`); trong khối import `sqlFile` (dòng 18-28) bỏ `DEFAULT_FILE_NAME`, thêm `defaultFileName`, `fileGroupOf`. `sqlFile.ts` lấy kiểu bằng `import type { Provider } from '@/pages/sql/stores/dbProfileStore'` (dòng 14). `runSave` (dòng 189-191): `group = fileGroupOf(useDbProfileStore.getState().getDbProfileById(tab.profileId)?.provider)`; gọi `ChooseSqlSavePath` với `{ fileName: tab.file ? fileNameOf(tab.file.path) : defaultFileName(group), group, filterLabel: i18n.t(<key fileFilter.<group>>) }`. Tab đã có file mà Save as → vẫn lấy nhóm theo provider của tab (tab chưa gắn profile → `sql`).
  3. `openFilesDialog` (dòng 415-423, lời gọi ở dòng 419): `callIPC(ChooseSqlFiles, [{ allLabel, sqlLabel, mongoLabel, redisLabel }])` với 4 nhãn lấy bằng `i18n.t` các key `fileFilter.all/sql/mongodb/redis` (cách gọi `i18n.t` giống chỗ đang dùng cho `toast.tooManyTabs` trong file này).
  4. Doc comment `SqlTab.file` (sqlTabStore.ts:39), `SqlTabFile` (sqlFile.ts:1), `SqlWorkspace.tsx:44` ".sql" → "file query".
  5. i18n 7 ngôn ngữ `sqlTab.json` (§4.4 nhóm R5): thêm `fileFilter.all`, `fileFilter.sql`, `fileFilter.mongodb`, `fileFilter.redis`; sửa `toast.skippedFiles`.
- Dùng lại: `fileNameOf` (sqlFile.ts:56), `getDbProfileById` (dbProfileStore.ts:64, 141), `Provider` (dbProfileStore.ts:14), `i18n` đã import (sqlTabStore.ts:15).
- Hiệu năng: không chạm đường nóng.
- Hành vi cũ phải giữ: Save khi tab đã có file không mở hộp thoại; xung đột/encoding/BOM/EOL như sprint-20; giới hạn 10 MB, không mở trùng, `MAX_SQL_TABS` (RG-F10-01, RG-F10-02); tab mở từ file chưa gắn profile (RG-F10-03).
- Không được làm: không đổi ngôn ngữ editor theo đuôi file; không gắn profile tự động khi mở file; không đổi `MainLayout.tsx` (`data-drop-kind='sql'`).
- Phụ thuộc: B5 (bindings).
- UI 3 cỡ: không thêm phần tử UI (hộp thoại native, toast sẵn có).
- Tiêu chí xong: tab gắn profile MongoDB chưa có file → Save as → hộp thoại tên `query.js`, bộ lọc "MongoDB files"; tab chưa gắn profile → `query.sql`; Open → bộ lọc đầu "All query files"; thả `a.js` + `b.png` → mở 1 tab, toast "1 dropped item(s) were skipped because they are not query files (.sql, .js, .mongodb, .redis, .txt)."

## Test

### Case mới
| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|
| B5 | go-tester | `submodule_sql_file_mng_regression_test.go` (tạm): `buildSqlFilesDropped`, `isQueryFile`, `groupOf`, `withDefaultExt`, `labelOr`, `dropOutput` | 5 đuôi + hoa thường; đuôi khác → `Skipped`; nhóm rỗng/lạ → `sql`; thêm đuôi khi thiếu; giữ đuôi có sẵn; nhãn rỗng → nhãn tiếng Anh |
| F10 | react-tester | `test/pages/sql/utils/sqlFile.test.ts`, `stores/sqlTabStore.file.test.ts` | `fileGroupOf` 7 provider + null; `defaultFileName` 3 nhóm; `runSave` gửi `group`/`filterLabel`/`fileName` theo provider (mongodb, redis, postgres, không profile, tab đã có file); `openFilesDialog` gửi 4 nhãn |

### Test hồi quy
| Mã | Tester | Đối tượng (qua nơi gọi) | Chuẩn bị | Thao tác (hành vi cũ) | Mong đợi cũ |
|---|---|---|---|---|---|
| RG-B5-01 | go-tester | `withDefaultExt(path, groupOf("sql"))` (khối thay dòng 90-92 của `chooseSavePath`) | không | `""` (huỷ); `C:/x/q`; `C:/x/q.sql`; `C:/x/q.SQL` | `""`; `C:/x/q.sql`; giữ nguyên; giữ nguyên (như `path != "" && Ext == ""` cũ). Nhánh huỷ → Body rỗng không message và lỗi → DBE013 của `chooseFiles`/`chooseSavePath` không gọi được khi không có hộp thoại native: code-reviewer đọc lại (không đổi dòng), verifier phủ bằng VF-QFT-M1, M2 |
| RG-B5-02 | go-tester | `dropOutput` | context giả `data-drop-kind` = `sql` / khác / nil target | thả `x.sql`; thả vào vùng S3 | payload `{Paths:[x.sql], Skipped:0}`; vùng khác → `false` |
| RG-F10-01 | react-tester | `sqlTabStore.saveTab('save')` tab có file | `SaveSqlFile` mock trả `status: 'ok'` | Save | không gọi `ChooseSqlSavePath`; gọi `SaveSqlFile` với `expectedStamp`, `force:false` |
| RG-F10-02 | react-tester | `openFiles` | `ReadSqlFile` mock; tab đã mở cùng path; 101 path | mở | chuyển sang tab cũ; vượt `MAX_SQL_TABS` toast `toast.tooManyTabs` như cũ |
| RG-F10-03 | react-tester | `openFiles` | — | mở `a.js` | tab mới `profileId: null`, `database: null` |

- Test cũ phải pass nguyên trạng: `test/pages/sql/stores/sqlTabStore.encoding.test.ts`, `components/SqlTabActionBar.file.test.tsx`, `components/SqlTabDetail.file.test.tsx`, `SqlWorkspaceFiles.test.tsx` (trừ case nêu dưới), `rust/crates/s3b_file/tests/**`.
- Test cũ được phép sửa theo plan:
  - `test/pages/sql/stores/sqlTabStore.file.test.ts`: assert `chooseSaveMock` nhận `{ fileName: 'query.sql' }` (dòng 354, 614) và `{ fileName: 'a.sql' }` (dòng 380, 505) → nhận thêm `group: 'sql'`, `filterLabel: 'SQL files'`; assert `chooseFilesMock` `toHaveBeenCalledWith()` (dòng 255) → gọi với object 4 nhãn (R5).
  - `test/pages/sql/utils/sqlFile.test.ts`: case `DEFAULT_FILE_NAME` → `defaultFileName('sql') === 'query.sql'` (R5).
  - `test/pages/sql/SqlWorkspaceFiles.test.tsx:150`: chữ toast mong đợi "not .sql files" → câu mới (R5).

## Checklist verifier
- [ ] coverage include: `frontend/src/pages/sql/utils/sqlFile.ts`, `frontend/src/pages/sql/stores/sqlTabStore.ts`, `frontend/src/pages/sql/SqlWorkspace.tsx`.
- [ ] bindings: `ChooseSqlFiles` nhận `ChooseSqlFilesInput`; `ChooseSqlSavePathInput` có `group`, `filterLabel`; `tsc --noEmit` pass.
- [ ] `go-tester` regression `internal/modules/db` (`-tags portable`); file test tạm đã xoá.
- [ ] test tay (ghi vào mục "chưa test tay" của report): VF-QFT-M1..M5.

## Verify Playwright
- Kịch bản: [verify/query_file_types/scenario.md](../verify/query_file_types/scenario.md), spec `verify/query_file_types/verify.spec.mts`; case: VF-QFT-01..02 (auto-ui), VF-QFT-M1..M5 (manual: hộp thoại native, kéo thả và DB mạng không dựng được ở server mode); Docker profile: không cần.

## Checklist review
- [ ] bất biến: Go không đọc đĩa/không gọi DLL khi lọc đuôi; nhóm và đuôi khai báo một chỗ; `callIPC` không đổi cách xử lý huỷ.
- [ ] hành vi cũ phải đọc lại: RG-B5-01..02, RG-F10-01..03.
- [ ] rủi ro: thứ tự `AddFilter` → bộ lọc mặc định (docs Wails chưa xác minh); `.txt` của Redis làm nhận cả file text bất kỳ khi thả (đúng yêu cầu).
- [ ] không được đổi: `rust/crates/s3b_file/**`, `MainLayout.tsx`, `submodule_uploader_drop.go`, `events.go` (tên event), `SqlEditor.tsx`.

## Tiêu chí xong của branch
- [ ] Open: chọn được `.sql`, `.js`, `.mongodb`, `.redis`, `.txt`; mỗi file một tab chưa gắn connection.
- [ ] Kéo thả 5 đuôi mở tab; đuôi khác bị bỏ qua kèm toast mới; chế độ S3 upload như cũ.
- [ ] Save as tab MongoDB/Redis/SQL/chưa gắn: tên mặc định và bộ lọc đúng nhóm; thiếu đuôi thì tự thêm.
