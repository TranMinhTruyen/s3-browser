# react-tester — SP-21/sql_editor_hints — F11, F12 — vòng 1 — 2026-12-14
- Trạng thái: XONG (còn 1 vướng môi trường: tsc, không do test)
- Phản hồi log: sprints/sprint-21/logs/sql_editor_hints/005-react-frontend.md
## Cần xử lý
- Lỗi cho react-frontend: không có. Mọi kịch bản của plan pass trên code hiện tại.
- Cần refactor để test được: không có.
- Cần hỏi người dùng:
  - tsc `--noEmit` FAIL 3 lỗi, đều ở `SqlEditor.tsx` (99, 105: `KeyBinding`/`Command` của `@codemirror/view`), do `node_modules/@codemirror/{autocomplete,commands,language,search}/node_modules/@codemirror/view` trùng bản gốc (như log 005). Không có lỗi tsc nào ở file test. Người dùng cần dedupe `node_modules` rồi chạy lại `tsc --noEmit`.
  - `redisCommands.ts`: `syntax`/`summary` chưa đối chiếu nguyên văn với redis.io (xem log 005). Test chỉ kiểm cấu trúc (tên trong danh sách plan, `syntax` bắt đầu bằng tên, không rỗng, không trùng), không kiểm chữ.
  - `DbProfileModal.test.tsx` (create > "saves a PostgreSQL profile...") timeout 5000ms ở một lần chạy toàn bộ khi máy tải nặng (lần chạy đầu); chạy riêng và lần chạy toàn bộ sau đều pass. Không liên quan thay đổi này (flaky theo tải).
## Kết quả
- vitest toàn bộ (`s3b-check verify --only fe --include <8 file>`): 211 file, 5124 test PASS; console sạch PASS; biome, oxlint, knip PASS; "File FE đổi có test" PASS; coverage 8 file đạt; tsc FAIL do môi trường (trên).
- Coverage (Branches / Lines): `SqlTabDetail.tsx` 98.77 / 100; `SqlEditor.tsx` 100 / 100; `dbTreeStore.ts` 98.87 / 100; `sqlHintStore.ts` 100 / 100; `dbObjectSource.ts` 98.85 / 100; `editorCompletions.ts` 98.48 / 100; `hintMetadata.ts` 100 / 100; `redisCommands.ts` 100 / 100.
- File test tạo mới: `frontend/src/test/pages/sql/stores/sqlHintStore.test.ts`, `utils/hintMetadata.test.ts`, `utils/editorCompletions.test.ts`, `utils/redisCommands.test.ts`.
- File test sửa: `utils/dbObjectSource.test.ts` (xoá `listTableNames`, thêm `loadSchemaMetadata`, thêm `GetSchemaMetadata` vào mock), `stores/dbTreeStore.test.ts` (bỏ `tableNames`, thêm assert `not.toHaveProperty('tableNames')`, thêm mục "editor hints (R7)"), `navbar/DbProfiles.test.tsx` (bỏ `tableNames` trong dữ liệu dựng), `navbar/DbProfilesTree.test.tsx:306` (assert nút cây thay cho `tableNames`), `components/SqlTabDetail.test.tsx` (thay mục `autocomplete schema` theo `sqlHintStore`, thêm mục "editor hints", RG-F12-04; stub `ensureHints` toàn file), `components/SqlTabDetail.file.test.tsx` (thêm `GetSchemaMetadata` vào mock `dbhandler`), `components/sqlEditor/SqlEditor.test.tsx` (thêm "modes and completion sources", không đổi assert cũ). Các sửa `tableNames`/`listTableNames` đều nằm trong "Test cũ được phép sửa theo plan" (hành vi cũ: gợi ý bảng từ `tree.tableNames`; mới: từ `useSqlHintStore`).
- Bảng RG:

| Mã RG | File test / tên test | Kết quả |
|---|---|---|
| RG-F11-01 | `dbTreeStore.test.ts` (openProfile, refreshProfile, PostgreSQL tree, closeDatabase: node/`dbs` như cũ, không còn `tableNames`) | PASS |
| RG-F11-02 | `DbProfiles.test.tsx`, `DbProfilesTree.test.tsx` (mở cây, Refresh, đóng database; chỉ bỏ `tableNames` khỏi dữ liệu) | PASS |
| RG-F12-01 | `SqlEditor.test.tsx` (Ctrl+Q/F/E, Tab, thả file, đo lại cỡ: giữ nguyên) | PASS |
| RG-F12-02 | `SqlTabDetail.test.tsx` "has no schema without a profile and does not request metadata", "...standard dialect when no profile" | PASS |
| RG-F12-03 | `SqlTabDetail.test.tsx` mục switching profile (`detach` trước `setTabProfile`, giữ nguyên) | PASS |
| RG-F12-04 | `SqlTabDetail.test.tsx` "database the user closed on the tree (RG-F12-04)": closeDatabase rồi refreshProfile, `dbs.demo` không còn, `OpenDatabase` không gọi cho `demo` | PASS |
| RG-F12-05 | `SqlTabDetail.test.tsx` mục dialect theo provider, database selector, format (giữ nguyên) | PASS |

- Case mới F11: `hintKey` (redis), `isSchemaChange` (chú thích, hoa thường, `sp_rename`, hai cú pháp Mongo, redis false), `toSqlHints` (defaultSchema 7 provider, detail kiểu, view, WeakMap, `apply` quote từng provider, tên có `.`), store ensure/invalidate/abort/reset, Redis không gửi `database`, `refreshProfile`/`closeDatabase`/`dropProfile`/`reset` xoá hint sau khi cây đã đổi (spy ghi trạng thái cây lúc gọi).
- Case mới F12: reconfigure khi đổi mode/defaultSchema/source không tạo view mới; mode `mongodb` chỉ dùng source đã cho; PG alias `o.` ra cột kèm kiểu, `"Order Items"` chèn có quote; Mongo nhánh a/b/c, `a` + `a.b`, `my-coll`, trong chuỗi/chú thích/regex; nhánh d và e theo đúng danh sách plan; document 10.000 dòng (32 ms một lần gọi, chỉ ghi nhận; không gọi `ensureSyntaxTree`/`forceParsing`); Redis một từ, `CONFIG `, `GET foo`; `SqlTabDetail`: mở database `closed` đúng một lần, mở lỗi/refresh không thử lại, ngắt rồi kết nối lại mở lại, `ensureHints` chỉ khi cây `ready`, invalidate một lần sau DDL, không invalidate khi lỗi/không phải DDL/profile đã mất, không gọi khi chưa kết nối.
- Ghi chú: `ensureHints` được stub toàn file `SqlTabDetail.test.tsx` (việc nạp thật kiểm ở `sqlHintStore.test.ts`); nếu để thật thì các test cũ dùng `callIPC` mock chung sẽ trả object không có `schemas` vào `toSqlHints`.
## Tiến độ
- 2026-12-14: viết đủ test cho F11, F12 và RG; chạy `s3b-check verify --only fe --include <8 file>` lần cuối: chỉ còn tsc (môi trường).
<!-- end -->
