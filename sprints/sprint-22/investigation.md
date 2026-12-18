# Điều tra sprint-22

- Cập nhật: 2026-12-17
- Commit gốc: 31a8f362 (staging); working tree chỉ có `sprints/sprint-22/logs/` chưa theo dõi
- Chi tiết tách file: R1 -> [investigation/R1.md](investigation/R1.md); R10-R12 -> [investigation/R10-R12.md](investigation/R10-R12.md)

## 0. Độ mới của graph
- `graphify update .`: thành công (14.248 node, 35.329 cạnh, 696 community).
- Không có `rg`; dùng grep. Không chạy được `knip`, `cargo` dead-code, `go vet`, `s3b-check verify` (ngoài quyền) -> R6 chỉ có phần grep.

## 1. R1: Cửa sổ chính theo design.css
Chi tiết (hiện trạng, file lệch thiết kế, ràng buộc kích thước, test, E2E): [investigation/R1.md](investigation/R1.md).
- `design.css` chỉ import ở `pages/erd/ErdApp.tsx:1`; `main.tsx` dùng chung main + ERD; `docs/conventions/frontend.md:57-59` đang cấm điều R1 yêu cầu -> người dùng phải sửa trước.
- ~80 file có màu/variant/shadow cứng; 17 modal lặp header tự định vị; 22 chỗ `color="red"`; 19 modal `createMantineModal`. Mục tiêu đề modal của R8 nằm cùng 17 file modal.
- Bẫy memory: 2026-11-22 [sprint-19] `estimateSize` phải `Math.round`; 2026-11-16 [sprint-18] badge lệch 1px ở small/large (`badge.module.css`); 2026-11-04 [sprint-12] padding 4px chỉ cho layout app; 2026-11-16 cỡ UI 14/16/18px, kích thước viết rem.

## 2. R2: Import/Export profile SQL
### 2.1 Luồng hiện tại
- Import: `pages/sql/navbar/SqlHeaderButtonGroup.tsx:38` nút FileUp -> `notifyNoBackend` (`pages/sql/utils/sqlToast.ts`, TODO cùng file). Export: `pages/sql/navbar/DbProfiles.tsx:436` mục menu -> `notifyNoBackend` (import dòng 23).
- Tham chiếu S3: `S3HeaderButtonGroup.tsx` (`ChooseImportFile` -> `ImportProfile`, `showImportPasswordModal`, ref chống bấm đôi), `ConnectionProfiles.tsx:200,287`, `ExportProfileModal.tsx` (gắn cứng `ExportProfile`, props `Pick<ConnectionProfile,'id'|'name'|'savedSecrets'>`, `C000011`, `MIN_PASSWORD_LENGTH` 8), `ImportPasswordModal.tsx` (gắn cứng `ImportProfile`, trả `ConnectionProfile|null`), `components/modals/lazyModals.ts:85-91`.
- Go S3: `internal/modules/profile/module.go:300-345`, handler `profile_handler.go:45-55`, `submodule_file_mng.go` (`exportTo`: mật khẩu >=8, `maxImportFileSize=1<<20`, `maxProfileNameLen=100`, hộp thoại `*.json`, mode 0600; `buildProfileFile`, `importAction`, `readFile`, `uniqueName`, `clearMissingPaths`, `isUnsafePath`), `profile_file.go` (format `"s3browser-profile"` v1; `secretAAD=[format,provider,endpoint,authType]`; `parseProfileFile` khác format -> PFE012, khác version -> PFE013), `internal/pkg/utils/password_cipher.go` (`SealWithPassword/OpenWithPassword`, `ErrInvalidSealed`), `models/profile/{export_profile_input,import_file_output,import_profile_input}.go`.
- Go SQL profile: `internal/modules/db/submodule_profile_mng.go` (KeyManager seal; `prepare`; SQLite không secret; `toOutput` HasSecret; `create/update/delete/validateConfig`; `defaultSslMode "prefer"`); `models/db/db_profile_input.go` (`DbProfileConfig`: FilePath, ReadOnly, Host, Port, Database, Username, SslMode, CaFile; `DbProfileInput` secret thô); handler `db_handler.go:24-60`; schema `internal/pkg/db/schemas/000003_db_profiles.sql` (id, name<=100, color<=20, provider, config JSON, secret).
- Mã: DBE001-026 đã dùng (kế tiếp `DBE027`), DBS001-002, DBW001; PFE001-015 (không PFE004), PFS001-004, PFW001.
- i18n: `locales/*/pages/sql/sqlNavbar.json` (`toast.noBackend`, `contextMenu.export`, `tooltip.importProfile`); namespace `exportProfileModal`, `importPasswordModal`.
- Chú thích sai: dòng đầu `000001_init.sql`, `000003_db_profiles.sql` ghi `internal/db/schemas/` (thực tế `internal/pkg/db/schemas/`).
### 2.2 File cần sửa / tạo
| File | Sửa/Tạo | Lý do |
|---|---|---|
| `SqlHeaderButtonGroup.tsx:38`, `DbProfiles.tsx:436`, `sqlToast.ts` | Sửa | thay `notifyNoBackend` (chỉ 2 nơi gọi này; xem R6) |
| `ExportProfileModal.tsx`, `ImportPasswordModal.tsx` | Sửa nếu dùng chung | gắn cứng handler/kiểu S3 |
| `db_handler.go`, `db/module.go`, `submodule_profile_mng.go` hoặc submodule mới (`docs/conventions/go.md`), `models/db/*` mới, mã `DBE027+` | Sửa/Tạo | chưa có export/import SQL |
| `locales/*/pages/sql/sqlNavbar.json` x7, `ipcMessage.json` | Sửa | key/mã mới, bỏ `toast.noBackend` |
| `frontend/bindings/**` | Sinh lại | `wails3-bindings` |
### 2.3 Symbol bị chạm
| Symbol | Nơi gọi | Test |
|---|---|---|
| `notifyNoBackend` (`sqlToast.ts`) | `SqlHeaderButtonGroup.tsx:38`, `DbProfiles.tsx:436` | `test/pages/sql/utils/sqlToast.test.tsx`, `SqlHeaderButtonGroup.test.tsx`, `DbProfiles*.test.tsx` |
| `ExportProfileModal`, `ImportPasswordModal` | `S3HeaderButtonGroup`, `ConnectionProfiles.tsx` (trực tiếp) | `ExportProfileModal.test.tsx`, `ImportPasswordModal.test.tsx`, `S3HeaderButtonGroup.test.tsx` |
- Bị ảnh hưởng: import S3 nhận file SQL nếu cùng format `s3browser-profile` (chưa kiểm hành vi). SQLite `FilePath`/`CaFile` có thể không tồn tại ở máy khác; S3 có `clearMissingPaths`, SQL chưa có.
- Bẫy: 2026-11-09 [sprint-16] PBKDF2-SHA256 600.000 vòng, salt 16B, AES-256-GCM, mật khẩu >=8, file 0o600, import <=1 MiB, AAD đổi -> `PFE014`, import không tự kết nối, trùng tên thêm ` (2)`, export không secret mà profile có secret -> `C000011`; 2026-11-02 [wails] huỷ dialog -> lỗi "cancelled by user", dùng `utils.IsDialogCancelled`.
- E2E: tooltip `sqlNavbar:tooltip.importProfile`; menu chuột phải `.mantine-Card-root[data-profile-key]`; hộp thoại native không điều khiển bằng Playwright.

## 3. R3: Các lỗi nhỏ
| Mục | Căn cứ | Test |
|---|---|---|
| Giới hạn tab S3 | `pages/s3/stores/tabListStore.ts:36,114-127` `addTab` không giới hạn; Go `internal/modules/setting/submodule_tab_mng.go:15` `maxTabs=100`; tham chiếu SQL: `MAX_SQL_TABS=100` (`utils/sqlFile.ts:26`), `sqlTabStore.ts:256-257,454,467,491`, key `sqlTab:toast.tabLimit`/`tooManyTabs` (`locales/en/pages/sql/sqlTab.json:43-44`); gọi `components/tabs/TabStrip.tsx:66` | `tabListStore.test.ts`, `TabStrip.test.tsx` |
| Hỏi mật khẩu khi kết nối | `pages/sql/utils/connectProfile.ts:14` (`provider !== 'sqlite' && !hasSecret` -> `DbProfileModal` mode connect); gọi `SqlTabDetail.tsx:189`, `useSqlRunner.ts:83`, `DbProfiles.tsx:200,363` | `test/pages/sql/utils/connectProfile.test.ts` |
| `formatFileSize` | `common/utils/stringUtils.ts:91-96` (ngưỡng `<1024`, `<1024²`, `<1024³`, `.toFixed(2)`); dùng ở UpdateProgress, ObjectDetailDrawer, HistoryModal, UploadFileList, UploadLimitModal, DownloaderItem, UploaderItem | `stringUtils.test.ts` |
| ERD toast đôi (B12) | `pages/erd/stores/erdStore.ts:263-290` (`loadDatabases` `showMessage: tab?.status !== 'loading' && !tab?.pick?.database`; `loadSchemaNames` `tab.status !== 'loading'`); gọi `ErdPickers.tsx:43,48`, `ErdToolbar.tsx:32`; nguồn `sprints/sprint-21/logs/erd_view/031-code-reviewer.md:14` | `erdStore.test.ts`, `erdStorePickers.test.ts` |
| `isSecureIssuerUrl` | `connectSchema.ts:24-35`: nhánh https trả `hostname !== ''`, chỉ nhánh http kiểm backslash (dòng 31); dùng `connectSchema.ts:125`; Go `internal/pkg/utils/url.go` `IsSecureUrl` (`url.Parse`) | `connectSchema.test.ts:670-682` |
- Bị ảnh hưởng: 7 file dùng `formatFileSize` (1 bậc); 4 nơi gọi `connectProfile`. Bẫy: 2026-12-04 [sprint-21] kết nối nhập tay luôn thành profile, mật khẩu chỉ lưu khi tick Save password nên `hasSecret=false` là bình thường (`MEMORY.md`: server không cần mật khẩu vẫn mở modal mỗi lần, chưa test tay).

## 4. R4: Q10, Q11, C1, P1 (Mongo)
| Mục | Căn cứ | Test |
|---|---|---|
| Q10 | `pages/sql/.../MongoTree.tsx:384-386` (`pinnedRef.current` gán trong render; `extractRange` useCallback `[]` đọc ref); `pinnedRange.ts` | `MongoTree.test.tsx`, test `pinnedRange` |
| Q11 | `useMongoDocs.ts:132-145` `editedCache` Map không xoá | `useMongoDocs.test.tsx` |
| C1 | `rust/src/drivers/mongodb/command.rs`: `build()` ($db sai kiểu trả lý do trần; `empty command: {HINT}`), `invalid(text,byte,reason)` 208, `finish` 141-149 | `rust/tests/mongo_shell.rs`, `rust/tests/unit/drivers/mongodb/command.rs` |
| P1 | `rust/src/drivers/mongodb/shell.rs:532` `number()` dựng `json!({"$numberInt":...})` mỗi số; `parse_one` 91, `plain_tag_numbers` 589; 491 MB lấy từ `sprints/sprint-21/logs/mongo_shell_syntax/006-code-reviewer.md:114` (chưa đo lại) | `rust/tests/mongo_shell.rs` |
- Bị ảnh hưởng: `MongoDocumentView.tsx`, `MongoGrid.tsx` (dùng `useMongoDocs`); `SqlResultPanel.tsx:108`, `TableDataView.tsx:265`. Bẫy: 2026-12-08 [sprint-21] Mongo trả canonical EJSON, FE tự rút gọn khi hiển thị.

## 5. R5: Test chập chờn
| Nhóm | Vị trí | Dữ kiện |
|---|---|---|
| FE | `test/components/display/WarningIcon.test.tsx` (tooltip: `fireEvent.pointerEnter` + `await act(async()=>{})`), `ConnectModal.auth.test.tsx` (1291 dòng, nhiều `waitFor`, dòng 66 `Date.now()`), `ExportProfileModal.test.tsx` (298), `SettingModal.test.tsx` (914) | vitest `frontend/vite.config.ts:21-36` (jsdom, `mockReset`, ngưỡng 95) |
| Rust | `rust/tests/mysql.rs:550` (`< Duration::from_secs(2)`; còn 78, 86, 212, 684, 709); `rust/tests/mssql.rs:630` (1s), `:647` (5s) | ngưỡng thời gian cứng |
| Rust bench | `rust/examples/db_bench/main.rs:1114` `bench_db_sqlite_measures_every_row_count`; dòng 405 và 1130 cùng dùng `temp_dir().join(format!("s3b_db_bench_{}.db", process::id()))`, 1130 assert `!tmp.exists()` | nghi trùng đường dẫn, chưa xác minh |
| Playwright | VF-TDC-06 `sprints/sprint-21/verify/table_data_commit/{scenario.md,verify.spec.mts}` (PostgreSQL qty `2.0`); VF-SEH-05 (Redis) `sprints/sprint-21/verify/sql_editor_hints/` | `playwright.config.ts` workers 1, timeout 60s, expect 10s; profile `db` |
- Bẫy: 2026-11-02 [test] findBy/waitFor treo khi `useFakeTimers` (chỉ giả setTimeout/clearTimeout/Date + `await act(async()=>{})` + getBy); 2026-11-10/11-16 [test] `WarningIcon`, `ConnectModal.auth`, `ExportProfileModal`, `SettingModal`, `DbProfileModal` timeout khi chạy cả bộ lúc máy tải; 2026-12-14 [ci] Mantine Popover 9.9.1 ẩn option trong jsdom, helper tắt `hideDetached`; 2026-12-16 [test] spec Redis cổng 10035 fail do Docker Desktop hỏng chuyển cổng.

## 6. R6: Dọn code/tài liệu thừa
| Mục | Bằng chứng không dùng | Ghi chú |
|---|---|---|
| `frontend/src/App.css` | grep không importer trong `src`, `index.html`, `vite.config.ts`; chỉ rule `#app` | — |
| `scripts/build-dev.ps1`, `scripts/winres/winres.json` | script thời Wails v2 (go-winres); grep không tham chiếu ngoài `sprints/`, `scripts/` | cần xác nhận |
| `.hintrc` | grep không tham chiếu | cần xác nhận |
| `frontend/knip.json` | `ignoreDependencies` có `stylelint-config-standard-scss`; `package.json` có `stylelint ^18.2.0`, `stylelint-config-standard ^41.1.0` (không có `-scss`) | mục `-scss` lệch |
| `frontend/biome.json` | `$schema` 2.6.6, biome cài 2.6.11 (`package.json:54`) | |
| `rust/Cargo.toml:22` | `libsqlite3-sys = "*"` (Cargo.lock 0.40.0); decision 2026-11-17 [sprint-19] cố ý | |
| `notifyNoBackend`, `sqlNavbar.json` `toast.noBackend` | chỉ bỏ sau R2 | phụ thuộc R2 |
| i18n | quét segment lá của `locales/en/**/*.json` với TS/TSX không test: chỉ không thấy mã `ipcMessage.json` (DBE/DBS/DBW/PFE/PFS/PFW/S3E/S3S/S3W/STE/UPE/UPS/MTE; dựng động `ipcMessage:<ns>.<CODE>`, đều có trong Go) và `bucketDetailDrawer.json` `suspended` (động: `BucketDetailDrawer.tsx:70` `` t(`value.versioning.${value.toLowerCase()}`) ``) | không có key chết; chưa quét đường dẫn dotted đầy đủ |
- Quy ước: 2026-11-04 [sprint-12] chỉ xoá key i18n khi grep toàn FE không còn dùng, kể cả key động (`authType.*`, `form.button.${mode}`, `confirmCode.*`); export chỉ test dùng không coi là chết.
- Chưa kiểm: code chết Go/Rust/CSS; chuỗi TODO/FIXME ở `tools/s3b-check/src/checks.rs`, `sqlToast.ts`.

## 7. R7: Tài liệu
- `docs/scripts/shots.mjs` (ERD ~884-1059, `sql-erd`, `ds-row`), `annotations.json` (32.739 B), `build-pdf.mjs`, `docs/theme.css`; `docs/user-guide/<7 ngôn ngữ>/{user-guide.md, images/ (en 44 file gồm sql-editor, sql-erd, sql-profile-modal, sql-table-data, sql-workspace), S3Browser-user-guide.<lang>.pdf}`; `README*.md`, `CHANGELOG*.md`, `docs/ARCHITECTURE*.md` (7 bản mỗi loại). CHANGELOG mới nhất `## [1.1.0-beta.21] - 2026-12-16`. Không có "minimap" trong user-guide/README (minimap cũ nằm trong ảnh ERD).
- Phụ thuộc: R1 (ảnh), R2, R8 (Ctrl+E tự kết nối: `docs/user-guide/en/user-guide.md:463` và 6 ngôn ngữ), R11-R14. Bẫy: 2026-12-16 [docs] `**…。**` dính CJK không đậm -> dấu câu ra ngoài `**`.

## 8. R8: Lỗi bổ sung (nguyên nhân đã kiểm lại, đều đúng như requirement)
| Mục | Nguyên nhân (file:dòng) | Test |
|---|---|---|
| Run chạy khi chưa kết nối | `pages/sql/components/SqlTabActionBar.tsx:136-142` `disabled={!selectedProfileId || running || busy}`; `hooks/useSqlRunner.ts:56-108` `run`: `!profile.isConnected` -> `connectProfile` (82-86); `SqlTabDetail.tsx ~190-200` `onExecute` dùng chung nút Run và Ctrl+E (`SqlEditor` `Prec.highest` `Ctrl-e`) | `SqlTabActionBar.test.tsx:87-100` ("connects and executes from the buttons…", "keeps Run SQL enabled"), `SqlTabActionBar.file.test.tsx`, `SqlTabDetail*.test.tsx`, `useSqlRunner.test.tsx`, `connectProfile.test.ts` |
| Chọn database khi chưa kết nối | `SqlTabActionBar.tsx:115-124` Combobox không `disabled` (Combobox hỗ trợ `disabled?: boolean`); `databaseOptions` ở `SqlTabDetail.tsx` (`databases?.length ? databases : [effectiveDb]`, từ `useDbTreeStore trees[profile].databases`) | như trên |
| Mongo Ctrl+Space | `pages/sql/utils/editorCompletions.ts:93-132` `mongoCompletionSource` không đọc `context.explicit`; editor rỗng node `Script`; `d`/`db` là VariableName nhưng `valueCompletions` cần tổ tiên `ArgList`; trong giá trị object không có từ đang gõ (`node.from === pos`); `db.foo.` collection lạ trả null | `test/pages/sql/utils/editorCompletions.test.ts` (helper `run` có `explicit`), `SqlEditor.test.tsx` |
| Phím bị chặn nơi khác? | Ctrl-Space do `autocompletion()` gắn mặc định (`node_modules/@codemirror/autocomplete/dist/index.js:2064`, `Prec.highest` 2074); `SqlEditor.tsx:104` `autocompletion({ activateOnTyping: true })` (comment 102-103 gây hiểu sai); không có `Ctrl-Space` khác trong `frontend/src`; `SqlTabDetail onKeyDown` chỉ Ctrl+O/S; Go không có KeyBinding/Accelerator. **Chưa xác minh trên app thật** (IME Windows có thể bắt Ctrl+Space) | — |
| Metadata collection tới editor? | Có: `SqlTabDetail.tsx` `mongoCompletionSource(meta?.schemas[0]?.tables.map(t=>t.name) ?? [])`, `meta` từ `useSqlHintStore` (`ensureHints` sau `dbStatus==='ready'`); Rust `mongodb/schema.rs:100-129` một `MetaSchema` (collection + view là tables; rỗng -> `schemas: []`); `SqlEditor.tsx:125-139` cấu hình lại language khi `completionSource` đổi | |
| Thanh công cụ tab Data dùng icon | `pages/sql/.../TableDataView.tsx:172-261` Button có chữ: Refresh (gray, `RefreshCw`), Add row (`Plus`), Delete row (red, `Trash2`/`RotateCcw` khi `restore`), Commit (`Check`, `Tooltip`+span cho `edit.commitReadOnly`, `loading={committing}`, `disabled={!dirty||readOnly||committing||loadingMore}`), Rollback (gray, `Undo2`), Fit columns (`ChevronsLeftRight`, non-Mongo, `disabled={columns.length===0||rows.length===0}`); `Text` "changedRows"; phải: số dòng đã tải, Loader, checkbox fetch-all; i18n `tableStructure` (`edit.*`); mẫu icon bar `SqlTabActionBar` + `components/buttons/ActionIcon.tsx` (`tooltip`, mặc định `size lg`, `variant light`) | `TableDataView.test.tsx`, `TableStructureDetail.data.test.tsx` |
| Click lại bỏ chọn | `MongoTree.tsx:450-468` `onClickRow` (click thường: `next = new Set(); if (!(mod && next.delete(row))) next.add(row); anchor.current = row`), `selected` 429, `onDoubleClickRow` 511-533; dblclick bắn sau 2 click nên xung đột "bấm lại bỏ chọn" và "double click không nháy"; lưới: `components/display/dataGrid/useGridSelection.ts` `selectRow` | `MongoTree.test.tsx` |
| History theo mode | `components/layouts/MainLayout.tsx:154-156` luôn hiện ở 2 mode; state `mode` dòng 74; `HistoryModal.tsx` | `MainLayout*.test.tsx` |
| Tiêu đề modal lệch | 17 modal (xem R1.md); `UnsavedSettingModal.tsx:39-46`, `ConfirmModal.tsx:49-52`; rà 11 font x 7 ngôn ngữ x 3 cỡ | test từng modal |
- Bị ảnh hưởng: `docs/user-guide/*/user-guide.md` (Ctrl+E/Run tự kết nối); `SqlResultPanel` (dùng `MongoDocumentView`). Bẫy: 2026-12-16 [frontend] `await Modal.show()` treo nếu modal thành công, phải `handler.resolve(giá trị)`.
- E2E: Run `getByRole('button',{name:t('sqlTab','tooltip.execute'),exact:true})`; `.cm-content`, `.cm-tooltip-autocomplete`, `[role="option"]`, `.cm-completionLabel`; mẫu `sprints/sprint-21/verify/sql_editor_hints/{scenario.md,verify.spec.mts}` (VF-SEH-04/09/10).

## 9. R9: Cỡ chữ editor, nút encoding
- `pages/sql/utils/sqlEditorTheme.ts:10` `FONT = {fontFamily:'var(--mantine-font-family)', fontSize:'var(--mantine-font-size-sm)'}` áp cho `.cm-scroller/.cm-content/.cm-gutters/.cm-tooltip/.cm-tooltip-autocomplete > ul`; `SqlEditor.tsx` tạo view một lần (`useEffect` deps `[viewRef]`), compartment `languageRef`, `useRemeasureOnScale(measurer, scale)`.
- Nút encoding: `SqlTabActionBar.tsx:150-193` (`Button variant="subtle" size="xs" ml="auto"`, `Menu position="bottom-end"`, `encodingLabel`, `data-action`/`data-encoding`, `REOPEN_ENCODINGS` từ `utils/sqlFile.ts`).
- Lưu trữ: `useSettingStore`, `AppSettingValues` (`common/cnst/settingConst.ts:55-64`); Go `models/setting` (`SqlTabItem`: ID, ProfileID, Query, Database, Table, File; `tabs.json`). Chưa có state cỡ chữ editor.
- Test: `sqlEditorTheme.test.ts`, `SqlEditor.test.tsx`, `SqlTabActionBar*.test.tsx`.

## 10. R10 + R11, 11. R12
Chi tiết (luồng, thay đổi từng driver, Commit, file, symbol, test, bẫy): [investigation/R10-R12.md](investigation/R10-R12.md).
- R12: `OpenTableRows` FE -> `db_handler.go:147-152` -> `submodule_query_mng.go:238-264` -> Rust `tableRows` (`protocol/mod.rs:139-146`) -> 5 driver tự dựng `SELECT *`/`find` (Redis không hỗ trợ). Commit nhận diện dòng bằng PK hoặc mọi cột gốc (`commit.rs:307-372`), Mongo bằng `_id` gốc (`mongodb/commit.rs`) nên không phụ thuộc filter/order.
- R10/R11: cây phẳng virtualize ở `DbProfiles.tsx`; chưa có truy vấn ước lượng số dòng/comment bảng ở Rust; `SqlTab = {profileId, database, table?, file?}` (`sqlTabStore.ts`), tab Objects cần kind mới và lưu qua Go `SqlTabItem`.

## 12. R13: Expand/Collapse All
- `pages/sql/.../MongoDocumentView.tsx` (176 dòng): grid/tree/json bằng `SegmentedControl` ở footer; trạng thái mở rộng `gridExpanded`/`treeExpanded` (`Set<string>`) giữ trong component này (`toggled`, `onToggleColumn`, `onToggleNode`); id dựng trong MongoTree (`${docKey(row)}|${JSON.stringify(path)}`, gốc `${key}|[]`) và MongoGrid. Nơi dùng: `TableDataView.tsx:265`, `SqlResultPanel.tsx:108` (chỉ đọc).
- `MongoTree.tsx`: items trong `useMongoDocs`/`useMemo` (walk, `ROW_HEIGHT 32`); 10.000 document -> kích thước danh sách item là điểm nóng.
- Test: `MongoDocumentView.test.tsx`, `MongoTree.test.tsx`, `MongoGrid.test.tsx`, `useMongoDocs.test.tsx`.

## 13. R14 + R15: Cập nhật ứng dụng
- FE: `components/modals/setting/UpdateSection.tsx` (70 dòng: nút check/download/install/viewRelease; `releaseUrl` mở `Browser.OpenURL`; `tintedColor('gray','button')`; `UpdateProgress` khi `downloading`), `common/stores/updateStore.ts` (supported, state, currentVersion, version, releaseUrl, written, total, errorCode; `setState` destructure danh sách trường cố định nên thêm trường phải thêm ở đây), `common/hooks/useAppUpdate.tsx` (toast id `app-update`; available/downloading/ready; toast lỗi chỉ khi trạng thái trước là `downloading`), `components/layouts/AppUpdateToast.tsx`, `components/display/UpdateProgress.tsx` (`Progress`, `formatFileSize`), i18n `appUpdate`, `settingModal.update.*`.
- Go: `models/update/update_state_output.go` (Supported, State, CurrentVersion, Version, ReleaseUrl, Written, Total, ErrorCode); `internal/modules/update/submodule_update_mng.go` (`rel *updater.Release` dòng 81; `runCheck` 199-266 gán `m.st.Version/ReleaseUrl/Total`; `releaseURL(rel)` 556; `fetchRelease` 270); handler `update_handler.go`. `updater.Release` có `Notes string json:"notes,omitempty"` (Wails v3.1.0 `pkg/updater/types.go:40`).
- Nguồn ghi chú: `.github/scripts/release-notes.sh` trích mục `## [version]` từ `CHANGELOG.md` (chỉ tiếng Anh) + dòng "Full changelog"; Keep-a-Changelog (Added/Changed/Fixed). Không có thư viện markdown trong `frontend/package.json`/`node_modules`.
- R15: `MainLayout.tsx:150` Settings, `:154` History trong `Group ... ml="auto" data-no-maximise style={{'--wails-draggable':'no-drag'}}`; double-click phóng to `onDoubleClickHeader`; `SettingModal.tsx` (276 dòng).
- Test: `UpdateSection.test.tsx`, `useAppUpdate.test.tsx`, `updateStore.test.ts`, `UpdateProgress.test.tsx`, `MainLayout*.test.tsx`. Bị ảnh hưởng: binding `UpdateStateOutput` (sinh lại), `formatFileSize` (R3).
- Bẫy: 2026-11-09 [sprint-16] `betaUpdate`/`autoUpdate` có hiệu lực ngay, Cancel revert; 2026-11-10 [sprint-17] đổi kênh beta khi đang check: chạy xong, bỏ kết quả cũ, check lại đúng một lần.

## E2E chung
`frontend/e2e/fixtures.ts`: `t(namespace,key,params,lang)`, `callBackend`, `DEFAULT_SETTINGS`, `test`, `switchMode(page,'s3'|'sql')`, `hideToasts`, `annotatedShot`, `expect`; specs `s3.spec.ts`, `sql.spec.ts`, `settings.spec.ts`. Selector: `.mantine-Card-root[data-profile-key]`, `[data-profile-key][data-database]`, `getByRole('combobox',{name:t(MODAL,'form.label.dbType')})`, `[data-sonner-toast][data-type="error"]`, `[data-mongo-view="json"]`, `[data-mongo-switch]`, `.react-flow__node`, `button.ds-row`. Mẫu: `sprints/sprint-21/verify/{sql_editor_hints,table_data_commit,mongo_redis_connect}/`. Chạy `E2E_DIR=... bun run e2e:build`. test-env: `test-env/docker-compose.yml` profile `s3` (minio, openldap, floci), `oidc` (keycloak, minio-tls), `db` (mysql, mariadb, postgres, mongo, mongo-rs, redis), `mssql`; `test-env/db/db.env`.

## 14. Tổng hợp file của sprint
| File | Loại | Yêu cầu |
|---|---|---|
| `MainLayout.tsx`, `.module.css`, `WindowControls.tsx` | Sửa | R1, R8 (History), R15 |
| 17 modal header + `DateTimePickerModal` | Sửa | R1, R8 (tiêu đề) |
| `design.css`, `main.tsx`, `App.tsx`, `style.css` | Sửa | R1 |
| `SqlTabActionBar.tsx` | Sửa | R1, R8 (Run, DB picker), R9 |
| `TableDataView.tsx` | Sửa | R1, R8 (icon), R12, R13 |
| `MongoDocumentView.tsx`, `MongoTree.tsx`, `MongoGrid.tsx`, `useMongoDocs.ts` | Sửa | R1, R4, R8 (bỏ chọn), R13 |
| `DbProfiles.tsx`, `DbTreeRow.tsx`, `DbProfileItem.tsx`, `dbTreeStore.ts` | Sửa | R1, R2 (Export), R10, R11 |
| `SqlHeaderButtonGroup.tsx`, `sqlToast.ts`, `ExportProfileModal.tsx`, `ImportPasswordModal.tsx` | Sửa | R2, R6 |
| `UpdateSection.tsx`, `updateStore.ts`, `useAppUpdate.tsx`, `UpdateProgress.tsx`, Go `update/*`, `UpdateStateOutput` | Sửa | R1, R3, R14, R15 |
| `editorCompletions.ts`, `SqlEditor.tsx`, `sqlEditorTheme.ts` | Sửa | R8, R9 |
| `useSqlRunner.ts`, `connectProfile.ts`, `SqlTabDetail.tsx` | Sửa | R3, R8 |
| `tabListStore.ts`, `stringUtils.ts`, `erdStore.ts`, `connectSchema.ts` | Sửa | R3 |
| `dbObjectSource.ts`, `useTableRows.ts`, `query_input.go`, `submodule_query_mng.go`, `protocol/mod.rs`, `dispatch.rs`, 5 `actor.rs` | Sửa | R11, R12 |
| `sqlTabStore.ts`, `SqlTabPage.tsx`, `sqlTabPersistence.ts`, Go `models/setting`, `submodule_tab_mng.go` | Sửa | R11 |
| `rust/src/drivers/mongodb/{command,shell}.rs` | Sửa | R4 |
| Test: `MongoTree`, `useMongoDocs`, `WarningIcon`, `ConnectModal.auth`, `ExportProfileModal`, `SettingModal`, `mysql.rs`, `mssql.rs`, `db_bench/main.rs` | Sửa | R4, R5 |
| `App.css`, `scripts/build-dev.ps1`, `scripts/winres/`, `.hintrc`, `knip.json`, `biome.json`, `Cargo.toml` | Sửa/xoá | R6 |
| `docs/**`, `README*`, `CHANGELOG*` | Sửa | R7 |
| Tạo: tab Objects (R11), filter/sort (R12), lọc cây (R10), submodule export/import SQL (R2), lệnh Rust ước lượng (R11) | Tạo | R2, R10-R12 |
| `frontend/bindings/**` | Sinh lại | R2, R11, R12, R14 |

## 15. Ma trận chồng lấn
| File / symbol | Yêu cầu |
|---|---|
| `SqlTabActionBar.tsx` | R1, R8 (Run, DB picker), R9 (encoding, font) |
| `TableDataView.tsx` | R1, R8 (icon), R12, R13 |
| `MongoDocumentView.tsx` / `MongoTree.tsx` | R1 (`:299`), R4 (Q10, Q11), R8 (bỏ chọn), R13 |
| `DbProfiles.tsx` / `DbTreeRow.tsx` / `dbTreeStore.ts` | R1, R2 (Export), R10, R11 |
| `MainLayout.tsx` | R1, R8 (History), R15 |
| `UpdateSection.tsx` / `updateStore.ts` / `useAppUpdate.tsx` / `UpdateStateOutput` | R1, R14, R15, R3 (`formatFileSize`) |
| `SqlEditor.tsx` / `sqlEditorTheme.ts` / `editorCompletions.ts` | R1 (`sqlEditorTheme.ts:50`), R8, R9 |
| 17 modal | R1 (Cancel, header), R8 (tiêu đề), R2 (Export/Import modal) |
| `SqlTabDetail.tsx`, `useSqlRunner.ts`, `connectProfile.ts` | R3, R8 |
| Chuỗi `OpenTableRows` (`useTableRows`, `dbObjectSource`, Go query, Rust tableRows) | R11, R12 |
| `sqlTabStore.ts`, Go `models/setting` | R11, R3 (giới hạn tab, tương tự) |
| `sqlToast.ts`, `sqlNavbar.json` | R2, R6 |
| `docs/**` | R7 + mọi R đổi hành vi |

## 16. Điểm chưa rõ từ code
| # | Yêu cầu | Điều chưa rõ | Căn cứ | Các cách hiểu |
|---|---|---|---|---|
| U1 | R1 | Nav đen theo `SKILL.md` hay giữ xanh hiện tại; `design.css` nav đang "tạm" | `SKILL.md:24,198`, `design.css:26-27` | đen / giữ xanh |
| U2 | R1 | `color="red"` nào là Cancel, nào phá huỷ (xoá field, Delete row) | R1.md | chỉ Cancel / cả phá huỷ |
| U3 | R1 | Màu profile người dùng chọn còn áp ở nav mới | `ConnectionProfileItem.tsx:56,92`, `DbProfileItem.tsx:75,110` | giữ / bỏ |
| U4 | R8 | Ctrl+E khi chưa kết nối: chặn như Run hay tự kết nối | `useSqlRunner.ts:82-86`, `onExecute` dùng chung | chặn / tự kết nối |
| U5 | R8 | Ctrl+Space không ra gợi ý trên app thật do `explicit` bị bỏ qua hay bị IME chặn | không có tham chiếu trong code | lỗi code / chặn ngoài code |
| U6 | R8 | Click lại bỏ chọn vs dblclick không nháy | `MongoTree.tsx:450-468,511-533` | trì hoãn click / dùng `event.detail` |
| U7 | R2 | File export SQL dùng format `s3browser-profile` hay riêng; ảnh hưởng import S3 | `profile_file.go` PFE012/013 | chung / riêng |
| U8 | R2 | SQLite `FilePath`/`CaFile` không tồn tại ở máy khác | `clearMissingPaths` chỉ cho S3 | xoá / giữ |
| U9 | R11 | Truy vấn ước lượng/comment dùng connection nào (`dbConnOf` hay `tabConnOf`); SQLite/Mongo chưa có nguồn | `submodule_conn_mng.go:567`, `submodule_query_mng.go:238` | chung / theo tab |
| U10 | R12 | Redis không có `table_rows`; Mongo filter/sort phải qua `execute` + shell parser | `mongodb/actor.rs:311-340` | bỏ Redis / hỗ trợ |
| U11 | R14 | Ghi chú phát hành chỉ tiếng Anh; không có thư viện markdown | `release-notes.sh`, `package.json` | text thô / thêm thư viện / tự parse |
| U12 | R6 | Chưa có danh sách code chết Go/Rust/CSS; `build-dev.ps1`, `winres`, `.hintrc` cần xác nhận | mục 6 | chạy công cụ / bỏ |
| U13 | R5 | Nguyên nhân flaky Rust bench và Playwright chưa tái hiện | mục 5 | chạy lặp |

## 17. Lệnh đã chạy
- `graphify update .` -> OK (14.248 node).
- `graphify query "OpenTableRows handler to Rust dispatch"` -> `submodule_query_mng.go openTableRows`, `dispatch.rs route`, `drivers/*/actor.rs table_rows`.
- grep: header modal (`translate(-50%`), `color="red"`, `ds-`, `notifyNoBackend`, `MAX_SQL_TABS`, `Ctrl-Space`/`Prec.highest`, `reltuples|TABLE_ROWS|...` (graph không phủ chuỗi).
- Quét i18n theo segment lá `locales/en/**/*.json` với mã nguồn TS/TSX; grep `memory/decisions.md`, `memory/pitfalls.md` theo từ khoá R1-R15.
- Chưa chạy `graphify affected` từng symbol; nơi gọi gián tiếp lấy bằng grep + đọc.
