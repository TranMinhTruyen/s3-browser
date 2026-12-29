# react-tester — SP-23/db_objects — F3 (B1, P1, P2, C1) — vòng 1 — 2026-12-29

- Trạng thái: XONG (test tái hiện đang fail)
- Phản hồi log: sprints/sprint-23/logs/db_objects/13-code-reviewer.md
- Tiếp tục từ: không có

## Cần xử lý

Lỗi cho react-frontend (chi tiết và cách sửa ở log 13):
- B1: `ObjectsTable.tsx` `onKeyDown` không giữ focus trên lưới; hàng được click bị gỡ khi cuộn xa nên mũi tên và Enter mất tác dụng.
- P1: `sortTables.ts` gọi `tableKey` trong comparator (17.050 lần `JSON.stringify` với 1.000 bảng).
- P2: `ObjectsTable.tsx` `getItemKey` inline và `findIndex` trong `onKeyDown` (10.542 lần khi cuộn, 20.023 lần khi nhấn phím, 10.000 bảng).
- C1: `ObjectsView.tsx` (tên phạm vi) và `ObjectsTable.tsx` (`HeaderCell`) dùng `Text truncate` thay `TruncatedText`, không có tooltip.

## Kết quả

### Test viết trước
Đường dẫn gốc: `frontend/src/test/pages/sql/components/objects/`.

| File / tên test | Mã | Trên code hiện tại |
|---|---|---|
| `ObjectsTable.test.tsx` / keeps the keyboard on the grid after a row was clicked and an arrow moved the selection | B1 | FAIL mới |
| `ObjectsTable.virtual.test.tsx` / still opens the selected table after the arrows have scrolled the clicked row away | B1 | FAIL mới |
| `ObjectsTable.virtual.test.tsx` / does not build a key for every one of 10,000 tables when scrolling | P2 | FAIL mới |
| `ObjectsTable.virtual.test.tsx` / does not build a key for every one of 10,000 tables when pressing an arrow | P2 | FAIL mới |
| `sortTables.test.ts` / computes each table key at most once when sorting 1,000 tables by rows | P1 | FAIL mới |
| `ObjectsTable.test.tsx` / shows the whole column label in a tooltip when the header is cut | C1 | FAIL mới |
| `ObjectsView.test.tsx` / shows the whole scope name in a tooltip when it is cut | C1 | FAIL mới |

- Chạy `vitest run src/test/pages/sql/components/objects`: 7 fail (đúng 7 case trên), 32 pass. Không có `stderr`, `act(...)`. `biome check --write` đã chạy, `oxlint` sạch. Không chạy kiểm đầy đủ (pha viết trước).
- `ObjectsTable.virtual.test.tsx` (file mới) dùng virtualizer thật, giả `clientHeight`/`clientWidth`/`scrollHeight`/`scrollTo`. Đã thử bản tạm có gọi `grid.focus()` sau mỗi mũi tên (mô phỏng bản sửa B1): case cuộn xa pass; bản tạm đã xoá.
- `ObjectRow.test.tsx` / "shows the exact count ... tooltip" (không đổi) fail một lần do không kịp thấy tooltip trong một lượt chạy, hai lượt sau pass: nghi chập chờn khi máy tải.
- Không sửa assert cũ nào, không sửa code production.
