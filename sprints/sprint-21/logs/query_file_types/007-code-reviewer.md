# code-reviewer — SP-21/query_file_types — B6 — vòng 1 — 2026-12-10
- Trạng thái: XONG
- Phạm vi: `git diff HEAD` (19 file, trừ `sprints/`), snapshot `review-1.diff`; verifier 006 PASS (tĩnh giữ kết quả 005, Playwright ĐẠT 2, MANUAL 5).

## Cần xử lý

### 1. Danh sách phát hiện

Không có phát hiện từ `medium` trở lên.

- Q1 [low] [sql_file_output.go:30](models/db/sql_file_output.go#L30): comment field `Paths` vẫn ghi "file .sql đã sắp theo tên" trong khi `Skipped` đã đổi thành "file query" → sửa thành "file query đã sắp theo tên". Agent: `go-backend`
- T1 [low] [sqlTabStore.file.test.ts:141](frontend/src/test/pages/sql/stores/sqlTabStore.file.test.ts#L141): RG-F10-03 trong plan ghi input `a.js`, tester dùng lại test sẵn có với `a.sql`. `openFiles` không rẽ nhánh theo đuôi nên kết quả tương đương; nếu muốn khớp chữ plan thì thêm một case `openFiles(['C:\\dir\\a.js'])` → `tabList[id]` có `profileId: null, database: null`. Agent: `react-tester`

### 2. Kế hoạch sửa

Bỏ qua được (low, không chặn): Q1, T1.

## Kết quả

### Đối chiếu plan
- B5: đúng từng bước. `ChooseSqlFilesInput` (4 nhãn), `ChooseSqlSavePathInput` thêm `Group`/`FilterLabel`, re-export ở `alias.go`; `queryFileGroups`, `allQueryLabel/Pattern`, `queryExts`, `groupOf`, `labelOr`, `withDefaultExt`, `isQueryFile` khớp tên và hành vi; `chooseFiles` thêm 4 `AddFilter` theo đúng thứ tự (All trước); `chooseSavePath` dùng `groupOf` + `withDefaultExt`; `buildSqlFilesDropped` dùng `isQueryFile`. Comment ".sql" → "file query" ở các vị trí plan nêu.
- F10: `FileGroup`, `fileGroupOf`, `defaultFileName` đúng; `DEFAULT_FILE_NAME` đã bỏ, không còn nơi dùng; `runSave` lấy nhóm theo provider qua `getDbProfileById` (nhận `null`, trả `null` → nhóm `sql`); `openFilesDialog` gửi 4 nhãn i18n; key `fileFilter.*` và `toast.skippedFiles` có ở đủ 7 ngôn ngữ, giữ `{{count}}`.
- Bindings đã sinh (`frontend/bindings` bị gitignore): `ChooseSqlFiles(input: ChooseSqlFilesInput)`, `ChooseSqlSavePathInput.filterLabel` có mặt.
- Không làm vượt phạm vi.

### Checklist review
- Bất biến: Go lọc đuôi chỉ bằng `filepath.Ext` + `EqualFold`, không đọc đĩa/gọi DLL. Nhóm và đuôi khai báo tại một khối đầu `submodule_sql_file_mng.go` (danh sách đuôi lặp ở `allQueryPattern`/`queryExts` đúng như plan quy định). `callIPC` không đổi cách xử lý huỷ.
- RG-B5-01: nhánh huỷ (`IsDialogCancelled` → Body rỗng) và lỗi (DBE013) của `chooseFiles`/`chooseSavePath` không đổi dòng; `withDefaultExt` giữ đúng điều kiện cũ `path != "" && Ext == ""`; go-tester phủ `""`, `q`, `q.sql`, `q.SQL`.
- RG-B5-02: `dropOutput` không đổi; go-tester phủ vùng `sql`/khác/nil target.
- RG-F10-01: Save tab có file vẫn đi nhánh `mode === 'save' && tab.file`, không gọi `ChooseSqlSavePath` (test sẵn có PASS).
- RG-F10-02, RG-F10-03: `openFiles` không đổi; test sẵn có PASS (xem T1).
- Rủi ro thứ tự `AddFilter` → bộ lọc mặc định: chỉ kiểm được bằng tay (VF-QFT-M1). `.txt` nhận khi thả: đúng yêu cầu.
- Không được đổi: `rust/crates/s3b_file/**`, `MainLayout.tsx`, `submodule_uploader_drop.go`, `events.go`, `SqlEditor.tsx` đều không có trong diff.
- File test Go tạm đã xoá (không còn `*_test.go` trong `internal/modules/db`).

### Hiệu năng
- Không chạm đường nóng: `fileGroupOf` + `getState()` chỉ chạy khi mở hộp thoại Save as; `isQueryFile` O(5) mỗi đường dẫn thả.

### Vấn đề có sẵn
- `db_handler.go`/`module.go`: comment `ReadSqlFile`, `SaveSqlFile`, `StatSqlFiles` vẫn ghi ".sql" (plan không yêu cầu đổi).

### Kết luận
ĐẠT (chỉ còn Q1, T1 mức low, không chặn).
