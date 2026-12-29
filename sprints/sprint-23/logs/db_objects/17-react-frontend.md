# react-frontend — SP-23/db_objects — F3 (B1, P1, P2, C1) — vòng 1 — 2026-12-29

- Trạng thái: XONG
- Phản hồi log: sprints/sprint-23/logs/db_objects/13-code-reviewer.md, sprints/sprint-23/logs/db_objects/15-react-tester.md
- Tiếp tục từ: không có

## Cần xử lý

không có

## Thiết kế

- F3/B1, P2: `ObjectsTable` — thêm `keys` (`useMemo`) và `getItemKey` (`useCallback`); `onKeyDown` dùng `keys.indexOf`, đưa focus về khung cuộn khi nhấn mũi tên
  Vì sao: đúng phương án của reviewer (mẫu `MongoTree.tsx`); render hàng cũng đọc `keys[item.index]` thay vì tính lại. Ước lượng: +7 dòng
- F3/P1: `sortTables` — tính giá trị một lần cho mỗi bảng rồi sắp; chữ ký, thứ tự và nhánh `!sort` giữ nguyên. Ước lượng: +3 dòng
- F3/C1: thay `Text truncate` bằng `TruncatedText` sẵn có ở tên phạm vi và tiêu đề cột

## Kết quả

- Task: F3 vòng sửa xong. Q1, Q3 ngoài vòng này, không sửa.
- B1: đã sửa. P1: đã sửa. P2: đã sửa. C1: đã sửa (không còn `truncate=` trong `components/objects/`).
- File đã sửa: `frontend/src/pages/sql/components/objects/{ObjectsTable.tsx,ObjectsView.tsx,sortTables.ts}`. Không đổi locale, bindings, test.
- Function đã sửa: `ObjectsTable` (`keys`, `getItemKey`, `onKeyDown`), `HeaderCell`, `ScopeObjects`, `sortTables`.

### Test viết trước
- `vitest run src/test/pages/sql/components/objects`: 39/39 PASS (7 case đỏ của log 15 đã xanh), không có stderr.
- `vitest related --run` (3 file): 122/122 PASS.
- Coverage (theo `vitest related`): 3 file đều 100% dòng và nhánh. Chỉ chạy riêng thư mục `objects` thì `ObjectsView.tsx` thấp hơn (dòng 44-46, 50 được phủ bởi test ngoài thư mục đó).

### Đã rà lại
3/3 file đã đổi; không có lỗi tự tìm thấy.

### s3b-check verify (`--only fe --skip-tests --base 03088558`)
- ĐẠT: i18n, file FE có test, console, tsc, oxlint, biome, knip PASS.
- CẢNH BÁO "Test cũ không bị sửa": `frontend/src/test/pages/sql/SqlTabPage.test.tsx` (7 dòng), `SqlTabPageClose.test.tsx` (2 dòng). Vòng này không sửa; log 13 ghi hai file chỉ đổi truy vấn để bỏ qua tab Objects.
- `biome check` in thông báo lệch phiên bản schema của `biome.json` (2.6.11, CLI 2.6.12), có sẵn, không sửa.

### Cỡ giao diện
Chưa xem tay ở 14/16/18px. Thay đổi không đổi kích thước: `TruncatedText` giữ nguyên `size`, `fw`, `maw`.
