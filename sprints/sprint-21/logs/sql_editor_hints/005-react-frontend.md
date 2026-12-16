# react-frontend — SP-21/sql_editor_hints — F11, F12 — vòng 1 — 2026-12-14
- Trạng thái: XONG (còn 1 vướng môi trường: tsc, xem dưới)
- Phản hồi log: không có
## Cần xử lý
- Báo cho planner: không có lỗ hổng plan. `redisCommands.ts`: không truy cập được redis.io từ môi trường này nên `syntax`/`summary` viết theo kiến thức sẵn có (đúng dạng ví dụ ở N11), chưa chép nguyên văn từ trang; nên đối chiếu một lần.
- Vướng môi trường (ngoài code): tsc vẫn lỗi `SqlEditor.tsx` (`KeyBinding`/`Command` của `@codemirror/view`) vì `node_modules/@codemirror/{autocomplete,commands,language,search}/node_modules/@codemirror/view` (6.44.2) trùng bản gốc 6.44.3. `bun add`/`bun update` không dedupe được vì `bun.lock` ghim. Cách sửa cần xoá 4 thư mục lồng nhau (hoặc xoá `bun.lock` + `node_modules/@codemirror` rồi `bun install`); lệnh `rm` bị auto mode chặn nên chưa làm. Người dùng cần chạy tay rồi `tsc --noEmit` lại. Không đổi `package.json` ngoài dòng `@codemirror/lang-javascript`.
- Test cũ cần cập nhật theo plan (xoá `tableNames`/`listTableNames`, RG-F12 bước 7): `src/test/pages/sql/components/SqlTabDetail.test.tsx` (:143, :182, :368, :853), `src/test/pages/sql/navbar/DbProfiles.test.tsx` (:1072), `DbProfilesTree.test.tsx` (:306), `stores/dbTreeStore.test.ts` (:92, :169, :195, :361, :686-687), `utils/dbObjectSource.test.ts` (:21, test `listTableNames`). Hành vi cũ: gợi ý bảng lấy từ `tree.tableNames` -> mới: lấy từ `useSqlHintStore` (`hints[hintKey]`, `toSqlHints`).
## Kết quả
- Task: F11, F12 xong; `bun add @codemirror/lang-javascript@^6.2.5` đã chạy (`package.json` chỉ thêm 1 dòng).
- File tạo: `frontend/src/pages/sql/stores/sqlHintStore.ts`, `utils/hintMetadata.ts`, `utils/editorCompletions.ts`, `utils/redisCommands.ts`.
- File sửa: `frontend/package.json`, `pages/sql/utils/dbObjectSource.ts` (thêm `loadSchemaMetadata`, xoá `listTableNames`), `pages/sql/stores/dbTreeStore.ts` (gọi `invalidateHints`/`reset` sau `set`, xoá `tableNames`), `pages/sql/components/sqlEditor/SqlEditor.tsx` (`mode`, `defaultSchema`, `completionSource`, `EditorMode`), `pages/sql/components/SqlTabDetail.tsx` (effect tự mở database một lần + nạp hint, effect `runId` đổi schema). Không có locale.
- Function/hook/store đã sửa/mới: `useSqlHintStore.{ensureHints,invalidateHints,reset}`, `hintKey`, `isSchemaChange`, `toSqlHints`, `loadSchemaMetadata`, `mongoCompletionSource`, `redisCompletionSource`, `useDbTreeStore.{refreshProfile,closeDatabase,dropProfile,reset,loadTree,openDatabase}` (bỏ `tableNames`; thêm gọi hint), `SqlEditor` (reconfigure 5 giá trị), `SqlTabDetail` (dbStatus, hint, autoOpenedRef, handledRunRef).
## Kiểm tra
- `s3b-check verify --only fe --skip-tests`: biome PASS, knip PASS, console.* PASS, oxlint trong bảng không FAIL; FAIL: "File FE đổi có test" (4 file mới, do react-tester viết sau), tsc (lỗi trùng `@codemirror/view` ở SqlEditor.tsx + các test cũ nhắc `tableNames`/`listTableNames` ở trên).
- Cỡ giao diện: chưa xem tay (không thêm phần tử UI; popup dùng theme sẵn có).
- Log đã đọc: `003-go-backend.md`
<!-- end -->
