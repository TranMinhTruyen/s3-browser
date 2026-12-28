# react-frontend — SP-22/mongo_documents — F1, F2, F3 — vòng 1 — 2026-12-22
- Trạng thái: XONG (F1, F2, F3); `verify --only fe --skip-tests` còn FAIL ở oxlint, chỉ do 2 file test (C1)
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/002-react-tester.md
- Tiếp tục từ: git diff (lượt trước chạm giới hạn lượt, chưa có log)

## Cần xử lý
- **C1 — Lỗi cho react-tester** (chặn `verify`): oxlint 5 lỗi, đều ở file test.
  - `frontend/src/test/_helpers/virtualizerMock.ts:31-33` `react(refs): Cannot access refs during render` (3 lỗi).
  - `frontend/src/test/pages/sql/components/tableStructure/TableDataView.test.tsx:909-910` `react-hooks(rules-of-hooks): React Hook "useProfile" is called in function "writable"/"readOnly"` (2 lỗi). Cách sửa: đổi tên `useProfile` thành `setProfile`.
  - Tiêu chí xong: `verify --only fe` PASS dòng oxlint.
- **Test cần tester xem** (`MongoTree.test.tsx`, hồi quy Shift, RG-F2-02): click lại hàng đang chọn duy nhất vẫn phải đặt mốc Shift ở hàng đó (hành vi cũ của click thường; code lượt trước làm mất, đã sửa, chưa có test assert). Kịch bản: click A, ctrl-click B, ctrl-click B (còn A, mốc đang ở B), click A, shift-click C, mong đợi chọn A..C.
- **Cho verifier** (F3, "Hiệu năng"): số đo Expand All ≤ 500 ms, bật/tắt một node ≤ 50 ms, cuộn không khung quá 50 ms với 10.000 document × 20 trường **chưa đo** (cần bản build và dữ liệu MongoDB thật). Không đạt thì báo planner.
- **Cỡ giao diện**: chưa xem tay (F1 thanh một hàng ở 600px, F3 footer).
- Ghi nhận, không phải lỗi: ở Tree lựa chọn theo document, nên click vào node bất kỳ của document đang chọn duy nhất cũng bỏ chọn nó (đúng F2 bước 2 "lựa chọn chỉ gồm đúng row").

## Thiết kế
- F1: sáu `Button` → `ActionIcon` trong `TableDataView`; chữ phụ dùng `TruncatedText` có sẵn, `Group wrap="nowrap"` để thanh một hàng ở vùng hẹp.
- F2: `selectRow` trả `EMPTY` khi click lại; `MongoTree` thêm `deselectTimer` + `select(rows)` dùng chung cho click, timer và effect `newCount`; chỉ số ghim tính khi render, `extractRange` deps `[pinned]` (phương án A, `investigation/bs-11.md`); `useMongoDocs` xoá khoá thừa của `editedCache`.
- F3: `expansion.ts` (`Expansion`, `COLLAPSED`, `EXPANDED`, `isOpen`, `toggle`); `MongoTree` đưa `childItems`, `exceptionsByDoc`, `visibleItems(docs, expanded, previous)` ra ngoài component, cache theo document trong `docCache`; `getItemKey` bọc `useCallback([items])` để virtualizer không đo lại mọi hàng ở mỗi lần render (đáng kể khi Expand All).
- Vượt giới hạn: `MongoTree`, `TableDataView`, `MongoDocumentView`, `MongoGrid` đã dài hơn 150 dòng từ trước, không tách thêm.

## Kết quả
- Task: F1, F2, F3 đã làm đủ bước. Lượt này thêm 2 sửa sau khi rà: footer `wrap="nowrap"` (`MongoDocumentView.tsx`), đặt `anchor` khi click lại (`MongoTree.tsx`).
- File production (`frontend/src/`): `components/display/dataGrid/useGridSelection.ts`; `components/display/mongoView/{MongoDocumentView.tsx,MongoGrid.tsx,MongoTree.tsx,useMongoDocs.ts,expansion.ts (mới)}`; `pages/sql/components/tableStructure/TableDataView.tsx`; `locales/{de,en,ja,ru,vi,zh-CN,zh-TW}/pages/sql/tableStructure.json` (`mongo.expandAll`, `mongo.collapseAll`).
- API cho Go không đổi; không sinh bindings.
- Test đỏ → xanh: toàn bộ `vitest run` 258 file, 5850/5850 PASS (trước 2 sửa cuối); sau sửa cuối chạy lại mongoView, dataGrid, tableStructure, sqlResult: 19 file, 794/794 PASS; `vitest related` PASS; console sạch.
- Coverage dòng và nhánh đã đổi: 100% (7 file ts/tsx, đo trước 2 sửa cuối; dòng thêm sau đó nằm trong nhánh đã chạy).
- `s3b-check verify --only fe --skip-tests`: tsc, biome, knip, i18n, console, "File FE đổi có test" PASS; oxlint FAIL (C1); "Test cũ không bị sửa" CẢNH BÁO (test FE sửa theo plan: `expanded` Set → Expansion, click lại → bỏ chọn; phần Rust không thuộc lượt này).
- Đã rà lại (5b): 14/14 file production; 2 lỗi tự tìm thấy và đã sửa (nêu ở trên).
- Function/hook đã sửa: `useGridSelection.selectRow`, `useMongoDocs` (`editedDocs`), `MongoTree` (`childItems`, `exceptionsByDoc`, `visibleItems`, `select`, `onClickRow`, `extractRange`, `getItemKey`), `MongoGrid.isColumnOpen`, `MongoDocumentView` (toggle, Expand/Collapse All), `expansion.*`, thanh công cụ `TableDataView`.
- Test cũ cần cập nhật theo plan: không còn (tester đã cập nhật).
- Log đã đọc: `002-react-tester.md`, `investigation/bs-11.md`.
