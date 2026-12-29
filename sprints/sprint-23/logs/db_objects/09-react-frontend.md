# react-frontend — SP-23/db_objects — F1,F2,F3 — vòng 1 — 2026-12-29
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý

### Dòng chưa có test (react-tester)
- COV-1: `sql/components/objects/sortTables.ts:13`, file mới, nhánh 88.88% (< 95%). Nghi nhánh `table[column] || null` khi giá trị rỗng: cần case sắp theo comment có giá trị rỗng, ở cả hai chiều.

### Test cần tester xem (react-tester)
- TEST-1: `s3b-check verify` FAIL mục "File FE đổi có test" vì không có file test cùng tên cho `FixedTab.tsx`, `ObjectRow.tsx`, `ObjectsTable.tsx`, `ObjectsView.tsx`, `sortTables.ts`, `useTableStats.ts`, `DbTreeFilterRow.tsx`. Các file này được phủ qua `SqlTabPageObjects`, `TabStripFixedTab`, `DbProfilesFilter`. Cần ghi lý do ở "Không test được" hoặc thêm file test.

### Báo cho planner
- PLAN-1 (nhỏ, đã làm, không chặn): plan không chốt các điểm sau, đang chọn như sau.
  - Tên phạm vi của SQLite (không có database, schema): tên hồ sơ.
  - Cột schema: `minmax(6rem, 1fr)`; icon nút đếm: `Sigma`.
  - Ô tìm và kiểu sắp xếp trở về mặc định khi phạm vi chuyển sang chưa mở, không hỗ trợ hoặc chưa chọn (khối danh sách unmount).
- PLAN-2 (nhỏ, đã làm): thêm file ngoài danh sách của plan: `sql/components/objects/{ObjectsTable.tsx,sortTables.ts}` (giữ component ≤ 150 dòng); sửa `components/tabs/{TabScroller.tsx,chromeTab.module.css}` vì phần tử đứng trước khung cuộn làm hỏng selector `.strip > :first-child`. Checklist có dòng "không đổi giao diện tab S3 và ERD": verifier cần xem cả hai.

### Verifier
- VIS-1: chưa xem tay tab cố định (chân cong, chiều cao), hàng lọc và lưới Objects ở 3 cỡ giao diện.

## Thiết kế
- F1: `setFilter(group, text)`, `filters`, `applyTreeFilters(nodes, filters): TreeRow[]`, `DbTreeFilterRow`, `DbTreeNoMatchRow`, `deleteDescendants` (thêm); `buildRows`, `toListRow` đưa ra cấp module — vào: node đã phẳng và chuỗi lọc; ra: hàng của danh sách ảo; lỗi: không có.
  Vì sao: ô lọc tự đọc store, danh sách lọc theo giá trị hoãn để gõ không bị chặn; hàm dựng hàng tách ra để component dài không phình thêm.
- F2: `OBJECTS_TAB_ID`, `TabStrip.fixedTab?`, `TabFrame.leading?`, `FixedTab`, class `.viewport`/`.fixed` (thêm) — vào: id, nhãn, hàm render; ra: tab đầu dải không đóng, không kéo; lỗi: không có.
  Vì sao: logic sẵn có của `sqlTabStore` đã đúng với id ngoài `tabList`, chỉ cần hằng id.
- F3: `scopeOfNode`, `listTableStats`, `countTableRows`, `useTableStats`, `ObjectsView`, `ObjectsTable`, `ObjectRow`, `sortTables` (thêm) — vào: node đang chọn; ra: lưới ảo các bảng; lỗi: `tables = null` hiện `loadError`, đếm lỗi giữ số cũ.
  Vì sao: tách view, lưới, sắp xếp để mỗi component ≤ 150 dòng. Thực tế: khoảng +1.000 dòng, gồm CSS và locale.

## Kết quả
- Task đã làm: F1, F2, F3. Không làm được: không có.
- File sửa (đường dẫn dưới `frontend/src/`): `components/tabs/{TabFrame.tsx,TabScroller.tsx,TabStrip.tsx,chromeTab.module.css}`; `pages/sql/{SqlTabPage.tsx,navbar/DbProfiles.tsx,stores/dbTreeStore.ts,stores/sqlTabStore.ts,utils/dbObjectSource.ts}`; `locales/{de,en,ja,ru,vi,zh-CN,zh-TW}/pages/sql/{sqlNavbar,sqlTab}.json`.
- File tạo: `components/tabs/FixedTab.tsx`; `pages/sql/components/objects/{ObjectsView,ObjectsTable,ObjectRow}.tsx`, `sortTables.ts`, `Objects.module.css`; `pages/sql/hooks/useTableStats.ts`; `pages/sql/navbar/DbTreeFilterRow.tsx`; `pages/sql/utils/treeFilter.ts`.
- Test viết trước pass: cả bộ vitest 293/293 file, 6934/6934 test (gồm 9 file viết trước và `DbProfiles.test.tsx` không cần sửa), nên phần `vitest related` cũng PASS; không thấy stderr, cảnh báo `act`.
- Coverage (file production đã đổi): tổng dòng 99.82%, nhánh 98.58%; mọi file ≥ 95% trừ `sortTables.ts` nhánh 88.88% (COV-1).
- Đã rà lại: 18/18 file code, CSS (diff và file mới); 14 file locale kiểm bằng mục i18n của `s3b-check`. Lỗi tự tìm thấy: không có.
- Function/hook/store action đã sửa: `dbTreeStore` (`setFilter`, `closeDatabase`, `dropProfile`, `reset`); `DbProfiles` (dựng hàng, hoạt ảnh khi lọc); `applyTreeFilters`; `TabStrip`, `TabFrame`, `TabScroller` (chỉ thêm class), `FixedTab`; `SqlTabPage`; `scopeOfNode`, `listTableStats`, `countTableRows`; `useTableStats`, `tableKey`; `ObjectsView`, `ObjectsTable`, `ObjectRow`; `sortTables`.
- Test cũ cần cập nhật theo plan: không có (tester đã sửa `SqlTabPage.test.tsx`, `SqlTabPageClose.test.tsx`).
- `s3b-check verify --only fe --skip-tests --base 03088558`:

| Mục | Kết quả |
|---|---|
| i18n, `console.*`, tsc, oxlint, biome, knip | PASS |
| Test cũ không bị sửa | CẢNH BÁO: `SqlTabPage.test.tsx` 7 dòng, `SqlTabPageClose.test.tsx` 2 dòng (tester sửa, plan cho phép) |
| File FE đổi có test | FAIL (TEST-1) |

- Cỡ giao diện: chưa xem tay; kích thước theo rem, chiều cao hàng ảo nhân theo tỉ lệ và đo lại.
