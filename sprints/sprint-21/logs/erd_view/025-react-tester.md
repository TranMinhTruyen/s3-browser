# react-tester — SP-21/erd_view — B8, B5, SqlWorkspace DbConnectionChanged — 2026-12-16
- Trạng thái: XONG

## Test đã thêm / sửa (chỉ `frontend/src/test/**`)
- B8: `dbObjectSource.test.ts` (`loadSchemas` `showMessage` false được truyền, mặc định không gửi); `erdStorePickers.test.ts` (`loadSchemaNames` im lặng, `pickTarget` đọc schema có toast, `loadDatabases` chỉ toast khi tab đang mở chưa có database: tab trống, `pick` chờ database, không có tab; không toast khi đã có database hoặc `pick` có database).
- B5: `erdStorePickers.test.ts` (`loadProfiles` đặt `connected=false` cho tab hồ sơ không còn trong `connectedIds`, không bật lại, connectedIds rỗng, lỗi thì giữ nguyên); `useErdEvents.test.tsx` (`loadProfiles` chạy sau khi `openErd` hết các yêu cầu, và cả khi `TakeErdRequests` lỗi; mỗi `DbConnectionChanged` vẫn nạp lại).
- `SqlWorkspaceErd.test.tsx`: `DbConnectionChanged` connected + database gọi `openDatabase(profileId, database)`; ngắt kết nối, database rỗng thì không gọi; chưa lắng nghe trước khi khôi phục tab; gỡ mọi listener khi unmount (gồm `db:connection-changed`).
- `dbTreeStore.test.ts` (hồi quy, chỉ thêm): database đã có trên cây hoặc đang mở không gọi `OpenDatabase` lần nữa; hồ sơ chưa có cây đã có case cũ.
- 4 test ERD cũ fail do đổi có chủ ý (tham số `loadDatabases`/`loadSchemas`, thứ tự `loadProfiles`) đã cập nhật. `SqlWorkspaceFiles.test.tsx` không cần sửa.

## Kết quả
- vitest `src/test/pages/erd` + `src/test/pages/sql`: 75 file, 2157 test PASS. tsc, biome sạch.
- Coverage: erdStore.ts 99.2%, dbObjectSource.ts 98.88% nhánh; useErdEvents.ts, SqlWorkspace.tsx 100%.
- Không có lỗi production mới.
