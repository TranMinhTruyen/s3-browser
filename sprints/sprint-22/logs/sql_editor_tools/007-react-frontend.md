# react-frontend — SP-22/sql_editor_tools — F1, F2, F3 — vòng 1 — 2026-12-22
- Trạng thái: XONG
- Phản hồi log: 002-react-tester.md, 005-react-tester.md, 006-go-backend.md
- Tiếp tục từ: lượt bị ngắt giữa chừng (code đã viết, chưa có log)

## Cần xử lý
không có

## Thiết kế
(Ghi lại sau khi tiếp tục: lượt trước bị ngắt trước khi ghi log.)
- F1: `useSqlRunner.run` thêm nhánh `!profile.isConnected` -> toast rồi trả về, trước mọi đổi state; `SqlTabActionBar` khoá Run và ô database theo `isConnected`.
  Vì sao: dùng lại `isConnected` có sẵn; bỏ đoạn tự kết nối.
- F2: `explicitCompletions(context, node): CompletionResult | null` (thêm), tách `isInDbArgs` khỏi `valueCompletions`; chỉ gọi khi `context.explicit`.
  Vì sao: dùng chung kiểm tra "trong đối số của `db`", popup khi gõ không đổi.
- F3: `settingStore.sqlEditorFontSize` + `changeSqlEditorFontSize(step)` (một timer 300 ms); hook `useEditorFontSize` trong `SqlEditor` (biến CSS, Ctrl+wheel).
  Vì sao: hook giữ `SqlEditor` không phình; `SqlTabActionBar` (hàm cũ dài) thêm quá 10 dòng vì plan yêu cầu hai nút, tách component dùng một lần không đáng.

## Kết quả
- Task đã làm: F1 (gồm bước 4 `openSqlTab`), F2, F3. Không có task bỏ.

### File đã sửa (trong `frontend/`)
- `e2e/sql.spec.ts`
- `src/common/cnst/settingConst.ts`, `src/common/stores/settingStore.ts`
- `src/pages/sql/components/SqlTabActionBar.tsx`, `src/pages/sql/components/sqlEditor/{SqlEditor.tsx,sqlEditorTheme.ts}`
- `src/pages/sql/hooks/useSqlRunner.ts`, `src/pages/sql/utils/editorCompletions.ts`
- `src/locales/{de,en,ja,ru,vi,zh-CN,zh-TW}/pages/sql/sqlTab.json`
- `SqlTabDetail.tsx` không cần sửa (Ctrl+E đã gọi `run`).

### Test đỏ -> xanh
- `vitest run src/test/pages/sql` + ba file test cỡ chữ: 67 file, 1894/1894 PASS.
- Toàn bộ `vitest run`: 5778/5779 PASS; 1 fail do quá 5000 ms khi chạy kèm coverage (`DateTimePickerModal.test.tsx`, không thuộc file đã đổi), chạy riêng 24/24 PASS.
- `vitest related --run <7 file production đã đổi>`: 201 file, 4089/4089 PASS. Coverage các file đã đổi: lines 100%, branches 98,27% (mỗi file >= 95%). Console sạch.
- Dòng chưa có test: không có (chỉ còn vài nhánh lẻ: `SqlTabActionBar.tsx:72`, `useSqlRunner.ts:39`, `editorCompletions.ts:78,115`).
- Test cần tester xem: không có. Test cũ cần cập nhật theo plan: không còn.

### Function/hook/store action đã sửa
`useSqlRunner.run`, `SqlTabActionBar`, `mongoCompletionSource`, `isInDbArgs`, `valueCompletions`, `explicitCompletions`, `useEditorFontSize`, `zoom`, `SqlEditor`, `settingStore.load`/`changeSqlEditorFontSize`/`reset`.

### s3b-check verify --only fe --skip-tests --base origin/SP-22/release
ĐẠT: i18n 7 ngôn ngữ, file FE đổi có test, console, tsc, oxlint, biome, knip PASS. CẢNH BÁO "Test cũ không bị sửa" ở 5 file test do react-tester sửa (plan cho phép).

### Cỡ giao diện
Chưa xem tay (chỉ dùng rem, `Group wrap="nowrap"`, hai combobox `flexShrink: 1`, `minWidth: 7rem`). Cần VF-SET-05 kiểm ở 14/16/18px, 1024px.

### Chưa chạy
- e2e `sql.spec.ts` (verifier chạy theo Checklist verifier).

- Log đã đọc: 002, 005, 006.
