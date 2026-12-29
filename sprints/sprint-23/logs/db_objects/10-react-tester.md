# react-tester — SP-23/db_objects — F1,F2,F3 — vòng 1 (bổ sung) — 2026-12-29
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-23/logs/db_objects/09-react-frontend.md
- Tiếp tục từ: không có

## Cần xử lý
không có

## Kết quả
- COV-1: xong. `sortTables.ts` nhánh 18/18 (100%), thêm case comment/schema rỗng và null ở cả hai chiều.
- TEST-1: xong. 7 file đều có test cùng tên; mục "File FE đổi có test" PASS.
- File tạo mới (dưới `frontend/src/test/`, 44 test): `components/tabs/FixedTab.test.tsx`; `pages/sql/components/objects/{sortTables.test.ts,ObjectRow.test.tsx,ObjectsTable.test.tsx,ObjectsView.test.tsx}`; `pages/sql/hooks/useTableStats.test.ts`; `pages/sql/navbar/DbTreeFilterRow.test.tsx`.
- Không sửa file test cũ, helper hay code production.
- Lỗi code tìm thấy: không có.

### Coverage (`s3b-check verify`, dòng đổi: 16 file đạt)
| File | Branches | Statements |
|---|---|---|
| sortTables.ts | 18/18 | 17/17 |
| ObjectRow.tsx | 23/23 | 15/15 |
| ObjectsTable.tsx | 22/22 | 42/43 |
| ObjectsView.tsx | 45/45 | 58/58 |
| useTableStats.ts | 18/18 | 62/62 |
| DbTreeFilterRow.tsx | 6/6 | 23/23 |
| FixedTab.tsx | 0/0 | 2/2 |

### Bảng s3b-check verify (`--only fe --base 03088558`): ĐẠT
| Kiểm tra | Kết quả |
|---|---|
| i18n, `console.*`, tsc, oxlint, biome, knip | PASS |
| File FE đổi có test | PASS |
| vitest (300 file, 6978 test), console sạch | PASS |
| FE coverage Branches/Lines ≥ 95% (dòng đổi) | PASS |
| Test cũ không bị sửa | CẢNH BÁO: `SqlTabPage.test.tsx` 7 dòng, `SqlTabPageClose.test.tsx` 2 dòng (sửa từ lượt viết trước, plan cho phép) |
| Rust, Go, FFI | BỎ QUA (`--only fe`) |
