# Điều tra bổ sung #9 — F1/F2 (sql_editor_tools): test cũ sẽ FAIL khi làm đúng plan — 2026-12-22

Phương pháp: đọc code và test, không chạy test. Đường dẫn FE tính từ `frontend/`.

## 1. Vướng mắc 1: `editorCompletions.test.ts:228-231` — ĐÚNG

- Hai assert ở `src/test/pages/sql/utils/editorCompletions.test.ts:228-231` gọi `explicit=true` tại vị trí giá trị chưa gõ gì (`db.users.find({ a: |`, `[|`) và chờ `null`.
- Plan `plan/sql_editor_tools.md` F2 bước 2 (dòng 64-73) đòi trả `VALUE_FUNCTIONS` đúng tại đó khi explicit. Code hiện tại trả `null` do `src/pages/sql/utils/editorCompletions.ts:84-90` (`node.from !== pos`).
- Plan lệch: dòng 114 ghi `editorCompletions.test.ts` "phải pass nguyên trạng", trái F2 và "Tiêu chí xong" của F2.
- Phạm vi: trong file này chỉ hai assert đó chạy mongo source với `explicit=true` (helper mặc định `false`, dòng 36, 46). Mọi case Mongo/Redis khác, gồm `db.unknown.|` (78-80) và case hiệu năng (242), không bị F2 chạm nếu F2 chỉ tác động khi `context.explicit`.

## 2. Ghi nhận 2: `SqlTabDetail.test.tsx` — khớp plan, không còn case cũ nào sẽ FAIL

- Mọi lần bấm Run, `onExecute` chạy thật, chọn database (`pickers()[1]`) đều dùng profile đã kết nối (dòng 363, 499-564, 632, 1152, 1264, 1285, 1300, 1324; `nosql` 939, 1193, 1220), trừ các case chủ đích kiểm khoá/toast (397-446, `locks the database picker...`).
- Plan dòng 115 mô tả hẹp ("case tự kết nối rồi chạy"): việc đổi còn gồm case chỉ assert Run bật hoặc mở ô database khi chưa kết nối. Các đổi của tester đúng F1.

## 3. Các file test cũ khác đã rà — không thấy case FAIL

| File | Căn cứ |
|---|---|
| `useSqlRunner.test.tsx` | mọi `run` đi tới backend đều `connectedPg(true)`/`addSqlite(true)`; case chưa kết nối là case mới của tester |
| `SqlTabActionBar.test.tsx` | đã sửa theo F1; case còn lại chỉ kiểm khoá/bật đúng điều kiện |
| `SqlTabActionBar.file.test.tsx` | chỉ xét 3 nút đầu (43-48); nút encoding tìm theo aria-label, menu theo `menuitem`: F3 giữ cả hai |
| `SqlEditor.test.tsx` | autocomplete dùng source SQL/stub (492-566), không qua mongo source; phím không trùng Ctrl+=/-/0 |
| `settingStore.test.ts` | `saved/draft` so với `DEFAULT_SETTINGS`; plan F3 không thêm cỡ editor vào `AppSettingValues` |
| `SqlTabDetail.file`, `SqlTabDetailGuards`, `SqlTabPage*`, `SqlWorkspace*`, `FindReplacePanel` | grep `Run SQL`/`onExecute(` không có lần chạy truy vấn |

## 4. Phát hiện mới: `e2e/sql.spec.ts` sẽ FAIL sau F1 — plan và `investigation.md` thiếu

| Case | Dòng | Vì sao |
|---|---|---|
| `run SQL and page through a large result` | 89-106 | `openSqlTab` (38-43) chỉ chọn profile, `runSql` (46-51) bấm Run; không có bước kết nối |
| `cancel a running query` | 108-119 | như trên |

- Mỗi test là page mới, có `goto` + `reload` (`e2e/fixtures.ts:67-69`); `isConnected` chỉ nằm ở store FE và mặc định `false` khi nạp (`src/pages/sql/stores/dbProfileStore.ts:152`). Hiện pass nhờ tự kết nối ở `src/pages/sql/hooks/useSqlRunner.ts:82`; sau F1 nút Run bị khoá.
- Dữ kiện để sửa: spec đã có cách kết nối `card(page).dblclick()` (dòng 75, 124), toast `toast.connected` (76). Ai sửa và cách sửa do planner quyết.
- Hai case còn lại dùng DB (70-87, 121-135) đã dblclick kết nối; case tạo profile (55-68) cũng vậy; không bị ảnh hưởng.

## 5. Chỗ `investigation.md` thiếu

- Dòng 93 (R8, cột Test): chỉ nêu `SqlTabActionBar.test.tsx:87-100`; thiếu `e2e/sql.spec.ts:89-119`.
- Dòng 94: nêu `editorCompletions.test.ts` nhưng không nói hai assert 228-231 sẽ đỏ.
- Mục 14 (dòng 131-154): thiếu `frontend/e2e/sql.spec.ts`.
- Ghi chú nhỏ: comment `SqlTabActionBar.tsx:135` ("Running only needs a chosen profile, not a connection") sẽ sai sau F1.
