# react-frontend — SP-23/db_objects — F2 bước 4, F3 bước 2, 7 (B3), 8 (Q1) — vòng sửa — 2026-12-29
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-23/logs/db_objects/19-code-reviewer-recheck.md, 13-code-reviewer.md, 22-react-tester.md
- Tiếp tục từ: không có

## Cần xử lý
không có

## Thiết kế
- B3: `onClick` (useCallback) trên `div[role="grid"]` của `ObjectsTable` — vào: sự kiện click; ra: focus về lưới (`preventScroll`); target trong `button` thì bỏ qua
  Vì sao: click để focus ở hàng ảo, hàng bị gỡ khi cuộn; theo đúng phương án reviewer. Ước lượng: +8 dòng
- Q1: `unavailable(scope: ObjectScope)`, gọi sau guard `!scope` — không thêm hàm
- Q3: `OBJECTS_TAB_ID` khai ở `utils/sqlFile.ts`, `sqlTabStore` xuất lại, `dbObjectSource` import từ `sqlFile`
  Vì sao: đúng F2 bước 4 và F3 bước 2; `sqlFile` không phụ thuộc store

## Kết quả
- Theo mã lỗi: B3: đã sửa. Q1: đã sửa. Q3: đã sửa.
- File sửa (trong `frontend/src/pages/sql/`): `components/objects/ObjectsTable.tsx`, `components/objects/ObjectsView.tsx`, `utils/sqlFile.ts`, `utils/dbObjectSource.ts`, `stores/sqlTabStore.ts`. Không đổi locale, bindings, file test.
- Test viết trước: `ObjectsTable*` 21/21 PASS (gồm 3 case B3 trước đó fail). `vitest related` PASS (65 file, 1486 test).
- Coverage 5 file đã sửa (chạy cả bộ: 301 file, 6989 test PASS; ngưỡng 95% per file đạt): lines 100%, branches 98.87%, statements 99.82%.
- `s3b-check verify --only fe --skip-tests --base 03088558`: ĐẠT (tsc, oxlint, biome, knip, i18n PASS). CẢNH BÁO "Test cũ không bị sửa": `SqlTabPage.test.tsx`, `SqlTabPageClose.test.tsx` (thay đổi từ trước vòng này, log 13 đã xem).
- Đã rà lại: diff của 5/5 file; tự sửa comment trong `onKeyDown` vì câu "Hàng được click giữ focus" không còn đúng.
- Function đã sửa: `ObjectsTable` (thêm `onClick`), `unavailable`, `ObjectsView`; hằng `OBJECTS_TAB_ID` chuyển chỗ.
- Cỡ giao diện: chưa xem tay; thay đổi không đụng kích thước.
- Log đã đọc: 13-code-reviewer.md, 19-code-reviewer-recheck.md, 22-react-tester.md.
